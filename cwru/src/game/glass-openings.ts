// Where every building's glass is: one record of the window openings, read off the geometry all the builders make
// (landmarks-kit windowQ and building-kit win, building-from-spec rows, shopfronts and lobby glass, curtain walls and
// the printed facades' panes). The rooms inside put their windows exactly there (glazeFor -> Builder.glaze), so a
// window outside is a window inside and a wall outside is a wall inside. scripts/window-audit.mjs checks both sides.
import type { Building, XZ } from "./contracts";
import type { Geo } from "./buildings-geo";
import { pointIn } from "./buildings-shape";
import type { GlassSpec } from "./glass-spec";
import { glassSpecFor } from "./data/glass-specs";
import { rhythmOf, roomGlass, specOf } from "./glass-spec-pack";

/** Facade glass painted in a texture tile: tile size and its panes [u0, u1, v0, v1] in metres. */
export interface PaneTile { tw: number; th: number; panes: [number, number, number, number][]; bays?: number; floors?: number }

// Per building: flat runs of 9 numbers. Real glass: [0, nx, nz, s, a0, a1, y0, y1, src]. Printed facade triangle:
// [1, nx, nz, s, tile, al, be, ga, de] followed by its corners (a, y) x3 and the ground under it (16 in all).
const BOOK = new Map<string, number[]>();
const TILES: PaneTile[] = [];
const IDS: string[] = [""]; // RoomBook index -> building id
const IX = new Map<string, number>(); // and back

export const Src = { Atlas: 0, Clear: 1, Facade: 2, Lobby: 3 } as const;
export type Src = (typeof Src)[keyof typeof Src];

/** RoomBook.begin tells us which building number is which. */
export function noteBuilding(i: number, id: string) {
  IDS[i] = id;
  IX.set(id, i);
}
export function clearOpenings() {
  BOOK.clear();
  TILES.length = 0;
}

const list = (id: number) => {
  const k = IDS[id];
  if (!k) return null;
  let a = BOOK.get(k);
  if (!a) BOOK.set(k, (a = []));
  return a;
};

/** Read the glass of one merged geometry (before it is built). bluish: only vertices coloured as clear glass count. */
export function scanGlass(g: Geo, src: Src, bluish = false) {
  const { p, n, c, rm } = g;
  for (let v = 0; v + 2 < rm.length; v += 3) {
    if (!rm[v]) continue;
    const ny = n[v * 3 + 1];
    if (Math.abs(ny) > 0.3) continue;
    if (bluish && !(c[v * 3 + 2] > c[v * 3] * 1.04)) continue;
    let nx = n[v * 3], nz = n[v * 3 + 2];
    const l = Math.hypot(nx, nz);
    if (l < 1e-6) continue;
    nx /= l;
    nz /= l;
    let a0 = Infinity, a1 = -Infinity, y0 = Infinity, y1 = -Infinity, s = 0;
    for (let j = 0; j < 3; j++) {
      const x = p[(v + j) * 3], y = p[(v + j) * 3 + 1], z = p[(v + j) * 3 + 2], a = -x * nz + z * nx;
      a0 = Math.min(a0, a);
      a1 = Math.max(a1, a);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      s += (x * nx + z * nz) / 3;
    }
    if (a1 - a0 < 0.05 || y1 - y0 < 0.05) continue;
    const L = list(rm[v]);
    if (!L) continue;
    // the other half of the same quad, or the next slice of an arched head (no wider than the pane it sits on):
    // grow the last pane instead. A transom over a row of doors is wider, so it stays a pane of its own.
    const k = L.length - 9;
    if (k >= 0 && L[k] === 0 && L[k + 8] === src && L[k + 1] * nx + L[k + 2] * nz > 0.995 && Math.abs(L[k + 3] - s) < 0.02 && a0 > L[k + 4] - 0.02 && a1 < L[k + 5] + 0.02 && L[k + 6] < y1 + 0.02 && y0 < L[k + 7] + 0.02) {
      L[k + 4] = Math.min(L[k + 4], a0);
      L[k + 5] = Math.max(L[k + 5], a1);
      L[k + 6] = Math.min(L[k + 6], y0);
      L[k + 7] = Math.max(L[k + 7], y1);
      continue;
    }
    L.push(0, nx, nz, s, a0, a1, y0, y1, src);
  }
}

