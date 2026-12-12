// Where a two-wheeler stands: both wheels on the ground you can see. One height under the rider is not enough: on a
// slope, a kerb or a dip the wheels, 0.5 m ahead and behind, sink into the ground or hang over it. Nor is one point
// under each wheel: the rim of a 34 cm wheel reaches a kerb 20 cm before its middle does.

import type { Vehicle, World } from "./contracts";

type Kind = Exclude<Vehicle, "none">;

/** Wheel contact points, meters ahead (front) and behind (rear) the vehicle's origin, and the wheels' radius. */
export const WHEELBASE: Record<Kind, { front: number; rear: number; r: number }> = {
  bike: { front: 0.76, rear: 0.3, r: 0.34 },
  scooter: { front: 0.58, rear: 0.36, r: 0.1 },
  skate: { front: 0.24, rear: 0.24, r: 0.028 },
};
// Points along the rim: how far ahead or behind the axle and how high above the wheel's lowest point, in radii.
const RIM_D = [0, -0.15, 0.15, -0.3, 0.3, -0.45, 0.45, -0.6, 0.6, -0.75, 0.75, -0.9, 0.9];
const RIM_H = RIM_D.map((d) => 1 - Math.sqrt(1 - d * d));

/** How high a wheel (its lowest point) stands at `d` m ahead along (fx, fz): resting on whatever its rim touches first. */
function wheelAt(world: World, x: number, y: number, z: number, fx: number, fz: number, d: number, r: number) {
  let best = NaN;
  const n = r < 0.05 ? 1 : RIM_D.length;
  for (let k = 0; k < n; k++) {
    const u = d + RIM_D[k] * r;
    const px = x + fx * u, pz = z + fz * u, h = world.floorAt(px, pz, y - 0.15, 0.04);
    // a wheel over something much higher or lower (a bench, the edge of a wall) does not count; the ground itself does
    // as far up or down as the ride can pitch (a 60 % bank on the 2.5 m terrain is 0.46 m under the front wheel)
    if (Math.abs(h - y) > (Math.abs(h - world.heightAt(px, pz)) < 1e-3 ? 0.4 + Math.abs(u) : 0.4)) continue;
    const t = h - RIM_H[k] * r;
    if (!(t <= best)) best = t;
  }
  return Number.isNaN(best) ? y : best;
}

/** Height of the origin above `y`, and nose-up pitch (rad). One object, reused by every call. */
const out = { dy: 0, pitch: 0 };

export function wheelStance(world: World, kind: Kind, x: number, y: number, z: number, yaw: number) {
  const W = WHEELBASE[kind], fx = -Math.sin(yaw), fz = -Math.cos(yaw), L = W.front + W.rear;
  let s = 0, c = 1, f = 0, r = 0;
  // where the wheels are depends on the pitch: once for the pitch, and on a slope again with it (the top and foot of a
  // bank on the 2.5 m terrain take a few rounds)
  for (let k = 0; k < 6; k++) {
    f = wheelAt(world, x, y, z, fx, fz, W.front * c - W.r * s, W.r);
    r = wheelAt(world, x, y, z, fx, fz, -W.rear * c - W.r * s, W.r);
    const t = Math.max(-0.7, Math.min(0.7, (f - r) / L));
    const same = Math.abs(t - s) < 0.01;
    s = t;
    c = Math.sqrt(1 - s * s);
    if (same) break;
  }
  // both wheels where they are at that pitch: neither in the ground, one on it
  f = wheelAt(world, x, y, z, fx, fz, W.front * c - W.r * s, W.r);
  r = wheelAt(world, x, y, z, fx, fz, -W.rear * c - W.r * s, W.r);
  out.pitch = Math.asin(s);
  out.dy = Math.max(r + W.rear * s, f - W.front * s) + W.r * (1 - c) - y;
  return out;
}

/** An eased stance (`dy`, `pitch`) may lag behind the true one only this far: a wheel 1 cm in the ground, 3 cm over it. */
const LAG_IN = -0.01, LAG_UP = 0.03;
const fixed = { dy: 0, pitch: 0 };
export function settle(kind: Kind, dy: number, pitch: number, want: { dy: number; pitch: number }) {
  const W = WHEELBASE[kind], t = Math.tan(pitch) - Math.tan(want.pitch), e = dy - want.dy;
  const f = Math.max(LAG_IN, Math.min(LAG_UP, e + W.front * t)), r = Math.max(LAG_IN, Math.min(LAG_UP, e - W.rear * t));
  const k = (f - r) / (W.front + W.rear);
  fixed.dy = want.dy + r + k * W.rear;
  fixed.pitch = Math.atan(Math.tan(want.pitch) + k);
  return fixed;
}

/** How far a ride with its kickstand down leans to the left (rad) so that the stand's foot, 20 cm out, is on the ground. */
export function standLean(world: World, kind: Kind, x: number, y: number, z: number, yaw: number) {
  const lx = -Math.cos(yaw), lz = Math.sin(yaw); // left
  const g = world.floorAt(x + lx * 0.2, z + lz * 0.2, y, 0.04) - world.floorAt(x, z, y, 0.04);
  const flat = kind === "bike" ? 0.17 : 0.12;
  return Math.max(0.04, Math.min(0.3, flat - (Math.abs(g) < 0.1 ? g : 0) / 0.2));
}
