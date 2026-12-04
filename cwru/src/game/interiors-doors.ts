// Landmark entrances for interiors.ts. Hand-built landmarks draw their own doors (or none); this registers the
// main one in kit.doors, in the landmark's facing frame, and can draw a glass door where the model has none.
import type { Building } from "./contracts";
import type { Frame } from "./buildings-geo";
import type { Kit } from "./buildings-kit";

/** Register (and optionally draw) a main entrance whose facade face is at local (lx, lz) of F (front = local -z). */
export function landmarkDoor(k: Kit, F: Frame, b: Building, lx: number, lz: number, y: number, draw = false) {
  const nx = -F.s, nz = -F.c; // local -z in world
  if (draw) {
    F.box(k.g.plain.setCol("#5d646b"), lx, y - 0.05, lz - 0.1, 3.4, 3.3, 0.3);
    F.box(k.g.dark.setCol("#24303a"), lx, y, lz - 0.2, 2.6, 2.8, 0.3);
    const l = F.p(lx, y + 3.0, lz - 0.8);
    k.lights.push({ x: l[0], y: l[1], z: l[2], r: 2.6, color: "#ffe2b0" });
  }
  const p = F.p(lx, y, lz - 0.5);
  k.doors.push({ x: p[0], z: p[2], y, ground: k.world.heightAt(p[0], p[2]), nx, nz, name: b.name, steps: 0, bid: b.id, main: true });
}
