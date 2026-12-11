// Helpers for hand-built landmarks: fitting a model to its OSM footprint, facing a target, windows,
// columns, pediments, colliders for rotated boxes.
import * as THREE from "three";
import type { Building, World, XZ } from "./contracts";
import { Frame, Geo, type V3 } from "./buildings-geo";
import { groundRange, type Kit } from "./buildings-kit";
import { clean, negative, obb, positive, type OBB } from "./buildings-shape";

export interface Fit {
  outer: XZ[];
  holes: XZ[][];
  ob: OBB;
  lo: number;
  hi: number;
}

export function fit(k: Kit, b: Building): Fit {
  const outer = positive(clean(b.poly));
  const holes = (b.holes ?? []).map((h) => negative(clean(h))).filter((h) => h.length >= 3);
  const { lo, hi } = groundRange(k.world, outer);
  return { outer, holes, ob: obb(outer), lo, hi };
}

// A frame at the OBB center whose local -z faces `target`. hx / hz are half extents along local x / z.
// side: "long" puts the front on a long side, "short" on a short end, "any" picks the side that faces target best.
export function facing(f: Fit, target: XZ | null, side: "long" | "short" | "any" = "any", y = 0) {
  const { ob } = f;
  const dx = target ? target[0] - ob.cx : 0, dz = target ? target[1] - ob.cz : 1;
  const dl = Math.hypot(dx, dz) || 1;
  const cands: { yaw: number; hx: number; hz: number }[] = [];
  const add = (yaw: number, hx: number, hz: number) => {
    cands.push({ yaw, hx, hz }, { yaw: yaw + Math.PI, hx, hz });
  };
  if (side !== "short") add(ob.yaw, ob.L / 2, ob.W / 2);
  if (side !== "long") add(ob.yaw + Math.PI / 2, ob.W / 2, ob.L / 2);
  let best = cands[0], bd = -Infinity;
  for (const c of cands) {
    // local -z in world = -(sin yaw, cos yaw)
    const d = (-Math.sin(c.yaw) * dx - Math.cos(c.yaw) * dz) / dl;
    if (d > bd) (bd = d), (best = c);
  }
  return { F: new Frame(ob.cx, y, ob.cz, best.yaw), hx: best.hx, hz: best.hz };
}

// Nearest point on any path whose name matches.
export function nearestOnPath(world: World, re: RegExp, x: number, z: number): XZ | null {
  let best: XZ | null = null, bd = Infinity;
  for (const p of world.data.paths) {
    if (!p.name || !re.test(p.name)) continue;
    for (let i = 0; i + 1 < p.pts.length; i++) {
      const a = p.pts[i], b = p.pts[i + 1];
      const ex = b[0] - a[0], ez = b[1] - a[1];
      const l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / l2));
      const px = a[0] + ex * t, pz = a[1] + ez * t;
      const d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < bd) (bd = d), (best = [px, pz]);
    }
  }
  return best;
}

export function zoneOr(world: World, ids: string[], fallback: XZ): XZ {
  for (const id of ids) {
    const zn = world.data.zones.find((z) => z.id === id);
    if (zn) return [zn.x, zn.z];
  }
  return fallback;
}

// World AABB collider for a local box (center lx, lz; size w x d; y range).
export function colBox(k: Kit, F: Frame, lx: number, lz: number, w: number, d: number, y0: number, y1: number) {
  // A big turned box as one AABB would stand metres outside its own walls (and wall off the doors): tile it instead.
  if (Math.abs(Math.sin(2 * F.yaw)) > 0.15 && Math.min(w, d) > 2.4) {
    const n = Math.ceil(w / 1.2), m = Math.ceil(d / 1.2);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        if (y1 - y0 > 7 && i > 1 && j > 1 && i < n - 2 && j < m - 2) continue; // inside a solid mass (a lower one is a porch or terrace people stand on)
        colBox(k, F, lx + ((i + 0.5) / n - 0.5) * w, lz + ((j + 0.5) / m - 0.5) * d, w / n, d / m, y0, y1);
      }
    return;
  }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const p = F.p(lx + (sx * w) / 2, 0, lz + (sz * d) / 2);
    x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]);
  }
  // Rotated boxes: shrink the AABB a bit so diagonal ones don't block far outside their footprint.
  const rot = Math.abs(Math.sin(2 * F.yaw));
  const sh = rot * Math.min(w, d) * 0.15;
  k.colliders.push({ minX: x0 + sh, maxX: x1 - sh, minY: y0, maxY: y1, minZ: z0 + sh, maxZ: z1 - sh });
}

