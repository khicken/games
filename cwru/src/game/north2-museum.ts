// The Western Reserve Historical Society (Cleveland History Center) and the Cleveland Institute of Music on
// East Boulevard. Massing, roofs and colours from Google Earth 3D (2023) and the LiDAR heights; windows are guesses.
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { cap, groundRange, type Kit, walls } from "./buildings-kit";
import { negative, offset, positive } from "./buildings-shape";
import { doorsOf } from "./doors";
import { chimney, course, face, flat, lights, mass, massCol, nameAt, post, roofAB, slab, win } from "./north2-kit";
import { clipRect } from "./landmarks-kit";
import { glass, sideAt, sides } from "./north2-nrv";

const circle = (cx: number, cz: number, r: number, n = 20): XZ[] => positive(Array.from({ length: n }, (_, i): XZ => [cx + Math.cos((i / n) * Math.PI * 2) * r, cz + Math.sin((i / n) * Math.PI * 2) * r]));

export function history(k: Kit, b: Building) {
  const O = positive(b.poly), hole = (b.holes ?? [])[0], { lo, hi } = groundRange(k.world, O), top = Math.max(lo + 8.1, hi + 4.6), ds = doorsOf(k.world, b);
  const CR = "#e6dfcd", TEAL = "#8fc9bd", BRK = "#d0a094", H = (y: number) => lo + y;
  const at = (w: { a: XZ; b: XZ }): XZ => [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
  // everything low first: pale stone halls with flat roofs round the garden court
  mass(k, O, lo - 1.5, top, "ashlar", CR);
  for (const c of [O]) massCol(k, c, lo - 1.5, top);
  if (hole) walls(k.g.ashlar.setCol(CR), negative(hole), lo - 1.5, top, 0, null);
  cap(k.g.roofFlat.setCol("#d8ccb6"), O, hole ? [negative(hole)] : undefined, top);
  course(k, O, top - 0.6, top + 0.4, 0.18, "#efe9da");
  course(k, O, lo - 1.5, hi + 0.2, 0.05, "#b7ae9f");
  const brick = (x: number, z: number) => (x > -250 && x < -190 && z < -1093) || (x > -233 && x < -208 && z < -1061);
  for (const w of [...sides(O), ...(hole ? sides(hole).map((s) => ({ ...s, F: new Frame(s.b[0], 0, s.b[1], s.F.yaw + Math.PI) })) : [])]) {
    const [x, z] = at(w);
    if (w.L < 5 || brick(x, z) || (x < -252 && z < -1067) || Math.hypot(x + 285.6, z + 1008.6) < 13.5) continue;
    const n = Math.max(1, Math.floor(w.L / 5.2));
    for (let i = 0; i < n; i++) {
      const u = (w.L * (i + 0.5)) / n, q = w.F.p(u, 0, 0), y = k.world.heightAt(q[0] - w.F.s * 0.6, q[2] - w.F.c * 0.6);
      if (ds.some((d) => Math.hypot(d.x - q[0], d.z - q[2]) < 2.6)) continue;
      if (x < -252 && i % 3 === 0) continue;
      lights(k, w.F, u, y + 1.2, x < -252 ? 2 : 1, x < -252 ? 0.9 : 1.3, Math.min(2.4, top - y - 2.6), { trim: "#d3c8b2", frame: "#6b6258" });
    }
  }
  // the dark flat-roofed collections hall at the north-west with its little brick turret
  const B = positive(clipRect(O, -1e5, -1e5, -252, -1067));
  if (B.length > 2) {
    const r = offset(B, 0.07);
    mass(k, r, lo - 1.5, top + 0.4, "brick", "#a08c84");
    course(k, r, top + 0.1, top + 0.65, 0.12, "#e6dfcd");
    cap(k.g.roofFlat.setCol("#6d6a6c"), r, undefined, top + 0.3);
  }
  const turret = (x: number, z: number, r: number, y: number) => {
    const c = circle(x, z, r, 16);
    mass(k, c, lo - 1.5, y, "brick", BRK);
    massCol(k, c, lo - 1.5, y);
    course(k, c, y - 1, y - 0.6, 0.12, "#b9887c", "plain");
    course(k, c, y - 0.3, y + 0.15, 0.15, "#b9887c", "plain");
    cap(k.g.roofFlat.setCol("#8c8984"), c, undefined, y - 0.3);
  };
  turret(-296.6, -1111.6, 3.4, top + 2);
  // the Crawford car museum: a blind brick box, a brick wing with a teal barrel roof, round stair towers
  const yB = Math.max(H(12.6), top + 3), E = offset(positive(clipRect(O, -250, -1e5, -190, -1096)), 0.07);
  mass(k, E, lo - 1.5, yB, "brick", BRK);
  massCol(k, E, lo, yB);
  flat(k, E, yB, 0.5, "#efe9da", "#d8ccb6");
  course(k, E, yB - 3.2, yB - 2.9, 0.06, "#b9887c", "plain");
  const D: XZ[] = positive([[-229.4, -1064], [-214.9, -1064.5], [-210.8, -1083.1], [-209.5, -1097], [-231, -1097]]);
  mass(k, offset(D, 0.07), lo - 1.5, yB - 0.6, "brick", BRK);
  massCol(k, D, lo, yB - 2);
  cap(k.g.roofFlat.setCol("#d8ccb6"), offset(D, 0.07), undefined, yB - 0.6);
  {
    // quarter barrel down the east side, ribbed teal, with a glass strip under it
    const a: XZ = [-214.3, -1065.4], c: XZ = [-208.6, -1096.5], L = Math.hypot(c[0] - a[0], c[1] - a[1]), ux: XZ = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], n: XZ = [-ux[1], ux[0]], s = n[0] > 0 ? 1 : -1, R = 7.5, y0 = yB - 0.6;
    const P = (u: number, t: number): V3 => {
      const d = -R + 0.8 + Math.sin(t) * R, y = y0 - 3.4 + Math.cos(t) * 5;
      return [a[0] + ux[0] * u + n[0] * s * d, y, a[1] + ux[1] * u + n[1] * s * d];
    };
    for (let i = 0; i < 8; i++) {
      const t0 = (i / 8) * Math.PI / 2, t1 = ((i + 1) / 8) * Math.PI / 2;
      k.g.seam.setCol(TEAL).quadOut(P(0, t0), P(L, t0), P(L, t1), P(0, t1), n[0] * s * Math.sin(t0 + 0.1), Math.cos(t0), n[1] * s * Math.sin(t0 + 0.1), [0, i * 1.1, L, i * 1.1, L, i * 1.1 + 1.1, 0, i * 1.1 + 1.1]);
      for (const [u, o] of [[0, -1], [L, 1]] as const) k.g.plain.setCol("#c4938a").quadOut(P(u, t0), P(u, t1), [P(u, t1)[0], y0 - 3.5, P(u, t1)[2]], [P(u, t0)[0], y0 - 3.5, P(u, t0)[2]], ux[0] * o, 0, ux[1] * o);
    }
  }
  turret(-229.5, -1063.5, 3.4, yB + 0.4);
  turret(-236.8, -1093, 3.6, yB + 2);
  turret(-196.6, -1135.4, 3.2, yB + 0.4);
  // the Hay mansion: pale stone, two tall storeys, brown hipped roof with green copper gutters and white chimneys
  const M: XZ[] = positive([[-217.9, -1016.3], [-206.7, -1013.3], [-200.2, -1049.4], [-212.9, -1051.2]]), m = offset(M, 0.08), yM = Math.max(H(10.6), top + 2.6);
  mass(k, m, lo - 1.5, yM, "ashlar", "#ece6d8");
  massCol(k, M, lo, yM);
  course(k, m, yM - 0.5, yM + 0.05, 0.75, TEAL, "plain");
  course(k, m, top - 2.9, top - 2.6, 0.1, "#d8d0bd");
  const ax = (u: number): XZ => [-212.3 + (-206.5 + 212.3) * u, -1014.8 + (-1050.3 + 1014.8) * u];
  roofAB(k, ax(0), ax(1), 6, yM, 3.8, { col: "#9c857a", ov: 0.7, e0: "hip", e1: "hip", hipRun: 5.5, fascia: "#e9e3d5" });
  for (const [u, o] of [[0.16, 2.4], [0.42, -2.4], [0.66, 2.4], [0.9, -2.2]]) chimney(k, ax(u)[0] + o, ax(u)[1], yM + 0.8, yM + 4.6, 1.3, 1, 0, "ashlar", "#eee9dd");
  for (const w of sides(m)) {
    const n = Math.max(2, Math.round(w.L / 3.8));
    for (let i = 0; i < n; i++) {
      const u = (w.L * (i + 0.5)) / n, q = w.F.p(u, 0, -0.6), y = k.world.heightAt(q[0], q[2]);
      win(k, w.F, u, yM - 2.1, 1.1, 1.15, { trim: "#d3c8b2", frame: "#5c544b", tw: 0.16, jambs: true });
      if (w.L < 16 && q[2] > -1030) win(k, w.F, u, y + 1.3, 1.3, 2.5, { trim: "#d3c8b2", frame: "#5c544b", tw: 0.2, jambs: true, arch: "round" });
    }
  }
  // the glass drum for the carousel
  const C = circle(-285.6, -1008.6, 11.9, 28), yC = Math.max(H(12), top + 3.4), Ci = offset(C, 0.15);
  walls(k.g.dark.setCol("#4a6272"), Ci, hi - 2, yC - 1, 0, null);
  massCol(k, C, lo, yC);
  for (const w of sides(Ci)) {
    const y = k.world.heightAt(w.a[0], w.a[1]);
    for (const x of [0, w.L / 2]) slab(k.g.plain.setCol("#eceae4"), w.F, x - 0.05, x + 0.05, y - 0.6, yC - 1, 0.1);
    for (const t of [0.25, 0.5, 0.75]) slab(k.g.plain.setCol("#eceae4"), w.F, 0, w.L, y + (yC - y) * t, y + (yC - y) * t + 0.08, 0.08);
  }
  course(k, Ci, yC - 1.1, yC, 0.6, "#efece4", "plain");
  cap(k.g.roofFlat.setCol("#d8ccb6"), offset(Ci, 0.5), undefined, yC - 0.05);
  // the big green copper dome on the exhibit hall
  const dx = -263.6, dz = -1032, dr = 8, dy = top + 1.7, sg = 28;
  for (let i = 0; i < sg; i++) {
    const p0 = (i / sg) * Math.PI * 2, p1 = ((i + 1) / sg) * Math.PI * 2, f = (p: number, r: number, y: number): V3 => [dx + Math.cos(p) * r, y, dz + Math.sin(p) * r], pm = (p0 + p1) / 2;
    k.g.plain.setCol(i % 2 ? "#f0ede6" : "#4d565c").quadOut(f(p0, dr * 0.9, top), f(p1, dr * 0.9, top), f(p1, dr * 0.9, dy), f(p0, dr * 0.9, dy), Math.cos(pm), 0, Math.sin(pm));
    k.g.plain.setCol("#e9e3d5").quadOut(f(p0, dr + 0.4, dy), f(p1, dr + 0.4, dy), f(p1, dr + 0.4, dy + 0.25), f(p0, dr + 0.4, dy + 0.25), Math.cos(pm), 0, Math.sin(pm));
    for (let j = 0; j < 5; j++) {
      const t0 = (j / 5) * Math.PI / 2, t1 = ((j + 1) / 5) * Math.PI / 2, r = (t: number) => (dr + 0.4) * Math.cos(t), y = (t: number) => dy + 0.25 + 3 * Math.sin(t);
      k.g.seam.setCol(i % 2 ? TEAL : "#86bfb3").quadOut(f(p0, r(t0), y(t0)), f(p1, r(t0), y(t0)), f(p1, r(t1), y(t1)), f(p0, r(t1), y(t1)), Math.cos(pm) * Math.cos(t0), Math.sin(t0) + 0.1, Math.sin(pm) * Math.cos(t0));
    }
  }
  // the Hay-McKinney house at the east end: white stucco, red-brown hipped roofs
  const N = offset(positive(clipRect(O, -146, -1e5, 1e5, 1e5)), 0.07), yN = Math.max(H(8.4), top + 0.5);
  mass(k, N, lo - 1.5, yN, "plain", "#efebe2");
  cap(k.g.roofFlat.setCol("#b4aca2"), N, undefined, yN);
  for (const w of sides(N)) if (w.L > 3) for (let i = 0, n = Math.max(1, Math.floor(w.L / 3.4)); i < n; i++) {
    const u = (w.L * (i + 0.5)) / n, q = w.F.p(u, 0, -0.6), y = k.world.heightAt(q[0], q[2]);
    if (yN - 1.9 - y > 4.6) win(k, w.F, u, yN - 2.2, 1.1, 1.5, { frame: "#f4f2ec", trim: "#d9d3c6", tw: 0.14, jambs: true });
    win(k, w.F, u, y + 1.1, 1.2, 2, { frame: "#f4f2ec", trim: "#d9d3c6", tw: 0.14, jambs: true });
  }
  for (const [p, q, hw] of [[[-141.5, -991.5], [-113.5, -976.8], 7.4], [[-115.5, -978], [-101.5, -1005], 5.6], [[-138, -990], [-128.5, -1010], 6.6]] as [XZ, XZ, number][])
    roofAB(k, p, q, hw, yN + 0.02, hw * 0.5, { col: "#b08a7c", ov: 0.6, e0: "hip", e1: "hip", fascia: "#efebe2" });
  // the red entrance front between hall and mansion
  const d = ds.find((q) => Math.hypot(q.x + 225.6, q.z + 1029) < 3);
  if (d) {
    const F = new Frame(d.x, 0, d.z, Math.atan2(-d.nx, -d.nz)), g = k.world.heightAt(d.x + d.nx, d.z + d.nz);
    face(k.g.plain.setCol("#8d2f2b"), F, -5, 5, g + 3, top - 0.7, -0.09);
    F.box(k.g.plain.setCol("#8d2f2b"), 0, g + 2.8, -1, 6, 0.25, 2);
    nameAt(k, F, "CLEVELAND HISTORY CENTER", 0, (g + 3 + top - 0.7) / 2, -0.14, 8.6, 0.8, "#f2efe8", "#8d2f2b", false, 0.72);
  }
}

