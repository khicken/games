// South campus, second sheet: the parking garages, Carlton Commons, Overlook House, UH Emergency, the Rainbow entrance
// canopy, the Little Italy rapid station and the small canopies (memory/cwru-buildings-south.md). Same rules as
// landmarks-south2.ts: buildGeneric draws the body, doors and colliders; everything else hangs on the footprint and goes
// into the shared per-material geometry.
import type { Building, XZ } from "./contracts";
import type { V3 } from "./buildings-geo";
import { band, cap, groundRange, nearKit, setWallGround, walls, type Kit } from "./buildings-kit";
import { clean, offset, positive } from "./buildings-shape";
import { buildGeneric } from "./buildings";
import { buildFromSpec } from "./building-from-spec";
import { houseRow } from "./building-specs-town";
import { yard } from "./town-yards";
import { pavementOf } from "./pavement";
import { facadeTex } from "./buildings-tex";
import { colBox, signAt } from "./landmarks-kit";
import { along, block, canopy, curtain, doorsOf, edge, edgesOf, grid, letters, panel, plainBody, win, type Edge } from "./landmarks-south2";

const ground = (k: Kit, e: Edge, t: number, o = 0.6) => { const p = along(e, t, o); return k.world.heightAt(p[0], p[1]); };
/** Where doors stand along a wall, metres from its start. */
const doorsAlong = (k: Kit, b: Building, e: Edge) => doorsOf(k, b).map((d) => [(d.x - e.a[0]) * ((e.q[0] - e.a[0]) / e.L) + (d.z - e.a[1]) * ((e.q[1] - e.a[1]) / e.L), Math.abs((d.x - e.a[0]) * e.nx + (d.z - e.a[1]) * e.nz)]).filter(([, o]) => o < 1.5).map(([x]) => x);

/** A thin bar between two points. */
function bar(k: Kit, p: V3, q: V3, w: number, col: string) {
  const g = k.g.plain.setCol(col), h = w / 2;
  for (const [dx, dy, dz] of [[0, 1, 0], [0, -1, 0]]) g.quadOut([p[0] - h, p[1], p[2]], [p[0] + h, p[1], p[2]], [q[0] + h, q[1], q[2]], [q[0] - h, q[1], q[2]], dx, dy, dz);
  for (const s of [1, -1]) g.quadOut([p[0], p[1] - h, p[2]], [p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], [q[0], q[1] - h, q[2]], s * (p[2] - q[2]), 0, s * (q[0] - p[0]));
}

/** A panel of real brick on a wall (the painted windows of the facade switched off). */
function brickPanel(k: Kit, e: Edge, x0: number, x1: number, y0: number, y1: number, o: number, col: string, mat: "buff" | "modbrick" | "brick" = "buff") {
  setWallGround(() => 1e4);
  walls(k.g[mat].setCol(col), positive([along(e, x0, o), along(e, x1, o), along(e, x1, 0), along(e, x0, 0)]), y0, y1, y0, facadeTex(mat));
  setWallGround((x, z) => k.world.heightAt(x, z));
}

/** Flat roof slab over a polygon, top and underside. */
function slab(k: Kit, poly: XZ[], y: number, t: number, side: string, top: string, under: string) {
  const r = positive(clean(poly));
  walls(k.g.plain.setCol(side), r, y, y + t, 0, null);
  cap(k.g.plain.setCol(under), r, undefined, y, false);
  cap(k.g.roofFlat.setCol(top), r, undefined, y + t);
}

/** Does something standing here block a street or a walk? */
const onPave = (k: Kit, x: number, z: number, r = 0.2) => !pavementOf(k.world.data).clear(x, z, r);

function post(k: Kit, p: XZ, y1: number, w: number, col: string) {
  const g = k.world.heightAt(p[0], p[1]), e = edge(p, [p[0] + 1, p[1]]);
  e.F.box(k.g.plain.setCol(col), 0, g - 0.2, 0, w, y1 - g + 0.2, w);
  colBox(k, e.F, 0, 0, w + 0.06, w + 0.06, g, y1);
}

// ------------------------------------------------------------------------------------------------
// Parking garages: painted open decks from the garage facade, with the spandrel of every deck and the columns built
// proud of them so the openings read as deep.
// ------------------------------------------------------------------------------------------------
interface Deck {
  levels: number;
  col: string; // spandrels and parapet
  post?: string;
  gap?: number; // column spacing
  brick?: boolean; dark?: boolean; // brick spandrels instead of concrete
  tint?: string; // of the painted decks behind
  blank?: (e: Edge) => boolean; // solid walls
  foot?: { col: string; h: number };
  roof?: Partial<Building>;
}

