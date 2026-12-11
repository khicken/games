// Campus map painting shared by the minimap, the big map and the title-screen location card.
// Printed-campus-map colors: CWRU Blue buildings, Force Blue landmarks, white paths, pale lawns.

import { face } from "@/game/type";
import type { CampusData, Zone } from "@/game/contracts";

export type CampusLoad = { data: CampusData } | null;

let campusP: Promise<CampusData | null> | null = null;
/** Loads the generated campus data once (it is large, so it is split out of the first page load). */
export function loadCampus(): Promise<CampusData | null> {
  if (!campusP)
    campusP = import("@/game/data/campus")
      .then((m) => m.CAMPUS as CampusData)
      .catch(() => null);
  return campusP;
}

export const MAP = {
  bg: "#e9eef6",
  grass: "#d3e6cb",
  wood: "#c1dab9",
  sports: "#bfdcd4",
  garden: "#cfe5c4",
  plaza: "#f1ece2",
  parking: "#dfe3ea",
  water: "#a6d2e6",
  footway: "#fbfcfe",
  road: "#ffffff",
  major: "#ffffff",
  rail: "#9aa5bb",
  bldg: "#003071",
  bldgEdge: "#09143a",
  landmark: "#2359ef",
};

export interface View {
  scale: number; // px per meter
  ox: number; // world x at canvas origin
  oz: number;
}

function poly(g: CanvasRenderingContext2D, pts: [number, number][], v: View) {
  for (let i = 0; i < pts.length; i++) {
    const x = (pts[i][0] - v.ox) * v.scale,
      y = (pts[i][1] - v.oz) * v.scale;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
}

/** Paints the campus into g with world->canvas transform v. */
export function paintCampus(g: CanvasRenderingContext2D, d: CampusData, v: View, w: number, h: number, opts: { names?: boolean } = {}) {
  g.fillStyle = MAP.bg;
  g.fillRect(0, 0, w, h);
  // Water last: the park around a pond covers it in the data.
  for (const pass of [0, 1])
  for (const a of d.areas) {
    if ((a.kind === "water") !== (pass === 1)) continue;
    g.fillStyle = (MAP as Record<string, string>)[a.kind] ?? MAP.grass;
    g.beginPath();
    poly(g, a.poly, v);
    for (const hole of a.holes ?? []) poly(g, hole, v);
    g.fill("evenodd");
  }
  g.lineCap = "round";
  g.lineJoin = "round";
  const order = ["footway", "steps", "cycleway", "service", "rail", "road", "major"] as const;
  for (const kind of order) {
    g.strokeStyle = kind === "major" ? MAP.major : kind === "road" || kind === "service" ? MAP.road : kind === "rail" ? MAP.rail : MAP.footway;
    for (const p of d.paths) {
      if (p.kind !== kind) continue;
      g.lineWidth = Math.max(kind === "footway" || kind === "steps" ? 0.8 : 1.2, p.width * v.scale * (kind === "footway" ? 0.8 : 1));
      g.beginPath();
      for (let i = 0; i < p.pts.length; i++) {
        const x = (p.pts[i][0] - v.ox) * v.scale,
          y = (p.pts[i][1] - v.oz) * v.scale;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  for (const b of d.buildings) {
    g.beginPath();
    poly(g, b.poly, v);
    g.fillStyle = b.landmark && b.landmark !== "other" ? MAP.landmark : MAP.bldg;
    g.globalAlpha = b.kind === "house" || b.kind === "garage" ? 0.6 : 0.92;
    g.fill();
  }
  g.globalAlpha = 1;
  if (opts.names) {
    g.font = `600 12px ${face("ui")}`;
    g.textAlign = "center";
    g.fillStyle = "rgba(0,48,113,.75)";
    for (const p of d.paths) {
      if (!p.name || (p.kind !== "major" && p.kind !== "road")) continue;
      const m = p.pts[Math.floor(p.pts.length / 2)];
      g.fillText(p.name, (m[0] - v.ox) * v.scale, (m[1] - v.oz) * v.scale - 4);
    }
  }
}

/** A pre-rendered north-up image of the whole campus, for the rotating minimap. */
export interface MapImage {
  canvas: HTMLCanvasElement;
  scale: number;
  minX: number;
  minZ: number;
}

let imgCache: MapImage | null = null;
export function campusImage(d: CampusData, scale = 1.25): MapImage {
  if (imgCache && imgCache.scale === scale) return imgCache;
  const w = Math.ceil((d.bounds.maxX - d.bounds.minX) * scale);
  const h = Math.ceil((d.bounds.maxZ - d.bounds.minZ) * scale);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  paintCampus(g, d, { scale, ox: d.bounds.minX, oz: d.bounds.minZ }, w, h);
  imgCache = { canvas: c, scale, minX: d.bounds.minX, minZ: d.bounds.minZ };
  return imgCache;
}

export function toLatLon(d: CampusData, x: number, z: number) {
  // WGS84 meters per degree at the origin latitude (same projection as scripts/build-campus.mjs)
  const f = (d.origin.lat * Math.PI) / 180;
  const mLat = 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f) - 0.0023 * Math.cos(6 * f);
  const mLon = 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) + 0.118 * Math.cos(5 * f);
  const lat = d.origin.lat - z / mLat;
  const lon = d.origin.lon + x / mLon;
  return { lat, lon };
}

export function fmtCoord(lat: number, lon: number) {
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"} · ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? "E" : "W"}`;
}

export const ZONE_COLOR: Record<Zone["kind"], string> = {
  quad: "#61a530",
  building: "#007ab8",
  dorm: "#ff9239",
  dining: "#d63d1f",
  park: "#377e72",
  street: "#d3d3d3",
  sports: "#2359ef",
  landmark: "#ffffff",
};