/** Read a printed facade: its wall triangles and how their uv (metres) maps onto the wall. */
export function scanFacade(g: Geo, tile: PaneTile) {
  if (!tile.panes.length) return;
  const ti = TILES.push(tile) - 1;
  const { p, n, u, rm, gnd } = g;
  for (let v = 0; v + 2 < rm.length; v += 3) {
    if (!rm[v]) continue;
    if (Math.abs(n[v * 3 + 1]) > 0.3) continue;
    // a wall drawn solid (ground set sky-high: the facade shader shows no windows on it), as the spec rows' walls are
    const gr = Math.max(gnd[v], gnd[v + 1], gnd[v + 2]);
    if (gr > 9e3) continue;
    let nx = n[v * 3], nz = n[v * 3 + 2];
    const l = Math.hypot(nx, nz);
    if (l < 1e-6) continue;
    nx /= l;
    nz /= l;
    const A: number[] = [], Y: number[] = [], U: number[] = [], V: number[] = [];
    let s = 0;
    for (let j = 0; j < 3; j++) {
      const x = p[(v + j) * 3], z = p[(v + j) * 3 + 2];
      A.push(-x * nz + z * nx);
      Y.push(p[(v + j) * 3 + 1]);
      U.push(u[(v + j) * 2]);
      V.push(u[(v + j) * 2 + 1]);
      s += (x * nx + z * nz) / 3;
    }
    // u runs with a and v with y on every facade wall (buildings-kit walls): find both slopes from any two corners
    let be = 0, de = 0;
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        if (!be && Math.abs(A[j] - A[i]) > 0.05) be = (U[j] - U[i]) / (A[j] - A[i]);
        if (!de && Math.abs(Y[j] - Y[i]) > 0.05) de = (V[j] - V[i]) / (Y[j] - Y[i]);
      }
    if (!be || !de) continue;
    const L = list(rm[v]);
    if (!L) continue;
    L.push(1, nx, nz, s, ti, U[0] - be * A[0], be, V[0] - de * Y[0], de, A[0], Y[0], A[1], Y[1], A[2], Y[2], gr);
  }
}

/** One pane in world terms: plane (normal nx, nz; offset s = x nx + z nz), a = -x nz + z nx along it, y up. */
export interface Pane { nx: number; nz: number; s: number; a0: number; a1: number; y0: number; y1: number; src: Src }

const inTri = (a: number, y: number, P: number[], o: number) => {
  const d = (x0: number, y0: number, x1: number, y1: number) => (x1 - x0) * (y - y0) - (y1 - y0) * (a - x0);
  const e0 = d(P[o], P[o + 1], P[o + 2], P[o + 3]), e1 = d(P[o + 2], P[o + 3], P[o + 4], P[o + 5]), e2 = d(P[o + 4], P[o + 5], P[o], P[o + 1]);
  return (e0 >= -1e-4 && e1 >= -1e-4 && e2 >= -1e-4) || (e0 <= 1e-4 && e1 <= 1e-4 && e2 <= 1e-4);
};

/** The printed walls of one building, as boxes in their planes [nx, nz, s, a0, a1, y0, y1] (scripts/window-audit.mjs). */
export function wallsOf(id: string): number[][] {
  const L = BOOK.get(id) ?? [], out: number[][] = [];
  for (let k = 0; k < L.length; ) {
    if (L[k] === 0) {
      k += 9;
      continue;
    }
    const a = [L[k + 9], L[k + 11], L[k + 13]], y = [L[k + 10], L[k + 12], L[k + 14]];
    out.push([L[k + 1], L[k + 2], L[k + 3], Math.min(...a), Math.max(...a), Math.min(...y), Math.max(...y)]);
    k += 16;
  }
  return out;
}

