import * as THREE from "three";
import type { Rect } from "./ny-kit";

// Every sign, poster and soft shape is drawn here on canvases. All names are invented.
type Ctx = CanvasRenderingContext2D;
type Draw = (c: Ctx, w: number, h: number) => void;
const BLACK = "'Arial Black', Impact, sans-serif", SERIF = "Georgia, 'Times New Roman', serif", SCRIPT = "'Brush Script MT', 'Snell Roundhand', cursive";

const fill = (c: Ctx, w: number, h: number, a: string, b = a) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, a); g.addColorStop(1, b);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
};
const text = (c: Ctx, s: string, x: number, y: number, max: number, size: number, color: string, font = BLACK, style = "") => {
  c.font = `${style} ${size}px ${font}`;
  const m = c.measureText(s).width;
  if (m > max) c.font = `${style} ${(size * max) / m}px ${font}`;
  c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = color; c.fillText(s, x, y);
};
const neon = (c: Ctx, s: string, x: number, y: number, max: number, size: number, color: string, font = SCRIPT) => {
  c.save(); c.shadowColor = color; c.shadowBlur = size * 0.35;
  text(c, s, x, y, max, size, color, font); text(c, s, x, y, max, size, color, font);
  c.shadowBlur = 0; c.globalAlpha = 0.75; text(c, s, x, y, max, size, "#fffdf4", font); c.restore();
  c.save(); c.lineWidth = size * 0.05; c.strokeStyle = color; c.font = c.font; c.restore();
};
const frame = (c: Ctx, w: number, h: number, color: string, t: number) => { c.strokeStyle = color; c.lineWidth = t; c.strokeRect(t / 2, t / 2, w - t, h - t); };
const disc = (c: Ctx, x: number, y: number, rx: number, ry: number, color: string, a = 0) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); };
const plain = (s: string, bg: string, fg: string, font = BLACK, style = ""): Draw => (c, w, h) => { fill(c, w, h, bg); text(c, s, w / 2, h * 0.54, w * 0.88, h * 0.66, fg, font, style); };

function bird(c: Ctx, x: number, y: number, r: number, body: string, acc: string, wink = false) {
  c.fillStyle = body; c.beginPath(); c.moveTo(x - r * 0.8, y); c.lineTo(x - r * 1.75, y + r * 0.15); c.lineTo(x - r * 0.6, y + r * 0.7); c.fill();
  disc(c, x, y + r * 0.35, r, r * 0.8, body); disc(c, x + r * 0.42, y - r * 0.5, r * 0.55, r * 0.55, body);
  disc(c, x + r * 0.35, y - r * 0.05, r * 0.52, r * 0.2, acc); disc(c, x - r * 0.25, y + r * 0.35, r * 0.6, r * 0.36, "rgba(0,0,0,.22)", 0.3);
  c.fillStyle = "#ffb53d"; c.beginPath(); c.moveTo(x + r * 0.9, y - r * 0.65); c.lineTo(x + r * 1.4, y - r * 0.4); c.lineTo(x + r * 0.88, y - r * 0.3); c.fill();
  if (wink) { c.strokeStyle = "#1b1a2a"; c.lineWidth = r * 0.09; c.beginPath(); c.arc(x + r * 0.55, y - r * 0.55, r * 0.14, 3.4, 6); c.stroke(); }
  else { disc(c, x + r * 0.55, y - r * 0.58, r * 0.17, r * 0.17, "#fff"); disc(c, x + r * 0.6, y - r * 0.58, r * 0.09, r * 0.09, "#14131f"); }
}
const rays = (c: Ctx, x: number, y: number, r: number, color: string, n = 16) => {
  c.fillStyle = color;
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = a + 3.14 / n; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); c.fill(); }
};