function decks(k: Kit, b: Building, d: Deck, only?: (e: Edge) => boolean) {
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo, top = lo + b.height;
  buildGeneric(k, { ...b, style: undefined, levels: d.levels, tint: d.tint ?? d.col, trim: d.post ?? d.col, ...d.roof }, "garage", { noRoofDetail: true, exactTop: true });
  const vs = Math.min(1.35, Math.max(0.75, 3 / Math.max(2.4, (b.height - 1.2) / d.levels))), step = 3 / vs, pc = d.post ?? d.col;
  for (const e of edgesOf(ring)) {
    if (e.L < 0.8 || (only && !only(e))) continue;
    const gy = Math.min(ground(k, e, 0.2), ground(k, e, e.L - 0.2)) - 0.3, o = 0.14, x0 = -o, x1 = e.L + o;
    if (d.blank?.(e) || e.L < 2.5) {
      panel(k, e, x0, x1, gy, top + 0.2, d.col, o);
      for (let y = lo + step; y < top - 1; y += step) e.F.box(k.g.plain.setCol("#6f6b63"), e.L / 2, y, -o, e.L, 0.06, 0.02);
      continue;
    }
    for (let i = 0; ; i++) {
      const y0 = i ? lo + i * step - 0.35 / vs : gy, y1 = lo + i * step + 1.12 / vs;
      if (y0 > top - 0.6) break;
      if (y1 < gy + 0.5) continue;
      if (d.brick) brickPanel(k, e, x0, x1, y0, Math.min(y1, top), o, d.col);
      else panel(k, e, x0, x1, y0, Math.min(y1, top), d.col, o);
      if (d.dark && y1 < top - 0.8) panel(k, e, x0, x1, y1, Math.min(top, lo + (i + 1) * step - 0.35 / vs), "#26282a", 0.05);
      const P = (x: number, oo: number): V3 => e.F.p(x, y1, -oo);
      k.g.plain.setCol(pc).quadOut(P(x0, 0), P(x1, 0), P(x1, o), P(x0, o), 0, 1, 0);
    }
    const n = Math.max(1, Math.round(e.L / (d.gap ?? 8.5)));
    for (let j = 0; j <= n; j++) {
      const x = Math.min(e.L - 0.3, Math.max(0.3, (e.L * j) / n)), p = along(e, x, 0.1), y = onPave(k, p[0], p[1], 0.45) ? Math.max(lo + 3, k.world.heightAt(p[0], p[1]) + 2.9) : gy; // a drive or walk runs in here
      e.F.box(k.g.plain.setCol(pc), x, y, -0.1, 0.6, top - y + 0.2, 0.16);
    }
    if (d.foot) brickPanel(k, e, x0, x1, gy, lo + d.foot.h, 0.2, d.foot.col, "brick");
  }
}

/** Glass stair tower at a corner of a garage, with one concrete spine wall. */
function stairTower(k: Kit, b: Building, tag: string, poly: XZ[], h: number, col: string, solid: (e: Edge) => boolean, fh = 3.4, tint = "#a9bcc0") {
  const g0 = groundRange(k.world, poly).lo;
  for (const e of block(k, b, tag, poly, h, col, "concrete", true, col)) {
    if (e.L < 3 || solid(e)) continue;
    const floors: number[] = [];
    for (let y = g0 + 3 + fh; y < g0 + h - 1; y += fh) floors.push(y);
    curtain(k, e, 0.35, e.L - 0.35, g0 + 3, g0 + h - 0.6, { o: 0.1, vx: 1.6, floors, tint, frame: "#7d8585" });
  }
}

// Veale garage: grey concrete decks on the rail side, tan brick and white louvers towards Van Horn Field, a glass stair
// tower at the Adelbert Road corner.
function vealeGarage(k: Kit, b: Building) {
  const field = (e: Edge) => e.nx < -0.4 && e.a[0] > 219 && e.a[0] < 230 && e.L > 15 && e.a[1] < 230;
  const south = (e: Edge) => e.a[1] > 224 && e.L < 45 && e.nx < 0.5;
  const CON = "#968f82", BRICK = "#c6ae9e";
  decks(k, b, { levels: 5, col: CON, post: "#8a8478", gap: 9.5, blank: (e) => south(e) || (e.nz < -0.5 && e.nx > 0.4 && e.L > 20) }, (e) => !field(e) && !(e.a[0] > 284 && e.a[0] < 295 && e.a[1] < 154));
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo, top = lo + b.height;
  for (const e of edgesOf(ring)) {
    if (!field(e)) continue;
    const gy = Math.min(ground(k, e, 1), ground(k, e, e.L - 1)), fh = (top - lo - 5.2) / 3;
    brickPanel(k, e, 0, e.L, gy - 0.4, top + 0.2, 0.12, BRICK);
    for (let i = 0; i <= 3; i++) panel(k, e, -0.12, e.L + 0.12, lo + 4.2 + fh * i, lo + 5.2 + fh * i, CON, 0.16);
    const solid = e.a[0] < 225 ? 9 : 0; // blank brick end by the gym
    const x0 = solid + 0.6, n = Math.max(2, Math.round((e.L - x0) / 5.2)), s = (e.L - x0) / n;
    for (let j = 0; j < n; j++) {
      const a = x0 + s * j + 0.35, q = x0 + s * (j + 1) - 0.35;
      for (let i = 0; i < 3; i++) {
        const y = lo + 5.35 + fh * i, h = fh - 1.3;
        panel(k, e, a, q, y, y + h, "#25282a", 0.17);
        for (let r = 0; r < 4; r++) panel(k, e, a, q, y + 0.12 + (r * h) / 4, y + 0.12 + (r * h) / 4 + h * 0.13, "#dfe1df", 0.22);
        for (const x of [a, (a + q) / 2, q]) panel(k, e, x - 0.06, x + 0.06, y, y + h, "#dfe1df", 0.23);
      }
      for (const x of [a + s * 0.22, a + s * 0.62]) win(k, e, x, gy + 1.1, 1.15, 1.5, "#4a4c4d", 0.14, 0.14);
    }
  }
  stairTower(k, b, "t", [[290, 158.4], [294.8, 153.9], [289.2, 148.1], [284.1, 153.6]], 22.5, "#a19a8d", (e) => e.nx > 0.4 && e.nz < -0.4);
}

