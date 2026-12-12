// Which quad building is built how (landmarks-quad-halls.ts does the walls). Facts and sources: memory/cwru-buildings-quad.md.
import type { Building, XZ } from "./contracts";
import { buildGeneric } from "./buildings";
import { cap, walls, type Kit } from "./buildings-kit";
import { clean, offset, polyColliders, positive } from "./buildings-shape";
import { DOORS } from "./data/doors";
import { landmarkDoor } from "./interiors-doors";
import { fit } from "./landmarks-kit";
import { hall, localX, localZ, nearest, windowWall, type Skin } from "./landmarks-quad-halls";
import { bingham, hovorka } from "./landmarks-quad-more";
import { veale, vealePool } from "./landmarks-quad-veale";
import { doorLight, edgeNear, flatTop, glassFront, pane, panel, quadGlass, sameEdge, wallAt, win, type Hole, type Wall } from "./landmarks-quad-kit";

const near = (w: Wall, p: XZ, q: XZ) => {
  const d = (a: XZ, c: XZ) => Math.hypot(a[0] - c[0], a[1] - c[1]);
  return Math.min(d(w.a, p) + d(w.b, q), d(w.a, q) + d(w.b, p)) < 3;
};

// A. W. Smith: tan-orange brick, four storeys of ribbon windows over a pale stone base, slot windows over the canopy,
// the observatory dome on the roof.
const awSmith: Skin = {
  g: "buff", col: "#d9a996", st: 3.7, y1: 1.2, bay: 5.2, w: 4.5, h: 1.65, cols: 3, rows: 2, frame: "#dfdcd3", sill: "#cfc6b4",
  cope: "#bdb3a2", pent: "#b9b1a4", at: [70, 113],
  wall: (w) => (near(w, [71.1, 107.3], [94.4, 129.4]) ? { base: { col: "#cfc6b6", h: 1.1 } } : undefined),
  rings: [
    { poly: [[133.7, 137.3], [114.3, 119.1], [111.6, 114.1], [95.9, 128], [119, 149.8], [119.6, 149.1], [121.1, 150.6]], height: 16.2 },
    { poly: [[71.1, 107.3], [94.4, 129.4], [95.9, 128], [97.2, 129.3], [111.6, 114.1], [88.4, 92.1], [72.1, 106.5]], height: 19.4 },
    { poly: [[104.3, 130.6], [118.8, 144.3], [125.7, 137.1], [111.2, 123.3]], height: 19.4 },
    { poly: [[103, 112], [92, 101.5], [86, 108], [97, 118]], height: 23 },
  ],
  entry: { at: [75.1, 111.1], w: 4.2, h: 2.9, doors: 2, canopy: { w: 7.5, out: 3, t: 0.4, col: "#e4e0d5" } },
  more: (k, _b, q, lo) => {
    const w = wallAt([94.4, 129.4], [71.1, 107.3]), end = w.L; // local +x toward Strosacker
    for (const x of [end - 1.5, end - 2.7]) {
      w.F.box(k.g.ashlar.setCol("#d8d0bf"), x, q + 4.2, -0.03, 0.75, lo + 19.4 - q - 5.2, 0.1);
      for (let r = 0; r < 3; r++) w.F.box(k.g.dark.setCol("#2b3238"), x, q + 4.8 + r * 4, -0.06, 0.4, 3, 0.1);
    }
    const cx = 94, cz = 109.5, y = lo + 23, g = k.g.seam; // observatory dome
    const rs: [number, number][] = [[3.1, 0], [3.1, 1.3], [2.9, 2.2], [2.2, 3.3], [1.2, 4], [0.02, 4.25]];
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 1) / 16) * Math.PI * 2, m = (a0 + a1) / 2;
      const P = (a: number, r: number, yy: number) => [cx + Math.cos(a) * r, y + yy, cz + Math.sin(a) * r] as [number, number, number];
      g.setCol("#c3c6c6");
      for (let j = 0; j + 1 < rs.length; j++) g.quadOut(P(a0, ...rs[j]), P(a1, ...rs[j]), P(a1, ...rs[j + 1]), P(a0, ...rs[j + 1]), Math.cos(m), 0.3, Math.sin(m));
    }
  },
};

