// Nord Hall (w108445963), from photographs (memory/cwru-buildings-quad.md): four storeys on the quad, red brick over a
// banded buff base with a fat rounded stone cornice; a gabled concrete gateway with a glass vestibule on the quad; on
// the south the tall curved atrium window opening on a flat terrace with white pipe railings, over a buff service
// storey facing MLK; a buff stair tower with a glass lantern and the "2095" door at MLK level.
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import type { Frame, V3 } from "./buildings-geo";
import { cap, walls, type Kit } from "./buildings-kit";
import { polyColliders, positive } from "./buildings-shape";
import { landmarkDoor } from "./interiors-doors";
import { colStrip, fit } from "./landmarks-kit";
import { bare, doorLight, edgeNear, glassFront, letters, pane, paneSide, panel, profile, quadGlass, railing, sameEdge, wallAt, win, type Hole } from "./landmarks-quad-kit";

const RED = "#e0907c", BUFF = "#e8dccb", STONE = "#e9ddc6", GROOVE = "#8d6656", WHITE = "#eceeea", MAROON = "#7d2b27";

/** The walkable terrace on the Olin side (world x/z), level with the quad. */
export const NORD_DECK = 2.94;

export function nord(k: Kit, b: Building) {
  const f = fit(k, b), W = k.world;
  const gr = k.g.midcentury, gb = k.g.buff;
  const at = (F: Frame, x: number, z: number) => { const p = F.p(x, 0, z); return W.heightAt(p[0], p[2]); };
  const solid = (ring: XZ[], y0: number, y1: number, cell = 0.6) => { for (const c of polyColliders(ring, undefined, y0, y1, cell)) k.colliders.push(c); };
  const ring = f.outer, edges = ring.map((a, i) => wallAt(a, ring[(i + 1) % ring.length]));
  const quad = edgeNear(ring, [22.8, 144.4], [44, 170.4]);
  const olin = edgeNear(ring, [44, 170.4], [25.9, 184.5]);
  const party = edgeNear(ring, [17.3, 142.1], [-7.5, 162]); // shared with Sears
  const tower = [edgeNear(ring, [4, 179.7], [-1.3, 183.8]), edgeNear(ring, [-1.3, 183.8], [-5.4, 178.5]), edgeNear(ring, [-5.4, 178.5], [0.3, 174])];
  const curve = [edgeNear(ring, [22.9, 180.5], [19.3, 181.7]), edgeNear(ring, [19.3, 181.7], [16.6, 181.8]), edgeNear(ring, [16.6, 181.8], [13.9, 181.1]), edgeNear(ring, [13.9, 181.1], [11.9, 179.5])];
  const q = at(quad.F, quad.L - 12.6, -3) + 0.03; // quad-level floor
  const base = f.lo - 0.6, S = 3.95, yC = q + 4.0, top = q + S * 4; // yC: top of the buff base
  const rowY = (r: number) => q + S * r + 1.15; // sill of storey r
  const deck = NORD_DECK;
  solid(ring, f.lo - 1, top + 0.6);

  // ---------------------------------------------------------------- walls
  for (const w of edges) {
    if (w.L < 0.3 || tower.some((t) => sameEdge(w, t)) || curve.some((t) => sameEdge(w, t))) continue;
    const low: Hole[] = [], up: Hole[] = [];
    const style = new Map<Hole, { cols: number; rows: number; col: string }>();
    const add = (l: Hole[], x0: number, x1: number, y0: number, y1: number, cols = 1, rows = 2, col = "#2f3a3c") => {
      const h = { x0, x1, y0, y1 };
      l.push(h);
      style.set(h, { cols, rows, col });
    };
    if (sameEdge(w, quad)) {
      const D = (d0: number, d1: number) => [w.L - d1, w.L - d0] as const; // metres from the corner by Olin
      for (const [d0, d1, n] of [[1.7, 6.6, 4], [8.1, 9.3, 1], [16.2, 17.6, 1], [20.0, 24.2, 3], [27.2, 31.5, 3]]) add(low, ...D(d0, d1), q + 0.95, q + 2.85, n, 1, MAROON);
      for (const d of [5.2, 8.6, 17.5, 22, 26.5, 30.5]) add(up, ...D(d, d + 0.95), q + S + 0.7, q + S + 2.7, 1, 1);
      for (const r of [2, 3]) for (let x = 1.4; x + 1.5 < w.L - (r === 2 ? 5.4 : 1.0); x += 2.58) add(up, x, x + 1.45, rowY(r) - 0.1, rowY(r) + 1.75);
      add(up, ...D(0.9, 4.6), rowY(2) - 0.35, rowY(2) + 2.0, 6, 1, "#d9d6cb"); // corner ribbon
    } else if (sameEdge(w, olin)) {
      add(low, 1.6, 6.6, q + 0.95, q + 2.85, 4, 1, MAROON);
      add(low, 8.6, 12.0, q + 0.95, q + 2.85, 3, 1, MAROON);
      add(low, 13.1, 14.2, q + 0.05, q + 2.35, 1, 1, MAROON);
      add(up, 15.6, 17.0, q + S + 0.5, q + S + 2.4, 1, 1, MAROON);
      add(up, 0.9, 4.6, rowY(2) - 0.35, rowY(2) + 2.0, 6, 1, "#d9d6cb");
      for (const x of [6.4, 9.2, 18.6]) add(up, x, x + 1.45, rowY(2) - 0.1, rowY(2) + 1.75);
      for (const x of [1.3, 3.9, 6.5, 9.1, 11.7, 15.6, 18.6]) add(up, x, x + 1.45, rowY(3) - 0.1, rowY(3) + 1.75);
    } else if (w.L > 3 && !sameEdge(w, party)) {
      // MLK and court sides: a grid of square windows upstairs, small dark ones in the buff storeys below
      const n = Math.max(1, Math.floor((w.L - 1.2) / 2.7)), gap = w.L / n;
      const onDeck = w.a[0] > 7 && w.b[0] > 7 && w.a[1] > 178 && w.b[1] > 178;
      const grade = onDeck ? deck : Math.max(at(w.F, 0.3, -0.6), at(w.F, w.L - 0.3, -0.6));
      for (let m = 0; m < n; m++) {
        const c = gap * (m + 0.5);
        for (const r of [1, 2, 3]) add(up, c - 0.72, c + 0.72, rowY(r), rowY(r) + 1.7);
        for (const y of [q - 6.2, q - 2.8, q + 1.0]) if (y > grade + 0.8) add(low, c - 0.6, c + 0.6, y, y + 1.4, 1, 1, m % 3 === 2 ? MAROON : "#2c3335");
      }
    }
    panel(gb.setCol(BUFF), w.F, 0, w.L, base, yC, 0, low, 0.24);
    panel(gr.setCol(RED), w.F, 0, w.L, yC, top, 0, up, 0.2);
    for (const h of low) win(k, w.F, h, 0, { ...style.get(h)!, frame: style.get(h)!.col, depth: 0.22, t: style.get(h)!.col === MAROON ? 0.12 : 0.07 });
    for (const h of up) win(k, w.F, h, 0, { ...style.get(h)!, frame: style.get(h)!.col, depth: 0.18, sill: "#b9745f" });

    // banded base: thin red-brown courses between the buff ones
    const g0 = Math.max(Math.min(at(w.F, 0.2, -0.4), at(w.F, w.L - 0.2, -0.4)), q - 4.2);
    for (let y = yC - 0.95; y > g0 + 0.5; y -= 0.46) {
      let x = 0;
      const cuts = low.filter((h) => h.y0 < y + 0.07 && h.y1 > y).sort((a, c) => a.x0 - c.x0);
      for (const h of [...cuts, { x0: w.L, x1: w.L }]) {
        if (h.x0 - x > 0.1) w.F.box(gb.setCol(GROOVE), (x + h.x0) / 2, y, -0.005, h.x0 - x, 0.08, 0.03);
        x = h.x1;
      }
    }
    // fat rounded stone cornice on the base, square stone course under it
    if (w.L > 1) {
      const pr: [number, number][] = [[0, 0]];
      for (let a = 0; a <= 8; a++) pr.push([0.27 - Math.cos((Math.PI * a) / 8) * 0.27, 0.06 + Math.sin((Math.PI * a) / 8) * 0.26]);
      pr.push([0.54, 0]);
      profile(k.g.ashlar.setCol(STONE), w.F, -0.2, w.L + 0.2, yC - 0.3, 0, pr, false);
      w.F.box(k.g.ashlar.setCol(STONE, 0.95), w.L / 2, yC - 0.6, -0.04, w.L, 0.22, 0.08);
    }
    // brick course lines with pale stone studs on the window grid
    if (w.L > 6)
      for (const y of [q + S * 2 + 0.25, q + S * 3 + 0.25, q + S * 4 - 0.9]) {
        w.F.box(gr.setCol("#a35a4a"), w.L / 2, y + 0.08, -0.006, w.L, 0.05, 0.012);
        for (let x = 0.75; x < w.L; x += 2.58) w.F.box(k.g.ashlar.setCol("#e6cdb6"), x, y, -0.02, 0.2, 0.2, 0.05);
      }
  }
  // round red column at the third-floor corner ribbon
  const cyl = new THREE.CylinderGeometry(0.42, 0.42, 2.9, 14);
  k.g.plain.setCol("#8e3a30").add(cyl, new THREE.Matrix4().makeTranslation(quad.b[0] - 0.05, rowY(2) + 1.05, quad.b[1] - 0.02));
  cyl.dispose();

  // ---------------------------------------------------------------- roof: deep cream eave, flat roof, louvred penthouse
  {
    const pr: [number, number][] = [[0, 0], [0.1, 0.75], [0.16, 0.95], [0.42, 1.0], [0.55, 0.95], [0.55, 0]];
    for (const w of edges) if (w.L > 0.3 && !tower.some((t) => sameEdge(w, t))) profile(k.g.ashlar.setCol("#efe6cf"), w.F, -0.35, w.L + 0.35, top, 0, pr);
    const body = ring.filter((p) => p !== tower[0].b && p !== tower[1].b && p !== tower[1].a && p !== tower[2].a);
    cap(k.g.roofFlat.setCol("#cfccc3"), body, undefined, top + 0.55);
    const pt = positive((b.parts?.[0]?.poly ?? []) as XZ[]);
    if (pt.length > 2) {
      walls(k.g.seam.setCol("#c9cdd0"), pt, top, top + 3.2, 0, null);
      cap(k.g.roofFlat.setCol("#b9bcbe"), pt, undefined, top + 3.2);
      for (let i = 0; i < pt.length; i++) {
        const w = wallAt(pt[i], pt[(i + 1) % pt.length]);
        for (let y = top + 1; y < top + 3; y += 0.4) w.F.box(k.g.plain.setCol("#9da3a7"), w.L / 2, y, -0.03, w.L - 0.6, 0.12, 0.1);
      }
    }
  }

  portal(k, b, quad.F, quad.L - 12.6, q, (x, z) => at(quad.F, x, z));

  // ---------------------------------------------------------------- curved atrium window over the terrace
  for (const c of curve) {
    const F = c.F, cols = Math.max(1, Math.round(c.L / 1.5)), w = c.L / cols, rows = 4, rh = (top - deck - 0.6) / rows;
    panel(gb.setCol(BUFF), F, 0, c.L, base, deck + 0.05, 0, [], 0);
    for (let r = 0; r < rows; r++) {
      const y0 = deck + 0.05 + r * rh;
      k.g.dark.setCol(r === 0 ? "#51646c" : "#5f7480").quadOut(F.p(0, y0, 0.1), F.p(c.L, y0, 0.1), F.p(c.L, y0 + rh, 0.1), F.p(0, y0 + rh, 0.1), -F.s, 0, -F.c);
      for (let j = 0; j < 2; j++) F.box(k.g.plain.setCol("#e4e6e4"), c.L / 2, y0 + (rh * j) / 2, 0, c.L, 0.07, 0.12);
    }
    for (let m = 0; m <= cols; m++) F.box(k.g.plain.setCol("#e4e6e4"), w * m, deck, 0, 0.1, top - deck, 0.16);
    F.box(k.g.ashlar.setCol("#efe6cf"), c.L / 2, top - 0.55, 0.02, c.L + 0.3, 0.6, 0.2);
    pane(k, F, 0, c.L, deck, top - 0.6, -0.04);
  }
  const mid = curve[1];
  glassFront(k, mid.F, mid.L / 2 - 0.95, deck, 2.3, -0.12, [{ kind: "d", w: 0.95 }, { kind: "d", w: 0.95 }], WHITE, 0.09, k.g.plain);
  doorLight(k, mid.F, mid.L / 2, deck + 2.6, -0.5, 2.6);

  // ---------------------------------------------------------------- terrace: a flat deck off the quad walk
  {
    const A: XZ = [7.4, 183.1], B: XZ = [15.6, 192.4], C: XZ = [20.2, 188.4], D: XZ = [23.3, 191.1], E: XZ = [30.6, 184.9], G: XZ = [28.2, 182.75];
    const idx = (p: XZ) => ring.reduce((bi, v, i) => (Math.hypot(v[0] - p[0], v[1] - p[1]) < Math.hypot(ring[bi][0] - p[0], ring[bi][1] - p[1]) ? i : bi), 0);
    const iH = idx([25.9, 184.5]), iA = idx(A), n = ring.length;
    const way = (st: number) => { const o: XZ[] = []; for (let i = iH, c = 0; c <= n; c++, i = (i + st + n) % n) { o.push(ring[i]); if (i === iA) break; } return o; };
    const w1 = way(1), w2 = way(-1), along = w1.length < w2.length ? w1 : w2; // the building side, Olin corner -> MLK corner
    const poly = positive([...along, B, C, D, E, G]);
    cap(k.g.roofFlat.setCol("#d8cdbb"), poly, undefined, deck);
    solid(poly, f.lo - 1, deck, 0.4);
    let cx = 0, cz = 0;
    for (const p of poly) (cx += p[0] / poly.length), (cz += p[1] / poly.length);
    const inward = (w: { F: Frame; L: number }) => { const a = w.F.p(w.L / 2, 0, -1), c = w.F.p(w.L / 2, 0, 1); return Math.hypot(a[0] - cx, a[2] - cz) < Math.hypot(c[0] - cx, c[2] - cz) ? -1 : 1; };
    // paving joints
    for (let t = 1; t < 7; t++) {
      const p0: XZ = [A[0] + ((B[0] - A[0]) * t) / 7, A[1] + ((B[1] - A[1]) * t) / 7], w = wallAt(p0, [p0[0] + 0.756, p0[1] - 0.655]);
      w.F.box(k.g.plain.setCol("#a89f90"), 3.2, deck - 0.02, 0, 5.4, 0.026, 0.03);
    }
    // retaining wall: buff block with the same bands, stone coping, railing, small dark windows toward MLK
    for (const [p, r] of [[A, B], [B, C], [C, D], [D, E]] as [XZ, XZ][]) {
      let w = wallAt(p, r);
      if (inward(w) < 0) w = wallAt(r, p);
      const holes: Hole[] = p === A ? [2.2, 5.2, 8.6].map((x) => ({ x0: x, x1: x + 1.3, y0: deck - 3.2, y1: deck - 1.8 })) : [];
      panel(gb.setCol(BUFF), w.F, 0, w.L, f.lo - 0.6, deck, 0, holes, 0.2);
      for (const h of holes) win(k, w.F, h, 0, { frame: "#5b2a26", depth: 0.16 });
      const gy = Math.min(at(w.F, 0, -0.5), at(w.F, w.L, -0.5));
      for (let y = deck - 0.75; y > Math.max(gy + 0.3, deck - 6); y -= 0.46) if (!holes.length || y > deck - 1.75) w.F.box(gb.setCol(GROOVE), w.L / 2, y, -0.005, w.L, 0.08, 0.03);
      w.F.box(k.g.ashlar.setCol(STONE), w.L / 2, deck - 0.2, 0.05, w.L + 0.2, 0.34, 0.42);
      railing(k, w.a, w.b, deck + 0.14, "#eef0ef", 1.0, 4);
    }
    // low planter and hedge along the MLK edge, inside the railing
    const pw = wallAt(A, B), s = inward(pw);
    pw.F.box(k.g.ashlar.setCol(STONE), pw.L / 2 + 0.9, deck, s * 1.0, pw.L - 3.2, 0.42, 1.2);
    pw.F.box(k.g.plain.setCol("#55703c"), pw.L / 2 + 0.9, deck + 0.4, s * 1.0, pw.L - 3.5, 0.5, 0.8);
    colStrip(k, pw.F, pw.L / 2 + 0.9, s * 1.0, pw.L - 3.2, 1.2, deck, deck + 0.8);
  }

  stairTower(k, tower.map((t) => ({ a: t.a, b: t.b })), deck + 0.1, f.lo, (x, z) => W.heightAt(x, z));
}

