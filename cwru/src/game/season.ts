// The only source of "what time of year is it": today's date in Cleveland, and what plants look like on it.
//
//   ?date=2026-10-20 (or 10-20)   look at any day      ?season=spring|summer|fall|winter   a typical day of one
//
// Everything is a smooth function of the calendar day, with no random state, so every player sees the same campus and
// it changes a little each day. Dates are typical for Cleveland (USDA 6b): leaf-out late April to mid May, colour
// from late September, peak about October 18-25, bare by mid to late November (see memory/cwru-trees.md).
//
//   DAY                 day of the year, 1..365
//   seasonAt()          lawns, hedges, flower beds, ivy, fallen leaves: colours and amounts
//   foliage(sp, j)      one tree (or shrub) of a species: how leafy, and its colours
//   currentSeason()     spring / summer / fall / winter, for things that only need that (wildlife, clothes, sky)

import * as THREE from "three";
import type { TreeSpecies } from "./contracts";

export type Season = "spring" | "summer" | "fall" | "winter";

const CUM = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
/** Day of the year (1..365, leap days ignored) for a month 1..12 and day of the month. */
export const doyOf = (m: number, d: number) => Math.min(365, CUM[Math.min(12, Math.max(1, m)) - 1] + d);

const PRESET: Record<Season, [number, number]> = { spring: [5, 3], summer: [7, 10], fall: [10, 22], winter: [1, 15] };

function readDate(): { m: number; d: number } {
  try {
    if (typeof location !== "undefined") {
      const q = new URLSearchParams(location.search);
      const m = /^(?:\d{4}-)?(\d{1,2})-(\d{1,2})$/.exec(q.get("date") ?? "");
      if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) return { m: +m[1], d: +m[2] };
      const s = PRESET[(q.get("season") ?? "") as Season];
      if (s) return { m: s[0], d: s[1] };
    }
    const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "numeric", day: "numeric" }).formatToParts(new Date());
    const g = (t: string) => Number(p.find((x) => x.type === t)?.value);
    if (g("month") && g("day")) return { m: g("month"), d: g("day") };
  } catch {
    // fall through to the device's own clock
  }
  const n = new Date();
  return { m: n.getMonth() + 1, d: n.getDate() };
}
/** Today in Cleveland (or the ?date= override), fixed for the session. */
export const TODAY = readDate();
export const DAY = doyOf(TODAY.m, TODAY.d);

/** Dec-Mar winter, to May 9 spring, to Oct 7 summer, then fall. */
export function currentSeason(): Season {
  if (DAY >= 335 || DAY <= 90) return "winter";
  if (DAY <= 129) return "spring";
  return DAY <= 280 ? "summer" : "fall";
}

// ---- small curves
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Piecewise-linear over the year through [day, value] points, wrapping at New Year. */
export function overYear(pts: readonly (readonly [number, number])[], day = DAY): number {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [a, va] = pts[i], [b0, vb] = pts[(i + 1) % n], b = i === n - 1 ? b0 + 365 : b0;
    for (const d of [day, day + 365]) if (d >= a && d <= b) return va + ((vb - va) * (d - a)) / (b - a || 1);
  }
  return pts[0][1];
}
/** Same for colours: [day, sRGB hex]. */
export function colorOverYear(pts: readonly (readonly [number, number])[], day = DAY, out = new THREE.Color()): THREE.Color {
  const n = pts.length, c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [a, ca] = pts[i], [b0, cb] = pts[(i + 1) % n], b = i === n - 1 ? b0 + 365 : b0;
    for (const d of [day, day + 365]) if (d >= a && d <= b) return out.setHex(ca).lerp(c.setHex(cb), (d - a) / (b - a || 1));
  }
  return out.setHex(pts[0][1]);
}

// ---- trees ------------------------------------------------------------------------------------------------------

type Pheno = {
  out: [number, number]; // leaves open .. full
  turn: [number, number]; // first colour .. peak
  drop: [number, number]; // first leaves down .. bare
  hold?: [number, number]; // fraction of dead leaves that hang on past drop[1], and the day the last go
  spread?: number; // days one tree may run ahead of or behind another (default 6)
  bloom?: { on: [number, number]; off: [number, number]; col: number[]; k: number }; // flowers: opening, falling, colours, fullness
  fresh: number[]; // new leaves
  summer: number[];
  fall: number[]; // one per tree
  petals?: boolean; // flowers fall as a carpet
};