/** Every pane of one building. */
export function panesOf(id: string): Pane[] {
  const L = BOOK.get(id);
  const out: Pane[] = [];
  if (!L) return out;
  for (let k = 0; k < L.length; ) {
    if (L[k] === 0) {
      out.push({ nx: L[k + 1], nz: L[k + 2], s: L[k + 3], a0: L[k + 4], a1: L[k + 5], y0: L[k + 6], y1: L[k + 7], src: L[k + 8] as Src });
      k += 9;
      continue;
    }
    const [nx, nz, s, ti, al, be, ga, de] = L.slice(k + 1, k + 9);
    const T = TILES[ti];
    const A = [L[k + 9], L[k + 11], L[k + 13]], Y = [L[k + 10], L[k + 12], L[k + 14]];
    const ua = al + be * Math.min(...A), ub = al + be * Math.max(...A), va = ga + de * Math.min(...Y), vb = ga + de * Math.max(...Y);
    const u0 = Math.min(ua, ub), u1 = Math.max(ua, ub), v0 = Math.min(va, vb), v1 = Math.max(va, vb);
    const push = (pu0: number, pu1: number, pv0: number, pv1: number) => {
      const cu = (pu0 + pu1) / 2, cv = (pv0 + pv1) / 2;
      if (cu < u0 || cu > u1 || cv < v0 || cv > v1) return;
      if (!inTri((cu - al) / be, (cv - ga) / de, L, k + 9)) return;
      const xa = (pu0 - al) / be, xb = (pu1 - al) / be, ya = (pv0 - ga) / de, yb = (pv1 - ga) / de;
      if (Math.min(ya, yb) < L[k + 15] + 0.35) return; // the facade shader walls up windows at or below grade
      // the other triangle of the same quad finds it too
      if (out.some((o) => o.src === Src.Facade && Math.abs(o.a0 - Math.min(xa, xb)) < 0.01 && Math.abs(o.y0 - Math.min(ya, yb)) < 0.01 && o.nx * nx + o.nz * nz > 0.99 && Math.abs(o.s - s) < 0.02)) return;
      out.push({ nx, nz, s, a0: Math.min(xa, xb), a1: Math.max(xa, xb), y0: Math.min(ya, yb), y1: Math.max(ya, yb), src: Src.Facade });
    };
    // the spec's window rhythm (as the shader's REMAP): window j of storey f wherever the painted bay j % bays of
    // storey f % floors has an opening that stays inside it
    const ix = IX.get(id), rh = ix !== undefined && T.bays && T.floors ? rhythmOf(specOf(ix, nx, nz)) : null;
    if (rh && T.bays && T.floors) {
      const bw = T.tw / T.bays, fH = T.th / T.floors, hd = Math.min(rh.head, fH - 0.15);
      if (hd > rh.sill + 0.3) {
        for (let j = Math.floor(u0 / rh.spacing); j * rh.spacing < u1; j++)
          for (let f = Math.floor(v0 / fH); f * fH < v1; f++) {
            const b = ((j % T.bays) + T.bays) % T.bays, fi = ((f % T.floors) + T.floors) % T.floors, bx = b * bw, by = fi * fH;
            // the first painted pane that covers the cell (paneTable's order)
            const q = T.panes.find((p) => Math.floor(p[0] / bw + 1e-3) <= b && b <= Math.floor(p[1] / bw - 1e-3) && Math.floor(p[2] / fH + 1e-3) <= fi && fi <= Math.floor(p[3] / fH - 1e-3));
            if (!q || q[0] < bx - 1e-3 || q[1] > bx + bw + 1e-3 || q[2] < by - 1e-3 || q[3] > by + fH + 1e-3) continue;
            const c = j * rh.spacing + rh.spacing / 2;
            push(c - rh.w / 2, c + rh.w / 2, f * fH + rh.sill, f * fH + hd);
          }
        k += 16;
        continue;
      }
    }
    for (let i = Math.floor(u0 / T.tw); i * T.tw < u1; i++)
      for (let j = Math.floor(v0 / T.th); j * T.th < v1; j++)
        for (const q of T.panes) push(q[0] + i * T.tw, q[1] + i * T.tw, q[2] + j * T.th, q[3] + j * T.th);
    k += 16;
  }
  return out;
}

const med = (v: number[]) => v.slice().sort((p, q) => p - q)[v.length >> 1];

