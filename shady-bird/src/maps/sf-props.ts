import type { SfPart } from "./sf";
import { FONT } from "./sf-ground";
import type { Kit } from "./sf-kit";

export const ORANGE = "#d4502e", CREAM = "#efe2c6", WARM = "#ffb352", WOOD = "#8b6142", DARK = "#2d2b3a", STEEL = "#7f8a94";
const LEAF = ["#4f7a4a", "#5d8a4f", "#46704f", "#6b9455"], BLOOM = ["#d86f9b", "#7f7fd0", "#e8a7c4", "#5fa0d0", "#c85f86", "#f0e0ea"];
type UV = [number, number, number, number];
type Ctx = CanvasRenderingContext2D;

export function label(k: Kit, s: string, w: number, h: number, bg: string, fg: string, o: { edge?: string; font?: string; sub?: string; bulbs?: boolean } = {}): UV {
  return k.atlas!.add(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (o.edge) { g.strokeStyle = o.edge; g.lineWidth = h * 0.05; g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14); }
    let size = h * (o.sub ? 0.5 : 0.62); const font = o.font ?? FONT;
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = fg;
    // Fonts below 1px do not measure well, so measure at 100 px.
    g.font = `800 100px ${font}`; size = Math.min(size, ((w - h * 0.4) / g.measureText(s).width) * 100);
    const put = (t: string, y: number, z: number) => { g.save(); g.translate(w / 2, y); g.scale(z / 100, z / 100); g.fillText(t, 0, 5); g.restore(); };
    put(s, o.sub ? h * 0.4 : h / 2, size);
    if (o.sub) { g.font = `600 100px ${font}`; put(o.sub, h * 0.78, Math.min(h * 0.2, ((w - h * 0.4) / g.measureText(o.sub).width) * 100)); }
    if (o.bulbs) { g.fillStyle = "#ffe2a0"; const n = Math.round(w / 0.16); for (let i = 0; i <= n; i++) for (const y of [0.05, h - 0.05]) { g.beginPath(); g.arc(0.05 + (i / n) * (w - 0.1), y, 0.028, 0, 7); g.fill(); } }
  });
}

export function tree(k: Kit, x: number, z: number, s = 1, leaf = LEAF) {
  k.push(x, 0, z, k.rnd() * 6, s);
  k.cyl(0, 0, 0, 0.13, 0.08, 1, "#6b4a35", 6);
  k.ball(0, 1.45, 0, 0.62, 0.55, 0.6, leaf[(k.rnd() * leaf.length) | 0]);
  k.ball(0.32, 1.2, 0.2, 0.4, 0.36, 0.4, leaf[(k.rnd() * leaf.length) | 0]); k.ball(-0.3, 1.22, 0.16, 0.38, 0.34, 0.38, leaf[(k.rnd() * leaf.length) | 0]); k.ball(0, 1.85, -0.05, 0.36, 0.32, 0.36, leaf[(k.rnd() * leaf.length) | 0]);
  k.pop();
}
export function palm(k: Kit, x: number, z: number, h = 2.6) {
  k.push(x, 0, z, k.rnd() * 6);
  k.cyl(0, 0, 0, 0.14, 0.09, h, "#8a6a4c", 7);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.push(0, h, 0, a); k.box(0.38, 0.02, 0, 0.75, 0.04, 0.2, LEAF[i % 4], { rz: 0.18, ch: 0 }); k.box(0.95, -0.12, 0, 0.55, 0.04, 0.14, LEAF[(i + 1) % 4], { rz: -0.65, ch: 0 }); k.pop(); }
  k.ball(0, h, 0, 0.16, 0.14, 0.16, "#a8783f", 1); k.pop();
}
function pot(k: Kit, x: number, z: number, r: number, c: string, leaf = LEAF) { k.cyl(x, 0, z, r * 0.7, r, r * 1.3, c, 8); for (let i = 0; i < 4; i++) k.ball(x + (k.rnd() - 0.5) * r, r * 1.6 + k.rnd() * r * 0.8, z + (k.rnd() - 0.5) * r, r * 0.6, r * 0.7, r * 0.6, leaf[(k.rnd() * leaf.length) | 0]); }
function crate(k: Kit, x: number, y: number, z: number, w: number, d: number, fill: string[]) {
  k.box(x, y, z, w, 0.2, d, "#a27a52"); k.box(x, y + 0.2, z, w - 0.08, 0.01, d - 0.08, "#5a3f2c", { ch: 0 });
  if (!k.low) for (let i = 0; i < 7; i++) { const r = Math.min(w, d) * 0.16; k.ball(x + (k.rnd() - 0.5) * (w - r * 2.6), y + 0.22 + k.rnd() * 0.04, z + (k.rnd() - 0.5) * (d - r * 2.6), r, r, r, fill[(k.rnd() * fill.length) | 0], 0); }
}
// A striped awning that slopes to the south.
function awning(k: Kit, x: number, y: number, z: number, w: number, a: string, b: string, d = 0.6) { const n = Math.max(3, Math.round(w / 0.32)); for (let i = 0; i < n; i++) { const X = x - w / 2 + ((i + 0.5) * w) / n; k.box(X, y, z, w / n, 0.05, d, i % 2 ? a : b, { rx: 0.42, ch: 0 }); k.box(X, y - 0.24, z + d * 0.45, w / n - 0.03, 0.14, 0.03, i % 2 ? a : b, { ch: 0 }); } }

// The cable car. It faces north and south. The origin is on the rails.
export function cableCar(k: Kit, num: string) {
  const red = "#a83a34", trim = "#d9b36a";
  k.box(0, 0.18, 0, 1.3, 0.16, 3.1, DARK); for (const z of [-1, 1]) for (const x of [-0.52, 0.52]) k.cyl(x, 0.17, z, 0.17, 0.17, 0.1, "#4a4754", 8, { rz: Math.PI / 2 });
  k.box(0, 0.34, -0.65, 1.4, 0.55, 1.6, red); k.box(0, 0.34, 0.95, 1.4, 0.16, 1.4, WOOD); k.box(0, 0.88, -0.65, 1.44, 0.06, 1.64, trim);
  k.box(0, 0.94, -0.65, 1.3, 0.55, 1.5, WARM, { glow: true, ch: 0 });
  for (const z of [-1.4, -0.9, -0.4, 0.1]) for (const x of [-0.68, 0.68]) k.box(x, 0.92, z, 0.08, 0.62, 0.08, red, { ch: 0 });
  for (const x of [-0.45, 0, 0.45]) k.box(x, 0.92, 0.12, 0.07, 0.62, 0.06, red, { ch: 0 });
  for (const x of [-0.64, 0.64]) { k.box(x, 0.4, 1.55, 0.07, 1.1, 0.07, trim, { ch: 0 }); k.box(x * 0.7, 0.5, 0.85, 0.36, 0.1, 1.1, "#b98a58"); }
  k.box(0, 0.4, 1.6, 1.3, 0.34, 0.1, red); k.cyl(0, 0.62, 1.68, 0.13, 0.13, 0.08, "#fff0c0", 10, { rx: Math.PI / 2, glow: true });
  k.box(0, 1.5, 0, 1.56, 0.1, 3.3, "#d9c29a"); k.box(0, 1.6, 0, 0.84, 0.16, 2.7, WARM, { glow: true, ch: 0 }); for (let i = 0; i < 7; i++) k.box(0, 1.6, -1.35 + i * 0.45, 0.88, 0.17, 0.07, red, { ch: 0 }); k.box(0, 1.76, 0, 0.98, 0.07, 2.95, "#4f6f68"); for (const z of [-0.9, 0, 0.9]) k.cyl(0, 1.83, z, 0.13, 0.1, 0.09, trim, 8); for (const x of [-0.62, 0.62]) k.box(x, 1.6, 0, 0.05, 0.05, 3, trim, { ch: 0 });
  if (k.atlas) { k.sign(0, 1.555, 1.67, 1.3, 0.16, label(k, "POWELL & HYDE", 1.3, 0.16, "#2b3550", CREAM)); k.sign(0, 0.57, 1.66, 0.5, 0.24, label(k, num, 0.5, 0.24, "#a83a34", "#f4d58a")); }
}

