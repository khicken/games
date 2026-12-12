// Veale Natatorium: CWRU's competition pool. Facts (athletics.case.edu/facilities/veale-natatorium/11, 2026-12-11):
// 8 lanes, 40 yards, more than 7 ft deep throughout, 1 m and 3 m Duraflex springboards, seats for 500 overlooking the
// deck. Guesses: one board of each height at the far end, a 12.5 ft well under them, stands along the back wall, the
// scoreboard over the blocks. Built from pool.ts (pit, lanes, backstroke flags); the water is the lagoon's shader
// (interiors.ts), and Space at the end of a board dives (player.ts canDive).
import type { Builder, Dir } from "./kit";
import { student } from "./kit";
import type { Plan } from "./plans";
import { backFlags, lanes, LV, pit } from "./pool";

const LANES = 8;
const LANE = 2.5;
const LEN = 36.58; // 40 yards
const SH = LV - 2.2; // 7.2 ft: "more than seven feet throughout"
const DP = LV - 3.8; // 12.5 ft diving well (guess; what a 3 m board needs)
const ROWS = 5, SEAT = 0.48; // 5 rows of 18 in seats across 48 m: 500

/** A springboard over the px1 end at height h above the water, on a stand (sw half wide, out to sx1) with stairs at its side. */
function board(b: Builder, px1: number, z: number, h: number, sw: number, sx1: number) {
  const top = LV + h, L = 4.88, tip = px1 + 3.08 - L; // a 16 ft board, its back end over the deck
  const sx0 = px1 + 0.05;
  // stand: a concrete block under the board's deck half, the board itself (white, sand-grit top), the fulcrum
  b.box("concrete", "#c9ccd0", (sx0 + sx1) / 2, 0, z, sx1 - sx0, top - 0.08, sw * 2);
  const bx1 = px1 + 3.08;
  b.m("plaster", "#f4f6f8").box((tip + bx1) / 2, top - 0.08, z, bx1 - tip, 0.06, 0.5);
  b.m("plaster", "#c8c2a8").box((tip + bx1) / 2, top - 0.02, z, bx1 - tip, 0.02, 0.48);
  b.collide(tip, bx1, top - 0.08, top, z - 0.25, z + 0.25);
  // stairs up the +z side, climbing toward the board (-z); rails round the top where it is not over water
  const run = Math.max(1.2, (top / 0.17) * 0.28), sa = sx1 - 0.2 - Math.min(1.4, sx1 - sx0 - 1.6), sb = sx1 - 0.2;
  b.stairs(sa, sb, z + sw, z + sw + run, 0, top, 1, "concrete", "#c9ccd0", "bars", "#c8ccd0");
  if (h > 2) {
    b.rail(sx0, z - sw, sx1, z - sw, top, "bars");
    b.rail(sx0, z + sw, sa, z + sw, top, "bars");
    b.rail(sb, z + sw, sx1, z + sw, top, "bars");
    b.rail(sx1, z - sw, sx1, z + sw, top, "bars");
  }
}

/** The 500-seat stands along the back wall, zs to d: ROWS tiers, a blue seat strip on each. */
function stands(b: Builder, zs: number) {
  const { x0, x1, d } = b;
  const dz = (d - zs) / ROWS;
  for (let i = 0; i < ROWS; i++) {
    const z0 = zs + i * dz, y = (i + 1) * 0.42;
    b.box("concrete", "#b8bcc2", (x0 + x1) / 2, 0, (z0 + d) / 2, x1 - x0, y, d - z0);
    b.m("plaster", "#1d3a6b").box((x0 + x1) / 2, y, z0 + 0.3, x1 - x0, 0.04, 0.4);
    for (let x = x0 + 1.2; x < x1 - 1; x += 2.4) b.stations.push({ kind: "sit", x, z: z0 + 0.45, y, r: 0.8, label: "Sit", yaw: 0 });
  }
  return Math.floor((x1 - x0) / SEAT) * ROWS;
}

/** Scoreboard on the x0 wall over the blocks: a name strip, then a row of amber "digits" per lane. */
function scoreboard(b: Builder, zc: number) {
  const x = b.x0 + 0.12, y0 = 5.2, w = 10, h = 3.6;
  b.box("metal", "#15181c", x, y0, zc, 0.2, h, w, false);
  b.sign("SPARTANS", "Swimming and diving", "#f2c14e", "#15181c", zc, y0 + h + 0.05, b.x0, w, 2);
  for (let i = 0; i < LANES; i++) {
    const y = y0 + h - 0.45 - i * 0.4;
    b.m("light", "#f2c14e").box(x + 0.11, y, zc + w / 2 - 0.6, 0.02, 0.22, 0.3);
    for (let j = 0; j < 6; j++) b.m("light", j < 2 ? "#e0453a" : "#f2c14e").box(x + 0.11, y, zc - w / 2 + 1 + j * 0.55 + (j > 1 ? 0.5 : 0), 0.02, 0.22, 0.32);
  }
}

/** A flag hung flat on a wall: stripes and a canton (the US flag, canton to the viewer's left on a dir 1 wall), or a banner. */
function flag(b: Builder, a: number, y: number, c: number, dir: Dir, w: number, cols: string[]) {
  const ax = dir < 2, n = cols.length, h = cols.length > 2 ? w * 0.53 : w * 1.5;
  const s = dir === 0 || dir === 2 ? 0.03 : -0.03;
  for (let i = 0; i < n; i++) {
    const sh = h / n, yy = y + h - (i + 1) * sh;
    if (ax) b.m("fabric", cols[i]).box(a, yy, c + s, w, sh, 0.02);
    else b.m("fabric", cols[i]).box(c + s, yy, a, 0.02, sh, w);
  }
  if (n > 2) {
    const cw = w * 0.4, ch = h * (7 / 13), ca = a + (dir === 1 || dir === 2 ? 1 : -1) * (w - cw) / 2;
    if (ax) b.m("fabric", "#1f2f6b").box(ca, y + h - ch, c + s * 1.4, cw, ch, 0.02);
    else b.m("fabric", "#1f2f6b").box(c + s * 1.4, y + h - ch, ca, 0.02, ch, cw);
  }
}

