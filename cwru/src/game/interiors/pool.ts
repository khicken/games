// Donnell Pool: the Veale Center's own pool, a hall behind the fieldhouse (6 lanes, 25 yards, 4 ft shallow end to
// 10 ft deep end: case.edu/onetoone/about-us/one-one-veale/aquatic-center, 2026-12-11). The 8-lane 40-yard Veale
// Natatorium next door (natatorium.ts) is built from the same pieces: pit(), lanes(), backFlags(). Swimming works as
// outdoors (player-swim.ts): a pool is two Builder.water rects (shallow, deep) that interiors.ts answers world.swimAt with.
import type { Builder } from "./kit";
import { student } from "./kit";

/** Pool hall depth (m) added behind the fieldhouse (VEALE.rect.d = fieldhouse + this). */
export const POOL_HALL = 30;
export const LV = -0.3; // water surface, 0.3 m under the deck
const SH = LV - 1.22, DP = LV - 3.05; // 4 ft shallow end (x low), 10 ft deep end (x high)
const LANE = 2.5;
const LANES = 6;
const LEN = 22.86; // 25 yards

/**
 * Floor, ceiling and outer walls like Builder.shell, but the floor (and its collider) has the pool cut out of it, and a
 * partition at z = zp closes the fieldhouse off from the pool hall, with a doorway near the right wall.
 */
export function poolShell(b: Builder, zp: number, floor: string, wall: string) {
  const { x0, x1, d, H } = b;
  const T = 1.5;
  const px0 = (x0 + x1) / 2 - LEN / 2, px1 = px0 + LEN, pz0 = zp + 6, pz1 = pz0 + LANE * LANES;
  // floors: the fieldhouse, then the tiled deck round the pool
  b.rectH("concrete", floor, x0, 0, x1, zp, 0);
  const deck = "#dfe6e8";
  b.rectH("tile", deck, x0, zp, x1, pz0, 0);
  b.rectH("tile", deck, x0, pz1, x1, d, 0);
  b.rectH("tile", deck, x0, pz0, px0, pz1, 0);
  b.rectH("tile", deck, px1, pz0, x1, pz1, 0);
  b.rectH("plaster", "#f2f4f6", x0, 0, x1, d, H, false);
  b.wallV("plaster", wall, x0, x1, 0, H, 0, 0);
  b.wallV("plaster", "#e6ebee", x0, x1, 0, H, d, 1);
  b.wallV("plaster", wall, 0, zp, 0, H, x0, 2);
  b.wallV("plaster", wall, 0, zp, 0, H, x1, 3);
  b.wallV("plaster", "#e6ebee", zp, d, 0, H, x0, 2);
  b.wallV("plaster", "#e6ebee", zp, d, 0, H, x1, 3);
  // bottom: flat shallow end, a slope from 45% to 65% of the length, flat deep end
  const P = pit(b, px0, px1, pz0, pz1, SH, DP, px0 + LEN * 0.45, px0 + LEN * 0.65);
  // partition with a doorway 1 m in from the right wall (both faces), header over it
  const dx0 = x0 + 1, dx1 = dx0 + 3, dh = 2.7;
  for (const [c, dir] of [[zp, 1], [zp + 0.2, 0]] as [number, 0 | 1][]) {
    b.wallV("plaster", dir ? wall : "#e6ebee", dx1, x1, 0, H, c, dir);
    b.wallV("plaster", dir ? wall : "#e6ebee", x0, dx0, 0, H, c, dir);
    b.wallV("plaster", dir ? wall : "#e6ebee", dx0, dx1, dh, H, c, dir);
  }
  b.m("furn", "#50565c").box((dx0 + dx1) / 2, dh - 0.12, zp + 0.1, 3.1, 0.12, 0.22);
  b.mark("gap", (dx0 + dx1) / 2, zp, 0, 3);
  // colliders: the outer slabs of Builder.shell (the floor round the pit is pit()'s), the partition
  b.collide(x0 - T, x1 + T, H, H + T, -T, d + T);
  b.collide(x0 - T, x0, -T, H + T, -T, d + T);
  b.collide(x1, x1 + T, -T, H + T, -T, d + T);
  b.collide(x0 - T, x1 + T, -T, H + T, -T, 0);
  b.collide(x0 - T, x1 + T, -T, H + T, d, d + T);
  b.collide(dx1, x1, 0, H, zp, zp + 0.2);
  b.collide(x0, dx0, 0, H, zp, zp + 0.2);
  b.collide(dx0, dx1, dh, H, zp, zp + 0.2);
  return { ...P, dx0, dx1 };
}