export function instituteOfMusic(k: Kit, b: Building) {
  const p = b.poly, WH = "#efece5", ds = doorsOf(k.world, b);
  const M = positive([p[4], p[5], p[6], p[24], p[25], p[26], p[3]]), { lo, hi } = groundRange(k.world, M), top = Math.max(lo + 11.6, hi + 8.6), fh = (top - 1.5 - hi) / 2;
  const doorAt = (x: number, z: number, r: number) => ds.some((d) => Math.hypot(d.x - x, d.z - z) < r);
  mass(k, M, lo - 1.5, top, "plain", "#dcd8ce");
  massCol(k, M, lo - 1.5, top);
  // a deep white slab of a roof running out past two storeys of green-blue glass between white posts
  course(k, M, top - 1.1, top + 0.2, 1.5, WH, "plain");
  cap(k.g.roofFlat.setCol("#cfc8ba"), M, undefined, top + 0.18);
  for (const w of sides(M)) {
    const c = w.F.p(w.L / 2, 0, -2);
    if (w.L < 6) continue;
    if (Math.hypot(c[0] + 66, c[2] + 914) < 11) continue; // behind Mixon Hall
    const n = Math.max(1, Math.round(w.L / 5));
    for (let i = 0; i < n; i++) {
      const x0 = (w.L * i) / n, x1 = (w.L * (i + 1)) / n, q = w.F.p((x0 + x1) / 2, 0, -0.6), g = k.world.heightAt(q[0], q[2]);
      slab(k.g.plain.setCol(WH), w.F, x0 - 0.25, x0 + 0.25, g - 1, top - 1, 0.7);
      if (!doorAt(q[0], q[2], 3)) glass(k, w, x0 + 0.5, x1 - 0.5, hi + 0.15, hi + fh - 0.5, { col: "#2f5f68", frame: "#e8e6e0", step: 1.2 });
      face(k.g.dark.setCol("#2f5f68"), w.F, x0 + 0.5, x1 - 0.5, hi + fh + 0.35, top - 1.2, -0.06);
      for (let j = 0; j <= 4; j++) slab(k.g.plain.setCol("#e8e6e0"), w.F, x0 + 0.5 + ((x1 - x0 - 1) * j) / 4 - 0.04, x0 + 0.5 + ((x1 - x0 - 1) * j) / 4 + 0.04, hi + fh + 0.35, top - 1.2, 0.08, -0.06);
      slab(k.g.plain.setCol("#7fb9bd"), w.F, x0 + 0.5, x1 - 0.5, hi + fh - 0.35, hi + fh + 0.3, 0.1);
    }
    slab(k.g.plain.setCol(WH), w.F, 0, w.L, hi + fh - 0.42, hi + fh - 0.3, 0.75);
  }
  // blank pale stage tower and lift tower on the roof
  const box = (r: XZ[], y: number) => {
    mass(k, positive(r), top, y, "plain", WH);
    cap(k.g.roofFlat.setCol("#cfc8ba"), positive(r), undefined, y);
    course(k, r, y - 0.35, y + 0.15, 0.08, "#f6f4ee", "plain");
  };
  box([[-39.8, -963], [-73.1, -933.5], [-63.2, -922.3], [-30, -951.6]], lo + 18.4);
  box([[-30.6, -952.6], [-35.4, -948.4], [-31.9, -944.4], [-27.1, -948.6]], lo + 16.4);
  box([[-27.6, -949.4], [-30.4, -946.9], [-28.5, -944.8], [-25.7, -947.3]], lo + 19);
  // Mixon Hall: a curved white wall, a strip of skylight behind it, a glass and steel front to the south-east
  const R = positive([...p.slice(6, 25)]), gr = groundRange(k.world, R), y2 = Math.max(lo + 11, gr.hi + 8);
  mass(k, R, gr.lo - 1.5, y2, "plain", WH);
  massCol(k, R, gr.lo - 1.5, y2);
  flat(k, R, y2, 0.4, "#f6f4ee", "#cfc8ba", "plain");
  const s = sideAt(R, -60.2, -883.3), bays = Math.round(s.L / 3.1);
  for (let i = 0; i < bays; i++) {
    const x0 = (s.L * i) / bays, x1 = (s.L * (i + 1)) / bays, q = s.F.p((x0 + x1) / 2, 0, -0.5), g = k.world.heightAt(q[0], q[2]);
    glass(k, s, x0 + 0.15, x1 - 0.15, g + 0.15, y2 - 1.1, { col: "#38505c", frame: "#eceeee", step: 1.5 });
    slab(k.g.plain.setCol("#eceeee"), s.F, x0 - 0.14, x0 + 0.14, g - 0.8, y2 - 0.2, 0.6);
    for (const t of [0.33, 0.66]) slab(k.g.plain.setCol("#dfe3e4"), s.F, x0, x1, g + (y2 - g) * t, g + (y2 - g) * t + 0.14, 0.4);
  }
  // the skylight strip just inside the curve
  const arc = p.slice(9, 17), inn = (q: XZ, d: number): XZ => { const l = Math.hypot(-62 - q[0], -890 - q[1]); return [q[0] + ((-62 - q[0]) / l) * d, q[1] + ((-890 - q[1]) / l) * d]; };
  for (let i = 0; i + 1 < arc.length; i++) {
    const a = inn(arc[i], 0.8), c = inn(arc[i + 1], 0.8), e = inn(arc[i + 1], 3.6), f = inn(arc[i], 3.6);
    k.g.seam.setCol("#8fb6ba").quadOut([a[0], y2 + 0.2, a[1]], [c[0], y2 + 0.2, c[1]], [e[0], y2 + 1.3, e[1]], [f[0], y2 + 1.3, f[1]], -0.2, 1, 0);
    k.g.plain.setCol(WH).quadOut([f[0], y2, f[1]], [e[0], y2, e[1]], [e[0], y2 + 1.3, e[1]], [f[0], y2 + 1.3, f[1]], 1, 0, 0);
    k.g.plain.setCol(WH).quadOut([arc[i][0], y2, arc[i][1]], [arc[i + 1][0], y2, arc[i + 1][1]], [arc[i + 1][0], y2 + 2, arc[i + 1][1]], [arc[i][0], y2 + 2, arc[i][1]], -1, 0, 0);
    k.g.plain.quadOut([a[0], y2, a[1]], [c[0], y2, c[1]], [arc[i + 1][0], y2 + 2, arc[i + 1][1]], [arc[i][0], y2 + 2, arc[i][1]], 1, 0.3, 0);
  }
  // the low white wing toward Hazel Drive, curved on one side
  const L = positive([p[0], p[1], p[2], p[3], p[26], ...p.slice(27)]), gl = groundRange(k.world, L), y3 = Math.max(lo + 7.6, gl.hi + 4.6);
  mass(k, L, gl.lo - 1.5, y3, "plain", WH);
  massCol(k, L, gl.lo - 1.5, y3);
  flat(k, L, y3, 0.4, "#f6f4ee", "#cfc8ba", "plain");
  for (const w of sides(L)) {
    const q = w.F.p(w.L / 2, 0, -0.6), g = k.world.heightAt(q[0], q[2]);
    if (w.L < 7 || doorAt(q[0], q[2], 4)) continue;
    for (const t of [0.25, 0.75]) win(k, w.F, w.L * t, g + 1.4, 0.8, 2.4, { frame: "#4a5158" });
  }
  const f = sideAt(M, -65.5, -958.3);
  nameAt(k, f.F, "CLEVELAND INSTITUTE OF MUSIC", f.L / 2, top - 0.45, -1.58, 13, 0.75, "#4a4640", WH, false, 0.75);
}

