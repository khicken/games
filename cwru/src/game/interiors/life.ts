// Where students live, eat, train and build: the two dining halls, Veale, Wyant, Sears think[box], the house rooms.
// References: the 2026 campus tour panoramas (youvisit.com/tour/case). Remember: coming in, right is -x.
import type { Builder } from "./kit";
import { FACE_YAW, student } from "./kit";
import { monitor, vending } from "./props";
import type { Plan } from "./plans";
import { natatorium, POOL_HALL, poolShell } from "./pool";

/** A flat glass roof: daylight sky only (no horizon). */
export function sky(b: Builder, x0: number, z0: number, x1: number, z1: number, y: number) {
  const g = b.g.view, from = g.count;
  b.rectH("view", "#ffffff", x0, z0, x1, z1, y, false, 4);
  for (let i = from; i < g.count; i++) g.u[i * 2 + 1] = 0.94;
}

// ---- Leutner Commons ----------------------------------------------------------------------------

function leutner(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.54;
  b.shell("wood", "#7a5a44", "plaster", "#f4efe4", "plaster", "#f8f5ee");
  b.doors(0, 0, 0, 3);
  // three low white barrel vaults, lit from below, on a row of white columns
  for (const a of [x0, x0 / 3, x1 / 3]) {
    b.vault("plaster", "#fbf8f1", a, a + b.W / 3, 2.5, d, H - 1.5, 1.45, false, 10);
    b.lunette("plaster", "#f4efe4", a, a + b.W / 3, 2.5, 1, H - 1.5, 1.45);
    b.lunette("plaster", "#f4efe4", a, a + b.W / 3, 2.5, 0, H - 1.5, 1.45);
  }
  b.rectV("plaster", "#f4efe4", 0, H - 1.5, 2.49, b.W, 1.5, 1);
  for (const x of [x0 / 3, x1 / 3]) {
    b.box("plaster", "#fbf8f1", x, H - 1.75, d / 2 + 1.2, 0.6, 0.3, d - 2.6, false);
    for (let z = 4; z < d; z += 5.2) if (Math.abs(z - 15) > 3) {
      b.cyl("plaster", "#fbf8f1", x, 0, z, 0.28, H - 1.7, 0.28, 14);
      b.m("light", "#fff0cf").box(x, 2.6, z, 0.75, 0.16, 0.2);
      b.light(x, z, 6, 0.3, false, H - 0.6);
    }
  }
  for (const x of [x0 / 1.5, 0, x1 / 1.5]) for (let z = 4; z < d; z += 5) b.light(x, z, 5.5, 0.26, false, H - 0.6);
  // the swipe desk
  b.box("wood", "#8f3f2e", 3.4, 0, 3.6, 2.2, 1.0, 0.8);
  b.m("wood", "#d9a766").box(3.4, 1.0, 3.6, 2.4, 0.06, 1);
  b.npc(3.4, 4.6, 1, "Card swipe", false, 0, ["Swipe's on me today. Go eat.", "Stir fry line's short right now.", "Take a cup, hon, not the whole rack."]);
  b.hang("Leutner Commons", "All you care to eat", 0, 2.9, 5.2, 3.4, "x", "#ffffff", "#0a304e", H - 1.5);
  // ---- the round serving island in the middle, under its orange drum
  const cx = 0, cz = 15;
  b.arc("wood", "#8f3f2e", cx, cz, 3.5, -0.25, Math.PI * 1.25, 0, 0.95, 0.8);
  b.arc("plaster", "#efe9dc", cx, cz, 3.5, -0.27, Math.PI * 1.27, 0.95, 1.0, 1.0, false);
  b.arc("glass", "#cfe4ea", cx, cz, 3.75, -0.2, Math.PI * 1.2, 1.15, 1.5, 0.03, false);
  b.arc("plaster", "#e8872b", cx, cz, 3.4, 0, Math.PI * 2, 2.75, 3.45, 0.12, false, 30);
  b.arc("plaster", "#f2b632", cx, cz, 3.45, 0, Math.PI * 2, 2.62, 2.75, 0.14, false, 30);
  b.disc("plaster", "#f4efe4", cx, cz, 3.4, 2.8, 0, false);
  b.arc("light", "#fff0cf", cx, cz, 2.8, 0, Math.PI * 2, 2.74, 2.78, 0.1, false, 24);
  b.light(cx, cz, 6, 0.5, false, 2.7);
  b.hang("Local · Organic · Seasonal", "", cx, 1.9, cz - 3.0, 2.6, "x", "#f4efe4", "#2a2d2b", 2.8);
  b.sign("Stir Fry", "", "#ffffff", "#d2691e", cx, 2.88, cz - 3.56, 3, 1);
  b.npc(cx - 1.2, cz - 1.9, 1, "Stir fry chef", false, 0, ["Chicken or tofu? Spicy?", "Fresh batch in two minutes."]);
  b.npc(cx + 1.6, cz - 1.6, 1, "Dining staff");
  for (let i = 0; i < 9; i++) {
    const a = -0.1 + (i / 8) * Math.PI * 1.2 + Math.PI;
    if (Math.abs(Math.cos(a)) < 2) b.m("metal", "#d4d8dc").box(cx - Math.cos(a) * 3.5, 1.0, cz - Math.sin(a) * 3.5 * -1, 0.5, 0.06, 0.4);
  }
  b.stations.push({ kind: "use", x: cx, z: cz - 5, y: 0, r: 2.5, label: "Eat lunch", place: "leutner" });
  // ---- curved partitions of pressed wood strand, with booths in them
  for (const s of [-1, 1]) {
    b.arc("wood", "#d8ad70", s * 9.5, 10.5, 3.4, s > 0 ? -Math.PI * 0.35 : Math.PI * 0.65, s > 0 ? Math.PI * 0.35 : Math.PI * 1.35, 0, 1.5, 0.2);
    b.arc("wood", "#d8ad70", s * 9.5, 20, 3.4, s > 0 ? -Math.PI * 0.35 : Math.PI * 0.65, s > 0 ? Math.PI * 0.35 : Math.PI * 1.35, 0, 1.5, 0.2);
  }
  // ---- the window wall, left: booths in red along it
  b.curtain(2, d - 1, x1, 3, 0.3, H - 1.7, 1.6, "#e9e6df", 2.2);
  for (let z = 6; z < d - 3; z += 4.2) {
    b.sofa(x1 - 1.6, z - 1.3, 2.2, 0, "#b23428");
    b.sofa(x1 - 1.6, z + 1.3, 2.2, 1, "#b23428");
    b.table(x1 - 1.6, z, 2, 0.8, 0.74, "#f4f1ea", "plaster");
  }
  // ---- the counters along the back
  for (const [x, t, c] of [[-13, "Grill", "#8f3f2e"], [-6.5, "Pizza · Pasta", "#8f3f2e"], [6.5, "Salad · Deli", "#5f7a3a"], [13, "Dessert", "#8f3f2e"]] as [number, string, string][]) {
    b.box("wood", c, x, 0, d - 2.4, 5, 0.95, 0.9);
    b.box("wood", "#d9a766", x, 0.95, d - 2.4, 5.2, 0.06, 1.1, false);
    b.box("light", "#ffe3b0", x, 1.01, d - 2.3, 4, 0.22, 0.5, false);
    b.rectV("tile", "#e6dfd0", x, 0, d - 0.03, 6, 3, 1);
    b.art(3, x, 1.8, d - 0.04, 3, 1, 1, "#222");
    b.sign(t, "", "#ffffff", c, x, 2.95, d - 0.04, 3, 1);
    b.npc(x + 0.7, d - 1.3, 1, "Dining staff");
    b.light(x, d - 2.6, 4, 0.4, false, 3);
    b.stations.push({ kind: "toast", x, z: d - 3.6, y: 0, r: 1.7, label: "Grab a plate", text: t === "Dessert" ? "Soft serve with sprinkles. Balance." : "Chicken tenders. A Case classic.", icon: "🍽️" });
  }
  // ---- white tables
  for (const [x, z] of [[-13, 6.5], [-8, 5.5], [-14.5, 11], [-9.5, 10.5], [-14.5, 15.5], [-9.5, 15.2], [-14, 20], [-9.5, 20], [-13, 24.5], [-7, 24.2], [8, 6], [9.5, 10.5], [10, 15.2], [9.5, 20], [7, 24.2]]) {
    b.cafe(x, z, b.r() < 0.5 ? "#b23428" : "#4a3a30", "#f7f5ef", 4);
    if (b.r() < 0.4) b.npc(x - 0.55, z, 2, student(b), true, 0, ["Leutner over Fribley. Fight me.", "The waffle maker is back!", "I came for lunch at noon. It's three.", "Swipe or CaseCash?"]);
  }
  b.potted(-2.6, 1.1, 1.1);
  b.about("Leutner Commons is the dining hall for the North Residential Village, between the first-year houses and the fields.", -4);
}
export const LEUTNER: Plan = { rect: { x0: -18, x1: 18, d: 30 }, H: 5.6, sub: "North side dining hall", build: leutner };

