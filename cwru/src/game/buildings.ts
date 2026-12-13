// Buildings: every OSM footprint extruded into walls + roofs, merged into one mesh per material (~16 draw calls),
// with procedural facades whose windows glow at night, snow on roofs, AABB colliders, and hand-built landmarks.
import * as THREE from "three";
import type { Building, BuildingStyle, Buildings, Collider, LandmarkId, Quality, World, XZ } from "./contracts";
import { buildFeatures, nameSign } from "./buildings-features";
import { towerEdge } from "./thinkbox-stair";
import { specTexture } from "./glass-spec-pack";
import { Frame, Geo } from "./buildings-geo";
import { glassTick, RoomBook } from "./buildings-glass";
import { clearOpenings, scanFacade, scanGlass, Src } from "./glass-openings";
import { band, cap, FACADES, groundRange, LOD_CELL, LOD_NEAR, makeMats, MAT_KEYS, newKit, patchSnow, rev, setWallGround, snowUniform, walls, type Kit } from "./buildings-kit";
import { centroid, clean, negative, obb, offset, polyColliders, positive, signedArea, wings, type OBB, type Wing } from "./buildings-shape";
import { facadeTex, rng, wallTrue, type FacadeKind } from "./buildings-tex";
import { NORTH_FACADES, NORTH_TINTS, NORTH_TRIM } from "./buildings-tex-north";
import { buildLandmark, HERO } from "./landmarks";
import { buildMassingLandmark, MASSING_LANDMARKS } from "./landmarks-massing";
import { buildSouth2 } from "./landmarks-south2";
import { buildFromSpec } from "./building-from-spec";
import { SPECS } from "./building-specs";
import { NORTH2, OPEN } from "./landmarks-north2";
import { QUAD_HALLS } from "./landmarks-quad-list";
import { finishQuadGlass, quadGlass } from "./landmarks-quad-kit";
import { bendMarked } from "./world-brush";
import { overheadLines } from "./town-poles";
import { yardsFlush } from "./town-yards";
import { buildingDoors, drawnDoors, landmarkDoors, settleDoors, type DoorLook } from "./doors";
import { buildStreetDetails } from "./landmarks-street";
import { FAIR_LAMPS } from "./club-list";
import { addLampLight, bakeLampMap } from "./render-lamps";

export type { Buildings };

// Building tints (multiply the facade texture).
const TINTS: Record<FacadeKind, string[]> = {
  brick: ["#ffffff", "#f2dcd2", "#e6cfc4", "#fff0e0", "#d9c0b4", "#ffe6d6"],
  dorm: ["#ffffff", "#f3e2d5", "#e8d8cc", "#fff4e8"],
  stone: ["#ffffff", "#f4ead8", "#e8dccb", "#fff6e6"],
  modern: ["#ffffff", "#f0f2f4", "#e9e4da", "#dfe4ea"],
  glass: ["#ffffff", "#eaf2f6", "#e2ebee"],
  concrete: ["#ffffff", "#f2efe8", "#e4e2dc"],
  house: ["#f4f2ea", "#dcc89c", "#9aa9b4", "#d8ceb4", "#a2a38e", "#b79a7c", "#c9c6bd", "#8f7a66", "#f4f2ea"],
  garage: ["#ffffff", "#ecebe6"],
  gothic: ["#ffffff", "#f4e6de", "#fff2ea"],
  georgian: ["#ffffff", "#f6e6dc", "#ffeee2"],
  midcentury: ["#ffffff", "#f2e2da", "#fff0e6", "#e8d6cc"],
  buff: ["#ffffff", "#f6ece0"],
  limestone: ["#ffffff", "#f4efe4"],
  modbrick: ["#ffffff", "#f0dccf", "#e6d0c4"],
  greystone: ["#ffffff", "#f4f2ee"],
  ...NORTH_TINTS,
};
const TRIM: Partial<Record<FacadeKind, string>> = {
  brick: "#d9d0be", dorm: "#d4cbb9", stone: "#cdbd9c", modern: "#8e959c", glass: "#9aa3aa", concrete: "#b9b4aa", house: "#f2efe8", garage: "#a8a49b",
  gothic: "#e2d6bc", georgian: "#ece6d8", midcentury: "#d8d0c0", buff: "#d9d2c4", limestone: "#d8cdb6", modbrick: "#5b6168", greystone: "#c9c5bb",
  ...NORTH_TRIM,
};
const MASONRY = new Set<FacadeKind>(["brick", "stone", "dorm", "gothic", "georgian", "midcentury", "buff", "limestone", "modbrick", "greystone", ...NORTH_FACADES]);
// Real-building style family (Building.style, from scripts/campus-buildings.mjs) -> facade texture.
const STYLE_FACADE: Record<BuildingStyle, FacadeKind> = {
  gothic: "gothic", stone: "stone", limestone: "limestone", georgian: "georgian", midcentury: "midcentury", buff: "buff", modbrick: "modbrick", glass: "glass", modern: "modern", concrete: "concrete",
  precast: "precast", ribbed: "ribbed", punched: "punched", warehouse: "warehouse", greystone: "greystone",
};

