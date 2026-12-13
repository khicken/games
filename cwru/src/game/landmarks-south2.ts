// South campus buildings modelled from photos (memory/cwru-buildings-south.md): each "skin" runs buildGeneric for the
// body, door and colliders with the painted windows switched off, then hangs real windows, curtain walls, canopies,
// roofs and signs on the surveyed footprint. Everything goes into the shared per-material geometry (no new draw calls).
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { band, cap, groundRange, setWallGround, walls, type Kit, type MatKey } from "./buildings-kit";
import { clean, offset, pointIn, polyColliders, positive } from "./buildings-shape";
import { buildGeneric } from "./buildings";
import { pavementOf } from "./pavement";
import { textSign } from "./landmarks-quad-kit";
import { colBox, colStrip, signAt, steps, windowQ } from "./landmarks-kit";
import { face, letters as kletters, railing, win as kwin } from "./building-kit";
import { doorsOf as doorSpecs, type DoorLook } from "./doors";
import { garage, homes, littleItaly, RAINBOW_CANOPY, rainbowEntrance, SOUTH3 } from "./landmarks-south3";
import { facadeTex, type FacadeKind } from "./buildings-tex";

const DARK = "#26292c", TIMBER = "#a8794e", TAN = "#cfae98", SLATE_STONE = "#4b4e52";
const SANS = "Helvetica, Arial, sans-serif";

// ------------------------------------------------------------------------------------------------
// Kit
// ------------------------------------------------------------------------------------------------

/** A wall of the footprint: F has local x along the wall from its start, local -z outward. */
export interface Edge { i: number; a: XZ; q: XZ; L: number; F: Frame; nx: number; nz: number }

export function edgesOf(ring: XZ[]): Edge[] {
  return ring.map((a, i) => {
    const q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1e-6;
    return { i, a, q, L, F: new Frame(a[0], 0, a[1], Math.atan2(-(q[1] - a[1]), q[0] - a[0])), nx: (q[1] - a[1]) / L, nz: -(q[0] - a[0]) / L };
  });
}
export const edge = (a: XZ, q: XZ): Edge => edgesOf([a, q])[0];
export const along = (e: Edge, t: number, o = 0): XZ => [e.a[0] + ((e.q[0] - e.a[0]) * t) / e.L + e.nx * o, e.a[1] + ((e.q[1] - e.a[1]) * t) / e.L + e.nz * o];

/** buildGeneric with plain (window-free) walls. */
export function plainBody(k: Kit, b: Building, fk?: FacadeKind, noRoofDetail: boolean | "bare" = true, exactTop = false, door?: DoorLook) {
  setWallGround(() => 1e4);
  try {
    buildGeneric(k, b, fk, { noRoofDetail, exactTop, door });
  } finally {
    setWallGround((x, z) => k.world.heightAt(x, z));
  }
}

export const doorsOf = (k: Kit, b: Building) => k.doors.filter((d) => d.bid === b.id);
const clearOfDoor = (k: Kit, b: Building, p: XZ, y: number, r = 2.4) => !doorsOf(k, b).some((d) => Math.hypot(d.x - p[0], d.z - p[1]) < r && y < d.y + 4.2);

/** One framed window standing just proud of the wall. */
export function win(k: Kit, e: Edge, x: number, y: number, w: number, h: number, frame: string, fr = 0.12, o = 0.06) {
  const p = (dx: number, yy: number): V3 => e.F.p(x + dx, yy, -o);
  k.g.plain.setCol(frame).quadOut(p(-w / 2 - fr, y - fr), p(w / 2 + fr, y - fr), p(w / 2 + fr, y + h + fr), p(-w / 2 - fr, y + h + fr), e.nx, 0, e.nz);
  windowQ(k, e.F, x - w / 2, x + w / 2, y, y + h, -(o + 0.05), -1);
}

interface Grid { w: number; h: number; gap: number; rows: number[]; frame: string; margin?: number; x0?: number; x1?: number; o?: number; clear?: number; sill?: string }
/** Rows of windows along a wall, skipping any that would sit in the ground or over a door. */
export function grid(k: Kit, b: Building, e: Edge, g: Grid) {
  const x0 = g.x0 ?? 0, x1 = g.x1 ?? e.L, m = g.margin ?? 0.5, n = Math.floor((x1 - x0 - 2 * m + (g.gap - g.w) * 0.5) / g.gap);
  if (n < 1) return;
  const step = (x1 - x0) / n;
  for (let j = 0; j < n; j++) {
    const x = x0 + step * (j + 0.5), P = along(e, x, 0.8), gy = k.world.heightAt(P[0], P[1]);
    for (const y of g.rows) {
      if (y < gy + (g.clear ?? 0.5) || !clearOfDoor(k, b, P, y)) continue;
      win(k, e, x, y, g.w, g.h, g.frame, 0.1, g.o ?? 0.06);
      if (g.sill) e.F.box(k.g.plain.setCol(g.sill), x, y - 0.28, -(g.o ?? 0.06), g.w + 0.4, 0.16, 0.22);
    }
  }
}

/** Glass curtain wall with real mullions and floor lines, `o` metres proud of the wall; closed at the sides and top. */
export function curtain(k: Kit, e: Edge, x0: number, x1: number, y0: number, y1: number, opt: { o?: number; vx?: number; floors?: number[]; fins?: number; frame?: string; tint?: string; y1b?: number } = {}) {
  const o = opt.o ?? 0.1, fr = opt.frame ?? DARK, yb = opt.y1b ?? y1;
  const top = (x: number) => y1 + ((yb - y1) * (x - x0)) / (x1 - x0);
  const P = (x: number, y: number, oo = o): V3 => e.F.p(x, y, -oo);
  k.g.glass.setCol(opt.tint ?? "#c9dbe6").quadOut(P(x0, y0), P(x1, y0), P(x1, top(x1)), P(x0, top(x0)), e.nx, 0, e.nz, [x0, 0, x1, 0, x1, top(x1) - y0, x0, top(x0) - y0]);
  const g = k.g.plain.setCol(fr);
  if (o > 0.15) {
    for (const x of [x0, x1]) g.quadOut(P(x, y0, 0), P(x, y0), P(x, top(x)), P(x, top(x), 0), (e.q[0] - e.a[0]) * (x === x1 ? 1 : -1), 0, (e.q[1] - e.a[1]) * (x === x1 ? 1 : -1));
    g.quadOut(P(x0, top(x0), 0), P(x1, top(x1), 0), P(x1, top(x1)), P(x0, top(x0)), 0, 1, 0);
  }
  const n = Math.max(1, Math.round((x1 - x0) / (opt.vx ?? 1.6)));
  for (let j = 0; j <= n; j++) {
    const x = x0 + ((x1 - x0) * j) / n, d = opt.fins ?? 0.1;
    e.F.box(g, x, y0, -o - d / 2, opt.fins ? 0.2 : 0.09, top(x) - y0, d);
  }
  for (const y of [y0, ...(opt.floors ?? [])]) if (y < y1 - 0.1) e.F.box(g, (x0 + x1) / 2, y - 0.08, -o - 0.06, x1 - x0, 0.2, 0.12);
  if (y1 === yb) e.F.box(g, (x0 + x1) / 2, y1 - 0.2, -o - 0.06, x1 - x0, 0.28, 0.14);
}

/** Thin flat canopy with a timber underside on posts: x0..x1 along the wall, `d` metres out. */
export function canopy(k: Kit, e: Edge, x0: number, x1: number, d: number, y: number, posts = true, col = DARK, soffit = TIMBER) {
  const P = (x: number, o: number, yy: number): V3 => e.F.p(x, yy, -o);
  e.F.box(k.g.plain.setCol(col), (x0 + x1) / 2, y, -d / 2, x1 - x0, 0.3, d);
  k.g.plain.setCol(soffit).quadOut(P(x0, 0, y - 0.01), P(x1, 0, y - 0.01), P(x1, d, y - 0.01), P(x0, d, y - 0.01), 0, -1, 0);
  if (!posts) return;
  const n = Math.max(1, Math.round((x1 - x0) / 5));
  for (let j = 0; j <= n; j++) {
    const x = x0 + 0.25 + ((x1 - x0 - 0.5) * j) / n;
    // a post that would stand on a drive or walk moves in towards the wall, or is left out
    let o = d - 0.25, w = e.F.p(x, 0, -o);
    while (o > 0.5 && !pavementOf(k.world.data).clear(w[0], w[2], 0.2)) w = e.F.p(x, 0, -(o -= 0.25));
    if (o <= 0.5) continue;
    const gy = k.world.heightAt(w[0], w[2]);
    e.F.box(k.g.plain.setCol(col), x, gy - 0.2, -o, 0.16, y - gy + 0.2, 0.16);
    colBox(k, e.F, x, -o, 0.2, 0.2, gy, y);
  }
}

/** A plain vertical panel on a wall. */
export function panel(k: Kit, e: Edge, x0: number, x1: number, y0: number, y1: number, col: string, o = 0.05, mat: MatKey = "plain") {
  const P = (x: number, y: number): V3 => e.F.p(x, y, -o);
  k.g[mat].setCol(col).quadOut(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), e.nx, 0, e.nz, [x0, y0, x1, y0, x1, y1, x0, y1]);
}

/** A storey set back on top of a building. */
function upper(k: Kit, poly: XZ[], y0: number, y1: number, col: string, mat: MatKey = "plain", fascia = DARK) {
  const ring = positive(clean(poly));
  walls(k.g[mat].setCol(col), ring, y0, y1, y0, null);
  const out = offset(ring, 0.25);
  walls(k.g.plain.setCol(fascia), out, y1 - 0.3, y1 + 0.15, 0, null);
  band(k.g.plain, ring, out, y1 - 0.3, false);
  cap(k.g.roofFlat.setCol("#f1efea"), out, undefined, y1 + 0.15);
  return edgesOf(ring);
}

/** A band of a different material around the foot of a building. */
function footBand(k: Kit, ring: XZ[], y0: number, y1: number, col: string, lip = DARK, mat: MatKey = "ashlar") {
  const o1 = offset(ring, 0.1), o2 = offset(ring, 0.14);
  walls(k.g[mat].setCol(col), o1, y0, y1, 0, null);
  walls(k.g.plain.setCol(lip), o2, y1 - 0.02, y1 + 0.34, 0, null);
  band(k.g.plain, ring, o2, y1 + 0.34, true);
  band(k.g.plain, o1, o2, y1 - 0.02, false);
}

function solidPoly(k: Kit, poly: XZ[], y0: number, y1: number, col: string, topCol = col, mat: MatKey = "ashlar") {
  const ring = positive(clean(poly));
  walls(k.g[mat].setCol(col), ring, y0, y1, 0, null);
  cap(k.g[mat].setCol(topCol), ring, undefined, y1);
  for (const c of polyColliders(ring, undefined, y0, y1, 0.5)) k.colliders.push(c);
}

export const letters = (k: Kit, e: Edge, x: number, y: number, w: number, h: number, text: string, color: string, bg: string, o = 0.16) =>
  signAt(k, e.F, x, y, -o, w, h, [{ text, size: 0.8, y: 0.54, weight: "700", family: SANS }], color, bg);