// Thin rotated box (wall / step) as several small AABBs along its length, so diagonal walls stay accurate.
export function colStrip(k: Kit, F: Frame, lx: number, lz: number, w: number, d: number, y0: number, y1: number) {
  const along = w >= d;
  const len = along ? w : d, thick = along ? d : w;
  const n = Math.max(1, Math.ceil(len / Math.max(0.6, thick * 1.2)));
  const rot = Math.abs(Math.sin(2 * F.yaw)) > 0.05;
  if (!rot) return colBox(k, F, lx, lz, w, d, y0, y1);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    if (along) colBox(k, F, lx + t * w, lz, w / n, d, y0, y1);
    else colBox(k, F, lx, lz + t * d, w, d / n, y0, y1);
  }
}

let cell = 0;
// A window quad on the window atlas (random lit cell). Corners in local frame on plane lz, facing -z (or +z if back).
export function windowQ(k: Kit, F: Frame, x0: number, x1: number, y0: number, y1: number, lz: number, faceSign = -1, arch = 0) {
  const g = k.g.window;
  g.setCol("#ffffff");
  const n = cell >> 4, c = cell++ * 7;
  const i = c % 4, j = ((c / 4) | 0) % 4;
  // whole-number UV offsets look the same but give buildings-glass.ts a room of its own per window, not 16 a building
  const du = n % 8, dv = (n >> 3) % 8;
  const u0 = du + i / 4 + 0.01, u1 = du + (i + 1) / 4 - 0.01, v0 = dv + j / 4 + 0.01, v1 = dv + (j + 1) / 4 - 0.01;
  const a = F.p(x0, y0, lz), b = F.p(x1, y0, lz), cc = F.p(x1, y1, lz), d = F.p(x0, y1, lz);
  const out = F.p(0, 0, faceSign);
  const ox = out[0] - F.ox, oz = out[2] - F.oz;
  const top = arch > 0 ? v1 - (v1 - v0) * 0.25 : v1;
  g.quadOut(a, b, cc, d, ox, 0, oz, [u0, v0, u1, v0, u1, top, u0, top]);
  if (arch > 0) g.triOut(d, cc, F.p((x0 + x1) / 2, y1 + arch, lz), ox, 0, oz, [u0, top, u1, top, (u0 + u1) / 2, v1]);
}

// Row of windows along an outer ring's walls (positive ring), offset slightly outward.
export function ringWindows(k: Kit, ring: XZ[], y0: number, rows: number, floorH: number, w: number, h: number, spacing: number, arch = 0, surround?: { g: Geo; col: string }) {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < w + 1.5) continue;
    const n = Math.max(1, Math.floor((len - 1) / spacing));
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    // local frame: x along the wall, -z outward (outward = (dz, -dx)), origin at a
    const yaw = Math.atan2(-dz, dx);
    const F = new Frame(a[0], 0, a[1], yaw);
    // check: F local -z world = -(sin yaw, cos yaw) = (dz, -dx)? sin(yaw) = -dz, cos(yaw) = dx -> -(−dz, dx) = (dz, −dx). Yes.
    const gap = len / n;
    for (let r = 0; r < rows; r++)
      for (let m = 0; m < n; m++) {
        const cx = gap * (m + 0.5);
        const yy = y0 + r * floorH;
        if (surround) {
          surround.g.setCol(surround.col);
          const p = (x: number, y: number) => F.p(x, y, -0.06);
          surround.g.quadOut(p(cx - w / 2 - 0.25, yy - 0.3), p(cx + w / 2 + 0.25, yy - 0.3), p(cx + w / 2 + 0.25, yy + h + 0.25), p(cx - w / 2 - 0.25, yy + h + 0.25), dz, 0, -dx);
          if (arch > 0) surround.g.triOut(p(cx - w / 2 - 0.25, yy + h + 0.25), p(cx + w / 2 + 0.25, yy + h + 0.25), p(cx, yy + h + arch + 0.45), dz, 0, -dx);
        }
        windowQ(k, F, cx - w / 2, cx + w / 2, yy, yy + h, -0.09, -1, arch);
      }
  }
}

