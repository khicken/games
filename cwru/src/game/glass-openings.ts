// Where every building's glass is: one record of the window openings, read off the geometry all the builders make
// (landmarks-kit windowQ and building-kit win, building-from-spec rows, shopfronts and lobby glass, curtain walls and
// the printed facades' panes). The rooms inside put their windows exactly there (glazeFor -> Builder.glaze), so a
// window outside is a window inside and a wall outside is a wall inside. scripts/window-audit.mjs checks both sides.
import type { Building, XZ } from "./contracts";
import type { Geo } from "./buildings-geo";
import { pointIn } from "./buildings-shape";

/** Facade glass painted in a texture tile: tile size and its panes [u0, u1, v0, v1] in metres. */
export interface PaneTile { tw: number; th: number; panes: [number, number, number, number][] }

// Per building: flat runs of 9 numbers. Real glass: [0, nx, nz, s, a0, a1, y0, y1, src]. Printed facade triangle:
// [1, nx, nz, s, tile, al, be, ga, de] followed by its corners (a, y) x3 and the ground under it (16 in all).
const BOOK = new Map<string, number[]>();
const TILES: PaneTile[] = [];
const IDS: string[] = [""]; // RoomBook index -> building id

export const Src = { Atlas: 0, Clear: 1, Facade: 2, Lobby: 3 } as const;
export type Src = (typeof Src)[keyof typeof Src];

/** RoomBook.begin tells us which building number is which. */
export function noteBuilding(i: number, id: string) {
  IDS[i] = id;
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
    for (let i = Math.floor(u0 / T.tw); i * T.tw < u1; i++)
      for (let j = Math.floor(v0 / T.th); j * T.th < v1; j++)
        for (const q of T.panes) {
          const pu0 = q[0] + i * T.tw, pu1 = q[1] + i * T.tw, pv0 = q[2] + j * T.th, pv1 = q[3] + j * T.th;
          const cu = (pu0 + pu1) / 2, cv = (pv0 + pv1) / 2;
          if (cu < u0 || cu > u1 || cv < v0 || cv > v1) continue;
          const pa = (cu - al) / be, py = (cv - ga) / de;
          if (!inTri(pa, py, L, k + 9)) continue;
          const xa = (pu0 - al) / be, xb = (pu1 - al) / be, ya = (pv0 - ga) / de, yb = (pv1 - ga) / de;
          if (Math.min(ya, yb) < L[k + 15] + 0.35) continue; // the facade shader walls up windows at or below grade
          // the other triangle of the same quad finds it too
          if (out.some((o) => o.src === Src.Facade && Math.abs(o.a0 - Math.min(xa, xb)) < 0.01 && Math.abs(o.y0 - Math.min(ya, yb)) < 0.01 && o.nx * nx + o.nz * nz > 0.99 && Math.abs(o.s - s) < 0.02)) continue;
          out.push({ nx, nz, s, a0: Math.min(xa, xb), a1: Math.max(xa, xb), y0: Math.min(ya, yb), y1: Math.max(ya, yb), src: Src.Facade });
        }
    k += 16;
  }
  return out;
}

/** A window cut in one wall of a room, in the room's own frame: a along the wall, y up from its floor. */
export interface Opening { a0: number; a1: number; y0: number; y1: number; big: boolean }
/** dir 0 = front wall (z = c), 1 = back wall (z = c), 2 = left (x = c), 3 = right (x = c), as interiors/kit.ts.
 *  Returns the openings on that wall, [] for a wall with no glass or deep inside the building, null when the room
 *  wall stands outside the footprint (the plan decides). */
export type Glaze = (dir: 0 | 1 | 2 | 3, c: number, a0: number, a1: number, H: number) => Opening[] | null;

/** The windows a room sees, for a room whose door frame sits at (ox, oz) turned by yaw with its floor at floorY. */
export function glazeFor(b: Building, ox: number, oz: number, yaw: number, floorY: number): Glaze {
  const co = Math.cos(yaw), si = Math.sin(yaw);
  const W = (lx: number, lz: number): [number, number] => [ox + lx * co + lz * si, oz - lx * si + lz * co];
  const V = (lx: number, lz: number): [number, number] => [lx * co + lz * si, -lx * si + lz * co];
  const inside = (x: number, z: number) => pointIn(b.poly as XZ[], b.holes as XZ[][] | undefined, x, z);
  let all: Pane[] | null = null;
  return (dir, c, a0, a1, H) => {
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
    got.sort((p, q) => p.a0 - q.a0 || p.y0 - q.y0);
    let res: Opening[] = got;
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
    // two that only just touch (a hair too little to merge) share the mullion: each stops short of it
    for (const p of res)
      for (const q of res)
        if (p !== q && p.a0 < q.a0 && p.a1 > q.a0 && p.y0 < q.y1 && q.y0 < p.y1) {
          const m = (p.a1 + q.a0) / 2;
          p.a1 = m - 0.03;
          q.a0 = m + 0.03;
        }
    // The room is a box, the building is not: where this wall runs on the facade but the building's windows stand off
    // it (a wing set back, a bay, another storey), the room would get none and its bedrooms would be dark. Fill those
    // stretches with the building's own window, the one it shows on this side, at its spacing.
    const ws = all.filter((q) => q.a1 - q.a0 > 0.4 && q.y1 - q.y0 > 0.6 && q.y1 - q.y0 < 4);
    const side = ws.filter((q) => q.nx * N[0] + q.nz * N[1] > 0.9), pool = side.length ? side : ws;
    if (pool.length && H > 2.4) {
      const med = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1];
      const w = Math.min(2, Math.max(0.7, med(pool.map((q) => q.a1 - q.a0)))), sp = Math.min(3.4, Math.max(2.4, w + 1.6));
      const y0 = Math.min(0.9, H - 1.6), y1 = Math.min(H - 0.3, y0 + Math.min(2.2, Math.max(1.1, med(pool.map((q) => q.y1 - q.y0)))));
      const runs: [number, number][] = [];
      // a wall on the facade somewhere is the outer wall all along (a box room in a building that is not): the stretches
      // a little inside the footprint get windows, and those past it, which can only be outside
      const fill = [...onFace, ...inner, ...off].sort((p, q) => p - q);
      for (const a of fill) {
        const r = runs[runs.length - 1];
        if (r && a - 0.5 <= r[1] + 0.01) r[1] = a + 0.5;
        else runs.push([a - 0.5, a + 0.5]);
      }
      const add: Opening[] = [];
      for (const [r0, r1] of runs) {
        let free: [number, number][] = [[Math.max(r0, a0 + 0.4), Math.min(r1, a1 - 0.4)]];
        for (const o of res) free = free.flatMap(([f0, f1]): [number, number][] => [[f0, Math.min(f1, o.a0 - 0.4)], [Math.max(f0, o.a1 + 0.4), f1]]).filter(([f0, f1]) => f1 > f0);
        for (const [f0, f1] of free) {
          const L = f1 - f0;
          if (L < w + 0.6) continue;
          const n = Math.max(1, Math.round(L / sp)), ww = Math.min(w, L / n - 0.6);
          for (let i = 0; i < n; i++) {
            const c = f0 + ((i + 0.5) * L) / n;
            add.push({ a0: c - ww / 2, a1: c + ww / 2, y0, y1, big: false });
          }
        }
      }
      res = [...res, ...add].sort((p, q) => p.a0 - q.a0);
    }
    for (const r of res) r.big = r.a1 - r.a0 > 2.6 || r.y1 - r.y0 > 3.2;
    return res;
  };
}