// Wickenden: long orange-brown brick slab with ribbon windows, a pale stair tower by the doors.
const wickenden: Skin = {
  g: "buff", col: "#cf9780", st: 4.2, y1: 1.3, bay: 3.1, w: 2.5, h: 1.7, cols: 2, frame: "#d4d0c6", cope: "#b3a08c", pent: "#b5b0a6", at: [-5, 107],
  entry: { at: [-8.8, 109.7], w: 9, h: 3, doors: 4, canopy: { w: 10.5, out: 3.2, t: 0.4, col: "#e6e1d6", y: 3 } },
  more: (k, b, q, lo) => {
    const w = nearest(fit(k, b).outer, [-13.6, 103.8]), x = localX(w, [-13.6, 103.8]), top = lo + b.height + 2.4;
    w.F.box(k.g.ashlar.setCol("#ded9cf"), x, q - 1, 0.6, 3.4, top - q + 1, 2.2);
    for (let r = 1; r < 4; r++) w.F.box(k.g.dark.setCol("#2c343a"), x, q + r * 4.2, -0.48, 1.2, 2.2, 0.1);
  },
};

// Sears Library Building: pale concrete face, ten bays between slim piers, a glass lobby under a square stone portal.
const searsLib: Skin = {
  g: "ashlar", col: "#d6cab4", st: 4.15, y1: 1.7, bay: 4.2, w: 2.6, h: 1.75, cols: 2, frame: "#e6e4de", sill: "#cdc5b4", cope: "#d5cdbc", pent: "#c4bdb0", at: [14, 128], ph: 0.9,
  wall: (w) => (near(w, [19, 140.8], [2.8, 120.9]) ? { bay: 2.55, w: 1.5, h: 2.1, pier: { col: "#dfd6c4", w: 0.42, d: 0.4 }, st: 4.4, y1: 1.6 } : undefined),
  entry: { at: [9.6, 129.3], w: 8.6, h: 3.5, doors: 5, rise: 0.75, frame: "#b9b5aa", portal: "#cfc7b6" },
};

// White: four storeys, dark red-brown brick piers and pale spandrel strips.
const white: Skin = {
  g: "buff", col: "#ba897a", st: 4.05, y1: 1.2, bay: 2.95, w: 1.35, h: 1.7, frame: "#4a443f", strip: "#d6cab6", cope: "#9c8f80", pent: "#a39a8e", at: [57, 213],
  entry: { at: [54.4, 217.4], w: 4.6, h: 2.8, doors: 4, canopy: { w: 7, out: 2.6, t: 0.45, col: "#cfc6b5" } },
};

// Clapp: tan brick with tall window pairs, the old sandstone bay beside the glass atrium.
const clapp: Skin = {
  g: "buff", col: "#e2b392", st: 4.2, y1: 1.4, bay: 3.9, w: 2.1, h: 2.4, cols: 2, frame: "#c8d0d2", sill: "#d8ccb2", cope: "#b9ab97", base: { col: "#cbb48c", h: 1.2 }, at: [125, 2],
  more: (k, b, q) => {
    const w = edgeNear(fit(k, b).outer, [112.9, -5.8], [140.3, 20.1]), x = localX(w, [117.5, -1.4]), F = w.F, trim = k.g.ashlar;
    const h: Hole = { x0: x - 1.7, x1: x + 1.7, y0: q + 5.4, y1: q + 8.2 };
    panel(k.g.stone.setCol("#e9cfa0"), F, x - 3.6, x + 3.6, q - 1, q + 11.2, -0.5, [h], 0.3);
    win(k, F, h, -0.5, { cols: 4, rows: 2, frame: "#6a5a44", depth: 0.25 });
    for (const xx of [x - 3.6, x + 3.6]) F.box(trim.setCol("#c4ab7e"), xx, q - 1, -0.25, 0.3, 12.2, 0.55);
    F.box(trim.setCol("#c4ab7e"), x, q + 11.2, -0.3, 7.7, 0.6, 0.8);
    F.box(trim.setCol("#c4ab7e"), x, q + 4.2, -0.5, 4.6, 0.25, 0.2);
  },
};

// Schmitt: the tan brick lecture hall, no windows.
const schmitt: Skin = { g: "buff", col: "#e6bd92", st: 4, y1: 1.4, bay: 0, w: 1, h: 1, cope: "#b9ab97", at: [94, 33] };

// Millis: long pale grey stone laboratory block.
const millis: Skin = {
  g: "ashlar", col: "#c3beb4", st: 4.2, y1: 1.5, bay: 5.6, w: 4, h: 1.9, cols: 3, rows: 2, frame: "#7f868a", sill: "#b9b6ae", cope: "#b4b0a7", pent: "#aeaca6", at: [42, -4],
};