// Classical column: plinth, tapered shaft, capital. Local position (x, z), base y. Adds collider.
export function column(k: Kit, F: Frame, x: number, z: number, y: number, h: number, r: number, col: string, segs = 14) {
  const g = k.g.ashlar.setCol(col);
  F.box(g, x, y, z, r * 2.5, 0.5, r * 2.5);
  const shaft = new THREE.CylinderGeometry(r * 0.86, r, h - 1.3, segs, 1, true);
  // fluting look: alternate normals slightly by using faceted segments; texture gives grain
  g.add(shaft, F.m(x, y + 0.5 + (h - 1.3) / 2, z), "world");
  shaft.dispose();
  const ring = new THREE.CylinderGeometry(r * 1.1, r * 0.9, 0.3, segs, 1, false);
  g.add(ring, F.m(x, y + h - 0.65, z), "world");
  ring.dispose();
  F.box(g, x, y + h - 0.5, z, r * 2.7, 0.5, r * 2.7);
  colBox(k, F, x, z, r * 2, r * 2, y, y + h);
}

// Triangular pediment (prism) spanning local x in [-hw, hw], depth z0..z1 (z0 = front), base y, rise h.
export function pediment(k: Kit, F: Frame, hw: number, z0: number, z1: number, y: number, h: number, col: string, roofCol: string) {
  const g = k.g.ashlar.setCol(col);
  const zf = Math.min(z0, z1), zb = Math.max(z0, z1);
  const out = F.p(0, 0, -1);
  const ox = out[0] - F.ox, oz = out[2] - F.oz;
  g.triOut(F.p(-hw, y, zf), F.p(hw, y, zf), F.p(0, y + h, zf), ox, 0, oz, [0, y, 2 * hw, y, hw, y + h]);
  // tympanum recess shade + raking cornice
  k.g.plain.setCol(col, 0.82).triOut(F.p(-hw + 1.2, y + 0.45, zf - 0.02), F.p(hw - 1.2, y + 0.45, zf - 0.02), F.p(0, y + h - 0.55, zf - 0.02), ox, 0, oz);
  g.triOut(F.p(-hw, y, zb), F.p(hw, y, zb), F.p(0, y + h, zb), -ox, 0, -oz);
  const s = k.g.seam.setCol(roofCol);
  const r1 = F.p(-hw - 0.3, y - 0.1, zf - 0.3), r2 = F.p(0, y + h + 0.15, zf - 0.3), r3 = F.p(0, y + h + 0.15, zb), r4 = F.p(-hw - 0.3, y - 0.1, zb);
  const l = F.p(-1, 0, 0), up: V3 = [l[0] - F.ox, 1, l[2] - F.oz];
  s.quadOut(r1, r2, r3, r4, up[0], up[1], up[2]);
  const q1 = F.p(hw + 0.3, y - 0.1, zf - 0.3), q2 = F.p(0, y + h + 0.15, zf - 0.3), q3 = F.p(0, y + h + 0.15, zb), q4 = F.p(hw + 0.3, y - 0.1, zb);
  s.quadOut(q1, q2, q3, q4, -up[0], 1, -up[2]);
}

// Steps: n steps rising toward +z local (from front z0 to z1), width w centered at x.
export function steps(k: Kit, F: Frame, x: number, w: number, z0: number, z1: number, y0: number, y1: number, col: string) {
  const n = Math.max(1, Math.round((y1 - y0) / 0.17));
  const g = k.g.ashlar.setCol(col);
  const dz = (z1 - z0) / n, dy = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const zz = z0 + dz * i;
    const depth = z1 - zz;
    F.box(g, x, y0 - 0.3, zz + depth / 2, w, dy * (i + 1) + 0.3, depth);
  }
  // walkable: low colliders per step so floorAt lets players climb
  for (let i = 0; i < n; i++) {
    const zz = z0 + dz * i;
    colStrip(k, F, x, zz + dz / 2, w, Math.abs(dz), y0 - 0.3, y0 + dy * (i + 1));
  }
}

// Wall band along a ring between two height functions (fascia under a curved roof). Faces outward for a positive ring.
export function bandWall(g: Geo, ring: XZ[], fb: (x: number, z: number) => number, ft: (x: number, z: number) => number, step = 2.5) {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(len / step));
    for (let s = 0; s < n; s++) {
      const t0 = s / n, t1 = (s + 1) / n;
      const ax = a[0] + (b[0] - a[0]) * t0, az = a[1] + (b[1] - a[1]) * t0, bx = a[0] + (b[0] - a[0]) * t1, bz = a[1] + (b[1] - a[1]) * t1;
      g.quad([bx, fb(bx, bz), bz], [ax, fb(ax, az), az], [ax, ft(ax, az), az], [bx, ft(bx, bz), bz], [len * t1, 0, len * t0, 0, len * t0, 1, len * t1, 1]);
    }
  }
}