// ------------------------------------------------------------------------------------------------
// Noyes House (2024, Stantec / Ennead): four storeys along Murray Hill Road in folded tan-orange brick over a dark
// stone ground floor, a rust metal storey set back on top, dark glass slots between the brick blocks and a glazed
// corner box at the plaza end.
// ------------------------------------------------------------------------------------------------
function noyes(k: Kit, b: Building) {
  const H = (x: number, z: number) => k.world.heightAt(x, z);
  const G = H(476, 226) + 0.1, F = (n: number) => G + 4.6 + (n - 2) * 3.35; // floor n = 2..5
  const ring = positive(clean(b.poly)), E = edgesOf(ring), lo = groundRange(k.world, ring).lo;
  plainBody(k, { ...b, height: F(5) + 0.6 - lo, levels: undefined, features: [], trim: DARK, tint: TAN }, "buff");
  footBand(k, ring, lo - 0.4, G + 4.1, SLATE_STONE);
  const rows = [2, 3, 4].map((n) => F(n) + 0.75), all = rows;
  const win0 = { w: 1.75, h: 2.05, gap: 3.1, rows: all, frame: DARK, clear: 0.6 };
  const nw = E.find((e) => e.L > 45)!; // Murray Hill Road front, from the plaza end
  for (const e of E) {
    if (e === nw || e.L < 2.3) continue;
    if (e.L > 18) grid(k, b, e, { ...win0, x0: 8.6 }); // above the dining pavilion
    else if (e.nz > 0.85 && e.L > 12) continue; // plaza end: glass box
    else if (e.L > 6.9 && e.nz < -0.7) grid(k, b, e, { ...win0, x0: 0, x1: 0 });
    else grid(k, b, e, { ...win0, margin: 0.2 });
  }
  // Murray Hill Road: three folded brick blocks; two-storey glass link and full-height glass slot between them
  const block = (x0: number, x1: number) => {
    const xm = (x0 + x1) / 2, y0 = G + 4.44, y1 = F(5) + 1.5;
    const a = along(nw, x0, 0.1), m = along(nw, xm, 0.75), q = along(nw, x1, 0.1);
    const tri = positive([a, m, q]);
    setWallGround(() => 1e4);
    walls(k.g.buff.setCol(TAN), tri, y0, y1, y0, facadeTex("buff"));
    setWallGround((x, z) => H(x, z));
    cap(k.g.plain.setCol(DARK), tri, undefined, y0, false);
    cap(k.g.plain.setCol(DARK), tri, undefined, y1);
    for (const s of [edge(a, m), edge(m, q)]) {
      const n = Math.max(1, Math.round(s.L / 3.3));
      for (let j = 0; j < n; j++) for (const y of rows) {
        win(k, s, (s.L * (j + 0.5)) / n, y, 1.75, 2.05, DARK);
        s.F.box(k.g.plain.setCol(DARK), (s.L * (j + 0.5)) / n, y - 0.16, -0.1, 2.1, 0.08, 0.16); // shadow line under each window
      }
    }
  };
  block(0.2, 17);
  block(22.6, 34.6);
  block(37.4, 50.3);
  curtain(k, nw, 34.6, 37.4, G + 0.3, F(5) + 1.2, { floors: [F(2), F(3), F(4)], vx: 1.4 });
  curtain(k, nw, 17, 22.6, G + 4.4, F(3) - 0.1, { o: 0.8, vx: 1.15, floors: [F(2) + 1.6] });
  curtain(k, nw, 17, 20, F(3), F(5) + 1.2, { floors: [F(4)], vx: 1.5 });
  panel(k, nw, 20, 22.6, F(3), F(5) + 1.2, "#8f5c48");
  // dark stone ground floor: tall panes between the patios, under thin timber-lined canopies
  for (const [x0, x1] of [[0.6, 15], [23.5, 33.5], [38.5, 49.5]])
    grid(k, b, nw, { w: 1.35, h: 2.7, gap: 3.3, rows: [Math.max(G, H(...along(nw, x0, 1)), H(...along(nw, x1, 1))) + 0.75], frame: "#33373b", x0, x1, o: 0.16, clear: 0.2 });
  for (const [x0, x1] of [[8, 17], [19, 25], [33.6, 41], [45, 49]]) canopy(k, nw, x0, x1, 2.4, G + 4.12);
  curtain(k, nw, 17, 22.6, G + 0.35, G + 4.1, { o: 0.18, vx: 1.4 });
  // set-back top storey in rust metal panel, with the glazed box at the plaza corner
  const up = upper(k, [[470, 281], [469.6, 262], [472.4, 247], [475.6, 240.6], [497.6, 208], [505, 211.6], [489.5, 238.6], [481.4, 250.5], [480, 262], [476, 282.5]], F(5) + 0.4, F(5) + 4.2, "#8f5c48");
  for (const e of up) if (e.L > 6) grid(k, b, e, { w: 1.3, h: 1.2, gap: 4.4, rows: [F(5) + 1.75], frame: DARK, o: 0.06 });
  const s = E.find((e) => e.nz > 0.85 && e.L > 12)!, w = E.find((e) => e.nx < -0.95 && e.L > 18)!;
  const gy0 = G + 4.5, gy1 = F(5) + 4.5, fl = [F(3), F(4), F(5)];
  curtain(k, s, s.L - 8.2, s.L + 0.3, gy0, gy1, { o: 0.3, floors: fl, vx: 1.45 });
  curtain(k, w, -0.3, 8, gy0, gy1, { o: 0.3, floors: fl, vx: 1.45 });
  cap(k.g.plain.setCol("#3a3f44"), positive([along(w, -0.3, 0.3), along(w, 8, 0.3), along(w, 8, -6), along(w, -0.3, -7), along(s, s.L - 8.2, 0.3)]), undefined, gy1);
  panel(k, s, 0.1, s.L - 8.2, gy0, F(5) + 1.4, "#8f5c48");
  grid(k, b, s, { ...win0, x0: 0.6, x1: s.L - 8.4 });
  // north end: glass stair hall beside the name
  const n0 = E.find((e) => e.nz < -0.8 && e.L > 7 && e.a[0] < 498);
  if (n0) {
    curtain(k, n0, 3.7, n0.L - 0.1, G + 4.6, F(5) + 1.5, { floors: [F(3), F(4)], vx: 1.1 });
    letters(k, n0, 2, G + 5.5, 2.5, 0.6, "NOYES", "#1d1f21", "#927257");
  }
}

// ------------------------------------------------------------------------------------------------
// Noyes commons (the dining pavilion at the plaza end): a two-storey glass hall on a dark granite terrace, under a
// folded roof whose south-west corner sweeps up to a sharp point with a timber underside.
// ------------------------------------------------------------------------------------------------
function noyesCommons(k: Kit, b: Building) {
  const H = (x: number, z: number) => k.world.heightAt(x, z);
  const NE: XZ = [464.3, 260.5], N: XZ = [455.6, 256.9], W: XZ = [449.6, 274.8], SE: XZ = [464.4, 279.4];
  const glass = positive([NE, N, W, SE]);
  const lo = groundRange(k.world, glass).lo, floor = Math.max(H(...W), H(459, 278.5), H(456, 264)) + 0.25;
  const wallTop = floor + 7.2;
  plainBody(k, { ...b, poly: glass, height: wallTop - lo, features: [], levels: undefined, trim: DARK }, "modbrick");
  for (const e of edgesOf(glass)) if (e.nx < 0.9) panel(k, e, 0, e.L, lo - 0.3, wallTop, "#2f3a42", 0.03, "dark");
  // roof: a nearly level leaf over the link, and a triangular leaf rising to the point
  const A: XZ = [443.4, 277.7], B: XZ = [454.2, 254.7], C: XZ = [465.4, 259.6], D: XZ = [465.2, 281.9], M: XZ = [450.3, 263];
  const yB = wallTop + 0.55, yM = wallTop + 0.25, yD = wallTop + 0.1, yA = wallTop + 3.5, t = 0.45;
  const side = (p: XZ) => (D[0] - M[0]) * (p[1] - M[1]) - (D[1] - M[1]) * (p[0] - M[0]);
  const ny = (p: XZ) => {
    const s = side(p) / side(A); // 0 on the fold, 1 at the point
    const u = ((p[0] - M[0]) * (D[0] - M[0]) + (p[1] - M[1]) * (D[1] - M[1])) / ((D[0] - M[0]) ** 2 + (D[1] - M[1]) ** 2);
    return yM + (yD - yM) * u + (s > 0 ? (yA - (yM + yD) / 2) * s : 0);
  };
  const top = (p: XZ, y: number): V3 => [p[0], y, p[1]];
  const leafs: [XZ, number][][] = [[[B, yB], [C, yB], [D, yD], [M, yM]], [[M, yM], [D, yD], [A, yA]]];
  for (const l of leafs)
    for (const [dy, mat, col, up] of [[t, "seam", "#3f454a", 1], [0, "plain", TIMBER, -1]] as const) {
      const v = l.map(([p, y]) => top(p, y + dy)), g = k.g[mat].setCol(col);
      if (v.length === 4) g.quadOut(v[0], v[1], v[2], v[3], 0, up, 0);
      else g.triOut(v[0], v[1], v[2], 0, up, 0);
    }
  const rim: [XZ, number][] = [[B, yB], [C, yB], [D, yD], [A, yA], [M, yM]];
  const cx = 455, cz = 268;
  rim.forEach(([p, y], i) => {
    const [q, yq] = rim[(i + 1) % rim.length];
    k.g.plain.setCol("#2b2f33").quadOut(top(p, y - 0.02), top(q, yq - 0.02), top(q, yq + t + 0.02), top(p, y + t + 0.02), (p[0] + q[0]) / 2 - cx, 0, (p[1] + q[1]) / 2 - cz);
  });
  // glass walls up to the roof, on the two open sides; a mid-height transom and a door in the south side
  const open = (a: XZ, q: XZ) => {
    const e = edge(a, q), n = Math.max(2, Math.round(e.L / 1.5));
    for (let j = 0; j < n; j++) {
      const x0 = (e.L * j) / n, x1 = (e.L * (j + 1)) / n;
      curtain(k, e, x0, x1, floor, ny(along(e, x0)) + 0.05, { y1b: ny(along(e, x1)) + 0.05, vx: 1.5, floors: [floor + 3.9], o: 0.12 });
    }
  };
  const we = glass.findIndex((p) => p === N);
  void we;
  const es = edgesOf(glass);
  for (const e of es) if (e.nx < 0.9) open(e.a, e.q);
  const s = es.find((e) => e.nz > 0.9)!;
  // the NOYES entrance at the east end of the plaza side
  const ex = 2.6;
  canopy(k, s, ex - 2.4, ex + 2.8, 2.2, floor + 2.95, false);
  letters(k, s, ex, floor + 3.6, 2.2, 0.5, "NOYES", "#f2f2ee", "#26292c", 2.16);
  k.g.dark.setCol("#1b2126");
  s.F.box(k.g.dark, ex, floor, -0.2, 2.1, 2.5, 0.1);
  // dark granite terrace and broad seating steps wrapping the point
  const granite = "#4a4d52";
  const at = (o: number): XZ[] => [along(edge(N, W), 4, o * 0.7), [W[0] - 3.4 - o, W[1] - 8.2], [A[0] - o * 0.9 + 1.4, A[1] + o * 0.6], [SE[0] - 10, SE[1] + 1.2 + o], [SE[0] - 7.5, SE[1] + 0.6 + o], [SE[0] - 7.5, SE[1] - 2], [W[0] + 3, W[1] - 3]];
  const treads = Math.max(2, Math.min(4, Math.round((floor - H(A[0], A[1])) / 0.32)));
  for (let i = 0; i < treads; i++) solidPoly(k, at(i * 0.75), lo - 0.6, floor - 0.05 - i * 0.32, i % 2 ? "#55585d" : granite, "#6a6d72");
}