/** A pool along x: [px0, px1] x [pz0, pz1], bottom at sh from px0, sloping from s1 to s2 down to dp at the px1 end. */
export interface Pit { px0: number; px1: number; pz0: number; pz1: number; s1: number; s2: number; sh: number; dp: number }

/**
 * The pool itself, cut into a deck at y 0: tiled pit walls, the bottom (flat, slope, flat) with its colliders, the
 * deck's floor colliders round it out to the room's walls, and the two water rects. The deck surface is the caller's.
 */
export function pit(b: Builder, px0: number, px1: number, pz0: number, pz1: number, sh: number, dp: number, s1: number, s2: number): Pit {
  const { x0, x1, d } = b;
  const T = 1.5, zc = (pz0 + pz1) / 2, pw = "#8ccfe8", bot = "#5fb3dc";
  // the flat parts run 6 cm under the slope's ends, so no crack shows where they meet
  b.rectH("tile", bot, px0, pz0, s1 + 0.06, pz1, sh);
  b.beam("tile", bot, [s1, sh - 0.01, zc], [s2, dp - 0.01, zc], pz1 - pz0, 0.02);
  b.rectH("tile", bot, s2 - 0.06, pz0, px1, pz1, dp);
  b.wallV("tile", pw, px0, px1, dp, 0, pz0, 0);
  b.wallV("tile", pw, px0, px1, dp, 0, pz1, 1);
  b.wallV("tile", pw, pz0, pz1, dp, 0, px0, 2);
  b.wallV("tile", pw, pz0, pz1, dp, 0, px1, 3);
  b.collide(x0 - T, x1 + T, -T, 0, -T, pz0);
  b.collide(x0 - T, x1 + T, -T, 0, pz1, d + T);
  b.collide(x0 - T, px0, -T, 0, pz0, pz1);
  b.collide(px1, x1 + T, -T, 0, pz0, pz1);
  b.collide(px0, s1, sh - T, sh, pz0, pz1);
  b.boxes.push({ x0: s1, x1: s2, y0: dp - T, y1: sh, z0: pz0, z1: pz1, ramp: { axis: "x", a: sh, b: dp } });
  b.collide(s2, px1, dp - T, dp, pz0, pz1);
  b.water.push({ x0: px0, x1: s1, z0: pz0, z1: pz1, y: LV, bed: sh });
  b.water.push({ x0: s1, x1: px1, z0: pz0, z1: pz1, y: LV, bed: dp });
  return { px0, px1, pz0, pz1, s1, s2, sh, dp };
}

/** n lanes w wide: lines with T ends on the bottom, starting blocks at the px0 end, ropes between the lanes. */
export function lanes(b: Builder, P: Pit, n: number, w: number) {
  const { px0, px1, pz0, s1, s2, sh, dp } = P;
  const L = px1 - px0, pcx = (px0 + px1) / 2;
  for (let i = 0; i < n; i++) {
    const z = pz0 + w * (i + 0.5);
    // dark lane line on the bottom with its T ends, a block at the px0 end
    const ln = b.m("plaster", "#1a2f5c");
    ln.box((px0 + 2 + s1) / 2, sh, z, s1 - px0 - 2, 0.012, 0.25);
    b.beam("plaster", "#1a2f5c", [s1, sh + 0.006, z], [s2, dp + 0.006, z], 0.25, 0.012);
    ln.box((s2 + px1 - 2) / 2, dp, z, px1 - 2 - s2, 0.012, 0.25);
    ln.box(px0 + 2, sh, z, 0.25, 0.012, 1);
    ln.box(px1 - 2, dp, z, 0.25, 0.012, 1);
    b.box("plaster", "#f4f6f8", px0 - 0.45, 0, z, 0.55, 0.72, 0.55);
    b.box("plaster", "#c8102e", px0 - 0.2, 0.72, z, 0.12, 0.05, 0.5, false);
    if (i) {
      // lane rope: red for the last 5 m at each end, white with a blue stretch each side of the middle
      const zr = pz0 + w * i;
      b.m("plaster", "#f4f6f8").box(pcx, LV - 0.04, zr, L - 9, 0.09, 0.09);
      b.m("plaster", "#2c62b0").box(pcx - (L - 9) / 4, LV - 0.035, zr, 2, 0.1, 0.1);
      b.m("plaster", "#2c62b0").box(pcx + (L - 9) / 4, LV - 0.035, zr, 2, 0.1, 0.1);
      for (const s of [-1, 1]) b.m("plaster", "#c8102e").box(pcx + s * (L / 2 - 2.25), LV - 0.04, zr, 4.5, 0.09, 0.09);
    }
  }
}

