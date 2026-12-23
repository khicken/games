import * as THREE from "three";
import type { BuildScene } from "../game/contracts";
import type { JobKind, MapDef } from "../shared/contracts";
import { createArt, createTile } from "./ny-art";
import { createKit, type Kit } from "./ny-kit";
import { createProps, type Props } from "./ny-props";

const FLOORS = ["asphalt", "pave", "wood", "tile", "marble", "felt"] as const;
const HOLES: [number, number][] = [[-22.4, -11.7], [-7.4, -10.4], [7, 1.5], [18.9, -8.6], [-11, 10], [4.8, 21.4], [-20, 21.2], [18.9, 12.4]];

function floors(k: Kit, p: Props, puddle: [number, number, number, number]) {
  const F = (m: string, x0: number, z0: number, x1: number, z1: number, hex: string, size = 4, y = 0.02) => k.use(m).floor(x0, z0, x1, z1, y, hex, size);
  F("asphalt", -34, -23, 34, 23, "#6f7484", 6, 0);
  // Kerbs: raised card edges around each block.
  const walk = (x0: number, z0: number, x1: number, z1: number, hex: string, gap?: [number, number], north = true) => { F("pave", x0, z0, x1, z1, hex, 4, 0.03); k.use("card"); if (north) k.box(x0, 0, z0 - 0.09, x1, 0.045, z0, "#8f97ad"); for (const [a, b] of gap ? [[x0, gap[0]], [gap[1], x1]] : [[x0, x1]]) k.box(a, 0, z1, b, 0.045, z1 + 0.09, "#8f97ad"); k.box(x0 - 0.09, 0, z0, x0, 0.045, z1, "#8f97ad"); k.box(x1, 0, z0, x1 + 0.09, 0.045, z1, "#8f97ad"); };
  walk(-30.4, -21, -16, -18.6, "#7a5a78", [-27, -20.2]); walk(-27, -18.6, -20.2, -13.9, "#7a5a78", undefined, false);
  walk(-14, -20.5, 6, -12.2, "#8b8674"); walk(-32, 8, -13.4, 10.7, "#5a5f70"); walk(-32, 13.8, -13.2, 17.3, "#857468");
  walk(-9.8, 19.5, 3.8, 20.7, "#7d7a72"); walk(5.7, 20, 18.3, 20.7, "#74808a"); walk(-13.2, -10, 5.7, -8.9, "#8a7d68"); walk(7.6, -6.9, 18.4, 0, "#8d7568", [9.4, 16.6]); walk(9.4, 0, 16.6, 8.6, "#8d7568", undefined, false);
  F("wood", -13.4, 10.9, -13.4, 14, "#5a5f70");
  F("tile", 6.4, -22.4, 15.6, -12.8, "#7d5b50", 4);
  F("tile", -28.4, -6.6, -16.4, 7.6, "#5f7f80", 4); F("tile", -31.2, -6.6, -28.7, 7.6, "#66717f", 2);
  k.use("lit"); for (let i = 0; i < 24; i++) k.floor(-28.1, -6.5 + i * 0.59, -27.7, -6.5 + i * 0.59 + 0.4, 0.035, "#d9a520");
  F("marble", -12, -7, 4.6, 7.6, "#2f7478", 4); F("marble", -8.6, -9, -6.2, -7, "#2f7478", 4);
  p.flat("star", -3.7, 1, 7.4, 7.4, 0, 0.05, "#d8d8d8");
  F("tile", -8.6, 11.9, 2.6, 19.1, "#8a7340", 6); F("tile", 6.9, 12.9, 17.1, 19.6, "#4f8d8c", 3);
  F("felt", 21.1, -6.4, 32, 7.4, "#3f7350", 5);
  // Park paths, bridge planks, deck and roof.
  F("pave", 20.4, -0.9, 23.4, 1.5, "#94886f", 3, 0.035); F("pave", 27.2, -7, 29.2, -3.8, "#94886f", 3, 0.035); F("pave", 22.4, 4.4, 24.8, 8, "#94886f", 3, 0.035); F("pave", 29.8, -3.8, 31.6, 4.4, "#94886f", 3, 0.035); F("pave", 22.4, -5.9, 27.2, -4.4, "#94886f", 3, 0.035); F("pave", 24.8, 4.9, 31.6, 6, "#94886f", 3, 0.035); F("pave", 29.2, -5.9, 31.6, -3.8, "#94886f", 3, 0.035);
  F("wood", 23.4, -0.8, 29.8, 1.4, "#b0714a", 2, 0.04);
  F("wood", 19.5, -20.8, 30.5, -10, "#7d6650", 4); F("wood", 16, -17.8, 19.5, -15.4, "#94724f", 2, 0.03);
  k.use("card"); for (const x of [22.6, 26.3]) k.box(x, 0, -20.6, x + 0.1, 0.04, -10, "#d9c9a0");
  F("asphalt", 20.9, 11, 31.6, 22.6, "#6a5a6c", 5); F("wood", 22.6, 15.4, 31, 21.9, "#7f6350", 4, 0.03);
  // Wet patches first, then the lines on the road.
  k.use("wet");
  const wet: [number, number, number, number][] = [[-28, -13.8, 5, 2.4], [-18, -10.8, 6, 2.2], [-6, -10.9, 7, 1.6], [9, -9.6, 5.5, 2.2], [7, -2.5, 2.4, 6], [19.2, 3, 2, 6], [-14.2, 3, 2.6, 7], [-14, -5, 2.4, 4], [-3, 9.8, 8, 2.3], [-25, 18.2, 6, 2], [-13, 20, 5, 2.4], [4.7, 14.6, 2.4, 5], [10, 22, 7, 1.7], [-6, 22, 6, 1.6], [13, 10.7, 6, 1.9], [19, 17, 2.2, 6], [-21.7, -8.6, 6, 1.7], [22, 9.4, 4, 1.7], [-28.8, 22.1, 5, 1.6]];
  for (const [x, z, w, d] of wet) k.decal(x, z, w * 0.8, d * 0.8, "#7f8ab0", puddle, 0, 0.048, 1);
  k.use("card");
  const dash = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.6); for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (x1 !== x0) k.box(x, 0, z - 0.05, x + 0.8, 0.012, z + 0.05, "#c9a13c"); else k.box(x - 0.05, 0, z, x + 0.05, 0.012, z + 0.8, "#c9a13c"); } };
  dash(-31, -8.6, -14, -8.6); dash(-14, -7, -14, 21); dash(-31, 19, -14, 19); dash(5.4, 9.8, -12, 9.8); dash(-13, 21.8, 20, 21.8); dash(6.6, -7, 6.6, 6); dash(6, -10.8, 19, -10.8); dash(4.75, 11.5, 4.75, 20); dash(19.2, 9, 19.2, 21);
  p.flat("cross", -14, -10.4, 3, 1.5, 0, 0.051); p.flat("cross", 5.2, 9.8, 2.6, 1.3, Math.PI / 2, 0.051); p.flat("cross", 6.4, -9, 2.8, 1.4, Math.PI / 2, 0.051); p.flat("cross", -11.4, 12.8, 3, 1.4, 0, 0.051); p.flat("cross", 19.2, 0.3, 2.6, 1.6, Math.PI / 2, 0.051); p.flat("cross", 19, 21.9, 2.2, 1.4, Math.PI / 2, 0.051);
  p.flat("hop", -30.9, 15.5, 1.3, 2.6, 0, 0.052);
  for (const [x, z] of HOLES) p.flat("hole", x, z, 1.05, 1.05, 0.3, 0.056);
}