const HOUSES = [["#7fa6b8", "#f4ead6", "#c9695a"], ["#e0a08a", "#fbf0dc", "#5a7a8a"], ["#b7c08a", "#f8f0da", "#a0583f"], ["#d9b86a", "#fbf2dd", "#5f6a94"], ["#a88bb8", "#f6ecdf", "#4f7a6a"]];
function ladies(k: Kit, p: SfPart) {
  const w = 2.2;
  for (let i = 0; i < 5; i++) {
    const [c, t, a] = HOUSES[i]; k.push(p.x0 + w * (i + 0.5), 0, p.z1);
    k.box(0, 0, -2.3, w - 0.1, 2.6, 2.8, c); k.box(0, 0, -3.8, w - 0.2, 2, 0.8, c); k.box(0, 0, -0.75, w - 0.06, 0.42, 0.7, "#8f8790");
    k.box(0, 2.55, -2.25, w - 0.02, 0.1, 3, t); k.box(0, 2.62, -3.1, w - 0.2, 0.05, 1.2, "#5b5668", { ch: 0 });
    // Gable with a steep roof.
    k.poly(0, 2.65, -1.6, [[-1, 0], [1, 0], [0, 1.15]], 1.5, c); k.box(-0.54, 3.16, -1.55, 1.62, 0.09, 1.75, "#5b5668", { rz: 0.86, ch: 0 }); k.box(0.54, 3.16, -1.55, 1.62, 0.09, 1.75, "#5b5668", { rz: -0.86, ch: 0 });
    k.box(-0.5, 3.13, -0.74, 1.45, 0.11, 0.1, t, { rz: 0.86, ch: 0 }); k.box(0.5, 3.13, -0.74, 1.45, 0.11, 0.1, t, { rz: -0.86, ch: 0 });
    k.cyl(0, 3.02, -0.86, 0.2, 0.2, 0.06, t, 10, { rx: Math.PI / 2 }); k.cyl(0, 3.02, -0.83, 0.14, 0.14, 0.06, WARM, 10, { rx: Math.PI / 2, glow: true });
    k.cyl(0, 3.7, -0.8, 0.05, 0.01, 0.4, t, 6);
    // Bay window, two floors.
    const bx = -0.42; k.box(bx, 0.42, -0.72, 0.98, 2, 0.62, c); for (const y of [0.5, 1.42]) { k.box(bx, y + 0.14, -0.4, 0.8, 0.66, 0.06, t, { ch: 0 }); for (const o of [-0.25, 0, 0.25]) k.box(bx + o, y + 0.2, -0.37, 0.18, 0.54, 0.04, (i * 7 + y * 5 + o * 8) % 3 < 0.9 ? "#7a87a8" : WARM, { glow: true, ch: 0 }); k.box(bx, y + 0.84, -0.7, 1.08, 0.08, 0.72, t); k.box(bx, y + 0.9, -0.72, 0.94, 0.04, 0.6, c, { ch: 0 }); k.box(bx, y + 0.02, -0.38, 0.84, 0.1, 0.06, a, { ch: 0 }); }
    k.box(bx, 2.4, -0.7, 1.12, 0.12, 0.76, t); k.box(bx, 2.5, -0.74, 0.96, 0.05, 0.62, a, { ch: 0 });
    // Door, porch and steps.
    k.box(0.55, 0.42, -0.88, 0.74, 1.2, 0.08, t, { ch: 0 }); k.box(0.55, 0.42, -0.83, 0.5, 0.98, 0.06, a, { ch: 0 }); k.box(0.55, 1.2, -0.79, 0.4, 0.14, 0.03, WARM, { glow: true, ch: 0 });
    k.box(0.55, 1.66, -0.68, 0.94, 0.08, 0.5, t); k.box(0.55, 1.73, -0.7, 0.8, 0.04, 0.4, a, { ch: 0 }); for (const o of [0.16, 0.94]) k.cyl(o, 0.42, -0.5, 0.045, 0.045, 1.25, t, 6);
    k.box(0.55, 1.86, -0.87, 0.5, 0.5, 0.05, t, { ch: 0 }); k.box(0.55, 1.92, -0.84, 0.36, 0.38, 0.04, WARM, { glow: true, ch: 0 });
    for (let s = 0; s < 3; s++) k.box(0.55, 0, -0.34 + s * 0.13, 0.7, 0.34 - s * 0.11, 0.15, "#a59ca0", { ch: 0 });
    if (!k.low) { pot(k, -0.85, -0.16, 0.13, a, BLOOM); pot(k, 0, -0.16, 0.13, a, BLOOM); for (let q = 0; q < 6; q++) k.box(-0.8 + q * 0.32, 2.42, -0.86, 0.07, 0.14, 0.1, t, { ch: 0 }); }
    k.pop();
  }
}

function hill(k: Kit, x: number) {
  // Side view of the ramp, turned so that it climbs to the north.
  const pts: [number, number][] = [[-6.6, 0], [6.6, 0], [6.6, 2.1], [4, 2.1], [-6.3, 0.04]];
  k.poly(x, 0, 0, pts, 1.7, "#4b4858", { ry: Math.PI / 2 });
  for (const s of [-1, 1]) k.poly(x + s * 1.42, 0, 0, [[-6.6, 0], [6.6, 0], [6.6, 2.25], [4, 2.25], [-6.6, 0.18]], 1.14, "#77707f", { ry: Math.PI / 2 });
  const Y = (z: number) => Math.max(0, Math.min(1, (6.3 - z) / 10.3)) * 2.06 + 0.04, slope = Math.atan(2.06 / 10.3);
  for (const o of [-0.5, 0.5]) { k.box(x + o, Y(1.15) - 0.01, 1.15, 0.07, 0.04, 10.5, "#c4bfbd", { rx: slope, ch: 0 }); k.box(x + o, 2.1, -5.3, 0.07, 0.04, 2.6, "#c4bfbd", { ch: 0 }); }
  k.box(x, Y(1.15) - 0.02, 1.15, 0.09, 0.03, 10.5, "#1f1d27", { rx: slope, ch: 0 });
  if (!k.low) for (let z = 5.6; z > -4; z -= 0.7) k.box(x, Y(z) - 0.02, z, 1.6, 0.025, 0.05, "#5d596a", { rx: slope, ch: 0 });
  // Little houses climb both sides. Each one stands a step higher.
  const tints = ["#d98f78", "#8fb0b4", "#e2c27c", "#b59bc4", "#a9b98a", "#e6d4b8"];
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const z = 4.6 - i * 1.75, y = Y(z) - 0.02, X = x + s * 1.45, c = tints[(i * 2 + (s > 0 ? 3 : 0)) % 6];
    if ((i + (s > 0 ? 1 : 0)) % 3 === 2) { k.push(X, y, z, 0, 0.62); k.cyl(0, 0, 0, 0.13, 0.08, 0.8, "#6b4a35", 6); k.ball(0, 1.2, 0, 0.6, 0.62, 0.6, LEAF[i % 4]); k.ball(0.2, 1.6, 0.1, 0.36, 0.36, 0.36, LEAF[(i + 1) % 4]); k.pop(); continue; }
    k.box(X, y - 0.2, z, 0.92, 0.95, 1.15, c); k.poly(X, y + 0.75, z, [[-0.5, 0], [0.5, 0], [0, 0.42]], 1.2, "#5b5668");
    k.poly(X, y + 0.76, z + 0.6, [[-0.4, 0], [0.4, 0], [0, 0.32]], 0.04, CREAM); k.box(X - 0.2, y + 0.28, z + 0.58, 0.22, 0.3, 0.04, WARM, { glow: true, ch: 0 }); k.box(X + 0.2, y + 0.06, z + 0.58, 0.22, 0.52, 0.04, "#5a3f3a", { ch: 0 });
  }
  for (const s of [-1, 1]) k.box(x + s * 0.88, 2.2, -5.3, 0.06, 0.3, 2.5, STEEL, { ch: 0 });
  k.box(x, 2.1, -6.45, 1.8, 0.35, 0.2, "#c9a24e");
}

const WALLS: Record<string, [string, string, string]> = { // body, cap, panel
  ferry: ["#c9bb9c", "#efe2c6", "#8a7a62"], office: ["#a85f45", "#d9b98a", "#7e4433"], lobby: ["#b9c4c4", "#eef0ea", "#6d8a90"],
  barn: ["#7a4a3a", "#4f7a68", "#5a3529"], burrito: ["#3f8f8a", "#f0c04e", "#2f6e6b"], mural: ["#d9a441", "#e8dcc0", "#c8553d"],
};
function wall(k: Kit, p: SfPart, style: string) {
  const [c, cap, pan] = WALLS[style], w = p.x1 - p.x0, d = p.z1 - p.z0, x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2, H = 1;
  k.box(x, 0, z, w, H, d, c); k.box(x, H, z, w + 0.1, 0.1, d + 0.1, cap); k.box(x, 0, z, w + 0.08, 0.16, d + 0.08, pan);
  const along = w > d, len = along ? w : d;
  const n = Math.floor(len / 1.3);
  for (let i = 0; i < n; i++) {
    const o = (i + 0.5) * (len / n) - len / 2;
    for (const s of along ? [1] : [1, -1]) {
      const X = along ? x + o : x + s * (d < w ? 0 : w / 2), Z = along ? z + d / 2 : z + o, lit = (i + Math.round(p.x0 + p.z0)) % 3 !== 0;
      const q = (y: number, a: number, h: number, t: number, col: string, glow = false) => k.box(X, y, Z, along ? a : t, h, along ? t : a, col, { ch: 0, glow });
      if (style === "mural") { q(0.25, len / n - 0.1, 0.6, 0.04, ["#3f8f8a", "#7a4b80", "#c8553d", "#5f8f4e"][i % 4]); continue; }
      q(0.28, 0.9, 0.62, 0.05, cap); q(0.34, 0.76, 0.5, 0.08, lit ? (style === "lobby" ? "#a8e0dc" : WARM) : "#5a6a86", true); q(0.34, 0.05, 0.5, 0.1, cap);
    }
  }
}

function shop(k: Kit, p: SfPart, name: string, c: string, roof: string) {
  const x = (p.x0 + p.x1) / 2, w = p.x1 - p.x0, z1 = p.z1, d = p.z1 - p.z0;
  k.box(x, 0, p.z0 + d / 2 - 0.15, w, 2.1, d - 0.3, c); k.box(x, 2.1, z1 - 0.95, w, 0.5, 1.3, c); k.box(x, 2.1, p.z0 + 0.12, w, 0.18, 0.24, CREAM);
  // Flat roof with things on it.
  k.box(x - 1.2, 2.1, p.z0 + 1.1, 0.8, 0.4, 0.7, "#8a8792"); k.cyl(x + 1.1, 2.1, p.z0 + 1.1, 0.38, 0.38, 0.5, "#a0765a", 10); k.cyl(x + 1.1, 2.6, p.z0 + 1.1, 0.42, 0.02, 0.26, "#6b4a3a", 10);
  // Two curved tile roofs over the front.
  for (const [y, ww, dd, zz] of [[2.6, w + 0.3, 1.0, -0.7], [1.72, w + 0.1, 0.55, -0.05]] as const) {
    k.box(x, y, z1 + zz, ww, 0.1, dd, roof, { rx: 0.36 }); if (!k.low) for (let i = 0; i < ww / 0.24; i++) k.cyl(x - ww / 2 + 0.12 + i * 0.24, y + 0.1, z1 + zz, 0.05, 0.05, dd, "#3f7a62", 5, { rx: Math.PI / 2 + 0.36 });
    for (const s of [-1, 1]) k.box(x + s * (ww / 2 + 0.08), y - dd * 0.12, z1 + zz + dd * 0.36, 0.5, 0.09, 0.2, "#d9b36a", { rz: s * 0.5 });
  }
  k.box(x, 2.82, z1 - 1.2, w * 0.8, 0.12, 0.16, "#d9b36a");
  for (let i = 0; i < 4; i++) k.cyl(p.x0 + 0.16 + (i * (w - 0.32)) / 3, 0, z1 - 0.12, 0.1, 0.1, 1.7, "#b3382f", 8);
  for (let i = 0; i < 3; i++) { const X = p.x0 + 0.16 + ((i + 0.5) * (w - 0.32)) / 3; if (i === 1) { k.box(X, 0, z1 - 0.26, 0.8, 1.35, 0.1, "#5a2a2a", { ch: 0 }); k.box(X, 0.5, z1 - 0.22, 0.5, 0.7, 0.06, WARM, { glow: true, ch: 0 }); } else { k.box(X, 0.5, z1 - 0.26, 1.08, 0.82, 0.06, WARM, { glow: true, ch: 0 }); for (const o of [-0.27, 0, 0.27]) k.box(X + o, 0.5, z1 - 0.2, 0.05, 0.82, 0.06, "#7a2f2c", { ch: 0 }); k.box(X, 0.86, z1 - 0.2, 1.08, 0.05, 0.06, "#7a2f2c", { ch: 0 }); k.box(X, 0, z1 - 0.2, 1.1, 0.46, 0.2, "#7a2f2c"); } }
  k.sign(x, 2.18, z1 + 0.02, 2.6, 0.42, label(k, name, 2.6, 0.42, "#2b2030", "#f4c95e", { edge: "#d9b36a" }), { rx: -0.18 }); k.box(x, 1.95, z1 - 0.06, 2.7, 0.48, 0.08, "#d9b36a", { rx: -0.18, ch: 0 });
}

