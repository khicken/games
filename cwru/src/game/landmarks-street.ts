// Building-attached street details: CWRU monument signs, Euclid Ave HealthLine BRT stations, and the one
// atlas mesh that draws every text sign (landmark names included).
import { campusFace } from "./type";
import * as THREE from "three";
import type { XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import type { Kit } from "./buildings-kit";
import { pointIn } from "./buildings-shape";
import { colBox, nearestOnPath, signAt } from "./landmarks-kit";
import { ATLAS_W, freeCanvas, packSigns, signPx } from "./sign-pack";

export function buildStreetDetails(k: Kit) {
  cwruSigns(k);
  healthLine(k);
  buildSignAtlas(k);
}

// Is (x, z) clear of buildings and roads (by margin)?
function clear(k: Kit, x: number, z: number, margin: number) {
  for (const b of k.world.data.buildings) {
    const p = b.poly;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const q of p) {
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
    }
    if (x < x0 - margin || x > x1 + margin || z < z0 - margin || z > z1 + margin) continue;
    if (pointIn(p, b.holes, x, z)) return false;
    for (const q of p) if (Math.hypot(q[0] - x, q[1] - z) < margin) return false;
  }
  for (const p of k.world.data.paths) {
    if (p.kind === "footway" || p.kind === "steps" || p.kind === "cycleway") continue;
    for (let i = 0; i + 1 < p.pts.length; i++) {
      const a = p.pts[i], b = p.pts[i + 1];
      const ex = b[0] - a[0], ez = b[1] - a[1];
      const l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / l2));
      if (Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z) < p.width / 2 + margin) return false;
    }
  }
  return true;
}

// Closest approach between two named roads (their intersection).
function crossing(k: Kit, a: RegExp, b: RegExp): XZ | null {
  let best: XZ | null = null, bd = Infinity;
  for (const p of k.world.data.paths) {
    if (!p.name || !b.test(p.name)) continue;
    for (const q of p.pts) {
      const n = nearestOnPath(k.world, a, q[0], q[1]);
      if (!n) return null;
      const d = Math.hypot(n[0] - q[0], n[1] - q[1]);
      if (d < bd) (bd = d), (best = n);
    }
  }
  return bd < 30 ? best : null;
}

function monument(k: Kit, x: number, z: number, faceX: number, faceZ: number) {
  const lo = k.world.heightAt(x, z);
  // local -z faces (faceX, faceZ): -(sin yaw, cos yaw) = dir
  const yaw = Math.atan2(-(faceX - x), -(faceZ - z));
  const F = new Frame(x, lo, z, yaw);
  const g = k.g.ashlar;
  F.box(g.setCol("#a99f90"), 0, -0.3, 0, 9.4, 0.6, 2.4); // planter curb
  F.box(k.g.plain.setCol("#5d7a45"), 0, 0.3, 0, 9.0, 0.08, 2.0);
  F.box(g.setCol("#e6ddcc"), 0, -0.2, 0, 8.0, 1.9, 0.9);
  F.box(g.setCol("#f1eadc"), 0, 1.7, 0, 8.3, 0.25, 1.1);
  for (const sx of [-1, 1]) F.box(k.g.plain.setCol("#8c3b2e"), sx * 4.4, -0.2, 0, 0.9, 2.3, 1.1); // brick piers
  colBox(k, F, 0, 0, 9.4, 2.4, lo - 0.5, lo + 1.95);
  for (const side of [-1, 1]) {
    const Fs = side < 0 ? F : new Frame(x, lo, z, yaw + Math.PI);
    signAt(k, Fs, 0, 0.95, -0.47, 7.4, 1.4, [
      { text: "CASE WESTERN RESERVE", size: 0.34, y: 0.33, weight: "700", family: "Georgia, 'Times New Roman', serif" },
      { text: "UNIVERSITY", size: 0.27, y: 0.68, weight: "700", family: "Georgia, 'Times New Roman', serif" },
    ], "#0a2f5c", "#e6ddcc");
  }
  k.lights.push({ x: x - Math.sin(yaw) * 2, y: lo + 0.4, z: z - Math.cos(yaw) * 2, r: 2, color: "#fff2d8" });
}

function place(k: Kit, cx: number, cz: number, prefer: XZ, r0: number, r1: number): XZ | null {
  const pa = Math.atan2(prefer[1] - cz, prefer[0] - cx);
  for (let r = r0; r <= r1; r += 3)
    for (let i = 0; i < 24; i++) {
      const a = pa + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12);
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (clear(k, x, z, 6)) return [x, z];
    }
  return null;
}

