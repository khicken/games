import type { Kit } from "./sf-kit";
import { CREAM, DARK, ORANGE, STEEL, WARM, WOOD, label, palm, tree } from "./sf-props";

const STONE = "#8f8790", TINTS = ["#d98f78", "#8fb0b4", "#e2c27c", "#b59bc4", "#e6d4b8", "#a9b98a"];

// A tiny far house with one lit window.
function hut(k: Kit, x: number, y: number, z: number, s: number, i: number) {
  k.push(x, y, z, 0, s); k.box(0, -0.6, 0, 1, 1.5, 1, TINTS[i % 6], { ch: 0 }); k.poly(0, 0.9, 0, [[-0.56, 0], [0.56, 0], [0, 0.5]], 1.1, "#5b5668");
  k.box(i % 2 ? -0.22 : 0.22, 0.35, 0.51, 0.24, 0.32, 0.03, WARM, { glow: true, ch: 0 }); if (i % 3) k.box(i % 2 ? 0.22 : -0.22, 0.35, 0.51, 0.24, 0.32, 0.03, i % 3 === 1 ? WARM : "#8fa0c0", { glow: true, ch: 0 }); k.pop();
}
function mound(k: Kit, x: number, z: number, rx: number, h: number, rz: number, c: string, huts: number) {
  // Stacked card layers, like the contour lines of a paper model.
  const C = ["#36534f", "#3d5b53", "#456357", "#4e6c5b", "#58755f", "#647f64"], far = c === "#4a5a66", n = Math.max(3, Math.round((h + 1.3) / 0.55)), at = (r: number) => -1.3 + Math.floor(Math.sqrt(1 - r * r) * n) * ((h + 1.3) / n);
  for (let i = 0; i < n; i++) { const f = Math.sqrt(1 - (i / n) ** 2); k.push(x + Math.sin(i * 1.7 + x) * 0.15, 0, z, i * 0.12); k.cyl(0, -1.3 + (i * (h + 1.3)) / n, 0, 1, 0.985, (h + 1.3) / n, far ? ["#3f4a78", "#465280", "#4d5a88"][i % 3] : C[Math.min(5, i)], 22, { sx: rx * f, sz: rz * f }); k.pop(); }
  for (let i = 0; i < (k.low ? huts / 2 : huts); i++) { const a = k.rnd() * 6.28, r = 0.2 + k.rnd() * 0.55, X = Math.cos(a) * r, Z = Math.sin(a) * r; hut(k, x + X * rx, at(r), z + Z * rz, 0.55 + k.rnd() * 0.25, i); }
}
function boat(k: Kit, x: number, z: number, ry: number, c: string, s = 1) {
  k.push(x, -1.2, z, ry, s); k.poly(0, 0, 0, [[-0.9, 0], [0.9, 0], [1.3, 0.55], [-1.1, 0.55]], 0.9, c); k.box(0, 0.55, 0, 2.3, 0.07, 0.96, CREAM); k.box(-0.3, 0.62, 0, 0.9, 0.5, 0.6, CREAM); k.box(-0.3, 0.75, 0.31, 0.6, 0.2, 0.03, WARM, { glow: true, ch: 0 }); k.cyl(0.4, 0.6, 0, 0.04, 0.03, 1.5, WOOD, 5); k.pop();
}

