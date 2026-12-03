import { type Painter, type Px, type Ramp, DYE as DYE_COLORS, T, rampOf, set, mix, COLORS } from "./items-paint";
import { BALL, BOOK, DYE, EMERALD, GEM, NUGGET, PILE, ROD, SHARD, SHEET, STAR, TEAR, blob, speckle } from "./items-shapes";
import { MAT, stick } from "./items-tools";

const COPPER: Ramp = ["#4a1e10", "#9a4a2c", "#c86a43", "#e7895f", "#fcae86"];
const NETH: Ramp = ["#120e10", "#2e2729", "#433b3d", "#5d555a", "#7c7278"];

type V = readonly [number, number];
function inPoly(x: number, y: number, q: readonly V[]): boolean {
  let hit = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const [xi, yi] = q[i], [xj, yj] = q[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
// Faces drawn in order; a pixel takes the first face that covers its center. Then a dark outline around the whole shape.
function faces(p: Px, list: readonly [readonly V[], (x: number, y: number) => string][], outline: string) {
  const filled = new Uint8Array(256);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++)
      for (const [q, col] of list)
        if (inPoly(x + 0.5, y + 0.5, q)) {
          set(p, x, y, col(x, y));
          filled[y * 16 + x] = 1;
          break;
        }
  const f = (x: number, y: number) => x >= 0 && y >= 0 && x < 16 && y < 16 && filled[y * 16 + x] === 1;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) if (!f(x, y) && (f(x - 1, y) || f(x + 1, y) || f(x, y - 1) || f(x, y + 1))) set(p, x, y, outline);
}
// Ingot: a bar lying diagonally, lit top face with a bright bevel on its front edge, a mid-tone front side and a dark end.
const ingot = (m: Ramp): Painter => (p) => {
  const T0: V = [1.2, 8.7], T1: V = [11.2, 3.7], T2: V = [14.8, 5.5], T3: V = [4.8, 10.5];
  const B0: V = [1.2, 10.9], B2: V = [14.8, 7.9], B3: V = [4.8, 12.9];
  // Signed distance (in pixels) from the line a-b, positive toward the viewer.
  const dist = (a: V, b: V) => (x: number, y: number) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    return ((x + 0.5 - a[0]) * -dy + (y + 0.5 - a[1]) * dx) / Math.hypot(dx, dy);
  };
  const back = dist(T0, T1), front = dist(T3, T2);
  faces(p, [
    [[T0, T1, T2, T3], (x, y) => (front(x, y) > -1 ? m[4] : back(x, y) < 1.1 ? m[4] : m[3])],
    [[T3, T2, B2, B3], (x, y) => (front(x, y) > 1.6 ? m[1] : m[2])],
    [[T0, T3, B3, B0], () => m[1]],
  ], m[0]);
};
// Raw ore chunk: round lumps painted back to front, each lit from the top left with a bright spot,
// a darker crease where it sits on the lumps behind it, and one dark outline around the whole cluster.
const RAW_LUMPS: readonly [number, number, number][] = [
  [10.5, 5, 3.3], [5.2, 6.2, 3.4], [12, 10, 2.9], [3.6, 10.6, 2.6], [8, 10.2, 3.9],
];
const lumps = (list: readonly (readonly [number, number, number])[], m: Ramp, fleck?: string, n = 3): Painter => (p) => {
  const owner = new Int8Array(256).fill(-1);
  list.forEach(([cx, cy, rr], k) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
        if (d > rr) continue;
        const under = owner[y * 16 + x] >= 0;
        owner[y * 16 + x] = k;
        const lit = -(dx + dy) / (rr * 1.3) + (1 - d / rr) * 0.3;
        let c = Math.hypot(dx + rr * 0.4, dy + rr * 0.4) < 0.9 ? m[4] : lit > 0.25 ? m[3] : lit > -0.25 ? m[2] : m[1];
        if (under && d > rr - 1) c = mix(m[0], m[1], 0.5);
        set(p, x, y, c);
      }
  });
  const f = (x: number, y: number) => x >= 0 && y >= 0 && x < 16 && y < 16 && owner[y * 16 + x] >= 0;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) if (!f(x, y) && (f(x - 1, y) || f(x + 1, y) || f(x, y - 1) || f(x, y + 1))) set(p, x, y, m[0]);
  if (fleck) speckle(p, fleck, n, 82);
};
const raw = (m: Ramp, fleck: string) => lumps(RAW_LUMPS, m, fleck);
const COAL_LUMPS: readonly [number, number, number][] = [[9.5, 5.6, 3.4], [5.4, 7.4, 3.6], [11, 10, 3.2], [6.6, 11, 3.4]];
const WART_LUMPS: readonly [number, number, number][] = [[5.4, 5.6, 2.9], [10.6, 5.4, 2.9], [3.8, 10.4, 2.6], [12.2, 10.2, 2.6], [8, 9.4, 3.3]];
const nugget = (m: Ramp): Painter => (p) => T(p, NUGGET, { A: m });
const pile = (m: Ramp | string, fleck?: string, seed = 83): Painter => (p) => {
  blob(PILE, m, seed)(p);
  if (fleck) speckle(p, fleck, 8, seed + 1);
};
const ball = (m: Ramp | string, seed = 84, hi = true): Painter => (p) => {
  blob(BALL, m, seed)(p);
  if (hi) {
    const r = typeof m === "string" ? rampOf(m) : m;
    set(p, 5, 5, r[4]);
    set(p, 6, 5, r[4]);
    set(p, 5, 6, r[4]);
  }
};