function extras(k: Kit, p: Props) {
  const card = () => k.use("card");
  card();
  for (const [x, z] of [[-14.9, -12.6], [-9.9, -9.4], [5.4, -12.8], [20.6, -9.8], [-15.9, 9.6], [-22.4, 15.9], [-9.3, 21], [4, 11], [18.9, 20.4], [20, -7.6]] as const) k.at(0, 0, 0, () => p.lamp(x, z));
  // Hanging wires of small lights over the roof and the park.
  const wire = (a: [number, number, number], b: [number, number, number], n: number) => { let q = a; for (let i = 1; i <= n; i++) { const t = i / n; const r: [number, number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.45, a[2] + (b[2] - a[2]) * t]; k.bar(q, r, 0.012, "#2a2630"); if (i < n) { const c = ["#ffe0a0", "#ff9ac4", "#8fe6ff", "#c8ff9a"][i % 4]; p.bulb(r[0], r[1] - 0.06, r[2], 0.07, c); if (i % 2) p.glow(r[0], r[1] - 0.06, r[2], 0.45, c, 0.45); } q = r; } };
  k.bar([21, 0, 16.6], [21, 2.5, 16.6], 0.04, "#6b4128"); k.bar([31.4, 0, 16.2], [31.4, 2.5, 16.2], 0.04, "#6b4128"); k.bar([31.4, 0, 22.4], [31.4, 2.3, 22.4], 0.04, "#6b4128"); k.bar([21.1, 0, 22.5], [21.1, 2.3, 22.5], 0.04, "#6b4128");
  wire([21, 2.45, 16.6], [31.4, 2.45, 16.2], 14); wire([21, 2.45, 16.6], [31.4, 2.25, 22.4], 14);
  // Laundry over the alley behind the houses and on the roof.
  const laundry = (x0: number, x1: number, z: number, y: number) => { k.bar([x0, y, z], [x1, y, z], 0.012, "#ddd"); const c = ["#f4ead2", "#ff8fa8", "#7ec8e8", "#ffd05a", "#9ad08a"]; for (let i = 0; i < Math.floor((x1 - x0) / 0.55); i++) { const x = x0 + 0.3 + i * 0.55; k.box(x - 0.18, y - 0.45 - (i % 2) * 0.12, z - 0.015, x + 0.18, y, z + 0.015, c[(i * 3) % 5]); } };
  k.bar([21.3, 0, 22.3], [21.3, 1.3, 22.3], 0.05, "#6b4128"); k.bar([24.6, 0, 22.3], [24.6, 1.3, 22.3], 0.05, "#6b4128"); laundry(21.3, 24.6, 22.3, 1.25); laundry(-22.6, -20.2, 11.4, 1.9);
  // Awnings and signs on the low shops.
  const awning = (x0: number, x1: number, z: number, a: string, b: string, y = 1.2) => { const n = Math.round((x1 - x0) / 0.42), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const x = x0 + i * w, c = i % 2 ? a : b; k.quad([x, y - 0.32, z + 0.72], [x + w, y - 0.32, z + 0.72], [x + w, y, z], [x, y, z], c); k.quad([x, y - 0.46, z + 0.72], [x + w, y - 0.46, z + 0.72], [x + w, y - 0.32, z + 0.72], [x, y - 0.32, z + 0.72], c, undefined, 0.9); } };
  awning(-8.9, -4.3, 19.52, "#c0322f", "#fff0cf"); awning(-1.9, 2.9, 19.52, "#c0322f", "#fff0cf");
  p.pic("bodega", 0.5, 0.9, 20.27, 4.6, 0.76, 1.15); p.streak(0.5, 21.2, 5, 3, "#ffc22e", 0.55); p.glow(0.5, 1.4, 20.1, 2.4, "#ffb52e", 0.1);
  p.pic("open", 1.9, 1.22, 19.5, 1, 0.46, 1); p.glow(1.9, 1.4, 19.1, 1.1, "#ff4d6a", 0.4);
  awning(6.6, 17.4, 20.02, "#ff7fae", "#ffffff"); p.pic("suds", 12, 0.9, 20.77, 5, 0.8, 1.15); p.streak(12, 21.6, 6, 3, "#ff6fa5", 0.6); p.glow(12, 1.5, 20.6, 2.6, "#ff6fa5", 0.12);
  awning(11.3, 15.9, -12.38, "#1f7a4a", "#fff0cf"); awning(6.1, 8.9, -12.38, "#1f7a4a", "#fff0cf"); p.pic("deli", 13.7, 0.9, -11.63, 2.6, 0.74, 1.15); p.streak(13.7, -10.9, 2.8, 2.8, "#7dff4d", 0.5);
  // Subway entrance: green globes.
  for (const [x, z] of [[-21.4, -7.3], [-18.6, -7.3], [-24.4, 8.3], [-21.6, 8.3], [-15.7, 0.6], [-15.7, 3.4]]) { k.cyl(x, 0, z, 0.1, 1.5, 0.06, "#1d4a3c", 6); p.bulb(x, 1.62, z, 0.17, "#6dffa6"); p.glow(x, 1.62, z, 0.8, "#4dff94", 0.45); p.pool(x, z + 0.4, 2.2, 1.8, "#4dff94", 0.3); }
  p.pic("subway", -20, 1.2, -6.9, 2.3, 0.4, 0.3); k.bar([-21.3, 1.2, -6.9], [-18.7, 1.2, -6.9], 0.04, "#1d4a3c");
  // Street name posts.
  const post = (x: number, z: number, n: string) => { k.bar([x, 0, z], [x, 2, z], 0.035, "#8a969c"); p.print(n, x, 1.7, z + 0.05, 1.05, 0.29); };
  post(-12.7, -9.6, "ave"); post(5.2, 8.5, "st"); post(-13, 14.6, "st");
  // Traffic lights at two crossings.
  for (const [x, z] of [[-15.6, -9.6], [18.6, 8.6]]) { k.bar([x, 0, z], [x, 2.2, z], 0.05, "#2b3036"); k.box(x - 0.17, 1.6, z - 0.12, x + 0.17, 2.5, z + 0.12, "#e0a526", 0.03); for (const [i, c] of ["#ff4636", "#5b4a1c", "#1f4a34"].entries()) { if (i) k.ball(x, 2.32 - i * 0.27, z + 0.12, 0.1, 0.1, 0.05, c, 8); else p.bulb(x, 2.32, z + 0.13, 0.1, c); } p.glow(x, 2.3, z + 0.3, 0.8, "#ff4636", 0.5); p.streak(x, z + 1.2, 0.6, 2.2, "#ff4636", 0.5); }
  // Park things: picnic blanket, duck, paper cups.
  k.box(24.2, 0.03, -6.1, 25.9, 0.05, -4.9, "#d8413c"); for (let i = 0; i < 4; i++) k.box(24.2 + i * 0.43, 0.05, -6.1, 24.4 + i * 0.43, 0.055, -4.9, "#fff1dc");
  for (const [x, z] of [[25, -2.2], [28.2, 3.2], [27.5, 3.6]]) { k.ball(x, 0.42, z, 0.2, 0.13, 0.14, "#fff", 8); k.ball(x + 0.16, 0.58, z, 0.09, 0.09, 0.09, "#2f7a4f", 7); k.cyl(x + 0.26, 0.55, z, 0.03, 0.59, 0.02, "#ffb53d", 4); }
}

