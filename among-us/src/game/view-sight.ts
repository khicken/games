import type { Box } from "../shared/contracts";

// The visible area as a polygon around the player. No three.js here, so tests can run it in Node.
const ROUND = 160; // even rays; corner rays come on top
const SKIN = 0.35; // m, square to the wall, that the light goes into a blocking box, so its face and top edge stay lit
const BACK = 0.12;
const EPS = 1e-4;

export type Sight = {
  // World xz of the outline, in angle order. The first point repeats at the end.
  readonly points: Float32Array;
  count: number;
  compute(boxes: readonly Box[], x: number, z: number, radius: number): void;
  sees(x: number, z: number): boolean; // from the last computed position, inside the last radius
};
export const MAX_POINTS = 2048;

export function createSight(): Sight {
  const points = new Float32Array(MAX_POINTS * 2);
  const angles = new Float64Array(MAX_POINTS);
  let cap = 256;
  let box = new Float64Array(cap * 4);
  let n = 0;
  let px = 0, pz = 0, r = 0;

  function gather(boxes: readonly Box[]) {
    n = 0;
    const r2 = r * r;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.h < 1.6) continue;
      const dx = px < b.x0 ? b.x0 - px : px > b.x1 ? px - b.x1 : 0;
      const dz = pz < b.z0 ? b.z0 - pz : pz > b.z1 ? pz - b.z1 : 0;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2 || d2 === 0) continue; // far away, or the player is in it
      if (n === cap) {
        cap *= 2;
        const next = new Float64Array(cap * 4);
        next.set(box);
        box = next;
      }
      const o = n++ * 4;
      box[o] = b.x0; box[o + 1] = b.z0; box[o + 2] = b.x1; box[o + 3] = b.z1;
    }
  }

  // Length of the ray up to the first box, plus the skin.
  function cast(a: number): number {
    let dx = Math.cos(a), dz = Math.sin(a);
    if (Math.abs(dx) < 1e-9) dx = 1e-9;
    if (Math.abs(dz) < 1e-9) dz = 1e-9;
    const ix = 1 / dx, iz = 1 / dz;
    // side: how fast the ray crosses the face that it hits, so SKIN and BACK are square to the wall.
    let hit = r, exit = r, side = 1;
    for (let o = 0; o < n * 4; o += 4) {
      const u0 = (box[o] - px) * ix, u1 = (box[o + 2] - px) * ix;
      const v0 = (box[o + 1] - pz) * iz, v1 = (box[o + 3] - pz) * iz;
      const u = u0 < u1 ? u0 : u1, v = v0 < v1 ? v0 : v1;
      const t0 = Math.max(u, v);
      const t1 = Math.min(u0 > u1 ? u0 : u1, v0 > v1 ? v0 : v1);
      if (t0 < 0 || t0 > t1 || t0 >= hit) continue;
      hit = t0;
      exit = t1;
      side = Math.abs(u > v ? dx : dz);
    }
    if (hit >= r) return r;
    side = Math.max(side, 0.12);
    const deep = hit + SKIN / side;
    // Walls are often several boxes that touch. Go on through them up to the skin.
    for (let pass = 0; pass < 3 && exit < deep; pass++) {
      const from = exit;
      for (let o = 0; o < n * 4; o += 4) {
        const u0 = (box[o] - px) * ix, u1 = (box[o + 2] - px) * ix;
        const v0 = (box[o + 1] - pz) * iz, v1 = (box[o + 3] - pz) * iz;
        const t0 = Math.max(u0 < u1 ? u0 : u1, v0 < v1 ? v0 : v1);
        const t1 = Math.min(u0 > u1 ? u0 : u1, v0 > v1 ? v0 : v1);
        if (t0 <= t1 && t0 <= from + 1e-6 && t1 > exit) exit = t1;
      }
      if (exit === from) break;
    }
    // Stop before the far side of a thin wall, or the blur lights the ground behind it.
    return Math.min(Math.max(hit + 0.03, exit - BACK / side), deep);
  }

  // Shell sort in place. TypedArray.sort needs a new subarray view for each call.
  function sort(m: number) {
    for (let gap = m >> 1; gap > 0; gap = gap === 2 ? 1 : Math.floor(gap / 2.2)) {
      for (let i = gap; i < m; i++) {
        const v = angles[i];
        let j = i;
        while (j >= gap && angles[j - gap] > v) { angles[j] = angles[j - gap]; j -= gap; }
        angles[j] = v;
      }
    }
  }

  const self: Sight = {
    points,
    count: 0,
    compute(boxes, x, z, radius) {
      px = x; pz = z; r = radius;
      gather(boxes);
      let m = 0;
      for (; m < ROUND; m++) angles[m] = -Math.PI + (m / ROUND) * Math.PI * 2;
      const far = (r + 0.1) * (r + 0.1);
      for (let o = 0; o < n * 4; o += 4) {
        for (let c = 0; c < 4; c++) {
          const right = (c & 1) === 1, down = c > 1;
          // A corner is hidden by its own box when neither of its two faces looks at the player.
          if (!(right ? px > box[o + 2] : px < box[o]) && !(down ? pz > box[o + 3] : pz < box[o + 1])) continue;
          const dx = (right ? box[o + 2] : box[o]) - px, dz = (down ? box[o + 3] : box[o + 1]) - pz;
          if (dx * dx + dz * dz > far || m > MAX_POINTS - 4) continue;
          const a = Math.atan2(dz, dx);
          angles[m++] = a - EPS;
          angles[m++] = a + EPS;
        }
      }
      sort(m);
      let k = 0;
      for (let i = 0; i < m; i++) {
        const a = angles[i], d = cast(a);
        points[k++] = px + Math.cos(a) * d;
        points[k++] = pz + Math.sin(a) * d;
      }
      points[k++] = points[0];
      points[k++] = points[1];
      self.count = m + 1;
    },
    sees(x, z) {
      const dx = x - px, dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 > r * r) return false;
      if (d2 < 1e-6) return true;
      const ix = 1 / (Math.abs(dx) < 1e-9 ? 1e-9 : dx), iz = 1 / (Math.abs(dz) < 1e-9 ? 1e-9 : dz);
      for (let o = 0; o < n * 4; o += 4) {
        const u0 = (box[o] - px) * ix, u1 = (box[o + 2] - px) * ix;
        const v0 = (box[o + 1] - pz) * iz, v1 = (box[o + 3] - pz) * iz;
        const t0 = Math.max(0, u0 < u1 ? u0 : u1, v0 < v1 ? v0 : v1);
        const t1 = Math.min(1, u0 > u1 ? u0 : u1, v0 > v1 ? v0 : v1);
        if (t0 < t1) return false;
      }
      return true;
    },
  };
  return self;
}
