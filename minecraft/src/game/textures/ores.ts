import { def, texOf } from "./defs";
import { S, Tex, makeRng, mix, noiseFill, speckle, type Color } from "./paint";
import { bricks, ore, pebbles } from "./patterns";

const NETHER_GOLD: Color[] = [0xa36d0a, 0xe6a91b, 0xfcee4b, 0xfffa9e];

// Cluster shapes, 5-8 pixels each.
const CLUSTERS: (readonly (readonly [number, number])[])[] = [
  ".XX|XXX|XX.",
  "XX.|XXX|.XX",
  ".X.|XXX|.XX",
  "XXX|XX.|X..",
  ".XX.|XXXX|.X..",
  "XX..|XXXX|..X.",
  "XXX|XXX",
  ".XX|XXX|.X.",
].map((p) => p.split("|").flatMap((row, y) => [...row].flatMap((ch, x) => (ch === "X" ? [[x, y] as const] : []))));

// [outline, dark, mid, light, highlight], cluster count.
const ORE_LOOK: Record<string, [Color[], number]> = {
  coal: [[0x505050, 0x121212, 0x1f1f1f, 0x2e2e2e, 0x4c4c4c], 5],
  iron: [[0x6a4f3c, 0xa57f62, 0xcfa383, 0xe2bf9f, 0xf6e2cc], 4],
  copper: [[0x5e2c18, 0xa84c28, 0xd96c38, 0xf08f55, 0xffbd8e], 4],
  gold: [[0x6e4204, 0xc98610, 0xf2c21f, 0xfde150, 0xfffbc2], 4],
  redstone: [[0x4e0000, 0x990000, 0xd80808, 0xff2e2e, 0xff9c9c], 5],
  lapis: [[0x0a1a4e, 0x183891, 0x2354c0, 0x3b74e2, 0x9cbaff], 5],
  diamond: [[0x0a4c49, 0x1f9f98, 0x45d7cb, 0x8af0e5, 0xeafffd], 4],
  emerald: [[0x003f1a, 0x0b8a36, 0x1bc457, 0x58ee8a, 0xd4ffe3], 3],
};
const COPPER_TEAL = [0x3f9e7c, 0x6fd0aa];

// Ore clusters: outlined in a dark tone, lit on the top-left, shaded bottom-right, one bright pixel each.
function oreClusters(t: Tex, c: readonly Color[], seed: number, count: number, teal: boolean): void {
  const r = makeRng(seed * 13 + 5);
  const placed: [number, number][] = [];
  const all = new Set<string>();
  const groups: [number, number][][] = [];
  for (let tries = 0; tries < count * 40 && placed.length < count; tries++) {
    let shape = CLUSTERS[Math.floor(r() * CLUSTERS.length)];
    const w = Math.max(...shape.map(([x]) => x)) + 1;
    const h = Math.max(...shape.map(([, y]) => y)) + 1;
    if (r() < 0.5) shape = shape.map(([x, y]) => [w - 1 - x, y] as const);
    const ox = 1 + Math.floor(r() * (15 - w));
    const oy = 1 + Math.floor(r() * (15 - h));
    const cx = ox + w / 2;
    const cy = oy + h / 2;
    if (placed.some(([px, py]) => Math.abs(px - cx) < 5 && Math.abs(py - cy) < 5)) continue;
    placed.push([cx, cy]);
    const list = shape.map(([x, y]) => [ox + x, oy + y] as [number, number]);
    groups.push(list);
    for (const [x, y] of list) all.add(`${x},${y}`);
  }
  const has = (x: number, y: number) => all.has(`${x},${y}`);
  for (const list of groups)
    for (const [x, y] of list)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
        if (!has(x + dx, y + dy)) t.set(x + dx, y + dy, c[0]);
  for (const list of groups) {
    for (const [x, y] of list) {
      const lit = !has(x, y - 1) || !has(x - 1, y);
      const shade = !has(x, y + 1) || !has(x + 1, y);
      t.set(x, y, lit && !shade ? c[3] : shade && !lit ? c[1] : c[2]);
    }
    const top = list.reduce((a, b) => (b[0] + b[1] < a[0] + a[1] ? b : a));
    t.set(top[0], top[1], c[4]);
    if (teal) {
      const [x, y] = list[1 + Math.floor(r() * (list.length - 1))];
      t.set(x, y, COPPER_TEAL[Math.floor(r() * 2)]);
    }
  }
}

