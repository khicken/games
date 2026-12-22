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
  sticker(g, look, size);
  cache.set(key, (url = c.toDataURL()));
  return url;
}

const INK = "#1b2036";
/** The bird with one ink line and one paper edge around it, like a die-cut sticker. */
function sticker(g: Ctx, look: Look, size: number) {
  const layer = () => { const c = document.createElement("canvas"); c.width = c.height = size; return [c, c.getContext("2d")!] as const; };
  const [bird, b] = layer(), [flat, f] = layer();
  b.scale(size / 100, size / 100); b.translate(3.5, 6.5); b.scale(0.935, 0.935); // room for the edge
  draw(b, look);
  const ring = (r: number, color: string) => {
    f.globalCompositeOperation = "source-over"; f.clearRect(0, 0, size, size); f.drawImage(bird, 0, 0);
    f.globalCompositeOperation = "source-in"; f.fillStyle = color; f.fillRect(0, 0, size, size);
    for (let i = 0; i < 28; i++) g.drawImage(flat, r * Math.cos((i / 28) * 2 * Math.PI), r * Math.sin((i / 28) * 2 * Math.PI), 100, 100);
  };
  ring(3.6, "#fff6e0"); ring(1.7, INK);
  g.drawImage(bird, 0, 0, 100, 100);
}