// Facade overrides for named CWRU buildings the generic path renders (real materials).
const NAMED_FACADE: [RegExp, FacadeKind][] = [
  [/Sears think|Wade Commons|Veale|Tinkham|Wolstein|Interdisciplinary|Nottingham|Uptown|Clarke Tower|Celeste|Research Tower|Wyant/i, "modern"],
  [/Crawford|Glennan|Olin|Bingham|White Building|Rockefeller|Wickenden/i, "brick"],
  [/Mather Memorial|Guilford|Harkness|Haydn|Clark Hall|Harcourt|Church|Chapel/i, "stone"],
  [/Garage|Parking/i, "garage"],
  [/House \d|Village|Hall$/i, "dorm"],
];

function facadeFor(b: Building, r: () => number): FacadeKind {
  if (b.style) return STYLE_FACADE[b.style];
  if (b.name) for (const [re, k] of NAMED_FACADE) if (re.test(b.name)) {
    // "Hall" alone is ambiguous on campus; only dorm-ify dorm-kind buildings.
    if (k === "dorm" && b.kind !== "dorm" && !/House \d|Village/.test(b.name)) break;
    return k;
  }
  const v = r();
  switch (b.kind) {
    // University Circle is a mix of 1900s Georgian, postwar brick slabs and recent brick: vary the anonymous ones
    // ... and most small ones under a pitched roof are the wooden houses of Little Italy, Hazel Drive and the Heights
    case "brick":
      if (!b.name && b.roof && b.roof !== "flat" && b.height < 11 && Math.abs(signedArea(b.poly)) < 230 && v < 0.7) return "house";
      return v < 0.4 ? "brick" : v < 0.65 ? "midcentury" : v < 0.85 && b.height < 16 ? "georgian" : "modbrick";
    case "stone": case "church": return "stone";
    case "modern": return v < 0.4 ? "modern" : v < 0.7 ? "concrete" : "buff";
    case "glass": return "glass";
    case "dorm": return v < 0.45 ? "dorm" : v < 0.8 ? "midcentury" : "brick";
    case "house": return "house";
    case "garage": return "garage";
    default: return r() < 0.7 ? "brick" : "concrete";
  }
}

// Real buildings' roofs: weathered grey-green slate on the Gothic halls, lighter grey shingle on Georgian ones
// (the slate texture alone reads blue under the sky light).
function slateTint(fk: FacadeKind) {
  return fk === "georgian" ? "#d9d3cc" : "#e8e4d6";
}

// Asphalt shingles on houses (times the slate texture): grey, brown, faded green, charcoal.
const HOUSE_ROOFS = ["#a5a19b", "#a08672", "#8f9488", "#77736f", "#8c7a6c"];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// A LiDAR part (tower, stage house, high wing) is drawn by buildGeneric with the main body's ground, facade phase and
// colour, and walls only from the main body's top up (below that it is inside the main body).
interface PartRef { lo: number; top: number; vBase: number; uOff: number; wallCol: string; vs: number }