const BONE = [
  "................",
  "..........000...",
  ".........0##0...",
  "........0##0#0..",
  "........0#####0.",
  ".......0#####0..",
  "......0###00....",
  ".....0###0......",
  "....0###0.......",
  "..00###0........",
  ".0#####0........",
  "0#0##0..........",
  ".0##0...........",
  "..00............",
  "................",
  "................",
];

const FEATHER = [
  "................",
  "...........000..",
  "..........0###0.",
  ".........0####0.",
  "........0#####0.",
  ".......0#####0..",
  "......0#####0...",
  ".....0#####0....",
  "....0#####0.....",
  "....0####0......",
  "....0###0.......",
  "...q0000........",
  "..q.............",
  ".q..............",
  "................",
  "................",
];

const STRING = [
  "................",
  "................",
  "..........ss....",
  ".........s..s...",
  "........s....s..",
  "........s.......",
  ".........s......",
  "..........s.....",
  ".........s......",
  "......ss.s......",
  ".....s..s.......",
  "....s...........",
  "...s............",
  "..s.............",
  "................",
  "................",
];

const HIDE = [
  "................",
  "................",
  "..00......00....",
  "..0#0000000#0...",
  "...0#######0....",
  "...0########0...",
  "..0#########0...",
  "..0##########0..",
  "..0##########0..",
  "...0#########0..",
  "...0########0...",
  "..0#########0...",
  "..0#0000000#0...",
  "..00.......00...",
  "................",
  "................",
];

const SCRAP = [
  "................",
  "................",
  "................",
  "....0000000.....",
  "...0#######0....",
  "..0#########0...",
  "..0##########0..",
  ".0###########0..",
  ".0###########0..",
  ".0##########0...",
  "..0#########0...",
  "...0#######0....",
  "....0000000.....",
  "................",
  "................",
  "................",
];

const KEY = [
  "................",
  "................",
  "..........0000..",
  ".........0#%%#0.",
  "........0#0000#0",
  "........0%0..0%0",
  "........0%0..0%0",
  "........0#0000#0",
  ".......0#0#%%#0.",
  "......0#0.0000..",
  ".....0#0........",
  "..0.0#0.........",
  ".0#0#0..........",
  "0#0#0...........",
  ".0#0............",
  "..0.............",
];

const TAG = [
  "................",
  "................",
  "................",
  "..ss............",
  ".s..s...........",
  ".s...0000000000.",
  "..s.0#########0.",
  "...s0#0#######0.",
  "....0#########0.",
  "....0#########0.",
  ".....0########0.",
  "......00000000..",
  "................",
  "................",
  "................",
  "................",
];

const LEAD = [
  "................",
  "................",
  ".....000000.....",
  "....0######0....",
  "...0##0000##0...",
  "..0##0....0##0..",
  "..0#0......0#0..",
  "..0#0......0#0..",
  "..0##0....0##0..",
  "...0##0000##0...",
  "....0######0....",
  ".....00000#0....",
  "..........0#0...",
  "...........0#0..",
  "............00..",
  "................",
];

