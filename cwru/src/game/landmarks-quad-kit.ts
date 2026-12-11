// Shared helpers for the hand-built Case Quad exteriors (landmarks-quad*.ts): walls with real openings, recessed
// windows, see-through entrance glass, moulded profiles, pipe railings and raised metal letters.
// Everything goes through the Kit (one mesh per material campus-wide); the only extra mesh is the entrance glass.
import * as THREE from "three";
import type { XZ } from "./contracts";
import { Frame, Geo, type V3 } from "./buildings-geo";
import { band, cap, rev, walls, type Kit, type MatKey } from "./buildings-kit";
import { offset } from "./buildings-shape";
import { windowQ } from "./landmarks-kit";

export interface Wall { F: Frame; L: number; a: XZ; b: XZ }

/** Frame on wall a->b of a positive ring: origin a, local +x toward b, local -z = outward (so +x is on the LEFT of somebody looking at the wall). */
export function wallAt(a: XZ, b: XZ): Wall {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  return { F: new Frame(a[0], 0, a[1], Math.atan2(-dz, dx)), L: Math.hypot(dx, dz), a, b };
}

/** The wall of a positive ring whose two ends are nearest p and q (either order). */
export function edgeNear(ring: XZ[], p: XZ, q: XZ): Wall {
  let best: Wall | null = null, bd = Infinity;
  const d = (u: XZ, v: XZ) => Math.hypot(u[0] - v[0], u[1] - v[1]);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const s = Math.min(d(a, p) + d(b, q), d(a, q) + d(b, p));
    if (s < bd) (bd = s), (best = wallAt(a, b));
  }
  return best!;
}

export const sameEdge = (w: Wall, e: Wall) => w.a === e.a && w.b === e.b;

/** Runs fn with the facade grade attribute set so the facade texture shows no windows: bare masonry at real brick size. */
export function bare(g: Geo, fn: () => void) {
  g.groundFn = () => 1e4;
  fn();
  g.groundFn = null;
}

export interface Hole { x0: number; x1: number; y0: number; y1: number }

/** Flat wall panel in local x/y at depth lz with rectangular openings cut out, plus the reveals of each opening. */
export function panel(g: Geo, F: Frame, x0: number, x1: number, y0: number, y1: number, lz: number, holes: Hole[] = [], depth = 0.22) {
  const ox = -F.s, oz = -F.c;
  const q = (a0: number, a1: number, b0: number, b1: number) => {
    if (a1 - a0 < 0.005 || b1 - b0 < 0.005) return;
    g.quadOut(F.p(a0, b0, lz), F.p(a1, b0, lz), F.p(a1, b1, lz), F.p(a0, b1, lz), ox, 0, oz, [a0, b0, a1, b0, a1, b1, a0, b1]);
  };
  bare(g, () => {
    const hs = holes.filter((h) => h.x1 > x0 && h.x0 < x1 && h.y1 > y0 && h.y0 < y1);
    const xs = [...new Set([x0, x1, ...hs.flatMap((h) => [Math.max(x0, h.x0), Math.min(x1, h.x1)])])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) {
      const m = (xs[i] + xs[i + 1]) / 2;
      const cut = hs.filter((h) => h.x0 < m && h.x1 > m).sort((a, b) => a.y0 - b.y0);
      let y = y0;
      for (const h of cut) {
        q(xs[i], xs[i + 1], y, Math.max(y, h.y0));
        y = Math.max(y, h.y1);
      }
      q(xs[i], xs[i + 1], y, y1);
    }
    if (depth <= 0) return;
    for (const h of hs) {
      const P = (x: number, y: number, z: number) => F.p(x, y, lz + z);
      const uvS = [0, h.y0, depth, h.y0, depth, h.y1, 0, h.y1], uvT = [h.x0, 0, h.x1, 0, h.x1, depth, h.x0, depth];
      g.quadOut(P(h.x0, h.y0, 0), P(h.x0, h.y0, depth), P(h.x0, h.y1, depth), P(h.x0, h.y1, 0), F.c, 0, -F.s, uvS);
      g.quadOut(P(h.x1, h.y0, 0), P(h.x1, h.y0, depth), P(h.x1, h.y1, depth), P(h.x1, h.y1, 0), -F.c, 0, F.s, uvS);
      g.quadOut(P(h.x0, h.y0, 0), P(h.x1, h.y0, 0), P(h.x1, h.y0, depth), P(h.x0, h.y0, depth), 0, 1, 0, uvT);
      g.quadOut(P(h.x0, h.y1, 0), P(h.x1, h.y1, 0), P(h.x1, h.y1, depth), P(h.x0, h.y1, depth), 0, -1, 0, uvT);
    }
  });
}

