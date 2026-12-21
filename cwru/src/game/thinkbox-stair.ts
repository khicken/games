// Sears think[box]: the glass stair tower on the north-west corner. Clear glass on its three outer sides shows a
// switchback stair (two flights a storey, half landings at the outer end, floor landings at the door end), with steel
// rails and lit landing soffits at night. The generic walls of the building leave these sides open (TOWER_EDGES).
import * as THREE from "three";
import type { XZ } from "./contracts";
import { Frame } from "./buildings-geo";
import { cap, type Kit } from "./buildings-kit";
import { offset, positive } from "./buildings-shape";
import { doorLight, pane, quadGlass, sides, slab } from "./building-kit";
import type { Geo } from "./buildings-geo";
import type { GlassSpec } from "./glass-spec";

/** The tower's corners in the OSM footprint; the last to the first runs inside the building (its back wall). */
export const TOWER: XZ[] = [[202.8, 359.5], [197.6, 357.1], [196.1, 360.5], [194, 363.4], [199.6, 366.9]];
const near = (p: XZ, q: XZ) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3;
/** Is the footprint edge a to b one of the tower's glass sides (the building's own wall leaves it out)? */
export const towerEdge = (a: XZ, b: XZ) => {
  const i = TOWER.findIndex((p) => near(p, a)), j = TOWER.findIndex((p) => near(p, b));
  return i >= 0 && j >= 0 && Math.abs(i - j) === 1;
};