/** Backstroke flags 5 yards from each end wall, on posts beyond the pool's sides. */
export function backFlags(b: Builder, P: Pit) {
  const { px0, px1, pz0, pz1 } = P;
  for (const x of [px0 + 4.57, px1 - 4.57]) {
    b.m("metal", "#2d3136").box(x, 2.1, (pz0 + pz1) / 2, 0.03, 0.03, pz1 - pz0 + 1.6);
    for (let z = pz0 - 0.4; z < pz1 + 0.4; z += 0.5) b.m("fabric", z % 1 < 0.5 ? "#c8102e" : "#ffffff").box(x, 1.85, z, 0.02, 0.24, 0.22);
    for (const z of [pz0 - 0.8, pz1 + 0.8]) b.box("metal", "#9aa0a6", x, 0, z, 0.08, 2.15, 0.08, false);
  }
}

/** What is in the pool hall: lanes, ropes, blocks, flags, bleachers, a lifeguard, signs. */
export function natatorium(b: Builder, zp: number, P: ReturnType<typeof poolShell>) {
  const { x0, x1, d, H } = b;
  const { px0, px1, pz0, pz1 } = P;
  const pcx = (px0 + px1) / 2;
  // the water surface itself is the outdoor water shader, added by interiors.ts from b.water
  lanes(b, P, LANES, LANE);
  backFlags(b, P);
  // ladders at the deep corners (a haul-out with Space works anywhere)
  for (const [x, z] of [[px1 - 1.2, pz0], [px1 - 1.2, pz1]]) {
    for (const s of [-0.25, 0.25]) b.m("metal", "#c8ccd0").box(x + s, -1.2, z + (z === pz0 ? 0.12 : -0.12), 0.05, 2.1, 0.05);
  }
  // bleachers along the back wall
  for (let i = 0; i < 4; i++) {
    const z = d - 0.5 - i * 0.85, y = (3 - i) * 0.42;
    b.box("wood", "#b98b5a", pcx, 0, z, 24, y + 0.42, 0.85);
    for (let x = pcx - 11; x <= pcx + 11; x += 2.2) b.stations.push({ kind: "sit", x, z: z - 0.6, y: y + 0.42, r: 0.8, label: "Sit", yaw: 0 });
  }
  for (const s of [-1, 1]) b.box("metal", "#c8ccd0", pcx + s * 12.04, 0, d - 0.5 - 1.275, 0.08, 2.6, 3.4); // end rails
  // lifeguard stand and a few swimmers' things on the deck
  const gx = px1 + 2, gz = pz0 + 2;
  b.box("metal", "#e8eaec", gx, 0, gz, 0.9, 1.5, 0.9, true);
  b.box("plaster", "#c8102e", gx, 1.5, gz, 0.9, 0.08, 0.9, false);
  b.npc(gx, gz, 3, "Lifeguard", true, 1.13, ["Walk on the deck, please.", "Ten feet here, four at the shallow end.", "Lap swim all day. Jump in anywhere."]);
  b.npc(x1 - 3, pz1 + 2.2, 3, student(b), false, 0, ["Water's warm today.", "Eight lengths and I'm done."]);
  b.box("fabric", "#2c62b0", px1 + 3.6, 0, pz1 + 1.2, 1.6, 0.04, 0.8, false); // towel
  b.box("plaster", "#f2c14e", px0 - 2, 0, pz0 - 2, 1.4, 0.6, 0.5); // kickboard bin
  b.hang("Donnell Pool", "Swim at your own pace", pcx, H - 3.5, zp + 3, 8, "x", "#ffffff", "#0a304e", H);
  b.sign("POOL", "", "#ffffff", "#0a304e", (P.dx0 + P.dx1) / 2, 2.9, zp - 0.13, 2.4, 1);
  b.lightGrid(7, 10, 0.4, zp + 1, d - 1, x0 + 1, x1 - 1, H);
}