// Small machine at each job, so the place is easy to find.
function gizmos(k: Kit, p: Props, map: MapDef) {
  const at: Record<string, [number, number, number]> = {
    sign: [-23.6, 0.0, -20.9], pretzel: [-19, 1.02, -18.2], lion: [4.4, 0, -13.9], books: [-2.1, 0.72, -14.4], tower: [21.3, 0, -18.9], strap: [-29, 0, 7.3], drip: [-16.7, 0, -6.2], kite: [31.5, 0, 2.8], cup: [-7.3, 0.85, 17.4],
    spin: [14.8, 0, 13.72], tank: [31.2, 0, 13.12], lines: [22.3, 0, 22.2],
  };
  const pipes = (x: number, y: number, z: number) => { k.at(x, z, 0, () => { for (const [a, b] of [[[-0.5, 0.2], [-0.5, 1]], [[-0.5, 1], [0.1, 1]], [[0.1, 1], [0.1, 0.45]], [[0.1, 0.45], [0.55, 0.45]], [[0.55, 0.45], [0.55, 1.4]]] as const) { k.bar([a[0], a[1], 0.08], [b[0], b[1], 0.08], 0.075, "#d98a3a"); k.ball(b[0], b[1], 0.08, 0.13, 0.13, 0.13, "#b86a2c", 6); } k.cyl(-0.5, 0.55, 0.2, 0.16, 0.6, 0.16, "#d8362f", 8); }, y); };
  const draw: Partial<Record<JobKind, (x: number, y: number, z: number) => void>> = {
    photo: (x, _y, z) => { for (const a of [0, 2.1, 4.2]) k.bar([x + Math.sin(a) * 0.32, 0, z + Math.cos(a) * 0.32], [x, 0.85, z], 0.025, "#6b4128"); k.box(x - 0.22, 0.85, z - 0.16, x + 0.22, 1.18, z + 0.16, "#2b2f3a", 0.03, "#c79643"); k.cyl(x, 1.18, z, 0.07, 1.26, 0.07, "#dfe6ea", 8); k.ball(x, 1.02, z - 0.18, 0.12, 0.12, 0.08, "#6fb8e8", 8); p.glow(x, 1.1, z, 0.6, "#bfe6ff", 0.35); },
    pipes,
    grip: (x, _y, z) => { k.box(x - 0.3, 0.75, z, x + 0.3, 1.3, z + 0.1, "#2b2f3a", 0.03); k.use("lit").cyl(x, 0.85, z + 0.12, 0.2, 1.2, 0.2, "#fff0c8", 10); k.use("card"); k.bar([x, 1, z + 0.33], [x + 0.13, 1.15, z + 0.33], 0.02, "#d8362f"); p.glow(x, 1.05, z + 0.3, 0.6, "#fff0c8", 0.35); },
    marquee: (x, _y, z) => { k.at(x, z, 0, () => { for (let i = 0; i < 3; i++) { k.box(-0.62 + i * 0.44, 0.35, 0, -0.26 + i * 0.44, 0.8, 0.12, ["#ffd05a", "#ff7a9a", "#7ad8ff"][i], 0.04); } k.bar([-0.7, 0.3, 0.05], [0.72, 0.3, 0.05], 0.04, "#5a3a2a"); }); },
    crumbs: (x, y, z) => { for (let i = 0; i < 6; i++) k.ball(x - 0.4 + (i % 3) * 0.35, y + 0.05, z + ((i / 3) | 0) * 0.2, 0.09, 0.06, 0.09, ["#b86a2c", "#e4a64a"][i % 2], 6); },
    scale: (x, y, z) => { k.cyl(x, y, z, 0.16, y + 0.06, 0.14, "#b98d3e", 8); k.bar([x, y, z], [x, y + 0.5, z], 0.025, "#b98d3e"); k.bar([x - 0.32, y + 0.52, z], [x + 0.32, y + 0.45, z], 0.022, "#b98d3e"); for (const a of [-1, 1]) k.cyl(x + a * 0.32, y + 0.26 - a * 0.03, z, 0.05, y + 0.32 - a * 0.03, 0.15, "#e8c56a", 8); },
    coffee: (x, y, z) => { k.cyl(x, y, z, 0.12, y + 0.3, 0.14, "#3d454c", 8, "#5b3a22"); k.bar([x + 0.12, y + 0.24, z], [x + 0.26, y + 0.12, z], 0.025, "#3d454c"); },
    kite: (x, _y, z) => { k.bar([x, 0, z], [x, 1.1, z], 0.05, "#6b4128"); k.cyl(x, 0.6, z, 0.16, 0.85, 0.16, "#ffd05a", 8, "#d8362f"); },
  };
  for (const s of map.stations) {
    const g = at[s.id];
    if (g) { k.use("card"); draw[s.kind]?.(...g); }
    // A felt spot on the floor marks where to stand.
    k.use("card"); k.cyl(s.x, 0.02, s.z, 0.42, 0.06, 0.4, "#d8b45a", 14, "#c9a13c"); k.cyl(s.x, 0.05, s.z, 0.31, 0.068, 0.3, "#3b4260", 14);
  }
  for (const h of map.hatches) p.flat("hatch", h.x, h.z, 1.25, 1.1, 0, 0.062);
  // Fix panels: a red fuse box and two valve wheels.
  const f = map.troubles.dim.panels[0];
  k.use("card"); k.box(f.x - 0.95, 0.1, f.z - 1.05, f.x - 0.55, 1.35, f.z - 0.6, "#d8362f", 0.04); k.box(f.x - 0.9, 0.4, f.z - 0.6, f.x - 0.6, 1.1, f.z - 0.56, "#ffd05a", 0.02);
  p.bulb(f.x - 0.75, 1.42, f.z - 0.8, 0.09, "#ff5a3a"); 
  for (const v of map.troubles.crisis.panels) {
    const W = v.id === "valveW", x = W ? -30.25 : 26.3, z = v.z, d = W ? 1 : -1;
    k.at(x, z, W ? Math.PI / 2 : -Math.PI / 2, () => { k.use("card"); k.bar([-0.7, 0.35, 0], [0.7, 0.35, 0], 0.12, "#8a969c"); k.bar([0, 0.35, 0], [0, 0.9, 0.05], 0.09, "#8a969c"); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, b = ((i + 1) / 10) * 6.283; k.bar([Math.cos(a) * 0.32, 0.95 + Math.sin(a) * 0.32, 0.2], [Math.cos(b) * 0.32, 0.95 + Math.sin(b) * 0.32, 0.2], 0.05, "#e2432f"); } for (const a of [0, 1.05, 2.1]) k.bar([-Math.cos(a) * 0.3, 0.95 - Math.sin(a) * 0.3, 0.2], [Math.cos(a) * 0.3, 0.95 + Math.sin(a) * 0.3, 0.2], 0.035, "#e2432f"); }); void d;
  }
}