// ---- Fribley Commons ----------------------------------------------------------------------------

function fribley(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.52;
  b.shell("wood", "#4a362b", "plaster", "#f1ede4", "slat", "#a9764a");
  // wood-slat barrel ceiling on blue steel arches
  b.vault("slat", "#c48a56", x0, x1, 0, d, 4.1, H - 4.15, false, 16);
  for (const [z, dir] of [[0.02, 0], [d - 0.02, 1]] as [number, 0 | 1][]) b.lunette("plaster", "#f1ede4", x0, x1, z, dir, 4.1, H - 4.15, false, 16);
  for (let z = 2.5; z < d; z += 4.6) {
    b.archX("metal", "#2b5c9a", x0 + 0.1, x1 - 0.1, z, 3.9, H - 4.25, 0.26, false, 14);
    b.m("metal", "#2b5c9a").box(x0 + 0.15, 0, z, 0.26, 3.95, 0.26);
    b.m("metal", "#2b5c9a").box(x1 - 0.15, 0, z, 0.26, 3.95, 0.26);
    for (const x of [-12, -5.5, 1.5]) {
      b.cyl("metal", "#2d3033", x, 3.4, z + 2, 0.3, 0.3, 0.12, 12, false);
      b.m("metal", "#2d3033").box(x, 3.7, z + 2, 0.02, 2, 0.02);
      b.ball("light", "#ffe3b0", x, 3.4, z + 2, 0.14);
      b.light(x, z + 2, 5, 0.34, false, 3.5);
    }
  }
  b.doors(0, 0, 0, 2.8, 2.5, "#2d4f7a");
  b.box("marble", "#f4f2ee", -3.4, 0, 3, 2, 1.05, 0.8);
  b.npc(-3.4, 4, 1, "Card swipe", false, 0, ["Welcome to Fribley!", "Pasta night. You're welcome.", "South side runs on this place."]);
  // ---- serving kitchen across the back: white counter, blue tile, menu screens
  const kz = d - 3;
  b.box("marble", "#f7f5f1", -5.5, 0, kz, 20, 1.0, 0.9);
  b.rectV("tile", "#2f6fae", -5.5, 0, d - 0.03, 22, 3.6, 1);
  b.box("plaster", "#f7f5f1", -5.5, 2.9, kz, 21, 0.7, 0.5, false);
  b.box("light", "#ffe9c4", -5.5, 1.0, kz + 0.1, 18, 0.22, 0.4, false);
  for (const [x, t] of [[-12.5, "Grill"], [-5.5, "Homestyle"], [1.5, "Pizza · Pasta"]] as [number, string][]) {
    b.sign(t, "", "#0a304e", "#f7f5f1", x, 2.98, kz - 0.26, 2.8, 1);
    b.art(3, x, 1.75, d - 0.06, 3.2, 1.05, 1, "#222");
    b.npc(x + 0.8, d - 1.4, 1, "Dining staff");
    b.light(x, kz, 4, 0.45, false, 2.8);
    b.stations.push({ kind: "toast", x, z: kz - 1.3, y: 0, r: 2, label: "Grab a plate", text: t === "Grill" ? "Burger and waffle fries." : "A little of everything.", icon: "🍔" });
  }
  // ---- the triangle wall, left, over blue booth niches with orange seats
  b.art(4, 8, 2.1, x1, 9, 1.9, 3);
  b.art(4, 18, 2.1, x1, 9, 1.9, 3);
  for (let z = 4.2; z < d - 5; z += 3.6) {
    b.box("plaster", "#2f6fae", x1 - 1.1, 0, z + 1.8, 2.2, 1.9, 0.24);
    b.sofa(x1 - 1.2, z - 1.2, 1.8, 0, "#e0762b");
    b.sofa(x1 - 1.2, z + 1.2, 1.8, 1, "#e0762b");
    b.table(x1 - 1.2, z, 1.6, 0.7, 0.74, "#d9a766", "wood");
  }
  // ---- tall arched windows on the right, maroon banquettes under them
  for (let z = 4.8; z < d - 5; z += 4.6) {
    b.rectV("view", "#ffffff", z, 0.9, x0 + 0.04, 2.2, 2.2, 2, [0, 0.1, 0.1, 0.6]);
    for (const dz of [-1.1, 0, 1.1]) b.m("wood", "#e9e4d8").box(x0 + 0.06, 0.9, z + dz, 0.08, 2.7, 0.07);
    b.m("view", "#ffffff");
    b.rectV("view", "#ffffff", z, 3.1, x0 + 0.04, 1.5, 0.5, 2, [0.02, 0.6, 0.08, 0.7]);
    b.archZ("wood", "#e9e4d8", z - 1.1, z + 1.1, x0 + 0.08, 3.1, 0.6, 0.12);
    b.sofa(x0 + 0.7, z, 3.4, 2, "#7a2531");
    b.table(x0 + 1.9, z, 0.8, 2.4, 0.74, "#d9a766", "wood");
    b.chair(x0 + 2.8, z - 0.6, 3, "#4a3a30");
    b.chair(x0 + 2.8, z + 0.6, 3, "#4a3a30");
    b.lights.push({ x: x0 + 2, z, y: 3.5, r: 4, k: 0.25 });
  }
  for (const [x, z] of [[-12, 7], [-7.5, 8.5], [-12.4, 12], [-7.6, 13.5], [-12, 17.2], [-7.4, 18.6], [-2.4, 9.8], [-2.4, 14.8], [2.6, 12], [2.6, 17.4], [-3, 19.6]]) {
    b.cafe(x, z, "#4a3a30", "#d9a766", 4, true);
    if (b.r() < 0.45) b.npc(x - 0.55, z, 2, student(b), true, 0, ["Fribley over Leutner. Come at me.", "Upperclassmen don't walk north for food.", "The pasta line is worth it.", "Two exams tomorrow. One plate at a time."]);
  }
  b.about("Fribley Commons is the dining hall for the South Residential Village, up the hill past the stairs and the freight bridge.", 4);
}
export const FRIBLEY: Plan = { rect: { x0: -20, x1: 9, d: 28 }, H: 7, sub: "South side dining hall", build: fribley };

// ---- Veale Center -------------------------------------------------------------------------------