/** The tower's glass and stair; walls go from lo - 0.4 to y1, the main roof is at top. */
export function thinkboxStair(k: Kit, lo: number, top: number, y1: number, levels: number, gs: GlassSpec) {
  const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
  // the glass in its own tint (finishQuadGlass leaves coloured entrance glass alone), brighter as entrance glass is
  const tc = new THREE.Color(gs.tint), tk = 0.45 / Math.max(tc.r, tc.g, tc.b, 0.02);
  const ring = offset(positive(TOWER), 0.2);
  const [a, b] = [TOWER[4], TOWER[0]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const S = new Frame(a[0], lo, a[1], Math.atan2(-(b[1] - a[1]) / L, (b[0] - a[0]) / L)); // x along the back wall, inside at -z
  const down = (g: Geo, x0: number, x1: number, z0: number, z1: number, y: number) => g.quadOut(S.p(x0, y, z0), S.p(x1, y, z0), S.p(x1, y, z1), S.p(x0, y, z1), 0, -1, 0);
  const inward = (g: Geo, F: Frame, x0: number, x1: number, y0: number, ya: number, z: number) => g.quadOut(F.p(x0, y0, z), F.p(x1, y0, z), F.p(x1, ya, z), F.p(x0, ya, z), F.s, 0, F.c);

  cap(k.g.roofFlat.setCol("#cfcbc2"), ring, undefined, y1);
  cap(k.g.plain.setCol("#e2e0da"), ring, undefined, y1 - 0.02, false);
  const gy = Math.max(lo, ...ring.map(([x, z]) => k.world.heightAt(x, z))); // the floor covers the ground where it rises
  cap(k.g.plain.setCol("#9a9892"), ring, undefined, gy + 0.03);
  const sh = (top - lo) / levels;
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (const w of sides(ring)) {
    const c = w.F.p(w.L / 2, 0, 0);
    if (Math.hypot(c[0] - mid[0], c[2] - mid[1]) < 0.6) {
      // the back wall: pale plaster, lit at night so the flights and rails stand out against it
      inward(k.g.dark.setCol("#d8d4ca"), w.F, 0, w.L, lo - 0.4, y1, 0.22);
      continue;
    }
    quadGlass(k).col.setRGB(tc.r * tk, tc.g * tk, tc.b * tk);
    pane(k, w.F, 0, w.L, lo - 0.4, y1, 0);
    quadGlass(k).col.setRGB(1, 1, 1);
    // the panelled north side (thinkbox-skin.ts) shows its plain back through the glass
    if (c[2] < 358.6) inward(k.g.plain.setCol("#3a4046"), w.F, 0, w.L - 1.3, lo - 0.4, y1, 0.1);
    // mullions and transoms: the spec's frame colour, width and pane grid
    const f = k.g.plain.setCol(hex(gs.frame)), n = Math.max(1, Math.round(w.L / gs.pane.w)), m = gs.mullion / 2;
    for (let i = 0; i <= n; i++) slab(f, w.F, (w.L * i) / n - m, (w.L * i) / n + m, lo - 0.4, y1, 0.1);
    const rows = Math.max(1, Math.round(sh / gs.pane.h));
    for (let l = 1; l <= levels * rows; l++) slab(f, w.F, 0, w.L, lo + (l * sh) / rows - m, lo + (l * sh) / rows + m, 0.08);
  }

  // switchback in the back wall's frame: floor landings x 5.8..7.85, half landings x 1.15..2.6, flights between
  const xa = 2.6, xb = 5.8, run = xb - xa, lanes = [[-5.45, -3.95], [-3.8, -2.3]] as const;
  const nr = Math.max(8, Math.round(sh / 2 / 0.175)), r = sh / 2 / nr, t = run / (nr - 1);
  const con = k.g.plain, st = k.g.steel, lit = k.g.dark;
  const bar = new THREE.BoxGeometry(1, 1, 1);
  const rail = (x0: number, y0: number, x1: number, ya: number, z: number) => {
    const dx = x1 - x0, dy = ya - y0;
    st.setCol("#4a5056").add(bar, S.m((x0 + x1) / 2, (y0 + ya) / 2, z, 0, Math.hypot(dx, dy), 0.05, 0.05, 0, Math.atan2(dy, dx)));
  };
  const post = (x: number, y: number, z: number) => S.box(st.setCol("#4a5056"), x, y, z, 0.04, 0.95, 0.04);
  for (let fl = 0; fl < levels; fl++) {
    const y = fl * sh;
    if (fl > 0) {
      // floor landing, its soffit lit
      S.box(con.setCol("#b8b6b0"), 6.825, y - 0.25, -2.8, 2.05, 0.25, 5.3);
      down(lit.setCol("#efe8d8"), 5.85, 7.8, -5.4, -0.2, y - 0.26);
      if (fl % 2) doorLight(k, S, 6.8, y + sh - 0.6, -3.4, 1.3, "#fff1d6");
    }
    if (fl === levels - 1) break;
    const hy = y + sh / 2;
    S.box(con.setCol("#b8b6b0"), 1.875, hy - 0.25, -3.875, 1.45, 0.25, 3.15);
    down(lit.setCol("#efe8d8"), 1.2, 2.55, -5.4, -2.35, hy - 0.26);
    // up from the floor landing toward the outer end in the front lane, back up in the rear lane
    for (const [li, [z0, z1]] of lanes.entries()) {
      const yb = li ? hy : y, zc = (z0 + z1) / 2, wz = z1 - z0;
      for (let i = 0; i < nr - 1; i++) {
        const x = li ? xa + (i + 0.5) * t : xb - (i + 0.5) * t;
        S.box(con.setCol(i % 2 ? "#c4c2bc" : "#bebcb6"), x, yb + (i + 1) * r - 0.32, zc, t + 0.01, 0.32, wz);
      }
      const ys = yb + r + 0.95, ye = yb + sh / 2 + 0.95;
      // rails on both sides of each flight: the glass, the gap between the lanes, the open well behind
      for (const z of [z0 + 0.05, z1 - 0.05]) {
        if (li) rail(xa, ys, xb, ye, z);
        else rail(xb, ys, xa, ye, z);
        for (let p = 0; p <= 3; p++) {
          const x = xa + (run * p) / 3, k0 = li ? p / 3 : 1 - p / 3;
          post(x, yb + r + k0 * (sh / 2 - r) - 0.05, z);
        }
      }
    }
  }
  bar.dispose();
}
