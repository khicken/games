// The museums round Wade Oval and Uptown: natural history, the Botanical Garden's glasshouse, MOCA.
// The materials and exhibits are real; where they stand is mostly a guess (memory/cwru-interiors.md).
import type { Builder, Dir } from "./kit";
import { student } from "./kit";
import { sky } from "./life";
import type { Plan } from "./plans";

// ---- Cleveland Museum of Natural History --------------------------------------------------------

/** A long-necked dinosaur skeleton standing along x, head toward +x. */
function sauropod(b: Builder, cx: number, cz: number) {
  const bone = "#6b5540";
  const spine: [number, number][] = [[-8.5, 1.4], [-6, 2.2], [-3.5, 3.1], [-1.5, 3.6], [0, 3.7], [1.6, 3.5], [3, 3.9], [4.8, 4.8], [6.4, 5.5], [7.4, 5.6]];
  for (let i = 0; i + 1 < spine.length; i++) {
    const [xa, ya] = spine[i], [xb, yb] = spine[i + 1], t = 0.12 + 0.2 * Math.max(0, 1 - Math.abs(i - 4) / 5);
    b.beam("wood", bone, [cx + xa, ya + 0.4, cz], [cx + xb, yb + 0.4, cz], t);
    for (let k = 0; k < 4; k++) {
      const x = xa + ((xb - xa) * k) / 4, y = ya + ((yb - ya) * k) / 4;
      b.m("wood", bone).box(cx + x, y + 0.45, cz, 0.1, t * 1.6, 0.06);
    }
  }
  b.beam("wood", bone, [cx + 7.3, 6, cz], [cx + 8.1, 5.75, cz], 0.3);
  for (let x = -1.6; x <= 1.7; x += 0.3) for (const s of [-1, 1]) {
    b.beam("wood", bone, [cx + x, 4, cz], [cx + x - 0.1, 3.2, cz + s * 0.75], 0.07);
    b.beam("wood", bone, [cx + x - 0.1, 3.2, cz + s * 0.75], [cx + x - 0.1, 2.1, cz + s * 0.35], 0.06);
  }
  for (const [x, top] of [[-2.2, 3.6], [1.9, 3.4]] as [number, number][]) for (const s of [-1, 1]) {
    const f = s * 0.35;
    b.beam("wood", bone, [cx + x, top, cz + s * 0.55], [cx + x + f, 2, cz + s * 0.65], 0.24);
    b.beam("wood", bone, [cx + x + f, 2, cz + s * 0.65], [cx + x + f * 0.3, 0.45, cz + s * 0.65], 0.18);
    b.box("wood", bone, cx + x + f * 0.3 + 0.1, 0.4, cz + s * 0.65, 0.5, 0.16, 0.36, false);
  }
}

