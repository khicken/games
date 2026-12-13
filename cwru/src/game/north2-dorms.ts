// The first-year houses north of Euclid (1960s): four-storey tan brick boxes with ribbon windows and a white roof edge.
import type { Building } from "./contracts";
import { groundRange, type Kit } from "./buildings-kit";
import { positive } from "./buildings-shape";
import { Frame } from "./buildings-geo";
import { course, flat, lights, mass, massCol } from "./north2-kit";

const house = (brick: string, panel: string) => (k: Kit, b: Building) => {
  const O = positive(b.poly), g0 = groundRange(k.world, O).lo, h = b.height, top = g0 + h;
  const n = Math.max(3, Math.round(h / 3.2)), fh = (h - 0.6) / n;
  mass(k, O, g0 - 1.5, top, "buff", brick);
  massCol(k, O, g0 - 1.5, top + 0.5);
  course(k, O, g0 - 1.5, g0 + 0.35, 0.06, "#b9b3a8", "plain");
  course(k, O, top - 0.55, top, 0.14, "#eceae4", "plain");
  flat(k, O, top, 0.4, "#eceae4", "#dcdbd6", "plain");
  // long sides get ribbons of windows, the narrow end walls stay mostly blank brick
  const L = O.map((p, i) => Math.hypot(O[(i + 1) % O.length][0] - p[0], O[(i + 1) % O.length][1] - p[1]));
  O.forEach((a, i) => {
    const c = O[(i + 1) % O.length], len = L[i];
    if (len < 4) return;
    const F = new Frame(a[0], 0, a[1], Math.atan2(-(c[1] - a[1]), c[0] - a[0])), m = Math.max(1, Math.round((len - 2) / 5.6));
    for (let f = 0; f < n; f++) {
      const y = g0 + 0.95 + f * fh;
      for (let q = 0; q < m; q++) {
        const x = 1 + ((len - 2) * (q + 0.5)) / m, w = Math.min(3.9, (len - 2) / m - 0.7);
        if (w < 1.4) continue;
        F.box(k.g.plain.setCol(panel), x, y - 0.06, -0.02, w + 0.2, fh - 1.1, 0.08);
        lights(k, F, x, y + 0.1, Math.max(2, Math.round(w / 1.25)), w / Math.max(2, Math.round(w / 1.25)) - 0.12, 1.45, { frame: "#e6e2d8", z: -0.06 });
      }
    }
  });
};

export const tanHouse = house("#e8d6bc", "#d9c3a0"); // compare sheets (Juniper and E 115th, 2022-2026): pale cream brick, tan panels under the windows
export const greyHouse = house("#dcc6b6", "#e9e4d8");