// Morley: dark brown brick with limestone window surrounds.
const morley: Skin = {
  g: "buff", col: "#8f6a60", st: 4.3, y1: 1.6, bay: 3.4, w: 1.9, h: 2.3, cols: 2, rows: 2, frame: "#e9e3d3", sill: "#ddd3bd", belt: { col: "#d6ccb4", h: 0.28, y: -0.45 }, base: { col: "#9c9382", h: 0.9 }, cope: "#ddd3bd", ph: 0.9, pent: "#8c857b", at: [72, 25],
};

// Crawford: the white precast tower; threes of deep windows between broad piers, a dark glass ground floor.
const crawford: Skin = {
  g: "ashlar", col: "#fbfaf6", st: 3.35, y1: 1.15, bay: 6.1, w: 3.9, h: 1.9, cols: 3, frame: "#f1efe9", pier: { col: "#f4f1ea", w: 1.5, d: 0.5 }, belt: { col: "#efece5", h: 0.55, y: -0.75 }, cope: "#efece4", at: [-127, -50], ph: 1,
  entry: { at: [-128.9, -52.4], w: 9, h: 2.9, doors: 4, frame: "#4b4f52", canopy: { w: 10, out: 1.6, t: 0.5, col: "#eeeae2" } },
};

// Kent Hale Smith: dark banded granite and blue-green glass.
function kentHaleSmith(k: Kit, b: Building) {
  const s: Skin = { g: "greystone", col: "#857d78", st: 4.1, y1: 1.5, bay: 4.4, w: 3, h: 1.9, cols: 2, frame: "#4f8f88", cope: "#6f6a66", belt: { col: "#bdb4aa", h: 0.5, y: 2.2 }, base: { col: "#4c4846", h: 1.4 }, at: [112, 93] };
  const f = fit(k, b), q = k.world.heightAt(...s.at), base = f.lo - 0.5, top = f.lo + b.height, doors = DOORS[b.id] ?? [];
  const glass = (w: Wall, y0: number, y1: number) => {
    const n = Math.max(1, Math.round((y1 - y0) / 4)), nb = Math.max(1, Math.round(w.L / 1.6)), F = w.F, u = nb * 1.6;
    k.g.glass.setCol("#7fc4bd").quadOut(F.p(0, y0, 0), F.p(w.L, y0, 0), F.p(w.L, y1, 0), F.p(0, y1, 0), -F.s, 0, -F.c, [0, 0, u, 0, u, 4 * n, 0, 4 * n]);
    const m = k.g.plain.setCol("#3f857c");
    for (let i = 0; i <= n; i++) F.box(m, w.L / 2, Math.min(y0 + ((y1 - y0) * i) / n, y1 - 0.3), -0.02, w.L, 0.3, 0.1);
    for (let i = 0; i <= nb; i++) F.box(m, (w.L * i) / nb, y0, -0.02, 0.08, y1 - y0, 0.1);
  };
  for (let i = 0; i < f.outer.length; i++) {
    const w = wallAt(f.outer[i], f.outer[(i + 1) % f.outer.length]);
    if (w.L < 0.05) continue;
    if (w.L < 10) glass(w, base, top);
    else windowWall(k, s, w, base, top, q, [], doors);
  }
  flatTop(k, f.outer, top, 0.6, s.cope, { g: k.g.greystone, col: s.col });
  for (const c of polyColliders(f.outer, undefined, f.lo - 1, top + 0.5, 0.8)) k.colliders.push(c);
  for (const p of b.parts ?? []) {
    const r = positive(clean(p.poly as XZ[])), y = f.lo + p.height;
    for (let i = 0; i < r.length; i++) glass(wallAt(r[i], r[(i + 1) % r.length]), top - 0.1, y);
    cap(k.g.seam.setCol("#8fa9a4"), r, undefined, y);
  }
  // the pale concrete portal in front of the corner entrance on the lane
  const e = nearest(f.outer, [115.1, 89.7]), y = k.world.heightAt(112, 93), x = e.L / 2, pc = k.g.plain;
  for (const xx of [x - 2.6, x + 2.6]) {
    e.F.box(k.g.ashlar.setCol("#cfc6ba"), xx, y - 0.4, -3.4, 1, 1.5, 1);
    e.F.box(pc.setCol("#e3cfc4"), xx, y, -3.4, 0.6, 7, 0.6);
    const p = e.F.p(xx, 0, -3.4);
    k.colliders.push({ minX: p[0] - 0.5, maxX: p[0] + 0.5, minZ: p[2] - 0.5, maxZ: p[2] + 0.5, minY: y - 1, maxY: y + 7 });
  }
  e.F.box(pc.setCol("#e3cfc4"), x, y + 6.6, -3.4, 5.8, 0.6, 0.6);
  e.F.box(pc.setCol("#cfc9bf"), x, y + 7, -1.7, 4.4, 0.35, 4);
  doorLight(k, e.F, x, y + 3, -1.2);
}

