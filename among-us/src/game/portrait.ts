// 2D portraits and the 2D paint that the 3D bird shares. No three.js here: the menu uses it before three.js loads.
import { COLORS, type Look } from "../shared/contracts";

type Ctx = CanvasRenderingContext2D;
const channel = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
export function mix(a: string, b: string, t: number): string {
  return "#" + [0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t).toString(16).padStart(2, "0")).join("");
}
const luma = (h: string) => channel(h, 0) * 0.3 + channel(h, 1) * 0.59 + channel(h, 2) * 0.11;
export const HAT_PAINT = {
  beanie: "#ef7d2d", cream: "#fff3dc", cap: "#2f6fde", beret: "#9c2740", hardhat: "#ffd21f", bucket: "#8fc1e8", bucketDark: "#4d7fae",
  phones: "#2b2d38", band: "#f7f1e3", cups: "#ff6b57", straw: "#ecc877", ribbon: "#d8433b", bow: "#ff4f8b", bowDark: "#c92a66", scarf: "#d8332f",
};
export const BIRD_PAINT = { beak: "#4a4550", cere: "#fffaf0", leg: "#f58f96", iris: "#ff9a2e", white: "#fffdf6", pupil: "#17141c" };

// The neck band. Each color has its own pattern, so color is never the only clue. n motifs fill the width.
export function paintBand(g: Ctx, color: number, x: number, y: number, w: number, h: number, n: number) {
  const { body, accent } = COLORS[color];
  // Rose and Moss use a soft motif: dark points on a pale band look like teeth from far away.
  const ink = color === 6 || color === 8 ? mix(body, "#17141c", 0.12) : luma(accent) > 125 ? mix(body, "#17141c", 0.62) : mix(accent, "#ffffff", 0.82);
  const s = w / n;
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, mix(accent, "#ffffff", 0.18)); grad.addColorStop(0.55, accent); grad.addColorStop(1, mix(accent, body, 0.3));
  g.fillStyle = grad; g.fillRect(x, y, w, h);
  g.fillStyle = g.strokeStyle = ink; g.lineWidth = h * 0.13; g.lineJoin = "round";
  const rings = (at: number[], t: number) => at.forEach((a) => g.fillRect(x, y + h * (a - t / 2), w, h * t));
  const each = (f: (cx: number, i: number) => void) => { for (let i = -1; i <= n; i++) f(x + (i + 0.5) * s, i); };
  const poly = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  switch (color) {
    case 0: rings([0.5], 0.3); break;
    case 1: each((c) => [0.1, 0.52].forEach((a, r) => { g.beginPath(); g.arc(c + (r * s) / 2, y + h * a, s * 0.44, 0, Math.PI); g.stroke(); })); break;
    case 2: each((c) => g.fillRect(c - s * 0.22, y, s * 0.44, h)); break;
    case 3: each((c) => { g.beginPath(); g.arc(c, y + h * 0.5, Math.min(s, h) * 0.32, 0, 7); g.fill(); }); break;
    case 4: g.lineWidth = h * 0.2; g.beginPath(); for (let i = -1; i <= n * 2 + 1; i++) g.lineTo(x + (i * s) / 2, y + h * (i & 1 ? 0.8 : 0.2)); g.stroke(); break;
    case 5: each((c) => { g.fillRect(c - s / 2, y, s / 2, h / 2); g.fillRect(c, y + h / 2, s / 2, h / 2); }); break;
    case 6: each((c) => poly(c, y + h * 0.18, c + s * 0.34, y + h / 2, c, y + h * 0.82, c - s * 0.34, y + h / 2)); break;
    case 7: rings([0.2, 0.5, 0.8], 0.13); break;
    case 8: [0.05, 0.5].forEach((a) => { g.beginPath(); for (let i = -1; i <= n * 2 + 1; i++) g.lineTo(x + (i * s) / 2, y + h * (a + (i & 1 ? 0.38 : 0))); g.stroke(); }); break;
    case 9: each((c) => poly(c - s * 0.45, y + h, c - s * 0.05, y + h, c + s * 0.45, y, c + s * 0.05, y)); break;
  }
  g.restore();
}

