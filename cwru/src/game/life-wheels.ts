// Where a two-wheeler stands: both wheels on the ground you can see. One height under the rider is not enough: on a
// slope, a kerb or a dip the wheels, 0.5 m ahead and behind, sink into the ground or hang over it.

import type { Vehicle, World } from "./contracts";

/** Wheel contact points, meters ahead (front) and behind (rear) the vehicle's origin. */
export const WHEELBASE: Record<Exclude<Vehicle, "none">, { front: number; rear: number }> = {
  bike: { front: 0.76, rear: 0.3 },
  scooter: { front: 0.58, rear: 0.36 },
  skate: { front: 0.24, rear: 0.24 },
};

/** Height of the origin above `y`, and nose-up pitch (rad). One object, reused by every call. */
const out = { dy: 0, pitch: 0 };

export function wheelStance(world: World, kind: Exclude<Vehicle, "none">, x: number, y: number, z: number, yaw: number) {
  const W = WHEELBASE[kind], fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  // a wheel over something much higher or lower (a bench, the edge of a wall) does not count
  const at = (d: number) => {
    const h = world.floorAt(x + fx * d, z + fz * d, y - 0.15, 0.04);
    return Math.abs(h - y) > 0.4 ? y : h;
  };
  const f = at(W.front), r = at(-W.rear);
  out.pitch = Math.atan2(f - r, W.front + W.rear);
  out.dy = r + ((f - r) * W.rear) / (W.front + W.rear) - y;
  return out;
}