for (const [name, [c, count]] of Object.entries(ORE_LOOK)) {
  def(`${name}_ore`, (t, _r, s) => {
    t.copyFrom(texOf("stone"));
    oreClusters(t, c, s, count, name === "copper");
  });
  def(`deepslate_${name}_ore`, (t, _r, s) => {
    t.copyFrom(texOf("deepslate"));
    // Black coal needs a lighter rim to stand out on dark deepslate.
    oreClusters(t, name === "coal" ? [0x6a6b74, ...c.slice(1)] : c, s, count, name === "copper");
  });
}
def("nether_gold_ore", (t, _r, s) => {
  t.copyFrom(texOf("netherrack"));
  ore(t, NETHER_GOLD, s, 8);
});
def("nether_quartz_ore", (t, _r, s) => {
  t.copyFrom(texOf("netherrack"));
  ore(t, [0x9e8f86, 0xcfc5b9, 0xeae5de, 0xffffff], s, 7);
});

// Polished metal: light top-left frame, dark bottom-right frame, soft inner noise.
function metal(t: Tex, c: readonly Color[], seed: number): Tex {
  const n = c.length;
  noiseFill(t, c.slice(1, n - 1), seed, { cells: 2, grain: 0.25, contrast: 1 });
  t.hline(0, 15, 0, c[n - 1]).vline(0, 0, 15, c[n - 1]);
  t.hline(1, 15, 15, c[0]).vline(15, 1, 15, c[0]);
  t.hline(1, 14, 1, mix(c[n - 1], c[n - 2], 0.5)).vline(1, 1, 14, mix(c[n - 1], c[n - 2], 0.5));
  t.hline(2, 14, 14, c[1]).vline(14, 2, 14, c[1]);
  return t;
}

// 1.14+ storage block: 1px bevel (light top/left, dark bottom/right), mostly flat inner face
// that darkens toward the bottom-right. pal = [darkEdge, shade, base, light, lightEdge].
function storage(t: Tex, pal: readonly Color[], seed: number): Tex {
  const [dk, sh, base, li, le] = pal;
  const r = makeRng(seed);
  for (let y = 1; y < 15; y++)
    for (let x = 1; x < 15; x++) {
      const d = x + y + (r() - 0.5) * 3;
      t.set(x, y, d > 23 ? sh : d < 6 ? li : base);
    }
  t.hline(0, 14, 0, le).vline(0, 0, 14, le);
  t.hline(1, 15, 15, dk).vline(15, 1, 15, dk);
  t.set(15, 0, base).set(0, 15, base);
  return t;
}