function cmnh(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.58;
  b.shell("terrazzo", "#e9e6df", "plaster", "#f7f7f5", "plaster", "#fbfbfa");
  b.doors(0, 0, 0, 3.6, 2.7, "#50565c");
  b.curtain(x0 + 0.5, -2.2, 0, 0, 0.1, H - 1.4, 1.8, "#d7dadd", 2.6);
  b.curtain(2.2, x1 - 0.5, 0, 0, 0.1, H - 1.4, 1.8, "#d7dadd", 2.6);
  // long curving ribbons across the ceiling, like a glacier's edge
  for (let i = 0; i < 5; i++) b.arc("plaster", i % 2 ? "#eef1f3" : "#ffffff", 34, 12, 14 + i * 5.2, Math.PI * 0.7, Math.PI * 1.3, H - 1.5 + (i % 2) * 0.3, H, 0.8, false, 20);
  for (let x = x0 + 4; x < x1; x += 6) for (let z = 4; z < d; z += 6) b.light(x, z, 8, 0.28, false);
  // visitor desk, shop sign
  b.arc("plaster", "#ffffff", -4.5, 7, 2.2, Math.PI * 0.9, Math.PI * 2.1, 0, 1.05, 0.6);
  b.arc("wood", "#c99a62", -4.5, 7, 2.2, Math.PI * 0.9, Math.PI * 2.1, 1.05, 1.1, 0.8, false);
  b.npc(-4.5, 6.6, 1, "Museum guide", false, 0, ["This hall is free to walk through. The wings need a ticket.", "Dunk is right over there. Mind the jaws.", "Balto's the good boy on the left."]);
  b.hang("Tickets", "", -4.5, 3.4, 5.4, 2, "x", "#ffffff", "#1f4a5f");
  // Happy the Haplocanthosaurus on a long low plinth
  b.box("concrete", "#c9ccce", 11, 0, 17, 19, 0.35, 4.4);
  sauropod(b, 10.5, 17);
  b.box("metal", "#22262b", 11, 0.35, 14.8, 2.8, 0.7, 0.06, false);
  b.sign("Haplocanthosaurus", "\"Happy\" · Late Jurassic", "#ffffff", "#1f4a5f", 11, 0.55, 14.74, 2.6, 1);
  // Dunk: the armoured skull of Dunkleosteus, jaws open
  const dx = -3.5, dz = d - 6;
  b.box("concrete", "#c9ccce", dx, 0, dz, 4.4, 0.7, 3);
  b.ball("wood", "#5b4a3c", dx, 2.2, dz + 0.4, 1.35, 0.85, 1.2, 12);
  b.m("wood", "#5b4a3c").box(dx, 1.0, dz, 1.9, 0.4, 1.5);
  for (const s of [-1, 1]) {
    b.beam("plaster", "#d9cdb6", [dx + s * 0.4, 1.9, dz - 0.7], [dx + s * 0.35, 1.25, dz - 0.85], 0.24);
    b.beam("plaster", "#d9cdb6", [dx + s * 0.6, 1.3, dz - 0.6], [dx + s * 0.55, 1.85, dz - 0.75], 0.2);
    b.ball("plaster", "#17120e", dx + s * 0.85, 2.4, dz - 0.35, 0.26);
  }
  b.sign("Dunkleosteus terrelli", "Found in Cleveland shale · 360 million years old", "#ffffff", "#1f4a5f", dx, 0.12, dz - 1.54, 3.2, 1);
  // Balto
  const bx = 4.4, bz = 8.4;
  b.box("marble", "#eceae4", bx, 0, bz, 1.4, 0.9, 1);
  b.m("fabric", "#3a2f28").box(bx, 1.45, bz, 0.95, 0.36, 0.34);
  b.m("fabric", "#3a2f28").box(bx + 0.5, 1.7, bz, 0.34, 0.3, 0.26);
  b.m("fabric", "#8a7a68").box(bx + 0.72, 1.7, bz, 0.2, 0.14, 0.16);
  for (const [a, c] of [[-0.36, -0.1], [-0.36, 0.1], [0.36, -0.1], [0.36, 0.1]]) b.m("fabric", "#4a3d33").box(bx + a, 0.9, bz + c, 0.1, 0.58, 0.1);
  b.beam("fabric", "#3a2f28", [bx - 0.45, 1.75, bz], [bx - 0.8, 2.1, bz], 0.12);
  b.sign("Balto", "", "#ffffff", "#1f4a5f", bx, 0.3, bz - 0.51, 1, 1);
  // planets hanging over the hall
  for (const [x, y, z, r, c] of [[-4, 6, 13, 0.7, "#c8743a"], [2, 5.6, 22, 1.0, "#d9b778"], [16, 5.9, 8, 0.6, "#4f8fc9"], [22, 6.2, 22, 0.8, "#8fb9c9"], [7, 6.3, 10, 0.4, "#b5b0a8"]] as [number, number, number, number, string][]) {
    b.ball("plaster", c, x, y, z, r, r, r, 14);
    b.m("metal", "#8f959b").box(x, y + r, z, 0.02, H - y - r, 0.02);
    if (r === 1) b.disc("plaster", "#e0cda0", x, z, 1.9, y, 1.3, true, 24), b.disc("plaster", "#e0cda0", x, z, 1.9, y, 1.3, false, 24);
  }
  for (const [x, t] of [[8, "Evolving Life"], [20, "Dynamic Earth"]] as [number, string][]) {
    b.rectV("plaster", "#1f4a5f", x, 0, d - 0.03, 5, 4.4, 1);
    b.sign(t, "Galleries", "#ffffff", "#1f4a5f", x, 3, d - 0.06, 4, 1);
    b.art(4, x, 0.6, d - 0.03, 4, 2, 1);
  }
  b.npc(12, 13.4, 0, student(b), false, 0, ["It's a whole sauropod.", "I come here between classes. Free hall, good benches."]);
  for (const x of [8, 14]) {
    b.box("wood", "#c99a62", x, 0, 12, 2.6, 0.45, 0.7);
    b.stations.push({ kind: "sit", x, z: 11.4, y: 0, r: 1, label: "Sit", yaw: Math.PI });
  }
  b.about("The natural history museum finished rebuilding in 2024. Its visitor hall, with Dunk, Happy and Balto, is free to enter.", 3.2);
}
export const CMNH: Plan = { rect: { x0: -8, x1: 28, d: 30 }, H: 8.4, sub: "Visitor hall", build: cmnh };