function veale(b: Builder) {
  const { x0, x1, H } = b, d = b.d - POOL_HALL; // the fieldhouse; the pool hall (pool.ts) is behind its far wall
  const cx = (x0 + x1) / 2, za = 25, zb = 48, R = 18.5, Ri = 13;
  b.base = 0.56;
  const pool = poolShell(b, d, "#c3c7cb", "#eef0f2");
  natatorium(b, d, pool);
  // white ribbed roof on navy arches
  b.vault("slat", "#f4f6f8", x0, x1, 0, d, 6.2, H - 6.25, false, 16, 5);
  for (const [z, dir] of [[0.02, 0], [d - 0.02, 1]] as [number, 0 | 1][]) b.lunette("plaster", "#eef0f2", x0, x1, z, dir, 6.2, H - 6.25, false, 16);
  for (let z = 6; z < d; z += 7.6) {
    b.archX("metal", "#1d3a6b", x0 + 0.1, x1 - 0.1, z, 6, H - 6.3, 0.4, false, 16);
    for (const x of [x0 + 0.2, x1 - 0.2]) b.m("metal", "#1d3a6b").box(x, 0, z, 0.4, 6.1, 0.4);
    for (const x of [cx - 13, cx - 4.5, cx + 4.5, cx + 13]) {
      b.cyl("light", "#f4f8ff", x, 7.9, z + 3, 0.5, 0.25, 0.3, 10, false);
      b.lights.push({ x, z: z + 3, y: 8, r: 8, k: 0.28 });
    }
  }
  // ---- 200 m track: blue, six lanes, round three courts
  const blue = "#2c62b0";
  for (const z of [za, zb]) {
    b.disc("carpet", blue, cx, z, R, 0.02, Ri - 0.4, true, 40);
    for (let l = 0; l <= 5; l++) b.disc("plaster", "#ffffff", cx, z, Ri + 0.05 + l * 1.08, 0.03, Ri - 0.02 + l * 1.08, true, 48);
  }
  for (const s of [-1, 1]) {
    const p = cx + s * Ri, q = cx + s * R;
    b.rectH("carpet", blue, Math.min(p, q), za, Math.max(p, q), zb, 0.04, true, 4);
    for (let l = 0; l <= 5; l++) b.m("plaster", "#ffffff").box(cx + s * (Ri + l * 1.08), 0.02, (za + zb) / 2, 0.07, 0.03, zb - za);
  }
  // grey infield over everything inside
  b.rectH("concrete", "#aab1b8", cx - Ri + 0.04, za - 8, cx + Ri - 0.04, zb + 8, 0.06, true, 3);
  // ---- three courts across the infield with nets between them (navy skirts)
  const CW = 11;
  for (let i = 0; i < 3; i++) {
    const z = za - 2.4 + i * ((zb - za + 4.8) / 2);
    const L = (x: number, zz: number, w: number, dd: number) => b.m("plaster", "#ffffff").box(x, 0.05, zz, w, 0.02, dd);
    L(cx, z - 5, CW * 2, 0.07);
    L(cx, z + 5, CW * 2, 0.07);
    for (const x of [-CW, 0, CW]) L(cx + x, z, 0.07, 10);
    b.disc("plaster", "#ffffff", cx, z, 1.8, 0.075, 1.72, true, 24);
    for (const s of [-1, 1]) {
      L(cx + s * (CW - 2.9), z - 1.8, 5.8, 0.07);
      L(cx + s * (CW - 2.9), z + 1.8, 5.8, 0.07);
      L(cx + s * (CW - 5.8), z, 0.07, 3.6);
      const x = cx + s * (CW - 0.6);
      b.box("metal", "#ffffff", x, 2.9, z, 0.06, 1.05, 1.8, false);
      b.m("metal", "#2c3e66").box(x + s * 0.9, 3.2, z, 1.8, 0.14, 0.14);
      b.m("metal", "#2c3e66").box(x + s * 1.75, 0, z, 0.2, 3.3, 0.2);
      b.collide(x + s * 1.6, x + s * 1.9, 0, 3.3, z - 0.2, z + 0.2);
      b.box("metal", "#e06a20", x - s * 0.35, 3.05, z, 0.45, 0.03, 0.45, false);
      b.stations.push({ kind: "toast", x: x - s * 3, z, y: 0, r: 2, label: "Shoot hoops", text: i % 2 ? "Swish! Nothing but net." : "Off the rim. Nobody saw.", icon: "🏀" });
    }
    if (i < 2) {
      const nz = z + (zb - za + 4.8) / 4;
      b.rectV("glass", "#e8eef2", cx, 1, nz, Ri * 2, 4, 0);
      b.m("fabric", "#16294d").box(cx, 0, nz, Ri * 2 - 0.4, 1, 0.06);
      b.m("metal", "#2d3136").box(cx, 5, nz, Ri * 2, 0.05, 0.05);
      b.collide(cx - Ri + 2.2, cx + Ri - 2.2, 0, 3, nz - 0.08, nz + 0.08);
    }
  }
  // walls: navy band with the name, pull-out bleachers
  for (const [x, dir] of [[x0, 2], [x1, 3]] as [number, 2 | 3][]) b.wallV("plaster", "#1d3a6b", 0, d, 2.3, 3.3, x + (dir === 2 ? 0.03 : -0.03), dir);
  b.wallV("plaster", "#1d3a6b", x0, x1, 2.8, 3.8, d - 0.03, 1);
  b.sign("CASE WESTERN RESERVE SPARTANS", "", "#ffffff", "#1d3a6b", cx, 2.86, d - 0.06, 7, 1);
  b.sign("GO SPARTANS", "", "#ffffff", "#1d3a6b", (za + zb) / 2, 2.36, x0 + 0.06, 6, 2);
  for (let i = 0; i < 4; i++) {
    b.box("wood", "#b98b5a", cx, 0, d - 0.6 - i * 0.8, 22, (4 - i) * 0.4, 0.8);
    if (i < 2) for (const s of [-11, 11]) b.rail(cx + s, d - 1 - i * 0.8, cx + s, d - 0.2 - i * 0.8, (4 - i) * 0.4, "bars", "#2d3136", 0.9);
    for (let x = cx - 10; x < cx + 10; x += 2) b.stations.push({ kind: "sit", x, z: d - 0.9 - i * 0.8, y: (4 - i) * 0.4, r: 0.8, label: "Sit", yaw: 0 });
  }
  // ---- the lobby: a low block room inside the doors (x0..3, z 0..8.5) with the front desk, card turnstiles,
  // the trophy case and the hall of fame; it opens to the fieldhouse ahead and to the right, short of the track
  b.doors(0, 0, 0, 3.4, 2.6, "#50565c");
  const LX = 3, LZ = 8.5, LH = 3.4;
  b.rectH("terrazzo", "#e4e0d6", x0 + 0.05, 0.05, LX - 0.05, LZ - 0.05, 0.006);
  b.partX(LZ, x0, LX, [[-2.5, 3]], "#f1f0ec", "block", LH);
  b.partZ(LX, 0, LZ, [[4.6, 3]], "#f1f0ec", "block", LH);
  b.box("block", "#f1f0ec", -2.5, 2.6, LZ + 0.1, 3, LH - 2.6, 0.2, false); // bulkheads over the two openings
  b.box("block", "#f1f0ec", LX + 0.1, 2.6, 4.6, 0.2, LH - 2.6, 3, false);
  b.rectH("ceiling", "#ffffff", x0, 0, LX + 0.2, LZ + 0.2, LH, false);
  b.rectH("plaster", "#dfe2e6", x0, 0, LX + 0.2, LZ + 0.2, LH + 0.3);
  b.wallV("plaster", "#1d3a6b", x0, LX + 0.2, LH, LH + 0.3, LZ + 0.2, 0);
  b.wallV("plaster", "#1d3a6b", 0, LZ + 0.2, LH, LH + 0.3, LX + 0.2, 2);
  for (const [x, z] of [[-5.5, 2.2], [-1, 2.2], [-5.5, 6.2], [-1, 6.2], [1.8, 4.4]]) b.light(x, z, 3.6, 0.3, true, LH);
  b.sign("Veale Center", "Horsburgh Gymnasium · Pool · Courts", "#ffffff", "#0a304e", -2.5, 2.75, LZ - 0.12, 3.6, 1);
  // front desk on the left: counter with a stone top, a screen and the card reader, the attendant behind
  b.box("wood", "#8a6440", -6.1, 0, 3.6, 0.7, 1.05, 3.2);
  b.m("marble", "#eeebe4").box(-6.15, 1.05, 3.6, 0.9, 0.04, 3.3);
  monitor(b, -6.3, 1.09, 3, 3, 0.48, 13, false);
  b.m("metal", "#1d1f22").box(-5.78, 1.09, 4.4, 0.12, 0.05, 0.1);
  b.npc(-7.1, 3.6, 2, "Front desk", false, 0, ["Tap your CaseOne card and you're in.", "Track's open. Faster lanes on the inside.", "Pool is down the hall, past Horsburgh."]);
  b.art(11, 3.6, 2.4, x0 + 0.05, 2.2, 0.7, 2);
  // three card turnstiles across the way in, with glass wings
  for (const x of [-3.85, -2.5, -1.15]) {
    b.box("metal", "#b9bec4", x, 0, 6.7, 0.22, 1.0, 1.1);
    b.m("metal", "#2a2d31").box(x, 1.0, 6.45, 0.18, 0.02, 0.22);
    b.m("light", "#7cf0a0").box(x, 1.02, 6.45, 0.08, 0.005, 0.08);
    if (x < -1.2) b.rectV("glass", "#dfeaf0", 6.7, 0.25, x + 0.35, 0.8, 0.7, 2);
  }
  // trophy case on the back wall, lit from inside; the hall of fame beside it
  const TC = b.m("wood", "#4a3a2c");
  TC.box(-6.4, 0, LZ - 0.32, 2.8, 0.9, 0.45); // base cabinet
  TC.box(-6.4, 2.12, LZ - 0.32, 2.8, 0.1, 0.45); // top
  for (const x of [-7.75, -5.05]) TC.box(x, 0.9, LZ - 0.32, 0.1, 1.22, 0.45);
  b.collide(-7.8, -5, 0, 2.2, LZ - 0.55, LZ - 0.1);
  b.rectV("light", "#fff3d6", -6.4, 0.9, LZ - 0.105, 2.6, 1.22, 1);
  for (const sy of [0.95, 1.5]) {
    b.m("glass", "#e8eef2").box(-6.4, sy, LZ - 0.32, 2.6, 0.02, 0.38);
    for (let i = 0; i < 5; i++) {
      const tx = -7.4 + i * 0.5, th = 0.22 + ((i * 7) % 3) * 0.08;
      b.cyl("metal", "#d9b24a", tx, sy + 0.02, LZ - 0.32, 0.05, 0.06, 0.05, 8, false);
      b.cyl("metal", "#e0bb55", tx, sy + 0.08, LZ - 0.32, 0.025, th - 0.12, 0.025, 6, false);
      b.cyl("metal", "#e8c460", tx, sy + th - 0.06, LZ - 0.32, 0.04, 0.1, 0.08, 8, false);
    }
  }
  b.rectV("glass", "#e8eef2", -6.4, 0.9, LZ - 0.545, 2.6, 1.25, 1);
  b.sign("Spartan Hall of Fame", "", "#ffffff", "#1d3a6b", -6.4, 2.3, LZ - 0.1, 2.6, 1);
  for (const z of [6.1, 7.1]) b.art(12, z, 1.45, x0 + 0.05, 0.6, 0.75, 2);
  // bench under the front windows, vending, plant, bins
  b.box("wood", "#b98b5a", -5.8, 0, 0.45, 2.4, 0.45, 0.45);
  for (const x of [-6.6, -5]) b.stations.push({ kind: "sit", x, z: 0.85, y: 0, r: 0.7, label: "Sit", yaw: FACE_YAW[0] });
  vending(b, LX - 0.52, 1.9, 3, "#7a1f24");
  b.plant(x0 + 0.6, 0.6, 1.1);
  b.bins(-3.2, 0.4, 0, 0);
  b.box("furn", "#4a3a2c", x1 - 0.4, 0, 8, 0.6, 2.2, 6);
  b.rectV("glass", "#dfeaf0", 8, 0.5, x1 - 0.72, 5.6, 1.6, 3);
  for (let z = 5.8; z < 10.5; z += 0.8) b.cyl("metal", "#e0b64a", x1 - 0.62, 1.0, z, 0.1, 0.4, 0.16, 8, false);
  b.npc(cx - Ri - 2, za + 6, 0, student(b), false, 0, ["Twelve laps down. Three to go.", "Five laps is a kilometre."]);
  b.npc(cx + Ri + 3, zb - 5, 1, student(b), false, 0, ["Lane four. Always lane four."]);
  b.npc(cx, za - 5.5, 0, "Coach", false, 0, ["Hustle! Two more laps!", "Intramurals sign-up is open.", "Hydrate, people!"]);
  b.stations.push({ kind: "toast", x: cx - Ri - 2.8, z: za + 10, y: 0, r: 2.2, label: "Run a lap", text: "One lap: 200 metres. Only seven more to the mile.", icon: "🏃" });
  b.about("The Veale Convocation, Recreation and Athletic Center holds an indoor 200-metre track around a fieldhouse of courts.", 1.4, 0);
}
export const VEALE: Plan = { rect: { x0: -8, x1: 34, d: 70 + POOL_HALL }, H: 13, sub: "Athletic center", build: veale };