def("iron_block", (t, _r, s) => {
  const pal = [0x9a9a9a, 0xc9c9c9, 0xdcdcdc, 0xececec, 0xffffff];
  storage(t, pal, s);
  // Two plates split by a faint seam, with rivet dots at the corners.
  t.hline(1, 14, 7, 0xc4c4c4).hline(1, 14, 8, 0xe9e9e9);
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13], [2, 10], [13, 10], [2, 5], [13, 5]] as const) t.set(x, y, 0xbcbcbc);
  for (const [x, y] of [[3, 3], [4, 3], [3, 10]] as const) t.set(x, y, 0xf6f6f6);
});
def("gold_block", (t, _r, s) => {
  const pal = [0xc1700a, 0xf2c227, 0xfbdd45, 0xfff07a, 0xfffcb6];
  storage(t, pal, s);
  // Small shine marks top-left, deeper shading at the bottom-right corner.
  for (const [x, y] of [[2, 2], [3, 2], [2, 3], [5, 3], [3, 6], [9, 3], [10, 3], [3, 9]] as const) t.set(x, y, 0xfffbd0);
  for (const [x, y] of [[13, 13], [12, 14], [14, 12], [14, 14]] as const) t.set(x, y, 0xe7a31d);
});
def("diamond_block", (t, _r, s) => {
  const pal = [0x1a8d88, 0x52d6cd, 0x75e6de, 0xa3f1ea, 0xe4fffc];
  storage(t, pal, s);
  // Faceted gem: concentric rhombus rings, lit on the top-left half and shaded bottom-right.
  for (let y = 1; y < 15; y++)
    for (let x = 1; x < 15; x++) {
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      const lit = x + y < 15;
      const ring = Math.floor(d);
      if (ring === 6 || ring === 2) t.set(x, y, lit ? 0xc6f8f2 : 0x3fbdb5);
      else if ((ring === 5 || ring === 1) && !lit) t.set(x, y, 0x5fd2c9);
    }
  for (const [x, y] of [[3, 3], [4, 3], [3, 4], [7, 2]] as const) t.set(x, y, 0xffffff);
});
def("emerald_block", (t, _r, s) => {
  const pal = [0x0a6b2a, 0x1fa94a, 0x2fc75d, 0x4fe17c, 0xa6ffc6];
  storage(t, pal, s);
  // Rows of small diagonal gem facets.
  for (let y = 2; y < 14; y++)
    for (let x = 2; x < 14; x++) {
      const u = (x + y) % 6;
      const v = (x - y + 18) % 6;
      if (u === 0 || v === 0) t.set(x, y, 0x17923d);
      else if (u === 1 && v < 3) t.set(x, y, 0x7ff0a3);
    }
  for (const [x, y] of [[3, 3], [4, 3], [3, 4]] as const) t.set(x, y, 0xd8ffe6);
});
def("lapis_block", (t, r, s) => {
  noiseFill(t, [0x1a3a8c, 0x1f4aa6, 0x2753b8, 0x2f61cc], s, { cells: 4, grain: 0.6, contrast: 1.3 });
  speckle(t, r, 0x5f86e0, 0.08);
  speckle(t, r, 0x163278, 0.06);
  t.hline(0, 14, 0, 0x4a73d4).vline(0, 0, 14, 0x4a73d4);
  t.hline(1, 15, 15, 0x122a6a).vline(15, 1, 15, 0x122a6a);
});
def("redstone_block", (t, r, s) => {
  noiseFill(t, [0x8f0d00, 0xa81300, 0xb81a06, 0xc8260f], s, { cells: 8, grain: 0.6 });
  for (let y = 1; y < 15; y += 3) for (let x = (y % 2) * 2 + 1; x < 15; x += 4) t.set(x, y, 0xe53a1c).set(x + 1, y, 0x6e0a00);
  speckle(t, r, 0xff5b3a, 0.03);
  t.hline(0, 14, 0, 0xd8331a).vline(0, 0, 14, 0xd8331a);
  t.hline(1, 15, 15, 0x5e0800).vline(15, 1, 15, 0x5e0800);
});
def("coal_block", (t, r, s) => {
  noiseFill(t, [0x0e0e0e, 0x151515, 0x1c1c1c, 0x232323], s, { cells: 8, grain: 0.7 });
  speckle(t, r, 0x363636, 0.07);
  t.hline(0, 14, 0, 0x343434).vline(0, 0, 14, 0x343434);
  t.hline(1, 15, 15, 0x080808).vline(15, 1, 15, 0x080808);
});
def("netherite_block", (t, _r, s) => {
  metal(t, [0x2b2627, 0x3a3536, 0x443e3f, 0x4d4646, 0x6b6262], s);
  t.hline(2, 13, 7, 0x312c2d).hline(2, 13, 8, 0x564e4f);
});

// Raw ore block: tightly packed rounded lumps of the material with dark creases.
function raw(t: Tex, c: readonly Color[], seed: number): void {
  pebbles(t, {
    grid: 4,
    extra: 3,
    gap: 0.6,
    gapColors: [c[0]],
    colors: c.slice(1, 4),
    light: 1.12,
    dark: 0.85,
    round: 0.3,
    grain: 0.1,
    seed,
  });
  const r = makeRng(seed + 1);
  for (let k = 0; k < 8; k++) t.set(Math.floor(r() * S), Math.floor(r() * S), c[4]);
}
def("raw_iron_block", (t, _r, s) => raw(t, [0x7a5c47, 0xa9876b, 0xc4a284, 0xd6b799, 0xeedac4], s));
def("raw_copper_block", (t, _r, s) => raw(t, [0x6a301a, 0xb4582f, 0xcf6d40, 0xe08752, 0x4fb08c], s));
def("raw_gold_block", (t, _r, s) => raw(t, [0x8a5404, 0xd99a14, 0xeeb825, 0xf8d23e, 0xfff3a0], s));