function draw(g: Ctx, { color, hat }: Look) {
  const { body, accent } = COLORS[color], P = HAT_PAINT;
  const dark = mix(body, INK, 0.3), light = mix(body, "#ffffff", 0.3);
  const LINE = 2.4;
  type Shape = string | [x: number, y: number, rx: number, ry: number, turn?: number];
  const outline = (d: Shape) => { if (typeof d === "string") return new Path2D(d); const q = new Path2D(); q.ellipse(d[0], d[1], d[2], d[3], d[4] ?? 0, 0, 7); return q; };
  const flat = (d: Shape, s: string) => { g.fillStyle = s; g.fill(outline(d)); };
  const line = (d: string, s: string, w: number) => { g.strokeStyle = s; g.lineWidth = w; g.lineCap = g.lineJoin = "round"; g.stroke(new Path2D(d)); };
  /** Color, then flat shadows and lights inside the shape, then the ink line. */
  const shape = (d: Shape, s: string, inside?: () => void) => {
    const q = outline(d);
    g.fillStyle = s; g.fill(q);
    if (inside) { g.save(); g.clip(q); inside(); g.restore(); }
    g.strokeStyle = INK; g.lineWidth = LINE; g.lineJoin = "round"; g.stroke(q);
  };
  const tube = (d: string, s: string, w: number) => { line(d, INK, w + LINE * 2); line(d, s, w); };
  const shade = (c: string, t = 0.28) => mix(c, INK, t), lift = (c: string, t = 0.35) => mix(c, "#ffffff", t);

  // Behind the head
  if (hat === "cap") shape("M27 27 Q9 28 5 38 Q17 43 33 36Z", shade(P.cap));
  if (hat === "sunhat") shape([49, 27, 44, 11, -0.06], shade(P.straw, 0.35));
  if (hat === "none") shape("M40 24 Q30 14 33 8 Q40 9 45 17 Q46 8 53 5 Q57 12 55 22Z", body);

  // Shoulders and the folded wing with its two bars
  shape("M6 106 Q8 82 32 76 L66 76 Q88 82 90 106Z", body, () => {
    flat("M80 110 Q82 90 66 76 H96 V110Z", light);
    flat("M0 106 Q6 78 30 76 Q40 90 32 106Z", dark);
    line("M10 93 Q20 88 34 90", accent, 4); line("M8 102 Q20 97 34 99", accent, 4);
  });
  // Neck: the band bends, so paint it in thin columns on an arc.
  shape("M28 52 Q28 68 19 83 Q46 99 77 83 Q69 68 71 52Z", body, () => {
    const strip = document.createElement("canvas"); strip.width = 240; strip.height = 72;
    paintBand(strip.getContext("2d")!, color, 0, 0, 240, 72, 5);
    for (let i = 0; i < 64; i++) { const x = 16 + i, k = (x - 48) / 32; g.drawImage(strip, (i / 64) * 240, 0, 240 / 64, 72, x, 74 - k * k * 6, 1.4, 20); }
    g.globalAlpha = 0.24; flat("M14 50 H36 Q28 74 34 100 H14Z", INK); flat("M24 58 Q48 82 76 60 V72 Q50 86 24 74Z", INK); g.globalAlpha = 1;
    line("M20 77 Q47 90 76 77", INK, 1.6);
  });
  // Head: one flat shadow at the back and under the cheek, one light on the brow.
  shape("M22 46 Q21 19 49 18 Q77 18 77 45 Q77 71 50 71 Q23 71 22 46Z", body, () => {
    flat("M18 30 Q29 34 30 50 Q34 65 58 65 Q70 65 80 56 V76 H16Z", dark);
    flat([58, 23, 14, 4.5, 0.1], light);
  });

  // Eyes: big, close together, half shut, with a look to the side.
  const eye = (x: number, y: number, rx: number, ry: number, lid: number) => {
    shape([x, y, rx, ry], BIRD_PAINT.white, () => {
      flat([x + rx * 0.34, y + ry * 0.2, rx * 0.68, ry * 0.68], BIRD_PAINT.iris);
      flat([x + rx * 0.42, y + ry * 0.2, rx * 0.4, ry * 0.44], BIRD_PAINT.pupil);
      flat([x + rx * 0.6, y + ry * 0.02, rx * 0.15, ry * 0.15], "#ffffff");
      const l = y - ry * 0.12;
      flat(`M${x - rx - 2} ${y - ry - 3} H${x + rx + 2} V${l + lid} L${x - rx - 2} ${l - lid}Z`, shade(body, 0.16));
      line(`M${x - rx - 2} ${l - lid} L${x + rx + 2} ${l + lid}`, INK, LINE);
    });
  };
  eye(71.5, 42, 8.6, 11.4, -1.2);
  eye(49, 43, 12.6, 13.2, 1.6);

  // Beak: a chunky hook, with the pale cere at its root.
  shape("M62 61 Q74 60 82 63 Q78 70 66 68Z", shade(BIRD_PAINT.beak, 0.45));
  shape("M59 58 Q63 49 74 50 Q91 52 92 66 Q91 71 87 67 Q80 62 63 63 Q58 62 59 58Z", BIRD_PAINT.beak, () => flat("M66 50 Q86 50 91 62 Q80 54 64 57Z", lift(BIRD_PAINT.beak, 0.28)));
  shape("M59 57 Q59 49 66 49.5 Q69 47 74 49.5 Q79 53 73 56 Q65 60 59 57Z", BIRD_PAINT.cere);

  if (hat === "beanie") {
    shape("M22 31 Q21 7 48 6 Q76 6 76 29Z", P.beanie, () => { flat("M18 34 Q22 8 40 4 Q32 16 34 34Z", shade(P.beanie)); ["M38 28 Q36 15 42 7", "M50 26 L49 5", "M63 27 Q62 14 56 7"].forEach((d) => line(d, shade(P.beanie, 0.4), 1.8)); });
    tube("M25 31 Q49 23 74 29", P.cream, 7.5); shape([48, 7.5, 7, 6.2], P.cream);
  } else if (hat === "cap") {
    shape("M23 32 Q21 8 49 8 Q76 9 76 29 Q50 22 23 32Z", P.cap, () => { flat("M18 36 Q20 8 40 6 Q31 18 33 34Z", shade(P.cap)); flat("M56 27 Q57 14 66 15 Q74 20 74 30Z", "#ffffff"); });
    tube("M25 31 Q49 22 74 28.5", lift(P.cap, 0.25), 2.6); shape([49, 8, 3.4, 2.4], "#ffffff");
  } else if (hat === "beret") {
    shape([42, 17, 32, 12, -0.14], P.beret, () => { flat([36, 25, 32, 9, -0.14], shade(P.beret)); flat([48, 11, 14, 3, -0.14], lift(P.beret, 0.25)); });
    tube("M28 28 Q50 20 73 27", shade(P.beret, 0.35), 3.4); tube("M44 7 L46 3.5", P.beret, 2);
  } else if (hat === "hardhat") {
    shape("M22 30 Q21 5 49 5 Q77 6 77 28Z", P.hardhat, () => { flat("M16 32 Q20 8 38 4 Q30 16 32 32Z", shade(P.hardhat, 0.22)); flat("M43 32 L44 0 H57 L58 32Z", lift(P.hardhat, 0.6)); line("M43 30 L44 4 M58 28 L57 4", INK, 1.6); });
    tube("M19 31.5 Q49 22 85 30", P.hardhat, 4);
  } else if (hat === "bucket") {
    shape("M29 28 L35 7 Q50 3 65 7 L72 27Z", P.bucket, () => { flat("M24 30 L34 4 L44 4 L38 30Z", shade(P.bucket, 0.2)); line("M28 24 Q50 17 74 22", P.bucketDark, 5); });
    shape("M29 25 Q50 18 73 24 L86 34 Q50 23 13 37Z", P.bucket, () => line("M18 36 Q50 22 84 33", shade(P.bucket, 0.25), 2.5));
  } else if (hat === "headphones") {
    tube("M25 42 Q19 11 49 11 Q75 11 77 30", P.band, 4.4); shape([26, 46, 8.5, 12], P.phones); shape([23.5, 46, 6, 9.4], P.cups, () => flat([21, 42, 3, 4], lift(P.cups)));
  } else if (hat === "sunhat") {
    shape("M28 27 Q27 4 49 4 Q72 5 73 25Z", P.straw, () => { flat("M24 30 Q26 6 42 2 Q34 14 36 30Z", shade(P.straw, 0.2)); line("M26 24 Q50 16 76 21", P.ribbon, 6); });
    shape("M5 33 Q22 22 50 21 Q78 20 95 27 Q92 35 73 31 Q50 24 28 35 Q10 40 5 33Z", P.straw, () => flat("M5 28 Q30 22 60 24 Q30 27 10 36Z", lift(P.straw, 0.35)));
  } else if (hat === "bow") {
    shape("M47 17 Q30 -2 22 7 Q18 19 24 29 Q36 29 47 19Z", P.bow, () => flat("M20 20 Q32 24 47 18 V32 H20Z", shade(P.bow, 0.2))); shape("M50 17 Q65 -3 75 6 Q80 17 74 28 Q62 28 50 19Z", P.bow, () => flat("M50 18 Q64 24 80 18 V32 H50Z", shade(P.bow, 0.2)));
    shape([48.5, 17.5, 5.6, 6.4], P.bowDark);
  } else if (hat === "scarf") {
    shape("M56 76 L71 74 L76 101 L60 102Z", P.scarf, () => { flat("M58 84 L74 82 L75 89 L59 91Z", P.cream); });
    line("M25 71 Q48 84 73 71", INK, 12 + LINE * 2); line("M25 71 Q48 84 73 71", P.scarf, 12);
    [33, 47, 61].forEach((x, i) => line(`M${x} ${[70, 73, 71][i]} L${x + 1} ${[79, 82, 80][i]}`, P.cream, 4.5));
  }
}