/** The flat-roofed front porch of Bellflower House, mapped as a building of its own: roof on posts. */
export function frontPorch(k: Kit, b: Building) {
  const O = positive(b.poly), { hi } = groundRange(k.world, O), y = hi + 3;
  course(k, O, y, y + 0.45, 0.05, "#ddd6c8", "plain");
  cap(k.g.plain.setCol("#cfc8ba"), O, undefined, y, false);
  cap(k.g.roofFlat.setCol("#8c8984"), O, undefined, y + 0.44);
  walls(k.g.plain.setCol("#ddd6c8"), O, y, y + 0.45, 0, null);
  const In = offset(O, -0.8);
  for (const q of [[241.5, -869.4], [244.9, -871.8], [248.8, -875.6]]) {
    const p = In.reduce((a, c) => (Math.hypot(c[0] - q[0], c[1] - q[1]) < Math.hypot(a[0] - q[0], a[1] - q[1]) ? c : a));
    post(k, new Frame(p[0], 0, p[1], 0.78), 0, 0, k.world.heightAt(p[0], p[1]) - 0.4, y, 0.28, "#ddd6c8");
    massCol(k, [[p[0] - 0.2, p[1] - 0.2], [p[0] + 0.2, p[1] - 0.2], [p[0] + 0.2, p[1] + 0.2], [p[0] - 0.2, p[1] + 0.2]], hi - 2, y);
  }
}