// ------------------------------------------------------------------------------------------------
// Fayette House (2024): the taller hill-side bar. Dark stone ground floor, four storeys of the same folded brick, a
// rust metal top storey set back, and a four-storey blue glass bay facing the plaza.
// ------------------------------------------------------------------------------------------------
function fayette(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), E = edgesOf(ring), lo = groundRange(k.world, ring).lo;
  const G = k.world.heightAt(499, 296) + 0.1, F = (n: number) => G + 4 + (n - 2) * 3.25;
  plainBody(k, { ...b, height: F(6) + 0.5 - lo, levels: undefined, features: [], trim: DARK, tint: TAN }, "buff");
  footBand(k, ring, lo - 0.4, G + 3.7, SLATE_STONE);
  const rows = [2, 3, 4, 5].map((n) => F(n) + 0.7);
  const g0 = { w: 1.5, h: 1.95, gap: 3.0, rows, frame: DARK, margin: 0.25, clear: 0.6 };
  const bayS = E.find((e) => Math.abs(e.a[0] - 500.7) < 0.3 && e.L > 12); // (500.7,316.4) to (501.9,303.7)
  const bayN = E.find((e) => Math.abs(e.a[0] - 501) < 0.2 && Math.abs(e.a[1] - 303) < 0.5);
  const court = E.find((e) => e.L > 15 && e.nx < -0.4 && e.nz > 0.7); // courtyard side of the north wing
  const hill = E.find((e) => e.L > 40);
  const fl = [F(3), F(4), F(5)];
  for (const e of E) {
    if (e.L < 2.1) continue;
    if (e === bayS) {
      grid(k, b, e, { ...g0, x1: 7.4 });
      curtain(k, e, 7.6, e.L, F(2) - 0.2, F(6) + 1.2, { floors: fl, vx: 1.5 });
    } else if (e === bayN) curtain(k, e, 0, e.L, F(2) - 0.2, F(6) + 1.2, { floors: fl, vx: 1.4, o: 0.2 });
    else if (e === court) {
      grid(k, b, e, { ...g0, x1: 6 });
      curtain(k, e, 6.2, 10.4, F(2) - 0.2, F(6) + 1.2, { floors: fl, vx: 1.4 });
      grid(k, b, e, { ...g0, x0: 10.6 });
    } else if (e === hill) {
      grid(k, b, e, { ...g0, x1: 20 });
      curtain(k, e, 20.3, 23.5, F(2) + 1.5, F(6) + 1.2, { floors: fl, vx: 1.5 });
      grid(k, b, e, { ...g0, x0: 24 });
    } else grid(k, b, e, g0);
    if (e.L > 3) grid(k, b, e, { ...g0, rows: [G + 0.8], h: 2.4, w: 1.3, o: 0.16, clear: 0.2 });
    // brick relief lines between storeys
    if (e.L > 2.4) for (const y of fl) e.F.box(k.g.plain.setCol("#6d4a35"), e.L / 2, y - 0.1, -0.03, e.L - 0.3, 0.07, 0.06);
  }
  const up = upper(k, [[505.5, 318], [505.8, 303], [506.5, 294], [510, 278], [516, 268.5], [526.5, 254.5], [533, 243.5], [522, 235.5], [527, 228], [543, 239.5], [545.5, 238], [550.5, 241.5], [525.5, 274.5], [519.5, 283], [517, 300], [516.5, 318.5]], F(6) + 0.3, F(6) + 4, "#8f5c48");
  for (const e of up) if (e.L > 5) grid(k, b, e, { w: 1.2, h: 1.1, gap: 4.6, rows: [F(6) + 1.8], frame: DARK });
  const front = E.find((e) => Math.abs(e.a[0] - 501.6) < 0.2 && Math.abs(e.a[1] - 293.6) < 0.5);
  if (front) {
    canopy(k, front, 0.5, front.L - 0.4, 2.4, G + 3.6);
    letters(k, front, front.L / 2, G + 4.35, 3.4, 0.6, "FAYETTE", "#1d1f21", "#927257");
  }
}

// ------------------------------------------------------------------------------------------------
// Fribley Commons (renovated 2022-24): red brick on a granite base under a folded white metal roof with a timber
// underside and a deep dark fascia, the whole plaza side in glass behind dark fins.
// ------------------------------------------------------------------------------------------------
function fribley(k: Kit, b: Building) {
  const H = (x: number, z: number) => k.world.heightAt(x, z);
  const ring = positive(clean(b.poly)), E = edgesOf(ring), lo = groundRange(k.world, ring).lo;
  const G = H(424, 318) + 0.15, T = Math.max(G + 6.6, H(474, 318) + 3.4);
  plainBody(k, { ...b, height: T - 1 - lo, levels: undefined, features: [], trim: "#6f3d2d" }, undefined, true, true);
  const face = (nx: number, nz: number) => E.reduce((m, e) => (e.L > 12 && e.nx * nx + e.nz * nz > m.nx * nx + m.nz * nz ? e : m), E.find((e) => e.L > 12)!);
  const w = face(-1, 0), n = face(0, -1), s = face(0, 1), ea = face(1, 0), steel = "#333a41";
  footBand(k, ring, lo - 0.4, G + 0.75, "#a9aba9", "#b9bbb9");
  // plaza side: glass the whole length, tall dark fins (the ground climbs along it)
  for (let x = 0.3; x < n.L - 1; x += 5.1) {
    const x1 = Math.min(n.L - 0.2, x + 5.1), P = along(n, (x + x1) / 2, 1), gy = Math.max(G + 0.2, H(...P) + 0.15);
    if (T - gy > 1.2) curtain(k, n, x, x1, gy, T + 0.1, { o: 0.14, vx: 1.7, fins: 0.5, frame: steel, floors: [G + 3.6] });
  }
  // Murray Hill side, from the south: glass ribbon behind fins, blank brick, slot window, glazed corner with the door
  curtain(k, w, 1.6, 20, G + 0.8, G + 3.7, { o: 0.14, vx: 1.5, fins: 0.35, frame: steel });
  curtain(k, w, 25.2, 26.6, G + 2.6, G + 5.4, { o: 0.1, vx: 1.4, frame: steel });
  curtain(k, w, 28.2, w.L - 0.1, G + 0.8, T, { o: 0.16, vx: 1.35, frame: steel, floors: [G + 3.6] });
  letters(k, w, 24.2, G + 3.1, 4.2, 0.55, "FRIBLEY COMMONS", "#e4e4e0", "#7b4634");
  // the porch post and beam under the big eave
  w.F.box(k.g.plain.setCol(steel), w.L - 0.4, G - 0.6, -2.2, 0.45, T - G + 0.6, 0.45);
  colBox(k, w.F, w.L - 0.4, -2.2, 0.5, 0.5, G - 0.6, T);
  w.F.box(k.g.plain.setCol(steel), w.L - 2.4, T - 1.4, -1.3, 4.6, 0.9, 2.6);
  for (const e of [s, ea]) grid(k, b, e, { w: 2.4, h: 1.6, gap: 6.5, rows: [G + 3.9], frame: steel, clear: 0.8 });
  // folded roof: ridges run north-south
  const X0 = 422.5, X1 = 475, Z0 = 307.6, Z1 = 345.4, m = 8, th = 0.5;
  const Y = (i: number) => T + (i % 2 ? 0.25 : 2.3);
  for (let i = 0; i < m; i++) {
    const xa = X0 + ((X1 - X0) * i) / m, xb = X0 + ((X1 - X0) * (i + 1)) / m, ya = Y(i), yb = Y(i + 1);
    const q = (dy: number): [V3, V3, V3, V3] => [[xa, ya + dy, Z0], [xb, yb + dy, Z0], [xb, yb + dy, Z1], [xa, ya + dy, Z1]];
    const u = q(th), d = q(0);
    k.g.seam.setCol("#dfe1e2").quadOut(u[0], u[1], u[2], u[3], 0, 1, 0, [0, 0, 0, 6.6, 38, 6.6, 38, 0]);
    k.g.plain.setCol(TIMBER).quadOut(d[0], d[1], d[2], d[3], 0, -1, 0);
    k.g.plain.setCol(steel).quadOut(d[0], d[1], u[1], u[0], 0, 0, -1);
    k.g.plain.quadOut(d[3], d[2], u[2], u[3], 0, 0, 1);
    // gable infill between wall head and fold: glass to the plaza, brick to the south
    const zN = ring.reduce((v, p) => Math.min(v, p[1]), 1e9), zS = ring.reduce((v, p) => Math.max(v, p[1]), -1e9);
    k.g.dark.setCol("#3d4c55").quadOut([xa, T, zN + 0.05], [xb, T, zN + 0.05], [xb, yb, zN + 0.05], [xa, ya, zN + 0.05], 0, 0, -1);
    k.g.plain.setCol("#6f3d2d").quadOut([xa, T, zS - 0.05], [xb, T, zS - 0.05], [xb, yb, zS - 0.05], [xa, ya, zS - 0.05], 0, 0, 1);
  }
  for (const [x, dir, i] of [[X0, -1, 0], [X1, 1, m]] as const) {
    k.g.plain.setCol(steel).quadOut([x, Y(i), Z0], [x, Y(i), Z1], [x, Y(i) + th, Z1], [x, Y(i) + th, Z0], dir, 0, 0);
    const wx = dir < 0 ? 426.2 : 472.35; // brick up to the eave at the two ends
    k.g.plain.setCol("#6f3d2d").quadOut([wx, T - 1, 310.6], [wx, T - 1, 342.7], [wx, Y(i) - 0.02, 342.7], [wx, Y(i) - 0.02, 310.6], dir, 0, 0);
  }
}

// ------------------------------------------------------------------------------------------------
// The 1960s South Residential Village halls: dark red brick over a ground floor of buff block (the "blockbase"
// feature), with whole faces of buff panel and ribbon windows. Tower: the six-metre ends of the cross are ribbon
// faces. Carlton: each corner wing has a blank brick end (with the name) between two ribbon faces. Walk-up: punched
// windows, blank gable ends between narrow buff stair strips, low metal gables.
// ------------------------------------------------------------------------------------------------
const BUFF = "#cfbd9b", HALL_FRAME = "#8d867a";
function hall(kind: "tower" | "carlton" | "walkup", tint = "#d8c4c0") {
  return (k: Kit, b: Building) => {
    const ring = positive(clean(b.poly)), E = edgesOf(ring), lo = groundRange(k.world, ring).lo, n = E.length;
    const gable = kind === "walkup" ? { roof: "gable" as const, roofHeight: 1.3 } : {};
    plainBody(k, { ...b, levels: undefined, tint, trim: "#c9bda4", ...gable }, "modbrick");
    const y0 = lo + 3.75, top = lo + b.height, floors = Math.max(2, Math.round((top - y0 - 0.5) / 2.75)), fh = (top - y0 - 0.3) / floors;
    const rows = Array.from({ length: floors }, (_, i) => y0 + fh * i + 0.95);
    const ribbon = (e: Edge, x0 = 0.12, x1 = e.L - 0.12) => {
      panel(k, e, x0, x1, y0 - 0.02, top - 0.2, BUFF, 0.04);
      const m = Math.max(1, Math.round((x1 - x0) / 1.5)), w = (x1 - x0 - 0.3) / m;
      for (const y of rows) {
        const P = along(e, (x0 + x1) / 2, 0.8);
        if (y < k.world.heightAt(P[0], P[1]) + 0.5) continue;
        for (let j = 0; j < m; j++) win(k, e, x0 + 0.15 + w * (j + 0.5), y, w - 0.16, 1.3, HALL_FRAME, 0.06, 0.07);
      }
    };
    const punched = (e: Edge, x0 = 0, x1 = e.L) => grid(k, b, e, { w: 1.25, h: 1.35, gap: 2.9, rows, frame: "#d3c9b4", x0, x1, margin: 0.3, sill: "#cabd9f" });
    for (const e of E) {
      const p = E[(e.i + n - 1) % n].L, q = E[(e.i + 1) % n].L;
      if (kind === "tower") {
        if (e.L > 5.2 && e.L < 6.8) ribbon(e);
        else if (e.L > 8) for (const x of [1.1, e.L - 1.1]) punched(e, x - 1, x + 1);
      } else if (kind === "carlton") {
        if (e.L > 7.2 && !(p > 7 && q > 7)) ribbon(e);
        else if (e.L > 3 && e.L < 7) punched(e);
      } else if (e.L > 30) {
        punched(e, 0.3, 19);
        ribbon(e, 19.4, 21.2);
        ribbon(e, 31, 32.8);
        punched(e, 33.2, e.L - 0.2);
      } else if (e.L > 8.6 && e.L < 10.6 && p < 1.1 && q < 1.1) continue; // blank gable end
      else if (e.L > 1.4 && e.L < 4.6) ribbon(e, 0.1, e.L - 0.1);
      else if (e.L > 7) punched(e);
    }
  };
}