const SADDLE = [
  "................",
  "................",
  "................",
  "......0000......",
  "...000####000...",
  "..0##########0..",
  ".0############0.",
  ".0####0000####0.",
  ".0###0%%%%0###0.",
  "..000.0%%0.000..",
  "......0%%0......",
  "......0ii0......",
  "......0000......",
  "................",
  "................",
  "................",
];

const BRICK = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "...0000000000...",
  "..04444444430...",
  ".0433333333220..",
  ".03333333332210.",
  ".02222222222110.",
  ".01111111111110.",
  "..000000000000..",
  "................",
  "................",
  "................",
  "................",
];

const HONEYCOMB = [
  "................",
  "................",
  "....00000000....",
  "...0##0##0##0...",
  "..0##0##0##0#0..",
  "..0#0##0##0##0..",
  "..00##0##0##00..",
  "..0##0##0##0#0..",
  "..0#0##0##0##0..",
  "..00##0##0##00..",
  "..0##0##0##0#0..",
  "...0#0##0##00...",
  "....00000000....",
  "................",
  "................",
  "................",
];

const CRYSTALS = [
  "................",
  "................",
  ".......0........",
  "......040...0...",
  ".....0420..040..",
  "..0..0420.04320.",
  ".040.0320.0320..",
  ".0420.020.020...",
  "..0320020020.0..",
  "...02202202.040.",
  "....0222220020..",
  ".....022220.0...",
  "......0000......",
  "................",
  "................",
  "................",
];

const AMETHYST = [
  "................",
  "................",
  "........00......",
  ".......0440.....",
  "......04320.....",
  "..00..04320.....",
  ".0440.04320..00.",
  ".0432004320.0430",
  "..043204321043 0",
  "..0432032103210.",
  "...03203210320..",
  "....0322221 0...",
  ".....022110.....",
  "......0000......",
  "................",
  "................",
];

const WIND = [
  "................",
  "................",
  ".....000000.....",
  "....0######0....",
  "...0##0000##0...",
  "..0##0####0#0...",
  "..0#0##00##0#0..",
  "..0#0#0..0#0#0..",
  "..0#0#0.0##0#0..",
  "..0#0##00#0##0..",
  "..0#0####0##0...",
  "...0##000##0....",
  "....0#####0.....",
  ".....00000......",
  "................",
  "................",
];

const SKULL_BOTTLE = [
  "................",
  ".......00.......",
  "......0kk0......",
  ".......gg.......",
  "......g%%g......",
  ".....g%%%%g.....",
  "....g%%%%%%g....",
  "....g%sss%%g....",
  "....g%sKsKsg....",
  "....g%sssss g...",
  "....g%%s.s%g....",
  ".....g%%%%g.....",
  "......gggg......",
  "................",
  "................",
  "................",
];

const book = (cover: Ramp, extra?: (p: Px) => void): Painter => (p) => {
  T(p, BOOK, { B: cover, p: "#e8e2d0" }, 91);
  for (let y = 3; y < 13; y++) set(p, 3, y, cover[0]);
  for (let x = 4; x < 12; x++) set(p, x, 12, "#e8e2d0");
  if (extra) extra(p);
};

const RED_COVER = rampOf("#8e3a2a", "#2a0e08");