const AMETHYST = [0x4e3083, 0x6a48a8, 0x8562c2, 0x9a7ad5, 0xb99cea, 0xdcc8fb];
def("amethyst_block", (t, r, s) => {
  noiseFill(t, AMETHYST.slice(1, 5), s, { cells: 4, grain: 0.3, contrast: 1.3 });
  for (let k = 0; k < 7; k++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    for (let i = 0; i < 4; i++) t.set(x + i, y + i, AMETHYST[i % 2 ? 5 : 4]).set(x + i + 1, y + i, AMETHYST[0]);
  }
});
def("budding_amethyst", (t, r) => {
  t.copyFrom(texOf("amethyst_block"));
  for (let k = 0; k < 6; k++) {
    const x = 1 + Math.floor(r() * 13);
    const y = 1 + Math.floor(r() * 13);
    t.rect(x, y, 2, 2, AMETHYST[0]).set(x, y, 0x341f5c);
  }
});
function bud(t: Tex, h: number, w: number): void {
  t.clear();
  const spikes = w >= 3 ? [[8, h], [4, Math.ceil(h * 0.6)], [12, Math.ceil(h * 0.7)]] : [[8, h]];
  for (const [cx, hh] of spikes)
    for (let y = 0; y < hh; y++) {
      const ww = Math.max(1, Math.round(w * (1 - y / (hh + 1))));
      for (let x = cx - Math.floor(ww / 2); x < cx - Math.floor(ww / 2) + ww; x++)
        t.set(x, 15 - y, AMETHYST[1 + ((x + y) % 4)]);
      t.set(cx - Math.floor(ww / 2), 15 - y, AMETHYST[5]);
    }
}
def("small_amethyst_bud", (t) => bud(t, 4, 3));
def("medium_amethyst_bud", (t) => bud(t, 7, 3));
def("large_amethyst_bud", (t) => bud(t, 10, 4));
def("amethyst_cluster", (t) => bud(t, 13, 4));

const QUARTZ = [0xd6cdc2, 0xe3dcd2, 0xebe5de, 0xf1ece6, 0xfaf8f4];
function quartz(t: Tex, s: number): Tex {
  return noiseFill(t, QUARTZ.slice(1, 4), s, { cells: 4, grain: 0.3, contrast: 0.8 });
}
def("quartz_block_side", (t, _r, s) => void quartz(t, s));
def("quartz_block_bottom", (t, _r, s) => void quartz(t, s));
def("quartz_block_top", (t, _r, s) => {
  quartz(t, s);
  t.border(QUARTZ[0]).hline(1, 14, 1, QUARTZ[4]).vline(1, 1, 14, QUARTZ[4]);
});
def("quartz_pillar", (t, _r, s) => {
  quartz(t, s);
  for (let y = 0; y < S; y++) t.set(0, y, QUARTZ[0]).set(1, y, QUARTZ[4]).set(14, y, QUARTZ[0]).set(15, y, QUARTZ[0]).set(5, y, QUARTZ[1]).set(10, y, QUARTZ[1]);
});
def("quartz_pillar_top", (t, _r, s) => {
  quartz(t, s);
  t.border(QUARTZ[0]).border(QUARTZ[4], 1).border(QUARTZ[0], 4).border(QUARTZ[4], 5);
});
def("chiseled_quartz_block", (t, _r, s) => {
  quartz(t, s);
  t.hline(0, 15, 0, QUARTZ[4]).hline(0, 15, 1, QUARTZ[0]).hline(0, 15, 14, QUARTZ[4]).hline(0, 15, 15, QUARTZ[0]);
  for (let y = 4; y < 12; y++) for (let x = 2; x < 14; x++) if ((x + y) % 4 === 0 || (x - y + 16) % 4 === 0) t.set(x, y, QUARTZ[0]);
});
def("chiseled_quartz_block_top", (t, _r, s) => {
  quartz(t, s);
  t.border(QUARTZ[0]).border(QUARTZ[4], 1);
  t.rect(5, 5, 6, 6, QUARTZ[0]).rect(6, 6, 4, 4, QUARTZ[4]).rect(7, 7, 2, 2, QUARTZ[1]);
});
def("quartz_bricks", (t, _r, s) =>
  void bricks(t, { bw: 8, bh: 4, offset: 4, mortar: QUARTZ[0], colors: QUARTZ.slice(1, 4), seed: s, bevel: 0.03 }),
);