// ------------------------------------------------------------------------------------------------
// University Hospitals and the School of Medicine. Old hospital: tan brick, small punched windows, limestone foot and
// cornice. Seidman: white-fritted glass slab whose Euclid end is scooped into a dark hourglass. Rainbow (Horvitz): tan
// tower with the UH shield, teal glass. Lerner: tan blocks with round glass bays on Adelbert.
// ------------------------------------------------------------------------------------------------
const HOSP = "#dccab2", HOSP_TRIM = "#d9cfb8", TEAL = "#2f5f60";

/** A block that climbs out of a bigger building, standing just proud of its walls. */
export function block(k: Kit, b: Building, tag: string, poly: XZ[], height: number, tint: string, fk: FacadeKind, plain = false, trim = HOSP_TRIM): Edge[] {
  const ring = offset(positive(clean(poly)), 0.13);
  const nb = { id: b.id + tag, poly: ring, height, kind: b.kind, roof: "flat", tint, trim } as Building;
  if (plain) plainBody(k, nb, fk);
  else buildGeneric(k, nb, fk);
  return edgesOf(positive(clean(ring)));
}

/** Part of a round glass bay, angles in degrees (0 = east, 90 = south). */
function roundBay(k: Kit, cx: number, cz: number, r: number, a0: number, a1: number, y0: number, y1: number, fh: number, tint = "#b9d6d6", frame = "#dfe3e0") {
  const n = 8, at = (i: number): XZ => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cz + r * Math.sin(a)];
  };
  const floors: number[] = [];
  for (let y = y0 + fh; y < y1 - 1; y += fh) floors.push(y);
  for (let i = 0; i < n; i++) curtain(k, edge(at(i), at(i + 1)), 0, edge(at(i), at(i + 1)).L, y0, y1, { o: 0, floors, vx: 3, tint, frame });
  const pts = Array.from({ length: n + 1 }, (_, i) => at(i));
  cap(k.g.roofFlat.setCol("#e4e1da"), positive(clean(pts)), undefined, y1);
  for (const c of polyColliders(positive(clean(pts)), undefined, y0, y1, 0.5)) k.colliders.push(c);
}

function hospital(k: Kit, full: Building) {
  // the Rainbow drop-off canopy is part of the OSM outline: it is open underneath, so leave it out of the walls
  const b = { ...full, poly: full.poly.filter((p) => !RAINBOW_CANOPY.some((q) => q !== RAINBOW_CANOPY[4] && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3)) };
  const ps = b.parts ?? [], mid = (p: { poly: XZ[] }): XZ => [p.poly.reduce((s, q) => s + q[0], 0) / p.poly.length, p.poly.reduce((s, q) => s + q[1], 0) / p.poly.length];
  const near = (x: number, z: number, h: number) => ps.find((p) => { const m = mid(p); return Math.hypot(m[0] - x, m[1] - z) < 4 && Math.abs(p.height - h) < 2; });
  const seid = near(195, -390, 42), sign = near(256, -264, 42), horv = near(232, -244, 42);
  const own = new Set([seid, sign, horv]);
  const lerner = [near(178, -42, 26), near(186, -21, 26)];
  const parts = ps.filter((p) => !own.has(p)).map((p) => (lerner.includes(p) ? { ...p, height: 36 } : p));
  buildGeneric(k, { ...b, style: undefined, levels: 5, tint: HOSP, trim: HOSP_TRIM, parts }, "punched");
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo, belt = offset(ring, 0.12);
  for (const [y, h] of [[4.3, 0.4]]) {
    walls(k.g.plain.setCol(HOSP_TRIM), belt, lo + y, lo + y + h, 0, null);
    band(k.g.plain, ring, belt, lo + y + h, true);
  }

  if (seid) {
    const A: XZ = [145.5, -416.2], B: XZ = [168.2, -436.6], W = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const E = block(k, b, "s", [B, [165.3, -431.8], [160.4, -421.2], A, [210.3, -355.4], [230.6, -377.6]], seid.height, "#eef0ee", "concrete", true, "#eef0ee"), g0 = groundRange(k.world, seid.poly).lo, top = g0 + seid.height;
    const fh = 4.15, floors = Array.from({ length: 9 }, (_, i) => g0 + 4.6 + fh * i);
    for (const e of E) {
      const end = e.L < 36, euclid = end && e.nx < 0 && e.nz < 0;
      if (end && !euclid) {
        grid(k, b, e, { w: 2.2, h: 1.7, gap: 3.4, rows: floors.map((y) => y + 1), frame: "#c9cecd", margin: 1 });
        continue;
      }
      if (!euclid) {
        for (const y of floors) { // ribbons of glass between white fritted bands
          if (y > top - 3) continue;
          panel(k, e, 0.4, e.L - 0.4, y + 0.7, y + 3, "#8fa3ad", 0.05, "glass");
          const m = Math.round(e.L / 1.7);
          for (let j = 1; j < m; j++) e.F.box(k.g.plain.setCol("#e6e9e8"), (e.L * j) / m, y + 0.7, -0.08, 0.08, 2.3, 0.06);
        }
        continue;
      }
      // the scooped Euclid front
      curtain(k, e, 0.3, e.L - 0.3, g0 + 4.6, top, { o: 0.1, floors, vx: 2.2, tint: "#6f8594", frame: "#3b444a" });
      const u = (p: XZ) => ((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1])) / W, ua = u(e.a), uq = u(e.q);
      const xAt = (v: number) => Math.min(e.L, Math.max(0, ((v - ua) / (uq - ua)) * e.L));
      for (let i = 0; i < 18; i++) {
        const t = (i + 0.5) / 18, m = W * (0.5 - 0.16 - 0.26 * Math.pow(Math.abs(t - 0.62) / 0.62, 1.6));
        const ya = g0 + 4.6 + ((top - g0 - 4.6) * i) / 18, yb = g0 + 4.6 + ((top - g0 - 4.6) * (i + 1)) / 18 - 0.14;
        for (const [v0, v1] of [[0, m], [W - m, W]]) {
          const x0 = Math.min(xAt(v0), xAt(v1)), x1 = Math.max(xAt(v0), xAt(v1));
          if (x1 - x0 > 0.1) panel(k, e, x0, x1, ya, yb, "#e8ebea", 0.24);
        }
      }
    }
  }
  if (horv) {
    const E = block(k, b, "h", horv.poly, horv.height, HOSP, "punched");
    for (const e of E) if (e.L > 30 && e.nx < 0) curtain(k, e, 3, e.L * 0.62, lo + 4.4, lo + horv.height + 0.6, { o: 0.4, vx: 1.8, floors: [9, 13.2, 17.4, 21.6, 25.8, 30, 34.2, 38.4].map((y) => lo + y), tint: "#4f8d8f", frame: TEAL });
  }
  // the long low block on the service drive south of the sign tower (Street View from 317,-284): its whole ground
  // storey is green-tinted glass in dark green frames, in bays between stone piers, under the stone belt
  for (const e of edgesOf(ring)) {
    const m = along(e, e.L / 2);
    if (e.L < 40 || Math.hypot(m[0] - 285.5, m[1] + 284.5) > 6) continue;
    const n = Math.round(e.L / 5.6), s = e.L / n, hs = [0, 0.5, 1].map((t) => { const p = along(e, e.L * t, 0.8); return k.world.heightAt(p[0], p[1]); });
    const yT = Math.max(...hs) + 3.3; // the drive falls about 2 m along the block; the glass storey keeps one top line
    e.F.box(k.g.ashlar.setCol("#cfc6b4"), e.L / 2, yT, -0.07, e.L, 0.55, 0.14);
    for (let j = 0; j < n; j++) {
      const a = s * j + 0.6, q = s * (j + 1) - 0.6, P = along(e, (a + q) / 2, 0.8), gy = k.world.heightAt(P[0], P[1]);
      const onWalk = [0, 0.25, 0.5, 0.75, 1].some((t) => { const p = along(e, a + (q - a) * t, 0.25); return !pavementOf(k.world.data).clear(p[0], p[1], 0.05); });
      if (yT - gy < 2.6 || onWalk || !clearOfDoor(k, b, P, gy + 1, s / 2 + 1)) continue; // where a footway runs against the wall the painted wall stays
      curtain(k, e, a, q, gy + 0.45, yT, { o: 0.1, vx: 1.2, floors: [yT - 1.1], tint: "#5d8f8c", frame: "#2a4a40" });
      panel(k, e, a, q, gy - 0.3, gy + 0.45, "#b9b2a2", 0.1, "ashlar");
    }
  }
  if (sign) {
    const H = 51, E = block(k, b, "t", sign.poly, H, "#dccdb0", "concrete", true);
    const y0 = groundRange(k.world, sign.poly).lo;
    for (const e of E) {
      if (e.L < 8) continue;
      grid(k, b, e, { w: 1.2, h: 1.5, gap: e.L, rows: Array.from({ length: 8 }, (_, i) => y0 + 8 + i * 4), frame: "#8c8577", x0: e.L / 2 - 2, x1: e.L / 2 + 2, margin: 0 });
      panel(k, e, e.L / 2 - 2.1, e.L / 2 + 2.1, y0 + H - 8.6, y0 + H - 3.2, "#9b1c2f", 0.12);
      const p = (x: number, y: number): V3 => e.F.p(e.L / 2 + x, y, -0.12);
      k.g.plain.setCol("#9b1c2f").quadOut(p(-2.1, y0 + H - 8.6), p(0, y0 + H - 10.6), p(0, y0 + H - 10.6), p(2.1, y0 + H - 8.6), e.nx, 0, e.nz);
      letters(k, e, e.L / 2, y0 + H - 6, 3.6, 2.2, "UH", "#ffffff", "#9b1c2f", 0.18);
      letters(k, e, e.L / 2, y0 + H - 12.6, Math.min(9, e.L - 1), 1.5, "University Hospitals", "#6b1f2c", "#dccdb0", 0.14);
    }
  }
  // Lerner Tower: round glass bays and the drop-off canopy towards Adelbert
  const g = k.world.heightAt(150, -14);
  roundBay(k, 150.6, -18.1, 4.2, 45, 225, g + 5.4, g + 34, 4.1);
  roundBay(k, 163.5, -18.2, 4, -45, 135, g + 5.4, g + 34, 4.1);
  canopy(k, edge([157.8, -11.9], [143.5, -24.3]), 4, 15, 1.6, g + 4.8, false, "#e3e2dc", "#d8d8d2");
  rainbowEntrance(k);
}