/** Merge overlapping openings into one each (the pieces of one pane: triangles, an arched head, glass seen twice). */
function mergeOpenings(got: Opening[]) {
  got.sort((p, q) => p.a0 - q.a0 || p.y0 - q.y0);
  let res = got;
  for (let n = -1; n !== res.length; ) {
    n = res.length; // until nothing merges: a grown opening can reach one it had passed
    const next: Opening[] = [];
    for (const g of res) {
      const m = next.find((r) => r.a0 < g.a1 - 0.05 && g.a0 < r.a1 - 0.05 && r.y0 < g.y1 - 0.05 && g.y0 < r.y1 - 0.05);
      if (m) {
        m.a0 = Math.min(m.a0, g.a0);
        m.a1 = Math.max(m.a1, g.a1);
        m.y0 = Math.min(m.y0, g.y0);
        m.y1 = Math.max(m.y1, g.y1);
      } else next.push(g);
    }
    res = next;
  }
  return res;
}

/** The building's window columns on the side facing N, on a room wall (origin O, along T) at this floor: every pane
 *  facing that way brought onto the wall's a, and moved whole storeys to the room's floor when it is on another one.
 *  The room's own storey wins where both have a window in the same column. A room turned well off the building (its
 *  door on a corner) has no side facing its wall: then the side with the most windows lends its windows, at their
 *  own spacing, and only their size, sill and rhythm carry over. */
function columns(all: Pane[], N: XZ, T: XZ, O: XZ, floorY: number, H: number): Opening[] {
  // windows only: not a sliver, not a door's glass standing on the ground floor
  let win = all.filter((q) => q.a1 - q.a0 > 0.4 && q.y1 - q.y0 > 0.5 && !(q.y0 - floorY < 0.25 && q.y1 - q.y0 > 1.8));
  // a shop with nothing but its shopfront: that is the glass it has
  const shop = !win.length;
  if (shop) win = all.filter((q) => q.a1 - q.a0 > 0.4 && q.y1 - q.y0 > 0.5);
  if (!win.length) return [];
  const dot = (q: Pane) => q.nx * N[0] + q.nz * N[1], best = Math.max(...win.map(dot));
  let ps: Pane[], proj = true;
  if (best > 0.6) ps = win.filter((q) => dot(q) > Math.max(0.6, best - 0.1));
  else {
    const by = new Map<number, Pane[]>();
    for (const q of win) {
      const k = Math.round(Math.atan2(q.nz, q.nx) / (Math.PI / 8));
      by.set(k, [...(by.get(k) ?? []), q]);
    }
    ps = [...by.values()].reduce((p, q) => (q.length > p.length ? q : p));
    proj = false;
  }
  // storey height: the usual step between the sills seen on this side
  const lv = [...new Set(ps.map((q) => Math.round((q.y0 - floorY) * 5) / 5))].sort((p, q) => p - q), st: number[] = [];
  for (let i = 1; i < lv.length; i++) if (lv[i] - lv[i - 1] > 2.6 && lv[i] - lv[i - 1] < 6) st.push(lv[i] - lv[i - 1]);
  const storey = st.length ? med(st) : Math.max(3, H);
  // whole windows first (the pieces of one: sashes, an arched head), in the building's own heights
  const got: Opening[] = [];
  for (const q of ps) {
    const pa = (a: number) => (proj ? (q.s * q.nx - q.nz * a - O[0]) * T[0] + (q.s * q.nz + q.nx * a - O[1]) * T[1] : a);
    got.push({ a0: Math.min(pa(q.a0), pa(q.a1)), a1: Math.max(pa(q.a0), pa(q.a1)), y0: q.y0 - floorY, y1: q.y1 - floorY, big: false });
  }
  // then each to this floor: whole storeys up or down until its sill sits in the room (0.3 to H - 1.2 up); a building
  // whose floors do not meet the room's keeps the sill nearest that, and the window its size
  const own: Opening[] = [], other: Opening[] = [];
  const lo = 0.3, hi = Math.max(lo, H - 1.2);
  for (const g of mergeOpenings(got)) {
    if (!shop && g.y0 < 0.25 && (g.a1 - g.a0 > 3.2 || g.y1 - g.y0 > 1.8)) continue; // a door run or a shopfront (a ribbon window up the wall is a window)
    let k = Math.round((g.y0 - (lo + hi) / 2) / storey);
    if (g.y0 - k * storey > hi && g.y0 - (k + 1) * storey >= lo - 0.5) k++;
    if (g.y0 - k * storey < lo && g.y0 - (k - 1) * storey <= hi + 0.5) k--;
    const h = Math.min(g.y1 - g.y0, H - 0.2 - lo), y0 = Math.min(hi, Math.max(lo, g.y0 - k * storey)), y1 = Math.min(H - 0.1, y0 + h);
    if (y1 - y0 < 0.4) continue;
    (k === 0 ? own : other).push({ a0: g.a0, a1: g.a1, y0, y1, big: false });
  }
  const res = mergeOpenings(own);
  for (const o of mergeOpenings(other)) if (!res.some((r) => r.a0 < o.a1 && o.a0 < r.a1)) res.push(o);
  return res.sort((p, q) => p.a0 - q.a0);
}

