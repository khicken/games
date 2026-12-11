// South campus buildings modelled from photos (memory/cwru-buildings-south.md): each "skin" runs buildGeneric for the
// body, door and colliders with the painted windows switched off, then hangs real windows, curtain walls, canopies,
// roofs and signs on the surveyed footprint. Everything goes into the shared per-material geometry (no new draw calls).
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { band, cap, groundRange, setWallGround, walls, type Kit, type MatKey } from "./buildings-kit";
import { clean, offset, polyColliders, positive } from "./buildings-shape";
import { buildGeneric } from "./buildings";
import { colBox, colStrip, signAt, windowQ } from "./landmarks-kit";
import { facadeTex, type FacadeKind } from "./buildings-tex";

const DARK = "#26292c", TIMBER = "#a8794e", TAN = "#cfae98", SLATE_STONE = "#4b4e52";
const SANS = "Helvetica, Arial, sans-serif";

// ------------------------------------------------------------------------------------------------
// Kit
// ------------------------------------------------------------------------------------------------

/** A wall of the footprint: F has local x along the wall from its start, local -z outward. */
interface Edge { i: number; a: XZ; q: XZ; L: number; F: Frame; nx: number; nz: number }

function edgesOf(ring: XZ[]): Edge[] {
  return ring.map((a, i) => {
    const q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1e-6;
    return { i, a, q, L, F: new Frame(a[0], 0, a[1], Math.atan2(-(q[1] - a[1]), q[0] - a[0])), nx: (q[1] - a[1]) / L, nz: -(q[0] - a[0]) / L };
  });
}
const edge = (a: XZ, q: XZ): Edge => edgesOf([a, q])[0];
const along = (e: Edge, t: number, o = 0): XZ => [e.a[0] + ((e.q[0] - e.a[0]) * t) / e.L + e.nx * o, e.a[1] + ((e.q[1] - e.a[1]) * t) / e.L + e.nz * o];

/** buildGeneric with plain (window-free) walls. */
function plainBody(k: Kit, b: Building, fk?: FacadeKind, noRoofDetail = true, exactTop = false) {
  setWallGround(() => 1e4);
  try {
    buildGeneric(k, b, fk, { noRoofDetail, exactTop });
  } finally {
    setWallGround((x, z) => k.world.heightAt(x, z));
  }
}

const doorsOf = (k: Kit, b: Building) => k.doors.filter((d) => d.bid === b.id);
const clearOfDoor = (k: Kit, b: Building, p: XZ, y: number, r = 2.4) => !doorsOf(k, b).some((d) => Math.hypot(d.x - p[0], d.z - p[1]) < r && y < d.y + 4.2);

/** One framed window standing just proud of the wall. */
function win(k: Kit, e: Edge, x: number, y: number, w: number, h: number, frame: string, fr = 0.12, o = 0.06) {
  const p = (dx: number, yy: number): V3 => e.F.p(x + dx, yy, -o);
  k.g.plain.setCol(frame).quadOut(p(-w / 2 - fr, y - fr), p(w / 2 + fr, y - fr), p(w / 2 + fr, y + h + fr), p(-w / 2 - fr, y + h + fr), e.nx, 0, e.nz);
  windowQ(k, e.F, x - w / 2, x + w / 2, y, y + h, -(o + 0.05), -1);
}

interface Grid { w: number; h: number; gap: number; rows: number[]; frame: string; margin?: number; x0?: number; x1?: number; o?: number; clear?: number; sill?: string }
/** Rows of windows along a wall, skipping any that would sit in the ground or over a door. */
function grid(k: Kit, b: Building, e: Edge, g: Grid) {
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
function curtain(k: Kit, e: Edge, x0: number, x1: number, y0: number, y1: number, opt: { o?: number; vx?: number; floors?: number[]; fins?: number; frame?: string; tint?: string; y1b?: number } = {}) {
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
function canopy(k: Kit, e: Edge, x0: number, x1: number, d: number, y: number, posts = true, col = DARK, soffit = TIMBER) {
  const P = (x: number, o: number, yy: number): V3 => e.F.p(x, yy, -o);
  e.F.box(k.g.plain.setCol(col), (x0 + x1) / 2, y, -d / 2, x1 - x0, 0.3, d);
  k.g.plain.setCol(soffit).quadOut(P(x0, 0, y - 0.01), P(x1, 0, y - 0.01), P(x1, d, y - 0.01), P(x0, d, y - 0.01), 0, -1, 0);
  if (!posts) return;
  const n = Math.max(1, Math.round((x1 - x0) / 5));
  for (let j = 0; j <= n; j++) {
    const x = x0 + 0.25 + ((x1 - x0 - 0.5) * j) / n, w = e.F.p(x, 0, -d + 0.25), gy = k.world.heightAt(w[0], w[2]);
    e.F.box(k.g.plain.setCol(col), x, gy - 0.2, -d + 0.25, 0.16, y - gy + 0.2, 0.16);
    colBox(k, e.F, x, -d + 0.25, 0.2, 0.2, gy, y);
  }
}

/** A plain vertical panel on a wall. */
function panel(k: Kit, e: Edge, x0: number, x1: number, y0: number, y1: number, col: string, o = 0.05, mat: MatKey = "plain") {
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

const letters = (k: Kit, e: Edge, x: number, y: number, w: number, h: number, text: string, color: string, bg: string, o = 0.16) =>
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
};

/** Builds `b` if this file models it. */
export function buildSouth2(k: Kit, b: Building): boolean {
  const f = SKINS[b.id];
  if (!f) return false;
  f(k, b);
  return true;
}
void colStrip;