// Rockefeller Physics: dark red-brown brick over a channelled ground floor, hip roof behind a stone cornice, an arched
// balcony window over the stone doorway.
function rockefeller(k: Kit, b: Building) {
  const f = fit(k, b), q = k.world.heightAt(11, 52), base = f.lo - 0.5, top = f.lo + b.height, doors = DOORS[b.id] ?? [], g = k.g.buff, st = k.g.ashlar;
  const front = edgeNear(f.outer, [-1.8, 34.8], [28, 63]), STONE = "#d8cdb8", PALE = "#ece7da";
  for (let i = 0; i < f.outer.length; i++) {
    const w = wallAt(f.outer[i], f.outer[(i + 1) % f.outer.length]), F = w.F, isF = sameEdge(w, wallAt(front.a, front.b)), m = localX(w, [13.6, 49.5]);
    const gr = Math.max(k.world.heightAt(...w.a), k.world.heightAt(...w.b)), n = Math.max(1, Math.floor((w.L - 0.6) / 4.3)), hs: Hole[] = [];
    for (let j = 0; j < n; j++) {
      const x = 0.3 + ((w.L - 0.6) / n) * (j + 0.5), X = { x0: x - 0.9, x1: x + 0.9 };
      if (isF && Math.abs(x - m) < 2.4) continue;
      if (!doors.some((d) => Math.abs(localX(w, d) - x) < 2 && Math.abs(localZ(w, d)) < 2)) hs.push({ ...X, y0: Math.max(q, gr) + 1.4, y1: q + 3.7 });
      hs.push({ ...X, y0: q + 5.7, y1: q + 8.5 }, { ...X, y0: q + 10.4, y1: q + 13 });
    }
    const ok = hs.filter((h) => h.y1 < top - 0.9 && h.y1 > h.y0 + 0.8);
    panel(g.setCol("#a97a6a"), F, 0, w.L, base, top, 0, ok, 0.22);
    for (const h of ok) {
      const x = (h.x0 + h.x1) / 2;
      win(k, F, h, 0, { rows: 2, frame: PALE, depth: 0.22, sill: "#ddd2bd" });
      F.box(st.setCol(STONE), x, h.y1, -0.04, 2.3, 0.4, 0.16);
      if (h.y0 > q + 5 && h.y0 < q + 9) F.box(st.setCol(STONE), x, h.y1 + 0.35, -0.1, 2.6, 0.18, 0.34);
    }
    for (let y = q + 0.9; y < q + 4; y += 0.62) { // channelled brick
      const cut = ok.filter((h) => h.y0 < y && h.y1 > y).map((h) => [h.x0, h.x1]).sort((a, c) => a[0] - c[0]);
      let x = 0;
      for (const [a, c] of [...cut, [w.L, w.L]]) {
        if (a - x > 0.1) F.box(st.setCol("#6f4a40"), (a + x) / 2, y, 0.005, a - x, 0.08, 0.05);
        x = c;
      }
    }
    F.box(st.setCol(STONE), w.L / 2, q + 4.4, -0.06, w.L + 0.1, 0.45, 0.25);
    F.box(st.setCol("#cfc2aa"), w.L / 2, base, -0.02, w.L, gr + 0.9 - base, 0.14);
    for (let y = q + 5, j = 0; y < top - 1.2; y += 0.7, j++) for (const x of [0.4, w.L - 0.4]) F.box(st.setCol(STONE), x, y, -0.02, j % 2 ? 0.7 : 1, 0.34, 0.1);
    F.box(st.setCol("#dcd2be"), w.L / 2, top - 0.9, -0.25, w.L + 0.5, 0.45, 0.6);
    F.box(st.setCol("#dcd2be"), w.L / 2, top - 0.45, -0.45, w.L + 1, 0.45, 1);
    for (let x = 0.5; x < w.L; x += 0.9) F.box(st.setCol("#cfc4ae"), x, top, -0.75, 0.35, 0.42, 0.2); // antefixes along the gutter
    if (!isF) continue;
    for (const xx of [m - 1.7, m + 1.7]) F.box(st.setCol("#ddd2bd"), xx, q - 0.5, -0.15, 0.7, 4.9, 0.5);
    F.box(st.setCol("#ddd2bd"), m, q + 3.5, -0.25, 4.2, 0.9, 0.8);
    F.box(st, m, q + 4.9, -0.55, 4, 0.22, 1.3); // balcony
    for (let x = m - 1.8; x <= m + 1.81; x += 0.3) F.box(st, x, q + 5.1, -1.1, 0.12, 0.7, 0.12);
    F.box(st, m, q + 5.8, -1.1, 4, 0.14, 0.2);
    for (const xx of [m - 1.4, m + 1.4]) F.box(st, xx, q + 5.1, -0.1, 0.6, 4.6, 0.4);
    for (let a = 0; a < 9; a++) { const t = (a / 8) * Math.PI; F.box(st, m + Math.cos(t) * 1.3, q + 9.5 + Math.sin(t) * 1.3, -0.08, 0.5, 0.5, 0.34); }
    F.box(k.g.dark.setCol("#2b3136"), m, q + 5.2, -0.02, 2.2, 4.4, 0.06);
    F.box(k.g.dark.setCol("#2b3136"), m, q + 9.6, -0.02, 1.8, 0.9, 0.06);
    for (const xx of [m - 0.5, m + 0.5]) F.box(k.g.plain.setCol(PALE), xx, q + 5.2, -0.06, 0.07, 4.9, 0.06);
    for (const yy of [6.6, 8, 9.4]) F.box(k.g.plain.setCol(PALE), m, q + yy, -0.06, 2.1, 0.07, 0.06);
  }
  // low hip roof with a flat crown
  const eave = offset(f.outer, 0.7), inn = offset(f.outer, -9.5), sl = k.g.slate.setCol("#8f8078"), rh = b.roofHeight ?? 4.2, sd = Math.hypot(10, rh);
  for (let i = 0; i < eave.length; i++) {
    const j = (i + 1) % eave.length, a = eave[i], c = eave[j], ia = inn[i], ic = inn[j], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    sl.quadOut([a[0], top, a[1]], [c[0], top, c[1]], [ic[0], top + rh, ic[1]], [ia[0], top + rh, ia[1]], c[1] - a[1], L, a[0] - c[0], [0, 0, L, 0, L, sd, 0, sd]);
  }
  cap(k.g.roofFlat.setCol("#b9b2a8"), inn, undefined, top + rh);
  cap(k.g.plain.setCol("#b7ad9c"), eave, undefined, top - 0.02, false);
  for (const c of polyColliders(f.outer, undefined, f.lo - 1, top + rh * 0.6, 0.8)) k.colliders.push(c);
}