/** A window cut in one wall of a room, in the room's own frame: a along the wall, y up from its floor. */
export interface Opening { a0: number; a1: number; y0: number; y1: number; big: boolean }
/** dir 0 = front wall (z = c), 1 = back wall (z = c), 2 = left (x = c), 3 = right (x = c), as interiors/kit.ts.
 *  Returns the openings on that wall, [] for a wall with no glass or deep inside the building, null when the room
 *  wall stands outside the footprint (the plan decides). */
export type Glaze = ((dir: 0 | 1 | 2 | 3, c: number, a0: number, a1: number, H: number) => Opening[] | null) & {
  /** The building's glass on each wall of the room (data/glass-specs.ts), as the outside shows it. */
  spec?: (dir: 0 | 1 | 2 | 3) => GlassSpec;
};

/** The windows a room sees, for a room whose door frame sits at (ox, oz) turned by yaw with its floor at floorY. */
export function glazeFor(b: Building, ox: number, oz: number, yaw: number, floorY: number): Glaze {
  const co = Math.cos(yaw), si = Math.sin(yaw);
  const W = (lx: number, lz: number): [number, number] => [ox + lx * co + lz * si, oz - lx * si + lz * co];
  const V = (lx: number, lz: number): [number, number] => [lx * co + lz * si, -lx * si + lz * co];
  const inside = (x: number, z: number) => pointIn(b.poly as XZ[], b.holes as XZ[][] | undefined, x, z);
  let all: Pane[] | null = null;
  const fn: Glaze = (dir, c, a0, a1, H) => {
    const O = dir < 2 ? W(0, c) : W(c, 0), T = dir < 2 ? V(1, 0) : V(0, 1);
    const N = dir === 0 ? V(0, -1) : dir === 1 ? V(0, 1) : dir === 2 ? V(-1, 0) : V(1, 0);
    // which kind of wall: on the facade, deep inside the building, or out past the footprint
    let face = 0, deep = 0, past = 0;
    const onFace: number[] = [], inner: number[] = [], off: number[] = []; // the metres of this wall by kind
    for (let a = a0 + 0.5; a < a1 - 0.25; a += 1) {
      const x = O[0] + T[0] * a, z = O[1] + T[1] * a;
      if (!inside(x - N[0] * 0.8, z - N[1] * 0.8)) past++, off.push(a);
      else if (!inside(x + N[0] * 1.2, z + N[1] * 1.2)) face++, onFace.push(a);
      else deep++, inner.push(a);
    }
    if (past > face + deep) return null;
    all ??= panesOf(b.id);
    if (face === 0) {
      // all of it inside the footprint: an inner wall, unless the building's outer wall is just beyond it with windows
      // facing this way (a house deeper than the room box: its back row of bedrooms looks out the back)
      let gap = 1e9;
      for (const a of inner) {
        const x = O[0] + T[0] * a, z = O[1] + T[1] * a;
        let k = 1.2;
        while (k < 10 && inside(x + N[0] * k, z + N[1] * k)) k += 0.5;
        gap = Math.min(gap, k);
      }
      if (gap > 9 || !all.some((q) => q.nx * N[0] + q.nz * N[1] > 0.9)) return [];
    }
    const got: Opening[] = [];
    for (const q of all) {
      if (q.nx * N[0] + q.nz * N[1] < 0.9) continue;
      // how far the pane stands out of this wall, measured at the pane: its own plane offset (q.s) is along its own
      // normal, a few degrees off a room wall turned to the door, and far from the origin that alone is tens of metres
      const qm = (q.a0 + q.a1) / 2, out = (q.s * q.nx - q.nz * qm - O[0]) * N[0] + (q.s * q.nz + q.nx * qm - O[1]) * N[1];
      if (out < -1 || out > 6) continue; // glass up to a metre into the wall (deep reveals) or 6 m out (a bay, a wing)
      // the pane's ends back on this wall's a
      const pa = (a: number) => {
        const x = q.s * q.nx - q.nz * a, z = q.s * q.nz + q.nx * a; // point on the pane's plane
        return (x - O[0]) * T[0] + (z - O[1]) * T[1];
      };
      let A0 = pa(q.a0), A1 = pa(q.a1);
      if (A0 > A1) [A0, A1] = [A1, A0];
      A0 = Math.max(A0, a0 + 0.15);
      A1 = Math.min(A1, a1 - 0.15);
      const Y0 = Math.max(q.y0 - floorY, 0.1), Y1 = Math.min(q.y1 - floorY, H - 0.1);
      if (A1 - A0 < 0.3 || Y1 - Y0 < 0.35) continue;
      got.push({ a0: A0, a1: A1, y0: Y0, y1: Y1, big: false });
    }
    // one opening per window: the pieces of one pane (two triangles, an arched head, glass seen twice) become one
    let res: Opening[] = mergeOpenings(got);
    // two that only just touch (a hair too little to merge) share the mullion: each stops short of it
    for (const p of res)
      for (const q of res)
        if (p !== q && p.a0 < q.a0 && p.a1 > q.a0 && p.y0 < q.y1 && q.y0 < p.y1) {
          const m = (p.a1 + q.a0) / 2;
          p.a1 = m - 0.03;
          q.a0 = m + 0.03;
        }
    // The room is a box, the building is not: where this wall runs on the facade but the building's windows stand off
    // it (a wing set back, a bay, a house deeper than the box), the room would get none and its bedrooms would be dark.
    // Those stretches take the building's own windows on this side: every column of them, wherever it stands, brought
    // onto this wall and down (or up) whole storeys to this floor, so size, sill, spacing and line match the outside.
    // Past the last column the same rhythm carries on.
    if (H > 2.4) {
      const runs: [number, number][] = [];
      // a wall on the facade somewhere is the outer wall all along: the stretches a little inside the footprint get
      // windows, and those past it, which can only be outside
      const fill = [...onFace, ...inner, ...off].sort((p, q) => p - q);
      for (const a of fill) {
        const r = runs[runs.length - 1];
        if (r && a - 0.5 <= r[1] + 0.01) r[1] = a + 0.5;
        else runs.push([a - 0.5, a + 0.5]);
      }
      const free: [number, number][] = [];
      for (const [r0, r1] of runs) {
        let f: [number, number][] = [[Math.max(r0, a0 + 0.4), Math.min(r1, a1 - 0.4)]];
        for (const o of res) f = f.flatMap(([f0, f1]): [number, number][] => [[f0, Math.min(f1, o.a0 - 0.4)], [Math.max(f0, o.a1 + 0.4), f1]]).filter(([f0, f1]) => f1 > f0);
        free.push(...f);
      }
      // a long run of glass (a ribbon window) is the bays it is made of: so a door through it takes one bay, and the
      // rhythm carries on bay by bay
      const tpl = (free.some(([f0, f1]) => f1 - f0 > 1) ? columns(all, N, T, O, floorY, H) : []).flatMap((o) => {
        const n = Math.ceil((o.a1 - o.a0) / 3.2), w = (o.a1 - o.a0) / n;
        return Array.from({ length: n }, (_, i) => ({ ...o, a0: o.a0 + w * i + (i ? 0.04 : 0), a1: o.a0 + w * (i + 1) - (i < n - 1 ? 0.04 : 0) }));
      });
      const add: Opening[] = [];
      if (tpl.length) {
        const cs = tpl.map((t) => (t.a0 + t.a1) / 2), gaps: number[] = [];
        for (let i = 1; i < cs.length; i++) if (cs[i] - cs[i - 1] > 0.8) gaps.push(cs[i] - cs[i - 1]);
        // the spacing: the usual one between neighbours, not the blank stretches (a quarter of the way up the list).
        // One gap says nothing: it may be the blank stretch itself (two windows 8 m apart, Transplant House).
        const sp = Math.min(6, Math.max(1.4, gaps.length > 1 ? gaps.sort((p, q) => p - q)[gaps.length >> 2] : 3));
        for (const [f0, f1] of free) {
          const mine: Opening[] = [];
          // one window of t's size centred at c; one cut by the stretch's end keeps the part inside when that is most of it
          const put = (t: Opening, c: number) => {
            const w = t.a1 - t.a0, c0 = Math.max(c - w / 2, f0), c1 = Math.min(c + w / 2, f1);
            if (c1 - c0 < Math.max(0.6, 0.6 * w)) return;
            if (mine.some((o) => o.a0 < c1 + 0.3 && c0 - 0.3 < o.a1 || Math.abs((o.a0 + o.a1) / 2 - c) < 0.75 * sp)) return;
            mine.push({ a0: c0, a1: c1, y0: t.y0, y1: t.y1, big: false });
          };
          const step = (t: Opening) => Math.max(sp, t.a1 - t.a0 + 0.6);
          // the columns that stand in this stretch outside, where they stand
          for (const t of tpl) put(t, (t.a0 + t.a1) / 2);
          // where the outside has none (a wing set back, the room past the footprint) the rhythm carries on from the
          // column beside the gap; a stretch with none near takes the nearest one's size, evenly along it
          const near = (a: number) => tpl.reduce((p, q) => (Math.abs((q.a0 + q.a1) / 2 - a) < Math.abs((p.a0 + p.a1) / 2 - a) ? q : p));
          if (!mine.length) {
            const t = near((f0 + f1) / 2), w = t.a1 - t.a0, d = step(t), n = Math.max(1, Math.floor((f1 - f0 - w) / d) + 1);
            for (let i = 0; i < n; i++) put(t, (f0 + f1) / 2 + (i - (n - 1) / 2) * d);
          }
          const seed = mine.slice().sort((p, q) => p.a0 - q.a0);
          for (let i = 0; i <= seed.length && seed.length; i++) {
            const L = seed[i - 1], R = seed[i], g0 = L ? L.a1 : f0, g1 = R ? R.a0 : f1;
            if (L && R && (R.a0 + R.a1 - L.a0 - L.a1) / 2 < 1.6 * sp) continue; // the outside's own gap between two windows
            const t = L ?? R, tc = (t.a0 + t.a1) / 2;
            if (L) for (let c = tc + step(t); c - (t.a1 - t.a0) * 0.2 < g1; c += step(t)) put(t, c);
            else for (let c = tc - step(t); c + (t.a1 - t.a0) * 0.2 > g0; c -= step(t)) put(t, c);
          }
          // the rhythm's next window falls just past the end of the room (the box ends before the building does):
          // slide it in against the end rather than leave the end room without one (1609 Hazel, w992206660)
          if (mine.length) {
            const s0 = mine.reduce((p, q) => (q.a0 < p.a0 ? q : p)), s1 = mine.reduce((p, q) => (q.a1 > p.a1 ? q : p));
            const w1 = s1.a1 - s1.a0, w0 = s0.a1 - s0.a0;
            if (f1 - s1.a1 > Math.max(2.4, w1 + 1.2)) mine.push({ ...s1, a0: f1 - w1, a1: f1 });
            if (s0.a0 - f0 > Math.max(2.4, w0 + 1.2)) mine.push({ ...s0, a0: f0, a1: f0 + w0 });
          }
          add.push(...mine);
        }
      }
      res = [...res, ...add].sort((p, q) => p.a0 - q.a0);
    }
    for (const r of res) r.big = r.a1 - r.a0 > 2.6 || r.y1 - r.y0 > 3.2;
    return res;
  };
  fn.spec = roomGlass(glassSpecFor(b), yaw);
  return fn;
}