// Shallow pilasters along every wall of a positive ring.
export function pilasters(k: Kit, ring: XZ[], y0: number, y1: number, spacing: number, w: number, col: string) {
  const g = k.g.ashlar.setCol(col);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < spacing) continue;
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    const F = new Frame(a[0], 0, a[1], Math.atan2(-dz, dx));
    const n = Math.floor(len / spacing);
    const gap = len / n;
    for (let m = 0; m <= n; m++) F.box(g, gap * m, y0, -0.15, w, y1 - y0, 0.3);
  }
}

// Text panel facing local -z, centered at (x, y) on plane lz, size w x h.
export function signAt(k: Kit, F: Frame, x: number, y: number, lz: number, w: number, h: number, lines: { text: string; size: number; y: number; weight?: string; family?: string }[], color: string, bg: string) {
  k.signs.push({
    lines,
    color,
    bg,
    aspect: w / h,
    corners: [F.p(x + w / 2, y - h / 2, lz), F.p(x - w / 2, y - h / 2, lz), F.p(x - w / 2, y + h / 2, lz), F.p(x + w / 2, y + h / 2, lz)],
  });
}

// Clip polygon against an axis-aligned rectangle (Sutherland-Hodgman). Works for concave subjects.
export function clipRect(poly: XZ[], x0: number, z0: number, x1: number, z1: number): XZ[] {
  let out = poly;
  const edges: [(p: XZ) => boolean, (a: XZ, b: XZ) => XZ][] = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= z0, (a, b) => [a[0] + ((b[0] - a[0]) * (z0 - a[1])) / (b[1] - a[1]), z0]],
    [(p) => p[1] <= z1, (a, b) => [a[0] + ((b[0] - a[0]) * (z1 - a[1])) / (b[1] - a[1]), z1]],
  ];
  for (const [inside, inter] of edges) {
    const inp = out;
    out = [];
    if (!inp.length) break;
    for (let i = 0; i < inp.length; i++) {
      const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
      const ci = inside(cur), pi = inside(prev);
      if (ci) {
        if (!pi) out.push(inter(prev, cur));
        out.push(cur);
      } else if (pi) out.push(inter(prev, cur));
    }
  }
  return out;
}

// Curved surface over a polygon: y = fy(x, z). Tessellated by clipping the polygon to a grid of cells.
export function curvedCap(g: Geo, poly: XZ[], fy: (x: number, z: number) => number, cellSize: number, up = true, colFn?: (x: number, z: number) => string) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of poly) {
    x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]);
  }
  const e = 0.01;
  for (let cx = x0; cx < x1; cx += cellSize)
    for (let cz = z0; cz < z1; cz += cellSize) {
      const piece = clipRect(poly, cx - e, cz - e, cx + cellSize + e, cz + cellSize + e);
      if (piece.length < 3) continue;
      const contour = piece.map((p) => new THREE.Vector2(p[0], p[1]));
      let tris: number[][];
      try {
        tris = THREE.ShapeUtils.triangulateShape(contour, []);
      } catch {
        continue;
      }
      if (colFn) g.setCol(colFn(cx + cellSize / 2, cz + cellSize / 2));
      // smooth normals from the height field gradient
      const V = (P: THREE.Vector2) => {
        const y = fy(P.x, P.y);
        const gx = (fy(P.x + 0.25, P.y) - fy(P.x - 0.25, P.y)) / 0.5, gz = (fy(P.x, P.y + 0.25) - fy(P.x, P.y - 0.25)) / 0.5;
        const l = Math.hypot(gx, 1, gz), s = up ? 1 : -1;
        g.vert(P.x, y, P.y, (-gx / l) * s, (1 / l) * s, (-gz / l) * s, P.x, P.y);
      };
      for (const [ia, ib, ic] of tris) {
        const A = contour[ia], B = contour[ib], C = contour[ic];
        if (!A || !B || !C) continue;
        const ny = (B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y);
        if (ny > 0 === up) (V(A), V(B), V(C));
        else (V(A), V(C), V(B));
      }
    }
}
