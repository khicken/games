import { type Painter, type Ramp, T } from "./items-paint";

export const MAT: Record<string, Ramp> = {
  wooden: ["#28200a", "#5e4520", "#896727", "#a88a52", "#c2a46c"],
  stone: ["#2a2a2a", "#4f4f4f", "#6e6e6e", "#8c8c8c", "#a4a4a4"],
  iron: ["#363636", "#6e6e6e", "#a8a8a8", "#d8d8d8", "#ffffff"],
  golden: ["#4a3200", "#b26411", "#e9b115", "#fcee4b", "#fffda5"],
  diamond: ["#0c3a33", "#16857a", "#2acfc0", "#5decdc", "#b8fff2"],
  netherite: ["#120e10", "#2e2729", "#433b3d", "#5d555a", "#7c7278"],
  copper: ["#4a2210", "#8a4a2e", "#c06a48", "#e08a5a", "#f4b894"],
};

const SWORD = [
  ".............000",
  "............0440",
  "...........04320",
  "..........04320.",
  ".........04320..",
  "........04320...",
  ".......04320....",
  "..00..04320.....",
  "..0300432 0.....",
  "...034320.......",
  "....03320.......",
  "....a00320......",
  "...aca..020.....",
  "..aca....00.....",
  "00ca............",
  "030.............",
];

// Stamps a square brush along a path: w=3 gives a 1px core inside the outline, w=4 a 2px core.
function band(path: readonly (readonly [number, number])[], w = 3): string[] {
  const g = Array.from({ length: 16 }, () => Array(16).fill("."));
  for (const [x, y] of path)
    for (let dy = -1; dy < w - 1; dy++)
      for (let dx = -1; dx < w - 1; dx++) if (x + dx >= 0 && x + dx < 16 && y + dy >= 0 && y + dy < 16) g[y + dy][x + dx] = "#";
  return g.map((r) => r.join(""));
}
// Turns a pixel mask into a flat-toned grid: edge pixels (any 4-neighbour outside) get the outline tone 0,
// inner pixels get the tone digit from `tone`.
function flat(inside: (x: number, y: number) => boolean, tone: (x: number, y: number) => number): string[] {
  const at = (x: number, y: number) => x >= 0 && x < 16 && y >= 0 && y < 16 && inside(x, y);
  return Array.from({ length: 16 }, (_, y) =>
    Array.from({ length: 16 }, (_, x) => {
      if (!at(x, y)) return ".";
      return at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1) ? String(tone(x, y)) : "0";
    }).join(""),
  );
}
// Pickaxe head: a thin arc (2px core) around the handle's base, outer edge light and inner edge dark.
const arcD = (x: number, y: number) => Math.hypot(x + 0.5 - 2, 13.5 - (y + 0.5)) - 11.2;
const arcA = (x: number, y: number) => Math.atan2(13.5 - (y + 0.5), x + 0.5 - 2) / (Math.PI / 2);
const PICKAXE = flat(
  (x, y) => Math.abs(arcD(x, y)) <= 1.75 && arcA(x, y) > 0.02 && arcA(x, y) < 0.98,
  (x, y) => (arcD(x, y) > 0 ? (Math.abs(arcA(x, y) - 0.5) < 0.18 ? 4 : 3) : 2),
);

const AXE = [
  "................",
  "....####........",
  "...#######......",
  "..#########.##..",
  "..############..",
  "..###########...",
  "...######.......",
  "....####........",
  ".....##.........",
];
const SHOVEL = [
  "................",
  "..........00000.",
  ".........044440.",
  "........0443330.",
  "........0433320.",
  "........0333220.",
  "........032220..",
  "........00000...",
];
const HOE = band([[2, 5], [2, 4], [3, 3], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [11, 2], [12, 3]], 4);

export function stick(p: Uint8ClampedArray, x: number, y: number, n: number, pal = {}) {
  const rows: string[] = Array.from({ length: 16 }, () => "................");
  const put = (cx: number, cy: number, c: string) => {
    if (cx < 0 || cy < 0 || cx > 15 || cy > 15) return;
    const r = rows[cy];
    if (c === "a" && r[cx] !== ".") return;
    rows[cy] = r.slice(0, cx) + c + r.slice(cx + 1);
  };
  for (let i = 0; i < n; i++) {
    const cx = x + i, cy = y - i;
    put(cx, cy, i % 4 === 2 ? "c" : "d");
    put(cx + 1, cy, i % 4 === 0 ? "c" : "b");
    put(cx - 1, cy, "a");
    put(cx + 2, cy, "a");
  }
  put(x - 1, y + 1, "a");
  put(x, y + 1, "a");
  put(x + n, y - n, "a");
  put(x + n + 1, y - n, "a");
  T(p, rows, pal);
}

const tool = (shape: string, m: Ramp): Painter => (p) => {
  const pal = { A: m };
  if (shape === "sword") return T(p, SWORD, pal, 3);
  if (shape === "pickaxe") {
    stick(p, 1, 14, 10);
    return T(p, PICKAXE, pal, 5);
  }
  if (shape === "axe") {
    stick(p, 1, 14, 11);
    return T(p, AXE, pal, 7);
  }
  if (shape === "shovel") {
    stick(p, 1, 14, 9);
    return T(p, SHOVEL, pal, 9);
  }
  stick(p, 1, 14, 11);
  T(p, HOE, pal, 11);
};

export const TOOL_PAINTERS: Record<string, Painter> = {};
for (const m of Object.keys(MAT))
  for (const s of ["sword", "pickaxe", "axe", "shovel", "hoe"]) TOOL_PAINTERS[`${m}_${s}`] = tool(s, MAT[m]);