export const MATERIAL_PAINTERS: Record<string, Painter> = {
  stick: (p) => stick(p, 3, 12, 10, { S: ["#3a2a0e", "#5e4520", "#896727", "#a88a52", "#c2a46c"] }),
  debug_stick: (p) => stick(p, 3, 12, 10, { S: ["#3a2a0e", "#5e4520", "#896727", "#a88a52", "#c2a46c"] }),
  coal: lumps(COAL_LUMPS, ["#040404", "#151515", "#232323", "#363636", "#6a6a6a"], "#4a4a4a", 4),
  charcoal: lumps(COAL_LUMPS, ["#0e0905", "#271c13", "#3a2b1f", "#52402f", "#7e6650"], "#5c4836", 4),
  diamond: (p) => T(p, GEM, { A: MAT.diamond }),
  emerald: (p) => T(p, EMERALD, { A: ["#00361a", "#00863c", "#17c65a", "#41f384", "#b2ffd0"] }),
  lapis_lazuli: (p) => {
    T(p, GEM, { A: ["#0e1d5a", "#1c3aa0", "#2a52c8", "#4a74e2", "#86a6f4"] });
    speckle(p, "#c8b452", 3, 103);
  },
  quartz: (p) => T(p, CRYSTALS, { A: ["#5e5048", "#b8aca0", "#dcd2c6", "#ece6dc", "#ffffff"] }),
  iron_ingot: ingot(MAT.iron),
  gold_ingot: ingot(MAT.golden),
  copper_ingot: ingot(COPPER),
  netherite_ingot: ingot(NETH),
  brick: (p) => T(p, BRICK, { A: rampOf("#a4523a", "#3a140a") }),
  nether_brick: (p) => T(p, BRICK, { A: rampOf("#4a2026", "#160608") }),
  resin_brick: (p) => T(p, BRICK, { A: rampOf("#f08a34", "#5a2208") }),
  raw_iron: raw(["#3a261c", "#86624c", "#b88a6c", "#d6ab8c", "#f0d2bc"], "#9a7058"),
  raw_gold: raw(["#4a2a00", "#b06a10", "#e0a420", "#f6d23c", "#fff3a0"], "#9a5a0c"),
  raw_copper: raw(["#43190c", "#8e3f22", "#c0603a", "#e08458", "#f6b08a"], "#7a3418"),
  iron_nugget: nugget(MAT.iron),
  gold_nugget: nugget(MAT.golden),
  netherite_scrap: (p) => {
    lumps(COAL_LUMPS, ["#160c09", "#3a2620", "#57392f", "#6e4c40", "#8e6c5e"])(p);
    for (const [x, y] of [[4, 6], [5, 7], [9, 4], [10, 5], [11, 6], [6, 11], [7, 12], [12, 10], [12, 11]]) set(p, x, y, "#2a1a14");
  },
  redstone: pile(rampOf("#c01010", "#3a0000"), "#ff4a3a"),
  glowstone_dust: pile(rampOf("#d8a040", "#4a3010"), "#fff07a", 85),
  gunpowder: pile(rampOf("#646464", "#1e1e1e"), "#3a3a3a", 86),
  sugar: pile(rampOf("#e8e8f0", "#8a8a96"), "#ffffff", 87),
  blaze_powder: pile(rampOf("#e88a10", "#5a2a00"), "#fff07a", 88),
  bone_meal: pile(rampOf("#d8d8cc", "#6a6a60"), "#ffffff", 89),
  string: (p) => T(p, STRING, { s: "#ececec" }),
  feather: (p) => T(p, FEATHER, { A: ["#7a7a7a", "#c8c8c8", "#e0e0e0", "#f2f2f2", "#ffffff"], q: "#9a9a9a" }, 105),
  flint: (p) => {
    const c: V = [7.2, 7.4], P: V[] = [[8.5, 1], [12.8, 6], [12.2, 11.5], [8.5, 14.6], [3.6, 13], [2.6, 7.6], [5, 3.6]];
    const tri = (i: number) => [c, P[i], P[(i + 1) % P.length]] as const;
    const tones = ["#8a8a8a", "#4a4a4a", "#303030", "#222222", "#3a3a3a", "#5c5c5c", "#747474"];
    faces(p, tones.map((t, i) => [tri(i), () => t] as const), "#0e0e0e");
    for (const [x, y] of [[7, 2], [8, 3], [5, 5], [4, 7]]) set(p, x, y, "#b0b0b0");
  },
  leather: (p) => T(p, HIDE, { A: rampOf("#a0583a", "#3a1a0c") }, 107),
  rabbit_hide: (p) => T(p, HIDE, { A: rampOf("#c8a080", "#4a3020") }, 108),
  bone: (p) => T(p, BONE, { A: ["#5a5448", "#c8c4b0", "#e2dece", "#f2efe4", "#ffffff"] }, 109),
  slime_ball: ball(["#2a6a1e", "#5aa63e", "#7ec86a", "#9ae088", "#c8f8b8"]),
  ender_pearl: (p) => {
    ball(["#06201c", "#0c4a42", "#1a6e62", "#2a9a86", "#6ad8c0"])(p);
    set(p, 7, 7, "#0a3832"); set(p, 8, 8, "#0a3832");
  },
  ender_eye: (p) => {
    ball(["#06201c", "#2a7a5a", "#4aa070", "#7ac890", "#c8f0d0"])(p);
    for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) set(p, x, y, "#0a2a1e");
    set(p, 7, 7, "#2a6a3a"); set(p, 8, 7, "#2a6a3a");
  },
  magma_cream: (p) => {
    ball(rampOf("#c84a10", "#3a0e00"))(p);
    speckle(p, "#fcd23a", 6, 110);
    speckle(p, "#3a1a0a", 4, 111);
  },
  fire_charge: (p) => {
    ball(["#0e0a08", "#2a1e18", "#3e2e22", "#523e2e", "#6a5038"], 112, false)(p);
    speckle(p, "#fc9a10", 7, 113);
    speckle(p, "#fcd23a", 3, 114);
  },
  snowball: ball(["#8a9aa8", "#dce6ee", "#eef4f8", "#f8fcff", "#ffffff"]),
  clay_ball: ball(["#5a6070", "#8a90a4", "#a4aab8", "#bcc0cc", "#d4d8e0"]),
  heart_of_the_sea: (p) => {
    ball(["#0a1a4a", "#1a3a9a", "#2a5ad0", "#4a86ec", "#a6d0ff"], 115)(p);
    for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) set(p, x, y, (x + y) & 1 ? "#58e0e0" : "#2ab0c0");
  },
  ghast_tear: (p) => T(p, TEAR, { A: ["#4a7a8a", "#a6dce6", "#d0f2f6", "#e8fcff", "#ffffff"] }),
  blaze_rod: (p) => T(p, ROD, { A: ["#6a3200", "#d48a00", "#fcc200", "#fce64a", "#fffcb0"] }),
  breeze_rod: (p) => {
    T(p, ROD, { A: ["#3a3060", "#7a70b0", "#a8a0d8", "#c8c4ec", "#ece8ff"] });
    for (let i = 2; i < 13; i += 3) set(p, 13 - i, i + 1, "#5a4a98");
  },
  wind_charge: (p) => T(p, WIND, { A: ["#3a4a70", "#8aa0d0", "#b0c4ec", "#d4e0f8", "#f4f8ff"] }, 116),
  trial_key: (p) => T(p, KEY, { A: COPPER, B: ["#1e3a2e", "#3e7a5a", "#5aa67a", "#7ac89a", "#a6e8c0"] }, 117),
  ominous_trial_key: (p) => T(p, KEY, { A: ["#0a1e1e", "#1e4848", "#2e6a6a", "#4a8a8a", "#7ab0b0"], B: ["#2a0a0a", "#7a1e1e", "#a83030", "#d05050", "#f08080"] }, 118),
  ominous_bottle: (p) => T(p, SKULL_BOTTLE, { B: ["#0a1a1e", "#1e3a42", "#2a5a62", "#3a7a82", "#5a9aa2"], g: "#2a4a52", k: "#3a2a1a", 0: "#1a120a", s: "#d8d8d0", K: "#000000" }, 119),
  nether_star: (p) => T(p, STAR, { A: ["#8a8aa0", "#dcdce8", "#f0f0f8", "#ffffff", "#ffffff"] }, 120),
  paper: (p) => T(p, SHEET, { A: ["#7a7a6a", "#d8d8cc", "#ececdc", "#f4f4e8", "#ffffff"] }, 121),
  book: book(rampOf("#6a3a1e", "#2a1408")),
  writable_book: book(rampOf("#6a3a1e", "#2a1408"), (p) => {
    for (let i = 0; i < 6; i++) set(p, 9 + (i >> 1), 9 - i, i < 2 ? "#3a3a3a" : "#ffffff");
  }),
  written_book: book(rampOf("#6a3a1e", "#2a1408"), (p) => {
    for (let x = 6; x < 11; x++) set(p, x, 6, "#e8c43a");
  }),
  enchanted_book: book(rampOf("#7a2a8a", "#2a0a30"), (p) => {
    for (let x = 6; x < 11; x++) set(p, x, 6, "#e8c43a");
    set(p, 8, 5, "#e8c43a"); set(p, 8, 7, "#e8c43a");
  }),
  knowledge_book: book(RED_COVER, (p) => {
    set(p, 7, 6, "#e8c43a"); set(p, 8, 6, "#e8c43a"); set(p, 7, 7, "#e8c43a"); set(p, 8, 7, "#e8c43a");
  }),
  name_tag: (p) => T(p, TAG, { A: rampOf("#c8a87a", "#4a3a20"), s: "#d8d8d8" }, 122),
  lead: (p) => T(p, LEAD, { A: rampOf("#8a6a3e", "#2e200e") }, 123),
  saddle: (p) => T(p, SADDLE, { A: rampOf("#8a4a22", "#2a1206"), B: rampOf("#6a3a1a"), i: "#c8c8c8" }, 124),
  prismarine_shard: (p) => T(p, SHARD, { A: ["#1e4a42", "#3e8a7a", "#5ab0a0", "#7ad0c0", "#b0ece0"] }),
  prismarine_crystals: (p) => T(p, CRYSTALS, { A: ["#3a5a52", "#8ab8a8", "#b8dccc", "#d8f0e4", "#ffffff"] }),
  honeycomb: (p) => T(p, HONEYCOMB, { A: rampOf("#e8a024", "#5a3200") }, 125),
  amethyst_shard: (p) => T(p, AMETHYST, { A: ["#2e1a4a", "#6a3e9a", "#9a6ad0", "#c094f0", "#ead0ff"] }),
  echo_shard: (p) => T(p, SHARD, { A: ["#020e12", "#0a3038", "#0e5058", "#1a7a80", "#4ad8dc"] }),
  ink_sac: (p) => T(p, TEAR, { A: ["#08080e", "#1e1e2a", "#2e2e3e", "#42425a", "#5a5a78"] }),
  glow_ink_sac: (p) => T(p, TEAR, { A: ["#0a2a2a", "#1e8a7a", "#3ec8b0", "#7af0d8", "#d0fff4"] }),
  phantom_membrane: (p) => T(p, HIDE, { A: ["#4a4a5a", "#a8a0b8", "#c8c0d0", "#dcd8e4", "#f0ecf6"] }, 126),
  shulker_shell: (p) => T(p, HIDE.map((r, y) => (y > 8 ? r.replace(/[#0]/g, ".") : r)), { A: rampOf("#946794", "#2e1a2e") }, 127),
  turtle_scute: (p) => T(p, SCRAP, { A: ["#1e3d12", "#3a7a26", "#4fa03a", "#6cc04e", "#94dc70"] }, 128),
  armadillo_scute: (p) => T(p, SCRAP, { A: rampOf("#a86a6a", "#3a1e1e") }, 129),
  rabbit_foot: (p) =>
    T(p, [
      "................",
      "................",
      ".........000....",
      "........0###0...",
      "........0###0...",
      ".......0####0...",
      ".......0###0....",
      "......0####0....",
      ".....0####0.....",
      "....0%####0.....",
      "...0%%###0......",
      "..0%%%##0.......",
      "..0%%%%0........",
      "...0000.........",
      "................",
      "................",
    ], { A: rampOf("#c8a07a", "#4a3020"), B: rampOf("#e8d8c8") }, 130),
  nautilus_shell: (p) =>
    T(p, [
      "................",
      "................",
      ".....000000.....",
      "...00######00...",
      "..0###%%%%###0..",
      "..0##%%##%%##0..",
      ".0##%%#00#%%##0.",
      ".0##%#0..0#%##0.",
      ".0##%#0..0%%##0.",
      ".0##%%#00%%###0.",
      "..0##%%%%%###0..",
      "..0###########0.",
      "...00#######00..",
      ".....0000000....",
      "................",
      "................",
    ], { A: rampOf("#e8dcc8", "#6a5a48"), B: rampOf("#c8784a") }, 131),
  disc_fragment_5: (p) =>
    T(p, [
      "................",
      "................",
      "................",
      "....0000000.....",
      "...0#######0....",
      "..0#########0...",
      "..0##########0..",
      "..0#########0...",
      "...0#######0....",
      "....0#####0.....",
      ".....0###0......",
      "......000.......",
      "................",
      "................",
      "................",
      "................",
    ], { A: ["#060606", "#141414", "#1e1e1e", "#2e2e2e", "#4a4a4a"] }, 132),
  nether_wart: lumps(WART_LUMPS, ["#2a0406", "#6a0e12", "#981c1e", "#c0302c", "#e86050"]),
};

for (const c of COLORS)
  MATERIAL_PAINTERS[`${c}_dye`] = (p) => T(p, DYE, { A: rampOf(DYE_COLORS[c], mix(DYE_COLORS[c], "#000000", 0.75)), B: rampOf(mix(DYE_COLORS[c], "#ffffff", 0.3)) }, 140);
MATERIAL_PAINTERS.scute = MATERIAL_PAINTERS.turtle_scute;