// Biomedical Research Building: red brick on a pale stone base, white cornice, steep green metal roof round the top.
function brb(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo, H = b.height - 6, T = lo + H;
  buildGeneric(k, { ...b, height: H, levels: 12, parts: undefined, roof: "flat", tint: "#e9c9bd", trim: "#e6e1d4" }, "modbrick", { exactTop: true });
  const out = offset(ring, 0.55), up = offset(ring, -3.4);
  walls(k.g.plain.setCol("#e6e1d4"), out, T - 0.7, T + 1, 0, null);
  band(k.g.plain, ring, out, T - 0.7, false);
  const sg = k.g.seam.setCol("#86b8a3");
  ring.forEach((_, i) => {
    const j = (i + 1) % ring.length, a = out[i], q = out[j], ia = up[i], iq = up[j], L = Math.hypot(q[0] - a[0], q[1] - a[1]);
    sg.quadOut([a[0], T + 1, a[1]], [q[0], T + 1, q[1]], [iq[0], T + 7, iq[1]], [ia[0], T + 7, ia[1]], q[1] - a[1], 1, a[0] - q[0], [0, 0, L, 0, L, 7, 0, 7]);
  });
  cap(k.g.roofFlat.setCol("#b9b6b0"), up, undefined, T + 6.6);
  footBand(k, ring, lo - 0.4, lo + 5.2, "#d9d3c5", "#efeadd");
  roundBay(k, 293.8, -129.3, 3.2, 135, 315, lo, T - 3, 4.4, "#8fb9c0", TEAL);
}

// Wolstein Research: cream stone and white ribbons, rounded stone wall with the name on Cornell Road.
// Wolstein (Street View May 2026, Circle Dr): bright white stone and metal round the green-grey ribbons.
function wolstein(k: Kit, b: Building) {
  buildGeneric(k, { ...b, style: undefined, tint: "#f4efe2", trim: "#f1efe9" }, "modern", { wall: "#fbfaf6" });
}

// The Artisan (Street View May and Oct 2026, Chester Ave): the blue glass tower comes down to the street at the west
// end (x < -481); east of it four garage decks behind screens of perforated grey metal, with paler panels in loose groups, over
// the black and glass ground floor. The screens stand 0.1 m off the glass the generic model draws (none on the wall
// it shares with the garage to the south).
function artisan(k: Kit, b: Building) {
  buildGeneric(k, b);
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo, X = -481, y0 = lo + 4.7, lev = 3.1;
  let h = 17;
  for (const e of edgesOf(ring)) {
    if (e.L < 1 || (e.nz > 0.9 && e.a[1] > -105)) continue;
    // the stretch of the edge east of X
    const ta = e.a[0] > X ? 0 : null, tq = e.q[0] > X ? e.L : null;
    if (ta === null && tq === null) continue;
    const tx = e.q[0] === e.a[0] ? 0 : ((X - e.a[0]) / (e.q[0] - e.a[0])) * e.L;
    const t0 = ta ?? tx, t1 = tq ?? tx;
    if (t1 - t0 < 0.5) continue;
    face(k.g.plain.setCol("#8d9193"), e.F, t0, t1, y0, y0 + 4 * lev, -0.1);
    for (let f = 0; f <= 4; f++) face(k.g.plain.setCol("#d6d7d6"), e.F, t0, t1, y0 + f * lev - 0.2, y0 + f * lev + 0.15, -0.12);
    for (let f = 0; f < 4; f++)
      for (let x = t0 + 0.4; x + 0.6 < t1; x += 0.9) {
        h = (h * 1103515245 + 12345) >>> 0;
        if (h % 5 > 1) continue;
        const n = 1 + (h >> 8) % 5, w = Math.min(t1 - 0.3, x + n * 0.32) - x;
        face(k.g.plain.setCol(h % 3 ? "#eeefed" : "#6c7073"), e.F, x, x + w, y0 + f * lev + 0.15, y0 + (f + 1) * lev - 0.2, -0.11);
        x += w;
      }
  }
  // street level of the podium's north face (Street View May 2026): a black and white photo mural across its east
  // half ending in a dark leasing banner with the name, then a dark service bay before the shop glass
  let m = 91;
  for (const e of edgesOf(ring)) {
    if (e.nz > -0.9 || Math.min(e.a[0], e.q[0]) < X) continue;
    const xAt = (t: number) => e.a[0] + ((e.q[0] - e.a[0]) * t) / e.L, east = xAt(0) > xAt(e.L);
    const P = along(e, e.L / 2, 0.5), gy = k.world.heightAt(P[0], P[1]), y0m = gy + 0.5, y1m = lo + 4.3;
    const tOf = (x: number) => ((x - e.a[0]) / (e.q[0] - e.a[0])) * e.L;
    if (Math.min(e.a[0], e.q[0]) > -460) {
      // the mural edge: from 0.6 m inside its east end to the banner, the banner 7 m wide at the west end
      const tE = tOf(Math.max(e.a[0], e.q[0]) - 0.6), tW = tOf(Math.min(e.a[0], e.q[0]) + 0.3), dir = tW > tE ? 1 : -1, tB = tW - dir * 7;
      const ok = (t: number) => clearOfDoor(k, b, along(e, t, 0.3), gy + 1, 1.6);
      for (let t = tE; (tB - t) * dir > 0.3; ) {
        m = (Math.imul(m, 1103515245) + 12345) >>> 0;
        const w = Math.min(0.8 + (m % 6) * 0.25, Math.abs(tB - t)), t2 = t + dir * w, a = Math.min(t, t2), q = Math.max(t, t2);
        if (ok((a + q) / 2)) {
          const tone = 70 + ((m >>> 4) % 8) * 18;
          face(k.g.plain.setCol(new THREE.Color(`rgb(${tone},${tone},${tone})`)), e.F, a, q, y0m, y1m, -0.16);
          // a figure or two in a lighter or darker grey
          for (let j = 0, nf = 2 + ((m >>> 9) % 3); j < nf; j++) {
            m = (Math.imul(m, 1103515245) + 12345) >>> 0;
            const fw = w * (0.3 + (m % 5) * 0.1), fx = a + (w - fw) * (((m >>> 5) % 10) / 10), fh = (y1m - y0m) * (0.3 + ((m >>> 11) % 6) * 0.1), fy = y0m + (y1m - y0m - fh) * (((m >>> 17) % 4) / 6), ft = Math.max(25, Math.min(235, tone + (((m >>> 14) % 2) ? 1 : -1) * (40 + ((m >>> 20) % 4) * 15)));
            const fg = k.g.plain.setCol(new THREE.Color(`rgb(${ft},${ft},${ft})`)), hw = Math.min(fw * 0.6, 0.5);
            face(fg, e.F, fx, fx + fw, fy, fy + fh, -0.17 - j * 0.004);
            if (fy + fh + hw < y1m) face(fg, e.F, fx + (fw - hw) / 2, fx + (fw + hw) / 2, fy + fh + 0.04, fy + fh + 0.04 + hw, -0.17 - j * 0.004); // a head
          }
        }
        t = t2;
      }
      const a = Math.min(tB, tW), q = Math.max(tB, tW);
      face(k.g.plain.setCol("#262628"), e.F, a, q, y0m, y1m, -0.16);
      kletters(k, e.F, "ARTISAN", (a + q) / 2, y0m + 0.9, -0.17, 0.42, "#e8e6e0", "plain", 0.12, 0.02);
      face(k.g.plain.setCol("#e8e6e0"), e.F, a + 0.6, q - 0.6, y0m + 1.6, y0m + 1.64, -0.17);
      void east;
    } else {
      // the dark service bay west of the mural
      const t0 = tOf(-456), t1 = tOf(-461.5), a = Math.min(t0, t1), q = Math.max(t0, t1);
      if (q > a + 1 && clearOfDoor(k, b, along(e, (a + q) / 2, 0.3), gy + 1, 2)) {
        face(k.g.plain.setCol("#2a2b2d"), e.F, a, q, gy, y1m + 0.3, -0.16);
        face(k.g.plain.setCol("#3a3c3f"), e.F, (a + q) / 2 - 0.5, (a + q) / 2 + 0.5, gy, gy + 2.2, -0.17); // its door
      }
    }
  }
}

const reskin = (fk: FacadeKind, tint: string, trim = HOSP_TRIM, more: Partial<Building> = {}) => (k: Kit, b: Building) => buildGeneric(k, { ...b, style: undefined, tint, trim, ...more }, fk);

// Robbins (Street View May 2026, from Cornell Rd): buff concrete in bays between deep piers. A dark glass ground floor
// under a concrete beam; over it the lower storeys have one tall navy strip of two lights per bay (two in the wide
// bays), about six metres high in pale frames; the top storeys have close-set pairs of small windows.
// On Circle Drive the building stands on a terrace behind a retaining wall, and its storeys count from the terrace:
// the glass ground floor starts at the top of the wall. Elsewhere the ground is lower and a concrete plinth carries the
// building down to it.
function robbins(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo;
  // the terrace level: the floor of its glass door (data/doors.ts gives it 3.5 m over the ground in front)
  let base = lo + 4.3;
  const td = doorSpecs(k.world, b).find((d) => (d.rise ?? 0) > 1);
  if (td) {
    let g = -Infinity;
    for (const s of [-td.w / 2, 0, td.w / 2]) for (const t of [0.25, 1.0]) g = Math.max(g, k.world.heightAt(td.x - td.nz * s + td.nx * t, td.z + td.nx * s + td.nz * t));
    base = g + (td.rise ?? 0) - 0.05; // the door's threshold slab stands 5 cm proud of the paving
  }
  const top = base + b.height, deck = robbinsTerrace(k, base);
  plainBody(k, { ...b, height: top - lo, style: undefined, tint: "#dcc6a6", trim: "#d2bf9f" }, "concrete", false);
  const PIER = "#cdb694", FR = "#d6d1c4", y0 = base + 5.3, y1 = base + 11.3;
  for (const e of edgesOf(ring)) {
    if (e.L < 6) continue;
    const n = Math.max(1, Math.round(e.L / 4.3)), s = e.L / n;
    for (let i = 0; i <= n; i++) e.F.box(k.g.plain.setCol(PIER), Math.min(e.L - 0.3, Math.max(0.3, i * s)), lo, -0.07, 0.6, top - lo, 0.14);
    e.F.box(k.g.plain.setCol(PIER), e.L / 2, base + 3.9, -0.07, e.L, 0.6, 0.14); // the beam over the ground floor
    for (let j = 0; j < n; j++) {
      const c = s * (j + 0.5), P = along(e, c, 0.8), onDeck = pointIn(deck, undefined, P[0], P[1]), gy = onDeck ? base : k.world.heightAt(P[0], P[1]);
      const a = c - s / 2 + 0.35, q = c + s / 2 - 0.35, g0 = onDeck ? base + 0.02 : base + 0.25;
      const door = doorsOf(k, b).find((d) => d.y > base - 1 && Math.hypot(d.x - P[0], d.z - P[1]) < s / 2 + 1);
      const atStreet = doorsOf(k, b).some((d) => d.y < base - 1 && Math.hypot(d.x - P[0], d.z - P[1]) < s / 2 + 1);
      // the plinth: board-marked concrete like the terrace wall, down to the ground (not over a street-level door)
      if (!onDeck && gy < base - 0.1 && !atStreet) face(k.g.plain.setCol("#cfc9bb"), e.F, c - s / 2, c + s / 2, gy - 0.3, base, -0.04);
      // ground floor: dark glass in thin black mullions between the piers (round a terrace door: glass beside and over it)
      const mu = k.g.plain.setCol("#1f2326");
      const glass = (x0: number, x1: number, y: number, rows: boolean) => {
        if (x1 - x0 < 0.3) return;
        panel(k, e, x0, x1, y, base + 3.9, "#30373c", 0.05, "glass");
        const m = Math.max(1, Math.round((x1 - x0) / 1.2));
        for (let i = 1; i < m; i++) face(mu, e.F, x0 + ((x1 - x0) * i) / m - 0.035, x0 + ((x1 - x0) * i) / m + 0.035, y, base + 3.9, -0.07);
        if (rows) face(mu, e.F, x0, x1, y + 2.37, y + 2.44, -0.07);
      };
      if (door) {
        const t = (door.x - e.a[0]) * (e.q[0] - e.a[0]) / e.L + (door.z - e.a[1]) * (e.q[1] - e.a[1]) / e.L, hw = (door.w ?? 2.2) / 2 + 0.2;
        glass(a, t - hw, g0, true);
        glass(t + hw, q, g0, true);
        glass(t - hw, t + hw, door.y + 2.75, false);
      } else glass(a, q, g0, true);
      // lower storeys: tall navy strips, two lights wide
      for (const x of s > 5.2 ? [c - s * 0.2, c + s * 0.2] : [c]) {
        const w = 1.05;
        panel(k, e, x - w / 2, x + w / 2, y0, y1, "#2b3a5c", 0.04, "glass");
        const f = k.g.plain.setCol(FR);
        for (const fx of [x - w / 2, x, x + w / 2]) { const hw = fx === x ? 0.03 : 0.05; face(f, e.F, fx - hw, fx + hw, y0 - 0.06, y1 + 0.06, -0.07); }
        for (let r = 0; r <= 5; r++) { const y = y0 + ((y1 - y0) * r) / 5, hh = r % 5 ? 0.03 : 0.05; face(f, e.F, x - w / 2, x + w / 2, y - hh, y + hh, -0.07); }
      }
      // top storeys: pairs of small windows, two pairs to a bay
      for (const y of [base + 12.6, base + 15.4]) {
        if (y + 1.5 > top - 0.6) continue;
        for (const x of [c - s * 0.22, c + s * 0.22]) for (const d of [-0.32, 0.32]) win(k, e, x + d, y, 0.5, 1.5, "#6f675a", 0.06, 0.05);
      }
    }
  }
}