// ---- Cleveland Botanical Garden -----------------------------------------------------------------

function palm(b: Builder, x: number, z: number, h: number, y = 0) {
  b.beam("wood", "#7a6248", [x, y, z], [x + 0.3, y + h, z + 0.2], 0.24);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7, r = 1.5;
    b.beam("fabric", i % 2 ? "#4f8f3f" : "#3f7a3a", [x + 0.3, y + h, z + 0.2], [x + 0.3 + Math.cos(a) * r * 0.6, y + h + 0.45, z + 0.2 + Math.sin(a) * r * 0.6], 0.4, 0.04);
    b.beam("fabric", i % 2 ? "#5d9c48" : "#4a8841", [x + 0.3 + Math.cos(a) * r * 0.6, y + h + 0.45, z + 0.2 + Math.sin(a) * r * 0.6], [x + 0.3 + Math.cos(a) * r * 1.2, y + h - 0.2, z + 0.2 + Math.sin(a) * r * 1.2], 0.32, 0.04);
  }
  b.collide(x - 0.2, x + 0.2, 0, 2, z - 0.2, z + 0.2);
}

function cbg(b: Builder) {
  const { x0, x1, d, H } = b;
  const L = 8, mx = 4;
  b.base = 0.58;
  b.shell("concrete", "#cbbfa8", "plaster", "#eef2ea", "plaster", "#f4f6f1");
  b.doors(0, 0, 0, 3, 2.6, "#50565c");
  b.rectH("plaster", "#f4f2ec", x0, 0, x1, L, 4, false);
  for (let x = x0 + 3; x < x1; x += 5) b.light(x, 4, 6, 0.36, true, 4);
  b.box("wood", "#c99a62", 5, 0, 4, 3.4, 1.05, 0.9);
  b.npc(5, 5, 1, "Garden guide", false, 0, ["Left is Costa Rica, right is Madagascar. Pack light.", "Butterflies land on bright shirts.", "The outdoor garden sleeps till spring. In here it's always eighty degrees."]);
  b.hang("The Glasshouse", "Costa Rica · Madagascar", 0.5, 2.7, L - 0.4, 3.4, "x", "#ffffff", "#2f6b3a", 4);
  b.partX(L, x0, x1, [[-1, 2.2], [9, 2.2]], "#eef2ea");
  // glass all round and above
  sky(b, x0, L, x1, d, H - 0.02);
  for (let x = x0; x <= x1; x += 3) b.m("metal", "#f2f4f4").box(x, H - 0.25, (L + d) / 2, 0.1, 0.25, d - L);
  for (let z = L; z <= d; z += 3.4) b.m("metal", "#f2f4f4").box((x0 + x1) / 2, H - 0.4, z, x1 - x0, 0.4, 0.14);
  b.curtain(L + 0.3, d, x0, 2, 0.3, H - 0.4, 1.8, "#f2f4f4", 2.6);
  b.curtain(L + 0.3, d, x1, 3, 0.3, H - 0.4, 1.8, "#f2f4f4", 2.6);
  b.curtain(x0, x1, d, 1, 0.3, H - 0.4, 1.8, "#f2f4f4", 2.6);
  for (let x = x0 + 3; x < x1; x += 5) for (let z = L + 3; z < d; z += 5) b.light(x, z, 7, 0.3, false);
  b.rectV("glass", "#cfe4ea", (L + d) / 2 - 2, 0, mx, d - L - 4, 6, 2);
  b.m("metal", "#d7dadd").box(mx, 5.9, (L + d) / 2 - 2, 0.12, 0.12, d - L - 4);
  b.collide(mx - 0.08, mx + 0.08, 0, 6, L, d - 4);
  // ---- Costa Rica, left: a cloud-forest thicket round a path, with a waterfall
  const bed = (xa: number, xb: number, za: number, zb: number, col: string) => {
    b.box("concrete", "#8d8577", (xa + xb) / 2, 0, (za + zb) / 2, xb - xa, 0.35, zb - za);
    b.rectH("carpet", col, xa + 0.15, za + 0.15, xb - 0.15, zb - 0.15, 0.37);
  };
  bed(mx + 0.2, 7.2, L + 0.2, d - 4.2, "#4a3524");
  bed(11, x1 - 0.2, L + 0.2, d - 0.3, "#4a3524");
  for (let i = 0; i < 16; i++) {
    const right = i % 2, x = right ? 11.8 + b.r() * (x1 - 13) : mx + 1 + b.r() * 1.6, z = L + 1.4 + (i / 16) * (d - L - 5);
    if (i % 4 < 2) palm(b, x, z, 2.6 + b.r() * 2.4, 0.3);
    for (let k = 0; k < 4; k++) b.ball("fabric", ["#3f7a3a", "#579a48", "#2f6b3a", "#78b05a"][k], x + (b.r() - 0.5) * 2, 0.6 + b.r() * 0.6, z + (b.r() - 0.5) * 2, 0.5, 0.45, 0.5, 7);
    b.ball("fabric", ["#e0457b", "#f2b632", "#d9542c"][i % 3], x + 0.4, 1.3, z - 0.4, 0.14, 0.14, 0.14, 6);
  }
  for (let i = 0; i < 5; i++) b.box("concrete", "#77706a", x1 - 1.6 - i * 0.2, 0.3 + i * 0.8, d - 4 + i * 0.1, 3 - i * 0.3, 0.9, 3 - i * 0.3, false);
  b.rectV("glass", "#d6efff", x1 - 1.8, 0.4, d - 5.55, 1.1, 4, 1);
  b.rectH("glass", "#8fc4d9", x1 - 4.4, d - 9, x1 - 0.6, d - 5.6, 0.4);
  for (let i = 0; i < 14; i++) {
    const x = 8 + b.r() * 3, y = 1.4 + b.r() * 2.6, z = L + 2 + b.r() * 14, c = ["#2f7fd0", "#f2b632", "#e8e3d4"][i % 3];
    for (const s of [-1, 1]) b.beam("fabric", c, [x, y, z], [x + s * 0.14, y + 0.09, z], 0.16, 0.01); // butterflies
  }
  b.hang("Costa Rica", "", 9, 2.8, L + 1.6, 2.2, "x", "#ffffff", "#2f6b3a", 4);
  // ---- Madagascar, right: red earth, a baobab, spiny trees
  bed(x0 + 0.2, -3, L + 0.2, d - 0.3, "#a8623c");
  bed(1.4, mx - 0.2, L + 0.2, d - 4.2, "#a8623c");
  const bo = x0 + 3, bz = 17;
  b.cyl("plaster", "#b49a80", bo, 0.3, bz, 1.2, 3, 1.35, 14);
  b.cyl("plaster", "#b49a80", bo, 3.3, bz, 1.35, 1.2, 0.6, 14, false);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    b.beam("plaster", "#a68c72", [bo, 4.3, bz], [bo + Math.cos(a) * 1.8, 5.6, bz + Math.sin(a) * 1.8], 0.16);
    b.ball("fabric", "#7a8f4a", bo + Math.cos(a) * 1.9, 5.7, bz + Math.sin(a) * 1.9, 0.5, 0.25, 0.5, 7);
  }
  for (let i = 0; i < 14; i++) {
    const x = i % 3 === 0 ? 1.9 + b.r() * 1.4 : x0 + 1 + b.r() * 3, z = L + 1.2 + (i / 14) * (d - L - 6), h = 1.2 + b.r() * 2.6;
    if (Math.hypot(x - bo, z - bz) < 2) continue;
    b.beam("fabric", "#6d8460", [x, 0.3, z], [x + (b.r() - 0.5), 0.3 + h, z + (b.r() - 0.5)], 0.14);
    b.ball("fabric", "#8a9a5c", x + 0.6, 0.55, z + 0.4, 0.3, 0.26, 0.3, 7);
    b.ball("concrete", "#b07a52", x - 0.5, 0.45, z - 0.5, 0.4, 0.25, 0.4, 7);
  }
  b.hang("Madagascar", "", -1, 2.8, L + 1.6, 2.2, "x", "#ffffff", "#a8623c", 4);
  for (const [x, z] of [[9, 20], [-0.8, 18]]) b.stations.push({ kind: "toast", x, z, y: 0, r: 2, label: "Look for wildlife", text: x > 0 ? "A blue morpho lands on your sleeve." : "A chameleon. It sees you. Both ways.", icon: x > 0 ? "🦋" : "🦎" });
  b.npc(9.2, 16, 1, student(b), false, 0, ["It's thirty outside and eighty in here.", "I study under the palms all winter."]);
  b.about("The Eleanor Armstrong Smith Glasshouse keeps a Costa Rican cloud forest and the spiny desert of Madagascar under one roof.", 3);
}
export const CBG: Plan = { rect: { x0: -8, x1: 18, d: 28 }, H: 10, sub: "Eleanor Armstrong Smith Glasshouse", build: cbg };