function build(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.base = 0.58;
  const px0 = -LEN / 2, px1 = LEN / 2, pz0 = 5.5, pz1 = pz0 + LANES * LANE;
  const deck = "#dfe6e8", wall = "#eef0f2";
  // deck round the pool, ceiling, walls (the floor colliders round the pit are pit()'s)
  b.rectH("tile", deck, x0, 0, x1, pz0, 0);
  b.rectH("tile", deck, x0, pz1, x1, d, 0);
  b.rectH("tile", deck, x0, pz0, px0, pz1, 0);
  b.rectH("tile", deck, px1, pz0, x1, pz1, 0);
  b.rectH("plaster", "#f2f4f6", x0, 0, x1, d, H, false);
  b.wallV("plaster", wall, x0, x1, 0, H, 0, 0);
  b.wallV("plaster", "#e6ebee", x0, x1, 0, H, d, 1);
  b.wallV("plaster", "#dfe5ea", 0, d, 0, H, x0, 2);
  b.wallV("plaster", "#dfe5ea", 0, d, 0, H, x1, 3);
  const T = 1.5;
  b.collide(x0 - T, x1 + T, H, H + T, -T, d + T);
  b.collide(x0 - T, x0, -T, H + T, -T, d + T);
  b.collide(x1, x1 + T, -T, H + T, -T, d + T);
  b.collide(x0 - T, x1 + T, -T, H + T, -T, 0);
  b.collide(x0 - T, x1 + T, -T, H + T, d, d + T);
  // the pool: 7.2 ft at the blocks (px0), a slope 15 to 11 m from the far wall, the 12.5 ft well under the boards
  const P = pit(b, px0, px1, pz0, pz1, SH, DP, px1 - 15, px1 - 11);
  lanes(b, P, LANES, LANE);
  backFlags(b, P);
  // navy stripe round the deck edge
  for (const z of [pz0 - 0.15, pz1 + 0.15]) b.m("tile", "#1d3a6b").box(0, 0, z, LEN + 0.6, 0.006, 0.3);
  for (const x of [px0 - 0.15, px1 + 0.15]) b.m("tile", "#1d3a6b").box(x, 0, (pz0 + pz1) / 2, 0.3, 0.006, pz1 - pz0);
  // springboards: 1 m and 3 m over the well
  board(b, px1, pz0 + 6, 1, 0.45, px1 + 3.1);
  board(b, px1, pz0 + 13.5, 3, 1.2, px1 + 4.6); // a platform big enough to queue on
  // stands for 500 along the back wall, behind a rail; scoreboard over the blocks; flags and banners
  const zs = pz1 + 4.4;
  stands(b, zs);
  b.entrance(name, "Spartan swimming and diving", "#ffffff", "#0a304e", 2.6);
  scoreboard(b, (pz0 + pz1) / 2);
  flag(b, 0, 7.4, d, 1, 5.4, ["#b22234", "#ffffff", "#b22234", "#ffffff", "#b22234", "#ffffff", "#b22234", "#ffffff", "#b22234", "#ffffff", "#b22234", "#ffffff", "#b22234"]);
  for (let i = 0; i < 6; i++) {
    const a = -20 + i * 8;
    flag(b, a, 6.4, d, 1, 1.6, i % 2 ? ["#0a304e", "#ffffff"] : ["#ffffff", "#0a304e"]);
  }
  for (let i = 0; i < 4; i++) flag(b, 6 + i * 6, 6.6, x1, 3, 1.4, i % 2 ? ["#626a73", "#0a304e"] : ["#0a304e", "#626a73"]);
  // lifeguard on a tall chair by the well, a coach by the blocks, a swimmer on the deck
  const gx = px1 - 6, gz = pz0 - 1.4;
  b.box("metal", "#e8eaec", gx, 0, gz, 0.9, 1.5, 0.9, true);
  b.box("plaster", "#c8102e", gx, 1.5, gz, 0.9, 0.08, 0.9, false);
  b.npc(gx, gz, 0, "Lifeguard", true, 1.13, ["Walk on the deck, please.", "Twelve feet under the boards. Dive there.", "One diver on a board at a time."]);
  b.npc(px0 - 2.6, pz0 + 4, 2, "Swim coach", false, 0, ["Forty yards a length here.", "Eight lanes, all of them deep."]);
  b.npc(px1 + 4.6, pz1 + 1.6, 3, student(b), false, 0, ["Try the three-metre board.", "Water's cold. Jump in anyway."]);
  b.box("fabric", "#2c62b0", px0 + 6, 0, pz1 + 1.3, 1.6, 0.04, 0.8, false); // towel
  b.box("plaster", "#f2c14e", px0 - 2.2, 0, pz1 + 1.5, 1.4, 0.6, 0.5); // kickboard bin
  b.lightGrid(8, 11, 0.42, 1, d - 1, x0 + 1, x1 - 1, H);
}

export const NATATORIUM: Plan = { rect: { x0: -24, x1: 24, d: 36 }, H: 13, sub: "Natatorium", build };