function cwruSigns(k: Kit) {
  const sp: XZ = [k.world.data.spawn.x, k.world.data.spawn.z];
  const x = crossing(k, /Euclid/i, /Adelbert/i);
  if (x) {
    const p = place(k, x[0], x[1], sp, 16, 40);
    if (p) {
      const e = nearestOnPath(k.world, /Euclid/i, p[0], p[1]) ?? x;
      monument(k, p[0], p[1], e[0], e[1]);
    }
  }
  // One on the quad near spawn, facing the spawn point (first thing new players see).
  const yaw = k.world.data.spawn.yaw;
  const fx = sp[0] - Math.sin(yaw) * 16, fz = sp[1] - Math.cos(yaw) * 16;
  const p = place(k, fx, fz, sp, 0, 18);
  if (p) monument(k, p[0], p[1], sp[0], sp[1]);
}

// ------------------------------------------------------------------------------------------------
// HealthLine (RTA bus rapid transit) median stations on Euclid Ave.
// ------------------------------------------------------------------------------------------------
function healthLine(k: Kit) {
  const stops: XZ[] = [];
  for (const re of [/Adelbert/i, /East 115|E\.? 115/i, /Stearns/i, /East 105|E\.? 105/i, /Ford/i, /Mayfield/i]) {
    const x = crossing(k, /Euclid/i, re);
    if (x && stops.every((s) => Math.hypot(s[0] - x[0], s[1] - x[1]) > 250)) stops.push(x);
  }
  for (const s of stops) station(k, s);
}

function station(k: Kit, at: XZ) {
  // Euclid direction at this point
  const a = nearestOnPath(k.world, /Euclid/i, at[0] - 0.01, at[1]);
  let dx = 1, dz = 0;
  for (const p of k.world.data.paths) {
    if (!p.name || !/Euclid/i.test(p.name)) continue;
    for (let i = 0; i + 1 < p.pts.length; i++) {
      const q = p.pts[i], r = p.pts[i + 1];
      const ex = r[0] - q[0], ez = r[1] - q[1], l = Math.hypot(ex, ez);
      const t = ((at[0] - q[0]) * ex + (at[1] - q[1]) * ez) / (l * l);
      if (t >= -0.05 && t <= 1.05 && Math.abs((at[0] - q[0]) * ez - (at[1] - q[1]) * ex) / l < 1) (dx = ex / l), (dz = ez / l);
    }
  }
  void a;
  // station sits 40 m before the intersection, in the median
  const cx = at[0] - dx * 40, cz = at[1] - dz * 40;
  const lo = k.world.heightAt(cx, cz);
  const F = new Frame(cx, lo, cz, Math.atan2(-dz, dx)); // local x along Euclid
  const Lp = 34, Wp = 4.2;
  F.box(k.g.ashlar.setCol("#b9b6ae"), 0, -0.3, 0, Lp, 0.62, Wp);
  F.box(k.g.plain.setCol("#e8c547"), 0, 0.32, -Wp / 2 + 0.3, Lp, 0.02, 0.3); // tactile edge
  F.box(k.g.plain.setCol("#e8c547"), 0, 0.32, Wp / 2 - 0.3, Lp, 0.02, 0.3);
  colBox(k, F, 0, 0, Lp, Wp, lo - 0.5, lo + 0.32);
  for (const sx of [-1, 1]) {
    const x0 = sx * 7;
    // posts
    for (const px of [-4, 4]) {
      F.box(k.g.plain.setCol("#5e6670"), x0 + px, 0.3, 0.8, 0.22, 3.3, 0.22);
      colBox(k, F, x0 + px, 0.8, 0.3, 0.3, lo, lo + 3.6);
    }
    // curved canopy roof (cylinder segment)
    const roof = new THREE.CylinderGeometry(3.4, 3.4, 10, 18, 1, true, -0.85, 1.7);
    k.g.seam.setCol("#e3e7ec").add(roof, F.m(x0, 0.3 + 3.3 - 2.95, 0.3, 0, 1, 1, 1, 0, Math.PI / 2), "geo", 3);
    const under = new THREE.CylinderGeometry(3.35, 3.35, 10, 18, 1, true, -0.85, 1.7);
    // underside: flip by scaling x negative
    k.g.plain.setCol("#c9ced4").add(under, F.m(x0, 0.3 + 3.3 - 2.95, 0.3, 0, -1, 1, 1, 0, Math.PI / 2), "geo", 3);
    roof.dispose();
    under.dispose();
    // glass windscreen on the back
    F.box(k.g.glass.setCol("#e6f2f6"), x0, 0.3, 1.75, 9, 2.4, 0.08);
    // bench
    F.box(k.g.plain.setCol("#7b8088"), x0, 0.3, 1.3, 4, 0.48, 0.5);
    k.lights.push({ ...pt(F.p(x0, 3.1, 0.3)), r: 3, color: "#eaf2ff" });
  }
  // sign pylon
  F.box(k.g.plain.setCol("#3c4148"), Lp / 2 - 1.5, 0.3, 0, 0.7, 3.6, 0.5);
  colBox(k, F, Lp / 2 - 1.5, 0, 0.7, 0.5, lo, lo + 3.9);
  const lines = [
    { text: "HealthLine", size: 0.42, y: 0.38, weight: "700", family: "Helvetica, Arial, sans-serif" },
    { text: "RTA  ·  University Circle", size: 0.2, y: 0.75, family: "Helvetica, Arial, sans-serif" },
  ];
  for (const s of [-1, 1]) {
    const Fs = new Frame(...(F.p(Lp / 2 - 1.5, 0, 0) as [number, number, number]), F.yaw + (s > 0 ? Math.PI / 2 : -Math.PI / 2));
    signAt(k, Fs, 0, 2.9, -0.36, 0.5, 1.0, [{ text: "H", size: 0.62, y: 0.52, weight: "800", family: "Helvetica, Arial, sans-serif" }], "#ffffff", "#6a2c91");
  }
  // name band on the canopy fascia, both sides
  for (const s of [-1, 1]) {
    const Fs = new Frame(cx, lo, cz, F.yaw + (s > 0 ? 0 : Math.PI));
    for (const x0 of [-7, 7]) signAt(k, Fs, x0, 3.1, -2.75, 4.2, 0.38, lines, "#ffffff", "#6a2c91");
  }
}