// Generic OSM building.
export function buildGeneric(k: Kit, b: Building, facOverride?: FacadeKind, opts?: { noRoofDetail?: boolean | "bare"; part?: PartRef; exactTop?: boolean; landing?: { w: number; d: number }; near?: Kit; door?: DoorLook; wall?: string }) {
  let outer = clean(b.poly);
  if (outer.length < 3) return;
  outer = positive(outer);
  const area = signedArea(outer);
  if (area < 6) return;
  const holes = (b.holes ?? []).map((h) => negative(clean(h))).filter((h) => h.length >= 3);
  const r = rng(hash(b.id));
  const part = opts?.part;
  const gr = groundRange(k.world, outer);
  const lo = part ? Math.min(part.lo, gr.lo) : gr.lo, hi = gr.hi;
  const H = Math.max(3, b.height || 10);
  const base = lo - 0.4;
  // on a steep site keep at least one storey above the highest ground (the uphill side reads as a building)
  const top = part ? Math.max(part.lo + H, part.top + 1) : opts?.exactTop ? lo + H : Math.max(lo + H, hi + Math.min(H, 4.5));
  // building=roof (OSM; min height 3 m in build-campus): a carport, drop-off or fuel canopy. A thin fascia on posts, not
  // a 1.5 m storey hanging over the drive with nothing under it.
  const canopy = !part && !!b.minHeight && b.minHeight < 6 && H - b.minHeight <= 2.5;
  const y0 = part ? part.top - 0.05 : canopy ? top - 0.5 : b.minHeight ? Math.min(top - 1, Math.max(lo + b.minHeight, hi + 2.4)) : base; // a wing over a drive clears the drive where it climbs
  const fk = facOverride ?? facadeFor(b, r);
  const fac = facadeTex(fk);
  const g = k.g[fk];
  const tints = TINTS[fk];
  const wallCol = part?.wallCol ?? b.tint ?? (b.color && fk !== "glass" ? mixHex(b.color, tints[0], 0.35) : tints[(r() * tints.length) | 0]);
  g.setCol(opts?.wall ? wallTrue(fk, opts.wall) : wallCol); // wall: the masonry's own colour (a buff building on the red brick facade)
  const uOff = part?.uOff ?? Math.floor(r() * fac.bays) * fac.bayW;
  // One window row per real storey: when the building knows its storey count, stretch the facade so its floorH
  // matches the storey height (walls minus the parapet), within reason.
  const vs = part ? part.vs : b.levels && b.levels > 0 ? Math.min(1.35, Math.max(0.75, fac.floorH / Math.max(2.4, (H - (b.roof === "flat" || !b.roof ? 1.2 : 0.4)) / b.levels))) : 1;
  const vBase = part?.vBase ?? lo - (Math.floor(r() * fac.floors) * fac.floorH) / vs;
  walls(canopy ? k.g.plain.setCol("#d6d2ca") : g, outer, y0, top, vBase, canopy ? null : fac, uOff, 3, vs, b.features?.includes("stairtower") ? towerEdge : undefined);
  for (const h of holes) walls(g, h, y0, top, vBase, fac, uOff, 3, vs);
  if (b.minHeight) cap(k.g.plain.setCol("#6d6a66"), outer, holes, y0, false);
  if (canopy) {
    // posts at the corners and every 7 m or less along the edges, 0.3 m in from the edge
    const post = k.g.plain.setCol("#8a8c8e"), [cx, cz] = centroid(outer);
    let last: XZ | null = null;
    for (let i = 0; i < outer.length; i++) {
      const a = outer[i], c = outer[(i + 1) % outer.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), m = Math.max(1, Math.ceil(L / 7));
      for (let j = 0; j < m; j++) {
        let x = a[0] + ((c[0] - a[0]) * j) / m, z = a[1] + ((c[1] - a[1]) * j) / m;
        if (last && Math.hypot(x - last[0], z - last[1]) < 1.5) continue;
        last = [x, z];
        // 0.3 m in, or 0.4 m out where that is on a drive or walk (the drive runs under it); none on the paving
        const d = Math.hypot(cx - x, cz - z) || 1, ux = (cx - x) / d, uz = (cz - z) / d;
        const off = [0.3, -0.4].find((o) => { const s = k.world.surfaceAt(x + ux * o, z + uz * o); return s !== "road" && s !== "path"; });
        if (off === undefined) continue;
        x += ux * off;
        z += uz * off;
        const gy = k.world.heightAt(x, z) - 0.1;
        if (y0 - gy > 0.5) post.box(x, gy, z, 0.22, y0 - gy, 0.22);
      }
    }
  }
  const trim = b.trim ?? TRIM[fk] ?? "#cfc8ba";
  const ob = obb(outer);
  const fill = area / Math.max(1, ob.L * ob.W);
  const detail = k.quality !== "low";

  // Stone water table at the base of masonry buildings.
  if (detail && !b.minHeight && !part && MASONRY.has(fk)) {
    const out = offset(outer, 0.08);
    walls(k.g.ashlar.setCol(fk === "stone" ? "#b8a888" : fk === "modbrick" ? "#8f8a84" : "#c9c0ae"), out, base, lo + 0.7, base, null);
    band(k.g.ashlar, outer, out, lo + 0.7, true);
  }

  let roofTop = top;
  const pitched = (b.roof === "gable" || b.roof === "hip") && fk !== "glass" && fk !== "garage";
  const onObb = pitched && fill > 0.8 && outer.length <= 12;
  // L/T/H-shaped and bent pitched buildings: one ridge per wing, all at the widest wing's slope
  const split = pitched && !onObb ? wings(outer, holes) : null;
  const ws = split && split.cover > 0.78 ? split.wings : [];
  if (onObb) {
    // Pitched roof on the oriented rectangle.
    const rh = b.roofHeight ?? Math.min(ob.W * 0.42, 9), shingle = HOUSE_ROOFS[(r() * HOUSE_ROOFS.length) | 0];
    roofTop = top + rh;
    pitchedRoof(k, ob, top, rh, b.roof === "hip", b.style ? slateTint(fk) : shingle, g.setCol(wallCol), fac, vBase, uOff, vs);
    cap(k.g.plain.setCol("#3a3a3a"), outer, holes, top - 0.05);
  } else if (ws.length) {
    const wMax = Math.max(...ws.map((w) => w.W));
    const rh = b.roofHeight ?? Math.min(wMax * 0.42, 9);
    roofTop = top + rh;
    const col = b.style ? slateTint(fk) : HOUSE_ROOFS[(r() * HOUSE_ROOFS.length) | 0];
    for (const w of ws) pitchedRoof(k, w, top, (rh * w.W) / wMax, b.roof === "hip", col, g.setCol(wallCol), fac, vBase, uOff, vs, w, w.W > 6.5 && b.features?.includes("coping") ? trim : undefined);
    cap(k.g.roofFlat.setCol("#8d8a86"), outer, holes, top - 0.05);
  } else if (pitched || b.roof === "hip") {
    // Complex footprint: mansard (sloped band up to an inset flat top).
    const d = Math.min(ob.W * 0.28, 3.5);
    const rh = Math.min(b.roofHeight ?? d * 1.1, 5);
    const inner = offset(outer, -d);
    if (signedArea(inner) > area * 0.08) {
      roofTop = top + rh;
      const sg = k.g.slate.setCol(b.style ? slateTint(fk) : "#ffffff");
      for (let i = 0; i < outer.length; i++) {
        const j = (i + 1) % outer.length;
        const a = outer[i], bb = outer[j], ia = inner[i], ib = inner[j];
        const L = Math.hypot(bb[0] - a[0], bb[1] - a[1]);
        const ex = bb[1] - a[1], ez = -(bb[0] - a[0]);
        sg.quadOut([a[0], top, a[1]], [bb[0], top, bb[1]], [ib[0], top + rh, ib[1]], [ia[0], top + rh, ia[1]], ex, 1, ez, [0, 0, L, 0, L, Math.hypot(d, rh), 0, Math.hypot(d, rh)]);
      }
      cap(k.g.roofFlat.setCol("#e0ddd6"), inner, undefined, top + rh);
      // eave trim
      const eo = offset(outer, 0.3);
      walls(k.g.plain.setCol(trim), eo, top - 0.35, top + 0.05, 0, null);
      band(k.g.plain, outer, eo, top - 0.35, false);
      band(k.g.plain, outer, eo, top + 0.05, true);
    } else flatRoof(k, outer, holes, top, trim, fk, detail, r, ob, opts?.noRoofDetail);
  } else {
    flatRoof(k, outer, holes, top, trim, fk, detail, r, ob, opts?.noRoofDetail);
    if (b.roof === "dome") {
      const [cx, cz] = centroid(outer);
      const rad = Math.min(ob.W * 0.32, b.roofHeight ?? 8);
      const drum = new THREE.CylinderGeometry(rad * 1.04, rad * 1.04, rad * 0.5, 24, 1, true);
      k.g.ashlar.setCol(trim).add(drum, new THREE.Matrix4().makeTranslation(cx, top + 0.9 + rad * 0.25, cz));
      const dome = new THREE.SphereGeometry(rad, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      k.g.seam.setCol("#7fb5a0").add(dome, new THREE.Matrix4().makeTranslation(cx, top + 0.9 + rad * 0.5, cz), "geo", 8);
      drum.dispose();
      dome.dispose();
      roofTop = top + rad * 1.5;
    } else if (b.roof === "spire") {
      const [cx, cz] = centroid(outer);
      const s = Math.min(ob.W * 0.3, 6), sh = b.roofHeight ?? s * 3;
      const cone = new THREE.ConeGeometry(s * 0.7, sh, 4, 1, true);
      k.g.slate.setCol("#ffffff").add(cone, new THREE.Matrix4().compose(new THREE.Vector3(cx, top + 0.9 + sh / 2, cz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ob.yaw + Math.PI / 4), new THREE.Vector3(1, 1, 1)));
      cone.dispose();
      roofTop = top + sh;
    }
  }

  // LiDAR parts rise from the main body (they share its facade, colour and window rows).
  if (b.parts && !part)
    for (const p of b.parts) {
      try {
        buildGeneric(k, { id: b.id, poly: p.poly, height: p.height, roof: p.roof, roofHeight: p.roofHeight, kind: b.kind, style: b.style, trim: b.trim, color: b.color }, fk, { noRoofDetail: opts?.noRoofDetail || p.roof !== "flat", part: { lo, top, vBase, uOff, wallCol, vs } });
      } catch (e) {
        console.warn("building part failed", b.id, e);
      }
    }
  if (part) {
    addColliders(k, outer, undefined, top - 1, (roofTop + top) / 2 + 0.6);
    return;
  }

  // Entrances: doors, steps and what interiors.ts walks you through (doors.ts).
  const door = part ? undefined : buildingDoors(opts?.near ?? k, b, { fk, ...opts?.door, main: opts?.landing && { landing: opts.landing } }); // landing: a porch floor (building-from-spec.ts); near: doors drawn close up only (nearKit)
  // Real campus buildings: towers, crenels, cupolas, porches... and a name sign over the door.
  if (b.style) {
    roofTop = buildFeatures({ k, b, vBase, vs, fk, wallCol, trim, outer, ob, lo, top, roofTop, pitched: onObb || ws.length > 0, ridge: ws[0] ?? ob, r, door });
    if (door) nameSign(k, b, door, top, fk);
  }

  const yTop = (roofTop + top) / 2 + 0.6;
  addColliders(k, outer, holes, y0, yTop);
}

function addColliders(k: Kit, outer: XZ[], holes: XZ[][] | undefined, y0: number, y1: number) {
  const boxes = polyColliders(outer, holes, y0, y1, 0.9);
  for (const c of boxes) k.colliders.push(c);
}

function mixHex(a: string, b: string, t: number) {
  try {
    return "#" + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
  } catch {
    return b;
  }
}

function flatRoof(k: Kit, outer: XZ[], holes: XZ[][], top: number, trim: string, fk: FacadeKind, detail: boolean, r: () => number, ob: ReturnType<typeof obb>, noDetail?: boolean | "bare") {
  cap(k.g.roofFlat.setCol(r() < 0.5 ? "#ffffff" : "#e6e2da"), outer, holes, top);
  if (noDetail === "bare") return; // no parapet: the caller adds its own eave
  // Parapet with coping (and a cornice band on masonry).
  const ph = fk === "house" ? 0.3 : 0.9;
  const out = offset(outer, 0.18);
  const pg = k.g.plain.setCol(trim);
  const deep = fk === "brick" || fk === "stone" || fk === "gothic" || fk === "georgian" || fk === "limestone";
  walls(pg, out, top - (deep ? 0.7 : 0.25), top + ph, 0, null);
  walls(pg, rev(outer), top, top + ph, 0, null);
  band(pg, outer, out, top + ph, true);
  band(pg, outer, out, top - (deep ? 0.7 : 0.25), false);
  for (const h of holes) {
    walls(pg, h, top, top + ph, 0, null);
  }
  if (detail && !noDetail && ob.L > 14 && ob.W > 10 && fk !== "house") {
    // Rooftop mechanical units.
    const n = 1 + Math.floor(r() * 3);
    k.g.plain.setCol("#9b9d9f");
    for (let i = 0; i < n; i++) {
      const lx = (r() - 0.5) * ob.L * 0.5, lz = (r() - 0.5) * ob.W * 0.4;
      const c = Math.cos(ob.yaw), s = Math.sin(ob.yaw);
      const x = ob.cx + lx * c + lz * s, z = ob.cz - lx * s + lz * c;
      k.g.plain.setCol(i === 0 ? "#a3a5a7" : "#8c8e90").box(x, top, z, 2 + r() * 4, 1.2 + r() * 1.4, 2 + r() * 3, ob.yaw);
    }
  }
}

// Gable or hip roof over an oriented rectangle, with overhang. Gable ends are wall-colored. A wing's buried end
// (wing.wallA / wallB false) gets a plain gable inside the roof it runs into. coping: stone parapet on the gable ends.
function pitchedRoof(k: Kit, ob: OBB, top: number, rh: number, hip: boolean, roofCol: string, wallG: Geo, fac: ReturnType<typeof facadeTex>, vBase: number, uOff: number, vs = 1, wing?: Wing, coping?: string) {
  const c = Math.cos(ob.yaw), s = Math.sin(ob.yaw);
  const P = (lx: number, ly: number, lz: number): [number, number, number] => [ob.cx + lx * c + lz * s, ly, ob.cz - lx * s + lz * c];
  const L = ob.L / 2, W = ob.W / 2, ov = 0.45;
  const sg = k.g.slate.setCol(roofCol === "#3f434a" ? "#ffffff" : roofCol);
  const yE = top - ov * (rh / W);
  // per end: how far the eave and the ridge reach
  const end = (sx: number) => {
    const wall = !wing || (sx > 0 ? wing.wallA : wing.wallB);
    const h = hip && wall;
    return { wall, hip: h, eave: sx * (wall && !(coping && !h) ? L + ov : L), ridge: sx * (h ? Math.max(0, L - W) : wall && !coping ? L + ov : L) };
  };
  const A = end(1), B = end(-1);
  const slope = Math.hypot(W + ov, rh);
  for (const sz of [1, -1]) {
    const uv = [0, 0, A.eave - B.eave, 0, A.ridge - B.eave, slope, B.ridge - B.eave, slope];
    sg.quadOut(P(B.eave, yE, sz * (W + ov)), P(A.eave, yE, sz * (W + ov)), P(A.ridge, top + rh, 0), P(B.ridge, top + rh, 0), sz * s, 1, sz * c, uv);
    // soffit under the overhang
    k.g.plain.setCol("#5b5550").quadOut(P(B.eave, yE, sz * (W + ov)), P(A.eave, yE, sz * (W + ov)), P(A.eave, top, sz * W), P(B.eave, top, sz * W), 0, -1, 0);
    sg.setCol(roofCol === "#3f434a" ? "#ffffff" : roofCol);
  }
  for (const [sx, e] of [[1, A], [-1, B]] as const) {
    const ox = sx * c, oz = -sx * s;
    if (e.hip) {
      sg.triOut(P(sx * (L + ov), yE, W + ov), P(sx * (L + ov), yE, -W - ov), P(e.ridge, top + rh, 0), ox, 1, oz, [0, 0, 2 * (W + ov), 0, W + ov, slope]);
      continue;
    }
    const u0 = uOff, u1 = uOff + ob.W;
    wallG.groundFn = GABLE_SOLID; // plain masonry: no stretched window rows across the triangle
    wallG.triOut(P(sx * L, top, W), P(sx * L, top, -W), P(sx * L, top + rh, 0), ox, 0, oz, [u0, (top - vBase) * vs, u1, (top - vBase) * vs, (u0 + u1) / 2, (top + rh - vBase) * vs]);
    wallG.groundFn = null;
    if (!e.wall) continue;
    const F = new Frame(ob.cx, 0, ob.cz, ob.yaw);
    if (ob.W > 8 && rh > 2.6) F.box(k.g.dark.setCol("#27303a"), sx * (L + 0.02), top + rh * 0.2, 0, 0.06, Math.min(1.7, rh * 0.36), Math.min(1.5, W * 0.22));
    if (!coping) continue;
    // a raised stone parapet up both rakes, a little proud of the wall and the slates
    const g = k.g.ashlar.setCol(coping), t = 0.4;
    const x0 = sx * (L + 0.14), x1 = sx * (L - 0.4);
    for (const sz of [1, -1]) {
      const lo0 = P(x0, top - t * 1.1, sz * (W + 0.5)), lo1 = P(x1, top - t * 1.1, sz * (W + 0.5));
      const hi0 = P(x0, top + t * 0.9, sz * (W + 0.5)), hi1 = P(x1, top + t * 0.9, sz * (W + 0.5));
      const rl0 = P(x0, top + rh - t * 0.9, 0);
      const rh0 = P(x0, top + rh + t * 1.5, 0), rh1 = P(x1, top + rh + t * 1.5, 0), rb1 = P(x1, top + rh - t, 0);
      g.quadOut(lo0, rl0, rh0, hi0, ox, 0, oz);
      g.quadOut(lo1, rb1, rh1, hi1, -ox, 0, -oz);
      g.quadOut(hi0, rh0, rh1, hi1, 0, 1, 0);
      g.quadOut(lo0, hi0, hi1, lo1, sz * s, 0, sz * c);
      g.quadOut(lo0, lo1, rb1, rl0, 0, -1, 0);
    }
  }
}
const GABLE_SOLID = () => 1e4;

// ------------------------------------------------------------------------------------------------

/** Builds in steps (drive it with runSteps / drain from loading.ts); yields the finished group at the end. */
export function* createBuildings(scene: THREE.Scene, world: World, quality: Quality): Generator<THREE.Object3D | void, Buildings, void> {
  const group = new THREE.Group();
  group.name = "buildings";
  const kit = newKit(world, quality);
  const rooms = new RoomBook(Geo); // which building each window belongs to (buildings-glass.ts)
  clearOpenings(); // and where its windows are, for the rooms inside (glass-openings.ts)
  setWallGround((x, z) => world.heightAt(x, z));

  // Landmarks: the largest footprint tagged with a hero id gets the hand-built model.
  const heroFor = new Map<string, Building>();
  for (const b of world.data.buildings) {
    if (!b.landmark || !HERO.has(b.landmark)) continue;
    const cur = heroFor.get(b.landmark);
    if (!cur || Math.abs(signedArea(b.poly)) > Math.abs(signedArea(cur.poly))) heroFor.set(b.landmark, b);
  }
  const heroIds = new Set([...heroFor.values()].map((b) => b.id));
  for (const b of world.data.buildings) {
    const hand = NORTH2[b.id] ?? QUAD_HALLS[b.id]; // hand-built halls north of Euclid, and on the Case Quad
    if (heroIds.has(b.id) && !hand) continue;
    yield;
    rooms.begin(b, world);
    const i0 = kit.doors.length;
    try {
      if (hand) hand(kit, b);
      else if (SPECS[b.id]) buildFromSpec(kit, b, SPECS[b.id], buildGeneric);
      else if (!buildSouth2(kit, b)) buildGeneric(kit, b);
      if (hand && !OPEN.has(b.id)) landmarkDoors(kit, b, i0);
    } catch (e) {
      console.warn("building failed", b.id, e);
    }
  }
  for (const b of heroFor.values()) {
    if (NORTH2[b.id]) continue;
    yield;
    rooms.begin(b, world);
    const i0 = kit.doors.length;
    try {
      if (MASSING_LANDMARKS.has(b.landmark!)) buildMassingLandmark(kit, b);
      else buildLandmark(kit, b);
      landmarkDoors(kit, b, i0);
    } catch (e) {
      console.warn("landmark failed", b.landmark, e);
      buildGeneric(kit, b);
    }
  }
  rooms.end();
  rooms.doors(kit.doors);
  yield;
  try {
    overheadLines(kit); // town-poles.ts: lines the map has no poles for
  } catch (e) {
    console.warn("overhead lines failed", e);
  }
  try {
    yardsFlush(kit); // town-yards.ts: fences, hedges, carts and shrubs, kept off every walk and door way
  } catch (e) {
    console.warn("yards failed", e);
  }
  try {
    buildStreetDetails(kit);
    // carved names sit on stone that weathers: the sign panel takes the same treatment
    for (const o of kit.extra) if (o.name === "bld-signs") patchSnow((o as THREE.Mesh).material as THREE.MeshStandardMaterial);
  } catch (e) {
    console.warn("street details failed", e);
  }
  scanGlass(quadGlass(kit), Src.Lobby);
  finishQuadGlass(kit, rooms.at);

  settleDoors(kit);
  if (process.env.NODE_ENV !== "production") (world as unknown as { drawnDoors?: unknown }).drawnDoors = drawnDoors(kit);
  setWallGround(null);
  yield;
  yield* bakeNightLight(kit, world);
  for (const k of MAT_KEYS) {
    if ((FACADES as string[]).includes(k)) facadeTex(k as FacadeKind); // paint each facade in its own step
    yield;
  }
  const mats = makeMats();
  yield;
  const meshes: THREE.Mesh[] = [];
  for (const key of MAT_KEYS) {
    const geo = kit.g[key];
    if (!geo.count) continue;
    if (key === "window") scanGlass(geo, Src.Atlas);
    else if (key === "dark") scanGlass(geo, Src.Clear, true);
    else if ((FACADES as string[]).includes(key)) {
      const f = facadeTex(key as FacadeKind);
      scanFacade(geo, { tw: f.bayW * f.bays, th: f.floorH * f.floors, panes: f.panes, bays: f.bays, floors: f.floors });
    }
    yield;
    const mesh = new THREE.Mesh(geo.build(key === "dark" || key === "window" || (FACADES as string[]).includes(key) ? rooms.at : undefined), mats.m[key]);
    mesh.name = "bld-" + key;
    mesh.castShadow = key !== "window";
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    meshes.push(mesh);
    group.add(mesh);
  }
  // near detail by square (nearKit): shown when the camera comes within LOD_NEAR m of the square
  const cells: { x0: number; z0: number; meshes: THREE.Mesh[]; on: boolean }[] = [];
  // plain parts close up include shrubs and hedges that give way to a body (town-yards.ts marks them)
  const nearPlain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  patchSnow(nearPlain);
  bendMarked(nearPlain, true);
  for (const c of kit.cells.values()) {
    const cell = { x0: c.x0, z0: c.z0, meshes: [] as THREE.Mesh[], on: true };
    for (const key of MAT_KEYS) {
      const geo = c.g[key];
      if (!geo.count) continue;
      if (key === "dark") scanGlass(geo, Src.Clear, true); // door glass, as in the shared meshes
      const mesh = new THREE.Mesh(geo.build(key === "dark" || key === "window" || (FACADES as string[]).includes(key) ? rooms.at : undefined), key === "plain" ? nearPlain : mats.m[key]);
      mesh.name = "bld-near-" + key;
      mesh.castShadow = key !== "window";
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      meshes.push(mesh);
      cell.meshes.push(mesh);
      group.add(mesh);
    }
    cells.push(cell);
    yield;
  }
  group.userData.lod = { cells, size: LOD_CELL, near: LOD_NEAR }; // building-audit counts the worst view
  specTexture(); // every building's glass spec, face parts included, now that all walls are built
  for (const o of kit.extra) group.add(o);

  // Night glow sprites at entrances / lamps (one Points draw call).
  let glowPts: THREE.Points | null = null;
  let glowMat: THREE.PointsMaterial | null = null;
  if (kit.lights.length) {
    const pos = new Float32Array(kit.lights.length * 3);
    const col = new Float32Array(kit.lights.length * 3);
    const c = new THREE.Color();
    kit.lights.forEach((l, i) => {
      pos.set([l.x, l.y, l.z], i * 3);
      c.set(l.color);
      col.set([c.r, c.g, c.b], i * 3);
    });
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    gg.setAttribute("color", new THREE.BufferAttribute(col, 3));
    glowMat = new THREE.PointsMaterial({ size: 3.2, map: glowSprite(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, sizeAttenuation: true });
    glowPts = new THREE.Points(gg, glowMat);
    glowPts.frustumCulled = false;
    glowPts.visible = false;
    group.add(glowPts);
  }

  world.addColliders(kit.colliders);
  group.userData.doors = kit.doors; // dev audits read door sills from the scene graph
  yield group;
  scene.add(group);

  let lastNight = -1;
  return {
    group,
    update(_dt: number, camPos: THREE.Vector3, night: number) {
      for (const c of cells) {
        const dx = Math.max(c.x0 - camPos.x, 0, camPos.x - c.x0 - LOD_CELL), dz = Math.max(c.z0 - camPos.z, 0, camPos.z - c.z0 - LOD_CELL);
        const d = Math.hypot(dx, dz), on = c.on ? d < LOD_NEAR + 15 : d < LOD_NEAR;
        if (on === c.on) continue;
        c.on = on;
        for (const m of c.meshes) m.visible = on;
      }
      glassTick(night);
      if (Math.abs(night - lastNight) < 0.002) return;
      lastNight = night;
      const n = THREE.MathUtils.smoothstep(night, 0.15, 0.85);
      // lit windows read warm and bright but stay below white (1.5 blew whole glass floors out to white)
      for (const m of mats.glow) m.emissiveIntensity = n * 0.8;
      mats.m.dark.emissiveIntensity = n * 0.5;
      for (const o of kit.extra) if (o.userData.glow) ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = n * o.userData.glow * 0.6;
      if (glowMat && glowPts) {
        glowMat.opacity = n * 0.45;
        glowPts.visible = n > 0.01;
      }
    },
    dispose() {
      scene.remove(group);
      for (const m of meshes) m.geometry.dispose();
      for (const m of Object.values(mats.m)) m.dispose();
      nearPlain.dispose();
      for (const o of kit.extra)
        o.traverse((x) => {
          const mm = x as THREE.Mesh;
          if (mm.geometry) mm.geometry.dispose();
          const mt = mm.material as THREE.MeshStandardMaterial | undefined;
          if (mt) {
            mt.map?.dispose();
            mt.dispose();
          }
        });
      if (glowPts) {
        glowPts.geometry.dispose();
        glowMat?.dispose();
      }
      // facade/roof textures are module-cached and shared; keep them for the next mount.
    },
    // Extra (not in contracts): 0..1 snow on roofs and ledges.
    setSnow(s: number) {
      snowUniform.value = s;
    },
    colliderCount: kit.colliders.length,
  } as Buildings & { setSnow(s: number): void; colliderCount: number };
}

// Fronts that are floodlit at night; every other building only spills a little window light on the ground beside it.
const FLOODLIT: Partial<Record<LandmarkId, number>> = { severance: 2.6, cma: 2.2, amasa: 1.8, adelbert: 1.5, ksl: 1, allen: 1.3, thwing: 0.8, moca: 0.7, cmnh: 0.8, cbg: 0.8, harcourt: 0.6, guilford: 0.6, tink: 0.8, pbl: 1.1 };

function* bakeNightLight(kit: Kit, world: World): Generator<void, void, void> {
  for (const l of kit.lights) addLampLight({ x: l.x, z: l.z, ch: 0, e: 3, h: 3, r: 8 + l.r });
  for (const l of FAIR_LAMPS) addLampLight({ ...l, ch: 0, h: 3.2 });
  for (const b of world.data.buildings) {
    const flood = (b.landmark && FLOODLIT[b.landmark]) || 0;
    const n = b.poly.length;
    for (let i = 0; i < n; i++) {
      const p = b.poly[i], q = b.poly[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.round(L / 4));
      for (let s = 0; s < m; s++) {
        const x = p[0] + ((q[0] - p[0]) * s) / m, z = p[1] + ((q[1] - p[1]) * s) / m;
        addLampLight({ x, z, ch: 2, e: flood || 0.22, h: 4, r: 7 });
      }
    }
  }
  yield;
  yield* bakeLampMap(world);
}

let spriteTex: THREE.CanvasTexture | null = null;
function glowSprite() {
  if (spriteTex) return spriteTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.25, "rgba(255,255,255,0.5)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  spriteTex = new THREE.CanvasTexture(c);
  return spriteTex;
}

export type { Collider };