export function paintMural(g: Ctx, w: number, h: number, kind: number) {
  const f = (c: string) => (g.fillStyle = c), circ = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (kind === 0) {
    // A sunset, a bridge and one very large pigeon with a burrito.
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, "#4b3a7a"); s.addColorStop(0.5, "#d9566b"); s.addColorStop(1, "#f2a65a"); g.fillStyle = s; g.fillRect(0, 0, w, h);
    f("#ffd98a"); circ(w * 0.72, h * 0.52, h * 0.3); f("#f7b25e"); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.save(); g.translate(w * 0.72, h * 0.52); g.rotate(a); g.fillRect(h * 0.36, -0.03, h * 0.2, 0.06); g.restore(); }
    f("#2f5d73"); g.fillRect(0, h * 0.74, w, h * 0.26); f("#3f8f8a"); for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(i * w / 8, h * 0.78, w / 13, h * 0.07, 0, Math.PI, 0); g.fill(); }
    g.strokeStyle = "#c8402a"; g.lineWidth = h * 0.035; for (const x of [0.55, 0.9]) { g.beginPath(); g.moveTo(w * x, h * 0.2); g.lineTo(w * x, h * 0.86); g.stroke(); } g.beginPath(); g.moveTo(w * 0.4, h * 0.66); g.lineTo(w, h * 0.66); g.stroke(); g.lineWidth = h * 0.016; g.beginPath(); g.moveTo(w * 0.4, h * 0.6); g.quadraticCurveTo(w * 0.48, h * 0.5, w * 0.55, h * 0.22); g.quadraticCurveTo(w * 0.72, h * 0.95, w * 0.9, h * 0.22); g.lineTo(w, h * 0.5); g.stroke();
    f("#6f86a8"); g.beginPath(); g.ellipse(w * 0.2, h * 0.72, w * 0.15, h * 0.34, 0.1, 0, 7); g.fill(); f("#52688c"); g.beginPath(); g.ellipse(w * 0.14, h * 0.76, w * 0.07, h * 0.24, 0.35, 0, 7); g.fill();
    f("#46b48f"); g.beginPath(); g.ellipse(w * 0.23, h * 0.46, w * 0.065, h * 0.13, 0, 0, 7); g.fill(); f("#6f86a8"); circ(w * 0.235, h * 0.3, h * 0.19); f("#fff6e0"); circ(w * 0.255, h * 0.27, h * 0.065); f("#1f1d2b"); circ(w * 0.262, h * 0.27, h * 0.034); f("#f2b04a"); g.beginPath(); g.moveTo(w * 0.29, h * 0.28); g.lineTo(w * 0.34, h * 0.35); g.lineTo(w * 0.285, h * 0.37); g.fill();
    g.save(); g.translate(w * 0.37, h * 0.55); g.rotate(-0.6); f("#e8cf9a"); g.beginPath(); g.roundRect(-0.36, -0.12, 0.72, 0.24, 0.12); g.fill(); f("#c9ccd4"); g.beginPath(); g.roundRect(-0.36, -0.12, 0.4, 0.24, 0.1); g.fill(); g.restore();
    const fl = ["#ffd166", "#f4f1de", "#e07a8b"]; for (let i = 0; i < 15; i++) { const x = ((i * 0.37) % 1) * w, y = h * (0.9 + (i % 3) * 0.03); f(fl[i % 3]); for (let j = 0; j < 5; j++) circ(x + Math.cos(j * 1.257) * 0.06, y + Math.sin(j * 1.257) * 0.06, 0.04); f("#7a3b2f"); circ(x, y, 0.03); }
  } else {
    f("#23344f"); g.fillRect(0, 0, w, h); const c = ["#e07a5f", "#f2cc8f", "#81b29a", "#5aa0c0", "#c77dbb"];
    for (let r = 9; r > 0; r--) { f(c[r % 5]); g.beginPath(); g.arc(w * 0.3, h, r * h * 0.115, Math.PI, 0); g.fill(); } f("#ffe3a3"); circ(w * 0.3, h, h * 0.1);
    for (let i = 0; i < 26; i++) { f("#fff2c8"); circ(((i * 0.618) % 1) * w, ((i * 0.377) % 1) * h * 0.6, 0.02); }
    for (let i = 0; i < 4; i++) { const x = w * (0.64 + i * 0.1), y = h * (0.34 + (i % 2) * 0.16); f(c[(i + 2) % 5]); g.beginPath(); g.ellipse(x, y, 0.22, 0.13, -0.2, 0, 7); g.fill(); circ(x + 0.17, y - 0.1, 0.09); g.beginPath(); g.moveTo(x - 0.05, y); g.lineTo(x - 0.3, y - 0.34); g.lineTo(x + 0.1, y - 0.04); g.fill(); }
    g.font = `800 ${h * 0.24}px ${FONT}`; f("#fff2c8"); g.textAlign = "center"; g.save(); g.translate(w * 0.79, h * 0.86); g.scale(h * 0.22 / 100, h * 0.22 / 100); g.font = `800 100px ${FONT}`; g.fillText("COO LOUDER", 0, 0); g.restore();
  }
}

function person(k: Kit, x: number, z: number, h: number) { k.cyl(x, 0, z, 0.05, 0.05, h, "#4a4754", 6); }