// UH visitor garage on Adelbert: white precast, slots on the street and Rainbow sides, blank towards the plant, a
// brick and glass stair turret at the rounded corner.
function uhGarage(k: Kit, b: Building) {
  const W = "#d3d4d0";
  decks(k, b, { levels: 9, col: W, gap: 14, blank: (e) => e.nz > 0.5 && e.nx > 0.5 && e.L > 20 });
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo;
  for (const e of edgesOf(ring)) if (e.nz > 0.5 && e.nx > 0.5 && e.L > 20) for (let y = lo + 4; y < lo + b.height - 2; y += 3.1) panel(k, e, e.L - 5, e.L - 1.6, y, y + 1.2, "#2a2c2e", 0.2);
  const c: XZ = [208.6, 25.6], pts = Array.from({ length: 12 }, (_, i): XZ => [c[0] + 3.3 * Math.cos((i * Math.PI) / 6), c[1] + 3.3 * Math.sin((i * Math.PI) / 6)]);
  const r = positive(pts), g0 = k.world.heightAt(c[0], c[1]);
  walls(k.g.plain.setCol("#c9b39a"), r, g0 - 0.4, g0 + b.height + 3, 0, null);
  cap(k.g.roofFlat.setCol("#b9b6b0"), r, undefined, g0 + b.height + 3);
  for (const e of edgesOf(r)) if (e.nx < 0.3) curtain(k, e, 0.05, e.L - 0.05, g0 + 3.2, g0 + b.height + 2.4, { o: 0.05, vx: 2, floors: Array.from({ length: 8 }, (_, i) => g0 + 6.4 + i * 3.2), tint: "#8ea2a6", frame: "#c9ccca" });
}

// UH garage beside the Emergency entrance: ribbed grey concrete with short slots, curved decks at the corner.
const rainbowGarage = (k: Kit, b: Building) => decks(k, b, { levels: 6, col: "#8d908c", gap: 4.2 });

// Cornell Road and Lakeside garages: cream precast frames, glass stair heads.
function cornellGarage(k: Kit, b: Building) {
  decks(k, b, { levels: 8, col: "#d6d3c8", gap: 17, dark: true });
  // dark glass stair at the Cornell Road corner of the north garage
  if (b.id === "w135837224") stairTower(k, b, "t", [[470.6, -216.75], [477.5, -213.9], [480.1, -220.4], [473.4, -223.7]], b.height + 4.5, "#d6d3c8", (e) => e.nx > 0.5 || e.nz < -0.5, 3.1, "#46566a");
}

// UH employee garage: tan brick spandrels in white concrete frames, dark glass stair at the Courtyard corner.
function employeeGarage(k: Kit, b: Building) {
  decks(k, b, { levels: 6, col: "#b7a291", post: "#c2beb5", tint: "#d8d4ca", gap: 9, brick: true }, (e) => !(e.a[0] > 288 && e.a[0] < 298.5 && e.a[1] > -376 && e.L < 9));
  stairTower(k, b, "t", [[288.2, -370.7], [292.5, -366.5], [298.2, -372], [292.4, -374.8]], 24, "#4b5357", () => false, 3.3, "#5f7076");
}

// The old steel-framed garage on Random Road: dark open decks on a brick wall under a brown hip roof.
const randomRoad = (k: Kit, b: Building) => decks(k, b, { levels: 3, col: "#3d3834", post: "#574a42", gap: 6, tint: "#5d5650", foot: { col: "#e0c4b4", h: 1.4 }, roof: { roof: "hip" } });

// ------------------------------------------------------------------------------------------------
// Carlton Commons: the big dining hall roof oversails the south-west half on a deep white fascia, above a clerestory of
// dark fins and cream concrete; two stair boxes and a lower brick half behind.
// ------------------------------------------------------------------------------------------------
function carltonCommons(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo, T = lo + b.height;
  buildGeneric(k, { ...b, height: b.height - 1.2, style: undefined, levels: 2, tint: "#e6cfc4", trim: "#cfcac0" }, "modbrick", { noRoofDetail: true, exactTop: true });
  const hall = positive([[528.3, 452.3], [538.9, 436.5], [511.9, 418.6], [501.2, 434]]), eave = offset(hall, 1.9), CREAM = "#e2d8c4";
  walls(k.g.plain.setCol("#f0efea"), eave, T - 0.5, T + 0.9, 0, null);
  band(k.g.plain, hall, eave, T - 0.5, false);
  cap(k.g.seam.setCol("#c3c4c2"), eave, undefined, T + 0.9);
  for (const e of edgesOf(hall)) {
    const near = (p: XZ, q: XZ) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1;
    const open = !(near(e.a, [538.9, 436.5]) || near(e.q, [538.9, 436.5])) || near(e.a, [528.3, 452.3]) || near(e.q, [528.3, 452.3]);
    walls(k.g.plain.setCol(CREAM), positive([e.a, e.q, along(e, e.L, -0.3), along(e, 0, -0.3)]), T - 1.4, T - 0.45, 0, null);
    if (!open) continue;
    panel(k, e, 0, e.L, T - 5.1, T - 0.5, CREAM, 0.1);
    // clerestory bays of dark fins between cream piers, sills on top of a wall of tall panes
    const n = Math.max(2, Math.round(e.L / 9)), s = e.L / n, doors = doorsAlong(k, b, e);
    for (let i = 0; i < n; i++) {
      const x0 = s * i + 0.5, x1 = s * (i + 1) - 0.5;
      panel(k, e, x0, x1, T - 2.9, T - 0.6, "#3b4852", 0.13, "glass");
      for (let x = x0 + 0.4; x < x1; x += 0.8) e.F.box(k.g.plain.setCol("#33373b"), x, T - 2.9, -0.35, 0.12, 2.3, 0.5);
      e.F.box(k.g.plain.setCol(CREAM), (x0 + x1) / 2, T - 3.15, -0.25, x1 - x0, 0.25, 0.4);
      for (const w of [0.25, 0.5, 0.75]) {
        const x = x0 + (x1 - x0) * w, gy = ground(k, e, x);
        if (doors.some((d) => Math.abs(d - x) < 2.4) || T - 5.3 - gy < 2.4) continue;
        win(k, e, x, Math.max(gy + 0.7, T - 8.3), 1.6, Math.min(2.6, T - 5.5 - Math.max(gy + 0.7, T - 8.3)), "#d9d2c2", 0.12, 0.1);
      }
      e.F.box(k.g.plain.setCol(CREAM), s * i + (i ? 0 : 0.3), ground(k, e, s * i + 0.3) - 0.3, -0.15, 0.6, T - ground(k, e, s * i + 0.3) - 0.2, 0.3);
    }
  }
  for (const p of [[[545.5, 436.4], [544.1, 435.6], [542.1, 438.5], [536, 434.4], [538.7, 430.4]], [[511.9, 418.6], [508, 416.1], [510, 413.3], [514.2, 416], [513, 417.9]]] as XZ[][])
    block(k, b, "s" + p[0][0], p, T + 1.6 - groundRange(k.world, p).lo, "#dfd2bd", "concrete", true, "#d2c6b2");
}