// Robbins' terrace (Street View May 2026 from Cornell Rd at 429,-46): pale board-marked concrete panels about 3.4 m
// high at the back of the Circle Drive footway, a ledge, then a parapet set back a little, with dark lamps every 12 m on the
// wall. It holds up a paved terrace from the wall back to the building, with a lawn under the trees at its north end
// (the trees there stand on it). The mapped steps at its south end (OSM, 414.7,-42.3 down to 409.4,-31.6) climb the
// whole height here; the game ground under the terrace is flat, so the steps and the deck are built solid with
// colliders, over the flat flight the stairs layer lays there. Returns the terrace outline.
function robbinsTerrace(k: Kit, D: number): XZ[] {
  // the flight: bottom, top, half width (OSM: 2.6 m) and the cheeks beside it
  const B: XZ = [409.4, -31.6], T: XZ = [414.7, -42.3], HW = 1.3, CH = 0.3;
  const L = Math.hypot(T[0] - B[0], T[1] - B[1]), ux = (T[0] - B[0]) / L, uz = (T[1] - B[1]) / L, ex = -uz, ez = ux; // e: to the east
  const C1: XZ = [T[0] + ex * (HW + CH / 2), T[1] + ez * (HW + CH / 2)], C2: XZ = [T[0] - ex * (HW + CH / 2), T[1] - ez * (HW + CH / 2)];
  // the terrace: the wall along Circle Drive, its north end, the building's walls, and its south edge west of the flight
  const FACE: XZ = [393.3, -43.05]; // on the building's long Circle Drive front
  const ring = positive([C1, [423.7, -59.7], [435.2, -85.2], [438.9, -95.3], [403, -94.9], [407.1, -91.6], [416.8, -81.3], [414.6, -78.6], [420.8, -72.4], FACE, C2]);
  const runs: XZ[][] = [[[403, -94.9], [438.9, -95.3], [435.2, -85.2], [423.7, -59.7], C1], [C2, FACE]];
  const CON = "#cfc9bb", LEDGE = "#dcd7cb", T0 = 0.45;
  // the deck: paving, then the lawn under the trees
  cap(k.g.plain.setCol("#c4bfb3"), ring, undefined, D);
  const lawn: XZ[] = [[423.5, -68.5], [433, -84.8], [436.4, -93.6], [406.6, -93.5], [409.2, -91.3], [418.9, -81], [416.8, -78.5], [421.8, -73.5]];
  cap(k.g.plain.setCol("#6c8048"), positive(lawn), undefined, D + 0.03);
  const kerb = k.g.plain.setCol("#b3ad9f");
  for (let i = 0; i < lawn.length; i++) { const e = edge(lawn[i], lawn[(i + 1) % lawn.length]); e.F.box(kerb, e.L / 2, D, 0, e.L + 0.15, 0.08, 0.15); }
  let gmin = Infinity;
  for (let x = 392; x < 440; x += 2) for (let z = -96; z < -41; z += 2) if (pointIn(ring, undefined, x, z)) gmin = Math.min(gmin, k.world.heightAt(x, z));
  for (const c of polyColliders(ring, undefined, gmin - 0.5, D, 0.9)) k.colliders.push(c);
  // the walls: lower wall to the deck, a ledge, the parapet set back above it
  let run0 = 0; // lamps every 12 m along the Circle Drive wall
  for (const run of runs)
    for (let i = 0; i + 1 < run.length; i++) {
      let e = edge(run[i], run[i + 1]);
      const m = along(e, e.L / 2, 0.6);
      if (pointIn(ring, undefined, m[0], m[1])) e = edge(run[i + 1], run[i]); // local -z: away from the deck
      const F = e.F, Lw = e.L, ga = k.world.heightAt(e.a[0], e.a[1]), gq = k.world.heightAt(e.q[0], e.q[1]), y0 = Math.min(ga, gq) - 0.4, gt = Math.max(ga, gq);
      F.box(k.g.plain.setCol(CON), Lw / 2, y0, 0, Lw + T0, D - 0.12 - y0, T0);
      F.box(k.g.plain.setCol(LEDGE), Lw / 2, D - 0.12, -0.03, Lw + T0 + 0.06, 0.12, T0 + 0.1);
      F.box(k.g.plain.setCol(CON), Lw / 2, D, 0.075, Lw + 0.3, 0.95, 0.3);
      F.box(k.g.plain.setCol(LEDGE), Lw / 2, D + 0.95, 0.075, Lw + 0.36, 0.1, 0.38);
      const seam = k.g.plain.setCol("#b8b2a4");
      for (let x = 1.4; x < Lw - 0.3; x += 1.4) face(seam, F, x - 0.025, x + 0.025, gt - 0.1, D - 0.14, -(T0 / 2 + 0.01));
      face(seam, F, 0, Lw, D - 0.6, D - 0.55, -(T0 / 2 + 0.01));
      if (run === runs[0] && i > 0) for (let x = 6 - (run0 % 12); x < Lw - 1; x += 12) if (x > 1) F.box(k.g.plain.setCol("#3a3d40"), x, D - 1.05, -(T0 / 2 + 0.08), 0.42, 0.22, 0.16);
      colStrip(k, F, Lw / 2, 0, Lw + T0, T0, y0, D + 1.05);
      if (run === runs[0] && i > 0) run0 += Lw;
    }
  // the steps, over the mapped flight, with concrete cheeks stepping up beside them
  const yb = k.world.heightAt(B[0], B[1]) + 0.02, F = new Frame(B[0], 0, B[1], Math.atan2(ux, uz)); // local +z: up the flight, +x: west
  steps(k, F, 0, HW * 2, 0, L, yb, D, "#c9c3b6");
  const n = Math.max(1, Math.round((D - yb) / 0.17)), dz = L / n, dy = (D - yb) / n;
  for (const side of [-1, 1])
    for (let i = 0; i < n; i++) {
      const x = side * (HW + CH / 2), yt = yb + dy * (i + 1) + 0.6;
      F.box(k.g.plain.setCol(CON), x, yb - 0.3, dz * (i + 0.5), CH, yt - yb + 0.3, dz + 0.01);
      colBox(k, F, x, dz * (i + 0.5), CH, dz, yb - 0.3, yt);
    }
  return ring;
}

// UH Service Building (Street View from the court at 324,16, May 2025): buff brick, five and six storeys over the low
// dock wing, with big dark steel windows of three by three panes and single sash windows between them.
function serviceBuilding(k: Kit, b: Building) {
  plainBody(k, { ...b, style: undefined, tint: "#dccb9f", trim: "#cdb68c" }, "buff", false);
  const main = positive(clean(b.poly)), lo = groundRange(k.world, main).lo, mainTop = lo + b.height;
  const rings = [{ r: main, top: mainTop }, ...(b.parts ?? []).map((p) => ({ r: positive(clean(p.poly)), top: lo + p.height }))];
  const solid = (p: XZ, y: number) => rings.some((q) => q.top > y && pointIn(q.r, undefined, p[0], p[1]));
  const done: [number, number, number][] = [], FH = 3.6, STEEL = "#3d4144", SILL = "#cdb68c";
  for (const { r, top } of rings)
    for (const e of edgesOf(r)) {
      if (e.L < 3) continue;
      const n = Math.max(1, Math.round(e.L / 4.4)), s = e.L / n;
      for (let j = 0; j < n; j++) {
        const x = s * (j + 0.5), P = along(e, x, 0.6), W = along(e, x), gy = k.world.heightAt(P[0], P[1]), big = (j + e.i) % 2 === 0 && s > 3.6;
        const w = big ? Math.min(2.6, s - 1.2) : 1, h = big ? 2.4 : 1.8;
        for (let y = lo + 1; y + 1.4 < top - 0.5; y += FH) {
          const hh = Math.min(h, top - 0.5 - y); // the low wing's top storey is a little shorter
          if (y < gy + 0.6 || solid(P, y - 0.3) || solid(P, y + hh) || !clearOfDoor(k, b, P, y)) continue;
          if (done.some((d) => Math.abs(d[2] - y) < 1 && Math.hypot(d[0] - W[0], d[1] - W[1]) < 1.6)) continue;
          done.push([W[0], W[1], y]);
          kwin(k, e.F, x, y, w, hh, big ? { frame: STEEL, cols: 3, rows: 3, sill: SILL, z: -0.03 } : { frame: STEEL, rows: 2, sill: SILL, z: -0.03 });
        }
      }
    }
}

// Power plant: two tall brick stacks over the roof.
function powerPlant(k: Kit, b: Building) {
  buildGeneric(k, { ...b, style: undefined, tint: "#d9c6a2", trim: "#cbbd9f" }, "warehouse");
  for (const [x, z, h, r, col, tip] of [[328.2, 53.6, 58, 2.6, "#8d5a44", "#cdb06c"], [340.2, 56.4, 64, 2.1, "#7b6c60", "#5c5650"]] as const) {
    const y = k.world.heightAt(x, z), top = new THREE.CylinderGeometry(r * 0.8, r * 0.84, h * 0.2, 20), low = new THREE.CylinderGeometry(r * 0.84, r, h * 0.8, 20);
    k.g.plain.setCol(col).add(low, new THREE.Matrix4().makeTranslation(x, y + h * 0.4, z));
    k.g.plain.setCol(tip).add(top, new THREE.Matrix4().makeTranslation(x, y + h * 0.9, z));
    low.dispose();
    top.dispose();
  }
}

// ------------------------------------------------------------------------------------------------
// Little Italy: Holy Rosary Church on Mayfield Road (1905 brown-red brick, stone base and arches, domed bell tower on
// the Coltman Road corner, a shorter tower west) and Presti's Bakery (grey clapboard house over a glass shopfront).
// ------------------------------------------------------------------------------------------------
const CH_STONE = "#b9a280";

