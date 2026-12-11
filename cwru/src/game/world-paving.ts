// The top of the paving as drawn, for anything that stands on it. Roads and walks are ribbons laid a few cm (up to
// 27 cm over a crest) above the terrain mesh, so feet, wheels and docks placed on the bare terrain height sink into
// them. world-paths.ts hands over the triangles it draws; at() reads the highest one over a point, exactly.

const CELL = 4; // m

export interface Paving {
  /** Height of the paving at a point, NaN where there is none. */
  at(x: number, z: number): number;
}

/** pos = xyz per vertex, idx = 3 per triangle (both copied). */
export function createPaving(parts: { pos: ArrayLike<number>; idx: ArrayLike<number> }[]): Paving {
  let nt = 0;
  for (const p of parts) nt += p.idx.length / 3;
  const T = new Float32Array(nt * 9);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, o = 0;
  for (const p of parts)
    for (let k = 0; k < p.idx.length; k++) {
      const v = p.idx[k] * 3, x = p.pos[v], z = p.pos[v + 2];
      T[o++] = x;
      T[o++] = p.pos[v + 1];
      T[o++] = z;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
  if (!nt) return { at: () => NaN };
  const nx = Math.floor((x1 - x0) / CELL) + 1, nz = Math.floor((z1 - z0) / CELL) + 1;
  // cells in two passes (count, then fill): start[c]..start[c + 1] in `list`
  const start = new Uint32Array(nx * nz + 1);
  const cells = (t: number, f: (c: number) => void) => {
    const k = t * 9;
    const i0 = Math.floor((Math.min(T[k], T[k + 3], T[k + 6]) - x0) / CELL), i1 = Math.floor((Math.max(T[k], T[k + 3], T[k + 6]) - x0) / CELL);
    const j0 = Math.floor((Math.min(T[k + 2], T[k + 5], T[k + 8]) - z0) / CELL), j1 = Math.floor((Math.max(T[k + 2], T[k + 5], T[k + 8]) - z0) / CELL);
    for (let j = j0; j <= Math.min(j1, nz - 1); j++) for (let i = i0; i <= Math.min(i1, nx - 1); i++) f(j * nx + i);
  };
  for (let t = 0; t < nt; t++) cells(t, (c) => start[c + 1]++);
  for (let c = 0; c < nx * nz; c++) start[c + 1] += start[c];
  const list = new Uint32Array(start[nx * nz]), fill = start.slice();
  for (let t = 0; t < nt; t++) cells(t, (c) => (list[fill[c]++] = t * 9));

  return {
    at(x, z) {
      const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL);
      if (!(i >= 0 && j >= 0 && i < nx && j < nz)) return NaN;
      let best = NaN;
      const c = j * nx + i;
      for (let n = start[c]; n < start[c + 1]; n++) {
        const k = list[n];
        const ax = T[k], az = T[k + 2], bx = T[k + 3], bz = T[k + 5], cx = T[k + 6], cz = T[k + 8];
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (det > -1e-9 && det < 1e-9) continue;
        const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, l3 = 1 - l1 - l2;
        if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
        const y = l1 * T[k + 1] + l2 * T[k + 4] + l3 * T[k + 7];
        if (!(y <= best)) best = y;
      }
      return best;
    },
  };
}