function pt(p: V3) {
  return { x: p[0], y: p[1], z: p[2] };
}

// ------------------------------------------------------------------------------------------------
// Sign atlas: every Sign becomes one row of a canvas; one mesh, one draw call.
// ------------------------------------------------------------------------------------------------
function buildSignAtlas(k: Kit) {
  if (!k.signs.length) return;
  const AW = ATLAS_W;
  // one cell per different sign (doors share theirs), its pixels by the sign's real height
  const cellOf = new Map<string, number>(), size: { w: number; h: number }[] = [];
  const cells = k.signs.map((s) => {
    const h = signPx(Math.hypot(s.corners[3][0] - s.corners[0][0], s.corners[3][1] - s.corners[0][1], s.corners[3][2] - s.corners[0][2]));
    const key = JSON.stringify([h, s.aspect, s.bg, s.color, s.lines]);
    let i = cellOf.get(key);
    if (i === undefined) cellOf.set(key, (i = size.push({ w: Math.min(AW, Math.round(h * s.aspect)), h }) - 1));
    return i;
  });
  const { at, height } = packSigns(size);
  const c = document.createElement("canvas");
  c.width = AW;
  c.height = height;
  const g = c.getContext("2d")!;
  const pos: number[] = [], uv: number[] = [], nor: number[] = [];
  k.signs.forEach((s, i) => {
    const { w, h: RH } = size[cells[i]];
    const [x0, y0] = at[cells[i]];
    g.save();
    g.translate(x0, 0);
    g.beginPath();
    g.rect(0, y0, w, RH);
    g.clip();
    g.fillStyle = s.bg;
    g.fillRect(0, y0, w, RH);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = s.color;
    for (const l of s.lines) {
      let size = l.size * RH;
      const fam = campusFace(l.family);
      g.font = `${l.weight ?? "500"} ${size}px ${fam}`;
      const mw = g.measureText(l.text).width;
      if (mw > w * 0.92) {
        size *= (w * 0.92) / mw;
        g.font = `${l.weight ?? "500"} ${size}px ${fam}`;
      }
      if (l.text.length > 3) {
        // letter spacing look for engraved caps
        g.fillText(l.text, w / 2, y0 + l.y * RH);
      } else g.fillText(l.text, w / 2, y0 + l.y * RH);
    }
    g.restore();
    const u0 = (x0 + 0.5) / AW, u1 = (x0 + w - 0.5) / AW, v0 = 1 - (y0 + RH - 0.5) / c.height, v1 = 1 - (y0 + 0.5) / c.height;
    const [a, b, cc, d] = s.corners;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const P = [a, b, cc, a, cc, d], U = [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]];
    for (let j = 0; j < 6; j++) {
      pos.push(P[j][0], P[j][1], P[j][2]);
      nor.push(nx, ny, nz);
      uv.push(U[j][0], U[j][1]);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  freeCanvas(t);
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = "bld-signs";
  mesh.receiveShadow = true;
  mesh.userData.glow = 0.35;
  k.extra.push(mesh);
}