const SIGNS: Record<string, [number, number, Draw]> = {
  coo: [620, 380, (c, w, h) => { fill(c, w, h, "#ff2f7d", "#7a1cc4"); rays(c, w * 0.3, h * 0.55, 600, "rgba(255,214,90,.28)"); bird(c, w * 0.26, h * 0.52, 98, "#ffe9c9", "#25d0c6", true); text(c, "COO!", w * 0.7, h * 0.4, w * 0.5, 170, "#fff6d8"); text(c, "THE MUSICAL", w * 0.7, h * 0.7, w * 0.48, 60, "#ffd84a"); frame(c, w, h, "#ffd84a", 12); }],
  crumbs: [420, 380, (c, w, h) => { fill(c, w, h, "#12c2c9", "#0b5fa5"); disc(c, w / 2, h * 0.56, 128, 122, "#c9782c"); disc(c, w / 2, h * 0.52, 116, 104, "#eba950"); disc(c, w / 2, h * 0.52, 38, 32, "#0e87b6"); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 52 + ((i * 37) % 48); disc(c, w / 2 + Math.cos(a) * r, h * 0.52 + Math.sin(a) * r * 0.88, 6, 3.5, "#fff3cf", a); } text(c, "BIG BAGEL", w / 2, h * 0.13, w * 0.9, 64, "#fff"); frame(c, w, h, "#fff3cf", 8); }],
  soda: [300, 380, (c, w, h) => { fill(c, w, h, "#ffcf2e", "#ff7a1c"); c.fillStyle = "#c81e3a"; c.beginPath(); c.moveTo(92, 130); c.lineTo(208, 130); c.lineTo(190, 350); c.lineTo(110, 350); c.fill(); disc(c, 150, 130, 62, 16, "#ff8fa8"); c.fillStyle = "#fff"; c.fillRect(158, 50, 12, 84); text(c, "FIZZ", 150, 236, 88, 60, "#fff"); text(c, "BURP!", w / 2, 40, 220, 56, "#8a1230"); }],
  hoot: [340, 380, (c, w, h) => { fill(c, w, h, "#201a5c", "#4a1f8a"); disc(c, w / 2, 160, 92, 100, "#f0a63a"); for (const k of [-1, 1]) { disc(c, w / 2 + k * 42, 130, 40, 40, "#fff8e0"); disc(c, w / 2 + k * 38, 132, 18, 18, "#1a1530"); } c.fillStyle = "#e0502a"; c.beginPath(); c.moveTo(w / 2 - 14, 158); c.lineTo(w / 2 + 14, 158); c.lineTo(w / 2, 190); c.fill(); text(c, "NIGHT OWLS", w / 2, 300, 310, 62, "#7bf0ff"); text(c, "ONE NIGHT ONLY, NIGHTLY", w / 2, 350, 310, 30, "#ffd1f3"); }],
  marquee: [900, 130, (c, w, h) => { fill(c, w, h, "#fff4d0", "#ffe39a"); text(c, "TONIGHT: 9 CATS, 1 CHAIR", w / 2, h * 0.52, w * 0.92, 74, "#a3162f"); }],
  tickets: [360, 90, plain("TICKETS", "#d92b3f", "#fff4d6")],
  stage: [260, 110, plain("STAGE DOOR", "#123b45", "#79f2dd")],
  news: [360, 90, plain("OLD NEWS", "#1f7a5a", "#fff0c4")],
  pretzel: [300, 90, plain("PRETZELS", "#e2483a", "#ffe9b8")],
  nuts: [300, 90, plain("HOT NUTS", "#f0b62e", "#5b2312")],
  library: [760, 100, (c, w, h) => { fill(c, w, h, "#cfc3a8"); text(c, "PUBLIC LIBRARY · SHH", w / 2, h * 0.55, w * 0.94, 66, "#5a4a3a", SERIF, "bold"); }],
  deli: [620, 190, (c, w, h) => { fill(c, w, h, "#0d4a35", "#07301f"); neon(c, "Pickle Deli", w / 2, h * 0.48, w * 0.86, 128, "#8dff5a"); frame(c, w, h, "#e9d9a0", 8); }],
  menu: [420, 190, (c, w, h) => { fill(c, w, h, "#23252e"); text(c, "TODAY", w / 2, 30, 200, 34, "#ffd866"); ["SOUP  WET", "RYE  FINE", "TUNA  BRAVE", "PICKLE  YES"].forEach((s, i) => text(c, s, w / 2, 70 + i * 32, 330, 28, "#f6ecd2", "'Courier New', monospace", "bold")); }],
  bridge: [420, 80, plain("BIG BRIDGE", "#1b5e4b", "#f3ead0")],
  bread: [420, 150, (c, w, h) => { fill(c, w, h, "#f3e6c6"); text(c, "BREAD", w / 2, h * 0.42, w * 0.8, 88, "#c13f2b"); text(c, "WE DELIVER CRUMBS", w / 2, h * 0.82, w * 0.8, 26, "#51382a"); }],
  subway: [560, 90, (c, w, h) => { fill(c, w, h, "#15161c"); ["#ffb52e", "#ef3f45", "#25a86b"].forEach((k, i) => { disc(c, 48 + i * 68, h / 2, 29, 29, k); text(c, "B7Q"[i], 48 + i * 68, h * 0.53, 40, 36, "#fff"); }); text(c, "UPTOWN-ISH", 390, h * 0.54, 300, 50, "#fff", "Helvetica, Arial, sans-serif", "bold"); }],
  mosaic: [760, 120, (c, w, h) => { fill(c, w, h, "#efe7d0"); c.fillStyle = "#1c7f7b"; c.fillRect(0, 0, w, 16); c.fillRect(0, h - 16, w, 16); c.fillStyle = "#12396b"; c.fillRect(130, 24, w - 260, h - 48); text(c, "CRUMB STREET", w / 2, h * 0.53, w - 300, 58, "#fbf4dc", SERIF, "bold"); c.strokeStyle = "rgba(60,50,40,.22)"; c.lineWidth = 1.5; for (let x = 0; x < w; x += 12) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 12) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } }],
  times: [420, 250, (c, w, h) => { fill(c, w, h, "#14151b"); [["BROOK", "LATE"], ["BRONKS", "LATER"], ["QUEENZ", "LOST"], ["ALBUNNY", "MAYBE"], ["THE SEA", "OOPS"]].forEach(([a, b], i) => { c.textBaseline = "middle"; c.font = "bold 34px 'Courier New', monospace"; c.textAlign = "left"; c.fillStyle = "#ffc94d"; c.fillText(a, 22, 34 + i * 46); c.textAlign = "right"; c.fillStyle = i === 3 ? "#7dffa1" : "#ff7d5c"; c.fillText(b, w - 22, 34 + i * 46); }); }],
  station: [760, 90, (c, w, h) => { fill(c, w, h, "#d8c59a"); text(c, "GRAND STATION", w / 2, h * 0.55, w * 0.8, 68, "#4a3524", SERIF, "bold"); }],
  mail: [280, 80, plain("LOST MAIL", "#27508f", "#ffe7ae")],
  bodega: [760, 120, (c, w, h) => { fill(c, w, h, "#ffcb27", "#ffb01c"); text(c, "BODEGA", w * 0.5, h * 0.53, w * 0.52, 100, "#c0202d"); text(c, "CAT", w * 0.12, h * 0.36, 130, 40, "#1c5b38"); text(c, "INSIDE", w * 0.12, h * 0.7, 130, 40, "#1c5b38"); text(c, "OPEN", w * 0.88, h * 0.36, 130, 40, "#1c5b38"); text(c, "ISH", w * 0.88, h * 0.7, 130, 40, "#1c5b38"); }],
  open: [240, 110, (c, w, h) => { fill(c, w, h, "#1c1022"); neon(c, "OPEN", w / 2, h * 0.52, w * 0.8, 74, "#ff4d6a", BLACK); frame(c, w, h, "#45c8ff", 6); }],
  suds: [620, 150, (c, w, h) => { fill(c, w, h, "#ff7fae", "#ff5c96"); for (let i = 0; i < 22; i++) disc(c, (i * 97) % w, (i * 53) % h, 8 + (i % 4) * 7, 8 + (i % 4) * 7, "rgba(255,255,255,.3)"); text(c, "SUDS & SOCKS", w / 2, h * 0.53, w * 0.86, 92, "#fff"); }],
  wedge: [420, 110, (c, w, h) => { fill(c, w, h, "#1d2f4d"); neon(c, "Tiny Tower", w / 2, h * 0.5, w * 0.8, 76, "#ffb84a"); }],
  hats: [420, 80, plain("HATS FOR BIRDS", "#7a2740", "#ffe2b5")],
  keys: [420, 80, plain("KEYS · SHOES · SOUP", "#1f5a63", "#ffeec2")],
  bluejay: [320, 80, plain("Bluejay", "#2456b8", "#f4f7ff", "Helvetica, Arial, sans-serif", "bold")],
  seed: [760, 300, (c, w, h) => { fill(c, w, h, "#4b3a3a"); c.globalAlpha = 0.85; text(c, "SEED", w / 2, h * 0.36, w * 0.86, 170, "#e8d5a8"); text(c, "WAREHOUSE NO. 7", w / 2, h * 0.8, w * 0.8, 60, "#e8d5a8"); }],
  no1: [80, 80, plain("7", "#1f5a3c", "#fff")], no2: [80, 80, plain("7½", "#1f5a3c", "#fff")], no3: [80, 80, plain("8", "#1f5a3c", "#fff")], no4: [80, 80, plain("9?", "#1f5a3c", "#fff")],
  ave: [260, 70, plain("BIRD AVE", "#1f7a4d", "#fff")],
  taxi: [120, 60, plain("TAXI", "#fff0bd", "#23252d")],
  st: [260, 70, plain("W 4¾ ST", "#1f7a4d", "#fff")],
  clock: [220, 220, (c, w) => { disc(c, 110, 110, 109, 109, "#8a6230"); disc(c, 110, 110, 96, 96, "#fff2cd"); for (let i = 0; i < 12; i++) { c.save(); c.translate(110, 110); c.rotate((i * Math.PI) / 6); c.fillStyle = "#4a3320"; c.fillRect(-4, -86, 8, i % 3 ? 14 : 24); c.restore(); } c.strokeStyle = "#2b1d14"; c.lineCap = "round"; c.lineWidth = 13; c.beginPath(); c.moveTo(110, 110); c.lineTo(76, 66); c.stroke(); c.lineWidth = 8; c.beginPath(); c.moveTo(110, 110); c.lineTo(162, 74); c.stroke(); disc(c, 110, 110, 10, 10, "#c83a2e"); void w; }],
  washer: [150, 150, (c) => { fill(c, 150, 150, "#eef4f2"); disc(c, 75, 78, 62, 62, "#93a7b5"); disc(c, 75, 78, 50, 50, "#1f6f9e"); disc(c, 62, 88, 26, 20, "#ff8fb4", 0.6); disc(c, 92, 72, 20, 14, "#ffe07a", -0.5); disc(c, 80, 100, 18, 10, "#9af0df", 0.2); disc(c, 58, 58, 12, 6, "rgba(255,255,255,.8)", -0.7); }],
  shelf: [420, 90, (c, w, h) => { fill(c, w, h, "#3b2c22"); const p = ["#ef5b4c", "#ffd05a", "#4fc3a1", "#f7f0dc", "#4d86d6", "#f28ab0", "#e98a3c"]; for (let r = 0; r < 2; r++) for (let i = 0; i < 21; i++) { c.fillStyle = p[(i * 3 + r * 2 + (i >> 2)) % 7]; const q = 26 + ((i * 7) % 3) * 4; c.fillRect(i * 20 + 2, r * 45 + 42 - q, 16, q); c.fillStyle = "rgba(255,255,255,.55)"; c.fillRect(i * 20 + 4, r * 45 + 28, 12, 6); } }],
  books: [420, 90, (c, w, h) => { fill(c, w, h, "#3a261b"); const p = ["#8c2f39", "#2f5d62", "#d9a441", "#41506b", "#6d4b7c", "#c86b45", "#e6d8b8"]; for (let r = 0; r < 2; r++) for (let i = 0; i < 35; i++) { c.fillStyle = p[(i * 5 + r * 3 + (i >> 3)) % 7]; const q = 30 + ((i * 11) % 4) * 3; c.fillRect(i * 12 + 1, r * 45 + 43 - q, 10, q); } }],
  fridge: [420, 130, (c, w, h) => { fill(c, w, h, "#dff8ff", "#8fdcf0"); const p = ["#ff5a5a", "#ffb52e", "#43c06d", "#3f7df0", "#b05be0", "#fff"]; for (let r = 0; r < 3; r++) for (let i = 0; i < 24; i++) { c.fillStyle = p[(i + r * 2 + (i >> 2)) % 6]; c.fillRect(i * 17.5 + 4, r * 42 + 12, 10, 27); c.fillRect(i * 17.5 + 7, r * 42 + 6, 4, 8); } c.fillStyle = "#45606e"; for (let i = 0; i <= 4; i++) c.fillRect(i * 104 - 2, 0, 6, h); }],
  hop: [120, 240, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = "rgba(255,240,215,.75)"; c.lineWidth = 5; const cells = [[40, 200], [40, 162], [20, 124], [60, 124], [40, 86], [20, 48], [60, 48], [40, 10]]; cells.forEach(([x, y], i) => { c.strokeRect(x, y, 38, 36); text(c, String(i + 1), x + 19, y + 19, 30, 24, "rgba(255,240,215,.8)"); }); }],
  star: [480, 480, (c, w) => { const g = "#e4bd62"; c.clearRect(0, 0, w, w); c.strokeStyle = g; c.lineWidth = 7; c.beginPath(); c.arc(240, 240, 228, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(240, 240, 208, 0, 7); c.stroke(); for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.283; c.lineWidth = i % 5 ? 2 : 6; c.beginPath(); c.moveTo(240 + Math.cos(a) * 208, 240 + Math.sin(a) * 208); c.lineTo(240 + Math.cos(a) * 218, 240 + Math.sin(a) * 218); c.stroke(); } const p = [[90, 250], [170, 215], [240, 150], [318, 120], [352, 150], [398, 166], [350, 186], [330, 270], [250, 340], [160, 320], [90, 250]]; c.lineWidth = 3; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.moveTo(170, 215); c.lineTo(250, 260); c.lineTo(330, 270); c.moveTo(250, 340); c.lineTo(256, 395); c.stroke(); for (const [x, y] of [...p, [250, 260], [256, 395]]) { c.fillStyle = g; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, r = i % 2 ? 4 : 13; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); } }],
  hatch: [150, 150, (c) => { c.clearRect(0, 0, 150, 150); fill(c, 150, 150, "#6d4a30"); c.strokeStyle = "#4c321f"; c.lineWidth = 4; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(i * 30, 0); c.lineTo(i * 30, 150); c.stroke(); } frame(c, 150, 150, "#a87a4c", 14); c.fillStyle = "#c89a62"; c.fillRect(10, 24, 40, 12); c.fillRect(10, 114, 40, 12); c.strokeStyle = "#e2bd80"; c.lineWidth = 7; c.beginPath(); c.arc(112, 75, 14, 0, 7); c.stroke(); }],
  hole: [130, 130, (c) => { c.clearRect(0, 0, 130, 130); disc(c, 65, 65, 64, 64, "#1d2026"); disc(c, 65, 65, 56, 56, "#4a4e58"); c.save(); c.beginPath(); c.arc(65, 65, 54, 0, 7); c.clip(); c.fillStyle = "#2b2e36"; for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) if ((x + y) % 2) c.fillRect(x * 15, y * 15, 9, 9); c.restore(); }],
  cross: [128, 128, (c) => { c.clearRect(0, 0, 128, 128); c.fillStyle = "rgba(236,230,212,.62)"; for (let i = 0; i < 4; i++) c.fillRect(i * 32 + 7, 3, 18, 122); }],
};