// ------------------------------------------------------------------------------------------------
// Overlook House (1960s): one storey of tan-brown brick with tall white windows in the trees, flat dark roofs, a
// shingled mansard block in the middle and on the street wing, and long skylight boxes over the arms.
// ------------------------------------------------------------------------------------------------
function overlook(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), { lo, hi } = groundRange(k.world, ring), top = Math.max(lo + 4.2, hi + 3.2);
  plainBody(k, { ...b, style: undefined, features: [], parts: undefined, levels: undefined, height: top - lo, tint: "#c0a794", trim: "#3a3633" }, "buff", "bare", true);
  const out = offset(ring, 0.5), DARK = "#3b3733", SHINGLE = "#8a7d74";
  walls(k.g.plain.setCol(DARK), out, top - 0.35, top + 0.3, 0, null);
  band(k.g.plain, ring, out, top - 0.35, false);
  cap(k.g.roofFlat.setCol("#6f6c69"), out, undefined, top + 0.3);
  for (const e of edgesOf(ring)) {
    if (e.L < 3.4) continue;
    const n = Math.max(1, Math.floor(e.L / 4.2));
    grid(k, b, e, { w: 1.9, h: 1.9, gap: e.L / n, rows: [Math.max(ground(k, e, e.L / 2), top - 4) + 0.75], frame: "#ece9e0", margin: 0.1, clear: 0.3 });
  }
  const mansard = (poly: XZ[], h: number, d: number) => {
    const r = positive(poly), i = offset(r, -d);
    r.forEach((a, j) => {
      const q = r[(j + 1) % r.length], ia = i[j], iq = i[(j + 1) % r.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]);
      k.g.shingle.setCol(SHINGLE).quadOut([a[0], top + 0.2, a[1]], [q[0], top + 0.2, q[1]], [iq[0], top + h, iq[1]], [ia[0], top + h, ia[1]], q[1] - a[1], 0.4, a[0] - q[0], [0, 0, L, 0, L - d, h, d, h]);
    });
    cap(k.g.roofFlat.setCol("#85817c"), i, undefined, top + h);
  };
  mansard([[828.2, 60.9], [829.3, 70.8], [841.3, 69.4], [840.1, 59.5]], 3.4, 1.3);
  mansard([[806, 64.8], [813, 64], [813.8, 72.8], [807, 73.8]], 1.9, 1);
  for (const [p, q] of [[[820.4, 36], [822.8, 56]], [[829.4, 78], [831.6, 97]]] as [XZ, XZ][]) {
    const e = edge(p, q);
    slab(k, [along(e, 0, 1.5), along(e, e.L, 1.5), along(e, e.L, -1.5), along(e, 0, -1.5)], top + 0.2, 1.5, DARK, "#4b4a49", DARK);
  }
}

// ------------------------------------------------------------------------------------------------
// UH Emergency: white metal panel over pale grey, almost no windows, steel canopies over the drives.
// ------------------------------------------------------------------------------------------------
function emergency(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), { lo, hi } = groundRange(k.world, ring), main = Math.max(lo + b.height, hi + 4.5);
  plainBody(k, { ...b, style: undefined, levels: undefined, height: main - lo, tint: "#eef0ef", trim: "#dfe2e1", parts: b.parts?.map((p) => ({ ...p, height: 10 })) }, "concrete", "bare", true);
  for (const e of edgesOf(ring)) {
    if (e.L < 2) continue;
    const gy = Math.min(ground(k, e, 0.3), ground(k, e, e.L - 0.3)) - 0.3, doors = doorsAlong(k, b, e);
    const spans: [number, number][] = [];
    let x = 0;
    for (const d of doors.sort((a, q) => a - q)) (spans.push([x, d - 1.7]), (x = d + 1.7));
    spans.push([x, e.L]);
    for (const [x0, x1] of spans) if (x1 > x0 + 0.2) panel(k, e, x0, x1, gy, gy + 3.5, "#c6ccd0", 0.05);
    for (let xx = 1.8; xx < e.L - 0.4; xx += 1.8) e.F.box(k.g.plain.setCol("#a9b0b3"), xx, doors.some((d) => Math.abs(d - xx) < 1.8) ? gy + 3.5 : gy, -0.06, 0.05, main - 0.2 - (doors.some((d) => Math.abs(d - xx) < 1.8) ? gy + 3.5 : gy), 0.04);
    for (const y of [gy + 2.2, gy + 3.5, main - 0.25]) for (const [x0, x1] of y > gy + 3 ? [[0, e.L]] : spans) if (x1 > x0 + 0.2) e.F.box(k.g.plain.setCol("#a9b0b3"), (x0 + x1) / 2, y, -0.06, x1 - x0, 0.05, 0.04);
    // steel trellis along the long drive front
    if (e.L > 22 && e.nx > 0.4 && e.nz < -0.4) {
      slab(k, [along(e, 0, 0), along(e, e.L, 0), along(e, e.L, 1.6), along(e, 0, 1.6)], main - 0.5, 0.2, "#8d979b", "#b7bdc0", "#c9ced0");
      for (let t = 1; t < e.L; t += 2.4) e.F.box(k.g.plain.setCol("#8d979b"), t, main - 0.9, -0.8, 0.14, 0.4, 1.6);
    }
  }
  const door = doorsOf(k, b)[0];
  if (!door) return;
  const e = edgesOf(ring).map((q) => [q, Math.abs((door.x - q.a[0]) * q.nx + (door.z - q.a[1]) * q.nz) + (q.L > 10 ? 0 : 9)] as const).sort((a, q) => a[1] - q[1])[0][0], x = doorsAlong(k, b, e)[0] ?? e.L / 2, gy = ground(k, e, x, 2);
  canopy(k, e, Math.max(0.2, x - 6), Math.min(e.L, x + 6), 5, gy + 4, true, "#9aa4a9", "#cfd3d4");
  signAt(k, e.F, x, gy + 4.02, -5.05, 6, 0.75, [{ text: "EMERGENCY", size: 0.85, y: 0.54, weight: "700", family: "Helvetica, Arial, sans-serif" }], "#ffffff", "#b3202c");
  const L = along(e, x, 2.5);
  k.lights.push({ x: L[0], y: gy + 3.6, z: L[1], r: 10, color: "#fff4e0" });
}