// Days: Apr 1 = 91, May 1 = 121, Jun 1 = 152, Sep 15 = 258, Oct 1 = 274, Oct 15 = 288, Nov 1 = 305, Nov 15 = 319, Dec 1 = 335.
const PHENO: Partial<Record<TreeSpecies, Pheno>> = {
  // red, sugar and Freeman maples: a red haze of flowers in April, then scarlet to orange
  maple: { out: [113, 134], turn: [269, 291], drop: [291, 317], bloom: { on: [95, 102], off: [112, 120], col: [0xa0584a, 0xa8644c], k: 0.14 }, fresh: [0x8ab84e, 0x9aa850], summer: [0x4c8a32, 0x4f8f36, 0x5a9638], fall: [0xb8301c, 0xd4561e, 0xe08a24, 0xa82820, 0xdc7a22, 0xc4421e] },
  // Norway maple: chartreuse flowers, green late, plain yellow in early November
  norway: { out: [110, 128], turn: [286, 306], drop: [305, 323], bloom: { on: [108, 112], off: [118, 126], col: [0xa8b45c], k: 0.35 }, fresh: [0x90ba4c], summer: [0x417a2e, 0x467f32], fall: [0xd8b02a, 0xd0a22c, 0xc8a83a] },
  // oaks: last out, last to turn, russet, and many keep dead leaves past Christmas
  oak: { out: [122, 143], turn: [281, 306], drop: [304, 336], hold: [0.16, 420], spread: 9, bloom: { on: [119, 124], off: [132, 138], col: [0xb0a850], k: 0.25 }, fresh: [0x9ab858, 0xa8a45a, 0x8aa84e], summer: [0x3f7432, 0x46793a, 0x3c6e30], fall: [0x7e4a28, 0x74522e, 0x86402a, 0x7e6034, 0x80452a] },
  honeylocust: { out: [126, 146], turn: [260, 282], drop: [281, 303], fresh: [0xa8c860, 0xb0cc66], summer: [0x76a43e, 0x80aa44], fall: [0xe0c030, 0xd8b82c, 0xe2c840] },
  plane: { out: [122, 144], turn: [276, 302], drop: [298, 328], fresh: [0x94bc54], summer: [0x5a8c3a, 0x62923e], fall: [0xa8843a, 0x9a7a36, 0xb09040] },
  elm: { out: [110, 132], turn: [273, 296], drop: [294, 315], bloom: { on: [88, 94], off: [102, 110], col: [0x7a4a3c], k: 0.2 }, fresh: [0x86ba4a, 0x9ac05a], summer: [0x4e8636, 0x568c3a], fall: [0xd0b038, 0xc8a83a] },
  linden: { out: [117, 136], turn: [270, 292], drop: [289, 311], fresh: [0x7db446, 0x86ba4a], summer: [0x4a8a38, 0x52903a], fall: [0xc8b03a, 0xb8a83a] },
  // ginkgo: gold all at once, then every leaf down within a few days
  ginkgo: { out: [118, 138], turn: [293, 308], drop: [311, 316], spread: 2, fresh: [0x9ac85a], summer: [0x6aa040, 0x72a646], fall: [0xf2ce28, 0xecc824] },
  tulip: { out: [108, 130], turn: [264, 290], drop: [287, 309], fresh: [0x9cc45a], summer: [0x528e38], fall: [0xdab42c, 0xd2a830] },
  // Wade Lagoon's cherries and the campus ones: white-pink from about April 20
  cherry: { out: [116, 134], turn: [270, 292], drop: [289, 310], spread: 4, bloom: { on: [103, 110], off: [121, 129], col: [0xf6d4de, 0xf2b6cc, 0xf8e4ea], k: 0.85 }, petals: true, fresh: [0x8aac4a, 0x96a04c], summer: [0x4a8238, 0x50883c], fall: [0xd0702a, 0xc04a28, 0xd89030] },
  crabapple: { out: [113, 133], turn: [268, 290], drop: [284, 308], spread: 5, bloom: { on: [117, 123], off: [130, 137], col: [0xe894b4, 0xf4dce6, 0xd86a94, 0xf8eef2], k: 0.85 }, petals: true, fresh: [0x8ab04c], summer: [0x4a8436, 0x528a38], fall: [0xc87a2c, 0xb85a28, 0xc89a34] },
  magnolia: { out: [118, 138], turn: [282, 302], drop: [300, 320], spread: 5, bloom: { on: [101, 108], off: [118, 126], col: [0xf0c8d6, 0xf6e6ea, 0xe4a0bc], k: 0.6 }, petals: true, fresh: [0x8ab850], summer: [0x4c8a3a], fall: [0xb89a3a, 0xa8843a] },
  redbud: { out: [125, 145], turn: [278, 296], drop: [292, 312], spread: 4, bloom: { on: [106, 113], off: [125, 133], col: [0xb8608f, 0xc0709a], k: 0.7 }, fresh: [0x9ab850], summer: [0x58903a], fall: [0xd8b834, 0xc8a83c] },
  // callery pear: a white cloud in mid April, glossy green to the end of October, then dark red
  pear: { out: [112, 130], turn: [296, 314], drop: [317, 336], spread: 5, bloom: { on: [99, 104], off: [112, 119], col: [0xf8f6f2, 0xf4f2ee], k: 0.9 }, petals: true, fresh: [0x84b44a], summer: [0x427e34, 0x48843a], fall: [0x8e2620, 0xa83a22, 0xc0602a] },
  ornamental: { out: [113, 133], turn: [270, 292], drop: [286, 310], bloom: { on: [112, 118], off: [128, 136], col: [0xf2b6cc, 0xf6e6ee, 0xe28ab0], k: 0.8 }, petals: true, fresh: [0x8ab04c], summer: [0x4a8436, 0x528a38], fall: [0xc04424, 0xd0602a, 0xa83424, 0xd88a30] },
};
// needles (sRGB): Norway spruce green with the odd blue spruce, softer grey-green pine; both duller in winter, with
// bright new tips in late May
const EVER: Record<"spruce" | "pine", number[]> = { spruce: [0x4a6546, 0x43603f, 0x4d6748, 0x5d7876], pine: [0x5a7050, 0x526a4a] };