// Eldred Hall: rough tan sandstone gables, a blank orange-brown brick stage house toward Tomlinson, and along the quad
// walk the theater lobby: dark glass under a steep red metal roof.
function eldred(k: Kit, b: Building) {
  const f = fit(k, b), lo = f.lo, q = k.world.heightAt(21.5, 18.5) + 0.12, BR = "#bd8c78", g = k.g.buff;
  const stone = (poly: XZ[], height: number, rh: number) => buildGeneric(k, { ...b, poly, height, roof: "gable", roofHeight: rh, features: undefined, parts: undefined } as Building, "stone", { part: { lo, top: lo - 0.5, vBase: lo, uOff: 0, wallCol: "#f2dcc0", vs: 1 } });
  stone([[17.3, 4.5], [24.8, 11.2], [34, 1], [26.5, -5.7]], 10, 4.2);
  stone([[24.4, 9], [31.4, 15.3], [39, 6.9], [32, 0.6]], b.height, b.roofHeight ?? 5.7);
  // stage house
  const st = positive([[16.6, -19], [5.2, -6.4], [17.3, 4.5], [28, -4.4], [21.6, -9.2], [24.2, -12.1]] as XZ[]), top = lo + 13;
  g.setCol(BR);
  for (let i = 0; i < st.length; i++) { const w = wallAt(st[i], st[(i + 1) % st.length]); panel(g.setCol(BR), w.F, 0, w.L, lo - 0.5, top, 0, [], 0); }
  flatTop(k, st, top, 0.5, "#8f8072", { g, col: BR });
  for (const c of polyColliders(f.outer, undefined, lo - 1, top, 0.7)) k.colliders.push(c);
  // chimney on the stone gable
  k.g.stone.setCol("#e6cfa6").box(27.6, q, 12.6, 1.2, 17.5, 1.2, 0.73);
  // lobby
  const A: XZ = [14.6, 7.5], B: XZ = [25, 16.8], C: XZ = [28.6, 12.8], D: XZ = [17.3, 4.5], eave = q + 2.9, ridge = q + 5.9, fr = "#2f2b2c", roof = "#7d3a36";
  cap(k.g.plain.setCol("#56504b"), positive([A, B, C, D]), undefined, q);
  walls(k.g.ashlar.setCol("#a9a59c"), positive([A, B, C, D]), lo - 0.5, q + 0.25, 0, null);
  const back = wallAt(D, C);
  panel(k.g.stone.setCol("#86715a"), wallAt(C, D).F, 0, back.L, q, ridge, -0.1, [], 0);
  const P = (p: XZ, y: number) => [p[0], y, p[1]] as [number, number, number];
  for (const [a, c, isDoor] of [[A, B, true], [B, C, false], [D, A, false]] as [XZ, XZ, boolean][]) {
    const ring = positive([A, B, C, D]), w = edgeNear(ring, a, c), F = w.F, n = Math.max(2, Math.round(w.L / 1.55));
    const x = isDoor ? localX(w, [23.4, 15.4]) : -9;
    if (isDoor) {
      pane(k, F, 0, x - 1.1, q + 0.2, eave, 0);
      pane(k, F, x + 1.1, w.L, q + 0.2, eave, 0);
      glassFront(k, F, x - 1, q, 2.3, 0.05, [{ kind: "d", w: 1 }, { kind: "d", w: 1 }], fr, 0.08, k.g.plain);
      pane(k, F, x - 1, x + 1, q + 2.3, eave, 0.05);
      landmarkDoor(k, F, b, x, 0, q);
      doorLight(k, F, x, q + 2.6, -0.8);
    } else pane(k, F, 0, w.L, q + 0.2, eave, 0);
    for (let i = 0; i <= n; i++) { const xx = (w.L * i) / n; if (Math.abs(xx - x) > 1) F.box(k.g.plain.setCol(fr), xx, q, 0, 0.1, eave - q, 0.14); }
    for (const y of [eave - 0.3, ...(isDoor ? [] : [q + 0.1])]) F.box(k.g.plain.setCol(fr), w.L / 2, y, 0, w.L, 0.16, 0.16);
  }
  // shed roof with standing seams, glass in the two end triangles
  const dir = (p: XZ, r: XZ, t: number): XZ => [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t];
  const A2 = dir(A, D, -0.12), B2 = dir(B, C, -0.12), nx = A2[0] - D[0], nz = A2[1] - D[1];
  const a1 = dir(A2, B2, -0.04), b1 = dir(A2, B2, 1.04), c1 = dir(D, C, 1.04), d1 = dir(D, C, -0.0);
  const ey = eave - 0.1;
  for (const [dy, s] of [[0.12, 1], [0, -1]] as const) k.g.plain.setCol(roof, s > 0 ? 1 : 0.55).quadOut(P(a1, ey + dy), P(b1, ey + dy), P(c1, ridge + dy), P(d1, ridge + dy), nx * 0.5 * s, 3 * s, nz * 0.5 * s);
  for (let i = 0; i <= 26; i++) {
    const e0 = dir(a1, b1, i / 26), e1 = dir(d1, c1, i / 26);
    const px = ((b1[0] - a1[0]) / 14) * 0.035, pz = ((b1[1] - a1[1]) / 14) * 0.035;
   
    k.g.plain.setCol(roof, 0.8).quadOut([e0[0] - px, ey + 0.17, e0[1] - pz], [e0[0] + px, ey + 0.17, e0[1] + pz], [e1[0] + px, ridge + 0.17, e1[1] + pz], [e1[0] - px, ridge + 0.17, e1[1] - pz], nx * 0.5, 3, nz * 0.5);
  }
  for (const [e, r] of [[A, D], [B, C]] as [XZ, XZ][]) quadGlass(k).triOut(P(e, eave), P(r, eave), P(r, ridge), 1, 0, 0);
  const fw = edgeNear(positive([A, B, C, D]), A, B);
  fw.F.box(k.g.seam.setCol("#b9b4b0"), fw.L / 2, ey - 0.12, -0.55, fw.L + 0.8, 0.2, 0.18);
}

