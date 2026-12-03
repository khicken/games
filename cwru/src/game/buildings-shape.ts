// Polygon helpers for footprints: orientation, oriented bounding box, inset, point-in-polygon,
// and decomposition into axis-aligned collider boxes.
import type { Collider, XZ } from "./contracts";

export function signedArea(p: XZ[]) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length;
    a += p[i][0] * p[j][1] - p[j][0] * p[i][1];
  }
  return a / 2;
}

// Returns a copy with positive signed area (outward normal of edge a->b is (dz, -dx)).
export function positive(p: XZ[]): XZ[] {
  return signedArea(p) >= 0 ? p.slice() : p.slice().reverse();
}
export function negative(p: XZ[]): XZ[] {
  return signedArea(p) <= 0 ? p.slice() : p.slice().reverse();
}

// Drop duplicate / closing points and nearly collinear vertices.
export function clean(p: XZ[]): XZ[] {
  let out: XZ[] = [];
  for (const q of p) {
    const l = out[out.length - 1];
    if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.15) out.push(q);
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 0.15) out.pop();
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      if (Math.abs(cr) / l < 0.08) {
        out = out.filter((_, k) => k !== i);
        changed = true;
        break;
      }
    }
  }
  return out;
}

export function centroid(p: XZ[]): XZ {
  let a = 0, cx = 0, cz = 0;
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length;
    const f = p[i][0] * p[j][1] - p[j][0] * p[i][1];
    a += f;
    cx += (p[i][0] + p[j][0]) * f;
    cz += (p[i][1] + p[j][1]) * f;
  }
  if (Math.abs(a) < 1e-6) {
    let x = 0, z = 0;
    for (const q of p) (x += q[0]), (z += q[1]);
    return [x / p.length, z / p.length];
  }
  return [cx / (3 * a), cz / (3 * a)];
}

export interface OBB {
  cx: number;
  cz: number;
  yaw: number; // Frame yaw: local +x runs along the long side (cos yaw, -sin yaw)
  L: number; // long side
  W: number; // short side
}

// Minimum-area oriented rectangle (rotating calipers over edge directions).
export function obb(p: XZ[]): OBB {
  let best: OBB | null = null, bestA = Infinity;
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length;
    const dx = p[j][0] - p[i][0], dz = p[j][1] - p[i][1];
    const l = Math.hypot(dx, dz);
    if (l < 0.5) continue;
    const ux = dx / l, uz = dz / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const q of p) {
      const a = q[0] * ux + q[1] * uz, b = -q[0] * uz + q[1] * ux;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const area = (a1 - a0) * (b1 - b0);
    if (area < bestA - 1e-6) {
      bestA = area;
      const am = (a0 + a1) / 2, bm = (b0 + b1) / 2;
      const cx = am * ux - bm * uz, cz = am * uz + bm * ux;
      let L = a1 - a0, W = b1 - b0, ax = ux, az = uz;
      if (W > L) {
        [L, W] = [W, L];
        ax = -uz;
        az = ux;
      }
      best = { cx, cz, yaw: Math.atan2(-az, ax), L, W };
    }
  }
  return best ?? { cx: p[0][0], cz: p[0][1], yaw: 0, L: 1, W: 1 };
}

export function pointInRing(p: XZ[], x: number, z: number) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const xi = p[i][0], zi = p[i][1], xj = p[j][0], zj = p[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function pointIn(outer: XZ[], holes: XZ[][] | undefined, x: number, z: number) {
  if (!pointInRing(outer, x, z)) return false;
  if (holes) for (const h of holes) if (pointInRing(h, x, z)) return false;
  return true;
}

// Offset a ring by d (positive = outward for a positive-area ring). Miter clamped.
export function offset(p: XZ[], d: number): XZ[] {
  const n = p.length, out: XZ[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n];
    let e1x = b[0] - a[0], e1z = b[1] - a[1], e2x = c[0] - b[0], e2z = c[1] - b[1];
    const l1 = Math.hypot(e1x, e1z) || 1, l2 = Math.hypot(e2x, e2z) || 1;
    e1x /= l1; e1z /= l1; e2x /= l2; e2z /= l2;
    // outward normals (dz, -dx)
    const n1x = e1z, n1z = -e1x, n2x = e2z, n2z = -e2x;
    let mx = n1x + n2x, mz = n1z + n2z;
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml; mz /= ml;
    const cos = Math.max(0.35, mx * n1x + mz * n1z);
    out.push([b[0] + (mx * d) / cos, b[1] + (mz * d) / cos]);
  }
  return out;
}

export function bounds(p: XZ[]) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const q of p) {
    x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]);
  }
  return { x0, x1, z0, z1 };
}

// Decompose a polygon (with holes) into axis-aligned boxes by scanlines: each row of height `cell` takes the
// exact inside spans at its center line; rows with the same spans merge into one taller box.
export function polyColliders(outer: XZ[], holes: XZ[][] | undefined, y0: number, y1: number, cell = 0.6): Collider[] {
  const b = bounds(outer);
  if (outer.length === 4 && !holes?.length) {
    const ax = outer.every((q) => Math.abs(q[0] - b.x0) < 0.05 || Math.abs(q[0] - b.x1) < 0.05);
    const az = outer.every((q) => Math.abs(q[1] - b.z0) < 0.05 || Math.abs(q[1] - b.z1) < 0.05);
    if (ax && az) return [{ minX: b.x0, maxX: b.x1, minY: y0, maxY: y1, minZ: b.z0, maxZ: b.z1 }];
  }
  const rings = [outer, ...(holes ?? [])];
  const nz = Math.max(1, Math.ceil((b.z1 - b.z0) / cell));
  const ch = (b.z1 - b.z0) / nz;
  const out: Collider[] = [];
  let open: Collider[] = [];
  const xs: number[] = [];
  for (let j = 0; j < nz; j++) {
    const z = b.z0 + (j + 0.5) * ch;
    xs.length = 0;
    for (const r of rings)
      for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
        const zi = r[i][1], zk = r[k][1];
        if (zi > z !== zk > z) xs.push(r[i][0] + ((z - zi) * (r[k][0] - r[i][0])) / (zk - zi));
      }
    xs.sort((p, q) => p - q);
    const next: Collider[] = [];
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const x0 = xs[i], x1 = xs[i + 1];
      if (x1 - x0 < 0.05) continue;
      const prev = open.find((c) => Math.abs(c.minX - x0) < 0.12 && Math.abs(c.maxX - x1) < 0.12);
      if (prev) {
        prev.maxZ = b.z0 + (j + 1) * ch;
        next.push(prev);
      } else {
        const c = { minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: b.z0 + j * ch, maxZ: b.z0 + (j + 1) * ch };
        out.push(c);
        next.push(c);
      }
    }
    open = next;
  }
  return out;
}