export interface Foliage {
  /** Share of the crown's leaves (or flowers) there today: 0 bare .. 1 full. */
  density: number;
  /** Today's leaf colours: each leaf cluster is somewhere between a (slow ones) and b (early ones). */
  a: THREE.Color;
  b: THREE.Color;
  /** Fallen leaves or petals lying under the crown today, 0..1, and their colour. */
  litter: number;
  litterCol: THREE.Color;
}

const pick = (list: readonly number[], u: number) => list[Math.min(list.length - 1, Math.floor(u * list.length))];
const _c1 = new THREE.Color(), _c2 = new THREE.Color();

function leafColor(P: Pheno, d: number, u: number, out: THREE.Color): THREE.Color {
  const fresh = pick(P.fresh, u), summer = pick(P.summer, u), fall = pick(P.fall, u);
  if (d < P.out[0] - 4) d += 365; // whatever still hangs on in winter is last year's
  if (d < 200) return out.setHex(fresh).lerp(_c1.setHex(summer), sstep(P.out[1] - 6, P.out[1] + 26, d));
  // tired, slightly yellower green by September
  out.setHex(summer).lerp(_c1.setHex(fresh).multiplyScalar(0.8), 0.22 * sstep(225, 270, d));
  const t = sstep(P.turn[0], P.turn[1], d);
  out.lerp(_c1.setHex(fall), t);
  // past its best: browner
  return out.lerp(_c1.setHex(fall).lerp(_c2.setHex(0x5e452c), 0.6).multiplyScalar(0.9), sstep(P.drop[0] + 4, P.drop[1] + 6, d) * 0.65);
}

const bare = (d: number, P: Pheno) => {
  const open = sstep(P.out[0], P.out[1], d), gone = sstep(P.drop[0], P.drop[1], d);
  let k = open * (1 - gone);
  if (P.hold) {
    // dead leaves: from drop[1] to hold[1] (which may run past New Year)
    const dd = d < P.out[0] ? d + 365 : d;
    if (dd > P.drop[0]) k = Math.max(k, P.hold[0] * sstep(P.drop[0], P.drop[0] + 4, dd) * (1 - sstep(P.drop[1], P.hold[1], dd)));
  }
  return k;
};

/**
 * One tree today. `j` in 0..1 is the tree's own hash: it picks the palette entry and whether it runs early or late.
 * `out` is reused when given.
 */