// Tomlinson: the stepped stone centre over the quad doors.
function tomlinson(k: Kit, full: Building) {
  // the low south-west annex came down for the Susi Building; the switchback walk runs through it now (fall 2026 aerial)
  const b = { ...full, poly: full.poly.filter((p) => p[1] < 14 || p[0] < -114) };
  buildGeneric(k, b);
  const at: XZ = [-117.9, -15.6], f = fit(k, b), w = nearest(f.outer, at), F = w.F, x = localX(w, at), q = k.world.heightAt(at[0] + 2, at[1] - 2), g = k.g.ashlar, st = k.g.ashlar, top = f.lo + b.height;
  const tall: Hole = { x0: x - 1.6, x1: x + 1.6, y0: q + 4.5, y1: Math.min(q + 10.5, top - 1) }, way: Hole = { x0: x - 2.4, x1: x + 2.4, y0: q + 0.05, y1: q + 2.9 };
  const block = (hw: number, y: number, d: number, holes: Hole[]) => {
    panel(g.setCol("#e9dec6"), F, x - hw, x + hw, q - 1, y, -d, [way, ...holes], 0.4);
    for (const s of [-1, 1]) F.box(g.setCol("#e6dcc8"), x + s * (hw - 0.1), q - 1, -d / 2, 0.2, y - q + 1, d);
    F.box(st.setCol("#e6dcc8"), x, y, 0.3 - d / 2, hw * 2 + 0.3, 0.4, d + 1);
  };
  block(8.5, top + 0.9, 0.3, [tall]);
  block(4.4, top + 2.4, 0.8, [tall]);
  for (const s of [-1, 1]) { // carved panels on the shoulders
    F.box(st.setCol("#d9cfba"), x + s * 6.4, q + 8.2, -0.32, 1.8, 2, 0.1);
    F.box(st.setCol("#c9bea7"), x + s * 6.4, q + 8.5, -0.36, 1.2, 1.4, 0.1);
    F.box(st.setCol("#e0d6c1"), x + s * 1.85, q + 4.3, -0.85, 0.35, tall.y1 - q - 4, 0.3);
    F.box(k.g.dark.setCol("#fff3d6"), x + s * 3.6, q + 2.6, -1.0, 0.9, 0.5, 0.35); // lanterns
    F.box(st.setCol("#9a968e"), x + s * 3, q - 0.5, -0.85, 1.1, 3.4, 0.2);
  }
  win(k, F, tall, -0.8, { cols: 4, rows: 5, frame: "#cfc7b4", depth: 0.35, t: 0.05 });
  F.box(st.setCol("#d6cbb4"), x, tall.y1, -0.95, 0.9, 1.9, 0.5); // the carved figure over the window
  F.box(st.setCol("#cabfa8"), x, tall.y1 + 1.5, -1.05, 0.5, 0.6, 0.45);
  F.box(st.setCol("#c9bea8"), x, q + 3.05, -1.4, 6.4, 0.35, 1.6); // canopy
  F.box(st.setCol("#bdb29b"), x, q + 3.4, -1.1, 5.8, 0.25, 1);
  const bronze = "#7a4b2e";
  for (let i = 0; i < 4; i++) { // bronze doors under a transom
    const dx = x - 1.8 + i * 1.2;
    F.box(k.g.dark.setCol("#3a3128"), dx, q + 0.05, -0.5, 1.2, 2.85, 0.08);
    for (const e of [-0.54, 0.54]) F.box(k.g.plain.setCol(bronze), dx + e, q + 0.05, -0.56, 0.13, 2.85, 0.1);
    for (const yy of [0.05, 1, 2.1, 2.75]) F.box(k.g.plain.setCol(bronze), dx, q + yy, -0.56, 1.2, 0.14, 0.1);
  }
  doorLight(k, F, x, q + 2.8, -1.6);
}