// ------------------------------------------------------------------------------------------------
// Rainbow Babies & Children's entrance on Adelbert: a white steel canopy hung from masts over the drop-off.
// ------------------------------------------------------------------------------------------------
export const RAINBOW_CANOPY: XZ[] = [[168.3, -4.6], [177.3, 3.9], [182.5, -1.3], [179.5, -4.4], [175.4, -12.4]];

export function rainbowEntrance(k: Kit) {
  const C: XZ = [177.3, 3.9], B: XZ = [168.3, -4.6], e = edge(C, B); // street edge, facing Adelbert
  const g = k.world.heightAt(173, -1), y = g + 4.7, D = 11.5, WHITE = "#eff1ef", L = e.L;
  const R = (x: number, o: number, yy: number): V3 => e.F.p(x, yy, -o);
  // roof in three shallow sails between white ribs
  for (let i = 0; i < 3; i++) {
    const a = -0.6 + ((L + 1.2) * i) / 3, q = -0.6 + ((L + 1.2) * (i + 1)) / 3, m = (a + q) / 2;
    for (const [x0, x1, y0, y1] of [[a, m, 0, 0.55], [m, q, 0.55, 0]]) {
      k.g.plain.setCol(WHITE).quadOut(R(x0, 1.2, y + y0), R(x1, 1.2, y + y1), R(x1, -D, y + y1), R(x0, -D, y + y0), 0, 1, 0);
      k.g.plain.setCol("#dfe3e3").quadOut(R(x0, 1.2, y + y0 - 0.02), R(x1, 1.2, y + y1 - 0.02), R(x1, -D, y + y1 - 0.02), R(x0, -D, y + y0 - 0.02), 0, -1, 0);
    }
    e.F.box(k.g.plain.setCol(WHITE), i ? a : -0.6, y - 0.3, D / 2 - 0.6, 0.2, 0.3, D + 1.2);
  }
  e.F.box(k.g.plain.setCol(WHITE), L + 0.6, y - 0.3, D / 2 - 0.6, 0.2, 0.3, D + 1.2);
  for (const o of [1.2, -4, -D]) e.F.box(k.g.plain.setCol(WHITE), L / 2, y - 0.35, -o, L + 1.4, 0.3, 0.25);
  for (const x of [0.2, L - 0.2]) for (const o of [0.6, -6.5]) {
    const p = along(e, x, o);
    post(k, p, y + 4, 0.3, WHITE);
    for (const t of [L / 2, x]) for (const oo of [1.1, -D + 0.5]) bar(k, R(x, o, y + 3.9), R(t, oo, y + 0.3), 0.06, WHITE);
  }
  // sign over the edge: the rainbow and the name
  const sx = L / 2, sy = y + 0.6;
  for (const [r0, r1, col] of [[0.95, 1.25, "#c8323a"], [0.65, 0.95, "#f0f0ee"], [0.35, 0.65, "#2f64a8"]] as const)
    for (let i = 0; i < 8; i++) {
      const t = (n: number, r: number): V3 => R(sx + r * Math.cos((n * Math.PI) / 8), 1.25, sy + r * Math.sin((n * Math.PI) / 8));
      for (const s of [1, -1]) k.g.plain.setCol(col).quadOut(t(i, r0), t(i, r1), t(i + 1, r1), t(i + 1, r0), e.nx * s, 0, e.nz * s);
    }
  signAt(k, e.F, sx + 3.1, sy + 0.1, -1.25, 3.6, 0.6, [{ text: "University Hospitals", size: 0.8, y: 0.54, weight: "700", family: "Helvetica, Arial, sans-serif" }], "#b3202c", "#eff1ef");
  signAt(k, e.F, sx - 3.5, sy + 0.1, -1.25, 4.2, 0.6, [{ text: "Rainbow Babies & Children's", size: 0.7, y: 0.54, weight: "700", family: "Helvetica, Arial, sans-serif" }], "#2b4f8c", "#eff1ef");
  const M = along(e, L / 2, -5);
  k.lights.push({ x: M[0], y: y - 0.5, z: M[1], r: 12, color: "#fff0d8" });
  // glazed lobby under it
  const w = edge([182.5, -5.6], [171.8, -15.9]);
  curtain(k, w, 0.6, w.L - 0.8, g + 0.15, g + 3.8, { o: 0.16, vx: 1.6, frame: "#e6e8e6", floors: [g + 2.7] });
}

