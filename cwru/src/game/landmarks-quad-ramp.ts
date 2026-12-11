// The switchback walk between Tomlinson and the Susi Building, from the quad down to MLK: zigzag concrete lanes with round
// turns on the Tomlinson side and short landings along Susi's wall. Traced from the county's fall 2026 aerial, where it was
// nearly finished (yellow curing blankets still on the lower lanes). Widths and kerbs are in the aerial; the handrail and the
// last stretch to the MLK sidewalk are guesses.
import type { XZ } from "./contracts";
import type { Kit } from "./buildings-kit";

type P = [number, number, 1?]; // a 1 marks the start of a level stretch (turns and landings)
const LINE: P[] = [
  [-88.9, 12.2], [-89.6, 15.6], [-91.2, 18, 1], [-93.4, 18.8], [-100.7, 14.4, 1], [-102, 14.1, 1], [-103, 14.9, 1], [-103.1, 16.2], [-97.8, 22],
  [-96.6, 23.1, 1], [-96.2, 24.2, 1], [-96.8, 25.1, 1], [-98, 24.8], [-107, 19.4, 1], [-108.3, 19.2, 1], [-109.2, 20.2, 1], [-109, 21.5],
  [-103, 28], [-101.7, 29.3, 1], [-101.7, 30.5, 1], [-102.6, 30.9, 1], [-103.6, 30.5], [-113.2, 24.7, 1], [-114.4, 24.7, 1], [-115.2, 25.6, 1],
  [-115, 26.9], [-109.4, 33.4], [-108.3, 34.5, 1], [-108.2, 35.7, 1], [-109.2, 36.3, 1], [-110.4, 35.8], [-119, 30.7], [-121.5, 29.9], [-124, 30.6],
  [-125.8, 32.4], [-126.3, 35], [-125.6, 37.5], [-123.8, 41.5], [-124, 45], [-126, 50], [-130.6, 56],
];
const HALF = 1.1, STEP = 0.8;