// Adelbert Gymnasium: orange-red brick, limestone base, a great arched window in each gable. Closed and being rebuilt as
// DiSanto Arena (December 2026): the steel of the new entrance tower stands in scaffolding at the Adelbert Road end.
function adelbertGym(k: Kit, b: Building) {
  buildGeneric(k, { ...b, style: "georgian", tint: "#f2d2bd", trim: "#d9cdb6", features: ["base"] } as Building);
  const f = fit(k, b), top = f.lo + b.height, GL = "#2d3338", STONE = "#ded3bd";
  for (const [at, tower] of [[[202.7, 83.5], true], [[154, 111], false]] as [XZ, boolean][]) {
    const w = nearest(f.outer, at), F = w.F, x = w.L / 2, st = k.g.ashlar, y = top - 2.6;
    F.box(k.g.dark.setCol(GL), x, y, -0.1, 6.4, 2.6, 0.1);
    for (let a = 0; a < 10; a++) {
      const A = (i: number, r: number, z: number) => F.p(x + Math.cos((i / 10) * Math.PI) * r, y + 2.6 + Math.sin((i / 10) * Math.PI) * 0.75 * r, z);
      k.g.dark.setCol(GL).triOut(F.p(x, y + 2.6, -0.15), A(a, 3.2, -0.15), A(a + 1, 3.2, -0.15), -F.s, 0, -F.c);
      st.setCol(STONE).quadOut(A(a, 3.2, -0.2), A(a + 1, 3.2, -0.2), A(a + 1, 3.8, -0.2), A(a, 3.8, -0.2), -F.s, 0, -F.c);
    }
    for (const s of [-1, 1]) F.box(st.setCol(STONE), x + s * 3.5, y - 0.3, -0.12, 0.6, 2.9, 0.2);
    F.box(st.setCol(STONE), x, y - 0.4, -0.15, 8, 0.4, 0.3);
    for (const xx of [-2, -0.7, 0.7, 2]) F.box(k.g.plain.setCol("#e6e0d0"), x + xx, y, -0.18, 0.12, 4.4, 0.06);
    if (!tower) continue;
    const sx = localX(w, at), g0 = k.world.heightAt(...at), steel = k.g.plain, red = "#7c3a2e", cols = [sx - 4.5, sx, sx + 4.5], deps = [-1.2, -6];
    for (const cx of cols)
      for (const z of deps) {
        F.box(steel.setCol(red), cx, g0 - 0.5, z, 0.3, 12, 0.3);
        const p = F.p(cx, 0, z);
        k.colliders.push({ minX: p[0] - 0.2, maxX: p[0] + 0.2, minZ: p[2] - 0.2, maxZ: p[2] + 0.2, minY: g0 - 1, maxY: g0 + 11 });
      }
    for (const yy of [3.8, 7.6, 11.2]) {
      for (const z of deps) F.box(steel.setCol(red), sx, g0 + yy, z, 9.3, 0.36, 0.22);
      for (const cx of cols) F.box(steel.setCol(red), cx, g0 + yy, -3.6, 0.22, 0.36, 4.8);
      if (yy < 11) F.box(k.g.seam.setCol("#9aa0a2"), sx, g0 + yy + 0.36, -3.6, 9.2, 0.1, 4.9);
    }
    for (let cx = sx - 5.8; cx <= sx + 5.9; cx += 2.32) for (const z of [-6.9, -7.9]) F.box(k.g.steel.setCol("#b9bcbd"), cx, g0 - 0.3, z, 0.06, 10.3, 0.06);
    for (let l = 1; l <= 5; l++) {
      F.box(k.g.plain.setCol("#a98554"), sx, g0 + l * 1.95, -7.4, 11.6, 0.06, 1);
      for (const z of [-6.9, -7.9]) for (const r of [0.5, 1]) F.box(k.g.steel.setCol("#b9bcbd"), sx, g0 + l * 1.95 + r, z, 11.6, 0.045, 0.045);
    }
  }
}

