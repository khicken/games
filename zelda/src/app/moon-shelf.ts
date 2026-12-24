import type { World } from "./contracts";
import { worldData } from "./world";
import { GRID_N, LO_N } from "./world-gen";
import { WORLD } from "./contracts";

// Moon prototype: carve a broad shallow shelf off the south shore, where the drowned village stands. It edits the
// generated world in place before the terrain meshes and textures are built, so nothing changes without ?moon=1.

/** Seabed depth along z off the shelf: [z, height]. */
const PROFILE: readonly (readonly [number, number])[] = [
  [556, 0.45], [562, -0.3], [567, -0.8], [573, -1.9], [580, -4.0], [587, -4.8], [600, -5.6], [614, -6.3], [628, -6.9], [634, -8.2], [640, -13],
];
const X0 = -112, X1 = 34, FADE = 48;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function profile(z: number): number {
  const P = PROFILE;
  if (z <= P[0][0]) return P[0][1];
  for (let i = 0; i < P.length - 1; i++) {
    if (z <= P[i + 1][0]) return P[i][1] + ((P[i + 1][1] - P[i][1]) * (z - P[i][0])) / (P[i + 1][0] - P[i][0]);
  }
  return P[P.length - 1][1];
}

export function carveShelf(world: World): void {
  const data = worldData(world);
  if (!data) return;
  const { height, normal, heightLo, splatA, splatB, chunkMin, chunkMax, noise: N } = data;
  const H = WORLD.half;
  const zMin = 548, x0 = X0 - FADE, x1 = X1 + FADE;
  for (let z = zMin; z <= H; z++) {
    for (let x = x0; x <= x1; x++) {
      const k = (z + H) * GRID_N + (x + H);
      const w = smooth(x0, X0, x) * smooth(x1, X1, x) * smooth(zMin, 560, z);
      if (w <= 0) continue;
      // sand bars and runnels; the village street stays flatter
      const rough = 0.22 + 0.5 * smooth(8, 30, Math.abs(x + 38));
      const t = profile(z) + rough * N.n(x / 11, z / 11) + 0.12 * N.n(x / 3.5, z / 3.5);
      height[k] += (t - height[k]) * w;
    }
  }
  const at = (x: number, z: number) => height[clamp(z + H, 0, GRID_N - 1) * GRID_N + clamp(x + H, 0, GRID_N - 1)];
  for (let z = zMin - 2; z <= H; z++) {
    for (let x = x0 - 2; x <= x1 + 2; x++) {
      const nx = at(x - 1, z) - at(x + 1, z), nz = at(x, z - 1) - at(x, z + 1);
      const inv = 1 / Math.sqrt(nx * nx + 4 + nz * nz);
      const k = ((z + H) * GRID_N + (x + H)) * 4;
      normal[k] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      normal[k + 1] = Math.round((2 * inv * 0.5 + 0.5) * 255);
      normal[k + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
    }
  }
  for (let j = (zMin - 2 + H) >> 1; j < LO_N; j++) {
    for (let i = (x0 - 2 + H) >> 1; i <= (x1 + 2 + H) >> 1; i++) {
      const k = j * LO_N + i;
      const h = height[j * 2 * GRID_N + i * 2];
      heightLo[k] = h;
      if (h < 1.5) {
        splatA[k * 4] = 255;
        splatA[k * 4 + 1] = 0;
        splatA[k * 4 + 2] = 0;
        splatA[k * 4 + 3] = 0;
        splatB[k * 4 + 3] = 0;
      }
    }
  }
  const C = WORLD.chunks, S = WORLD.chunk;
  for (let cz = C - 2; cz < C; cz++) {
    for (let cx = 0; cx < C; cx++) {
      let mn = 1e9, mx = -1e9;
      for (let iz = cz * S; iz <= cz * S + S; iz++) {
        for (let ix = cx * S; ix <= cx * S + S; ix++) {
          const v = height[iz * GRID_N + ix];
          if (v < mn) mn = v;
          if (v > mx) mx = v;
        }
      }
      chunkMin[cz * C + cx] = mn;
      chunkMax[cz * C + cx] = mx;
    }
  }
}