const cache = new Map<string, string>();
/** Head-and-shoulders picture of a bird as a data URL. */
export function portrait(look: Look, size = 128): string {
  if (typeof document === "undefined") return "";
  const key = `${look.color}/${look.hat}/${size}`;
  let url = cache.get(key);
  if (url) return url;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.scale(size / 100, size / 100);
  draw(g, look);
  cache.set(key, (url = c.toDataURL()));
  return url;
}

function draw(g: Ctx, { color, hat }: Look) {
  const { body, accent } = COLORS[color];
  const dark = mix(body, "#17141c", 0.28), light = mix(body, "#ffffff", 0.28), P = HAT_PAINT;
  const fill = (s: string | CanvasGradient) => { g.fillStyle = s; g.fill(); };
  const oval = (x: number, y: number, rx: number, ry: number, s: string | CanvasGradient, r = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, 7); fill(s); };
  const path = (d: string, s: string | CanvasGradient) => { g.fillStyle = s; g.fill(new Path2D(d)); };
  const line = (d: string, s: string, w: number) => { g.strokeStyle = s; g.lineWidth = w; g.lineCap = g.lineJoin = "round"; g.stroke(new Path2D(d)); };
  const shade = (x: number, y: number, r: number) => { const q = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.1); q.addColorStop(0, light); q.addColorStop(0.55, body); q.addColorStop(1, dark); return q; };

  // Things behind the head
  if (hat === "cap") path("M25 30 Q6 33 5 42 Q18 45 33 40Z", mix(P.cap, "#000000", 0.22));
  if (hat === "sunhat") oval(49, 29, 45, 12, mix(P.straw, "#7a4a18", 0.35), -0.08);
  // Shoulders, neck and band
  oval(48, 101, 41, 33, shade(48, 96, 40));
  path("M10 100 Q10 76 27 74 Q33 86 27 101Z", mix(body, "#17141c", 0.14));
  line("M13 90 L28 86", accent, 4);
  const neck = "M27 50 Q29 66 20 83 Q48 97 77 83 Q69 66 73 50Z";
  path(neck, body);
  g.save(); g.clip(new Path2D(neck));
  // The band bends, so paint it in thin columns on an arc.
  const strip = document.createElement("canvas"); strip.width = 240; strip.height = 72;
  paintBand(strip.getContext("2d")!, color, 0, 0, 240, 72, 5);
  for (let i = 0; i < 64; i++) { const x = 16 + i, k = (x - 48) / 32; g.drawImage(strip, (i / 64) * 240, 0, 240 / 64, 72, x, 72 - k * k * 6, 1.4, 17); }
  g.restore();
  // Head
  oval(50, 44, 25.5, 25, shade(50, 44, 26));
  // Beak and cere
  path("M66 47 Q80 45 88 55 Q89 60 85 60 Q76 57 65 58Z", BIRD_PAINT.beak);
  path("M66 57 Q76 57 82 60 Q74 64 65 60Z", mix(BIRD_PAINT.beak, "#000000", 0.3));
  oval(70, 47, 6, 4.6, BIRD_PAINT.cere, 0.4);
  // Eyes, with the sleepy half lid
  const eye = (x: number, y: number, rx: number, ry: number) => {
    oval(x, y, rx, ry, BIRD_PAINT.white); oval(x + rx * 0.12, y + 0.4, rx * 0.74, ry * 0.76, BIRD_PAINT.iris); oval(x + rx * 0.15, y + 0.6, rx * 0.5, ry * 0.54, BIRD_PAINT.pupil);
    oval(x + rx * 0.32, y - ry * 0.12, rx * 0.16, ry * 0.16, "#ffffff");
    g.save(); g.beginPath(); g.ellipse(x, y, rx + 0.8, ry + 0.8, 0, 0, 7); g.clip(); g.beginPath(); g.rect(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 0.72 + 1); fill(mix(body, "#17141c", 0.22)); g.restore();
  };
  eye(73, 40, 3.6, 7.2);
  eye(50, 42, 9, 9.4);

  if (hat === "beanie") {
    path("M25 32 Q24 6 49 5 Q74 6 74 30Z", P.beanie);
    ["M37 28 Q36 14 43 7", "M50 27 L50 6", "M63 27 Q63 14 56 7"].forEach((d) => line(d, mix(P.beanie, "#7a2a00", 0.35), 1.6));
    line("M27 31 Q50 23 73 29", P.cream, 8); oval(49, 6, 7, 6, P.cream);
  } else if (hat === "cap") {
    path("M25 33 Q23 9 50 9 Q75 10 74 30 Q50 24 25 33Z", P.cap); line("M26 32 Q50 23 74 29", mix(P.cap, "#000000", 0.25), 3); path("M57 26 Q58 15 66 17 Q72 21 72 28Z", mix(P.cap, "#000000", 0.35)); oval(50, 9, 3, 2, "#ffffff");
  } else if (hat === "beret") {
    line("M29 28 Q50 21 72 27", mix(P.beret, "#000000", 0.35), 5); oval(44, 18, 31, 11.5, P.beret, -0.14); oval(40, 14, 17, 5, mix(P.beret, "#ffffff", 0.16), -0.14); line("M45 9 L47 3", P.beret, 3);
  } else if (hat === "hardhat") {
    path("M24 29 Q23 5 50 5 Q76 6 75 28Z", P.hardhat); path("M44 27 L45 3 Q51 1 56 4 L57 26Z", mix(P.hardhat, "#ffffff", 0.45)); line("M20 31 Q50 23 82 30", mix(P.hardhat, "#a05a00", 0.25), 5.5);
  } else if (hat === "bucket") {
    path("M31 28 L36 7 Q50 3 64 7 L70 27Z", P.bucket); line("M32 24 Q50 18 69 23", P.bucketDark, 5); path("M29 25 Q50 18 72 24 L84 34 Q50 24 15 37Z", mix(P.bucket, "#1b3a5a", 0.16));
  } else if (hat === "headphones") {
    line("M27 42 Q22 11 50 12 Q72 12 74 32", P.phones, 6.5); line("M27 42 Q22 11 50 12 Q72 12 74 32", P.band, 4.6); oval(28, 45, 8, 11, P.phones); oval(26, 45, 5.6, 8.6, P.cups);
  } else if (hat === "sunhat") {
    path("M30 27 Q29 4 50 4 Q70 5 70 25Z", P.straw); line("M31 24 Q50 17 70 22", P.ribbon, 5.5); path("M5 33 Q22 22 50 21 Q78 20 94 27 Q92 34 73 31 Q50 24 28 35 Q10 39 5 33Z", P.straw);
  } else if (hat === "bow") {
    path("M47 15 Q31 -3 24 6 Q20 18 26 27 Q36 27 47 17Z", P.bow); path("M49 15 Q63 -4 72 5 Q77 16 71 26 Q61 27 49 17Z", P.bow);
    line("M44 15 L31 12 M44 17 L33 20 M53 15 L66 11 M53 17 L64 20", P.bowDark, 1.8); oval(48, 16, 5.5, 6, P.bowDark);
  } else if (hat === "scarf") {
    path("M57 72 L72 71 L76 97 L61 98Z", P.scarf); path("M59.5 82 L74 81 L75 88 L60.5 89Z", P.cream);
    line("M27 69 Q48 80 71 69", P.scarf, 12); [34, 47, 60].forEach((x, i) => line(`M${x} ${[67, 70, 69][i]} L${x + 1} ${[77, 80, 78][i]}`, P.cream, 4.5));
  }
}