// Concrete gateway with a gabled opening, and the glass gabled vestibule between it and the wall.
function portal(k: Kit, b: Building, F: Frame, x: number, q: number, ground: (x: number, z: number) => number) {
  const w2 = 2.3, z1 = -2.0, z2 = -2.75, hJ = 2.75, hA = 3.55, hT = 4.6;
  const con = k.g.concrete, MULL = "#e6e4de";
  const poly = (pts: [number, number][], z: number, s: number) => {
    for (let i = 1; i + 1 < pts.length; i++) {
      const [p, r, t] = [pts[0], pts[i], pts[i + 1]];
      con.triOut(F.p(x + p[0], q + p[1], z), F.p(x + r[0], q + r[1], z), F.p(x + t[0], q + t[1], z), -F.s * s, 0, -F.c * s, [p[0], p[1], r[0], r[1], t[0], t[1]]);
    }
  };
  bare(con.setCol("#b9b4a9"), () => {
    for (const [z, s] of [[z2, 1], [z1, -1]] as const)
      for (const m of [-1, 1]) {
        poly([[m * w2, -0.4], [m * 1.5, -0.4], [m * 1.5, hJ], [m * w2, hJ]], z, s);
        poly([[m * w2, hJ], [m * 1.5, hJ], [0, hA], [0, hT], [m * w2, hT]], z, s);
      }
    for (const m of [-1, 1]) {
      con.quadOut(F.p(x + m * w2, q - 0.4, z1), F.p(x + m * w2, q - 0.4, z2), F.p(x + m * w2, q + hT, z2), F.p(x + m * w2, q + hT, z1), F.c * m, 0, -F.s * m);
      con.quadOut(F.p(x + m * 1.5, q - 0.4, z1), F.p(x + m * 1.5, q - 0.4, z2), F.p(x + m * 1.5, q + hJ, z2), F.p(x + m * 1.5, q + hJ, z1), -F.c * m, 0, F.s * m);
      con.quadOut(F.p(x + m * 1.5, q + hJ, z1), F.p(x + m * 1.5, q + hJ, z2), F.p(x, q + hA, z2), F.p(x, q + hA, z1), 0, -1, 0);
    }
    con.quadOut(F.p(x - w2, q + hT, z1), F.p(x + w2, q + hT, z1), F.p(x + w2, q + hT, z2), F.p(x - w2, q + hT, z2), 0, 1, 0);
  });
  // white-framed doors in the gateway, lettered glass gable over them
  const zd = -2.2, four = (w: number) => [0, 1, 2, 3].map(() => ({ kind: "d" as const, w }));
  glassFront(k, F, x - 1.47, q, 2.3, zd, four(0.735), MULL, 0.08, k.g.plain);
  quadGlass(k).triOut(F.p(x - 1.5, q + hJ, zd), F.p(x + 1.5, q + hJ, zd), F.p(x, q + hA, zd), -F.s, 0, -F.c);
  pane(k, F, x - 1.5, x + 1.5, q + 2.3, q + hJ, zd);
  F.box(k.g.plain.setCol(MULL), x, q + hJ - 0.04, zd, 3.0, 0.08, 0.1);
  letters(k, F, "NORD HALL", x, q + 2.87, zd - 0.02, 0.2, "#f3f3ef", "plain", 0.16, 0.02);
  letters(k, F, "CASE SCHOOL OF ENGINEERING", x, q + 2.47, zd - 0.02, 0.1, "#f3f3ef", "plain", 0.17, 0.02);
  // glass vestibule: sides, gabled glass roof, white mullions, dark doorway into the building
  const gx = 1.95, ge = 2.6, ga = 3.9;
  for (const m of [-1, 1]) {
    paneSide(k, F, x + m * gx, z1, 0, q, q + ge);
    quadGlass(k).quadOut(F.p(x + m * gx, q + ge, z1), F.p(x + m * gx, q + ge, 0), F.p(x, q + ga, 0), F.p(x, q + ga, z1), 0, 1, 0);
    for (const z of [z1 + 0.05, z1 / 2, -0.05]) F.box(k.g.plain.setCol(MULL), x + m * gx, q, z, 0.07, ge, 0.07);
    F.box(k.g.plain.setCol(MULL), x + m * gx, q + ge - 0.04, z1 / 2, 0.08, 0.08, -z1);
  }
  F.box(k.g.plain.setCol(MULL), x, q + ga - 0.05, z1 / 2, 0.08, 0.08, -z1);
  F.box(k.g.plain.setCol("#a9a196"), x, q - 0.505, z1 / 2 - 0.4, 4.4, 0.5, 2.8); // floor slab
  F.box(k.g.plain.setCol("#2c2420"), x, q, -0.04, 3.2, 2.6, 0.06);
  F.box(k.g.dark.setCol("#fff0d2"), x, q + 2.5, -0.6, 2.0, 0.06, 0.4);
  glassFront(k, F, x - 1.5, q, 2.4, -0.12, four(0.75), "#d9d7d0", 0.08, k.g.plain);
  for (const m of [-1, 1]) colStrip(k, F, x + m * 1.9, z1 / 2 - 0.4, 0.8, 2.7, q - 0.5, q + hT);
  colStrip(k, F, x, -1.1, 3.2, 2.0, q - 0.5, q + hT);
  // white concrete benches either side of the walk
  for (const [bx, bz, bw] of [[x - 4.0, -4.6, 3.2], [x + 3.2, -5.6, 1.9]] as const) {
    const y = ground(bx, bz);
    F.box(k.g.plain.setCol("#dcd9d0"), bx, y - 0.3, bz, 1.0, 0.95, bw);
    colStrip(k, F, bx, bz, 1.0, bw, y - 0.3, y + 0.65);
  }
  doorLight(k, F, x, q + 2.4, -3.1);
  landmarkDoor(k, F, b, x, zd, q);
}