// ---- MOCA Cleveland -----------------------------------------------------------------------------

function moca(b: Builder) {
  const { x0, x1, d, H } = b;
  const M = 5, blue = "#1c2f6e";
  b.base = 0.54;
  // the inside of the mirrored shell is a deep matte blue; everything else is white or bare concrete
  b.shell("concrete", "#bdbbb6", "plaster", blue, "plaster", blue);
  b.doors(0, 0, 0, 3, 2.6, "#22262b");
  b.curtain(1.8, x1 - 1, 0, 0, 0.1, 3.4, 1.7, "#22262b", 3.2);
  for (let x = x0 + 3; x < x1; x += 5) for (let z = 3; z < d; z += 5) b.light(x, z, 8, 0.26, false);
  // slanted blue facets on the side walls
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const w = s > 0 ? x1 : x0, z = 2 + i * 6.4;
    b.beam("plaster", i % 2 ? "#24398a" : "#172659", [w - s * 0.2, 0, z], [w - s * 2.2, H, z + (i % 2 ? 3 : -2)], 1.6, 0.3);
  }
  // the white stair rises through the middle of the building
  b.stairs(2, 5, 8, 18, 0, M, 0, "plaster", "#f7f7f5", "wall", "#ffffff");
  b.slab("concrete", "#bdbbb6", x0, 18, x1, d, M, 0.5, "#ffffff");
  b.rail(x0, 18, 1.9, 18, M, "wall", "#ffffff");
  b.rail(5.1, 18, x1, 18, M, "wall", "#ffffff");
  b.beam("plaster", "#ffffff", [3.5, M, 27], [3.5, H, 18.8], 3.2, 0.5);
  b.beam("plaster", "#f1f1ef", [3.5, H, 18.8], [3.5, H - 2, 8], 3.2, 0.5);
  // white gallery boxes
  b.box("plaster", "#fbfbfa", -7, 0, 15, 9, 4.2, 0.3);
  b.box("plaster", "#fbfbfa", -11.4, 0, 11.5, 0.3, 4.2, 7);
  for (const [x, c] of [[-9.4, 5], [-6.6, 7], [-3.9, 9]] as [number, number][]) b.panel(c, x, 1.4, 14.84, 1.9, 1.5, 1, "#f1f1ef");
  b.box("marble", "#f4f4f2", -7, 0, 11, 0.8, 1, 0.8);
  b.ball("metal", "#d9542c", -7, 1.5, 11, 0.5, 0.5, 0.5, 8);
  b.cyl("metal", "#e0b64a", 9, 0, 13, 0.9, 3.2, 0.05, 4);
  b.hang("Gallery", "Free admission", -7, 3.2, 9, 2.4, "x", "#ffffff", "#111316", 6);
  // desk and shop
  b.beam("plaster", "#111316", [-6.8, 0.55, 4.4], [-3.2, 0.55, 5.2], 0.9, 1.1);
  b.collide(-6.8, -3.2, 0, 1.1, 4, 5.6);
  b.npc(-5, 6, 1, "Museum guide", false, 0, ["Admission's free. Wander.", "Take the stairs. The stairs are the best room.", "Outside it's black glass. Inside it's blue. That's the trick."]);
  b.npc(8, 10, 0, student(b), false, 0, ["I don't get it. I love it.", "My roommate says she could paint that. She hasn't."]);
  // upstairs: the open floor with big canvases
  for (const [x, c] of [[-9, 4], [-4, 6], [9, 10]] as [number, number][]) b.panel(c, x, M + 1, d, 3.4, 2.4, 1, "#f1f1ef");
  b.about("MOCA Cleveland moved here in 2012, into a mirrored black building by Farshid Moussavi whose inside walls are painted deep blue.", 3);
}
export const MOCA: Plan = { rect: { x0: -13, x1: 13, d: 28 }, H: 11, sub: "Museum of Contemporary Art", build: moca };