export function foliage(sp: TreeSpecies, j: number, day = DAY, out?: Foliage): Foliage {
  const o = out ?? { density: 1, a: new THREE.Color(), b: new THREE.Color(), litter: 0, litterCol: new THREE.Color() };
  const u = (j * 7.13) % 1;
  if (sp === "spruce" || sp === "pine") {
    o.density = 1;
    o.a.setHex(pick(EVER[sp], u));
    const winter = overYear([[60, 1], [115, 0.3], [150, 0], [290, 0], [340, 1]], day), tips = sstep(130, 145, day) * (1 - sstep(150, 175, day));
    o.a.lerp(_c1.setHex(0x4c5a48), winter * 0.25).lerp(_c1.setHex(0x86a458), tips * 0.35);
    o.b.copy(o.a);
    o.litter = 0;
    o.litterCol.setHex(0x6a5236);
    return o;
  }
  const P = PHENO[sp] ?? PHENO.maple!;
  const run = (j - 0.5) * 2 * (P.spread ?? 6), d = day - run; // d > day: this tree runs ahead
  // oaks hang on to dead leaves to very different degrees: by mid-December most are bare and the rest keep a thin scatter
  const hold = P.hold ? { ...P, hold: [P.hold[0] * Math.max(0, ((j * 13.7) % 1) * 2.5 - 1.5), P.hold[1]] as [number, number] } : P;
  const leaf = bare(d, hold);
  leafColor(P, d - 5, u, o.a);
  leafColor(P, d + 6, u, o.b);
  o.density = leaf;
  const B = P.bloom;
  if (B) {
    const f = sstep(B.on[0], B.on[1], d) * (1 - sstep(B.off[0], B.off[1], d));
    if (f > 0.01) {
      const col = _c2.setHex(pick(B.col, (j * 3.7) % 1));
      // flowers first, young leaves coming through between them
      const share = Math.min(1, (f * B.k) / (f * B.k + leaf * 0.9 + 1e-4) + (B.k > 0.5 ? f * 0.25 : 0));
      o.density = Math.max(leaf, f * B.k);
      o.a.lerp(col, Math.min(1, share * 1.15));
      o.b.lerp(col, share * share);
    }
  }
  // fallen leaves: down as they drop, blown and mown away over the next few weeks
  const leafLit = sstep(P.drop[0], P.drop[1], d) * (1 - sstep(P.drop[1] + 4, P.drop[1] + 32, d));
  const petal = P.petals && B ? sstep(B.off[0] - 3, B.off[1] - 1, d) * (1 - sstep(B.off[1], B.off[1] + 7, d)) : 0;
  o.litter = Math.max(leafLit, petal * 0.7);
  if (petal > leafLit) o.litterCol.setHex(pick(B!.col, (j * 3.7) % 1));
  else o.litterCol.setHex(pick(P.fall, u)).lerp(_c1.setHex(0x6a4a2c), 0.15 + 0.6 * sstep(P.drop[1] - 4, P.drop[1] + 20, d));
  return o;
}

// ---- everything else ----------------------------------------------------------------------------------------------

export interface SeasonLook {
  season: Season;
  day: number;
  /** Multiplies the lawn texture (linear rgb). */
  lawn: THREE.Vector3;
  /** Loose leaves in woods and planting beds, 0..1. */
  litter: number;
  /** Grass blades: root and tip colour, relative height, wildflowers per cell and how many of them are dandelions. */
  blade: { base: THREE.Color; tip: THREE.Color; tall: number; flowers: number; yellow: number };
  /** Clipped evergreen hedges (yew, boxwood): all year, bronzed in winter, bright new growth in May. */
  hedge: THREE.Color;
  /** Deciduous shrubs (hydrangea, viburnum): leaf amount 0..1 and colour. */
  shrub: { density: number; color: THREE.Color };
  /** Boston ivy on walls: leaf amount (0: only bare stems) and colour (scarlet in October). English ivy: use `hedge`. */
  ivy: { density: number; color: THREE.Color };
  /**
   * Flower beds: what grows ("mulch": nothing, "bulbs": daffodils then tulips, "summer": annuals, "mums": October
   * chrysanthemums), how full (0..1), how tall (m), flower colours, leaf colour and the mulch colour.
   */
  bed: { kind: "mulch" | "bulbs" | "summer" | "mums"; full: number; tall: number; flowers: number[]; leaf: THREE.Color; mulch: THREE.Color };
  /** Distant tree cover: 1 = bare crowns. */
  bare: number;
}