// Stair tower on the MLK side: buff brick, a slit window, glass lantern with a pyramid roof, gabled door.
function stairTower(k: Kit, sides: { a: XZ; b: XZ }[], yb: number, lo: number, ground: (x: number, z: number) => number) {
  const gb = k.g.buff;
  const face = wallAt(sides[1].a, sides[1].b), F = face.F, w = face.L;
  const fp = F.p(w / 2, 0, -1.5), g0 = ground(fp[0], fp[2]) + 0.05;
  const slit: Hole = { x0: w / 2 - 0.22, x1: w / 2 + 0.22, y0: g0 + 3.5, y1: yb - 0.3 };
  const door: Hole = { x0: w / 2 - 1.25, x1: w / 2 + 1.25, y0: g0, y1: g0 + 2.35 };
  for (const s of sides) {
    const t = wallAt(s.a, s.b);
    panel(gb.setCol(BUFF), t.F, 0, t.L, lo - 0.6, yb, 0, s === sides[1] ? [slit, door] : [], 0.2);
  }
  win(k, F, slit, 0, { rows: 8, frame: "#c9ccc9", depth: 0.16 });
  const rg = positive([sides[0].a, sides[0].b, sides[1].b, sides[2].b].map((p) => [p[0], p[1]] as XZ));
  cap(k.g.plain.setCol("#4a545a"), rg, undefined, yb);
  for (const c of polyColliders(rg, undefined, lo - 1, yb + 3.2, 0.6)) k.colliders.push(c);
  let mx = 0, mz = 0;
  for (const p of rg) (mx += p[0] / 4), (mz += p[1] / 4);
  const apex: V3 = [mx, yb + 4.7, mz], n = 8;
  for (let i = 0; i < 4; i++) {
    const s = wallAt(rg[i], rg[(i + 1) % 4]), o: V3 = [-s.F.s, 0, -s.F.c], X = (m: number) => 0.1 + ((s.L - 0.2) * m) / n;
    k.g.dark.setCol("#3a4a54").quadOut(s.F.p(0.1, yb, 0.1), s.F.p(s.L - 0.1, yb, 0.1), s.F.p(s.L - 0.1, yb + 3, 0.1), s.F.p(0.1, yb + 3, 0.1), o[0], 0, o[2]);
    k.g.dark.setCol("#465963").triOut(s.F.p(0.1, yb + 3, 0.1), s.F.p(s.L - 0.1, yb + 3, 0.1), apex, o[0], 1, o[2]);
    for (let m = 0; m <= n; m++) s.F.box(k.g.plain.setCol(WHITE), X(m), yb, 0.06, 0.07, 3, 0.1);
    for (const y of [yb, yb + 2.1, yb + 2.95]) s.F.box(k.g.plain.setCol(WHITE), s.L / 2, y, 0.06, s.L, 0.09, 0.12);
    for (let m = 0; m <= n; m += 2) {
      const p = s.F.p(X(m), yb + 3, 0.1);
      const dir = new THREE.Vector3(apex[0] - p[0], apex[1] - p[1], apex[2] - p[2]), l = dir.length();
      const rib = new THREE.BoxGeometry(0.07, l, 0.07);
      k.g.plain.setCol(WHITE).add(rib, new THREE.Matrix4().compose(new THREE.Vector3((apex[0] + p[0]) / 2, (apex[1] + p[1]) / 2 + 0.04, (apex[2] + p[2]) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(1, 1, 1)));
      rib.dispose();
    }
  }
  // the door at MLK level: glass, a dark lettered gable, globe lamps
  F.box(k.g.dark.setCol("#2b3238"), w / 2, g0, 0.24, 2.5, 2.35, 0.06);
  glassFront(k, F, w / 2 - 1.22, g0, 2.3, 0.06, [{ kind: "g", w: 0.5 }, { kind: "d", w: 0.72 }, { kind: "d", w: 0.72 }, { kind: "g", w: 0.5 }], WHITE, 0.08, k.g.plain);
  k.g.plain.setCol("#22282d").triOut(F.p(w / 2 - 1.5, g0 + 2.35, -0.06), F.p(w / 2 + 1.5, g0 + 2.35, -0.06), F.p(w / 2, g0 + 3.15, -0.06), -F.s, 0, -F.c);
  F.box(k.g.plain.setCol("#22282d"), w / 2, g0 + 2.28, -0.03, 3.0, 0.1, 0.1);
  letters(k, F, "NORD HALL", w / 2, g0 + 2.55, -0.06, 0.17, "#f4f4f0", "plain", 0.16, 0.03);
  letters(k, F, "CASE SCHOOL OF ENGINEERING", w / 2, g0 + 2.42, -0.06, 0.07, "#f4f4f0", "plain", 0.17, 0.02);
  for (const m of [-1, 1]) {
    const globe = new THREE.SphereGeometry(0.16, 10, 8), p = F.p(w / 2 + m * 1.85, g0 + 2.1, -0.2);
    k.g.dark.setCol("#fff4dc").add(globe, new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]));
    globe.dispose();
    doorLight(k, F, w / 2 + m * 1.85, g0 + 2.1, -0.3, 1.6);
  }
}
