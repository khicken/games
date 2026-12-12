// Donnell Pool: the Veale Center's own pool, a hall behind the fieldhouse (6 lanes, 25 yards, 4 ft shallow end to
// 10 ft deep end: case.edu/onetoone/about-us/one-one-veale/aquatic-center, 2026-12-11). The separate 8-lane 40-yard
// Veale Natatorium next door has no interior yet. Swimming works as outdoors (player-swim.ts): the pool is two
// Builder.water rects (shallow, deep) that interiors.ts answers world.swimAt with.
import type { Builder } from "./kit";
import { student } from "./kit";

/** Pool hall depth (m) added behind the fieldhouse (VEALE.rect.d = fieldhouse + this). */
export const POOL_HALL = 30;
const LV = -0.3; // water surface, 0.3 m under the deck
const SH = LV - 1.22, DP = LV - 3.05; // 4 ft shallow end (x low), 10 ft deep end (x high)
const BED = DP;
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
  // the pit: tiled walls facing in, a deeper blue bottom
  const pit = "#8ccfe8";
  // bottom: flat shallow end, a slope from 45% to 65% of the length, flat deep end
  const s1 = px0 + LEN * 0.45, s2 = px0 + LEN * 0.65, zc = (pz0 + pz1) / 2;
  b.rectH("tile", "#5fb3dc", px0, pz0, s1, pz1, SH);
  b.beam("tile", "#5fb3dc", [s1, SH - 0.01, zc], [s2, DP - 0.01, zc], pz1 - pz0, 0.02);
  b.rectH("tile", "#5fb3dc", s2, pz0, px1, pz1, DP);
  b.wallV("tile", pit, px0, px1, BED, 0, pz0, 0);
  b.wallV("tile", pit, px0, px1, BED, 0, pz1, 1);
  b.wallV("tile", pit, pz0, pz1, BED, 0, px0, 2);
  b.wallV("tile", pit, pz0, pz1, BED, 0, px1, 3);
  // partition with a doorway 1 m in from the right wall (both faces), header over it
  const dx0 = x0 + 1, dx1 = dx0 + 3, dh = 2.7;
  for (const [c, dir] of [[zp, 1], [zp + 0.2, 0]] as [number, 0 | 1][]) {
    b.wallV("plaster", dir ? wall : "#e6ebee", dx1, x1, 0, H, c, dir);
    b.wallV("plaster", dir ? wall : "#e6ebee", x0, dx0, 0, H, c, dir);
    b.wallV("plaster", dir ? wall : "#e6ebee", dx0, dx1, dh, H, c, dir);
  }
  b.m("furn", "#50565c").box((dx0 + dx1) / 2, dh - 0.12, zp + 0.1, 3.1, 0.12, 0.22);
  b.mark("gap", (dx0 + dx1) / 2, zp, 0, 3);
  // colliders: the outer slabs of Builder.shell, the floor in pieces round the pit, its bottom, the partition
  b.collide(x0 - T, x1 + T, -T, 0, -T, pz0);
  b.collide(x0 - T, x1 + T, -T, 0, pz1, d + T);
  b.collide(x0 - T, px0, -T, 0, pz0, pz1);
  b.collide(px1, x1 + T, -T, 0, pz0, pz1);
  b.collide(px0, s1, SH - T, SH, pz0, pz1);
  b.boxes.push({ x0: s1, x1: s2, y0: DP - T, y1: SH, z0: pz0, z1: pz1, ramp: { axis: "x", a: SH, b: DP } });
  b.collide(s2, px1, DP - T, DP, pz0, pz1);
  b.collide(x0 - T, x1 + T, H, H + T, -T, d + T);
  b.collide(x0 - T, x0, -T, H + T, -T, d + T);
  b.collide(x1, x1 + T, -T, H + T, -T, d + T);
  b.collide(x0 - T, x1 + T, -T, H + T, -T, 0);
  b.collide(x0 - T, x1 + T, -T, H + T, d, d + T);
  b.collide(dx1, x1, 0, H, zp, zp + 0.2);
  b.collide(x0, dx0, 0, H, zp, zp + 0.2);
  b.collide(dx0, dx1, dh, H, zp, zp + 0.2);
  b.water.push({ x0: px0, x1: s1, z0: pz0, z1: pz1, y: LV, bed: SH });
  b.water.push({ x0: s1, x1: px1, z0: pz0, z1: pz1, y: LV, bed: DP });
  return { px0, px1, pz0, pz1, dx0, dx1, s1, s2 };
}

/** What is in the pool hall: lanes, ropes, blocks, flags, bleachers, a lifeguard, signs. */
export function natatorium(b: Builder, zp: number, P: ReturnType<typeof poolShell>) {
  const { x0, x1, d, H } = b;
  const { px0, px1, pz0, pz1, s1, s2 } = P;
  const pcx = (px0 + px1) / 2;
  // the water surface itself is the outdoor water shader, added by interiors.ts from b.water
  for (let i = 0; i < LANES; i++) {
    const z = pz0 + LANE * (i + 0.5);
    // dark lane line on the bottom with its T ends, lane number on the blocks
    const ln = b.m("plaster", "#1a2f5c");
    ln.box((px0 + 2 + s1) / 2, SH, z, s1 - px0 - 2, 0.012, 0.25);
    b.beam("plaster", "#1a2f5c", [s1, SH + 0.006, z], [s2, DP + 0.006, z], 0.25, 0.012);
    ln.box((s2 + px1 - 2) / 2, DP, z, px1 - 2 - s2, 0.012, 0.25);
    ln.box(px0 + 2, SH, z, 0.25, 0.012, 1);
    ln.box(px1 - 2, DP, z, 0.25, 0.012, 1);
    b.box("plaster", "#f4f6f8", px0 - 0.45, 0, z, 0.55, 0.72, 0.55);
    b.box("plaster", "#c8102e", px0 - 0.2, 0.72, z, 0.12, 0.05, 0.5, false);
    if (i) {
      // lane rope: red at the ends, white and blue between
      const zr = pz0 + LANE * i;
      b.m("plaster", "#f4f6f8").box(pcx, LV - 0.04, zr, LEN - 9, 0.09, 0.09);
      b.m("plaster", "#2c62b0").box(pcx - (LEN - 9) / 4, LV - 0.035, zr, 2, 0.1, 0.1);
      b.m("plaster", "#2c62b0").box(pcx + (LEN - 9) / 4, LV - 0.035, zr, 2, 0.1, 0.1);
      for (const s of [-1, 1]) b.m("plaster", "#c8102e").box(pcx + s * (LEN / 2 - 2.25), LV - 0.04, zr, 4.5, 0.09, 0.09);
    }
  }
  // backstroke flags 5 yards from each wall
  for (const x of [px0 + 4.57, px1 - 4.57]) {
    b.m("metal", "#2d3136").box(x, 2.1, (pz0 + pz1) / 2, 0.03, 0.03, pz1 - pz0 + 1.6);
    for (let z = pz0 - 0.4; z < pz1 + 0.4; z += 0.5) b.m("fabric", z % 1 < 0.5 ? "#c8102e" : "#ffffff").box(x, 1.85, z, 0.02, 0.24, 0.22);
    for (const z of [pz0 - 0.8, pz1 + 0.8]) b.box("metal", "#9aa0a6", x, 0, z, 0.08, 2.15, 0.08, false);
  }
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