// ------------------------------------------------------------------------------------------------
// Little Italy - University Circle rapid station (2015): concrete street lobby with the name round its rounded corner
// and a drum of pale glass shingles above, and RTA's white headhouse and canopy up on the platform.
// ------------------------------------------------------------------------------------------------
function rapid(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), lo = groundRange(k.world, ring).lo, P = 5.7, top = Math.max(lo + 7.6, 6.9), CON = "#b3afa6", W = "#eceeed";
  plainBody(k, { ...b, style: undefined, levels: undefined, height: top - lo, tint: "#d3d0c9", trim: CON }, "concrete", "bare", true);
  for (const e of edgesOf(ring)) {
    const gy = Math.min(ground(k, e, 0.1), ground(k, e, e.L - 0.1)) - 0.2, doors = doorsAlong(k, b, e);
    if (e.a[1] > -527 && e.q[1] > -527 && e.L < 6) { // rounded street end
      if (!doors.some((d) => d > -0.5 && d < e.L + 0.5)) curtain(k, e, 0.1, e.L - 0.1, gy + 0.3, lo + 3, { o: 0.08, vx: 1.3, tint: "#7d8a90", frame: "#55585a" });
      e.F.box(k.g.plain.setCol(CON), e.L / 2, lo + 3.1, -0.5, e.L + 0.9, 0.9, 1);
      for (let r = 0; r < 3; r++) for (let x = 0; x < e.L - 0.2; x += 1.1) panel(k, e, x + (r % 2) * 0.15, Math.min(e.L, x + 1), lo + 4.2 + r * 1.15, lo + 5.3 + r * 1.15, r % 2 ? "#cdd3d2" : "#dde2e0", 0.2 + (Math.round(x * 3) % 2) * 0.12, "plain");
    }
  }
  const s = edge([656.8, -519.2], [650, -519.2]);
  s.F.box(k.g.plain.setCol(CON), s.L / 2, lo + 3.1, 0.6, s.L, 0.9, 1.6);
  letters(k, s, s.L / 2, lo + 3.55, 6.4, 0.62, "LITTLE ITALY-UNIVERSITY CIRCLE", "#3d4144", CON, 0.26);
  const ea = edge([653.9, -535.8], [654.2, -527.5]);
  letters(k, ea, 4, top - 1.1, 1.8, 0.8, "RTA", "#c4262e", "#d3d0c9", 0.1);
  // platform headhouse
  const x0 = 635.6, x1 = 640.5;
  for (const [x, f] of [[x0, -1], [x1, 1]]) {
    const e = f < 0 ? edge([x, -546], [x, -530]) : edge([x, -530], [x, -546]);
    for (let t = 0; t < 16; t += 4) {
      e.F.box(k.g.plain.setCol(W), t + 1.5, P, 0, 3, 4, 0.16);
      panel(k, e, t + 0.9, t + 2.1, P + 0.9, P + 3.2, "#b9cbd2", 0.1, "glass");
      colBox(k, e.F, t + 1.5, 0, 3, 0.2, P, P + 4);
    }
  }
  slab(k, [[x0 - 0.5, -547], [x1 + 0.5, -547], [x1 + 0.5, -529], [x0 - 0.5, -529]], P + 4, 1.4, W, "#e3e4e2", "#d7d9d8");
  const se = edge([x1 + 0.5, -529], [x0 - 0.5, -529]);
  letters(k, edge([x0 - 0.5, -529], [x1 + 0.5, -529]), 2, P + 4.7, 2, 0.95, "RTA", "#c4262e", W, se.nz > 0 ? 0.03 : 0.03);
  letters(k, se, 2.4, P + 4.7, 2, 0.95, "RTA", "#c4262e", W, 0.03);
  slab(k, [[x0 - 0.2, -562], [x1 + 0.2, -562], [x1 + 0.2, -547], [x0 - 0.2, -547]], P + 3.4, 0.25, W, "#e3e4e2", "#d7d9d8");
  for (const z of [-549, -555, -561]) {
    const e = edge([638, z], [639, z]);
    e.F.box(k.g.plain.setCol("#7f868a"), 0, P, 0, 0.22, 3.4, 0.22);
    colBox(k, e.F, 0, 0, 0.26, 0.26, P, P + 3.4);
  }
  for (const z of [-538, -555]) k.lights.push({ x: 638, y: P + 3.2, z, r: 9, color: "#f4f6ff" });
  k.lights.push({ x: 654, y: lo + 2.8, z: -518.5, r: 7, color: "#fff2dc" });
}

// Cedar-University bus canopy: white steel and glass along the loop. Posts only, so people walk under it.
function busCanopy(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), hi = groundRange(k.world, ring).hi, y = hi + 2.7;
  slab(k, ring, y, 0.22, "#e2e5e4", "#cfdcdf", "#dbe3e5");
  for (const e of edgesOf(ring)) {
    if (e.L < 14) continue;
    const n = Math.round(e.L / 7);
    for (let i = 0; i <= n; i++) post(k, along(e, 0.5 + ((e.L - 1) * i) / n, -0.5), y, 0.16, "#d5d9d9");
  }
  for (const [x, z] of [[107, 383], [123, 400], [142, 421], [154, 436]]) k.lights.push({ x, y: y - 0.4, z, r: 8, color: "#f4f6ff" });
}