function backdrop(k: Kit, p: Props) {
  // The model stands on a wooden desk.
  k.use("wood").floor(-90, -75, 90, 60, -1.62, "#5b3b2c", 26);
  k.use("card");
  k.box(-34, -1.6, 23, 34, 0.02, 24.2, "#8a5a3a", 0.12, "#a9744a"); k.box(-35.2, -1.6, -24.4, -32.0, 0.02, 24.2, "#8a5a3a", 0.12, "#a9744a"); k.box(32, -1.6, -24.4, 35.2, 0.02, 24.2, "#8a5a3a", 0.12, "#a9744a"); k.box(-34, -1.6, -24.4, 34, 0, -23, "#8a5a3a");
  // Skyline: three layers of cut card, with lamps behind them.
  const rnd = (i: number, j: number) => { const v = Math.sin(i * 91.7 + j * 37.3) * 43758.5; return v - Math.floor(v); };
  const tone = ["#3b3f6e", "#51508a", "#6f659f"];
  for (let l = 0; l < 3; l++) {
    const z = -25.4 - l * 2.6; let x = -40, i = 0;
    while (x < 40) {
      const w = 1.8 + rnd(i, l) * 2.6, h = 3.2 + l * 1.9 + rnd(i, l + 5) * 3.6, c = tone[l], top = rnd(i, l + 9);
      k.use("card"); k.box(x, -1.6, z - 0.12, x + w, h, z, c, 0);
      if (top < 0.25) { k.box(x + w * 0.2, h, z - 0.12, x + w * 0.8, h + 0.8, z, c); k.box(x + w * 0.4, h + 0.8, z - 0.12, x + w * 0.6, h + 1.7, z, c); k.bar([x + w / 2, h + 1.7, z - 0.06], [x + w / 2, h + 2.9, z - 0.06], 0.04, c); }
      else if (top < 0.45) k.quad([x, h, z], [x + w, h, z], [x + w / 2, h + 1.5, z], [x + w / 2, h + 1.5, z], c);
      else if (top < 0.6) { k.box(x + w * 0.3, h, z - 0.1, x + w * 0.34, h + 0.5, z, c); k.box(x + w * 0.62, h, z - 0.1, x + w * 0.66, h + 0.5, z, c); k.box(x + w * 0.25, h + 0.5, z - 0.12, x + w * 0.72, h + 1.2, z, c); }
      k.use("lit");
      for (let a = 0.35; a < w - 0.3; a += 0.45) for (let b = 0.4; b < h - 0.3; b += 0.6) if (rnd(i * 13 + a * 7, b * 3 + l) > 0.62) k.quad([x + a, b, z + 0.02], [x + a + 0.2, b, z + 0.02], [x + a + 0.2, b + 0.3, z + 0.02], [x + a, b + 0.3, z + 0.02], ["#ffcf7a", "#ffb45a", "#ffe6b0"][(i + l) % 3], undefined, 0.85);
      x += w + rnd(i, 3) * 0.5; i++;
    }
  }
  // Paper moon
  k.use("lit").cyl(20.5, 9.5, -34.5, 0.01, 9.51, 0.01, "#fff", 3); k.at(12, -34, 0, () => { k.ball(0, 10.4, 0, 2.3, 2.3, 0.1, "#ffeec4", 24); }); p.glow(12, 10.4, -33.6, 6, "#ffe2a4", 0.5);
  // Work tools on the desk show the toy scale.
  k.use("card"); k.at(-20, 29.5, 0.18, () => { k.bar([-9, -1, 0], [8, -1, 0], 0.6, "#e8a930"); k.bar([8, -1, 0], [9.6, -1, 0], 0.42, "#ecd0a0"); k.bar([9.6, -1, 0], [10.2, -1, 0], 0.16, "#2b2b33"); k.bar([-10, -1, 0], [-9, -1, 0], 0.62, "#c9ced2"); k.bar([-11.6, -1, 0], [-10, -1, 0], 0.6, "#f08aa0"); });
  for (const [x, z, c] of [[16, 30, "#ff5a8a"], [21.5, 29, "#2fb5c4"], [26, 31, "#ffcf2e"]] as const) { k.cyl(x, -1.6, z, 1.9, 1, 1.9, "#dfe6ea", 18, c); k.cyl(x, 1, z, 2, 1.25, 2, "#aab4ba", 18, c); }
}