export function drawPart(k: Kit, p: SfPart) {
  const w = p.x1 - p.x0, d = p.z1 - p.z0, x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2;
  if (p.k.startsWith("wall:")) return wall(k, p, p.k.slice(5));
  switch (p.k) {
    case "bay": case "basin": {
      const c = p.k === "bay" ? ORANGE : "#c9b48a", post = p.k === "bay" ? ORANGE : WOOD;
      for (const [x0, z0, x1, z1] of [[p.x0, p.z0, p.x1, p.z0], [p.x0, p.z1, p.x1, p.z1], [p.x0, p.z0, p.x0, p.z1], [p.x1, p.z0, p.x1, p.z1]]) {
        const L = Math.hypot(x1 - x0, z1 - z0), ew = x1 !== x0, n = Math.round(L / 0.9), ix = ew ? 0 : x0 === p.x0 ? 0.07 : -0.07, iz = ew ? (z0 === p.z0 ? 0.07 : -0.07) : 0;
        for (const y of [0.42, 0.78]) k.box((x0 + x1) / 2 + ix, y, (z0 + z1) / 2 + iz, ew ? L : 0.09, 0.08, ew ? 0.09 : L, c);
        for (let i = 0; i <= n; i++) k.box(x0 + ((x1 - x0) * i) / n + ix, 0, z0 + ((z1 - z0) * i) / n + iz, 0.13, 0.95, 0.13, post);
        k.box((x0 + x1) / 2 + ix, -1.3, (z0 + z1) / 2 + iz, ew ? L : 0.12, 1.32, ew ? 0.12 : L, p.k === "bay" ? "#7a3324" : "#4a382e", { ch: 0 });
      }
      break;
    }
    case "bridgeLeg": k.box(x, 0, z, w, 0.5, d, "#9a8f8a"); k.box(x, 0.5, z, w - 0.14, 1.7, d - 0.2, ORANGE); for (const o of [-0.2, 0.2]) k.box(x + o, 0.6, z + d / 2 - 0.08, 0.1, 1.5, 0.08, "#b8412a", { ch: 0 }); break;
    case "toll": k.box(x, 0, z, w, 0.9, d, "#b9c4c4"); k.box(x, 0.45, z, w + 0.02, 0.4, d - 0.4, WARM, { glow: true, ch: 0 }); k.box(x, 0.9, z, w + 0.3, 0.16, d + 0.2, ORANGE); k.sign(x, 1.25, z + d / 2, 1.3, 0.34, label(k, "TOLL: 2 CRUMBS", 1.3, 0.34, "#2b3550", CREAM)); k.box(x, 1.06, z + d / 2 - 0.05, 1.36, 0.4, 0.06, CREAM, { ch: 0 }); break;
    case "cones": for (const o of [-0.38, 0, 0.38]) { k.box(x + o, 0, z, 0.32, 0.05, 0.32, "#c8502e"); k.cyl(x + o, 0.05, z, 0.13, 0.03, 0.5, "#e2662e", 8); k.cyl(x + o, 0.24, z, 0.095, 0.07, 0.12, CREAM, 8); } break;
    case "cableSpool": for (const s of [-0.42, 0.42]) k.cyl(x + s, 0.54, z, 0.54, 0.54, 0.1, WOOD, 14, { rz: Math.PI / 2 }); k.cyl(x, 0.54, z, 0.4, 0.4, 0.78, ORANGE, 14, { rz: Math.PI / 2 }); break;
    case "palace": {
      const c = "#d8976a", t = "#efc79a"; k.box(x, 0, z, w, 0.3, d, "#b08a72");
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const X = x + s * (2.55 + i * 0.36) , Z = p.z1 - 0.35 - i * 2.7; k.cyl(X, 0.3, Z, 0.2, 0.17, 2, c, 10); k.box(X, 2.3, Z, 0.5, 0.14, 0.5, t); }
      for (const s of [-1, 1]) { k.box(x + s * 2.75, 2.44, z, 0.8, 0.26, 3.5, t); k.ball(x + s * 2.75, 2.85, p.z1 - 0.4, 0.2, 0.28, 0.2, "#9aa87a"); }
      k.cyl(x, 0.3, z - 0.05, 2.25, 2.25, 2.3, "#8a4f42", 8, { flat: true, ry: Math.PI / 8 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.push(x, 0, z - 0.05, a); k.arch(0, 0.32, 2.09, 1.22, 2.05, 0.06, t); k.arch(0, 0.32, 2.13, 1, 1.9, 0.04, "#ffb066", { glow: true }); k.pop(); k.push(x, 0, z - 0.05, a + Math.PI / 8); k.cyl(0, 0.3, 2.2, 0.17, 0.14, 2.1, c, 8); k.box(0, 2.38, 2.2, 0.42, 0.12, 0.42, t); k.pop(); }
      k.cyl(x, 2.5, z - 0.05, 2.4, 2.48, 0.4, t, 8, { flat: true, ry: Math.PI / 8 }); k.cyl(x, 2.9, z - 0.05, 2, 1.95, 0.5, c, 16); k.cyl(x, 3.36, z - 0.05, 2.05, 2.05, 0.1, t, 16); k.dome(x, 3.45, z - 0.05, 1.9, 1.35, "#c9764c", 20);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.box(x + Math.sin(a) * 1.97, 2.98, z - 0.05 + Math.cos(a) * 1.97, 0.34, 0.3, 0.06, "#b86a48", { ry: a, ch: 0 }); }
      k.ball(x, 4.85, z - 0.05, 0.16, 0.2, 0.16, t); break;
    }
    case "lagoon": {
      k.box(x, 0, p.z0 + 0.16, w, 0.4, 0.32, "#c9a084"); k.box(x, 0, p.z1 - 0.16, w, 0.4, 0.32, "#c9a084"); k.box(p.x0 + 0.16, 0, z, 0.32, 0.4, d, "#c9a084"); k.box(p.x1 - 0.16, 0, z, 0.32, 0.4, d, "#c9a084");
      for (let i = 0; i < 9; i++) k.cyl(p.x0 + 0.7 + k.rnd() * (w - 1.4), 0.2, k.rnd() < 0.5 ? p.z0 + 0.6 : p.z1 - 0.6, 0.18, 0.16, 0.03, "#5d8a4f", 8);
      k.cyl(x, 0.1, z, 0.14, 0.12, 0.3, "#d8976a", 10); k.cyl(x, 0.36, z, 0.16, 0.42, 0.14, "#efc79a", 14); k.cyl(x, 0.49, z, 0.36, 0.36, 0.02, "#9fd8e0", 14, { glow: true }); k.cyl(x, 0.5, z, 0.07, 0.05, 0.22, "#d8976a", 8); k.cyl(x, 0.7, z, 0.06, 0.2, 0.08, "#efc79a", 12); k.cyl(x, 0.775, z, 0.16, 0.16, 0.02, "#9fd8e0", 10, { glow: true }); break;
    }
    case "urn": k.box(x, 0, z, w, 0.24, d, "#b08a72"); k.box(x, 0.24, z, w - 0.2, 0.4, d - 0.2, "#d8976a"); k.box(x, 0.64, z, w - 0.08, 0.1, d - 0.08, "#efc79a"); k.cyl(x, 0.74, z, 0.14, 0.32, 0.26, "#d8976a", 10); for (let i = 0; i < 6; i++) k.ball(x + (k.rnd() - 0.5) * 0.4, 1.08 + k.rnd() * 0.12, z + (k.rnd() - 0.5) * 0.4, 0.17, 0.14, 0.17, i % 2 ? "#e07a8b" : LEAF[i % 4]); break;
    case "hedge": case "bloom": {
      const fl = p.k === "bloom", H = fl ? 0.78 : 1; k.box(x, 0, z, w, 0.2, d, fl ? "#a08d78" : "#8a7a6a"); k.box(x, 0.12, z, w - 0.14, H - 0.12, d - 0.14, "#456b45", { ch: 0.12 });
      const long = Math.max(w, d), n = Math.round(long / (k.low ? 1 : 0.5)); for (let i = 0; i < n; i++) { const o = (i + 0.5) * (long / n) - long / 2, r = 0.24 + k.rnd() * 0.1; k.ball(w > d ? x + o : x + (k.rnd() - 0.5) * 0.3, H - 0.06, w > d ? z + (k.rnd() - 0.5) * 0.3 : z + o, r * 1.3, r, r * 1.2, LEAF[(k.rnd() * 4) | 0]); }
      const m = Math.round(long * (fl ? (k.low ? 2 : 5.5) : 0.7)); for (let i = 0; i < m; i++) { const o = (k.rnd() - 0.5) * (long - 0.3), q = k.rnd(), c = fl ? BLOOM[(Math.floor((o + 20) / 1.4) + (i % 5 ? 0 : 1)) % 6] : "#e8dcc0", s = (d < w ? d : w) / 2; const side = q < 0.45 ? s - 0.02 : (k.rnd() - 0.5) * s * 1.4, y = q < 0.45 ? 0.3 + k.rnd() * 0.5 : H + 0.16, r = fl ? 0.1 + k.rnd() * 0.07 : 0.05; k.ball(w > d ? x + o : x + side, y, w > d ? z + side : z + o, r, r, r, c, 0); }
      break;
    }
    case "crabStand": k.box(x, 0, z, w, 0.7, d, "#3f6d8a"); k.box(x, 0.7, z, w + 0.1, 0.08, d + 0.1, "#b89c74"); for (const o of [-0.7, 0, 0.7]) crate(k, x + o, 0.78, z - 0.12, 0.6, 0.6, ["#d9482e", "#e2663a"]); k.sign(x, 0.4, p.z1 + 0.02, 1.9, 0.42, label(k, "CRABS: STILL MAD", 1.9, 0.42, "#c8402a", CREAM, { edge: CREAM })); break;
    case "kiosk": k.box(x, 0, z, w - 0.2, 1.35, d - 0.3, "#4f7f9a"); k.box(x, 0.65, p.z1 - 0.13, 1, 0.55, 0.06, WARM, { glow: true, ch: 0 }); k.box(x, 0.56, p.z1 - 0.1, 1.2, 0.08, 0.2, CREAM); awning(k, x, 1.36, p.z1 - 0.2, w, "#e8dcc0", "#c8553d", 0.5); k.cyl(x, 1.35, z - 0.1, 1.05, 0.1, 0.55, "#c8553d", 4, { ry: Math.PI / 4, flat: true }); k.sign(x, 0.34, p.z1 - 0.13, 1.2, 0.32, label(k, "BAY TOURS", 1.2, 0.3, "#2b3550", CREAM)); break;
    case "barrels": for (const [a, b] of [[-0.3, -0.35], [0.3, -0.3], [0, 0.32]]) { k.cyl(x + a, 0, z + b, 0.26, 0.26, 0.75, "#9a6b45", 10); for (const y of [0.14, 0.52]) k.cyl(x + a, y, z + b, 0.275, 0.275, 0.06, "#4a4754", 10); } k.torus(x + 0.1, 0.85, z + 0.3, 0.2, 0.05, "#d9b36a", 10, { rx: Math.PI / 2 }); break;
    case "pierRail": k.box(x, 0.7, z, w, 0.09, 0.14, "#a27a52"); k.box(x, 0.36, z, w, 0.06, 0.08, "#a27a52"); for (let i = 0; i <= Math.round(w / 1.2); i++) k.box(p.x0 + (w * i) / Math.round(w / 1.2), 0, z, 0.16, 0.9, 0.18, WOOD); break;
    case "fogHorn": k.box(x, 0, z, w, 0.4, d, "#6b6474"); k.box(x + 0.4, 0.4, z, 0.5, 0.7, 0.5, "#c9a24e"); k.box(x + 0.4, 0.62, z + 0.27, 0.3, 0.26, 0.04, "#2b3550", { ch: 0 }); k.cyl(x + 0.4, 0.92, z + 0.28, 0.06, 0.06, 0.06, "#ff7a4a", 8, { rx: Math.PI / 2, glow: true }); k.cyl(x - 0.3, 0.86, z, 0.1, 0.42, 0.75, "#c8402a", 14, { rx: Math.PI / 2 }); k.cyl(x - 0.3, 0.86, z + 0.38, 0.34, 0.34, 0.02, DARK, 14, { rx: Math.PI / 2 }); k.box(x - 0.3, 0.4, z - 0.1, 0.2, 0.3, 0.2, STEEL); break;
    case "clockTower": {
      const c = "#d9cdb0", t = "#f4ead2"; k.box(x, 0, z, w, 1.6, d, c); k.box(x, 1.6, z, w + 0.1, 0.12, d + 0.1, t); k.arch(x, 0, p.z1 + 0.01, 1.3, 1.4, 0.06, t); k.arch(x, 0, p.z1 + 0.04, 1.04, 1.24, 0.06, WARM, { glow: true }); for (const s of [-1, 1]) { k.arch(x + s * 1.22, 0.3, p.z1 + 0.01, 0.62, 1.05, 0.05, "#ffb866", { glow: true }); }
      k.box(x, 1.72, z, 1.9, 2.5, 1.7, c); for (const s of [-0.8, 0.8]) k.box(x + s, 1.72, z + 0.82, 0.16, 2.5, 0.1, t); k.box(x, 4.22, z, 2.1, 0.14, 1.9, t);
      k.cyl(x, 2.75, z + 0.88, 0.76, 0.76, 0.1, "#5a4a3a", 24, { rx: Math.PI / 2 }); k.cyl(x, 2.75, z + 0.92, 0.68, 0.68, 0.08, "#fff0cf", 24, { rx: Math.PI / 2, glow: true });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(x + Math.sin(a) * 0.55, 2.75 + Math.cos(a) * 0.55 - 0.05, z + 0.97, 0.05, 0.1, 0.02, DARK, { rz: -a, ch: 0 }); }
      k.box(x, 4.36, z, 1.5, 0.9, 1.3, c); k.box(x, 4.45, z + 0.62, 0.9, 0.65, 0.08, WARM, { glow: true, ch: 0 }); k.box(x, 5.26, z, 1.7, 0.1, 1.5, t); k.cyl(x, 5.36, z, 0.7, 0.1, 0.8, "#6d8a90", 8); k.cyl(x, 6.1, z, 0.04, 0.02, 0.6, DARK, 5);
      k.sign(x, 3.86, z + 0.9, 1.7, 0.34, label(k, "PORT OF PIGEONS", 1.7, 0.34, "#d9cdb0", "#7a3b2f")); break;
    }
    case "cheese": case "bread": case "flowers": {
      const c = p.k === "cheese" ? "#c98f3a" : p.k === "bread" ? "#a0563f" : "#5f7f6a"; k.box(x, 0, z, w, 0.62, d, c); k.box(x, 0.62, z, w + 0.08, 0.08, d + 0.08, "#c4ab80"); k.box(x, 0.69, z, w - 0.16, 0.02, d - 0.16, c, { ch: 0 }); if (!k.low) for (let i = 0; i < w / 0.4; i++) k.box(p.x0 + 0.2 + i * 0.4, 0.06, p.z1 + 0.01, 0.05, 0.52, 0.03, CREAM, { ch: 0 });
      if (p.k === "cheese") { for (let i = 0; i < 5; i++) { k.cyl(x - 1.05 + i * 0.52, 0.7, z - 0.2 + (i % 2) * 0.3, 0.21, 0.21, 0.16, ["#e8b84a", "#f0d58a", "#d98f3a"][i % 3], 12); if (i % 2) k.cyl(x - 1.05 + i * 0.52, 0.86, z + 0.1, 0.17, 0.17, 0.13, "#f4e6b8", 10); } k.sign(x, 0.34, p.z1 + 0.04, 1.7, 0.34, label(k, "BLUE CHEESE JAY", 1.7, 0.34, "#2b3550", "#f0d58a")); }
      if (p.k === "bread") { for (let i = 0; i < 5; i++) k.ball(x - 1.05 + i * 0.52, 0.8, z + (i % 2 ? 0.2 : -0.18), 0.24, 0.15, 0.17, i % 2 ? "#c98a4f" : "#b5733a", 2); k.sign(x, 0.34, p.z1 + 0.04, 1.7, 0.34, label(k, "SOURDOUGH NOW", 1.7, 0.34, "#efe2c6", "#7a3b2f")); }
      if (p.k === "flowers") for (let i = 0; i < (k.low ? 6 : 14); i++) { const X = p.x0 + 0.25 + (i % 7) * 0.33, Z = z + (i < 7 ? 0.32 : -0.3); k.cyl(X, 0.7, Z, 0.1, 0.13, 0.2, "#7f8a94", 7); k.ball(X, 1, Z, 0.17, 0.15, 0.17, BLOOM[i % 6], 1); }
      break;
    }
    case "mailDesk": k.box(x, 0, z, w, 0.72, d, "#3f5a80"); k.box(x, 0.72, z, w + 0.06, 0.08, d + 0.06, "#b98a58"); k.box(x, 0.8, p.z0 + 0.15, w, 0.62, 0.3, "#8b6142"); for (let i = 0; i < 8; i++) for (const y of [0.86, 1.14]) { k.box(p.x0 + 0.22 + i * 0.36, y, p.z0 + 0.31, 0.29, 0.22, 0.03, "#3a2a22", { ch: 0 }); if ((i * 3 + y * 10) % 3 > 0.8) k.box(p.x0 + 0.22 + i * 0.36, y, p.z0 + 0.33, 0.2, 0.13, 0.03, CREAM, { ch: 0 }); } for (let i = 0; i < 4; i++) k.box(p.x0 + 0.5 + i * 0.6, 0.8, z + 0.2, 0.3, 0.04 + 0.03 * i, 0.2, i % 2 ? CREAM : "#e0a08a", { ry: i }); k.sign(x, 0.4, p.z1 + 0.02, 1.4, 0.36, label(k, "SLOW MAIL", 1.4, 0.36, "#3f5a80", CREAM, { edge: "#d9b36a" })); break;
    case "fruit": k.box(x, 0, z, w, 0.4, d, WOOD); crate(k, x - 0.5, 0.42, z, 0.9, 0.8, ["#e07a3a", "#f0a63a"]); crate(k, x + 0.5, 0.42, z, 0.9, 0.8, ["#8fae4a", "#c8402a"]); break;
    case "coit": {
      const c = "#ece4d2"; k.box(x, 0, z, w, 0.36, d, "#a39a90"); k.box(x, 0.36, z, w - 0.5, 0.9, d - 0.5, c); k.box(x, 1.26, z, w - 0.36, 0.1, d - 0.36, "#fff6e2"); k.arch(x, 0.36, p.z1 - 0.22, 0.72, 0.85, 0.06, WARM, { glow: true });
      k.cyl(x, 1.3, z, 0.98, 0.9, 3.4, c, 20); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; k.cyl(x + Math.sin(a) * 0.92, 1.3, z + Math.cos(a) * 0.92, 0.11, 0.1, 3.4, "#fbf4e4", 6); }
      k.cyl(x, 4.7, z, 1.08, 1.08, 0.12, "#fff6e2", 20); k.cyl(x, 4.82, z, 0.82, 0.82, 0.7, WARM, 16, { glow: true }); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.box(x + Math.sin(a) * 0.92, 4.82, z + Math.cos(a) * 0.92, 0.2, 0.74, 0.2, c, { ry: a }); } k.cyl(x, 5.54, z, 1.08, 1.08, 0.16, "#fff6e2", 20);
      for (const s of [-1, 1]) k.sign(x + s * 0.85, 0.82, p.z1 - 0.23, 0.6, 0.6, k.atlas!.add(0.6, 0.6, (g, W, H) => paintMural(g, W, H, s > 0 ? 1 : 0))); break;
    }
    case "rose": k.box(x, 0, z, w, 0.22, d, "#a39a90"); for (let i = 0; i < 9; i++) k.ball(p.x0 + 0.2 + k.rnd() * (w - 0.4), 0.32 + k.rnd() * 0.12, p.z0 + 0.2 + k.rnd() * (d - 0.4), 0.17, 0.15, 0.17, i % 2 ? "#c8404a" : LEAF[i % 4], 1); break;
    case "viewer": k.cyl(x, 0, z, 0.24, 0.18, 0.2, DARK, 10); person(k, x, z, 0.8); k.cyl(x, 0.98, z, 0.15, 0.2, 0.5, "#4f7f9a", 10, { rx: Math.PI / 2 }); k.cyl(x, 0.98, z + 0.25, 0.14, 0.14, 0.03, "#a8d8e8", 10, { rx: Math.PI / 2, glow: true }); break;
    case "brake": k.box(x, 0, z, w, 0.18, d, "#d9a441"); k.box(x, 0.18, z, w - 0.2, 0.75, d - 0.16, "#8a2f2c"); k.box(x, 0.4, p.z1 - 0.07, 0.5, 0.3, 0.04, CREAM, { ch: 0 }); k.box(x + 0.22, 0.85, z, 0.07, 0.5, 0.07, STEEL, { rz: -0.4 }); k.ball(x + 0.32, 1.36, z, 0.09, 0.09, 0.09, "#e2662e"); k.cyl(x - 0.2, 0.93, z, 0.1, 0.1, 0.16, "#ff5a3a", 8, { glow: true }); k.sign(x, 0.56, p.z1 - 0.04, 0.5, 0.26, label(k, "BRAKE", 0.5, 0.26, "#efe2c6", "#8a2f2c")); break;
    case "news": k.box(x, 0, z, w, 0.75, d, "#3f6a58"); k.box(x, 0.75, z + 0.1, w - 0.1, 0.1, d - 0.2, WOOD); for (let i = 0; i < 6; i++) k.box(p.x0 + 0.22 + i * 0.29, 0.85, z + 0.15, 0.24, 0.05, 0.32, ["#efe2c6", "#e07a8b", "#8fb4cc"][i % 3], { rx: 0.2, ch: 0 }); k.box(x, 0.75, p.z0 + 0.1, w, 0.55, 0.12, "#3f6a58"); awning(k, x, 1.34, z - 0.1, w + 0.1, "#efe2c6", "#3f6a58", 0.6); k.sign(x, 0.4, p.z1 + 0.02, 1.7, 0.34, label(k, "THE DAILY PECK", 1.7, 0.34, "#efe2c6", DARK)); break;
    case "bikes": k.box(x, 0.02, z, w, 0.05, 0.1, STEEL); for (let i = 0; i < 4; i++) { const X = p.x0 + 0.25 + i * 0.5, c = ["#e07a3a", "#5fa0b8", "#e0c04a", "#c8553d"][i]; for (const o of [-0.22, 0.22]) k.torus(X, 0.24, z + o, 0.2, 0.03, "#2a2833", 12, { ry: Math.PI / 2 }); k.box(X, 0.42, z, 0.05, 0.05, 0.42, c, { ch: 0 }); k.box(X, 0.25, z + 0.06, 0.05, 0.05, 0.36, c, { rx: 0.8, ch: 0 }); k.box(X, 0.4, z + 0.2, 0.05, 0.3, 0.05, c, { ch: 0 }); k.box(X, 0.68, z + 0.22, 0.34, 0.04, 0.05, DARK, { ch: 0 }); k.box(X, 0.56, z - 0.16, 0.12, 0.05, 0.2, DARK, { ch: 0 }); } break;
    case "planter": k.box(x, 0, z, w, 0.38, d, "#8a7f86"); k.box(x, 0.38, z, w - 0.16, 0.02, d - 0.16, "#4a3a30", { ch: 0 }); for (let i = 0; i < 9; i++) k.ball(p.x0 + 0.25 + k.rnd() * (w - 0.5), 0.52 + k.rnd() * 0.2, p.z0 + 0.22 + k.rnd() * (d - 0.44), 0.2, 0.2, 0.2, i % 3 ? LEAF[i % 4] : "#e8a04a", 1); break;
    case "lamp": k.cyl(x, 0, z, 0.17, 0.12, 0.2, DARK, 8); k.cyl(x, 0.2, z, 0.05, 0.04, 1.7, "#3f4a52", 6); k.box(x, 1.88, z, 0.7, 0.05, 0.05, "#3f4a52", { ch: 0 }); for (const s of [-0.3, 0.3]) { k.ball(x + s, 2.02, z, 0.12, 0.13, 0.12, "#ffdf9a", 1, { glow: true }); k.cyl(x + s, 2.12, z, 0.12, 0.02, 0.08, "#3f4a52", 8); } break;
    case "bench": k.box(x, 0.3, z + 0.05, w, 0.07, d - 0.2, "#b98a58"); k.box(x, 0.42, p.z0 + 0.1, w, 0.28, 0.06, "#b98a58", { rx: -0.15 }); for (const s of [-0.7, 0.7]) k.box(x + s * (w / 1.8), 0, z, 0.1, 0.32, d - 0.1, DARK); break;
    case "ladies": ladies(k, p); break;
    case "picnic": k.box(x, 0.56, z, w, 0.08, 0.72, "#b98a58"); for (const s of [-0.58, 0.58]) k.box(x, 0.3, z + s, w, 0.07, 0.28, "#b98a58"); for (const s of [-0.6, 0.6]) k.box(x + s, 0, z, 0.1, 0.56, 1.1, WOOD); k.cyl(x - 0.3, 0.64, z, 0.2, 0.24, 0.07, "#c8553d", 10); k.box(x + 0.4, 0.64, z, 0.36, 0.2, 0.26, "#e0b05a"); break;
    case "tree": k.cyl(x, 0, z, 0.4, 0.4, 0.12, "#6b5a4a", 10); tree(k, x, z, 1.05); break;
    case "stone": k.box(x, 0, z, w, 0.5, d, "#8f8790"); k.box(x, 0.5, z, w + 0.08, 0.08, d + 0.08, "#aaa2a6"); break;
    case "slide": k.box(p.x0 + 0.2, 0, z, 0.36, 0.9, 0.6, "#5fa0b8"); k.box(x + 0.15, 0.42, z, 1.15, 0.06, 0.42, "#e8b84a", { rz: -0.72 }); for (const s of [-0.24, 0.24]) k.box(x + 0.15, 0.48, z + s, 1.15, 0.12, 0.05, "#c8553d", { rz: -0.72, ch: 0 }); break;
    case "hill": k.push(0, 0, 0); hill(k, x); k.pop(); break;
    case "hillLow": break; // drawn with the hill
    case "flowerCart": k.box(x, 0.3, z, w, 0.3, d, "#4f7f6a"); for (const s of [-0.5, 0.5]) for (const q of [-0.4, 0.4]) k.cyl(x + q, 0.22, z + s, 0.22, 0.22, 0.07, WOOD, 10, { rz: Math.PI / 2 }); for (let i = 0; i < 12; i++) k.ball(x + (i % 2 ? 0.2 : -0.2), 0.74 + k.rnd() * 0.1, p.z0 + 0.2 + i * 0.13, 0.17, 0.16, 0.16, i % 4 === 3 ? LEAF[1] : BLOOM[(i * 5) % 6], 1); break;
    case "officeBack": {
      k.box(x, 0, z - 0.1, w, 1.9, d - 0.2, "#a85f45"); k.box(x, 1.9, z, w + 0.1, 0.12, d + 0.06, "#d9b98a"); k.box(x, 0, p.z1 - 0.12, w, 1.9, 0.24, "#8f4c38");
      if (!k.low) for (let i = 0; i < 26; i++) k.box(p.x0 + 0.3 + k.rnd() * (w - 0.6), 0.2 + Math.floor(k.rnd() * 12) * 0.14, p.z1 + 0.005, 0.26, 0.1, 0.02, i % 2 ? "#b8705a" : "#7e4433", { ch: 0 });
      k.box(x - 1.9, 2.02, z - 0.2, 1.3, 0.3, 0.9, "#c4bfbd"); k.box(x - 1.9, 2.32, z - 0.2, 1.1, 0.03, 0.7, "#a8d8e8", { glow: true, ch: 0 }); k.box(x + 1.8, 2.02, z - 0.2, 1.4, 0.18, 0.9, WOOD); for (let i = 0; i < 6; i++) k.ball(x + 1.3 + i * 0.2, 2.3, z - 0.3 + (i % 2) * 0.3, 0.18, 0.16, 0.18, LEAF[i % 4]);
      // The sign: a navy board with a cream frame and bulbs.
      k.box(x, 0.98, p.z1 + 0.06, 5.5, 1.3, 0.1, "#d9b36a"); k.sign(x, 1.63, p.z1 + 0.125, 5.34, 1.14, label(k, "Bluejay", 5.34, 1.14, "#1f4e8c", "#fff3d6", { bulbs: true })); break;
    }
    case "coffeeBar": k.box(x, 0, z, w, 0.74, d, "#6b4a35"); k.box(x, 0.74, z, w + 0.08, 0.08, d + 0.08, "#e8dcc0"); for (let i = 0; i < 6; i++) k.box(p.x0 + 0.38 + i * 0.71, 0.12, p.z1 + 0.005, 0.56, 0.5, 0.03, "#85603f", { ch: 0 }); k.box(x - 0.9, 0.82, z - 0.1, 0.9, 0.44, 0.5, "#c4c8cc"); k.box(x - 0.9, 0.86, z + 0.16, 0.7, 0.16, 0.04, DARK, { ch: 0 }); k.box(x - 0.9, 1.26, z - 0.1, 0.94, 0.05, 0.54, "#c8553d"); for (const o of [-1.1, -0.9, -0.7]) k.cyl(x + o, 1.31, z - 0.1, 0.06, 0.07, 0.1, CREAM, 8); k.cyl(x + 0.1, 0.82, z, 0.12, 0.1, 0.3, "#5a3a2a", 10); for (let i = 0; i < 4; i++) k.cyl(x + 0.5 + i * 0.22, 0.82, z + 0.12 * (i % 2), 0.065, 0.075, 0.12, ["#2f6fb0", "#e8dcc0", "#c8553d", "#e0b04a"][i], 8); k.cyl(x + 1.6, 0.82, z, 0.2, 0.2, 0.05, "#d9b36a", 12); for (const o of [-0.07, 0.08]) k.torus(x + 1.6 + o, 0.92, z + o, 0.08, 0.035, "#b5733a", 8, { rx: Math.PI / 2 }); break;
    case "rack": k.box(x, 0, z, w, 1.35, d, "#2d3142"); for (let i = 0; i < 6; i++) { k.box(x, 0.12 + i * 0.2, p.z1 + 0.005, w - 0.2, 0.15, 0.03, "#444a60", { ch: 0 }); for (let j = 0; j < 5; j++) k.box(p.x0 + 0.25 + j * 0.13 + (i % 2) * 0.4, 0.17 + i * 0.2, p.z1 + 0.03, 0.05, 0.05, 0.02, ["#6fe0a0", "#6fc0ff", "#ffc060"][(i + j) % 3], { glow: true, ch: 0 }); } break;
    case "desks": {
      k.box(x, 0.56, z, w, 0.08, d - 0.62, "#c99a66"); for (const s of [-1, 1]) for (const q of [-1, 1]) k.box(x + s * (w / 2 - 0.1), 0, z + q * (d / 2 - 0.42), 0.1, 0.56, 0.1, CREAM);
      const n = Math.round(w / 1.1); for (let i = 0; i < n; i++) { const X = p.x0 + (i + 0.5) * (w / n); for (const s of [-1, 1]) { k.box(X, 0.66, z + s * 0.16, 0.62, 0.4, 0.05, "#2d3142", { ch: 0.02 }); k.box(X, 0.64, z + s * 0.16, 0.1, 0.1, 0.16, "#2d3142", { ch: 0 }); k.box(X, 0.64, z + s * 0.42, 0.4, 0.03, 0.14, "#e8e2d6", { ch: 0 }); k.push(X, 0, p.z0 + (s < 0 ? 0.18 : d - 0.18)); k.cyl(0, 0, 0, 0.17, 0.17, 0.04, DARK, 8); k.cyl(0, 0, 0, 0.04, 0.04, 0.34, STEEL, 6); k.box(0, 0.32, 0, 0.36, 0.09, 0.34, ["#d98f4a", "#5f8fa8", "#7fa06a"][i % 3]); k.pop(); }
        k.sign(X, 0.86, z + 0.19, 0.56, 0.34, k.atlas!.add(0.56, 0.34, (g, W, H) => { g.fillStyle = "#16263a"; g.fillRect(0, 0, W, H); const c = ["#7fd0ff", "#ffc773", "#8fe0a8", "#e8e2d6"]; for (let r = 0; r < 7; r++) { g.fillStyle = c[(r * 3 + i) % 4]; g.fillRect(0.04 + (r % 3) * 0.03, 0.03 + r * 0.042, 0.1 + ((r * 37 + i * 11) % 30) / 100, 0.02); } })); k.cyl(X + 0.38, 0.64, z + 0.36, 0.045, 0.05, 0.1, "#c8553d", 7); }
      k.box(x, 0.65, z, w - 0.1, 0.2, 0.03, "#7fa06a", { ch: 0 }); break;
    }
    case "couch": k.box(x, 0.1, z, w, 0.3, d, "#d98a3a"); k.box(x, 0.4, p.z1 - 0.13, w, 0.36, 0.26, "#c9782e"); for (const s of [-1, 1]) k.box(x + s * (w / 2 - 0.13), 0.1, z, 0.26, 0.5, d, "#c9782e"); for (const o of [-0.8, 0, 0.8]) k.box(x + o, 0.38, z - 0.1, 0.76, 0.12, 0.6, "#e89c4e"); k.box(x - 0.9, 0.48, z + 0.1, 0.34, 0.3, 0.12, "#2f6fb0", { rx: -0.3, rz: 0.2 }); k.box(x + 0.95, 0.48, z + 0.1, 0.34, 0.3, 0.12, CREAM, { rx: -0.3 }); break;
    case "coffeeTable": k.box(x, 0.28, z, w, 0.08, d, "#85603f"); for (const s of [-0.55, 0.55]) k.box(x + s, 0, z, 0.08, 0.28, d - 0.2, WOOD); k.box(x - 0.2, 0.36, z, 0.4, 0.03, 0.28, "#5fa0b8", { ry: 0.3 }); k.cyl(x + 0.35, 0.36, z, 0.05, 0.06, 0.1, CREAM, 8); break;
    case "beanbag": k.ball(x, 0.24, z, 0.46, 0.28, 0.45, "#5f7fb8", 2); k.ball(x, 0.42, z + 0.14, 0.34, 0.24, 0.26, "#6d8cc4", 2); break;
    case "officePlant": k.cyl(x, 0, z, 0.22, 0.3, 0.42, CREAM, 10); for (let i = 0; i < 8; i++) { const a = i * 0.785; k.box(x + Math.sin(a) * 0.2, 0.44, z + Math.cos(a) * 0.2, 0.17, 0.72, 0.04, LEAF[i % 4], { ry: a, rx: 0.35 }); } break;
    case "bell": k.cyl(x, 0, z, 0.45, 0.4, 0.2, "#6b4a35", 12); for (const s of [-0.36, 0.36]) k.box(x + s, 0.2, z, 0.1, 1, 0.14, "#8b6142"); k.box(x, 1.18, z, 0.92, 0.12, 0.2, "#a27a52"); k.cyl(x, 0.5, z, 0.3, 0.14, 0.46, "#e0ac42", 14); k.cyl(x, 0.45, z, 0.33, 0.31, 0.07, "#f0c04e", 14); k.dome(x, 0.96, z, 0.14, 0.12, "#e0ac42", 12); k.ball(x, 0.42, z, 0.08, 0.08, 0.08, "#8a6420"); break;
    case "gatePost": k.box(x, 0, z, 0.7, 0.5, 0.7, "#b9b0a4"); k.cyl(x, 0.5, z, 0.2, 0.19, 1.7, "#b3382f", 10); k.cyl(x, 0.55, z, 0.24, 0.24, 0.1, "#d9b36a", 10); break;
    case "shopTea": shop(k, p, "OOLONG TIME", "#7a4a44", "#2f6a54"); break;
    case "shopCookie": shop(k, p, "GOOD FORTUNE CO", "#8a5a3c", "#2f6a54"); break;
    case "teaStall": k.box(x, 0, z, w, 0.66, d, "#9a3a32"); k.box(x, 0.66, z, w + 0.08, 0.08, d + 0.06, "#d9b36a"); for (let i = 0; i < 5; i++) { k.cyl(p.x0 + 0.25 + i * 0.4, 0.74, z - 0.12, 0.13, 0.13, 0.26, ["#3f7a62", "#c8a24e", "#7a3b2f", "#4f6f9a", "#a8783f"][i], 8); k.cyl(p.x0 + 0.25 + i * 0.4, 1, z - 0.12, 0.14, 0.14, 0.05, DARK, 8); } k.ball(x + 0.1, 0.86, z + 0.24, 0.14, 0.11, 0.14, CREAM, 2); k.sign(x, 0.36, p.z1 + 0.02, 1.5, 0.36, label(k, "TEA, NO REFILLS", 1.5, 0.36, "#2b2030", "#f4c95e")); break;
    case "crates": crate(k, x, 0, z - 0.35, 0.8, 0.6, ["#e07a3a"]); crate(k, x, 0, z + 0.35, 0.8, 0.6, ["#8fae4a", "#5f8f4e"]); crate(k, x, 0.25, z - 0.3, 0.7, 0.55, ["#f0a63a", "#e07a3a"]); break;
    case "dumplings": k.box(x, 0, z, w, 0.5, d, "#7a4a35"); for (const s of [-0.38, 0.38]) for (let i = 0; i < 2; i++) { k.cyl(x + s, 0.5 + i * 0.15, z, 0.32, 0.32, 0.14, "#d0a468", 14); if (i) for (let j = 0; j < 4; j++) k.ball(x + s + Math.sin(j * 1.57) * 0.13, 0.82, z + Math.cos(j * 1.57) * 0.13, 0.09, 0.07, 0.09, "#fbf4e4", 1); } break;
    case "pyramid": {
      const n = 15, H = 5.6, c = "#e6e1d6"; k.box(x, 0, z, w, 0.22, d, "#8a949a"); const W0 = w - 0.3, D0 = d - 0.3;
      for (let i = 0; i < n; i++) { const f = 1 - i / (n + 0.6), y = 0.95 + (i * (H - 0.95)) / n, h = (H - 0.95) / n; k.box(x, y, z, W0 * f, h * 0.62, D0 * f, c, { ch: i % 2 ? 0 : 0.03 }); k.box(x, y + h * 0.62, z, W0 * f - 0.14, h * 0.4, D0 * f - 0.14, i % 4 === 1 || i > 12 ? "#ffd58c" : "#a9b8c8", { glow: true, ch: 0 }); }
      // The base stands on crossed legs, with the lit doors behind them.
      k.box(x, 0.2, z, W0 - 0.7, 0.78, D0 - 0.7, "#5a7078"); k.box(x, 0.22, p.z1 - 0.48, 2.6, 0.66, 0.06, WARM, { glow: true, ch: 0 }); for (let i = -2; i <= 2; i++) k.box(x + i * 0.52, 0.22, p.z1 - 0.44, 0.06, 0.66, 0.06, "#5a7078", { ch: 0 });
      for (let i = 0; i < 6; i++) { const X = x - W0 / 2 + 0.5 + i * ((W0 - 1) / 5); for (const s of [-1, 1]) k.box(X, 0.2, p.z1 - 0.26, 0.11, 0.86, 0.13, c, { rz: s * 0.5, ch: 0 }); }
      for (const s of [-1, 1]) k.box(x + s * 0.72, 3.2, z - 0.1, 0.36, 1.7, 0.7, c); k.cyl(x, H - 0.12, z, 0.26, 0.02, 0.9, c, 4, { ry: Math.PI / 4, flat: true }); k.ball(x, H + 0.8, z, 0.08, 0.08, 0.08, "#fff0c0", 1, { glow: true }); break;
    }
    case "reception": k.box(x, 0, z, w, 0.78, d, "#3f5f68"); k.box(x, 0.78, z, w + 0.14, 0.08, d + 0.14, "#93a8a8"); k.box(x, 0.86, z - 0.3, w - 0.2, 0.1, 0.22, "#3f5f68"); k.box(x + 0.3, 0.86, z + 0.16, 0.5, 0.02, 0.34, CREAM, { ch: 0, ry: 0.2 }); k.box(x, 0.1, p.z1 + 0.01, w - 0.3, 0.05, 0.03, "#a8e0dc", { glow: true, ch: 0 }); k.sign(x, 0.46, p.z1 + 0.02, 2.4, 0.42, label(k, "FLOOR 48: NO PIGEONS", 2.4, 0.42, "#3f5f68", "#eef0ea")); k.box(x - 1.2, 0.86, z, 0.5, 0.32, 0.06, DARK); k.cyl(x + 1.4, 0.86, z, 0.1, 0.13, 0.2, CREAM, 8); k.ball(x + 1.4, 1.16, z, 0.16, 0.14, 0.16, "#e07a8b", 1); break;
    case "redwood": k.box(x, 0, z, w, 0.36, d, "#d6d2c6"); k.box(x, 0.36, z, w - 0.18, 0.02, d - 0.18, "#4a3a30", { ch: 0 }); k.cyl(x, 0.36, z, 0.12, 0.09, 0.4, "#8a4f38", 7); for (let i = 0; i < 4; i++) k.cyl(x, 0.6 + i * 0.36, z, 0.55 - i * 0.11, 0.1, 0.6, LEAF[(i + 2) % 4], 8, { flat: true, ry: i }); break;
    case "busStop": k.box(x, 0, z, w, 0.06, d, "#6b6474"); k.box(x, 0.3, z, w - 0.5, 0.07, 0.36, "#b98a58"); k.box(x, 0.1, p.z0 + 0.06, w, 0.95, 0.06, "#6d8a90"); k.box(x, 0.2, p.z0 + 0.1, w - 0.2, 0.7, 0.03, "#8fc0c8", { glow: true, ch: 0 }); k.box(x, 1.05, p.z0 + 0.16, w + 0.2, 0.08, 0.42, "#c8402a"); for (const s of [-1, 1]) k.box(x + s * (w / 2 - 0.05), 0, p.z0 + 0.1, 0.08, 1.08, 0.08, DARK); k.sign(x, 0.55, p.z0 + 0.125, 1.5, 0.3, label(k, "BUS: LATER", 1.5, 0.3, "#8a2f2c", CREAM)); break;
    case "wheels": k.box(x, 0, p.z0 + 0.12, w, 0.5, 0.24, "#6b5a50"); k.box(x, 0, p.z1 - 0.12, w, 0.36, 0.24, "#6b5a50"); k.box(p.x0 + 0.12, 0, z, 0.24, 0.42, d, "#6b5a50"); k.box(p.x1 - 0.12, 0, z, 0.24, 0.42, d, "#6b5a50"); k.box(x, 0.02, z, w - 0.4, 0.03, d - 0.4, "#25232e", { ch: 0 }); for (const X of [x - 1.7, x + 1.7]) for (const s of [-0.42, 0.42]) k.box(X, 0, z + s, 0.24, 0.72, 0.16, "#4f7a68"); k.box(x, 1.22, z, 3.4, 0.05, 0.05, "#c4bfbd", { ch: 0 }); k.sign(x, 0.19, p.z1 + 0.01, 2.6, 0.28, label(k, "KEEP TAIL FEATHERS CLEAR", 2.6, 0.28, "#d9a441", DARK)); break;
    case "parkedCar": k.push(x, 0, z + 0.2, 0, 1.35); cableCar(k, "42"); k.pop(); break;
    case "workbench": k.box(x, 0.6, z, w, 0.1, d, "#a27a52"); for (const s of [-1, 1]) k.box(x + s * (w / 2 - 0.2), 0, z, 0.2, 0.6, d - 0.2, WOOD); k.box(x - 1.2, 0.7, z, 0.6, 0.26, 0.36, "#c8402a"); k.cyl(x + 0.2, 0.7, z, 0.2, 0.2, 0.1, STEEL, 10); k.box(x + 1.1, 0.7, z, 0.7, 0.05, 0.12, STEEL, { ry: 0.4 }); k.box(x + 0.8, 0.7, z + 0.2, 0.08, 0.07, 0.4, "#e0b04a", { ry: 0.8 }); break;
    case "gears": k.box(x, 0, z, w, 0.24, d, "#a27a52"); k.torus(x - 0.25, 0.38, z, 0.48, 0.13, "#8a7a5e", 12, { rx: Math.PI / 2 }); k.torus(x + 0.36, 0.42, z + 0.2, 0.34, 0.1, STEEL, 12, { rx: Math.PI / 2 }); k.torus(x + 0.1, 0.62, z - 0.2, 0.4, 0.11, "#b98a4a", 12, { rx: Math.PI / 2 - 0.2 }); break;
    case "boiler": k.box(x, 0, z, w, 0.16, d, "#6b5a50"); k.cyl(x, 0.16, z, 0.72, 0.72, 0.85, "#4f7a68", 14); k.dome(x, 1.01, z, 0.72, 0.34, "#5d8a78", 14); for (const y of [0.3, 0.8]) k.cyl(x, y, z, 0.75, 0.75, 0.07, "#d9b36a", 14); k.cyl(x, 0.52, z + 0.7, 0.22, 0.22, 0.08, "#ff9a4a", 10, { rx: Math.PI / 2, glow: true }); break;
    case "theater": {
      const c = "#c98a5a", t = "#f4dfb4"; k.box(x, 0, z - 0.3, w, 2.3, d - 0.6, "#8a5348"); k.box(x, 0, p.z1 - 0.5, w, 3.1, 0.6, c); k.poly(x, 3.1, p.z1 - 0.5, [[-1.9, 0], [1.9, 0], [1.5, 0.4], [0.8, 0.55], [0, 0.95], [-0.8, 0.55], [-1.5, 0.4]], 0.5, c); k.box(x, 3.05, p.z1 - 0.46, w + 0.1, 0.1, 0.66, t); for (const s of [-1, 1]) for (const o of [2.15, 3.2]) { k.box(x + s * o, 1.6, p.z1 - 0.2, 0.2, 1.45, 0.14, t); k.cyl(x + s * o, 3.15, p.z1 - 0.4, 0.16, 0.02, 0.5, t, 6); }
      k.box(x - 1.5, 2.3, z - 0.8, 1.2, 0.4, 0.9, "#7f7a86"); k.box(x + 1.4, 2.3, z - 0.6, 1, 0.3, 1, "#7f7a86");
      // Doors, posters and the ticket window.
      for (const o of [-1.35, -0.45, 0.45, 1.35]) { k.box(x + o, 0, p.z1 - 0.17, 0.8, 1.2, 0.06, "#7a2f2c", { ch: 0 }); k.box(x + o, 0.2, p.z1 - 0.13, 0.56, 0.85, 0.04, WARM, { glow: true, ch: 0 }); }
      for (const s of [-1, 1]) { k.box(x + s * 2.7, 0.3, p.z1 - 0.16, 0.9, 1.05, 0.06, "#d9b36a", { ch: 0 }); k.sign(x + s * 2.7, 0.83, p.z1 - 0.12, 0.78, 0.94, k.atlas!.add(0.78, 0.94, (g, W, H) => { g.fillStyle = s > 0 ? "#2f5d73" : "#8a3a4a"; g.fillRect(0, 0, W, H); g.fillStyle = "#ffd98a"; g.beginPath(); g.arc(W / 2, H * 0.42, 0.24, 0, 7); g.fill(); g.fillStyle = "#23202e"; g.beginPath(); g.ellipse(W / 2, H * 0.5, 0.16, 0.2, 0, 0, 7); g.fill(); g.beginPath(); g.arc(W / 2 + 0.05, H * 0.28, 0.1, 0, 7); g.fill(); g.save(); g.translate(W / 2, H * 0.88); g.scale(0.0012, 0.0012); g.font = `800 100px ${FONT}`; g.textAlign = "center"; g.fillStyle = "#fff3d6"; g.fillText(s > 0 ? "BEAK 2" : "COO-DUNIT", 0, 0); g.restore(); })); }
      k.box(x, 1.36, p.z1 - 0.02, 4.4, 0.72, 0.5, "#a83a34"); k.sign(x, 1.72, p.z1 + 0.24, 4.2, 0.62, label(k, "TONIGHT: BIRDS ON FILM", 4.2, 0.62, "#fff0cf", "#7a2020", { bulbs: true })); for (let i = 0; i < 22; i++) k.ball(x - 2.1 + i * 0.2, 1.33, p.z1 + 0.2, 0.04, 0.04, 0.04, "#ffe2a0", 0, { glow: true });
      k.box(x, 2.16, p.z1 - 0.12, 2.9, 0.72, 0.12, "#2b3550"); k.sign(x, 2.52, p.z1 - 0.05, 2.76, 0.6, label(k, "MISSION", 2.76, 0.6, "#2b3550", "#ffcf6a", { edge: "#e07a5f" })); break;
    }
    case "grill": k.box(x, 0, z, w, 0.7, d, "#d9a441"); k.box(x, 0.7, z, w + 0.08, 0.08, d + 0.06, "#eef0ea"); for (let i = 0; i < 8; i++) k.box(p.x0 + 0.22 + i * 0.41, 0.1, p.z1 + 0.005, 0.3, 0.12, 0.03, ["#c8553d", "#3f8f8a"][i % 2], { ch: 0 }); k.box(x - 1.1, 0.78, z, 0.8, 0.1, 0.6, DARK); for (const o of [-1.3, -1.05, -0.85]) k.cyl(x + o, 0.88, z, 0.1, 0.1, 0.03, "#e8cf9a", 10); for (let i = 0; i < 4; i++) k.cyl(x - 0.3 + i * 0.26, 0.78, z + 0.15, 0.1, 0.12, 0.09, ["#c8402a", "#6f9a4a", "#e8e2d6", "#e07a3a"][i], 9);
      k.push(x + 1.15, 1.02, z, 0.35); k.cyl(0.2, 0, 0, 0.19, 0.19, 0.75, "#ecd6a4", 12, { rz: Math.PI / 2 }); k.cyl(-0.16, 0, 0, 0.23, 0.23, 0.55, "#cfd3da", 12, { rz: Math.PI / 2 }); k.ball(0.57, 0, 0, 0.09, 0.17, 0.17, "#6f9a4a"); k.pop(); k.sign(x, 0.44, p.z1 + 0.02, 2.3, 0.4, label(k, "BURRITOS THE SIZE OF YOU", 2.3, 0.4, "#c8402a", "#fff0cf")); break;
    case "cafeTable": k.cyl(x, 0, z, 0.2, 0.2, 0.04, DARK, 10); k.cyl(x, 0, z, 0.04, 0.04, 0.56, DARK, 6); k.cyl(x, 0.56, z, 0.36, 0.36, 0.06, "#e8b84a", 14); for (const [a, b] of [[-0.36, 0.3], [0.36, -0.3]]) { k.cyl(x + a, 0, z + b, 0.1, 0.13, 0.34, "#c8553d", 8); k.cyl(x + a, 0.34, z + b, 0.15, 0.15, 0.05, "#e07a5f", 8); } k.cyl(x + 0.1, 0.62, z, 0.09, 0.07, 0.05, "#c8402a", 8); break;
    case "mural": {
      k.box(x, 0, z - 0.1, w, 2.1, d - 0.2, "#7a6a78"); k.box(x, 0, p.z1 - 0.2, w, 2.7, 0.36, "#a89a94"); k.box(x, 2.7, p.z1 - 0.2, w + 0.1, 0.1, 0.46, CREAM); k.sign(x, 1.38, p.z1 + 0.01, w - 0.2, 2.5, k.atlas!.add(w - 0.2, 2.5, (g, W, H) => paintMural(g, W, H, 0), 110));
      k.cyl(x - 1.6, 2.1, z, 0.42, 0.42, 0.55, "#a0765a", 10); k.cyl(x - 1.6, 2.65, z, 0.46, 0.02, 0.3, "#6b4a3a", 10); k.box(x + 1.3, 2.1, z - 0.2, 1.5, 0.36, 1, "#8f8790"); break;
    }
    case "muralLow": k.box(x, 0, z, w, 1.3, d, "#8a6a78"); k.box(x, 1.3, z, w + 0.1, 0.1, d + 0.1, "#6f5a6c"); k.sign(x, 0.66, p.z1 + 0.01, w - 0.1, 1.24, k.atlas!.add(w - 0.1, 1.24, (g, W, H) => paintMural(g, W, H, 1), 100)); for (let i = 0; i < 4; i++) { k.box(p.x0 + 0.8 + i * 1.3, 1.4, z - 0.1, 0.9, 0.2, 0.9, WOOD); for (let j = 0; j < 4; j++) k.ball(p.x0 + 0.55 + i * 1.3 + (j % 2) * 0.45, 1.68, z - 0.3 + (j > 1 ? 0.42 : 0), 0.22, 0.18, 0.22, j % 3 ? LEAF[(i + j) % 4] : "#e8a04a"); } break;
    case "dumpster": k.box(x, 0.08, z, w, 0.75, d, "#4f7a5a"); k.box(x, 0.83, z, w + 0.08, 0.08, d + 0.08, "#3f6248"); k.ball(x - 0.4, 0.95, z, 0.3, 0.2, 0.28, DARK); k.ball(x + 0.3, 0.98, z - 0.1, 0.34, 0.24, 0.3, "#3a3846"); break;
    case "tacoCart": k.box(x, 0.24, z, w, 0.5, d, "#e07a5f"); k.box(x, 0.74, z, w + 0.06, 0.07, d + 0.06, "#b9c4c4"); for (const s of [-0.6, 0.6]) k.cyl(x + s, 0.24, p.z1 - 0.06, 0.24, 0.24, 0.08, DARK, 12, { rx: Math.PI / 2 }); for (let i = 0; i < 4; i++) k.cyl(x - 0.7 + i * 0.3, 0.81, z, 0.1, 0.1, 0.12, ["#f0d58a", "#c8402a", "#6f9a4a", "#efe2c6"][i], 8); k.cyl(x + 0.6, 0.8, z - 0.2, 0.025, 0.025, 0.75, CREAM, 5); for (let i = 0; i < 8; i++) { const a = i * 0.785; k.push(x + 0.6, 1.42, z - 0.2, a); k.box(0, 0, 0.32, 0.42, 0.03, 0.62, i % 2 ? CREAM : "#3f8f8a", { rx: 0.35, ch: 0 }); k.pop(); } break;
    case "stuckCar": k.box(x, 0.18, z, w, 0.34, d, "#5fa0b8", { ch: 0.1 }); k.box(x - 0.1, 0.5, z, w * 0.56, 0.34, d - 0.14, "#e8f0ea", { ch: 0.1 }); k.box(x - 0.1, 0.55, z + d / 2 - 0.05, w * 0.46, 0.22, 0.03, "#ffd58c", { glow: true, ch: 0 }); k.box(x - 0.1, 0.84, z, w * 0.5, 0.06, d - 0.24, "#5fa0b8"); for (const s of [-0.6, 0.6]) k.cyl(x + s, 0.2, p.z1 - 0.04, 0.2, 0.2, 0.1, DARK, 10, { rx: Math.PI / 2 }); k.box(x + 1, 0.3, z, 0.04, 0.12, 0.7, "#fff0c0", { glow: true, ch: 0 }); k.box(x - 0.2, 0.9, z, 0.7, 0.18, 0.4, "#b98a58"); break;
    default: throw new Error(`sf: no drawing for ${p.k}`);
  }
}
