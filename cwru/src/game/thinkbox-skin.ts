// Sears think[box] from outside (Google Earth 3D, 2023): the north stair tower is clad in black and white upright
// panels, the long wall on the railway side is nearly blank, and the south end carries two black name banners.
import type { XZ } from "./contracts";
import type { Kit } from "./buildings-kit";
import type { Frame } from "./buildings-geo";
import { offset, positive } from "./buildings-shape";
import { face, slab, win } from "./north2-kit";
import { sides } from "./north2-nrv";

export function thinkboxSkin(k: Kit, outer: XZ[], lo: number, top: number) {
  // the panelled tower: each storey's panels are out of step with the next, with more white lower down
  const tower = (pts: XZ[], y1: number, pick: (x: number, z: number) => boolean, skip0 = 0) => {
    for (const w of sides(offset(positive(pts), 0.2))) {
      const c = w.F.p(w.L / 2, 0, 0);
      if (w.L < 2 || !pick(c[0], c[2])) continue;
      const n = 8, fh = (y1 - lo) / n, cols = Math.round((w.L - skip0) / 0.62);
      for (let f = 0; f < n; f++)
        for (let i = 0; i < cols; i++) {
          const x0 = ((w.L - skip0) * i) / cols, x1 = ((w.L - skip0) * (i + 1)) / cols, h = Math.sin(i * 12.99 + f * 78.23 + Math.round(c[0])) * 43758.5, r = h - Math.floor(h);
          const white = r < 0.66 - f * 0.07;
          face(k.g.plain.setCol(white ? "#d3dde1" : "#2b3138"), w.F, white ? x0 + 0.12 : x0, white ? x1 - 0.12 : x1, lo + f * fh, lo + (f + 1) * fh, -0.06);
          if (white) for (const [a, b] of [[x0, x0 + 0.12], [x1 - 0.12, x1]]) face(k.g.plain.setCol("#2b3138"), w.F, a, b, lo + f * fh, lo + (f + 1) * fh, -0.06);
        }
      for (let f = 1; f < n; f++) slab(k.g.plain.setCol("#8e989e"), w.F, 0, w.L - skip0, lo + f * fh - 0.05, lo + f * fh + 0.05, 0.1);
    }
  };
  tower([[213.8, 361.7], [204.2, 357.1], [200.9, 364], [210.5, 368.6]], top + 1.3, (x, z) => z < 361 || (x > 212 && z < 366));
  tower([[202.8, 359.5], [197.6, 357.1], [196.1, 360.5], [194, 363.4], [199.6, 366.9]], top + 1.1, (_, z) => z < 358.6, 1.3);
  for (const w of sides(positive(outer))) {
    const c = w.F.p(w.L / 2, 0, 0);
    if (w.L > 50 && c[0] > 210) {
      // the railway side: blank cream wall with a scatter of little windows near the north end
      face(k.g.plain.setCol("#d9cfbd"), w.F, 0, w.L, lo - 1, top - 0.2, -0.1);
      const right = w.F.p(w.L, 0, 0)[2] < w.F.p(0, 0, 0)[2]; // does x run north
      for (const [t, y, h] of [[0.28, 15, 1.9], [0.33, 15, 1.9], [0.28, 18.6, 1.4], [0.33, 18.6, 1.4], [0.72, 15.5, 1.9], [0.79, 15.5, 1.9], [0.72, 19, 1.4], [0.79, 19, 1.4]])
        win(k, w.F, w.L * (right ? t : 1 - t), lo + y, 0.95, h, { trim: "#c9bfae", frame: "#2b2f33", z: -0.12 });
    } else if (w.L > 17 && w.L < 24 && c[2] > 395) {
      for (const [t, s] of [[0.83, "Richey Mixon Building"], [0.5, "Sears think[box]"]] as const) {
        face(k.g.plain.setCol("#15181b"), w.F, w.L * t - 0.75, w.L * t + 0.75, lo + 5, lo + 20.5, -0.5);
        upright(k, w, w.L * t, s, lo + 5.4, lo + 20.1);
      }
    }
  }
}

/** A banner's name, written up the wall: the letters lie on their side and read from the bottom to the top. */
function upright(k: Kit, w: { F: Frame }, x: number, text: string, y0: number, y1: number) {
  const h = 1.3, z = -0.55;
  k.signs.push({ lines: [{ text, size: 0.72, y: 0.52, weight: "700", family: "Helvetica, Arial, sans-serif" }], color: "#f4f4f2", bg: "#15181b", aspect: (y1 - y0) / h, corners: [w.F.p(x - h / 2, y0, z), w.F.p(x - h / 2, y1, z), w.F.p(x + h / 2, y1, z), w.F.p(x + h / 2, y0, z)] });
}
