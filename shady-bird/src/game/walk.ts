import { PLAYER_R, type Box, type Vec } from "../shared/contracts";
import { blocked, move, type Solid } from "../shared/physics";

const SMALL = 1.25; // m, both sides of a lamp post, cone, bin or crate. Walls and buildings are longer.

// move(), and a bird that walks head-on into a small thing steps around its corner. Changes p in place.
export function walk(s: Solid, p: Vec, dx: number, dz: number): void {
  const x = p.x, z = p.z, len = Math.hypot(dx, dz);
  move(s, p, dx, dz);
  // In a gap narrower than the bird, move() can end deep in a box, and the room would pull the bird back. Stop.
  // 0.27 is the body the room checks (clear() in room.ts).
  if (blocked(s, p.x, p.z, 0.27) && !blocked(s, x, z, 0.27)) { p.x = x; p.z = z; return; }
  if (len < 1e-6 || (p.x - x) * dx + (p.z - z) * dz > 0.25 * len * len) return;
  const ux = dx / len, uz = dz / len;
  // How far to the side the bird may have to go. Nothing large in the way may be passed like this.
  const ax = x + ux * 0.1, az = z + uz * 0.1;
  let most = 0, past = 0;
  for (const k of s.near(ax, az)) {
    if (!touches(k, ax, az)) continue;
    const w = k.x1 - k.x0, d = k.z1 - k.z0;
    if (w > SMALL || d > SMALL) return;
    most = Math.max(most, (Math.abs(uz) * w + Math.abs(ux) * d) / 2 + PLAYER_R + 0.05);
    past = Math.max(past, Math.abs(ux) * w + Math.abs(uz) * d + PLAYER_R + 0.1);
  }
  let left = true, right = true;
  for (let o = 0.05; o <= most && (left || right); o += 0.05)
    for (const side of [1, -1]) {
      if (side > 0 ? !left : !right) continue;
      const qx = x - uz * o * side, qz = z + ux * o * side;
      if (blocked(s, qx, qz)) { if (side > 0) left = false; else right = false; continue; }
      const way = ahead(s, qx, qz, ux, uz, past);
      if (way === "thing") continue;
      // The first spot past the thing decides this side: the bird walks on from there.
      // A gap narrower than the bird would squeeze it through, and the room would pull it back.
      if (way === "clip") { if (side > 0) left = false; else right = false; continue; }
      // Free from here on: go that way, no faster than a normal step.
      const go = Math.min(len, o) * side, nx = x - uz * go, nz = z + ux * go;
      if (!blocked(s, nx, nz)) { p.x = nx; p.z = nz; }
      return;
    }
}

// What the way forward from here meets first: nothing, the thing still, a wall straight ahead, or a corner.
// A wall straight ahead is "free": the bird just stops there.
function ahead(s: Solid, x: number, z: number, ux: number, uz: number, len: number): "free" | "thing" | "clip" {
  // A local copy: Turbopack leaves an imported name after "+=" as it is, and the browser then throws.
  const half = PLAYER_R / 2;
  for (let a = half; a < len + half; a += half) {
    const qx = x + ux * Math.min(a, len), qz = z + uz * Math.min(a, len);
    if (!blocked(s, qx, qz)) continue;
    for (const k of s.near(qx, qz)) {
      if (!touches(k, qx, qz)) continue;
      if (k.x1 - k.x0 <= SMALL && k.z1 - k.z0 <= SMALL) return "thing";
      if (!(Math.abs(ux) > Math.abs(uz) ? qz >= k.z0 && qz <= k.z1 : qx >= k.x0 && qx <= k.x1)) return "clip";
    }
    return "free";
  }
  return "free";
}

function touches(k: Box, x: number, z: number) {
  const ex = x - Math.max(k.x0, Math.min(x, k.x1)), ez = z - Math.max(k.z0, Math.min(z, k.z1));
  return ex * ex + ez * ez < PLAYER_R * PLAYER_R - 1e-6;
}