export function susiRamp(k: Kit) {
  const W = k.world, pts: { p: XZ; s: number; flat: boolean }[] = [];
  let s = 0;
  for (let i = 0; i + 1 < LINE.length; i++) {
    const a = LINE[i], b = LINE[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / STEP));
    for (let j = 0; j < n; j++) pts.push({ p: [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n], s: s + (L * j) / n, flat: !!a[2] && L < 3 });
    s += L;
  }
  pts.push({ p: [LINE[LINE.length - 1][0], LINE[LINE.length - 1][1]], s, flat: false });
  const N = pts.length;
  const edge = pts.map(({ p }, i) => {
    const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(N - 1, i + 1)].p, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
    return { l: [p[0] + nx * HALF, p[1] + nz * HALF] as XZ, r: [p[0] - nx * HALF, p[1] - nz * HALF] as XZ, nx, nz };
  });
  // an even slope over the lanes, level on the turns, lifted wherever the ground would come through; at both ends it lies on the ground
  const first = pts.findIndex((q) => q.s > 3), end = pts.findIndex((q) => q.s > 60 && q.p[1] > 41);
  const need = pts.map(({ p }, i) => Math.max(W.heightAt(...p), W.heightAt(...edge[i].l), W.heightAt(...edge[i].r)) + 0.07);
  const run = pts.map(() => 0);
  for (let i = first + 1; i < N; i++) run[i] = run[i - 1] + (i <= end && !pts[i - 1].flat ? pts[i].s - pts[i - 1].s : 0);
  const y = need.map((v, i) => (i <= first || i >= end ? v : Math.max(v, need[first] + ((need[end] - need[first]) * run[i]) / run[end])));
  for (let pass = 0; pass < 2; pass++)
    for (let i = first + 1; i < end; i++) y[i] = Math.max(y[i], y[i - 1] - 0.125 * (pts[i].s - pts[i - 1].s));
  for (let i = end - 1; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - 0.125 * (pts[i + 1].s - pts[i].s));
  // the last metres down from a raised lower end
  for (let i = end; i < N; i++) y[i] = Math.max(need[i], y[i - 1] - 0.125 * (pts[i].s - pts[i - 1].s));

  // nearest point of the walk: distance and height (skipping the stretch around station `not`)
  const at = (x: number, z: number, not = -99): [number, number] => {
    let bd = 1e9, bh = 0;
    for (let i = 0; i + 1 < N; i++) {
      if (Math.abs(pts[i].s - not) < 4) continue;
      const a = pts[i].p, b = pts[i + 1].p, dx = b[0] - a[0], dz = b[1] - a[1];
      const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u);
      if (d < bd) (bd = d), (bh = y[i] + (y[i + 1] - y[i]) * u);
    }
    return [bd, bh];
  };

  // walkable boxes, row by row
  const C = 0.35;
  for (let z = 11; z < 57; z += C) {
    let x0 = 0, lo = 0, hi = 0, open = false;
    for (let x = -133; x < -86; x += C) {
      const [d, h] = at(x + C / 2, z + C / 2), on = d < HALF + 0.12;
      if (open && (!on || Math.max(hi, h) - Math.min(lo, h) > 0.07)) {
        k.colliders.push({ minX: x0, maxX: x, minZ: z, maxZ: z + C, minY: lo - 0.6, maxY: (lo + hi) / 2 });
        open = false;
      }
      if (on && !open) (open = true), (x0 = x), (lo = hi = h);
      if (on) (lo = Math.min(lo, h)), (hi = Math.max(hi, h));
    }
  }

  const g = k.g.plain, V = (p: XZ, h: number) => [p[0], h, p[1]] as [number, number, number];
  for (let i = 0; i + 1 < N; i++) {
    const a = edge[i], b = edge[i + 1], y0 = y[i], y1 = y[i + 1];
    g.setCol(i % 4 < 2 ? "#cdc9c0" : "#c8c4ba").quadOut(V(a.l, y0), V(b.l, y1), V(b.r, y1), V(a.r, y0), 0, 1, 0);
    if (i >= end || i <= first) continue;
    for (const sd of ["l", "r"] as const) {
      const p = a[sd], q = b[sd], sg = sd === "l" ? 1 : -1, w = 0.16;
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.12 || (q[0] - p[0]) * a.nz * -1 + (q[1] - p[1]) * a.nx < 0) continue; // folded over inside a turn
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      if (at(mx + a.nx * 0.1 * sg, mz + a.nz * 0.1 * sg)[0] < HALF - 0.05) continue; // another lane runs here
      const po: XZ = [p[0] + a.nx * w * sg, p[1] + a.nz * w * sg], qo: XZ = [q[0] + b.nx * w * sg, q[1] + b.nz * w * sg];
      const gr = Math.min(W.heightAt(...po), W.heightAt(...qo)) - 0.3, t0 = y0 + 0.14, t1 = y1 + 0.14;
      g.setCol("#d8d4cb").quadOut(V(p, t0), V(q, t1), V(qo, t1), V(po, t0), 0, 1, 0);
      g.quadOut(V(p, y0), V(q, y1), V(q, t1), V(p, t0), -a.nx * sg, 0, -a.nz * sg);
      g.setCol("#aeaaa1").quadOut(V(po, gr), V(qo, gr), V(qo, t1), V(po, t0), a.nx * sg, 0, a.nz * sg);
      if (y0 - gr < 0.95) continue; // a handrail where the ground drops away
      const m = k.g.plain.setCol("#4d4440"), rx = mx + a.nx * 0.08 * sg, rz = mz + a.nz * 0.08 * sg, L = Math.hypot(q[0] - p[0], q[1] - p[1]), yaw = Math.atan2(-(q[1] - p[1]), q[0] - p[0]), ym = (y0 + y1) / 2;
      for (const h of [0.5, 0.95]) m.box(rx, ym + h, rz, L + 0.05, 0.05, 0.05, yaw);
      if (i % 2 === 0) m.box(p[0] + a.nx * 0.08 * sg, y0, p[1] + a.nz * 0.08 * sg, 0.05, 0.98, 0.05, yaw);
      for (const u of [0.25, 0.75]) {
        const cx = p[0] + (q[0] - p[0]) * u + a.nx * 0.12 * sg, cz = p[1] + (q[1] - p[1]) * u + a.nz * 0.12 * sg, hx = Math.abs(q[0] - p[0]) / 4 + 0.02, hz = Math.abs(q[1] - p[1]) / 4 + 0.02;
        k.colliders.push({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, minY: ym, maxY: ym + 1 });
      }
    }
  }
}