/** Round-headed window with a stone surround; `y1` is the springing line. */
function archWin(k: Kit, e: Edge, x: number, w: number, y0: number, y1: number, o = 0.06, dark = false) {
  const g = k.g.plain.setCol(CH_STONE), R = w / 2 + 0.28, p = (xx: number, y: number): V3 => e.F.p(x + xx, y, -o);
  g.quadOut(p(-R, y0 - 0.25), p(R, y0 - 0.25), p(R, y1), p(-R, y1), e.nx, 0, e.nz);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI, c = ((i + 1) / 8) * Math.PI;
    g.quadOut(p(0, y1), p(R * Math.cos(a), y1 + R * Math.sin(a)), p(R * Math.cos(c), y1 + R * Math.sin(c)), p(0, y1), e.nx, 0, e.nz);
  }
  if (!dark) return windowQ(k, e.F, x - w / 2, x + w / 2, y0, y1 + w * 0.1, -(o + 0.05), -1, w * 0.4);
  const d = k.g.plain.setCol("#23262a"), q = (xx: number, y: number): V3 => e.F.p(x + xx, y, -o - 0.05), r = w / 2;
  d.quadOut(q(-r, y0), q(r, y0), q(r, y1), q(-r, y1), e.nx, 0, e.nz);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI, c = ((i + 1) / 8) * Math.PI;
    d.quadOut(q(0, y1), q(r * Math.cos(a), y1 + r * Math.sin(a)), q(r * Math.cos(c), y1 + r * Math.sin(c)), q(0, y1), e.nx, 0, e.nz);
  }
}

// Holy Rosary's entrance terrace (Street View 2024): a stone landing as high as the plinth across the middle bay with an
// iron railing on its front, a flight down each side along the wall, oak doors in the two arches.
function frontStair(k: Kit, b: Building, e: Edge, yT: number) {
  const c = e.L / 2, hw = 3.6, D = 1.9, W = 1.6, IRON = "#2b2b2a";
  const g0 = Math.min(...[-hw, 0, hw].map((x) => { const p = along(e, c + x, D); return k.world.heightAt(p[0], p[1]); }));
  e.F.box(k.g.ashlar.setCol(CH_STONE), c, g0 - 0.3, -D / 2, hw * 2, yT - g0 + 0.3, D);
  colBox(k, e.F, c, -D / 2, hw * 2, D, g0 - 0.3, yT);
  railing(k, along(e, c - hw + 0.1, D - 0.08), along(e, c + hw - 0.1, D - 0.08), yT, IRON, 1, 2);
  for (const s of [-1, 1]) {
    const p = along(e, c + s * (hw + 1.8), W / 2), y0 = k.world.heightAt(p[0], p[1]), n = Math.max(1, Math.round((yT - y0) / 0.17)), run = n * 0.3;
    const o = along(e, c, W / 2), F = new Frame(o[0], 0, o[1], e.F.yaw - (s * Math.PI) / 2);
    steps(k, F, 0, W, -(hw + run), -hw, y0, yT, CH_STONE);
    // stone cheek on the open side, its top following the flight, and the iron handrail over it
    const len = Math.hypot(run, yT - y0), tilt = Math.atan2(yT - y0, run), lx = s > 0 ? -W / 2 - 0.12 : W / 2 + 0.12;
    const m = (y: number) => F.m(lx, y, -(hw + run / 2), 0, 1, 1, 1, -tilt);
    const box = new THREE.BoxGeometry(0.25, 0.5, len);
    k.g.ashlar.setCol(CH_STONE).add(box, m((y0 + yT) / 2 + 0.05));
    const bar = new THREE.BoxGeometry(0.06, 0.06, len);
    k.g.plain.setCol(IRON).add(bar, m((y0 + yT) / 2 + 1.05));
    for (let i = 0; i <= n; i += 2) F.box(k.g.plain, lx, y0 + ((yT - y0) * i) / n + 0.3, -(hw + run) + (run * i) / n, 0.04, 0.8, 0.04);
    box.dispose();
    bar.dispose();
    const a = along(e, c + s * hw, W + 0.12), q = along(e, c + s * (hw + run), W + 0.12);
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6, t1 = (i + 1) / 6, ya = yT + (y0 - yT) * t1;
      k.colliders.push({ minX: Math.min(a[0] + (q[0] - a[0]) * t0, a[0] + (q[0] - a[0]) * t1) - 0.13, maxX: Math.max(a[0] + (q[0] - a[0]) * t0, a[0] + (q[0] - a[0]) * t1) + 0.13, minZ: Math.min(a[1] + (q[1] - a[1]) * t0, a[1] + (q[1] - a[1]) * t1) - 0.13, maxZ: Math.max(a[1] + (q[1] - a[1]) * t0, a[1] + (q[1] - a[1]) * t1) + 0.13, minY: ya - 0.3, maxY: ya + 1.1 });
    }
    // oak double doors in the arch
    e.F.box(k.g.plain.setCol("#4d3424"), c + s * 1.25, yT, -0.27, 1.5, 2.25, 0.1);
    e.F.box(k.g.plain.setCol("#2f2119"), c + s * 1.25, yT, -0.33, 0.05, 2.25, 0.04);
  }
  const l = along(e, c, 0.9);
  k.lights.push({ x: l[0], y: yT + 2.9, z: l[1], r: 2.4, color: "#ffd59a" });
  for (const d of doorsOf(k, b)) if (d.nx * e.nx + d.nz * e.nz > 0.9) d.y = yT; // the mapped door, drawn here up the stair
}

function holyRosary(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo, BR = "#a3948a", H = 11.6;
  plainBody(k, { ...b, height: H, style: undefined, tint: BR, trim: CH_STONE }, "modbrick", true, false, { look: false, steps: false });
  footBand(k, ring, lo - 0.4, lo + 1.9, CH_STONE, CH_STONE);
  for (const e of edgesOf(ring)) {
    if (e.L < 5) continue;
    if (e.nz > 0.9 && e.L > 20) { // Mayfield front
      frontStair(k, b, e, lo + 2);
      for (const s of [-1, 1]) archWin(k, e, e.L / 2 + s * 1.25, 1.9, lo + 7.2, lo + 10.4);
      for (const s of [-1, 1]) {
        archWin(k, e, e.L / 2 + s * 4.6, 1, lo + 7.2, lo + 8.8);
        archWin(k, e, e.L / 2 + s * 4.6, 1, lo + 3.2, lo + 4.8);
      }
      for (const x of [e.L / 2 - 3.1, e.L / 2 + 3.1, 5.6, e.L - 5.6]) e.F.box(k.g.modbrick.setCol(BR), x, lo + 1.9, -0.2, 0.9, H - 1.9, 0.4);
      for (const s of [-1, 1]) archWin(k, e, e.L / 2 + s * 1.25, 1.8, lo + 2, lo + 4.4, 0.16, true);
      e.F.box(k.g.plain.setCol(CH_STONE), e.L / 2, lo + 6.1, -0.15, e.L, 0.5, 0.3);
      e.F.box(k.g.plain.setCol(CH_STONE), e.L / 2, lo + H - 0.2, -0.25, e.L, 0.5, 0.5);
      // pedimented gable over the middle
      const P = (x: number, y: number, o: number): V3 => e.F.p(e.L / 2 + x, y, -o), hw = 5.6, gy = lo + H + 0.3;
      k.g.modbrick.setCol(BR).quadOut(P(-hw, gy, 0.05), P(hw, gy, 0.05), P(0, gy + 5.6, 0.05), P(0, gy + 5.6, 0.05), e.nx, 0, e.nz);
      k.g.modbrick.quadOut(P(-hw, gy, -0.8), P(hw, gy, -0.8), P(0, gy + 5.6, -0.8), P(0, gy + 5.6, -0.8), -e.nx, 0, -e.nz);
      for (const s of [-1, 1]) k.g.plain.setCol(CH_STONE).quadOut(P(s * (hw + 0.3), gy - 0.1, 0.3), P(0, gy + 5.95, 0.3), P(0, gy + 5.95, -1), P(s * (hw + 0.3), gy - 0.1, -1), 0, 1, 0);
      archWin(k, e, 0 + e.L / 2, 1.5, gy + 1.2, gy + 2.2);
      letters(k, e, e.L / 2, lo + 6.7, 6, 0.6, "HOLY ROSARY CHURCH", "#4a3a2c", CH_STONE, 0.32);
      continue;
    }
    const n = Math.floor(e.L / 4.4);
    for (let i = 0; i < n; i++) archWin(k, e, (e.L * (i + 0.5)) / n, 1.5, lo + 3.4, lo + 7.4);
  }
  const tower = (x0: number, x1: number, z0: number, z1: number, h: number, tag: string, dome: number) => {
    const E = block(k, b, tag, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], h, BR, "modbrick", true, CH_STONE);
    for (const e of E) {
      archWin(k, e, e.L / 2, 1.1, lo + h - 5, lo + h - 2.6, 0.06, true);
      if (Math.hypot((x0 + x1) / 2 - e.a[0], 0) > 0 && e.nz > 0.5) {
        archWin(k, e, e.L / 2, 0.9, lo + 3.2, lo + 5);
        archWin(k, e, e.L / 2, 0.9, lo + 8.2, lo + 11);
      }
      for (const y of [lo + h - 6.2, lo + h - 0.4]) e.F.box(k.g.plain.setCol(CH_STONE), e.L / 2, y, -0.1, e.L + 0.4, 0.4, 0.3);
      for (const x of [0.45, e.L - 0.45]) e.F.box(k.g.modbrick.setCol(BR), x, lo + 1.9, -0.12, 0.9, h - 8.2, 0.25);
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = lo + h + 0.9, at = (dy: number) => new THREE.Matrix4().makeTranslation(cx, y + dy, cz);
    const drum = new THREE.CylinderGeometry(dome, dome, 2.6, 16), cup = new THREE.SphereGeometry(dome * 1.06, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), lantern = new THREE.CylinderGeometry(0.35, 0.4, 1.3, 8), tip = new THREE.ConeGeometry(0.4, 1.4, 8);
    k.g.modbrick.setCol(BR).add(drum, at(1.3));
    k.g.plain.setCol("#46524e").add(cup, at(2.6));
    k.g.plain.setCol(CH_STONE).add(lantern, at(2.6 + dome * 1.06 + 0.5));
    k.g.plain.setCol("#46524e").add(tip, at(2.6 + dome * 1.06 + 1.8));
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * (Math.PI / 4), u: XZ = [cx + Math.cos(a) * (dome + 0.02), cz + Math.sin(a) * (dome + 0.02)], t: XZ = [-Math.sin(a), Math.cos(a)];
      archWin(k, edge([u[0] - t[0] * 0.5, u[1] - t[1] * 0.5], [u[0] + t[0] * 0.5, u[1] + t[1] * 0.5]), 0.5, 0.5, y + 0.5, y + 1.6, 0.02, true);
    }
    for (const g of [drum, cup, lantern, tip]) g.dispose();
  };
  tower(788.7, 793.9, -531.4, -526.4, 20, "e", 2);
  tower(771.4, 776.2, -531.2, -526.4, 14.5, "w", 1.6);
}

function prestis(k: Kit, b: Building) {
  buildGeneric(k, { ...b, style: undefined, tint: "#8b9086", trim: "#d8d2c2", kind: "house" }, "house");
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo;
  for (const e of edgesOf(ring)) {
    if (e.nz < 0.9) continue;
    const doors = doorsOf(k, b).map((d) => (d.x - e.a[0]) * ((e.q[0] - e.a[0]) / e.L));
    for (let x = 0.4; x + 2.2 < e.L; x += 2.4) if (!doors.some((d) => Math.abs(d - x - 1.1) < 2.1)) curtain(k, e, x, x + 2.2, lo + 0.7, lo + 2.9, { o: 0.08, vx: 2.2, frame: "#3a3430" });
    e.F.box(k.g.plain.setCol("#3a3430"), e.L / 2, lo + 3.1, -0.35, e.L, 0.95, 0.7);
    letters(k, e, e.L / 2, lo + 3.6, 7, 0.8, "PRESTI'S BAKERY", "#f2dfae", "#3a3430", 0.74);
  }
}