type Emitter = { x: number; y: number; z: number; crisis: boolean };

export const buildNy: BuildScene = (map, q) => {
  const high = q === "high";
  const root = new THREE.Group();
  root.name = "ny";
  const art = createArt();
  const k = createKit(high);
  const p = createProps(k, art);
  floors(k, p, art.puddle);
  p.all();
  extras(k, p);
  gizmos(k, p, map);
  backdrop(k, p);

  const trash: { dispose(): void }[] = [art];
  const keep = <T extends { dispose(): void }>(o: T): T => { trash.push(o); return o; };
  const tile = (n: string) => keep(createTile(n));
  const add = (name: string, m: THREE.Material, cast: boolean, receive: boolean, order = 0) => {
    const g = k.geometry(name);
    keep(m);
    if (!g) return null;
    keep(g);
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast; o.receiveShadow = receive; o.renderOrder = order;
    o.matrixAutoUpdate = false;
    root.add(o);
    return o;
  };
  const grain = tile("grain");
  add("card", new THREE.MeshStandardMaterial({ map: grain, vertexColors: true, roughness: 0.86 }), true, true);
  for (const f of FLOORS) add(f, new THREE.MeshStandardMaterial({ map: tile(f), vertexColors: true, roughness: f === "asphalt" ? 0.5 : 0.78 }), false, true);
  const waterTex = tile("water");
  add("water", new THREE.MeshStandardMaterial({ map: waterTex, vertexColors: true, roughness: 0.35 }), false, true);
  add("print", new THREE.MeshStandardMaterial({ map: art.signs, vertexColors: true, roughness: 0.8, transparent: true, alphaTest: 0.05, polygonOffset: true, polygonOffsetFactor: -1 }), false, true, 1);
  add("wet", new THREE.MeshStandardMaterial({ map: art.soft, vertexColors: true, roughness: 0.18, transparent: true, opacity: 0.62, depthWrite: false }), false, true, 1);
  add("glass", new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, transparent: true, opacity: 0.2, depthWrite: false }), false, false, 3);
  // Everything that shines. The blackout turns these down.
  const litM = new THREE.MeshBasicMaterial({ vertexColors: true });
  const signM = new THREE.MeshBasicMaterial({ map: art.signs, vertexColors: true, alphaTest: 0.5 });
  const bulbA = new THREE.MeshBasicMaterial({ vertexColors: true }), bulbB = new THREE.MeshBasicMaterial({ vertexColors: true });
  const glowM = new THREE.MeshBasicMaterial({ map: art.soft, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  add("lit", litM, false, false); add("sign", signM, false, false); add("bulbA", bulbA, false, false); add("bulbB", bulbB, false, false); add("glow", glowM, false, false, 2);

  // Alarm: red pools that pulse in the crisis, and small red lamps that stay on in the blackout.
  const single = (paint: (a: Kit, ap: Props) => void, name: string, m: THREE.Material, order = 0) => {
    const a = createKit(high);
    paint(a, createProps(a, art));
    const g = a.geometry(name);
    keep(m);
    const o = new THREE.Mesh(g ? keep(g) : keep(new THREE.BufferGeometry()), m);
    o.renderOrder = order;
    root.add(o);
    return o;
  };
  const soft = () => new THREE.MeshBasicMaterial({ map: art.soft, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const alarmM = soft(), darkM = soft();
  const alarm = single((_a, ap) => { for (const v of map.troubles.crisis.panels) { ap.pool(v.x, v.z, 8, 7, "#ff3a20", 1); ap.glow(v.x, 1.6, v.z, 2.6, "#ff5a30", 0.8); } for (const [x, z] of HOLES) ap.pool(x, z, 4.4, 3.8, "#ff5a2a", 0.8); ap.pool(-3.7, 1, 12, 10, "#ff3a20", 0.5); }, "glow", alarmM, 2);
  const fuse = map.troubles.dim.panels[0];
  const dark = single((_a, ap) => { ap.pool(fuse.x, fuse.z, 7, 5, "#ff3a20", 1); ap.glow(fuse.x - 0.75, 1.45, fuse.z - 0.7, 1.6, "#ff5a30", 1); for (const [x, z] of [[-14, -9], [6.8, 9.8], [19, -9], [-3.7, 1], [-20, 2.4], [19.2, 16]]) ap.pool(x, z, 6, 5, "#c03028", 0.45); }, "glow", darkM, 2);
  alarm.visible = dark.visible = false;

  // Moving toys: a paper boat, a kite, the tail of the cat.
  const toyM = keep(new THREE.MeshStandardMaterial({ map: grain, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
  const toy = (paint: (a: Kit) => void, x: number, y: number, z: number) => { const o = single((a) => { a.use("card"); paint(a); }, "card", toyM); o.castShadow = true; o.position.set(x, y, z); return o; };
  const boat = toy((a) => { a.prism([[-0.55, 0.18], [0.55, 0.18], [0.75, 0], [0.55, -0.18], [-0.55, -0.18]], 0, 0.2, "#c8623a", "#ead9b5"); a.bar([0, 0.2, 0], [0, 1.15, 0], 0.025, "#6b4128"); a.quad([0.05, 0.3, 0], [0.6, 0.35, 0], [0.05, 1.1, 0], [0.05, 1.1, 0], "#fff4da"); a.quad([-0.45, 0.35, 0], [-0.05, 0.3, 0], [-0.05, 0.95, 0], [-0.05, 0.95, 0], "#ff7a9a"); }, 26.4, 0.33, 2.8);
  const kite = toy((a) => { a.quad([0, -0.7, 0], [0.45, 0.1, 0], [0, 0.6, 0], [-0.45, 0.1, 0], "#ff5a8a"); a.quad([0, -0.7, 0.01], [0.45, 0.1, 0.01], [0, 0.1, 0.01], [0, 0.1, 0.01], "#ffd05a"); a.quad([-0.45, 0.1, 0.01], [0, 0.1, 0.01], [0, 0.6, 0.01], [0, 0.6, 0.01], "#4fc3e0"); for (let i = 0; i < 5; i++) a.box(-0.09 + (i % 2) * 0.05, -0.95 - i * 0.22, -0.01, 0.07 + (i % 2) * 0.05, -0.86 - i * 0.22, 0.01, "#ffd05a"); }, 31.5, 2.3, 2.6);
  const tail = toy((a) => { a.bar([0, 0, 0], [-0.22, 0.05, 0], 0.045, "#e58a34"); a.bar([-0.22, 0.05, 0], [-0.33, 0.28, 0], 0.04, "#e58a34"); a.ball(-0.34, 0.3, 0, 0.055, 0.07, 0.055, "#fff3e0", 6); }, -7.35, 1, 16.75);

  // Steam: one instanced quad that always faces the fixed camera.
  const emit: Emitter[] = [...HOLES.map(([x, z]) => ({ x, y: 0.1, z, crisis: false }))];
  for (const v of map.troubles.crisis.panels) for (let i = 0; i < 3; i++) emit.push({ x: v.x + (i - 1) * 0.6, y: 0.4, z: v.z - 0.2, crisis: true });
  for (const [x, z] of HOLES) emit.push({ x, y: 0.1, z, crisis: true });
  const each = high ? 7 : 3, N = emit.length * each;
  const puffG = keep(new THREE.PlaneGeometry(2, 2)), uv = puffG.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.242 + 0.004);
  const steamM = keep(new THREE.MeshBasicMaterial({ map: art.soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  const steam = keep(new THREE.InstancedMesh(puffG, steamM, N));
  steam.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  steam.frustumCulled = false; steam.renderOrder = 4;
  steam.instanceMatrix.setUsage(THREE.DynamicDrawUsage); steam.instanceColor.setUsage(THREE.DynamicDrawUsage);
  root.add(steam);
  const M = steam.instanceMatrix.array as Float32Array, C = steam.instanceColor.array as Float32Array;

  // Four real lights at most. The rest is painted glow.
  const lamp = (x: number, y: number, z: number, hex: string, power: number, far: number) => { const l = new THREE.PointLight(hex, power, far, 1.7); l.position.set(x, y, z); root.add(l); return l; };
  const lights = [lamp(-23.4, 4, -16, "#ff5fa8", 38, 15), lamp(-3.7, 3.6, 2.4, "#ffc070", 36, 14), ...(high ? [lamp(-2.4, 3, 17.4, "#ffb850", 22, 11), lamp(12, 3.2, 17.6, "#ff9ac8", 9, 10)] : [])];
  const power = lights.map((l) => l.intensity);

  let trouble: "dim" | "crisis" | null = null, level = 1, heat = 0;
  root.traverse((o) => { if (o !== boat && o !== kite && o !== tail) o.updateMatrix(); });

  return {
    root,
    sky: { background: "#1a1d3d", fog: "#1f2246", key: "#e2e2ff", keyIntensity: 2.6, ambient: "#8d8fb8", ambientIntensity: 1.9 },
    setTrouble(kind) { trouble = kind; },
    update(dt, t) {
      const goal = trouble === "dim" ? 0.045 : 1;
      level += (goal - level) * Math.min(1, dt * 5);
      heat += ((trouble === "crisis" ? 1 : 0) - heat) * Math.min(1, dt * 3);
      // The lights stutter while they fail or come back.
      const e = Math.abs(level - goal) > 0.08 && Math.sin(t * 47) > 0.2 ? level * 0.4 : level;
      const wave = 0.5 + 0.5 * Math.sin(t * 5.5);
      litM.color.setScalar(e); signM.color.setScalar(Math.max(0.07, e)); glowM.color.setScalar(e * (1 - heat * 0.35));
      const on = Math.sin(t * 6) > 0;
      bulbA.color.setScalar(e * (on ? 1 : 0.35)); bulbB.color.setScalar(e * (on ? 0.35 : 1));
      for (let i = 0; i < lights.length; i++) lights[i].intensity = power[i] * e * (1 - heat * 0.4);
      alarm.visible = heat > 0.02; alarmM.color.setScalar(heat * (0.35 + 0.65 * wave));
      dark.visible = level < 0.9; darkM.color.setScalar((1 - level) * (0.6 + 0.4 * wave));
      waterTex.offset.set(Math.sin(t * 0.25) * 0.05, t * 0.018);
      boat.position.x = 26.6 + Math.sin(t * 0.35) * 1.9; boat.position.y = 0.33 + Math.sin(t * 1.7) * 0.03; boat.rotation.z = Math.sin(t * 1.4) * 0.07; boat.rotation.y = Math.cos(t * 0.35) > 0 ? 0 : Math.PI;
      kite.rotation.z = 0.35 + Math.sin(t * 1.9) * 0.2; kite.rotation.x = -0.5; kite.position.y = 2.3 + Math.sin(t * 1.3) * 0.12;
      tail.rotation.x = Math.sin(t * 2.2) * 0.45;
      for (let i = 0; i < N; i++) {
        const s = emit[(i / each) | 0], j = i % each, seed = i * 0.618 - Math.floor(i * 0.618);
        const speed = s.crisis ? 0.75 : 0.26, a = t * speed + j / each + seed, life = a - Math.floor(a);
        const size = s.crisis ? (0.35 + life * 1.5) * heat + 0.0001 : 0.42 + life * 0.95;
        const o = i * 16;
        M[o] = size; M[o + 5] = size * 0.62; M[o + 6] = -size * 0.79; M[o + 9] = 0.79; M[o + 10] = 0.62; M[o + 15] = 1;
        M[o + 12] = s.x + Math.sin(seed * 40 + life * 3) * 0.3 * life + life * 0.4; M[o + 13] = s.y + life * (s.crisis ? 3 : 1.9); M[o + 14] = s.z;
        const f = Math.min(1, life * (s.crisis ? 6 : 2.6)) * (1 - life) * (s.crisis ? 0.15 * heat : 0.17);
        const c = i * 3;
        C[c] = f * (s.crisis ? 1 : 0.8); C[c + 1] = f * (s.crisis ? 0.82 : 0.86); C[c + 2] = f * (s.crisis ? 0.76 : 1);
      }
      steam.instanceMatrix.needsUpdate = true; steam.instanceColor!.needsUpdate = true;
    },
    dispose() {
      root.removeFromParent();
      for (const o of trash) o.dispose();
      root.clear();
    },
  };
};
