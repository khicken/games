import * as THREE from "three";
import type { MapDef } from "../shared/contracts";
import { sfParts } from "./sf";

export const EDGE = 0.6; // the ground slab goes past the bounds by this much
export const HOLES = [ { x0: -25, z0: -18.6, x1: -22, z1: -10.6 }, { x0: -5.4, z0: -20.4, x1: 0.8, z1: -16 } ];
type G = CanvasRenderingContext2D;
export const FONT = "'Avenir Next','Futura','Trebuchet MS',sans-serif";

export function paintGround(map: MapDef, ppm: number): HTMLCanvasElement {
  const b = map.bounds, cv = document.createElement("canvas");
  cv.width = Math.round((b.x1 - b.x0 + EDGE * 2) * ppm); cv.height = Math.round((b.z1 - b.z0 + EDGE * 2) * ppm);
  const g = cv.getContext("2d")!;
  g.scale(ppm, ppm); g.translate(-b.x0 + EDGE, -b.z0 + EDGE);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tile = (w: number, h: number, draw: (t: G) => void) => {
    const c = document.createElement("canvas"); c.width = Math.round(w * ppm); c.height = Math.round(h * ppm);
    const t = c.getContext("2d")!; t.scale(c.width / w, c.height / h); draw(t);
    const p = g.createPattern(c, "repeat")!; p.setTransform(new DOMMatrix([w / c.width, 0, 0, h / c.height, 0, 0])); return p;
  };
  const speck = (t: G, w: number, h: number, n: number, colors: string[], s = 0.03) => { for (let i = 0; i < n; i++) { t.fillStyle = colors[(rnd() * colors.length) | 0]; const k = s * (0.5 + rnd()); t.fillRect(rnd() * w, rnd() * h, k, k); } };
  const R = (f: string | CanvasPattern, x0: number, z0: number, x1: number, z1: number) => { g.fillStyle = f; g.fillRect(x0, z0, x1 - x0, z1 - z0); };
  const RR = (f: string | CanvasPattern, x0: number, z0: number, x1: number, z1: number, r: number, line?: string, lw = 0.08) => { g.beginPath(); g.roundRect(x0, z0, x1 - x0, z1 - z0, r); g.fillStyle = f; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
  const line = (c: string, w: number, pts: [number, number][], dash: number[] = []) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); g.setLineDash([]); };
  const text = (s: string, x: number, z: number, size: number, c: string, rot = 0, sp = 0.12) => { g.save(); g.translate(x, z); g.rotate(rot); g.font = `800 ${size}px ${FONT}`; (g as G & { letterSpacing: string }).letterSpacing = `${sp * size}px`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); };

  const brick = (base: string, tones: string[], gap: string, w = 0.5, h = 0.25) => tile(w * 4, h * 4, (t) => {
    t.fillStyle = gap; t.fillRect(0, 0, w * 4, h * 4);
    for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) { t.fillStyle = rnd() < 0.5 ? base : tones[(rnd() * tones.length) | 0]; const x = i * w + (j % 2 ? w / 2 : 0); t.fillRect(x + 0.015, j * h + 0.015, w - 0.03, h - 0.03); if (x + w > w * 4) t.fillRect(x - w * 4 + 0.015, j * h + 0.015, w - 0.03, h - 0.03); }
  });
  const slab = (base: string, alt: string, gap: string, s = 1) => tile(s * 2, s * 2, (t) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { t.fillStyle = gap; t.fillRect(i * s, j * s, s, s); t.fillStyle = (i + j) % 2 ? base : alt; t.fillRect(i * s + 0.015, j * s + 0.015, s - 0.03, s - 0.03); } speck(t, s * 2, s * 2, 60, ["#ffffff0d", "#0000001a"]); });
  const plank = (tones: string[], gap: string, w: number, len: number, vertical: boolean) => { const n = 6; return tile(vertical ? w * n : len, vertical ? len : w * n, (t) => { for (let i = 0; i < n; i++) { const off = rnd() * len; const q = (a: number, b2: number, c: string) => { t.fillStyle = c; if (vertical) t.fillRect(i * w, a, w, b2); else t.fillRect(a, i * w, b2, w); }; q(0, len, tones[(rnd() * tones.length) | 0]); q(off, len - off, tones[(rnd() * tones.length) | 0]); q(off, 0.03, gap); t.fillStyle = gap; if (vertical) t.fillRect(i * w, 0, 0.025, len); else t.fillRect(0, i * w, len, 0.025); } }); };
  const asphalt = tile(4, 4, (t) => { t.fillStyle = "#3d4256"; t.fillRect(0, 0, 4, 4); speck(t, 4, 4, 500, ["#454a60", "#363a4c", "#4a5068"], 0.05); });
  const walk = slab("#5b5868", "#565364", "#494656", 0.8);
  const grass = tile(4, 4, (t) => { t.fillStyle = "#4a6246"; t.fillRect(0, 0, 4, 4); for (let i = 0; i < 420; i++) { t.fillStyle = ["#536d4c", "#425a40", "#5a7350"][(rnd() * 3) | 0]; t.beginPath(); t.ellipse(rnd() * 4, rnd() * 4, 0.05 + rnd() * 0.06, 0.025, rnd() * 3, 0, 7); t.fill(); } });

  // Base: one big street with sidewalks along it.
  R(asphalt, -33, -24, 33, 24);
  R(walk, -33, -11.6, 33, -10.5); R(walk, -22, -8.1, 33, -6.4);
  R(walk, -33, 6.4, 33, 7.8); R(walk, -33, 9.6, 33, 10.6);
  for (const z of [-10.5, -8.1, 7.8, 9.6]) line("#74707f", 0.09, [[z < 0 ? (z === -8.1 ? -22 : -33) : -33, z], [33, z]]);
  line("#c9a24e99", 0.1, [[-21, -9.3], [32, -9.3]], [1.2, 0.9]);
  line("#c9a24e99", 0.1, [[-32, 8.7], [32, 8.7]], [1.2, 0.9]);
  text("EMBARCADERO", 9, -9.8, 0.62, "#d9d4c833", 0, 0.5);
  text("MISSION ST", -2.5, 9.15, 0.62, "#d9d4c833", 0, 0.5);
  // Powell Street, between the hill and the office.
  R(brick("#554a55", ["#5a4e58", "#4e444f"], "#443b47", 0.4, 0.2), -14.5, -6.4, -10, 6.4);
  text("POWELL", -12.3, 0.3, 0.7, "#e8dcc040", -Math.PI / 2, 0.4);
  // Crosswalks.
  const cross = (x: number, z0: number, z1: number, w: number) => { for (let i = 0; i < w / 0.7; i++) R("#cfcabd59", x - w / 2 + i * 0.7, z0, x - w / 2 + i * 0.7 + 0.38, z1); };
  cross(-2.4, 7.85, 9.55, 3.2); cross(9.2, -10.45, -8.15, 3.2); cross(25.4, 7.85, 9.55, 3.2); cross(-19.8, -10.45, -8.15, 2.6); cross(3.4, -10.45, -8.15, 2.6);

  // Bridge deck.
  R(tile(4, 4, (t) => { t.fillStyle = "#454552"; t.fillRect(0, 0, 4, 4); speck(t, 4, 4, 500, ["#4c4c5a", "#3d3d4a"], 0.05); }), -33, -24, -25, -7);
  R("#8c4030", -33, -24, -31.35, -11); R("#8c4030", -25.75, -24, -25, -10.6);
  for (let z = -23.6; z < -7; z += 3) line("#33333f", 0.07, [[-31.35, z], [-25.75, z]]);
  line("#e8dcc08c", 0.1, [[-28.5, -24], [-28.5, -10.5]], [1.4, 1]);
  text("SLOW", -30, -11.7, 0.62, "#e8dcc05c", 0, 0.05); text("BIRDS", -27.1, -11.7, 0.62, "#e8dcc05c", 0, 0.05);
  // Presidio path to the palace.
  R(walk, -25, -24, -22, -18.6); R(grass, -22, -24, -9.8, -11.5);
  // Palace: a ring path of warm stone around the lagoon.
  const stone = slab("#7b6253", "#745c4e", "#5f4a40", 0.7);
  RR(stone, -21.7, -19.2, -10.4, -12.1, 2.2); R(stone, -22, -20.6, -18.6, -17.4); R(stone, -12.6, -19.6, -9.4, -16.4); R(stone, -18.2, -13, -14.8, -11.2);
  g.strokeStyle = "#a9825f80"; g.lineWidth = 0.1; g.beginPath(); g.roundRect(-19.4, -17.6, 7.6, 4.8, 1.4); g.stroke();
  // Pier.
  R(plank(["#6a5242", "#644d3e", "#6f5746", "#5e483a"], "#43332b", 0.36, 6, true), -9.8, -24, 5, -11.4);
  R("#4d3b31", -9.8, -11.6, 5, -11.35);
  text("PIER 39½", -7.4, -18, 0.7, "#e8dcc05e", -Math.PI / 2, 0.1);
  const coil = (x: number, z: number, c: string) => { for (let i = 0; i < 4; i++) { g.strokeStyle = c; g.lineWidth = 0.07; g.beginPath(); g.arc(x, z, 0.14 + i * 0.1, 0, 7); g.stroke(); } };
  coil(2.6, -21.8, "#c9ad78a0"); coil(-1.8, -14.6, "#c9ad78a0"); line("#c9ad78a0", 0.07, [[-1.36, -14.6], [-0.6, -14.3], [0.2, -14.7], [1, -14.4]]);
  g.strokeStyle = "#5f9a9a66"; g.lineWidth = 0.03; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(-4.8 + i * 0.22, -13.6); g.lineTo(-4.4 + i * 0.22, -12.4); g.moveTo(-3 + i * 0.22 - 0.0, -13.6); g.lineTo(-3.4 + i * 0.22 - 1.2, -12.4); g.stroke(); }
  for (const [x, z, r] of [[0.4, -13.3, 0.7], [-8.4, -20.4, 0.55]]) { g.fillStyle = "#3f5a7455"; g.beginPath(); g.ellipse(x, z, r, r * 0.45, 0.3, 0, 7); g.ellipse(x + r * 0.7, z + 0.2, r * 0.5, r * 0.25, 0, 0, 7); g.fill(); }
  // Ferry Building.
  R(slab("#6b655f", "#544f50", "#4a4546", 0.9), 5, -24, 20.3, -11.7);
  RR("#00000000", 6, -20.6, 19.4, -12.6, 0.3, "#b8935a99", 0.14);
  g.save(); g.translate(12.7, -18.9); for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillStyle = i % 2 ? "#a8824f" : "#46505f"; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1.25, -0.26, 0.26); g.fill(); } g.fillStyle = "#6b655f"; g.beginPath(); g.arc(0, 0, 0.45, 0, 7); g.fill(); g.restore();
  // Coit Tower garden.
  R(grass, 20.3, -24, 33, -11.1);
  const gravel = tile(3, 3, (t) => { t.fillStyle = "#74695f"; t.fillRect(0, 0, 3, 3); speck(t, 3, 3, 500, ["#7e7268", "#695f57", "#82766a"], 0.06); });
  R(gravel, 20.5, -24, 22.8, -12); RR(gravel, 24.2, -20.6, 28.5, -15.5, 0.8); R(gravel, 21, -14, 33, -12.2); R(gravel, 24.2, -13, 27, -10.6); R(gravel, 29.7, -24, 33, -12.2); R(gravel, 22, -22.6, 25.2, -20.4); R(gravel, 28.4, -22.6, 31, -20);
  // Painted Ladies park.
  R(grass, -33, -0.5, -18.5, 6.4); R(walk, -33, -2.5, -18.5, -0.6); R(walk, -21, -6.6, -18.5, -0.6); line("#8a8692", 0.1, [[-33, -0.6], [-18.5, -0.6]]);
  g.strokeStyle = gravel; g.lineWidth = 1.5; g.lineCap = "round"; g.beginPath(); g.moveTo(-20, -0.4); g.bezierCurveTo(-20, 5, -25, 0.2, -28, 3.6); g.bezierCurveTo(-29, 5, -31, 5, -31.8, 6.6); g.stroke(); g.beginPath(); g.moveTo(-20, 1); g.bezierCurveTo(-20.4, 4, -20.2, 4, -20.4, 6.6); g.stroke(); g.lineCap = "butt";
  g.save(); g.translate(-25.6, 4.9); g.rotate(-0.12); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) R((i + j) % 2 ? "#a8504a" : "#c9b89a", i * 0.32, j * 0.32, i * 0.32 + 0.32, j * 0.32 + 0.32); g.restore();
  // Office: warm oak, a big round rug under the bell.
  R(plank(["#6f5748", "#6a5345", "#745c4c", "#655041"], "#4e3d34", 0.3, 5, false), -10, -6.5, 6, 6.5);
  g.fillStyle = "#2b4a66"; g.beginPath(); g.arc(-2, 0.2, 3.45, 0, 7); g.fill();
  g.strokeStyle = "#d9b36a"; g.lineWidth = 0.09; g.beginPath(); g.arc(-2, 0.2, 3.25, 0, 7); g.stroke();
  g.fillStyle = "#355a7a"; g.beginPath(); g.arc(-2, 0.2, 2.1, 0, 7); g.fill();
  g.save(); g.translate(-2, 0.2); for (let i = 0; i < 20; i++) { g.rotate(Math.PI / 10); g.fillStyle = i % 2 ? "#d9b36a" : "#8fb4cc"; g.beginPath(); g.moveTo(-0.13, 2.45); g.lineTo(0.13, 2.45); g.lineTo(0, 2.95); g.fill(); } g.restore();
  RR("#8a4a3c", -9.5, 2.7, -6, 6, 0.2, "#d9a06a", 0.07); RR("#00000000", -9.2, 3, -6.3, 5.7, 0.15, "#d9a06a80", 0.05);
  R("#2b4a66", -4, 5.35, -1, 6.15); text("Bluejay", -2.5, 5.77, 0.5, "#e8d3a0", 0, 0.04);
  RR("#47565a", 1.3, 3, 5.5, 6, 0.2, "#6f8486", 0.06); RR("#47565a", -9.5, -5.4, -6.1, -2.5, 0.2, "#6f8486", 0.06);
  // Chinatown.
  R(brick("#5f4644", ["#674d49", "#573f3f", "#634a46"], "#443233", 0.6, 0.3), 6, -7.7, 16.3, 6.5);
  R(brick("#57464a", ["#5d4b4e", "#514145"], "#413438", 0.6, 0.3), 16.2, -7.7, 19, 6.5);
  g.save(); g.translate(8.9, 0.6); g.strokeStyle = "#c9974f"; g.lineWidth = 0.1; g.beginPath(); g.arc(0, 0, 1.35, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 1.15, 0, 7); g.stroke();
  for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.strokeRect(-0.16, 0.55, 0.32, 0.32); } g.beginPath(); g.arc(0, 0, 0.32, 0, 7); g.stroke(); g.restore();
  text("GRANT AVE", 7.1, 0.6, 0.5, "#e8c88055", -Math.PI / 2, 0.3);
  // Pyramid lobby: cool terrazzo with light triangles.
  R(tile(4, 4, (t) => { t.fillStyle = "#465a64"; t.fillRect(0, 0, 4, 4); speck(t, 4, 4, 420, ["#54707a", "#3c4e58", "#6d8890", "#8a8272"], 0.05); }), 19, -7.7, 33, 6.6);
  g.strokeStyle = "#7f9aa066"; g.lineWidth = 0.06; for (let i = 0; i < 4; i++) { const s = 1 + i * 1.1; g.beginPath(); g.moveTo(25.5, -1.6 - 0.2); g.lineTo(25.5 + s * 1.25, -1.8 + s * 1.7); g.lineTo(25.5 - s * 1.25, -1.8 + s * 1.7); g.closePath(); g.stroke(); }
  R("#2e3f49", 24.1, 5, 26.8, 6.5); text("MIND THE BEAK", 25.45, 5.75, 0.26, "#c9d6d699");
  // Barn: dark brick, steel plates, the turntable.
  R(brick("#544742", ["#5b4d47", "#4d413d"], "#3f3532", 0.5, 0.25), -33, 10.5, -14, 24);
  R("#4a5454", -31, 13, -24, 15.2); for (let x = -31; x < -24; x += 0.5) line("#5a6666", 0.04, [[x, 13], [x + 0.5, 15.2]]);
  g.fillStyle = "#5e5148"; g.beginPath(); g.arc(-16.5, 14, 1.9, 0, 7); g.fill(); g.strokeStyle = "#8d7a5e"; g.lineWidth = 0.12; g.stroke();
  for (const [x, z, r] of [[-26.6, 18.6, 0.8], [-17.6, 18.8, 0.6], [-23.4, 12, 0.5]]) { g.fillStyle = "#1f1b2255"; g.beginPath(); g.ellipse(x, z, r, r * 0.55, 0.4, 0, 7); g.ellipse(x + r * 0.8, z + 0.3, r * 0.3, r * 0.2, 0, 0, 7); g.fill(); }
  line("#d9a44188", 0.14, [[-31.4, 16.6], [-23, 16.6], [-23, 19.6]]); text("MIND THE CABLE", -27.2, 17, 0.34, "#d9a44188", 0, 0.15);
  R("#c9a24e44", -22.4, 13, -22.25, 19.4); R("#c9a24e44", -18.75, 13, -18.6, 19.4);
  // Rails: from the hill, over the street, into the barn.
  const rails = (x: number, z0: number, z1: number) => { R("#4b4650", x - 0.75, z0, x + 0.75, z1); for (const o of [-0.5, 0.5]) { R("#2a2833", x + o - 0.07, z0, x + o + 0.07, z1); R("#a9a4a4", x + o - 0.035, z0, x + o + 0.035, z1); } R("#1f1d27", x - 0.05, z0, x + 0.05, z1); };
  rails(-16.5, 6.4, 15.9); rails(-20.5, 13, 21);
  // Mission: sidewalk plaza, tiles in the shop, bright court.
  R(slab("#5f5560", "#595059", "#4a424c", 1), -14, 10.5, 12.7, 24); R(asphalt, -14, 10.5, -11.2, 24);
  R("#6b2f3a", -9.6, 14.6, -5.4, 18.2); g.strokeStyle = "#c9974f"; g.lineWidth = 0.08; g.strokeRect(-9.45, 14.6, 3.9, 3.45);
  R(slab("#7c5a3c", "#3f6d6a", "#3a3a3a", 0.5), -2.3, 10.5, 4.6, 16.2);
  R(asphalt, 4.6, 14.4, 12.7, 24); const conf = ["#c8553d99", "#d9a44199", "#3f8f8a99", "#7a4b8099", "#5f8f4e99"];
  for (let i = 0; i < 46; i++) { g.save(); g.translate(5 + rnd() * 5.4, 14.7 + rnd() * 2.9); g.rotate(rnd() * 6); g.fillStyle = conf[i % 5]; g.beginPath(); g.ellipse(0, 0, 0.1 + rnd() * 0.12, 0.05 + rnd() * 0.08, 0, 0, 7); g.fill(); g.restore(); }
  text("MURAL ALLEY", 7.6, 17.1, 0.42, "#e8dcc070", 0, 0.2);
  g.save(); g.translate(-1.2, 20.3); g.strokeStyle = "#d9a44180"; g.lineWidth = 0.12; for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(0, 0.7); g.lineTo(0, 1.3); g.stroke(); } g.beginPath(); g.arc(0, 0, 0.5, 0, 7); g.stroke(); g.restore();
  // Lombard: garden with a red brick road that turns eight times.
  R(grass, 12.7, 10.6, 33, 24); R(walk, 10.4, 10.6, 12.9, 24);
  const red = brick("#6e4a42", ["#765047", "#66443d"], "#4d342f", 0.44, 0.22);
  const way: [number, number][] = [[14, 12], [28.6, 12], [30.4, 13.4], [30.4, 14.6], [28.6, 15.2], [22, 15.2], [15.4, 15.2], [14.3, 16.4], [14.3, 17.4], [15.4, 18.3], [25.8, 18.3], [29.6, 18.3], [30.7, 19.4], [30.7, 20.6], [29.4, 21.8], [13.4, 21.8]];
  g.lineJoin = "round"; line("#a08d78", 2.35, way); for (const [x, z0, z1] of [[21.5, 12, 15.2], [25.8, 15.2, 18.3], [19.3, 18.3, 21.8]]) R("#a08d78", x - 1.02, z0, x + 1.02, z1); g.strokeStyle = red; g.lineWidth = 2.1; g.beginPath(); way.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
  for (const [x, z0, z1] of [[21.5, 12, 15.2], [25.8, 15.2, 18.3], [19.3, 18.3, 21.8]]) R(red, x - 0.9, z0, x + 0.9, z1);

  // Doorsteps and mats where the walls open.
  const sill = "#c9a87a"; for (const [x0, z0, x1, z1] of [[-10, -1.3, -9.7, 1.2], [5.7, -0.6, 6, 1.9], [-4, 6.2, -1, 6.5], [2.1, -6.5, 4.6, -6.2], [5, -19.6, 5.3, -17], [8, -12, 10.6, -11.7], [14.8, -12, 17.4, -11.7], [20, -17.6, 20.3, -15], [19, -2.6, 19.3, -0.2], [23.8, 6.3, 27, 6.6], [-28, 10.5, -25.4, 10.8], [-14.3, 16.4, -14, 19], [0.4, 15.9, 2.8, 16.2], [1.8, 10.5, 4.5, 10.8]]) R(sill, x0, z0, x1, z1);

  // Soft painted shade where each solid thing meets the floor.
  g.save(); g.shadowColor = "rgba(12,10,24,.55)"; g.shadowBlur = 0.42 * ppm; g.fillStyle = "#000"; const far = 9000; g.shadowOffsetX = far;
  for (const p of sfParts) if (p.k !== "bay" && p.k !== "basin") g.fillRect(p.x0 + 0.05 - far / ppm, p.z0 + 0.05, p.x1 - p.x0 - 0.1, p.z1 - p.z0 - 0.1);
  g.restore();
  // Job spots: a small cork ring.
  for (const s of map.stations) { g.strokeStyle = "#f0d9a0a0"; g.lineWidth = 0.07; g.setLineDash([0.2, 0.13]); g.beginPath(); g.arc(s.x, s.z, 0.52, 0, 7); g.stroke(); g.setLineDash([]); }
  for (const t of [...map.troubles.dim.panels, ...map.troubles.crisis.panels]) { g.save(); g.beginPath(); g.rect(t.x - 0.6, t.z - 0.45, 1.2, 0.9); g.clip(); for (let i = -4; i < 8; i++) line(i % 2 ? "#d9a441" : "#2c2a36", 0.21, [[t.x - 1.2 + i * 0.3, t.z + 0.6], [t.x - 0.2 + i * 0.3, t.z - 0.6]]); g.restore(); RR("#3a3846", t.x - 0.45, t.z - 0.32, t.x + 0.45, t.z + 0.32, 0.05); }
  return cv;
}

export function groundGeometry(map: MapDef): THREE.BufferGeometry {
  const b = map.bounds, x0 = b.x0 - EDGE, x1 = b.x1 + EDGE, z0 = b.z0 - EDGE, z1 = b.z1 + EDGE;
  const s = new THREE.Shape([new THREE.Vector2(x0, -z0), new THREE.Vector2(x1, -z0), new THREE.Vector2(x1, -z1), new THREE.Vector2(x0, -z1)]);
  for (const h of HOLES) s.holes.push(new THREE.Path([new THREE.Vector2(h.x0, -h.z0), new THREE.Vector2(h.x1, -h.z0), new THREE.Vector2(h.x1, -h.z1), new THREE.Vector2(h.x0, -h.z1)]));
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / (x1 - x0), 1 - (p.getZ(i) - z0) / (z1 - z0));
  return g;
}