// ---- Wyant --------------------------------------------------------------------------------------

function treadmill(b: Builder, x: number, z: number, s: 1 | -1, bike = false) {
  b.box("metal", "#2b2e33", x, 0, z, 0.8, 0.22, 1.7);
  b.m("fabric", "#15171a").box(x, 0.22, z, 0.5, 0.02, 1.5);
  for (const o of [-0.36, 0.36]) b.m("metal", "#8f959b").box(x + o, 0.22, z + s * 0.62, 0.06, 1.05, 0.08);
  b.m("metal", "#2b2e33").box(x, 1.2, z + s * 0.66, 0.78, 0.4, 0.1);
  b.m("light", "#7fb7e8").box(x, 1.28, z + s * 0.6, 0.46, 0.24, 0.02);
  if (bike) for (const o of [-0.26, 0.26]) b.beam("metal", "#c4c9ce", [x + o, 0.35, z - s * 0.5], [x + o, 1.55, z + s * 0.35], 0.05);
}

function wyant(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.56;
  b.shell("carpet", "#2d4f86", "plaster", "#f1f1ee", "plaster", "#f4f4f2");
  b.doors(0, 0, 0, 2.8);
  b.curtain(1, d - 1, x0, 2, 0.3, H - 0.4, 1.6, "#3a3f45", 2.2);
  b.curtain(x0 + 1, x1 - 1, d, 1, 0.3, H - 0.4, 1.6, "#3a3f45", 2.2);
  // open white ceiling: round ducts and tube lights
  for (const x of [-9, 0]) for (let i = 0; i < 2; i++) b.beam("metal", "#eceeef", [x + i * 4.5, H - 0.55, 0], [x + i * 4.5, H - 0.55, d], i ? 0.2 : 0.6, i ? 0.2 : 0.6);
  for (let x = x0 + 2.5; x < x1; x += 4) for (let z = 3; z < d; z += 4) {
    b.m("light", "#fbfdff").box(x, H - 0.75, z, 0.16, 0.06, 2.6);
    b.lights.push({ x, z, y: H - 0.8, r: 4.5, k: 0.3 });
  }
  b.box("wood", "#c99a62", 4.4, 0, 3.4, 2.8, 1.05, 0.7);
  b.sign("Wyant Athletic and Wellness Center", "", "#ffffff", "#0a304e", 4.4, 2.5, 0.05, 3.6, 0);
  b.npc(4.4, 4.4, 1, "Front desk", false, 0, ["Wipe down when you're done, please!", "Football's in the weight room till four."]);
  // cardio facing the windows
  for (let x = x0 + 1.6; x < x1 - 1; x += 1.45) treadmill(b, x, d - 1.9, 1);
  for (let x = x0 + 3; x < x1 - 1; x += 1.45) treadmill(b, x, d - 4.9, 1, true);
  for (const x of [-8, -2.2, 4]) b.npc(x, d - 2, 0, student(b), false, 0.24, ["Zone two. Can't talk.", "Great view of the field from here."]);
  b.stations.push({ kind: "toast", x: 1, z: d - 3.3, y: 0, r: 2, label: "Work out", text: "Two miles. Legs: gone.", icon: "💪" });
  // racks and benches, left wall
  for (let z = 6.5; z < d - 7; z += 3) {
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) b.m("metal", "#1d3a6b").box(x1 - 1.6 + dx, 0, z + dz, 0.1, 2.3, 0.1);
    b.m("metal", "#1d3a6b").box(x1 - 1.6, 2.25, z, 1.3, 0.1, 1.3);
    b.m("metal", "#c4c9ce").box(x1 - 1.6, 1.25, z, 0.05, 0.05, 2.1);
    for (const o of [-0.95, 0.95]) b.m("metal", "#17191c").box(x1 - 1.6, 1.05, z + o, 0.45, 0.45, 0.1);
    b.m("fabric", "#17191c").box(x1 - 1.6, 0.4, z, 1.2, 0.1, 0.4);
    b.collide(x1 - 2.4, x1 - 0.8, 0, 2.3, z - 0.8, z + 0.8);
  }
  b.box("metal", "#2b2e33", -3, 0, 6.6, 5, 0.9, 0.5); // dumbbells
  for (let x = -5.2; x < -0.6; x += 0.36) b.m("metal", "#4a4f55").box(x, 0.9, 6.6, 0.2, 0.18, 0.4);
  b.rectH("carpet", "#1b1d20", x0 + 0.6, 4, -6, 10, 0.02);
  b.art(11, x0 + 4.5, 2.3, 0, 3, 1.2, 0);
  b.about("The Wyant Center opened beside DiSanto Field for athletes and everyone living in the North Residential Village.", 2.4);
}
export const WYANT: Plan = { rect: { x0: -14, x1: 9, d: 20 }, H: 4.8, sub: "Fitness center", build: wyant };