export function backdrop(k: Kit) {
  // The slab under the city, with a stone lip.
  for (const [x, z, w, d] of [[0, 23.75, 66, 0.7], [0, -23.75, 66, 0.7], [-32.75, 0, 0.7, 47], [32.75, 0, 0.7, 47]]) { k.box(x, -1.6, z, w, 1.58, d, "#6b6070", { ch: 0.05 }); k.box(x, -0.55, z, w + 0.12, 0.14, d + 0.12, "#a08d78"); }
  const lip = (x0: number, z0: number, x1: number, z1: number, c = STONE) => { const w = Math.max(0.36, x1 - x0), d = Math.max(0.36, z1 - z0); k.box((x0 + x1) / 2, 0, (z0 + z1) / 2, w, 0.34, d, c); k.box((x0 + x1) / 2, 0.34, (z0 + z1) / 2, w + 0.1, 0.09, d + 0.1, "#b9aea8"); const n = Math.round(Math.max(w, d) / 3.2); for (let i = 0; i <= n; i++) k.box(x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0.5, 0.56, 0.5, "#a49a9c"); };
  lip(-32.3, -6.6, -32.3, 23.4); lip(32.3, -23.3, 32.3, 23.4); lip(-32.3, 23.35, 32.3, 23.35);
  lip(-22, -23.35, -18.8, -23.35); lip(-12.2, -23.35, -10, -23.35); lip(20.4, -23.35, 25.2, -23.35); lip(28.6, -23.35, 32.3, -23.35);
  // Pier edge.
  for (let x = -9.6; x < 5; x += 1.6) { k.cyl(x, -1.4, -23.4, 0.16, 0.16, 2.1, "#7a5a42", 7); k.cyl(x, 0.7, -23.4, 0.18, 0.18, 0.06, CREAM, 7); } k.box(-2.4, 0.46, -23.4, 14.6, 0.07, 0.07, "#d9c49a", { ch: 0 });
  // Ferry hall back wall: tall, with lit arches. Nobody walks behind it.
  for (const [a, b] of [[5, 10.9], [14.5, 20.3]]) { const x = (a + b) / 2, w = b - a, n = 3; k.box(x, 0, -23.35, w, 2.3, 0.6, "#c9bb9c"); k.box(x, 2.3, -23.35, w + 0.1, 0.16, 0.8, "#efe2c6"); for (let i = 0; i < n; i++) { const X = a + ((i + 0.5) * w) / n; k.arch(X, 0.25, -23.04, 1.36, 1.85, 0.06, "#efe2c6"); k.arch(X, 0.33, -23, 1.12, 1.65, 0.06, "#ffbe70", { glow: true }); k.box(X, 0.33, -22.96, 0.06, 1.6, 0.04, "#8a7a62", { ch: 0 }); k.box(X, 1.2, -22.96, 1.12, 0.06, 0.04, "#8a7a62", { ch: 0 }); } }

  // The bridge goes on into the fog.
  k.box(-28.5, -0.7, -36, 7.4, 0.66, 25, "#5a4a50"); for (const x of [-32.25, -24.8]) { k.box(x, 0.4, -24, 0.12, 0.09, 40 - 6, ORANGE); k.box(x, 0.78, -24, 0.14, 0.1, 34, ORANGE); for (let z = -7.4; z > -40; z -= 1.1) if (!(x > -25 && z > -19 && z < -10)) k.box(x, 0, z, 0.12, 0.9, 0.12, ORANGE, { ch: 0 }); k.box(x, -0.9, -24, 0.3, 0.9, 34, "#a83a24"); }
  k.box(-28.5, 0.45, -23.35, 5.4, 0.42, 0.1, CREAM); for (let i = 0; i < 9; i++) k.box(-30.9 + i * 0.6, 0.46, -23.29, 0.22, 0.4, 0.02, "#d4502e", { rz: 0.5, ch: 0 }); for (const x of [-30.8, -26.2]) k.box(x, 0, -23.35, 0.12, 0.9, 0.3, DARK);
  k.sign(-28.5, 1.2, -23.3, 2.6, 0.5, label(k, "CLOSED: FOG AHEAD", 2.6, 0.5, "#e8a03a", "#2b2636", { edge: "#2b2636" })); k.box(-28.5, 0.92, -23.36, 2.7, 0.56, 0.08, DARK, { ch: 0 });
  for (const [z, h] of [[-32, 8]] as const) { for (const x of [-31.9, -25.1]) { k.box(x, -1.5, z, 0.9, h + 1.5, 1.1, ORANGE); k.box(x, -1.5, z, 1.5, 1.4, 1.9, STONE); } for (const y of [2.6, 4.6, 6.6]) k.box(-28.5, y, z, 6.8, 0.6, 0.7, ORANGE); }
  // Main cables with hangers. They pass the towers at z = -14 and -32.
  const cableY = (z: number) => (z > -14 ? 0.9 + ((-7 - z) / 7) ** 1.3 * 5.2 : z > -32 ? 1.7 + ((z + 23) / 9) ** 2 * 4.4 : 6.1 - (-32 - z) * 0.5);
  for (const x of [-32.25, -24.85]) for (let z = -7.2; z > -42; z -= 1.1) { const a = cableY(z), b = cableY(z - 1.1), len = Math.hypot(1.1, b - a); k.box(x, (a + b) / 2 - 0.07, z - 0.55, 0.14, 0.14, len + 0.05, ORANGE, { rx: Math.atan2(b - a, 1.1), ch: 0 }); if (a > 1.1) k.box(x, 0.85, z, 0.035, a - 0.85, 0.035, "#e07a5a", { ch: 0 }); }

  // Bay: Alcatraz-like rock, boats, buoys.
  k.ball(-3, -1.4, -33, 4.6, 1.9, 2.4, "#6f6a78", 2); k.box(-3.4, 0.2, -33, 3, 0.9, 1, "#c9bb9c"); for (let i = 0; i < 7; i++) k.box(-4.6 + i * 0.4, 0.55, -32.48, 0.16, 0.26, 0.03, WARM, { glow: true, ch: 0 }); k.cyl(-0.9, 0.1, -33, 0.24, 0.18, 1.6, CREAM, 8); k.cyl(-0.9, 1.7, -33, 0.2, 0.2, 0.26, "#fff0c0", 8, { glow: true }); k.cyl(-0.9, 1.96, -33, 0.26, 0.02, 0.2, "#a83a34", 8);
  boat(k, -7.2, -25.4, 0.1, "#c8553d"); boat(k, -3.6, -25.8, -0.15, "#3f6d8a", 0.9); boat(k, 1.6, -25.3, 0.12, "#4f7a5a"); boat(k, -21, -26.6, 0.5, "#e0a43a", 0.8);
  // The ferry waits behind the hall.
  k.push(12.6, -1.2, -28); k.poly(0, 0, 0, [[-5, 0], [4.6, 0], [5.6, 1], [-5.3, 1]], 2.6, "#f0eadc"); k.box(0, 0.4, 1.32, 9.6, 0.16, 0.03, "#2f6fb0", { ch: 0 }); k.box(-0.3, 1, 0, 8.4, 0.9, 2.1, CREAM); k.box(-0.3, 1.9, 0, 8.8, 0.1, 2.4, "#2f6fb0"); k.box(-0.6, 2, 0, 5.4, 0.75, 1.6, CREAM); for (let i = 0; i < 14; i++) k.box(-4.1 + i * 0.58, 1.28, 1.07, 0.38, 0.36, 0.03, WARM, { glow: true, ch: 0 }); k.cyl(-1.6, 2.7, 0, 0.36, 0.32, 0.8, "#c8553d", 10); k.pop();
  // Trees behind the palace and the tower.
  k.box(-15.5, -1.5, -25.6, 13, 1.5, 3.4, "#4a6246"); for (let i = 0; i < 9; i++) tree(k, -21.3 + i * 1.45, -24.8 - (i % 2) * 1.1, 1.3 + k.rnd() * 0.5, ["#46704f", "#3f6650", "#5d8a4f"]);
  k.box(26.5, -1.5, -26, 13, 1.5, 4.4, "#4a6246"); for (let i = 0; i < 8; i++) tree(k, 21 + i * 1.6, -24.9 - (i % 2) * 1.2, 1.25 + k.rnd() * 0.6, ["#4f7a5a", "#46704f"]);
  // Palms on the west and east rims, where they hide nothing.
  for (const z of [-3, 1.5, 6, 13, 19]) palm(k, -33.3, z, 2.2 + k.rnd() * 0.6);
  // Little hills all around.
  mound(k, 38.5, -16, 4.6, 2.2, 6, "#5b7059", 9); mound(k, 39.5, -2, 5.6, 2.8, 7, "#546a5c", 12); mound(k, 38.6, 12, 4.8, 2, 6.5, "#5f7356", 10); mound(k, 45, 4, 7, 5, 12, "#4a5a66", 9); mound(k, 47, -20, 8, 4.6, 10, "#4a5a66", 7);
  mound(k, -39.5, 0, 5, 2, 6, "#5f7356", 8); mound(k, -40, 14, 5.6, 2.6, 7, "#5b7059", 11); mound(k, -46, -18, 8, 5, 9, "#4a5a66", 5); mound(k, -48, 6, 8, 5, 12, "#4a5a66", 7);
  for (const [x, rx, h] of [[-26, 7, 1], [-13, 6.6, 1.2], [1, 7.6, 1.1], [15, 7, 1.3], [28, 7, 1]] as const) mound(k, x, 29.2, rx, h, 3.8, x % 2 ? "#5f7356" : "#5b7059", 11);
  // Far hills in the north fog.
  for (const [x, z, r, h] of [[-44, -44, 12, 7], [-14, -52, 14, 6], [10, -54, 16, 7], [36, -46, 13, 7]] as const) k.ball(x, -1.4, z, r, h, 7, "#4a5470", 2);
  // Red and white sign tower on the south-west hill.
  for (const [x, z] of [[-0.3, 0], [0.3, 0], [0, 0.4]]) k.box(-43 + x, 1.5, 4 + z, 0.09, 4.4, 0.09, "#c8553d", { ch: 0 }); for (const y of [2.8, 4.2, 5.4]) k.box(-43, y, 4.1, 0.9, 0.1, 0.6, CREAM, { ch: 0 }); k.ball(-43, 6, 4.1, 0.1, 0.1, 0.1, "#ff5a4a", 1, { glow: true });
  for (let i = 0; i < 5; i++) k.box(-36 + i * 17, -1.5, -30 - (i % 2) * 4, 0.3, 0.8, 0.3, STEEL);
}

