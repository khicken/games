// Landmarks built from measured massing (USGS 3DEP LiDAR) rather than by hand. See scripts/pbl-roof.mjs.
import * as THREE from "three";
import type { Building } from "./contracts";
import { steelColor, type Kit } from "./buildings-kit";
import { buildGeneric } from "./buildings";
import { fit } from "./landmarks-kit";
import { PBL_ROOF } from "./data/pbl-roof";

/** Landmarks this file builds (checked before the hand-built HERO set). */
export const MASSING_LANDMARKS = new Set(["pbl"]);

export function buildMassingLandmark(k: Kit, b: Building) {
  if (b.landmark === "pbl") return pblLidar(k, b);
  return buildGeneric(k, b);
}

// ------------------------------------------------------------------------------------------------
// Peter B. Lewis Building (Gehry, 2002): a brick body about four storeys tall, under a stainless-steel roof that
// rolls up to about 36 m. The brick is the OSM footprint; the steel is the LiDAR first-return surface itself
// (1.5 m grid, lightly smoothed), so every crest and fold sits where the real one does.
// ------------------------------------------------------------------------------------------------
const BRICK = 14; // m: brick parapets measured at 13-15 m around the edge (LiDAR 10th-25th percentile 14-17 m)

function pblLidar(k: Kit, b: Building) {
  const f = fit(k, b);
  buildGeneric(
    k,
    {
      ...b,
      parts: undefined,
      height: BRICK,
      roof: "flat",
      roofHeight: undefined,
      color: "#b8654a",
    },
    "brick",
    { noRoofDetail: true },
  );
  const { x0, z0, step, cols, rows, h } = PBL_ROOF;
  const base = f.lo + BRICK - 0.4; // steel skirts tuck just under the brick parapet
  // Steel cells: measured surface at least 1.5 m above the brick top.
  const steel = (i: number, j: number) =>
    i >= 0 &&
    j >= 0 &&
    i < cols &&
    j < rows &&
    h[j * cols + i] / 10 > BRICK + 1.5;
  // Corner heights: mean of the steel cells around each grid corner, then two smoothing passes.
  const vc = cols + 1,
    vr = rows + 1;
  let V = new Float32Array(vc * vr).fill(NaN);
  for (let j = 0; j < vr; j++)
    for (let i = 0; i < vc; i++) {
      let s = 0,
        n = 0;
      for (const [a, c] of [
        [i - 1, j - 1],
        [i, j - 1],
        [i - 1, j],
        [i, j],
      ])
        if (steel(a, c)) ((s += h[c * cols + a] / 10), n++);
      if (n) V[j * vc + i] = s / n;
    }
  for (let pass = 0; pass < 2; pass++) {
    const S = new Float32Array(V);
    for (let j = 0; j < vr; j++)
      for (let i = 0; i < vc; i++) {
        if (Number.isNaN(V[j * vc + i])) continue;
        let s = 0,
          n = 0;
        for (let b2 = -1; b2 <= 1; b2++)
          for (let a = -1; a <= 1; a++) {
            const ii = i + a,
              jj = j + b2;
            if (ii < 0 || jj < 0 || ii >= vc || jj >= vr) continue;
            const v = V[jj * vc + ii];
            if (!Number.isNaN(v))
              ((s += v * (a || b2 ? 1 : 2)), (n += a || b2 ? 1 : 2));
          }
        S[j * vc + i] = s / n;
      }
    V = S;
  }
  const g = k.g.steel;
  const col = new THREE.Color();
  const X = (i: number) => x0 + i * step,
    Z = (j: number) => z0 + j * step,
    Y = (i: number, j: number) => f.lo + V[j * vc + i];
  // Normal at a corner from central differences of the corner heights.
  const nrm = (i: number, j: number): [number, number, number] => {
    const at = (a: number, c: number) => {
      const v = a >= 0 && c >= 0 && a < vc && c < vr ? V[c * vc + a] : NaN;
      return Number.isNaN(v) ? V[j * vc + i] : v;
    };
    const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * step),
      dz = (at(i, j + 1) - at(i, j - 1)) / (2 * step);
    const l = Math.hypot(dx, 1, dz);
    return [-dx / l, 1 / l, -dz / l];
  };
  const vert = (i: number, j: number) => {
    const n = nrm(i, j);
    steelColor(col, n[0], n[1], n[2], i * 0.11 + j * 0.07);
    g.col.copy(col);
    g.vert(X(i), Y(i, j), Z(j), n[0], n[1], n[2], i / cols, j / rows);
  };
  // Grid x grows east, z grows south: (i,j) -> (i,j+1) -> (i+1,j+1) winds counter-clockwise seen from above.
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      if (!steel(i, j)) continue;
      (vert(i, j), vert(i, j + 1), vert(i + 1, j + 1));
      (vert(i, j), vert(i + 1, j + 1), vert(i + 1, j));
    }
  // Skirts: where a steel cell borders a non-steel one, the sheet folds straight down to the brick.
  const skirt = (
    ia: number,
    ja: number,
    ib: number,
    jb: number,
    nx: number,
    nz: number,
  ) => {
    const ya = Y(ia, ja),
      yb = Y(ib, jb);
    if (ya <= base + 0.2 && yb <= base + 0.2) return;
    steelColor(col, nx, 0, nz, ia * 0.11 + ja * 0.07);
    g.col.copy(col);
    const P = [
      [X(ia), ya, Z(ja)],
      [X(ib), yb, Z(jb)],
      [X(ib), base, Z(jb)],
      [X(ia), base, Z(ja)],
    ];
    for (const q of [0, 1, 2, 0, 2, 3])
      g.vert(
        P[q][0],
        P[q][1],
        P[q][2],
        nx,
        0,
        nz,
        q === 1 || q === 2 ? 1 : 0,
        q >= 2 ? 0 : 1,
      );
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      if (!steel(i, j)) continue;
      if (!steel(i, j - 1)) skirt(i + 1, j, i, j, 0, -1);
      if (!steel(i, j + 1)) skirt(i, j + 1, i + 1, j + 1, 0, 1);
      if (!steel(i - 1, j)) skirt(i, j, i, j + 1, -1, 0);
      if (!steel(i + 1, j)) skirt(i + 1, j + 1, i + 1, j, 1, 0);
    }
}