// ---- Sears think[box] ---------------------------------------------------------------------------

function thinkbox(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.5;
  b.shell("concrete", "#c9c6bf", "plaster", "#f2f1ed", "plaster", "#d8c9ae");
  b.doors(0, 0, 0, 3, 2.6, "#50565c");
  b.curtain(x0 + 0.5, -1.7, 0, 0, 0.5, 3.6, 1.6, "#50565c", 1.6);
  b.curtain(1.7, 12, 0, 0, 0.5, 3.6, 1.6, "#50565c", 1.6);
  // white mushroom columns of the old warehouse, pipes and tube lights under a tan ceiling
  for (const x of [-4.5, 4.5, 13.5]) for (const z of [9.5, 17.5]) {
    b.cyl("plaster", "#f7f6f2", x, 0, z, 0.42, H - 1.1, 0.42, 16);
    b.cyl("plaster", "#f7f6f2", x, H - 1.1, z, 0.42, 0.85, 1.35, 16, false);
    b.box("plaster", "#f7f6f2", x, H - 0.25, z, 3.2, 0.25, 3.2, false);
  }
  for (const [z, w] of [[5.5, 0.4], [13.5, 0.26], [21.5, 0.4]]) b.beam("metal", "#f1f2f2", [x0, H - 0.5, z], [x1, H - 0.5, z], w, w);
  for (let x = x0 + 2.6; x < x1; x += 4.4) for (let z = 3.4; z < d; z += 4) {
    b.m("light", "#fbfdff").box(x, H - 0.8, z, 2.4, 0.06, 0.14);
    b.lights.push({ x, z, y: H - 0.8, r: 4.6, k: 0.32 });
  }
  const pine = "#d18a4c";
  // ---- 1: Community. Desk with a knotty-pine wall on the left, the seven-floor directory on the right
  b.box("wood", pine, 6, 0, 6.1, 5, 2.6, 0.25);
  b.box("wood", pine, 6, 0, 3.9, 3.6, 1.0, 0.7);
  b.m("plaster", "#f7f6f2").box(6, 1.0, 3.9, 3.8, 0.06, 0.9);
  b.sign("Sears think[box]", "Larry Sears and Sally Zlotnick Sears", "#ffffff", "#0a304e", 6, 1.5, 5.95, 3.6, 1);
  b.npc(6, 5, 1, "think[box] staff", false, 0, ["First time? It's free. Anyone can use it, even the public.", "Laser cutter training is on Tuesdays.", "Closed-toe shoes past the yellow line."]);
  const floors = ["7  Incubation", "6  Entrepreneurship", "5  Project Space", "4  Fabrication", "3  Prototyping", "2  Collaboration", "1  Community"];
  floors.forEach((t, i) => b.sign(t, "", "#ffffff", i === 6 ? "#d2691e" : "#0a304e", 4.2, 3.0 - i * 0.34, x0 + 0.04, 2.5, 2));
  b.lift(6.8, x0, 2);
  b.sofa(-4.6, 4.6, 2.6, 1, "#2f6d73");
  b.easy(-6.6, 3, 2, "#e0762b");
  b.rtable(-4.8, 3, 0.5, 0.42, "#f4f3ef");
  // ---- 3: Prototyping. Printers on racks along the right wall, laser cutters at the back
  b.hang("3D Printing", "", -5, 2.9, 11, 2, "x", "#ffffff", "#16294d");
  b.wallV("wood", pine, 8.4, d, 0, 1.2, x0 + 0.03, 2);
  for (let z = 10; z < d - 1.5; z += 1.1) for (const y of [0.9, 1.6]) {
    b.m("metal", "#26292d").box(x0 + 0.55, y, z, 0.6, 0.06, 1.0);
    b.m("metal", "#33373c").box(x0 + 0.5, y + 0.06, z, 0.5, 0.52, 0.6);
    b.rectV("light", z % 2 < 1 ? "#ffd9a8" : "#bfe6ff", z, y + 0.12, x0 + 0.76, 0.46, 0.36, 2);
    b.m("plaster", ["#e4572e", "#3c7dd9", "#57b35b", "#f2c14e"][Math.floor(b.r() * 4)]).box(x0 + 0.78, y + 0.12, z, 0.02, 0.12 + b.r() * 0.16, 0.14);
  }
  b.box("metal", "#26292d", x0 + 0.5, 0, (10 + d - 1.5) / 2, 0.9, 0.9, d - 11.5);
  b.stations.push({ kind: "toast", x: x0 + 2, z: 15, y: 0, r: 1.8, label: "Start a 3D print", text: "Printing a Spartan helmet. Four hours left.", icon: "🖨️" });
  b.hang("Laser Cutting", "", -1, 2.9, 20.4, 2.2, "x", "#ffffff", "#16294d");
  for (const x of [-4, -1, 2]) {
    b.box("metal", "#a4342c", x, 0, d - 1.6, 2, 1.0, 1.3);
    b.m("glass", "#5d6b78");
    b.beam("metal", "#2b2e33", [x, 1.05, d - 2.2], [x, 1.5, d - 1.1], 1.8, 0.06);
    b.beam("metal", "#c4c9ce", [x + 0.7, 1, d - 0.9], [x + 0.7, H - 0.5, d - 0.5], 0.24);
  }
  b.stations.push({ kind: "toast", x: -1, z: d - 3, y: 0, r: 1.6, label: "Laser cut something", text: "One wooden keychain. Smells like a campfire.", icon: "🔥" });
  // ---- electronics benches, middle: black tops on white legs, scopes, blue snorkels
  b.hang("Electronics", "", 1, 2.9, 11, 2, "x", "#ffffff", "#16294d");
  for (const z of [12.2, 15.4]) {
    for (const x of [-1.6, 2]) {
      b.box("furn", "#23262a", x, 0.84, z, 3.2, 0.08, 1.1, false);
      for (const [a, c] of [[-1.5, -0.45], [1.5, -0.45], [-1.5, 0.45], [1.5, 0.45]]) b.m("metal", "#f1f2f2").box(x + a, 0, z + c, 0.08, 0.84, 0.08);
      b.collide(x - 1.6, x + 1.6, 0, 0.92, z - 0.55, z + 0.55);
      b.m("metal", "#d9dcdf").box(x - 0.6, 0.92, z + 0.1, 0.6, 0.36, 0.3);
      b.rectV("art", "#ffffff", x - 0.6, 0.94, z - 0.06, 0.55, 0.32, 1, [0.004, 0.254, 0.246, 0.496]);
      b.m("metal", "#2b5c9a").box(x + 0.8, 0.92, z + 0.1, 0.4, 0.3, 0.3);
      b.beam("metal", "#2f7fd0", [x + 0.2, 1.6, z], [x + 0.9, 2.5, z + 0.3], 0.14);
      b.beam("metal", "#2f7fd0", [x + 0.9, 2.5, z + 0.3], [x + 0.9, H - 0.5, z + 0.3], 0.14);
      b.cyl("metal", "#2f7fd0", x + 0.2, 1.4, z, 0.22, 0.2, 0.08, 10, false);
      b.chair(x - 0.4, z - 1, 0, "#2b2e33");
      b.chair(x + 0.8, z - 1, 0, "#2b2e33");
    }
  }
  b.npc(-2, 11.2 - 0.3, 0, student(b), true, 0, ["My soldering iron and I need a minute.", "Senior project. Don't ask.", "It worked yesterday."]);
  b.stations.push({ kind: "use", x: 3.6, z: 9, y: 0, r: 4, label: "Look around", place: "sears" });
  // ---- 4: Fabrication, left, behind the yellow line
  for (const [x, z, w, l] of [[9, 15, 0.1, 17], [16, 6.6, 14, 0.1]]) b.m("plaster", "#f0c419").box(x, 0, z, w, 0.02, l);
  b.hang("Fabrication", "Closed-toe shoes · Eye protection", 13.5, 2.9, 7.2, 3, "x", "#ffffff", "#16294d");
  // green sheet-metal shear and ironworker
  b.box("metal", "#3f7d57", 12, 0, d - 2, 3.4, 1.3, 1.2);
  b.box("metal", "#356b4a", 12, 1.3, d - 1.8, 3.4, 0.5, 0.6);
  b.box("metal", "#3f7d57", 16.4, 0, d - 1.8, 1.4, 1.9, 1.1);
  b.m("metal", "#f0c419").box(16.4, 1.0, d - 2.4, 0.9, 0.2, 0.1);
  // black milling machines
  for (const z of [11, 14.5]) {
    b.box("metal", "#24272b", 18.6, 0, z, 0.9, 2.3, 1.0);
    b.m("metal", "#24272b").box(17.9, 1.7, z, 1.2, 0.5, 0.6);
    b.m("metal", "#8f959b").box(17.5, 1.2, z, 0.12, 0.5, 0.12);
    b.box("metal", "#4a4f55", 17.5, 0.85, z, 0.8, 0.14, 1.7);
    b.collide(17.1, 17.9, 0, 0.9, z - 0.8, z + 0.8);
  }
  // CNC router, tool cabinets, pegboard
  b.box("metal", "#d9dcdf", 13.2, 0, 11.6, 3, 0.85, 1.8);
  b.m("metal", "#2b2e33").box(13.2, 1.3, 11.6, 0.3, 0.2, 2);
  for (const o of [-1, 1]) b.m("metal", "#2b2e33").box(13.2, 0.85, 11.6 + o, 0.2, 0.6, 0.1);
  b.box("wood", pine, 13.2, 0.85, 11.6, 2, 0.04, 1.2, false);
  for (let z = 8; z < d - 4; z += 1.5) {
    b.box("metal", "#2b5c9a", x1 - 0.5, 0, z, 0.8, 1.1, 1.2);
    for (let k = 0; k < 4; k++) b.m("metal", "#8fb4dc").box(x1 - 0.92, 0.2 + k * 0.24, z, 0.02, 0.03, 0.9);
  }
  b.panel(13, 11, 1.4, x1, 5, 1.8, 3, "#8a6040");
  b.panel(13, 17, 1.4, x1, 4, 1.8, 3, "#8a6040");
  b.npc(12, 13.4, 1, "Fabrication tech", false, 0, ["Safety glasses. Yes, you. Yes, now.", "Measure twice, CNC once.", "Need wood? Bin's by the shear."]);
  b.npc(15.4, 16.6, 3, student(b), false, 0, ["Building a go-kart frame.", "The waterjet is upstairs. It's unreal."]);
  // ---- project tables, back middle
  for (const x of [5.6]) {
    b.box("wood", pine, x, 0.8, 19.6, 2.4, 0.08, 1.2, false);
    b.collide(x - 1.2, x + 1.2, 0, 0.88, 19, 20.2);
    for (const o of [-1, 1]) b.m("metal", "#f1f2f2").box(x + o, 0, 19.6, 0.1, 0.8, 1);
    b.m("plaster", "#e4572e").box(x, 0.88, 19.6, 0.5, 0.24, 0.3);
  }
  b.art(6, 7, 1.2, d, 2.4, 2, 1, "#3a3f45");
  b.about("Sears think[box] fills the seven floors of the Richey Mixon Building. It is one of the largest university makerspaces, free and open to everyone.", -3.4);
}
export const THINKBOX: Plan = { rect: { x0: -9, x1: 21, d: 24 }, H: 5.2, title: "Sears think[box]", sub: "Innovation center · Richey Mixon Building", build: thinkbox };