function bedAt(d: number): SeasonLook["bed"] {
  const mulch = colorOverYear([[60, 0x4a3a2e], [110, 0x3e2c20], [200, 0x4a382a], [330, 0x52463a]], d);
  const up = (a: number, b: number, c: number, e: number) => sstep(a, b, d) * (1 - sstep(c, e, d));
  const bulbs = up(84, 104, 132, 140), summer = up(138, 165, 278, 290), mums = up(264, 276, 316, 326);
  const leaf = new THREE.Color(0x4f8a3c);
  if (bulbs >= summer && bulbs >= mums && bulbs > 0.02) return { kind: "bulbs", full: bulbs, tall: 0.12 + 0.2 * bulbs, flowers: d < 108 ? [0xf2cf2a, 0xf6e27a] : d < 116 ? [0xf2cf2a, 0xd83a34, 0xf6f0e0] : [0xd83a34, 0xe8b42a, 0xc85a9a, 0xf2ece0, 0x8a3a86], leaf: leaf.setHex(0x5c9a48), mulch };
  if (mums > summer && mums > 0.02) return { kind: "mums", full: mums, tall: 0.32, flowers: [0xd8902a, 0xa83a2c, 0xe0c040, 0x8a3a6a], leaf: leaf.setHex(0x55803c), mulch };
  if (summer > 0.02) return { kind: "summer", full: summer, tall: 0.15 + 0.3 * sstep(145, 210, d), flowers: [0xd83a4a, 0xf0ece4, 0xe86aa0, 0x7a4ab0, 0xf0b030], leaf, mulch };
  return { kind: "mulch", full: 0, tall: 0, flowers: [], leaf, mulch };
}

let cached: SeasonLook | null = null;
/** How everything that grows looks on a day (default: today, cached). */
export function seasonAt(day = DAY): SeasonLook {
  if (cached && cached.day === day) return cached;
  const v = (pts: [number, number, number, number][]) => new THREE.Vector3(...([1, 2, 3] as const).map((i) => overYear(pts.map((p) => [p[0], p[i]] as const), day)) as [number, number, number]);
  const ivyP: Pheno = { out: [112, 134], turn: [262, 284], drop: [288, 312], fresh: [0x86b04a], summer: [0x3f7a34], fall: [0xa8281e] };
  const shrubP: Pheno = { out: [108, 128], turn: [276, 298], drop: [298, 322], fresh: [0x86b04a], summer: [0x4a7f38], fall: [0x9a6a2e] };
  const look: SeasonLook = {
    season: currentSeason(),
    day,
    // dormant and strawy in winter, lush in May, a little burnt in August, recovered in fall
    lawn: v([[20, 1.75, 0.86, 1.4], [75, 1.6, 0.9, 1.3], [100, 1.1, 1.03, 0.78], [122, 0.98, 1.12, 0.8], [155, 1.0, 1.04, 0.93], [195, 1.03, 1.0, 0.92], [230, 1.18, 0.99, 0.8], [270, 1.02, 1.01, 0.86], [312, 1.06, 0.96, 0.86], [345, 1.7, 0.86, 1.35]]),
    litter: overYear([[60, 0.34], [110, 0.22], [150, 0.1], [262, 0.12], [290, 0.4], [318, 0.62], [345, 0.45]], day),
    blade: {
      base: colorOverYear([[30, 0x74753f], [90, 0x54683a], [118, 0x446c28], [160, 0x4a6a2c], [235, 0x56692e], [280, 0x4a6a2c], [325, 0x5a6840], [345, 0x70743e]], day),
      tip: colorOverYear([[30, 0x989058], [90, 0x848c56], [118, 0x84ac4e], [160, 0x8aa456], [235, 0x9c9c58], [280, 0x8ca054], [325, 0x84905c], [345, 0x949052]], day),
      tall: overYear([[30, 0.5], [95, 0.7], [125, 1.2], [160, 1.05], [250, 1.0], [300, 0.9], [335, 0.5]], day),
      flowers: Math.max(0, overYear([[100, 0], [112, 0.04], [124, 0.1], [140, 0.07], [165, 0.055], [235, 0.04], [275, 0.015], [295, 0]], day)),
      yellow: overYear([[1, 0.5], [110, 0.9], [130, 0.85], [145, 0.35], [300, 0.3]], day),
    },
    hedge: colorOverYear([[30, 0x3e4c2e], [105, 0x40542e], [132, 0x5f8a3c], [165, 0x416a2e], [290, 0x3c6230], [345, 0x3e4e30]], day),
    shrub: { density: bare(day, shrubP), color: leafColor(shrubP, day, 0.5, new THREE.Color()) },
    ivy: { density: bare(day, ivyP), color: leafColor(ivyP, day, 0.5, new THREE.Color()) },
    bed: bedAt(day),
    bare: overYear([[1, 1], [108, 1], [134, 0], [294, 0], [322, 1]], day),
  };
  if (day === DAY) cached = look;
  return look;
}