// Mayfield Road shops: a glass shopfront, name board and awning along the street wall, brick shades that differ from
// house to house, a bracketed cornice on the flat-roofed ones.
const SHOP_TINTS = ["#ffffff", "#e6d2bd", "#d9b79f", "#f0e6d2", "#cdb6a6"], AWNINGS = ["#1f5a3a", "#7a1f2b", "#2b3a55", "#8a2f22"];
function shop(opt: { fk?: FacadeKind; tint?: string; awning?: string; porch?: boolean; name?: string; bays?: boolean; frame?: string; wall?: string } = {}) {
  return (k: Kit, b: Building) => {
    const ring = positive(clean(b.poly)), h = [...b.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const tint = opt.tint ?? SHOP_TINTS[h % SHOP_TINTS.length], name = opt.name ?? b.name;
    buildGeneric(k, { ...b, style: undefined, tint, trim: "#d6ccb8" }, opt.fk ?? "brick", { wall: opt.wall });
    const col = opt.awning ?? AWNINGS[(h >> 3) % AWNINGS.length], gr = groundRange(k.world, ring).lo;
    const E = edgesOf(ring).filter((e) => e.L > 4.5 && Math.abs(e.nz) > 0.85 && (e.nz > 0 ? e.a[1] > -530 && e.a[1] < -518 : e.a[1] < -500 && e.a[1] > -512));
    for (const e of E) {
      const M = along(e, e.L / 2, 0.8), lo = k.world.heightAt(M[0], M[1]), doors = doorsOf(k, b).map((d) => (d.x - e.a[0]) * ((e.q[0] - e.a[0]) / e.L) + (d.z - e.a[1]) * ((e.q[1] - e.a[1]) / e.L)).filter((x) => x > 0 && x < e.L);
      const n = Math.max(2, Math.floor((e.L - 0.6) / 2.6)), w = (e.L - 0.6) / n;
      for (let i = 0; i < n; i++) {
        const x0 = 0.3 + w * i + 0.12, x1 = 0.3 + w * (i + 1) - 0.12;
        if (doors.some((d) => d > x0 - 1.1 && d < x1 + 1.1)) continue;
        curtain(k, e, x0, x1, lo + 0.65, lo + 2.75, { o: 0.07, vx: 2.6, frame: opt.frame ?? "#2d2a28" });
        panel(k, e, x0, x1, lo - 0.3, lo + 0.65, opt.frame ?? "#4a3d34", 0.07);
      }
      e.F.box(k.g.plain.setCol(opt.frame ?? "#2f2b28"), e.L / 2, lo + 2.95, -0.1, e.L - 0.4, 0.75, 0.2);
      if (name) letters(k, e, e.L / 2, lo + 3.32, Math.min(e.L - 1, 0.42 * name.length + 0.6), 0.6, name.toUpperCase(), "#f3e6c0", opt.frame ?? "#2f2b28", 0.22);
      // wooden houses over the shops: a box bay window or two upstairs (Street View, Maxi's and its neighbours)
      if (opt.bays && e.L > 4.5) {
        const xs = e.L > 7.5 ? [e.L * 0.27, e.L * 0.73] : [e.L / 2], bw = Math.min(2.3, e.L / xs.length - 0.9), y0 = lo + 4.1, y1 = lo + 6.1;
        for (const x of xs) {
          e.F.box(k.g.plain.setCol(tint), x, y0, -0.3, bw, y1 - y0, 0.6);
          e.F.box(k.g.plain.setCol("#3f4144"), x, y1, -0.34, bw + 0.2, 0.16, 0.72);
          e.F.box(k.g.plain.setCol("#d6ccb8"), x, y0 - 0.14, -0.34, bw + 0.2, 0.14, 0.72);
          windowQ(k, e.F, x - bw / 2 + 0.22, x + bw / 2 - 0.22, y0 + 0.45, y1 - 0.25, -0.62);
        }
      }
      // awning between the name board and the glass, striped
      const m = Math.max(2, Math.round((e.L - 1) / 0.8)), s = (e.L - 1) / m;
      for (let i = 0; i < m; i++) {
        const x0 = 0.5 + s * i, x1 = x0 + s, p = (x: number, y: number, o: number): V3 => e.F.p(x, y, -o);
        const g = k.g.plain.setCol(h % 3 === 0 && i % 2 ? "#eee8da" : col);
        g.quadOut(p(x0, lo + 2.5, 1.1), p(x1, lo + 2.5, 1.1), p(x1, lo + 3, 0.2), p(x0, lo + 3, 0.2), e.nx, 1, e.nz);
        g.quadOut(p(x0, lo + 2.49, 1.1), p(x1, lo + 2.49, 1.1), p(x1, lo + 2.99, 0.2), p(x0, lo + 2.99, 0.2), -e.nx, -1, -e.nz);
        g.quadOut(p(x0, lo + 2.28, 1.1), p(x1, lo + 2.28, 1.1), p(x1, lo + 2.5, 1.1), p(x0, lo + 2.5, 1.1), e.nx, 0, e.nz);
      }
      if (b.roof !== "gable" && b.height > 5.5) {
        const top = gr + b.height;
        e.F.box(k.g.plain.setCol("#4a3f36"), e.L / 2, top + 0.2, -0.28, e.L, 0.5, 0.55);
        for (let x = 0.4; x < e.L; x += 1.2) e.F.box(k.g.plain, x, top - 0.25, -0.16, 0.2, 0.45, 0.32);
      }
    }
  };
}

// Greek houses of 1964 on Carlton and Murray Hill: three-storey red brick boxes under a thin flat eave that oversails
// the wall, a ribbon of glass tucked under it, one-storey wings with a pale fascia.
// Letters only where Street View shows them: `at` is the start corner of the blank end wall that carries them.
function greek(sign?: { text: string; at: XZ; col: string; solid?: boolean }, eave = "#d9d4c6") {
  return (k: Kit, b: Building) => {
    const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo, main = lo + b.height;
    plainBody(k, { ...b, style: undefined, levels: undefined, tint: "#cfb0a2", trim: "#6b4234" }, "modbrick", "bare");
    const within = (ring: XZ[], p: XZ) => ring.reduce((c, a, i) => { const q = ring[(i + 1) % ring.length]; return (a[1] > p[1]) !== (q[1] > p[1]) && p[0] < ((q[0] - a[0]) * (p[1] - a[1])) / (q[1] - a[1]) + a[0] ? !c : c; }, false);
    const vol = (poly: XZ[], top: number, tall: boolean) => {
      const r = positive(clean(poly)), out = offset(r, 0.7);
      if (tall) {
        walls(k.g.plain.setCol(eave), out, top - 0.35, top + 0.1, 0, null);
        band(k.g.plain, r, out, top - 0.35, false);
        cap(k.g.roofFlat.setCol("#cfccc5"), out, undefined, top + 0.1);
      }
      const E = edgesOf(r);
      for (const e of E) {
        const M = along(e, e.L / 2, 0.6), hid = within(ring, M), gy = k.world.heightAt(M[0], M[1]), from = hid ? main + 1.2 : gy;
        if (e.L < 2.5 || (hid && !tall) || (!tall && (b.parts ?? []).some((p) => within(p.poly, along(e, e.L / 2, -0.6))))) continue;
        if (!tall) e.F.box(k.g.plain.setCol(eave), e.L / 2, top - 0.35, -0.2, e.L + 0.4, 0.45, 0.5);
        const ribbon = !sign?.solid;
        if (ribbon) panel(k, e, 0.2, e.L - 0.2, top - 1.25, top - 0.36, "#3d4a55", 0.04, "glass");
        for (let x = 1.4; ribbon && x < e.L - 0.5; x += 1.5) e.F.box(k.g.plain.setCol("#e8e4d8"), x, top - 1.25, -0.07, 0.09, 0.9, 0.06);
        if (sign && Math.hypot(e.a[0] - sign.at[0], e.a[1] - sign.at[1]) < 1.5) {
          textSign(k, e.F, [sign.text], e.L / 2, top - 3.9, -0.05, 3.4, 1.4, sign.col, "center", "500 {s}px Georgia, Times New Roman, serif");
          continue;
        }
        if (e.L < 5) continue;
        const rows: number[] = [];
        for (let y = top - 3.3; y > from + 0.7; y -= 3) rows.push(y);
        grid(k, b, e, { w: 1.3, h: 1.5, gap: 2.9, rows, frame: "#3a3733", margin: 0.6, sill: "#cbbfa9" });
      }
    };
    const parts = b.parts ?? [];
    if (!parts.length) return vol(b.poly, main, true);
    vol(b.poly, main, false);
    for (const p of parts) vol(p.poly, lo + p.height, true);
  };
}

const SKINS: Record<string, (k: Kit, b: Building) => void> = {
  w1287485113: noyes,
  w1287485113c: noyesCommons,
  w1287485114: fayette,
  w979435563: fribley,
  w108626616: hall("tower"), // Howe
  w108626617: hall("tower"), // Staley
  w108626615: hall("walkup"), // Tippit
  w108626619: hall("walkup"), // Alumni
  w108629794: hall("carlton"), // Michelson
  w108629799: hall("carlton"), // Kusch
  r13185170: hall("carlton"), // Glaser
  w110258966: greek(),
  w110258967: greek(),
  w110258968: greek({ text: "ΦΔΘ", at: [560.1, 116.4], col: "#f2f0ea", solid: true }),
  w110258969: greek({ text: "ΚΑΘ", at: [676.7, 257.1], col: "#d9b04a" }),
  w110258965: greek({ text: "ΣΧ", at: [646.1, 303.9], col: "#e2ddd2" }),
  w109766616: greek(),
  w109766618: greek(),
  w110310888: greek(),
  w531468207: holyRosary,
  w531468186: shop({ tint: "#e8d7c0", awning: "#7a1f2b" }), // Mama Santa's
  w531468184: shop({ tint: "#e6d2bd", awning: "#1f5a3a" }), // Guarino's
  w531468201: shop({ fk: "house", tint: "#cfc8b4", bays: true }), // Maxi's
  w531468202: shop({ fk: "house", tint: "#e4e0d6", bays: true }),
  w531468203: shop({ fk: "house", tint: "#a9aea4", bays: true }),
  w531468175: shop(),
  w531468176: shop(),
  w531468177: shop(),
  w531468178: shop(),
  w531468179: shop(),
  w531468180: shop(),
  w531468181: shop(),
  w531468185: shop(),
  w531468187: shop(),
  w531468189: shop({ name: "", frame: "#24553a", awning: "#24553a", wall: "#c2a77a" }), // The Mayfield (flats): Corbo's Bakery below in green shopfronts (Street View May 2026); its sign from details
  w531468191: shop(),
  w531468194: shop(),
  w531468195: shop(),
  w531468196: shop(),
  w531468197: shop(),
  w531468198: shop(),
  w202864696: prestis,
  r1544595: hospital,
  w979435085: reskin("punched", HOSP), // Pathology
  w985631886: reskin("punched", HOSP), // Atrium
  w986284433: (k, b) => plainBody(k, { ...b, style: undefined, tint: "#5f8582", trim: "#35605c" }, "concrete"), // Horvitz Tower canopy
  w993785563: reskin("punched", HOSP),
  w993785564: reskin("punched", HOSP),
  w108821912: brb,
  w190818685: wolstein,
  r18786186: artisan,
  w108756516: robbins,
  w108756521: reskin("warehouse", "#e3d2b0"), // Wood: tall windows between pilasters
  w108756515: reskin("concrete", "#dcc6a6"), // Sears Tower
  w108756517: serviceBuilding,
  w108756514: powerPlant,
  w108821913: reskin("concrete", "#e0dccf"), // Nursing
};

/** Builds `b` if this file models it. */
/** The hand-built model of a building south of Euclid, if it has one. */
export const south2 = (b: Building) => SKINS[b.id] ?? SOUTH3[b.id] ?? homes(b) ?? garage(b) ?? littleItaly(b);
export function buildSouth2(k: Kit, b: Building): boolean {
  const f = south2(b);
  if (!f) return false;
  f(k, b);
  return true;
}
void colStrip;
