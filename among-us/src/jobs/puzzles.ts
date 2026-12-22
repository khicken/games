// Pure puzzle generation and win rules. All coordinates are in the 360x300 stage.
import type { JobKind } from "../shared/contracts";

export type Pt = { x: number; y: number };
type Rng = () => number;

export function rng(seed: number, kind: JobKind): Rng {
  let a = seed >>> 0;
  for (const c of kind) a = Math.imul(a ^ c.charCodeAt(0), 0x9e3779b1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
function shuffle<T>(r: Rng, list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(r, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- clock ----------
export type Time = { h: number; m: number }; // h 0..11, m in steps of 5
export function genClock(seed: number) {
  const r = rng(seed, "clock");
  const target: Time = { h: int(r, 0, 11), m: int(r, 0, 11) * 5 };
  const start: Time = { h: (target.h + int(r, 3, 9)) % 12, m: (target.m + int(r, 3, 9) * 5) % 60 };
  return { target, start };
}
export const clockSolved = (a: Time, b: Time) => a.h === b.h && a.m === b.m;
// deg is clockwise from 12
export const setMinute = (t: Time, deg: number): Time => ({ h: t.h, m: (Math.round(deg / 30 + 12) % 12) * 5 });
export const setHour = (t: Time, deg: number): Time => ({ h: (Math.round((deg - t.m / 2) / 30) + 12) % 12, m: t.m });

// ---------- coffee ----------
export const POUR_PER_S = 0.3; // cup heights per second
export const POUR_BAND = 0.08; // accepted distance from the line
export function genCoffee(seed: number) {
  const r = rng(seed, "coffee");
  return { line: 0.55 + r() * 0.27, cup: int(r, 0, 2), start: 0 };
}
export const coffeeSolved = (level: number, line: number) => Math.abs(level - line) <= POUR_BAND;
export const overPoured = (level: number, line: number) => level > line + POUR_BAND;

// ---------- crumbs ----------
export type Item = Pt & { crumb: boolean; shape: number };
export type Where = "table" | "bowl" | "away";
export const BOWL_R = 44;
export const offTable = (p: Pt) => p.x < 38 || p.x > 322 || p.y < 30 || p.y > 270;
export function genCrumbs(seed: number) {
  const r = rng(seed, "crumbs");
  const bowl = { x: [78, 180, 282][int(r, 0, 2)], y: 76 };
  const crumbs = int(r, 3, 4);
  const spots: Pt[] = [];
  // a jittered grid cannot run out of room
  for (const i of shuffle(r, [0, 1, 2, 3, 4, 5, 6, 7]))
    spots.push({ x: 75 + (i % 4) * 70 + int(r, -10, 10), y: 160 + Math.floor(i / 4) * 66 + int(r, -10, 10) });
  const items: Item[] = shuffle(r, [0, 1, 2, 3, 4, 5]).map((v, i) => ({ ...spots[i], crumb: v < crumbs, shape: int(r, 0, 3) }));
  return { bowl, items };
}
// Where an item goes when let go at p with velocity v (px/s).
export function flick(crumb: boolean, from: Pt, p: Pt, v: Pt, bowl: Pt): { where: Where; to: Pt } {
  const speed = Math.hypot(v.x, v.y);
  const end = { x: p.x + v.x * 0.2, y: p.y + v.y * 0.2 };
  const aimed = speed > 250 && ((bowl.x - p.x) * v.x + (bowl.y - p.y) * v.y) / (speed * dist(p, bowl) || 1) > 0.88;
  const inBowl = dist(end, bowl) < BOWL_R + 8 || dist(p, bowl) < BOWL_R + 8;
  if (crumb) {
    if (inBowl || aimed) return { where: "bowl", to: bowl };
    return { where: "table", to: offTable(end) ? from : end };
  }
  if (offTable(end)) {
    const far = speed > 1 ? { x: p.x + (v.x / speed) * 260, y: p.y + (v.y / speed) * 260 } : end;
    return { where: "away", to: far };
  }
  return { where: "table", to: inBowl ? from : end };
}
export const crumbsSolved = (items: Item[], where: Where[]) => items.every((it, i) => where[i] === (it.crumb ? "bowl" : "away"));

// ---------- grip ----------
export const GRIP_SWEEP = 75; // needle runs -75..75 deg
export const GRIP_HALF = 22;
export function genGrip(seed: number) {
  const r = rng(seed, "grip");
  const zones = [int(r, -45, 45)];
  while (zones.length < 3) {
    const z = int(r, -45, 45);
    if (Math.abs(z - zones[zones.length - 1]) >= 30) zones.push(z);
  }
  return { zones, phase: r() };
}
export const gripAngle = (ms: number, phase: number) => {
  const u = (ms / 2300 + phase) % 1; // full swing there and back
  return GRIP_SWEEP * (u < 0.5 ? 4 * u - 1 : 3 - 4 * u);
};
export const gripHit = (angle: number, zone: number) => Math.abs(angle - zone) <= GRIP_HALF + 3;
export const gripSolved = (hits: number) => hits >= 3;

// ---------- kite ----------
const side = (a: Pt, b: Pt, c: Pt) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
function nearSegment(p: Pt, a: Pt, b: Pt, d: number) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return dist(p, { x: a.x + dx * t, y: a.y + dy * t }) < d;
}
// A string is bad when it crosses another one or runs under a knot that is not its own.
export function badStrings(nodes: Pt[], edges: [number, number][]): boolean[] {
  return edges.map(([a, b]) =>
    nodes.some((n, i) => i !== a && i !== b && nearSegment(n, nodes[a], nodes[b], 9)) ||
    edges.some(([c, d]) => a !== c && a !== d && b !== c && b !== d &&
      side(nodes[a], nodes[b], nodes[c]) !== side(nodes[a], nodes[b], nodes[d]) &&
      side(nodes[c], nodes[d], nodes[a]) !== side(nodes[c], nodes[d], nodes[b])));
}
export const kiteSolved = (nodes: Pt[], edges: [number, number][]) => !badStrings(nodes, edges).some(Boolean);
export function genKite(seed: number) {
  const r = rng(seed, "kite");
  const n = int(r, 4, 5);
  const ring = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + (n === 4 ? Math.PI / 4 : 0);
    return { x: Math.round(180 + Math.cos(a) * 125), y: Math.round(150 + Math.sin(a) * 112) };
  });
  // a ring plus chords from one knot never needs to cross, so the ring layout solves it
  const hub = int(r, 0, n - 1);
  const edges: [number, number][] = Array.from({ length: n }, (_, i) => [i, (i + 1) % n]);
  for (let k = 2; k <= n - 2; k++) edges.push([hub, (hub + k) % n]);
  let start = ring;
  while (kiteSolved(start, edges)) start = shuffle(r, ring);
  return { edges, start, answer: ring };
}

// ---------- marquee ----------
const WORDS = ["CORN", "SEED", "PEEP", "BIRD", "NEST", "ROOF", "BELL", "POST", "TOWN", "LAMP", "PARK", "WING", "BAKE", "MILK"];
export const TILT = 30;
export function genMarquee(seed: number) {
  const r = rng(seed, "marquee");
  const word = WORDS[int(r, 0, WORDS.length - 1)];
  const upright = r() < 0.5 ? int(r, 0, 3) : -1;
  const start = [0, 1, 2, 3].map((i) => (i === upright ? 0 : int(r, 1, 3) * (r() < 0.5 ? -1 : 1))); // tilt steps
  return { word, start };
}
export const straighten = (k: number) => k - Math.sign(k);
export const marqueeSolved = (tilts: number[]) => tilts.every((k) => k === 0);

// ---------- photo ----------
export const LANDMARKS = ["belltower", "mill", "tank", "dome", "beacon"] as const;
export const slotX = (i: number) => 40 + i * 70;
export function genPhoto(seed: number) {
  const r = rng(seed, "photo");
  const order = shuffle(r, LANDMARKS);
  const target = int(r, 0, 4);
  const startX = slotX((target + int(r, 2, 3)) % 5);
  return { order, target, startX };
}
export const photoSolved = (frameX: number, target: number) => Math.abs(frameX - slotX(target)) <= 24;

// ---------- pipes ----------
export type Pipe = { bend: boolean; rot: number };
// 0 north, 1 east, 2 south, 3 west
export const ends = (p: Pipe) => (p.bend ? [0, 1] : [0, 2]).map((d) => (d + p.rot) % 4);
const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// Cells the water reaches, and whether it gets out to the pot.
export function flow(tiles: Pipe[], inRow: number, outRow: number) {
  const wet: number[] = [];
  let x = 0, y = inRow, from = 3, done = false;
  while (x >= 0 && x < 3 && y >= 0 && y < 3 && !wet.includes(y * 3 + x)) {
    const e = ends(tiles[y * 3 + x]);
    if (!e.includes(from)) break;
    wet.push(y * 3 + x);
    const out = e[0] === from ? e[1] : e[0];
    if (x === 2 && y === outRow && out === 1) { done = true; break; }
    x += STEP[out][0];
    y += STEP[out][1];
    from = (out + 2) % 4;
  }
  return { wet, done };
}
export const pipesSolved = (tiles: Pipe[], inRow: number, outRow: number) => flow(tiles, inRow, outRow).done;
const pipeFor = (a: number, b: number): Pipe => {
  for (const bend of [false, true])
    for (let rot = 0; rot < 4; rot++) {
      const e = ends({ bend, rot });
      if (e.includes(a) && e.includes(b)) return { bend, rot };
    }
  throw new Error("no pipe");
};
export function genPipes(seed: number) {
  const r = rng(seed, "pipes");
  const inRow = int(r, 0, 2), outRow = int(r, 0, 2);
  let path: { i: number; from: number; out: number }[] = [];
  const walk = (x: number, y: number, from: number, seen: number[]): boolean => {
    const i = y * 3 + x;
    for (const out of shuffle(r, [0, 1, 2, 3])) {
      if (out === from) continue;
      if (x === 2 && y === outRow && out === 1) { path.push({ i, from, out }); return true; }
      const nx = x + STEP[out][0], ny = y + STEP[out][1];
      if (nx < 0 || nx > 2 || ny < 0 || ny > 2 || seen.includes(ny * 3 + nx)) continue;
      path.push({ i, from, out });
      if (walk(nx, ny, (out + 2) % 4, [...seen, ny * 3 + nx])) return true;
      path.pop();
    }
    return false;
  };
  do { path = []; walk(0, inRow, 3, [inRow * 3]); } while (path.length > 6); // keep it short
  const answer: Pipe[] = Array.from({ length: 9 }, () => ({ bend: r() < 0.6, rot: int(r, 0, 3) }));
  for (const c of path) answer[c.i] = pipeFor(c.from, c.out);
  let start = answer;
  while (pipesSolved(start, inRow, outRow)) start = answer.map((p) => ({ bend: p.bend, rot: int(r, 0, 3) }));
  return { inRow, outRow, start, answer, path: path.map((c) => c.i) };
}

// ---------- post ----------
export type Stamp = { shape: number; color: number };
export function genPost(seed: number) {
  const r = rng(seed, "post");
  const s = shuffle(r, [0, 1, 2]), c = shuffle(r, [0, 1, 2]);
  // shapes and colors repeat, so both must be read
  const slots: Stamp[] = shuffle(r, [[0, 0], [0, 1], [1, 0], [1, 1]]).map(([a, b]) => ({ shape: s[a], color: c[b] }));
  let letters = shuffle(r, slots);
  while (letters.every((l, i) => l === slots[i])) letters = shuffle(r, slots);
  return { slots, letters };
}
export const sameStamp = (a: Stamp, b: Stamp) => a.shape === b.shape && a.color === b.color;
export const postSolved = (posted: boolean[]) => posted.every(Boolean);

// ---------- scale ----------
export const PAN_MAX = 6;
export function genScale(seed: number) {
  const r = rng(seed, "scale");
  return { target: int(r, 5, 11), start: [] as number[] };
}
export const total = (loaves: number[]) => loaves.reduce((a, b) => a + b, 0);
export const scaleSolved = (loaves: number[], target: number) => total(loaves) === target;
