// Case Quad hero exteriors, from photographs (sources and confidence: memory/cwru-buildings-quad.md).
//   Strosacker Auditorium (w108526427): tan-brown brick box, a projecting centre bay of toothed brick ribs over a grey
//     granite base, a glass vestibule under a stainless bullnose canopy on the quad (SW) side.
import type { Building, XZ } from "./contracts";
import { cap, walls, type Kit } from "./buildings-kit";
import { polyColliders, positive } from "./buildings-shape";
import type { Frame, V3 } from "./buildings-geo";
import { landmarkDoor } from "./interiors-doors";
import { colStrip, fit } from "./landmarks-kit";
import { adelbertHall } from "./landmarks-quad-adelbert";
import { amasaChapel } from "./landmarks-quad-amasa";
import { nord } from "./landmarks-quad-nord";
import { susi } from "./landmarks-quad-susi";
import { bare, doorLight, edgeNear, flatTop, glassFront, letters, pane, paneSide, panel, profile, sameEdge, wallAt, wallRing, win, type Hole } from "./landmarks-quad-kit";

/** Builds b if it is one of the hand-built quad exteriors. */
export function buildQuadLandmark(k: Kit, b: Building): boolean {
  if (b.id === "w108526427") return strosacker(k, b), true;
  if (b.id === "w108445963") return nord(k, b), true;
  if (b.id === "r16162840") return adelbertHall(k, b), true;
  if (b.id === "w108445644") return amasaChapel(k, b), true;
  if (b.id === "w1563671790") return susi(k, b), true;
  return false;
}