export function createArt() {
  const S = 2048;
  const can = document.createElement("canvas");
  can.width = can.height = S;
  const c = can.getContext("2d")!;
  const rects: Record<string, Rect> = {};
  let x = 4, y = 4, row = 0;
  for (const [name, [w, h, draw]] of Object.entries(SIGNS).sort((a, b) => b[1][1] - a[1][1])) {
    if (x + w + 4 > S) { x = 4; y += row + 6; row = 0; }
    if (y + h > S) throw new Error(`ny sign atlas is full at ${name}`);
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); draw(c, w, h); c.restore();
    rects[name] = [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];
    x += w + 6; row = Math.max(row, h);
  }
  const signs = new THREE.CanvasTexture(can);
  signs.colorSpace = THREE.SRGBColorSpace;
  signs.anisotropy = 8;

  // Soft shapes in one row: round glow, tall streak, puddle, plain white.
  const soft = document.createElement("canvas");
  soft.width = 512; soft.height = 128;
  const g = soft.getContext("2d")!;
  const im = g.createImageData(512, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 512; i++) {
    const k = i >> 7, u = ((i & 127) - 63.5) / 63.5, v = (j - 63.5) / 63.5, r = Math.hypot(u, v);
    let a = 0;
    if (k === 0) a = Math.max(0, 1 - r) ** 2.2;
    if (k === 1) a = Math.max(0, 1 - Math.abs(u)) ** 1.6 * Math.max(0, 1 - Math.abs(v)) ** 0.8 * (0.88 + 0.12 * Math.sin(v * 21 + Math.sin(v * 9) * 1.5));
    if (k === 2) { const e = 0.72 + 0.12 * Math.sin(Math.atan2(v, u) * 3 + 1) + 0.09 * Math.sin(Math.atan2(v, u) * 5); a = Math.max(0, Math.min(1, (e - r) * 16)); }
    if (k === 3) a = 1;
    const o = (j * 512 + i) * 4;
    // A puddle shows the sky: bright at the far edge, dark near the camera.
    const tone = k === 2 ? 0.42 + 0.42 * Math.max(0, Math.min(1, 0.35 - v)) : 1;
    im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.round(255 * tone); im.data[o + 3] = Math.round(a * 255);
  }
  g.putImageData(im, 0, 0);
  const softTex = new THREE.CanvasTexture(soft);
  const cell = (k: number): Rect => [k / 4 + 0.004, 0.01, (k + 1) / 4 - 0.004, 0.99];

  return { signs, soft: softTex, rects, round: cell(0), streak: cell(1), puddle: cell(2), flat: [0.85, 0.4, 0.9, 0.6] as Rect, dispose() { signs.dispose(); softTex.dispose(); } };
}
export type Art = ReturnType<typeof createArt>;