// ---- house and first-year hall: a lounge, a corridor, and furnished doubles ---------------------

/** One double: t runs from the door (0) to the window (len). s is which way that is along z. */
function double(b: Builder, a: number, w: number, zDoor: number, s: 1 | -1, len: number, window: boolean) {
  const c = a + w / 2;
  const Z = (t: number) => zDoor + s * t;
  const bx = (k: Parameters<Builder["box"]>[0], col: string, x: number, y: number, t0: number, t1: number, ww: number, h: number, solid = true) => b.box(k, col, x, y, (Z(t0) + Z(t1)) / 2, ww, h, Math.abs(t1 - t0), solid);
  const L = a + w - 0.12, R = a + 0.12; // left and right walls coming in when s is +1
  b.rectH("wood", "#d2a05f", a, Math.min(Z(0), Z(len)), a + w, Math.max(Z(0), Z(len)), 0.006);
  const sheet = ["#31578f", "#8a3b52", "#4d7a57", "#d8b04a", "#6a5a8f"];
  // four-door maple wardrobe beside the door
  bx("wood", "#c9955a", R + 0.75, 0, 0.2, 0.85, 1.4, 2.0);
  for (const o of [-0.35, 0, 0.35]) b.m("furn", "#6b4a2c").box(R + 0.75 + o, 0.08, Z(0.86), 0.015, 1.84, 0.02);
  // white dresser the other side
  bx("plaster", "#f4f2ee", L - 0.35, 0, 0.25, 1.1, 0.6, 1.1);
  for (let k = 1; k < 5; k++) b.m("furn", "#b9b4aa").box(L - 0.66, k * 0.22, Z(0.67), 0.015, 0.015, 0.8);
  // oak bed along the left wall
  bx("wood", "#c48d4f", L - 0.5, 0.25, len - 2.25, len - 0.2, 0.98, 0.16, false);
  bx("fabric", sheet[Math.floor(b.r() * 5)], L - 0.5, 0.41, len - 2.2, len - 0.75, 0.92, 0.22, false);
  bx("fabric", "#f2efe8", L - 0.5, 0.41, len - 0.75, len - 0.25, 0.7, 0.28, false);
  for (const t of [len - 2.25, len - 0.2]) bx("wood", "#c48d4f", L - 0.5, 0, t - 0.04, t + 0.04, 0.98, 0.85, false);
  b.collide(L - 1, L, 0, 0.62, Math.min(Z(len - 2.25), Z(len - 0.2)), Math.max(Z(len - 2.25), Z(len - 0.2)));
  b.stations.push({ kind: "sit", x: L - 1.2, z: Z(len - 1.3), y: 0, r: 0.8, label: "Sit", yaw: Math.PI / 2 });
  // lofted bed on the right with the fridge, desk and chair underneath
  for (const t of [len - 2.25, len - 0.2]) for (const o of [0.08, 0.96]) bx("wood", "#c48d4f", R + o, 0, t - 0.04, t + 0.04, 0.08, 2.0, false);
  bx("wood", "#c48d4f", R + 0.52, 1.55, len - 2.25, len - 0.2, 0.98, 0.14, false);
  bx("fabric", sheet[Math.floor(b.r() * 5)], R + 0.52, 1.69, len - 2.2, len - 0.25, 0.92, 0.2, false);
  bx("wood", "#c9955a", R + 0.4, 0.7, len - 1.6, len - 0.3, 0.7, 0.06, false);
  b.m("light", "#bfe0ff").box(R + 0.3, 0.95, Z(len - 0.95), 0.03, 0.3, 0.5);
  bx("metal", "#17191c", R + 0.35, 0, len - 2.2, len - 1.65, 0.55, 0.85, false);
  b.collide(R, R + 1.0, 0, 2.0, Math.min(Z(len - 2.25), Z(len - 0.2)), Math.max(Z(len - 2.25), Z(len - 0.2)));
  if (window) {
    const zw = Z(len), dir = s > 0 ? 1 : 0;
    // when the building's own glass rules this wall, its windows are drawn there (glaze): only hang blinds over them
    const own = b.ruled(zw, dir) ? b.glass.filter((g) => g.dir === dir && Math.abs(g.c - zw) < 0.2 && g.a0 < a + w - 0.3 && g.a1 > a + 0.3 && g.y0 < 2) : null;
    if (!own) {
      b.rectV("view", "#ffffff", c, 0.95, zw - s * 0.03, 1.3, 1.3, dir, [0.1, 0.12, 0.17, 0.5]);
      for (const o of [-0.67, 0, 0.67]) b.m("plaster", "#f7f5f0").box(c + o, 0.9, zw - s * 0.06, 0.07, 1.4, 0.06);
    }
    const wins = own ? own.map((g) => [Math.max(g.a0, a + 0.15), Math.min(g.a1, a + w - 0.15), g.y1] as const) : [[c - 0.68, c + 0.68, 2.25] as const];
    for (const [w0, w1, top] of wins) {
      const n = Math.max(2, Math.round(2 + b.rc() * 3)); // blinds pulled part way down
      for (let k = 0; k < n; k++) b.m("plaster", "#f7f5f0").box((w0 + w1) / 2, top - 0.1 - k * 0.11, zw - s * 0.09, w1 - w0, 0.07, 0.03);
      b.m("plaster", "#f7f5f0").box((w0 + w1) / 2, top - 0.06, zw - s * 0.09, w1 - w0 + 0.06, 0.06, 0.06);
      b.lights.push({ x: (w0 + w1) / 2, z: Z(len - 1), y: 2, r: 2.8, k: 0.3 });
    }
  }
  b.art(b.r() < 0.5 ? 11 : 6, Z(len - 1.2), b.r() < 0.5 ? 1.3 : 1.2, L + 0.08, 1.1, b.r() < 0.5 ? 0.5 : 0.8, 3);
  b.lights.push({ x: c, z: Z(len / 2), y: 2.6, r: 3, k: 0.25 });
  // what the two of them brought (b.rc, so the furniture above never moves): every room comes out different
  const r = b.rc, pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const z0 = (t0: number, t1: number) => Math.min(Z(t0), Z(t1)), z1 = (t0: number, t1: number) => Math.max(Z(t0), Z(t1));
  if (r() < 0.85) b.rectH("fabric", pick(["#7d8fa6", "#b4675c", "#d6c49d", "#5f7f6b", "#8b7aa6", "#c9a24a", "#3f4a5c"]), c - 0.55, z0(1.25, len - 0.45), c + 0.55, z1(1.25, len - 0.45), 0.014);
  // posters on the wall between the door and the loft
  const posters = [6, 11, 4, 0, 12, 2];
  for (const t of [1.3, 1.98]) if (r() < 0.8) b.art(pick(posters), Z(t), 1.15 + r() * 0.2, R - 0.08, 0.5 + r() * 0.12, 0.66 + r() * 0.14, 2);
  // string lights along the loft rail
  if (r() < 0.5) {
    const col = pick(["#ffe7a8", "#ffd6e8", "#d8f0ff"]);
    for (let t = len - 2.15; t < len - 0.25; t += 0.19) b.m("light", col).box(R + 1.03, 1.93 + Math.sin(t * 9) * 0.02, Z(t), 0.025, 0.025, 0.025);
    b.lights.push({ x: R + 1.1, z: Z(len - 1.2), y: 1.9, r: 1.4, k: 0.08 });
  }
  // a lamp and books on the dresser, a bin, a laundry bag at the foot of the bed
  b.cyl("metal", "#2d3136", L - 0.35, 1.1, Z(0.42), 0.06, 0.02, 0.06, 8, false);
  b.cyl("metal", "#2d3136", L - 0.35, 1.12, Z(0.42), 0.012, 0.26, 0.012, 6, false);
  b.cyl("light", pick(["#ffe2a8", "#f6efe2", "#9fd3c7"]), L - 0.35, 1.36, Z(0.42), 0.13, 0.15, 0.07, 10, false);
  b.lights.push({ x: L - 0.4, z: Z(0.5), y: 1.45, r: 1.5, k: 0.12 });
  b.clutter(L - 0.35, 1.1, Z(0.85), 0.5, 0.4);
  b.cyl("metal", pick(["#2d3136", "#3b6aa0", "#e4e2dc"]), R + 0.22, 0, Z(2.12), 0.13, 0.32, 0.15, 10, false);
  if (r() < 0.6) b.cyl("fabric", pick(["#cfc6b4", "#4b5f7a", "#7a3b44"]), L - 0.32, 0, Z(len - 2.5), 0.2, 0.46, 0.23, 10, false);
  // flush ceiling light
  b.cyl("light", "#fff6e6", c, b.H - 0.07, Z(len / 2), 0.24, 0.07, 0.2, 16, false);
}