/** Blank masonry walls round a positive ring. */
export function wallRing(g: Geo, ring: XZ[], y0: number, y1: number) {
  for (let i = 0; i < ring.length; i++) {
    const w = wallAt(ring[i], ring[(i + 1) % ring.length]);
    if (w.L > 0.02) panel(g, w.F, 0, w.L, y0, y1, 0, [], 0);
  }
}

/** A framed window set back in an opening: cols x rows lights, each column on the lit-window atlas. */
export function win(k: Kit, F: Frame, h: Hole, lz: number, opt: { cols?: number; rows?: number; frame?: string; depth?: number; t?: number; sill?: string } = {}) {
  const { cols = 1, rows = 1, frame = "#3b4046", depth = 0.2, t = 0.07 } = opt;
  const z = lz + depth, w = (h.x1 - h.x0) / cols, hh = (h.y1 - h.y0) / rows;
  for (let c = 0; c < cols; c++) windowQ(k, F, h.x0 + w * c, h.x0 + w * (c + 1), h.y0, h.y1, z - 0.02);
  const g = k.g.plain.setCol(frame);
  for (let c = 0; c <= cols; c++) F.box(g, h.x0 + w * c, h.y0, z - 0.05, t, h.y1 - h.y0, 0.1);
  for (let r = 0; r <= rows; r++) F.box(g, (h.x0 + h.x1) / 2, h.y0 + hh * r - t / 2, z - 0.055, h.x1 - h.x0, t, 0.1);
  if (opt.sill) F.box(k.g.ashlar.setCol(opt.sill), (h.x0 + h.x1) / 2, h.y0 - 0.14, lz - 0.02, h.x1 - h.x0 + 0.24, 0.14, 0.22);
}

/** Extrude a profile of [y, outward metres] points along local x (cornices, bullnose canopies). */
export function profile(g: Geo, F: Frame, x0: number, x1: number, y: number, lz: number, pts: [number, number][], caps = true) {
  let cy = 0, co = 0;
  for (const p of pts) (cy += p[0] / pts.length), (co += p[1] / pts.length);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ya, oa] = pts[i], [yb, ob] = pts[i + 1];
    // normal in (y, outward): perpendicular to the segment, pointing away from the profile's middle
    let ny = ob - oa, no = -(yb - ya);
    if (ny * ((ya + yb) / 2 - cy) + no * ((oa + ob) / 2 - co) < 0) (ny = -ny), (no = -no);
    const sl = Math.hypot(yb - ya, ob - oa);
    g.quadOut(F.p(x0, y + ya, lz - oa), F.p(x1, y + ya, lz - oa), F.p(x1, y + yb, lz - ob), F.p(x0, y + yb, lz - ob), -F.s * no, ny, -F.c * no, [x0, 0, x1, 0, x1, sl, x0, sl]);
  }
  if (!caps) return;
  for (const [x, s] of [[x0, -1], [x1, 1]] as const)
    for (let i = 1; i + 1 < pts.length; i++) {
      const V = (j: number) => F.p(x, y + pts[j][0], lz - pts[j][1]);
      g.triOut(V(0), V(i), V(i + 1), F.c * s, 0, -F.s * s);
    }
}