// ---- Allen Memorial Medical Library (1926): marble lobby, grand stair under four murals, Dittrick museum ---

/** One of Cora Millet Holden's Asklepios murals, much simplified: a robed figure with the snake-wound staff. */
function mural(b: Builder, x: number, y: number, z: number, i: number) {
  const w = 3, h = 2.8;
  const sky1 = ["#8fa6b0", "#b89c78", "#7f97a8", "#a8a083"][i], robe = ["#e6dcc4", "#8a3f35", "#3f5673", "#d2b271"][i];
  b.m("wood", "#8a6a34").box(x, y - 0.1, z, w + 0.2, h + 0.2, 0.06);
  b.rectV("plaster", sky1, x, y, z - 0.04, w, h, 1);
  b.rectV("plaster", ["#6f7a55", "#7c6a4a", "#66704f", "#75744e"][i], x, y, z - 0.045, w, 0.75, 1);
  for (const s of [-1, 1]) {
    // temple columns at the sides
    b.m("plaster", "#ded3bb").box(x + s * 1.2, y + 0.5, z - 0.06, 0.24, 1.9, 0.03);
    // people who came to be healed
    b.m("fabric", s > 0 ? "#6d5a78" : "#5e7466").box(x + s * 0.8, y + 0.25, z - 0.07, 0.36, 0.8, 0.03);
    b.ball("plaster", "#b98a68", x + s * 0.78, y + 1.15, z - 0.07, 0.12, 0.14, 0.03);
  }
  b.m("plaster", "#ded3bb").box(x, y + 2.4, z - 0.06, 2.7, 0.16, 0.03);
  b.beam("fabric", robe, [x, y + 0.2, z - 0.09], [x, y + 1.55, z - 0.09], 0.62, 0.04);
  b.m("fabric", robe, 0.85).box(x, y + 0.2, z - 0.1, 0.8, 0.8, 0.03);
  b.ball("plaster", "#c2926e", x, y + 1.75, z - 0.09, 0.16, 0.2, 0.04);
  b.ball("plaster", "#e9e4da", x, y + 1.62, z - 0.12, 0.13, 0.13, 0.03);
  b.m("wood", "#4a3420").box(x - 0.5, y + 0.2, z - 0.11, 0.06, 1.7, 0.03);
  for (let k = 0; k < 7; k++) b.beam("fabric", "#3e6b3a", [x - 0.5 + (k % 2 ? 0.11 : -0.11), y + 0.45 + k * 0.18, z - 0.14], [x - 0.5 + (k % 2 ? -0.11 : 0.11), y + 0.63 + k * 0.18, z - 0.14], 0.05, 0.03);
}