export function house(b: Builder, name: string, brick: boolean) {
  const { x0, x1, d, H } = b;
  b.trueColor = true;
  const RL = 4.6, CW = 1.9;
  const two = d >= 17;
  const zc0 = d - RL - CW; // corridor front wall
  const L = two ? zc0 - RL : zc0; // lounge depth
  const n0 = Math.max(1, Math.floor(b.W / 3.7)), w0 = b.W / n0, mid0 = Math.max(0, Math.min(n0 - 1, Math.floor(-x0 / w0)));
  b.base = 0.5;
  b.wallK = "block"; // residence halls: painted concrete block, corridor and rooms
  b.shell("stripe", "#b9b2a8", "block", "#f1ead9", "ceiling", "#ffffff");
  b.doors(0, 0, 0);
  b.sign(name, "", "#ffffff", "#0a304e", x0 + (mid0 + 0.5) * w0, 2.72, L - 0.14, Math.min(5, w0 + 1), 1);
  if (brick) b.wallV("brick", "#9a5a44", x0, x1, 0, H, 0.02, 0), b.doors(0, 0.02, 0);
  b.lightGrid(4, 4.2, 0.36, 0, L);
  for (let x = x0 + 2; x < x1; x += 4) b.light(x, zc0 + CW / 2, 3, 0.3);
  // ---- rooms along the back (and in front of the corridor when there is space)
  const n = n0, w = w0;
  let num = 101;
  const mid = mid0;
  const row = (zDoor: number, s: 1 | -1, win: boolean) => {
    const gaps: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = x0 + i * w, c = a + w / 2;
      if (s < 0 && i === mid) {
        gaps.push([c, w - 0.6]); // the way through from the lounge
        continue;
      }
      if (i > 0) b.partZ(a, Math.min(zDoor, zDoor + s * RL), Math.max(zDoor, zDoor + s * RL), [], "#f1ead9");
      const open = i % 3 !== 1 || n < 3;
      if (open) {
        gaps.push([c, 1.0]);
        double(b, a, w, zDoor, s, RL, win);
      } else b.woodDoor(c, zDoor - s * 0.1, s > 0 ? 1 : 0, 0.95, 2.1, 0, "Somebody lives here. It's locked.");
      if (b.signs.length < 10) b.sign(String(num), "", "#ffffff", "#0a304e", c + 0.85, 1.6, zDoor - s * 0.12, 0.34, s > 0 ? 1 : 0);
      num++;
    }
    if (s < 0 && mid + 1 < n) b.partZ(x0 + (mid + 1) * w, zDoor - RL, zDoor, [], "#f1ead9");
    if (s < 0 && mid > 0) b.partZ(x0 + mid * w, zDoor - RL, zDoor, [], "#f1ead9");
    b.partX(zDoor, x0, x1, gaps, "#f1ead9");
    b.dressWall(x0, x1, zDoor - s * 0.1, s > 0 ? 1 : 0, gaps);
  };
  row(zc0 + CW, 1, true);
  if (two) {
    row(zc0, -1, false);
    b.partX(L, x0, x1, [[x0 + (mid + 0.5) * w, w - 0.6]], "#f1ead9");
  } else b.partX(zc0, x0, x1, [[Math.max(x0 + 2, Math.min(x1 - 2, 0)), 2.6]], "#f1ead9");
  b.wearPath(x0, zc0 + 0.15, x1, zc0 + CW - 0.15);
  b.corridorEnd(zc0 + CW / 2, x0, 2, CW);
  b.corridorEnd(zc0 + CW / 2, x1, 3, CW);
  if (L <= 6) x1 > -x0 ? b.corridorEnd(L / 2, x1, 3, 2.6) : b.corridorEnd(L / 2, x0, 2, 2.6);
  // ---- lounge
  const side = x1 > -x0 ? 1 : -1;
  const lx = side > 0 ? Math.min(x1 - 3, 4.6) : Math.max(x0 + 3, -4.6), lz = Math.min(L - 1.6, 3.4);
  b.rectH("carpet", "#35557f", lx - 2.2, lz - 1.7, lx + 2.2, lz + 1.3, 0.008);
  b.sofa(lx, lz + 0.9, 3.4, 1, "#4a6f8f");
  b.easy(lx - side * 2, lz - 0.4, side > 0 ? 2 : 3, "#c8742f");
  b.table(lx, lz - 0.5, 1.4, 0.7, 0.42, "#b98650", "wood");
  b.panel(3, lx, 1.2, 0, 2, 1.2, 0, "#111");
  b.stations.push({ kind: "toast", x: lx, z: 1.2, y: 0, r: 1.4, label: "Play Smash", text: "You lost to the RA again.", icon: "🎮" });
  b.art(6, lx, 1.2, L - 0.1, 2.2, 1.6, 1, "#6b4a2c");
  const ox = -lx;
  if (ox > x0 + 1.5 && ox < x1 - 1.5) {
    b.cafe(ox, lz, "#2b4a8b", "#d9a766", 4, true);
    b.npc(ox - 0.55, lz, 2, "RA", true, 0, ["Quiet hours start at 11!", "Floor meeting tonight, free pizza.", "Don't microwave fish. Please."]);
    b.windows(ox - 2, ox + 2, 0, 0, 1, 1.5, 1.5, 2);
    for (let i = 0; i < 3; i++) b.box("metal", "#b8913a", ox < 0 ? x0 + 0.2 : x1 - 0.2, 0.9 + i * 0.36, Math.min(3, L - 1.4), 0.3, 0.34, 2, false);
  }
  if (L > 6) {
    const px = side > 0 ? Math.min(x1 - 2.4, 10.4) : Math.max(x0 + 2.4, -10.4);
    b.box("wood", "#2f6b4a", px, 0.72, L / 2, 1.5, 0.1, 2.7, false); // pool table
    b.box("wood", "#6b4327", px, 0, L / 2, 1.3, 0.72, 2.5);
    for (const o of [-0.78, 0.78]) b.m("wood", "#6b4327").box(px + o, 0.72, L / 2, 0.14, 0.16, 2.86);
    b.cafe(side > 0 ? 3.2 : -3.2, L - 2, "#2b4a8b", "#d9a766", 4, true);
    b.stations.push({ kind: "toast", x: px - side * 1.4, z: L / 2, y: 0, r: 1.2, label: "Play pool", text: "Scratched on the eight ball.", icon: "🎱" });
    b.box("tile", "#e9e6df", side > 0 ? x0 + 0.5 : x1 - 0.5, 0, L - 2, 0.9, 0.92, 3); // kitchenette
    b.box("metal", "#d9dcdf", side > 0 ? x0 + 0.5 : x1 - 0.5, 0, L - 0.5, 0.8, 1.8, 0.8);
    b.easy(lx + side * 2.6 * -1, L - 1, 1, "#4a6f8f");
  }
  b.plant(lx + side * 2.2 > x1 - 0.8 ? x1 - 0.8 : lx + side * 2.2 < x0 + 0.8 ? x0 + 0.8 : lx + side * 2.2, L - 0.7, 0.9);
  // a floor lamp by the sofa, the RA's board and the house paintings on the back wall
  const fx = lx - side * 1.95, fz = lz + 1.0;
  b.cyl("metal", "#2d3136", fx, 0, fz, 0.16, 0.03, 0.16, 10, false);
  b.cyl("metal", "#2d3136", fx, 0.03, fz, 0.015, 1.42, 0.015, 6, false);
  b.cyl("light", "#fbe9c6", fx, 1.42, fz, 0.2, 0.26, 0.14, 12, false);
  b.lights.push({ x: fx, z: fz, y: 1.5, r: 2.4, k: 0.16 });
  const gc = two ? x0 + (mid + 0.5) * w : Math.max(x0 + 2, Math.min(x1 - 2, 0)), gh = two ? (w - 0.6) / 2 : 1.3;
  if (Math.abs(ox - gc) > gh + 1.3 && ox > x0 + 1.2 && ox < x1 - 1.2) {
    b.panel(14, ox, 1.05, L - 0.1, 1.8, 1.1, 1, "#6b4a2c");
    b.sign("Floor news", "", "#ffffff", "#0a304e", ox, 2.25, L - 0.13, 1.2, 1);
  }
  for (const px of [lx - side * 3.6, gc + side * (gh + 1.3)]) if (px > x0 + 0.8 && px < x1 - 0.8 && Math.abs(px - lx) > 1.4 && Math.abs(px - gc) > gh + 0.6 && Math.abs(px - ox) > 1.5) b.panel(4 + Math.floor(b.rc() * 8), px, 1.3, L - 0.1, 0.9, 1.1, 1, "#3a2f26");
}