/** Flat roof with a low parapet and a coping band. */
export function flatTop(k: Kit, ring: XZ[], top: number, ph: number, coping: string, wall?: { g: Geo; col: string }, roofCol = "#d9d6cf") {
  cap(k.g.roofFlat.setCol(roofCol), ring, undefined, top);
  const inn = offset(ring, -0.3);
  if (wall) {
    wall.g.setCol(wall.col);
    wallRing(wall.g, ring, top - 0.05, top + ph);
  }
  const g = k.g.plain.setCol(coping);
  walls(g, rev(inn), top, top + ph, 0, null);
  const out = offset(ring, 0.08);
  walls(g, out, top + ph - 0.22, top + ph + 0.04, 0, null);
  band(g, inn, out, top + ph + 0.04, true);
  band(g, ring, out, top + ph - 0.22, false);
}

// ------------------------------------------------------------------------------------------------
// See-through glass (entrance lobbies): one merged transparent mesh for every quad building.
// ------------------------------------------------------------------------------------------------
const glassOf = new WeakMap<Kit, Geo>();
export function quadGlass(k: Kit): Geo {
  let g = glassOf.get(k);
  if (!g) glassOf.set(k, (g = new Geo()));
  return g.setCol("#ffffff");
}

/** Call once every landmark is built: turns the collected glass into one mesh. */
export function finishQuadGlass(k: Kit) {
  const g = glassOf.get(k);
  if (!g?.count) return;
  const mat = new THREE.MeshStandardMaterial({ color: "#8fa6b0", vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(g.build(), mat);
  m.name = "bld-entrance-glass";
  m.matrixAutoUpdate = false;
  m.renderOrder = 2;
  k.extra.push(m);
}

/** A pane of entrance glass in local x/y at depth lz. */
export function pane(k: Kit, F: Frame, x0: number, x1: number, y0: number, y1: number, lz: number) {
  quadGlass(k).quadOut(F.p(x0, y0, lz), F.p(x1, y0, lz), F.p(x1, y1, lz), F.p(x0, y1, lz), -F.s, 0, -F.c);
}

/** A pane running out from the wall (side of a vestibule), at local x from lz z0 to z1. */
export function paneSide(k: Kit, F: Frame, x: number, z0: number, z1: number, y0: number, y1: number) {
  quadGlass(k).quadOut(F.p(x, y0, z0), F.p(x, y0, z1), F.p(x, y1, z1), F.p(x, y1, z0), F.c, 0, -F.s);
}

/**
 * A run of full-height metal-and-glass doors and sidelights along local x at depth lz.
 * kinds: "d" = a door leaf (stiles, kick rail, push bar), "g" = fixed glass; widths in metres.
 */
export function glassFront(k: Kit, F: Frame, x0: number, y: number, h: number, lz: number, bays: { kind: "d" | "g"; w: number }[], metal: string, t = 0.06, g: Geo = k.g.steel) {
  let x = x0;
  g.setCol(metal);
  for (const b of bays) {
    pane(k, F, x, x + b.w, y, y + h, lz);
    F.box(g, x, y, lz, t, h, 0.1);
    F.box(g, x + b.w / 2, y, lz, b.w, b.kind === "d" ? 0.16 : 0.1, 0.09); // kick rail
    F.box(g, x + b.w / 2, y + h - 0.09, lz, b.w, 0.09, 0.09); // head
    if (b.kind === "d") {
      const z = lz - 0.07;
      F.box(g, x + b.w / 2, y + 1.0, z, b.w - 0.14, 0.05, 0.05); // push bar
      F.box(g, x + b.w * 0.82, y + 1.0, z - 0.02, 0.045, 0.55, 0.05); // pull
      if (h > 2.3) F.box(g, x + b.w / 2, y + 2.12, lz, b.w, 0.05, 0.07); // transom line
    }
    x += b.w;
  }
  F.box(g, x, y, lz, t, h, 0.1);
  return x;
}

/** Pipe railing between two world points at deck level y: posts, a round top rail and `rails` lower rails. */
export function railing(k: Kit, a: XZ, b: XZ, y: number, col = "#e9ebea", hgt = 1.07, rails = 4, key: MatKey = "plain") {
  const w = wallAt(a, b), g = k.g[key].setCol(col);
  const n = Math.max(1, Math.round(w.L / 1.6));
  for (let i = 0; i <= n; i++) w.F.box(g, (w.L * i) / n, y, 0, 0.06, hgt, 0.06);
  w.F.box(g, w.L / 2, y + hgt - 0.03, 0, w.L + 0.06, 0.07, 0.09);
  for (let r = 1; r <= rails; r++) w.F.box(g, w.L / 2, y + (hgt * r) / (rails + 1) - 0.02, 0, w.L, 0.04, 0.04);
  // collider: small boxes along the run so diagonals stay thin
  const m = Math.max(1, Math.ceil(w.L / 0.4));
  for (let i = 0; i < m; i++) {
    const t0 = i / m, t1 = (i + 1) / m;
    const x0 = a[0] + (b[0] - a[0]) * t0, x1 = a[0] + (b[0] - a[0]) * t1, z0 = a[1] + (b[1] - a[1]) * t0, z1 = a[1] + (b[1] - a[1]) * t1;
    k.colliders.push({ minX: Math.min(x0, x1) - 0.06, maxX: Math.max(x0, x1) + 0.06, minZ: Math.min(z0, z1) - 0.06, maxZ: Math.max(z0, z1) + 0.06, minY: y, maxY: y + hgt });
  }
}

// ------------------------------------------------------------------------------------------------
// Raised letters: strokes on a 4 x 6 grid, extruded.
// ------------------------------------------------------------------------------------------------
const O = "0,1 1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1";
const FONT: Record<string, string> = {
  A: "0,0 2,6 4,0;0.8,2.2 3.2,2.2", B: "0,0 0,6 3,6 4,5.2 4,4 3,3.2 0,3.2;3,3.2 4,2.4 4,0.8 3,0 0,0", C: "4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5", D: "0,0 0,6 2.6,6 4,4.6 4,1.4 2.6,0 0,0",
  E: "4,0 0,0 0,6 4,6;0,3 3.2,3", F: "0,0 0,6 4,6;0,3 3.2,3", G: "4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,3 2.4,3", H: "0,0 0,6;4,0 4,6;0,3 4,3", I: "2,0 2,6", J: "0,1 1,0 2,0 3,1 3,6", K: "0,0 0,6;4,6 0,2.6;1.4,3.6 4,0",
  L: "0,6 0,0 4,0", M: "0,0 0,6 2.2,2 4.4,6 4.4,0", N: "0,0 0,6 4,0 4,6", O, P: "0,0 0,6 3,6 4,5 4,4 3,3 0,3", Q: O + ";2.4,1.6 4,-0.4", R: "0,0 0,6 3,6 4,5 4,4.2 3,3.2 0,3.2;2.2,3.2 4,0", S: "0,1 1,0 3,0 4,1 4,2.2 3,3 1,3 0,3.8 0,5 1,6 3,6 4,5",
  T: "0,6 4,6;2,6 2,0", U: "0,6 0,1 1,0 3,0 4,1 4,6", V: "0,6 2,0 4,6", W: "0,6 1.2,0 2.4,4 3.6,0 4.8,6", X: "0,0 4,6;0,6 4,0", Y: "0,6 2,3 4,6;2,3 2,0", Z: "0,6 4,6 0,0 4,0", "0": O, "2": "0,5 1,6 3,6 4,5 4,4 0,0 4,0", "4": "3,0 3,6 0,2 4,2", "9": "0,1 1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,4 1,3 4,3", "&": "4,0 0.6,4.6 1.4,6 2.6,5.2 0.2,2 1,0 2.2,0 4,2", ".": "0,0 0,0.5", "-": "0.6,3 3.4,3", "'": "1,6 1,4.8",
};

/** Metal letters standing off a wall: centred at local x (reads left to right for somebody facing the wall), baseline y, letter height h. */
export function letters(k: Kit, F: Frame, text: string, xc: number, y: number, lz: number, h: number, col: string, key: MatKey = "plain", weight = 0.15, proud = 0.07) {
  const u = h / 6, t = h * weight, g = k.g[key];
  const adv = (c: string) => (c === " " ? 3 : c === "I" || c === "." || c === "'" ? 2.6 : c === "M" || c === "W" ? 6.4 : 5.7) * u;
  let total = 0;
  for (const c of text) total += adv(c);
  let x = total / 2 - 0.8 * u; // reader's left is local +x
  for (const c of text) {
    const gl = FONT[c], off = c === "I" || c === "'" ? 1.1 : 0;
    for (const st of gl ? gl.split(";") : []) {
      const pts = st.split(" ").map((p) => p.split(",").map(Number));
      for (let i = 0; i + 1 < pts.length; i++) {
        const ax = xc + x - (pts[i][0] - off) * u, ay = y + pts[i][1] * u, bx = xc + x - (pts[i + 1][0] - off) * u, by = y + pts[i + 1][1] * u;
        const l = Math.hypot(bx - ax, by - ay) || 1, ex = ((bx - ax) / l) * t * 0.5, ey = ((by - ay) / l) * t * 0.5, nx = -ey, ny = ex;
        const c4: [number, number][] = [[ax - ex + nx, ay - ey + ny], [bx + ex + nx, by + ey + ny], [bx + ex - nx, by + ey - ny], [ax - ex - nx, ay - ey - ny]];
        g.setCol(col);
        const f: V3[] = c4.map((p) => F.p(p[0], p[1], lz - proud));
        g.quadOut(f[0], f[1], f[2], f[3], -F.s, 0, -F.c);
        g.setCol(col, 0.7);
        for (let e = 0; e < 4; e++) {
          const p = c4[e], r = c4[(e + 1) % 4];
          const mx = (p[0] + r[0]) / 2 - (ax + bx) / 2, my = (p[1] + r[1]) / 2 - (ay + by) / 2;
          g.quadOut(F.p(p[0], p[1], lz - proud), F.p(r[0], r[1], lz - proud), F.p(r[0], r[1], lz), F.p(p[0], p[1], lz), mx * F.c, my, -mx * F.s);
        }
      }
    }
    x -= adv(c);
  }
}

/** Mixed-case lettering painted straight on a wall (no backing panel): w x h metres, centred at local x, baseline box from y. */
export function textSign(k: Kit, F: Frame, lines: string[], xc: number, y: number, lz: number, w: number, h: number, col: string, align: "center" | "start" | "end" = "center", font = "600 {s}px Segoe UI, Helvetica, Arial, sans-serif") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = Math.max(32, Math.round((512 * h) / w));
  const x = c.getContext("2d")!, row = c.height / lines.length;
  x.fillStyle = col;
  x.textBaseline = "middle";
  x.textAlign = align;
  let s = row * 0.82;
  x.font = font.replace("{s}", String(Math.round(s)));
  const wide = Math.max(...lines.map((l) => x.measureText(l).width));
  if (wide > c.width - 8) x.font = font.replace("{s}", String(Math.round((s *= (c.width - 8) / wide))));
  lines.forEach((l, i) => x.fillText(l, align === "center" ? c.width / 2 : align === "start" ? 4 : c.width - 4, row * (i + 0.5)));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
  const p = F.p(xc, y + h / 2, lz - 0.03);
  m.position.set(p[0], p[1], p[2]);
  m.rotation.y = F.yaw + Math.PI;
  m.renderOrder = 1;
  k.extra.push(m);
}

export function doorLight(k: Kit, F: Frame, x: number, y: number, lz: number, r = 2.4, color = "#ffe9c4") {
  const p = F.p(x, y, lz);
  k.lights.push({ x: p[0], y: p[1], z: p[2], r, color });
}