const generic = (o: object) => (k: Kit, b: Building) => buildGeneric(k, { ...b, ...o } as Building);

export const QUAD_HALLS: Record<string, ((k: Kit, b: Building) => void) | undefined> = {
  w108481330: veale,
  w1389656150: vealePool, // Veale Natatorium: the pool wing of the Veale Center model
  w108535176: hovorka,
  w108526423: (k, b) => hall(k, { ...b, height: 0.5 }, bingham),
  w108526428: (k, b) => hall(k, b, awSmith),
  w108445968: (k, b) => hall(k, b, wickenden),
  w108445966: (k, b) => hall(k, b, searsLib),
  w108481337: (k, b) => hall(k, b, white),
  w108535177: (k, b) => hall(k, b, clapp),
  w108535175: (k, b) => hall(k, b, schmitt),
  r13260119: (k, b) => hall(k, b, millis),
  w108526424: (k, b) => hall(k, b, morley),
  w108445643: (k, b) => hall(k, b, crawford),
  w108526422: eldred,
  r20976252: kentHaleSmith,
  w108526425: rockefeller,
  w108445645: tomlinson,
  r20976251: adelbertGym,
  // DeGrace is the rough sandstone old Biology Building, with a battlemented parapet
  w108535173: generic({ style: "stone", tint: "#ecd2a4", trim: "#b99d70", roof: "flat", roofHeight: undefined, features: ["crenel"] }),
  w108481331: generic({ tint: "#d8c6b3" }), // Glennan: tan
  r20976248: generic({ tint: "#d5cfc6" }), // Olin: cool grey
};
