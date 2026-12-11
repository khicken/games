// Laid patterns in the paving, traced over the county's spring 2026 aerial: the grey granite cobbles that edge the Case
// Quad lawns, and the dark bands of Toby's Plaza that fold round MOCA. Lines only; world-paths.ts drapes them.

import type { Area, CampusData, XZ } from "./contracts";

const inRing = (x: number, z: number, r: XZ[]) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};
const area2 = (r: XZ[]) => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0);

export interface Line { pts: XZ[]; half: number; offset: number }

/** The lawns of the rebuilt south half of Case Quad. */
const quadLawn = (a: Area) => {
  if (a.kind !== "grass" || a.poly.length < 3) return false;
  const x = a.poly.reduce((s, p) => s + p[0], 0) / a.poly.length, z = a.poly.reduce((s, p) => s + p[1], 0) / a.poly.length;
  return x > -5 && x < 85 && z > 84 && z < 152;
};

/** A course of cobbles 1 m wide, along the edge of each of those lawns. */
export function cobbleEdges(data: CampusData): Line[] {
  return data.areas.filter(quadLawn).map((a) => ({ pts: [...a.poly, a.poly[0]], half: 0.5, offset: area2(a.poly) > 0 ? 0.2 : -0.2 }));
}

const PERIOD = 2.75, BAND = 0.65; // m between bands, and half a band's width
/** Toby's Plaza's dark bands: along Euclid, then across the plaza, then down its east side, mitred where they fold. */
export function plazaBands(data: CampusData): Line[] {
  const plaza = data.areas.find((a) => a.kind === "plaza" && a.name === "Toby's Plaza");
  if (!plaza) return [];
  const holes = [...data.areas.filter((a) => a !== plaza && (a.kind === "grass" || a.kind === "garden")), ...data.buildings].map((o) => o.poly).filter((r) => r.some((p) => inRing(p[0], p[1], plaza.poly)) || plaza.poly.some((p) => inRing(p[0], p[1], r)));
  const on = (x: number, z: number) => inRing(x, z, plaza.poly) && !holes.some((h) => inRing(x, z, h));
  const unit = (x: number, z: number): XZ => [x / Math.hypot(x, z), z / Math.hypot(x, z)];
  const W = unit(-0.82, 0.57), E = unit(1, 0.25), S = unit(0.25, 1); // the three runs' directions
  const F = unit(W[0] + E[0], W[1] + E[1]); // the first fold, from (290.2, -578)
  const step = PERIOD / Math.abs(F[0] * E[1] - F[1] * E[0]);
  const FOLD2 = 290.5 - 541.8; // the second fold: x + z = this
  const out: Line[] = [];
  const run = (p: XZ, d: XZ, len: number, ok: (x: number, z: number) => boolean) => {
    let from: XZ | null = null, last: XZ = p;
    for (let t = 0; t <= len + 0.5; t += 0.5) {
      const q: XZ = [p[0] + d[0] * t, p[1] + d[1] * t], yes = t <= len && on(q[0], q[1]) && ok(q[0], q[1]);
      if (yes && !from) from = q;
      if (!yes && from) {
        if (Math.hypot(last[0] - from[0], last[1] - from[1]) > 0.8) out.push({ pts: [from, last], half: BAND, offset: 0 });
        from = null;
      }
      last = q;
    }
  };
  for (let k = -14; k < 24; k++) {
    const p: XZ = [290.2 + F[0] * step * k, -578 + F[1] * step * k];
    run(p, W, 60, (_, z) => z < -556);
    // across, to the second fold, and on down from there
    const t = (FOLD2 - p[0] - p[1]) / (E[0] + E[1]);
    run(p, E, Math.min(60, Math.max(0, t)), () => true);
    const q: XZ = [p[0] + E[0] * t, p[1] + E[1] * t];
    if (t > 0) run(q, S, 45, (x) => x > 292);
  }
  // past the end of those: the bands south of MOCA lean the other way, and on its west side they run straight
  const A = unit(0.8, -0.6);
  for (let k = 0; k < 14; k++) run([246 + k * PERIOD * 1.67, -511], A, 40, (x, z) => x < 292 && z > -530);
  for (let k = 0; k < 9; k++) run([250, -553 + k * PERIOD], unit(1, 0.2), 22, (x, z) => x < 268 && z > -552 && z < -530);
  return out;
}