function allen(b: Builder) {
  const { x0, x1, d, H } = b;
  const M = 4.2, L = 13.6, W = 17.6; // upper floor, top of the stair, the mural wall
  const stone = "#ebe3d6", cream = "#f4ecdb", oak = "#6a4426";
  b.base = 0.54;
  b.shell("marble", "#e2dccf", "plaster", cream, "plaster", "#faf6ea");
  b.doors(0, 0, 0, 2.8, 2.9, "#6b4a22"); // bronze
  b.windows(x0 + 1, -2.4, 0, 0, 1, 2.6, 1.4, 2.8);
  b.windows(2.4, x1 - 1, 0, 0, 1, 2.6, 1.4, 2.8);
  // marble wainscot, floor border and columns in the two-storey lobby
  for (const [x, dir] of [[x0, 2], [x1, 3]] as [number, 2 | 3][]) b.rectV("marble", "#d9b8a8", L / 2, 0, x + (dir === 2 ? 0.03 : -0.03), L, 1.2, dir);
  for (const z of [0.7, 5.4]) b.rectH("marble", "#b98776", -5, z, 5, z + 0.25, 0.006);
  for (const s of [-1, 1]) {
    b.rectH("marble", "#b98776", s < 0 ? -5 : 4.75, 0.7, s < 0 ? -4.75 : 5, 5.65, 0.006);
    for (const z of [3.2, 8.2, 13.1]) {
      b.cyl("marble", stone, s * 5.6, 0.25, z, 0.36, H - 1.15, 0.3, 18);
      b.box("marble", "#d9b8a8", s * 5.6, 0, z, 0.95, 0.25, 0.95, false);
      b.m("plaster", "#fffaf0").box(s * 5.6, H - 0.9, z, 0.95, 0.24, 0.95);
    }
    b.m("plaster", "#fffaf0").box(s * 5.6, H - 0.66, L / 2, 0.8, 0.66, L);
  }
  // the grand stair
  b.slab("marble", "#e2dccf", x0, L, x1, d, M, 0.4, cream);
  b.stairs(-1.9, 1.9, 6.2, L, 0, M, 0, "marble", stone, "bars", "#6b4a22");
  b.rail(x0, L, -2, L, M, "bars", "#6b4a22");
  b.rail(2, L, x1, L, M, "bars", "#6b4a22");
  // downstairs at the back
  b.box("plaster", cream, 0, 0, 15.4, x1 - x0, M - 0.4, 0.2);
  for (const [x, t] of [[7.2, "Ford Auditorium"], [-7.2, "Library Collections"]] as [number, string][]) {
    b.woodDoor(x - 0.55, 15.3, 1, 1.1, 2.3);
    b.woodDoor(x + 0.55, 15.3, 1, 1.1, 2.3);
    b.sign(t, "", "#ffffff", "#51606b", x, 2.6, 15.28, 2.6, 1);
    b.light(x, 14.4, 4, 0.4, true, M - 0.4);
  }
  b.box("wood", oak, -8.6, 0, 3.8, 2.4, 1.05, 0.8);
  b.npc(-8.6, 4.8, 1, "Library desk", false, 0, ["The Dittrick is upstairs on the right. Free, and full of old saws.", "Four hundred fifty seats in Ford Auditorium. You'll have a class there one day.", "Harvey Cushing more or less invented brain surgery. He grew up in Cleveland."]);
  b.sofa(9.4, 4.4, 2.2, 3, "#5a2f2a");
  b.sofa(9.4, 9.4, 2.2, 3, "#5a2f2a");
  // a portrait, and the murals above the stair
  b.art(12, 6.9, 1.6, x1, 1.2, 1.5, 3, "#b08a3a");
  const wall = (xa: number, xb: number, ya = M, yb = H) => b.box("plaster", cream, (xa + xb) / 2, ya, W + 0.1, xb - xa, yb - ya, 0.2);
  wall(x0, -10.2); wall(-8.2, 8.2); wall(10.2, x1);
  wall(-10.2, -8.2, M + 2.4); wall(8.2, 10.2, M + 2.4);
  [-5.7, -1.9, 1.9, 5.7].forEach((x, i) => mural(b, x, M + 0.75, W, i));
  for (const s of [-1, 1]) {
    for (const q of [-1.1, 1.1]) b.m("wood", oak).box(s * 9.2 + q, M, W, 0.2, 2.5, 0.3);
    b.m("wood", oak).box(s * 9.2, M + 2.4, W, 2.4, 0.2, 0.3);
  }
  b.sign("Cushing Reading Room", "", "#ffffff", "#3c2617", 9.2, M + 2.75, W - 0.02, 2.6, 1);
  b.sign("Dittrick Museum", "Medical history", "#ffffff", "#3c2617", -9.2, M + 2.75, W - 0.02, 2.6, 1);
  b.box("plaster", cream, 0, M, (W + d) / 2 + 0.1, 0.2, H - M, d - W - 0.2);
  // left: the reading room
  b.rectH("carpet", "#5c2a2a", 0.2, W + 0.3, x1 - 0.1, d - 0.1, M + 0.006);
  const shelf = (x: number, z: number, len: number, dir: Dir) => {
    const v = dir < 2, s = dir === 0 || dir === 2 ? 1 : -1;
    b.box("wood", oak, x, M, z, v ? len : 0.45, 2.5, v ? 0.45 : len);
    b.rectV("books", "#ffffff", v ? x : z, M + 0.1, (v ? z : x) + s * 0.24, len - 0.15, 2.2, dir, [0, 0, len, 1]);
  };
  shelf(0.4, 22.8, 7.4, 2);
  for (const x of [4.1, 8.1]) shelf(x, d - 0.28, 2.2, 1);
  for (const x of [-10, -6, -2, 2.1, 6.1, 10.1]) b.windows(x - 0.9, x + 0.9, d, 1, M + 0.9, 2.4, 1.3, 1.8);
  for (const z of [20.4, 23.6]) {
    b.box("wood", "#7a4c2a", 6.4, M + 0.7, z, 4.4, 0.07, 1.2);
    for (const q of [-1.9, 1.9]) b.m("wood", "#5a3620").box(6.4 + q, M, z, 0.18, 0.7, 0.9);
    for (const q of [-1.2, 1.2]) {
      b.chair(6.4 + q, z - 0.95, 0, "#5a2f2a", M);
      b.chair(6.4 + q, z + 0.95, 1, "#5a2f2a", M);
      b.cyl("metal", "#b08a3a", 6.4 + q, M + 0.77, z, 0.04, 0.4, 0.04, 8, false);
      b.ball("light", "#bfe0b0", 6.4 + q, M + 1.2, z, 0.2, 0.1, 0.12);
    }
  }
  b.npc(5.2, 19.75, 0, student(b), true, M, ["Shh.", "Quietest room on campus. Don't tell anyone.", "This book is older than Ohio."]);
  b.art(12, 22, M + 1.3, x1, 1.3, 1.6, 3, "#b08a3a");
  b.sign("Harvey Cushing", "1869 to 1939 · Neurosurgeon", "#ffffff", "#3c2617", 22, M + 0.75, x1 - 0.04, 1.6, 3);
  // right: the museum
  b.rectH("wood", "#8a5c36", x0 + 0.1, W + 0.3, -0.2, d - 0.1, M + 0.006);
  const vitrine = (x: number, z: number, len: number, alongX: boolean, label: string, put: (px: number, pz: number, i: number) => void) => {
    const w = alongX ? len : 0.9, dp = alongX ? 0.9 : len;
    b.box("wood", oak, x, M, z, w, 0.85, dp);
    b.collide(x - w / 2, x + w / 2, M, M + 1.6, z - dp / 2, z + dp / 2);
    b.m("glass", "#dfeaee").box(x, M + 0.85, z, w - 0.04, 0.7, dp - 0.04);
    b.m("metal", "#3a3028").box(x, M + 1.55, z, w, 0.04, dp);
    for (let i = 0; i < 4; i++) {
      const t = -len / 2 + (len * (i + 0.5)) / 4;
      put(alongX ? x + t : x, alongX ? z : z + t, i);
    }
    b.sign(label, "", "#f4ecdb", "#3c2617", alongX ? x : z, M + 0.32, alongX ? z - dp / 2 - 0.02 : x + w / 2 + 0.02, Math.min(len - 0.2, 2.4), alongX ? 1 : 2);
  };
  const y = M + 0.87;
  vitrine(-5.2, 20.4, 3, true, "Microscopes", (px, pz) => {
    b.m("metal", "#a9843a").box(px, y, pz, 0.22, 0.04, 0.22);
    b.beam("metal", "#b8923f", [px - 0.06, y, pz], [px - 0.06, y + 0.3, pz], 0.05);
    b.beam("metal", "#c9a24a", [px + 0.06, y + 0.12, pz], [px - 0.02, y + 0.48, pz], 0.07);
  });
  vitrine(-5.2, 23.4, 3, true, "Surgeon's instruments", (px, pz, i) => {
    b.beam("wood", "#4a2e1c", [px - 0.2, y + 0.06, pz], [px - 0.02, y + 0.06, pz], 0.06);
    b.beam("metal", "#cfd4d8", [px - 0.02, y + 0.06, pz], [px + 0.25, y + 0.06, pz], 0.02, i % 2 ? 0.1 : 0.04);
  });
  vitrine(x0 + 0.5, 22.2, 4, false, "Apothecary", (px, pz, i) => {
    for (const q of [-0.2, 0.2]) b.cyl("plaster", ["#3f6b8a", "#7a4a22", "#e8e0cc", "#4f7a52"][i], px, y, pz + q, 0.1, 0.32, 0.08, 10, false);
  });
  // a doctor's office from the 1880s
  b.rectH("carpet", "#6b3a34", -3.2, W + 5.8, -0.2, d - 0.2, M + 0.01);
  b.box("wood", "#4a2e1c", -1.2, M, d - 1.3, 1.8, 0.76, 0.9);
  b.chair(-1.2, d - 2.2, 0, "#3a2418", M, false);
  b.m("plaster", "#efe8d8").box(-0.45, M + 0.5, 24.2, 0.1, 1.5, 0.5);
  b.sign("A doctor's office, 1880", "", "#f4ecdb", "#3c2617", 24.6, M + 2.1, -0.14, 2, 3);
  b.npc(-8.4, 25.2, 1, "Museum guide", false, M, ["Yes, that's a bone saw. No, they didn't have anesthesia.", "The contraception collection is the biggest in the world. Ask me anything.", "In the real building this is on the third floor."]);
  for (const x of [-8.5, 0, 8.5]) for (const z of [3, 9]) b.light(x, z, 7, 0.4, false, H);
  for (const x of [-9, -3, 3, 9]) {
    b.light(x, 15.6, 5, 0.34, true, H);
    b.light(x, 22.4, 6, 0.42, true, H);
  }
  // the lobby lantern
  b.m("metal", "#6b4a22").box(0, H - 1.5, 3.2, 0.05, 1.5, 0.05);
  b.ball("light", "#ffe9bd", 0, H - 1.8, 3.2, 0.36, 0.46, 0.36);
  b.about("The Allen Memorial Medical Library opened in 1926, given by Elisabeth Severance Allen Prentiss in memory of her husband, Dr. Dudley Allen. Cora Millet Holden painted the Asklepios murals over the stair.", 3.4);
}

export const ALLEN: Plan = { rect: { x0: -12, x1: 12, d: 27 }, H: 8.8, sub: "Medical library · Dittrick Museum", build: allen };