// Picnic shelter in Tony Brush Park: eight posts under a shingled roof.
function gazebo(k: Kit, b: Building) {
  const ring = positive(clean(b.poly)), y = groundRange(k.world, ring).hi + 2.7, c: XZ = [707.5, -468.2];
  // posts at the corners, slid along the eave (or left out) where the walk through the shelter passes
  const R0 = offset(ring, -0.5);
  R0.forEach((p, i) => {
    for (const t of [0, 0.15, 0.3, 0.45, -0.15, -0.3, -0.45]) {
      const q = R0[(i + (t < 0 ? R0.length - 1 : 1)) % R0.length], s = Math.abs(t), at: XZ = [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
      if (!onPave(k, at[0], at[1])) return post(k, at, y, 0.2, "#6a5442");
    }
  });
  const out = offset(ring, 0.3);
  out.forEach((a, i) => {
    const q = out[(i + 1) % out.length];
    k.g.shingle.setCol("#a08a7c").triOut([a[0], y, a[1]], [q[0], y, q[1]], [c[0], y + 2.6, c[1]], (a[0] + q[0]) / 2 - c[0], 2, (a[1] + q[1]) / 2 - c[1]);
  });
  walls(k.g.plain.setCol("#6a5442"), out, y - 0.25, y + 0.02, 0, null);
  cap(k.g.plain.setCol("#8a715c"), out, undefined, y - 0.02, false);
}

const bridge = (tint: string, trim: string) => (k: Kit, b: Building) => buildGeneric(k, { ...b, style: undefined, tint, trim }, "concrete", { noRoofDetail: "bare" });

// ------------------------------------------------------------------------------------------------
// Little Italy: the map calls every house "brick". Street View of Murray Hill Road shows wooden gabled houses in pale
// paint with brick ones in between, and flat brick flats without a white parapet. Which house gets which is invented.
// ------------------------------------------------------------------------------------------------
const PAINT = ["#ffffff", "#efe4c4", "#d9dde0", "#c3cfc0", "#e2d3ae", "#b9c4cf", "#d8c9b4", "#efece4"];
const BRICKS = ["#ffffff", "#d8b8a2", "#e8d2bd", "#c9a893"];
/**
 * Every unnamed house: a row from building-specs-town.ts (porch, roof, paint), drawn by the spec builder. Walls,
 * roof and colliders are always drawn; door, steps, porch and yard only near the camera (nearKit).
 */
export function homes(b: Building) {
  const row = houseRow(b);
  return row && ((k: Kit, B: Building) => {
    const near = nearKit(k, B.poly[0][0], B.poly[0][1]);
    buildFromSpec(near, B, row, (_, bb, fk, o) => buildGeneric(k, bb, fk, { ...o, near }));
    const p = Array.isArray(row.porch) ? undefined : row.porch;
    yard(k, near, B, p?.fill ? p.d ?? 2 : 0, row.is === "a big house");
  });
}

/**
 * Detached garages behind the houses (Street View, May 2026): one storey of siding or brick under a low gable, or flat
 * with a thin eave where the map says flat, a panelled overhead door on the side toward the street or alley (the
 * side with pavement nearest in front of it). Door only near the camera. Was a little parking deck (facade "garage").
 */
export function garage(b: Building) {
  if (b.kind !== "garage" || b.name || b.style || b.minHeight || b.poly.length < 4) return undefined;
  let A = 0;
  b.poly.forEach((p, i) => { const q = b.poly[(i + 1) % b.poly.length]; A += (p[0] * q[1] - q[0] * p[1]) / 2; });
  if (Math.abs(A) > 95 || (b.height || 3) > 5.5) return undefined;
  let h = 7;
  for (let i = 0; i < b.id.length; i++) h = (Math.imul(h, 31) + b.id.charCodeAt(i)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  return (k: Kit, B: Building) => {
    const flat = B.roof === "flat" && h % 3 !== 0, brick = h % 5 === 0;
    const tint = brick ? BRICKS[(h >>> 4) % BRICKS.length] : PAINT[(h >>> 4) % PAINT.length];
    plainBody(k, { ...B, style: undefined, roof: flat ? "flat" : "gable", roofHeight: flat ? undefined : 1.5, height: flat ? 2.9 : 2.7 + 1.5, levels: 1, tint, trim: "#ece9e1" }, brick ? "brick" : "house", flat ? "bare" : true);
    const ring = positive(clean(B.poly)), lo = groundRange(k.world, ring).lo, pav = pavementOf(k.world.data);
    if (flat) for (const e of edgesOf(ring)) e.F.box(k.g.plain.setCol("#ece9e1"), e.L / 2, lo + 2.75, -0.08, e.L + 0.3, 0.25, 0.3);
    // the door: the side whose outlook reaches pavement soonest
    let best: Edge | null = null, bd = Infinity;
    for (const e of edgesOf(ring)) {
      if (e.L < 2.7) continue;
      let d = 40;
      for (let t = 0.5; t < 40; t += 0.5) {
        const p = along(e, e.L / 2, t);
        if (pav.depth(p[0], p[1]) > 0) { d = t; break; }
      }
      if (d - e.L * 0.2 < bd) (bd = d - e.L * 0.2), (best = e);
    }
    if (!best) return;
    const e = best, w = e.L > 6.4 ? Math.min(4.9, e.L - 0.8) : Math.min(2.5, e.L - 0.6), m = along(e, e.L / 2, 0);
    const y = k.world.heightAt(...along(e, e.L / 2, 0.4)), g = nearKit(k, m[0], m[1]).g.plain;
    e.F.box(g.setCol("#f2f0ea"), e.L / 2, y, -0.04, w + 0.24, 2.24, 0.08);
    e.F.box(g.setCol(h % 4 === 0 ? "#8a8f92" : "#f7f6f2"), e.L / 2, y, -0.09, w, 2.1, 0.06);
    for (let i = 1; i < 4; i++) e.F.box(g.setCol("#c9c7c0"), e.L / 2, y + i * 0.525, -0.125, w, 0.04, 0.02);
  };
}

export function littleItaly(b: Building) {
  if (b.kind !== "brick" || b.name || b.style || b.minHeight || b.poly.length < 4) return undefined;
  let A = 0, cx = 0, cz = 0;
  b.poly.forEach((p, i) => { const q = b.poly[(i + 1) % b.poly.length]; A += (p[0] * q[1] - q[0] * p[1]) / 2; cx += p[0] / b.poly.length; cz += p[1] / b.poly.length; });
  A = Math.abs(A);
  if (cx < 535 || cz < -500 || cz > 230 || A > 1500) return undefined;
  const h = [...b.id].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7) >>> 4, wood = A < 260 && b.height < 9.5 && h % 10 < 7;
  return (k: Kit, B: Building) => {
    const flat = !B.roof || B.roof === "flat", low = flat && A > 45 && A < 220 && B.height < 10.5;
    const n: Building = { ...B, tint: wood ? PAINT[(h >> 3) % PAINT.length] : BRICKS[(h >> 3) % BRICKS.length], trim: wood ? undefined : "#7d6a59" };
    if (low && (wood || h % 3)) { n.roof = "gable"; n.roofHeight = 2.6; n.height = Math.max(3, B.height - 1); }
    if (!wood && n.roof !== "flat") n.style = "georgian"; // a style only picks the paler slate here
    buildGeneric(k, n, wood ? "house" : "brick");
  };
}

// Fayne Building on Cornell Road: brick apartments with a row of pointed gables along the street.
function fayne(k: Kit, b: Building) {
  buildGeneric(k, { ...b, style: undefined, levels: 4, trim: "#c9bda8" }, "brick");
  const ring = positive(clean(b.poly)), top = groundRange(k.world, ring).lo + b.height;
  for (const e of edgesOf(ring)) {
    if (e.L < 10) continue;
    const n = Math.max(2, Math.round(e.L / 7)), P = (x: number, y: number, o: number): V3 => e.F.p(x, y, -o);
    for (let i = 0; i < n; i++) {
      const x = (e.L * (i + 0.5)) / n, w = 1.9, y = top - 0.1;
      k.g.modbrick.setCol("#ffffff").quadOut(P(x - w, y, 0.22), P(x + w, y, 0.22), P(x, y + 3, 0.22), P(x, y + 3, 0.22), e.nx, 0, e.nz);
      k.g.modbrick.quadOut(P(x - w, y, -0.2), P(x + w, y, -0.2), P(x, y + 3, -0.2), P(x, y + 3, -0.2), -e.nx, 0, -e.nz);
      for (const s of [-1, 1]) k.g.plain.setCol("#c9bda8").quadOut(P(x + s * (w + 0.15), y - 0.1, 0.32), P(x, y + 3.2, 0.32), P(x, y + 3.2, -0.3), P(x + s * (w + 0.15), y - 0.1, -0.3), s * 0.5, 1, 0);
    }
  }
}

// Mayfield Station Apartments: white panels over a dark glass ground floor, a rust end bay.
function mayfieldStation(k: Kit, b: Building) {
  buildGeneric(k, { ...b, style: undefined, tint: "#ffffff", trim: "#e4e4e0", parts: undefined }, "punched");
  const ring = positive(clean(b.poly)), gr = groundRange(k.world, ring).lo;
  for (const e of edgesOf(ring)) {
    if (e.L < 4 || (e.nz < 0.5 && e.a[1] < -540 && e.q[1] < -540)) continue;
    const doors = doorsOf(k, b).map((d) => [(d.x - e.a[0]) * ((e.q[0] - e.a[0]) / e.L) + (d.z - e.a[1]) * ((e.q[1] - e.a[1]) / e.L), Math.abs((d.x - e.a[0]) * e.nx + (d.z - e.a[1]) * e.nz)]).filter((d) => d[1] < 2);
    for (let x = 0.2; x + 2.4 < e.L; x += 2.6) {
      if (doors.some((d) => Math.abs(d[0] - x - 1.2) < 2.4)) continue;
      const y = ground(k, e, x + 1.2);
      panel(k, e, x - 0.2, x + 2.6, y - 0.3, y + 0.6, "#4b4d50", 0.06);
      curtain(k, e, x, x + 2.4, y + 0.6, y + 3, { o: 0.07, vx: 2.4, frame: "#2c2e30" });
      panel(k, e, x - 0.2, x + 2.6, y + 3, y + 3.7, "#4b4d50", 0.06);
    }
    if (e.nz > 0.8) panel(k, e, 0, 3.2, gr + 4, gr + b.height, "#a5562f", 0.2);
  }
}

export const SOUTH3: Record<string, (k: Kit, b: Building) => void> = {
  w108481333: vealeGarage,
  w108756519: uhGarage,
  w193677078: rainbowGarage,
  w95234103: employeeGarage,
  w130761999: cornellGarage,
  w981903520: fayne,
  w737611228: mayfieldStation,
  w135837224: cornellGarage,
  w984700209: randomRoad,
  w108629787: carltonCommons,
  r16196639: overlook,
  w945069965: emergency,
  w753095253: rapid,
  w1069390958: busCanopy,
  w430866885: gazebo,
  w1011826724: bridge("#dccab2", "#cbb99c"),
  w1011829115: bridge("#dccab2", "#cbb99c"),
};