// Parts that go over a street. They turn see-through when the player is behind them.
export function gateTop(k: Kit) {
  const x = 9, z = -7.1, G = "#2f6a54", Y = "#d9b36a", tier = (cx: number, y: number, w: number, d: number) => {
    k.box(cx, y, z, w, 0.1, d * 0.5, Y); for (const s of [-1, 1]) k.box(cx, y + 0.14, z + s * d * 0.25, w + 0.3, 0.08, d * 0.62, G, { rx: s * 0.5 }); k.box(cx, y + 0.3, z, w + 0.34, 0.12, 0.14, Y);
    if (!k.low) for (let i = 0; i <= w / 0.26; i++) k.cyl(cx - w / 2 + i * 0.26, y + 0.19, z + d * 0.25, 0.045, 0.045, d * 0.6, "#3f8068", 5, { rx: Math.PI / 2 + 0.5 });
    for (const s of [-1, 1]) { k.box(cx + s * (w / 2 + 0.3), y + 0.3, z, 0.42, 0.1, 0.16, Y, { rz: s * 0.7 }); k.box(cx + s * (w / 2 + 0.2), y + 0.06, z + d * 0.42, 0.36, 0.08, 0.14, Y, { rz: s * 0.6 }); }
  };
  k.box(x, 2, z, 5.1, 0.2, 0.26, "#b3382f"); k.box(x, 2.6, z, 4.8, 0.14, 0.22, "#b3382f"); k.box(x, 2.2, z, 2.4, 0.4, 0.14, "#2b2030"); k.sign(x, 2.4, z + 0.09, 2.3, 0.38, label(k, "GRANT AVENUE", 2.3, 0.38, "#2b2030", "#f4c95e"));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(x + s * (1.4 + i * 0.36), 2.22, z + 0.02, 0.2, 0.36, 0.1, i % 2 ? Y : "#3f8068");
  tier(x - 2.1, 2.3, 1.1, 0.9); tier(x + 2.1, 2.3, 1.1, 0.9); tier(x, 2.75, 2.7, 1.1); k.ball(x, 3.24, z, 0.14, 0.16, 0.14, "#ffcf6a", 1, { glow: true });
}
export function towerTop(k: Kit) {
  const z = -14, y = 2.1; for (const x of [-31.55, -25.45]) { k.box(x, y, z, 0.76, 2.5, 1.1, ORANGE); k.box(x, y + 2.5, z, 0.62, 2, 0.9, ORANGE); for (const o of [-0.18, 0.18]) k.box(x + o, y + 0.1, z + 0.55, 0.1, 2.2, 0.08, "#b8412a", { ch: 0 }); k.box(x, y + 4.5, z, 0.8, 0.2, 1.1, ORANGE); k.ball(x, y + 4.86, z, 0.12, 0.14, 0.12, "#ff5a4a", 1, { glow: true }); }
  for (const [Y, h] of [[2.75, 0.62], [4.7, 0.5], [6.1, 0.4]]) { k.box(-28.5, Y, z, 5.5, h, 0.62, ORANGE); for (let i = 0; i < 7; i++) k.box(-30.7 + i * 0.735, Y + 0.12, z + 0.3, 0.42, h - 0.22, 0.05, "#b8412a", { ch: 0 }); }
  for (const s of [-1, 1]) k.poly(-28.5 + s * 2.72, 2.2, z, s < 0 ? [[0, 0], [0.6, 0.55], [0, 0.55]] : [[0, 0], [0, 0.55], [-0.6, 0.55]], 0.5, ORANGE);
}
