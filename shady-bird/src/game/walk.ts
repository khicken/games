import { PLAYER_R, type Box, type Vec } from "../shared/contracts";
import { blocked, move, type Solid } from "../shared/physics";

const SMALL = 1.25; // m, both sides of a lamp post, cone, bin or crate. Walls and buildings are longer.

// move(), and a bird that walks head-on into a small thing steps around its corner. Changes p in place.
export function walk(s: Solid, p: Vec, dx: number, dz: number): void {
  const x = p.x, z = p.z, len = Math.hypot(dx, dz);
  move(s, p, dx, dz);
  if (len < 1e-6 || (p.x - x) * dx + (p.z - z) * dz > 0.25 * len * len) return;
  const ux = dx / len, uz = dz / len;
  // How far to the side the bird may have to go. Nothing large in the way may be passed like this.
  const ax = x + ux * 0.1, az = z + uz * 0.1;
  let most = 0;
  for (const k of s.near(ax, az)) {
    if (!touches(k, ax, az)) continue;
    const w = k.x1 - k.x0, d = k.z1 - k.z0;
    if (w > SMALL || d > SMALL) return;
    most = Math.max(most, (Math.abs(uz) * w + Math.abs(ux) * d) / 2 + PLAYER_R + 0.05);
  }
  let left = true, right = true;
  for (let o = 0.05; o <= most && (left || right); o += 0.05)
    for (const side of [1, -1]) {
      if (side > 0 ? !left : !right) continue;
      const qx = x - uz * o * side, qz = z + ux * o * side;
      if (blocked(s, qx, qz)) { if (side > 0) left = false; else right = false; continue; }
      if (blocked(s, qx + ux * PLAYER_R / 2, qz + uz * PLAYER_R / 2) || blocked(s, qx + ux * PLAYER_R, qz + uz * PLAYER_R)) continue;
      // Free from here on: go that way, no faster than a normal step.
      const go = Math.min(len, o) * side, nx = x - uz * go, nz = z + ux * go;
      if (!blocked(s, nx, nz)) { p.x = nx; p.z = nz; }
      return;
    }
}

function touches(k: Box, x: number, z: number) {
  const ex = x - Math.max(k.x0, Math.min(x, k.x1)), ez = z - Math.max(k.z0, Math.min(z, k.z1));
  return ex * ex + ez * ez < PLAYER_R * PLAYER_R - 1e-6;
}