// Grey detail tiles. Vertex colors give the hue.
const noise = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const TILES: Record<string, Draw> = {
  grain: (c, w) => { fill(c, w, w, "#f2f2f2"); for (let i = 0; i < 9000; i++) { const v = 215 + noise(i) * 40; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(noise(i + 0.3) * w, noise(i + 0.6) * w, 1 + noise(i + 0.9) * 4, 1); } },
  asphalt: (c, w) => { fill(c, w, w, "#c8c8c8"); for (let i = 0; i < 15000; i++) { const v = 150 + noise(i) * 105; c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(noise(i + 0.3) * w, noise(i + 0.6) * w, 2, 2); } c.strokeStyle = "rgba(80,80,90,.4)"; c.lineWidth = 2; for (let k = 0; k < 3; k++) { c.beginPath(); let x = noise(k) * w, y = noise(k + 5) * w; c.moveTo(x, y); for (let i = 0; i < 9; i++) c.lineTo((x += (noise(k * 9 + i) - 0.4) * 40), (y += (noise(k * 7 + i) - 0.4) * 40)); c.stroke(); } },
  pave: (c, w) => { fill(c, w, w, "#d8d8d8"); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = 195 + noise(j * 4 + i) * 45; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect((i * w) / 4 + 2, (j * w) / 4 + 2, w / 4 - 4, w / 4 - 4); } for (let i = 0; i < 4000; i++) { c.fillStyle = "rgba(90,90,100,.16)"; c.fillRect(noise(i) * w, noise(i + 0.5) * w, 2, 2); } },
  wood: (c, w) => { fill(c, w, w, "#8a8a8a"); for (let j = 0; j < 8; j++) { const v = 190 + noise(j) * 55; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(0, (j * w) / 8 + 2, w, w / 8 - 4); c.fillStyle = "#777"; c.fillRect(noise(j + 0.4) * w, (j * w) / 8, 4, w / 8); for (let i = 0; i < 10; i++) { c.fillStyle = "rgba(70,60,50,.16)"; c.fillRect(noise(j * 9 + i) * w, (j * w) / 8 + noise(i + j) * (w / 8), 90, 2); } } },
  tile: (c, w) => { fill(c, w, w, "#9a9a9a"); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const v = (i + j) % 2 ? 236 : 188; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect((i * w) / 8 + 1.5, (j * w) / 8 + 1.5, w / 8 - 3, w / 8 - 3); } },
  marble: (c, w) => { fill(c, w, w, "#b4b4b4"); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { c.save(); c.beginPath(); c.rect((i * w) / 2 + 2, (j * w) / 2 + 2, w / 2 - 4, w / 2 - 4); c.clip(); fill(c, w, w, (i + j) % 2 ? "#ececec" : "#d6d6d6"); c.strokeStyle = "rgba(110,110,120,.13)"; c.lineWidth = 3; for (let k = 0; k < 3; k++) { const x = noise(i * 7 + j * 3 + k) * w; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 60, w * 0.3, x - 90, w * 0.6, x + 40, w); c.stroke(); } c.restore(); } },
  felt: (c, w) => { fill(c, w, w, "#cccccc"); for (let i = 0; i < 9000; i++) { const v = 165 + noise(i) * 90; c.strokeStyle = `rgba(${v},${v},${v},.5)`; c.lineWidth = 1.4; const x = noise(i + 0.3) * w, y = noise(i + 0.6) * w, a = noise(i + 0.8) * 6.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); c.stroke(); } },
  water: (c, w) => { fill(c, w, w, "#9c9c9c"); c.lineCap = "round"; for (let i = 0; i < 60; i++) { const v = 190 + noise(i) * 65; c.strokeStyle = `rgba(${v},${v},${v},.6)`; c.lineWidth = 3 + noise(i + 0.2) * 3; const x = 10 + noise(i + 0.3) * (w - 90), y = 10 + noise(i + 0.6) * (w - 20), l = 20 + noise(i + 0.7) * 50; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 7, x + l, y); c.stroke(); } },
};
export function createTile(name: string): THREE.CanvasTexture {
  const can = document.createElement("canvas");
  can.width = can.height = name === "grain" ? 256 : 512;
  TILES[name](can.getContext("2d")!, can.width, can.width);
  const t = new THREE.CanvasTexture(can);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