// ------------------------------------------------------------------------------------------------
// Strosacker Auditorium (1958; lobby front rebuilt 2017-19)
// ------------------------------------------------------------------------------------------------
function strosacker(k: Kit, b: Building) {
  const f = fit(k, b), W = k.world;
  const gAt = (F: Frame, x: number, z: number) => { const p = F.p(x, 0, z); return W.heightAt(p[0], p[2]); };
  const solid = (ring: XZ[], y0: number, y1: number) => { for (const c of polyColliders(ring, undefined, y0, y1, 0.6)) k.colliders.push(c); };
  const base = f.lo - 0.5, topB = f.lo + 11.7, topA = f.lo + 15.4;
  const BR = "#d2aa8e", g = k.g.buff; // golden-brown brick
  const brick = { g, col: BR };
  const front = edgeNear(f.outer, [58.2, 94.9], [42.6, 80]); // the quad side
  const wing = edgeNear(f.outer, [44.7, 77.7], [28.7, 62.2]); // three-storey lobby wing toward Rockefeller
  const dock = edgeNear(f.outer, [78.6, 74], [50.2, 46.9]); // the lane behind

  // --- blank brick body
  for (let i = 0; i < f.outer.length; i++) {
    const w = wallAt(f.outer[i], f.outer[(i + 1) % f.outer.length]);
    if (sameEdge(w, front) || sameEdge(w, wing) || sameEdge(w, dock)) continue;
    panel(g.setCol(BR), w.F, 0, w.L, base, topB, 0, [], 0);
  }
  flatTop(k, f.outer, topB, 0.5, "#8f8b84", brick, "#cfccc4");
  solid(f.outer, f.lo - 1, topB + 0.4);

  // --- the high stage/balcony block behind the quad front
  const hi = positive((b.parts?.[0]?.poly ?? f.outer) as XZ[]);
  wallRing(g.setCol(BR), hi, topB - 0.1, topA);
  flatTop(k, hi, topA, 0.45, "#8f8b84", brick, "#dfdcd4");
  solid(hi, topB, topA);
  // --- ribbed-metal mechanical penthouse over the wing side
  const pent = b.parts?.[1] && positive(b.parts[1].poly as XZ[]);
  if (pent) {
    walls(k.g.seam.setCol("#cfd3d2"), pent, topB - 0.1, topA - 0.4, 0, null);
    cap(k.g.roofFlat.setCol("#c9ccca"), pent, undefined, topA - 0.4);
    solid(pent, topB, topA - 0.4);
  }

  // --- quad front: flat brick flanks, ribbed bay standing 45 cm proud
  const { F, L } = front;
  const c0 = 4.4, c1 = L - 4.4, cx = (c0 + c1) / 2, proud = 0.45;
  const fl = Math.max(...[-2.6, 0, 2.6].flatMap((x) => [-1.2, 0.5, 2.5].map((z) => gAt(F, cx + x, z)))) + 0.04; // lobby floor, flush with the pavement
  const gTop = fl + 3.85, bayTop = topA + 0.45; // top of the granite, top of the brick bay
  panel(g.setCol(BR), F, 0, c0, base, topA, -0.1, [], 0);
  panel(g.setCol(BR), F, c1, L, base, topA, -0.1, [], 0);
  panel(g.setCol(BR), F, c0, c1, gTop, bayTop, -proud, [], 0);
  bare(g, () => {
    for (const [x, s] of [[c0, -1], [c1, 1]] as const) g.quadOut(F.p(x, base, 0), F.p(x, base, -proud), F.p(x, bayTop, -proud), F.p(x, bayTop, 0), F.c * s, 0, -F.s * s, [0, base, proud, base, proud, topA, 0, topA]);
  });
  // toothed ribs: a narrow red brick fin with every other course stepping out
  const nR = 11, sp = (c1 - c0 - 1.0) / (nR - 1);
  for (let i = 0; i < nR; i++) {
    const x = c0 + 0.5 + sp * i;
    F.box(g.setCol("#b0644c"), x, gTop, -proud - 0.07, 0.16, topA + 0.3 - gTop, 0.14);
    g.setCol("#9c5440");
    for (let y = gTop + 0.05; y < topA + 0.2; y += 0.34) F.box(g, x, y, -proud - 0.1, 0.3, 0.16, 0.2);
  }
  // ribbed sheet-metal screen along the top of the bay
  F.box(k.g.seam.setCol("#dfe2e0"), cx, topA + 0.3, 0.6, c1 - c0 - 0.4, 1.25, 1.6);
  for (let x = c0 + 0.4; x < c1 - 0.2; x += 0.42) F.box(k.g.plain.setCol("#c9cccb"), x, topA + 0.3, -0.24, 0.07, 1.25, 0.08);
  F.box(k.g.plain.setCol("#b9b6ae"), cx, bayTop - 0.05, -proud + 0.1, c1 - c0, 0.12, 0.5);

  // granite base course with the lobby opening
  const vx0 = cx - 3.15, vx1 = cx + 3.15, vh = 2.55, gz = -proud - 0.08;
  const gran = k.g.roofFlat.setCol("#8d8f93"); // the gravel texture reads as speckled granite
  const gq = (x0: number, x1: number, y0: number, y1: number) => gran.quadOut(F.p(x0, y0, gz), F.p(x1, y0, gz), F.p(x1, y1, gz), F.p(x0, y1, gz), -F.s, 0, -F.c, [x0, y0, x1, y0, x1, y1, x0, y1]);
  gq(c0, vx0, base, gTop), gq(vx1, c1, base, gTop), gq(vx0, vx1, fl + vh, gTop);
  for (const [x, s] of [[c0, -1], [c1, 1]] as const) gran.quadOut(F.p(x, base, 0), F.p(x, base, gz), F.p(x, gTop, gz), F.p(x, gTop, 0), F.c * s, 0, -F.s * s);
  F.box(gran, cx, gTop, gz + 0.06, c1 - c0, 0.05, 0.14);
  const jt = k.g.plain.setCol("#6d5f58"); // rust-coloured panel joints
  for (const y of [fl + 1.0, fl + 2.55]) for (const [a, c] of [[c0, vx0], [vx1, c1]]) F.box(jt, (a + c) / 2, y, gz, c - a, 0.012, 0.012);
  for (let x = c0 + 1.55; x < c1; x += 1.9) if (x < vx0 - 0.2 || x > vx1 + 0.2) F.box(jt, x, base, gz, 0.012, gTop - base, 0.012);

  // lobby: terrazzo floor, warm wood back wall, white ceiling with light strips
  const zb = 3.2, za = gz - 0.75; // back wall, vestibule face
  const inQ = (col: string, a: V3, c: V3, d: V3, e: V3, n: V3) => k.g.plain.setCol(col).quadOut(a, c, d, e, n[0], n[1], n[2]);
  inQ("#a8643a", F.p(vx0, fl, zb), F.p(vx1, fl, zb), F.p(vx1, fl + vh, zb), F.p(vx0, fl + vh, zb), [-F.s, 0, -F.c]);
  for (const [x, s] of [[vx0, 1], [vx1, -1]] as const) inQ("#8a5a3c", F.p(x, fl, gz), F.p(x, fl, zb), F.p(x, fl + vh, zb), F.p(x, fl + vh, gz), [F.c * s, 0, -F.s * s]);
  inQ("#b9b2a6", F.p(vx0, fl, za), F.p(vx1, fl, za), F.p(vx1, fl, zb), F.p(vx0, fl, zb), [0, 1, 0]);
  inQ("#e9e6de", F.p(vx0, fl + vh, za), F.p(vx1, fl + vh, za), F.p(vx1, fl + vh, zb), F.p(vx0, fl + vh, zb), [0, -1, 0]);
  for (const x of [-2.1, 0, 2.1]) F.box(k.g.dark.setCol("#fff6e2"), cx + x, fl + vh - 0.06, 0.9, 1.5, 0.05, 0.35);
  for (const x of [-2.2, 2.2]) F.box(k.g.plain.setCol("#4a2d20"), cx + x, fl, zb - 0.05, 1.8, 2.15, 0.08); // auditorium doors
  F.box(k.g.plain.setCol("#d9cdb8"), cx, fl + 1.0, zb - 0.08, 1.4, 1.0, 0.06); // ticket window
  F.box(k.g.plain.setCol("#6b4630"), cx, fl, zb - 0.35, 1.8, 1.0, 0.5); // counter
  F.box(k.g.plain.setCol("#c4bdb0"), cx, fl - 0.505, (gz + za) / 2 - 0.06, vx1 - vx0 + 0.16, 0.5, gz - za + 0.2); // sill slab

  // glass vestibule: corner return, two pairs of doors either side of a fixed bay
  glassFront(k, F, vx0, fl, vh, za, [{ kind: "g", w: 0.35 }, { kind: "d", w: 0.95 }, { kind: "d", w: 0.95 }, { kind: "g", w: 0.9 }, { kind: "g", w: 0.9 }, { kind: "d", w: 0.95 }, { kind: "d", w: 0.95 }, { kind: "g", w: 0.35 }], "#c3c8ca");
  for (const x of [vx0, vx1]) {
    paneSide(k, F, x, za, gz, fl, fl + vh);
    F.box(k.g.steel.setCol("#c3c8ca"), x, fl, (za + gz) / 2, 0.06, 0.1, gz - za);
    F.box(k.g.steel.setCol("#c3c8ca"), x, fl, gz, 0.08, vh, 0.08);
  }
  // stainless bullnose canopy
  const nose: [number, number][] = [[0, -0.1], [0.02, 1.5]];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 8;
    nose.push([0.24 + Math.sin(a) * 0.22, 1.62 + Math.cos(a) * 0.22]);
  }
  nose.push([0.48, 0]);
  profile(k.g.steel.setCol("#cdd2d4"), F, vx0 - 0.95, vx1 + 0.95, fl + vh, gz, nose);
  F.box(k.g.plain.setCol("#efece4"), cx, fl + vh - 0.015, gz - 0.75, vx1 - vx0 + 1.5, 0.03, 1.4);
  for (const x of [-2.1, 0, 2.1]) F.box(k.g.dark.setCol("#fff6e2"), cx + x, fl + vh - 0.03, gz - 1.15, 1.1, 0.03, 0.1);
  // raised metal letters over the canopy
  letters(k, F, "STROSACKER  AUDITORIUM", cx, fl + vh + 0.72, gz, 0.3, "#e3e6e6");

  // poster cases, bronze plaque, door-opener post
  for (const [x, col] of [[vx0 - 1.35, "#b4a27e"], [vx1 + 1.35, "#1d4a44"]] as const) {
    F.box(k.g.steel.setCol("#b9bec1"), x, fl + 0.85, gz - 0.06, 1.05, 1.4, 0.12);
    F.box(k.g.plain.setCol(col), x, fl + 0.95, gz - 0.09, 0.86, 1.2, 0.1);
    F.box(k.g.plain.setCol("#e8e2cf"), x, fl + 1.3, gz - 0.1, 0.5, 0.6, 0.1);
  }
  F.box(k.g.plain.setCol("#4d3026"), vx1 + 2.35, fl + 1.35, gz - 0.02, 0.62, 0.36, 0.06);
  F.box(k.g.steel.setCol("#aeb4b8"), vx1 - 1.2, fl - 0.3, za - 1.3, 0.14, 1.35, 0.14);
  F.box(k.g.plain.setCol("#30343a"), vx1 - 1.2, fl + 1.05, za - 1.3, 0.15, 0.06, 0.15);
  colStrip(k, F, cx, (za + gz) / 2 + 0.1, vx1 - vx0, gz - za + 0.2, fl - 0.5, fl + vh);
  doorLight(k, F, cx - 1.8, fl + 2.3, za - 0.6), doorLight(k, F, cx + 1.8, fl + 2.3, za - 0.6);
  landmarkDoor(k, F, b, cx, za, fl);

  // --- three-storey wing toward Rockefeller: long steel ribbon windows, a small side door by the auditorium
  const wl = wing.F, wg = gAt(wl, 2, -1) + 0.04;
  const holes: Hole[] = [];
  for (const [y0, y1] of [[1.0, 2.6], [5.0, 6.45], [8.75, 10.2]]) for (const [x0, x1] of [[4.2, 7.6], [9.2, 14.2], [15.6, 20.6]]) holes.push({ x0, x1, y0: wg + y0, y1: wg + y1 });
  const side: Hole = { x0: 1.0, x1: 2.9, y0: wg, y1: wg + 2.5 };
  panel(g.setCol(BR), wl, 0, wing.L, base, topB, 0, [...holes, side], 0.2);
  for (const h of holes) win(k, wl, h, 0, { cols: Math.round((h.x1 - h.x0) / 1.25), rows: 2, frame: "#c8cdc9", depth: 0.18 });
  wl.box(k.g.dark.setCol("#232c33"), 1.95, wg, 0.26, 1.9, 2.5, 0.06);
  glassFront(k, wl, 1.03, wg, 2.45, 0.12, [{ kind: "g", w: 0.6 }, { kind: "d", w: 1.0 }, { kind: "g", w: 0.24 }], "#aab0b2");
  wl.box(k.g.plain.setCol("#6f6a62"), 2.0, wg + 2.6, -0.6, 3.0, 0.22, 1.2);
  doorLight(k, wl, 1.95, wg + 2.3, -0.5, 1.6);

  // --- the lane behind: loading dock under a deep beam with a strip window over it; back entrance by A. W. Smith
  const d = dock.F, dg = gAt(d, 24, -1);
  const dk: Hole = { x0: 21.5, x1: 27.5, y0: dg + 0.9, y1: dg + 4.3 }, dw: Hole = { x0: 22, x1: 26.5, y0: dg + 6.4, y1: dg + 7.9 };
  const dm = (dk.x0 + dk.x1) / 2, dwide = dk.x1 - dk.x0;
  panel(g.setCol(BR), d, 0, dock.L, base, topB, 0, [dk], 2.2);
  panel(g.setCol(BR, 0.8), d, dk.x0, dk.x1, dk.y0, dk.y1, 2.2, [], 0);
  d.box(k.g.plain.setCol("#3d4348"), dm, dk.y1, -0.15, dwide + 2, 0.55, 0.5);
  d.box(k.g.plain.setCol("#9a5a3a"), dm, dk.y1 - 0.28, 0.4, dwide, 0.28, 0.3);
  d.box(k.g.plain.setCol("#2e3236"), dm, dk.y0 - 0.4, -0.1, dwide, 0.4, 0.2);
  d.box(k.g.plain.setCol("#b7b199"), dk.x1 - 0.8, dk.y0, 2.14, 1.1, 2.15, 0.1);
  win(k, d, dw, -0.12, { cols: 4, rows: 2, frame: "#6d7377", depth: 0.1 });
  const back = edgeNear(f.outer, [78.6, 74], [72.8, 79.5]), bx = back.L - 2.4, bg = gAt(back.F, bx, -2.2) + 0.05;
  back.F.box(g.setCol("#c08a70"), bx, bg - 0.6, -0.9, 3.4, 3.3, 1.8);
  back.F.box(k.g.plain.setCol("#8a857c"), bx, bg + 2.7, -1.1, 4.0, 0.22, 2.4);
  back.F.box(k.g.plain.setCol("#b8b49c"), bx + 0.5, bg, -1.82, 1.1, 2.2, 0.08);
  pane(k, back.F, bx + 0.25, bx + 0.75, bg + 1.2, bg + 2.0, -1.88);
  back.F.box(k.g.plain.setCol("#1f5fa8"), bx - 1.0, bg + 1.5, -1.82, 1.1, 0.5, 0.06);
  back.F.box(k.g.plain.setCol("#20262c"), bx - 1.0, bg + 1.2, -1.82, 1.1, 0.28, 0.06);
  colStrip(k, back.F, bx, -0.9, 3.4, 1.8, bg - 0.6, bg + 2.9);
}
