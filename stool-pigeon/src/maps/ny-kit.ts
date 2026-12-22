import * as THREE from "three";

// Collects geometry into one buffer for each material, so the city draws in a few calls.
// at() sets a local frame: +z of the frame is the front of a prop.
type Buf = { p: number[]; n: number[]; c: number[]; u: number[] };
type V3 = [number, number, number];
export type Rect = [u0: number, v0: number, u1: number, v1: number];
const colors = new Map<string, THREE.Color>();
const rgb = (hex: string) => {
  let c = colors.get(hex);
  if (!c) colors.set(hex, (c = new THREE.Color(hex)));
  return c;
};

export function createKit(high: boolean) {
  const bufs = new Map<string, Buf>();
  let ox = 0, oy = 0, oz = 0, cs = 1, sn = 0;
  let mat = "card";
  const buf = () => {
    let b = bufs.get(mat);
    if (!b) bufs.set(mat, (b = { p: [], n: [], c: [], u: [] }));
    return b;
  };
  const vert = (b: Buf, x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, k: number, u: number, v: number) => {
    b.p.push(ox + x * cs + z * sn, oy + y, oz - x * sn + z * cs);
    b.n.push(nx * cs + nz * sn, ny, -nx * sn + nz * cs);
    b.c.push(c.r * k, c.g * k, c.b * k);
    b.u.push(u, v);
  };
  const normal = (a: V3, b: V3, c: V3): V3 => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  // Corners go counter-clockwise when seen from the front.
  const quad = (a: V3, b: V3, c: V3, d: V3, hex: string, r?: Rect, shade = 1, shadeLow = shade) => {
    const f = buf(), n = normal(a, b, c), col = rgb(hex);
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2, h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / 2;
    const [u0, v0, u1, v1] = r ?? [a[0] * 0.37, a[2] * 0.41, a[0] * 0.37 + w, a[2] * 0.41 + h];
    const e = (p: V3, u: number, v: number, k: number) => vert(f, p[0], p[1], p[2], n[0], n[1], n[2], col, k, u, v);
    e(a, u0, v0, shadeLow); e(b, u1, v0, shadeLow); e(c, u1, v1, shade);
    e(a, u0, v0, shadeLow); e(c, u1, v1, shade); e(d, u0, v1, shade);
  };
  const kit = {
    high,
    bufs,
    use(m: string) { mat = m; return kit; },
    at(x: number, z: number, ry: number, fn: () => void, y = 0) {
      const old = [ox, oy, oz, cs, sn];
      const nx = ox + x * cs + z * sn, nz = oz - x * sn + z * cs;
      const c = Math.cos(ry), s = Math.sin(ry);
      [ox, oy, oz, cs, sn] = [nx, oy + y, nz, cs * c - sn * s, sn * c + cs * s];
      fn();
      [ox, oy, oz, cs, sn] = old as [number, number, number, number, number];
    },
    small(fn: () => void) { if (high) fn(); },
    quad,
    // A card block with a cut edge that catches the light. b = edge size.
    box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: string, b = 0, top = hex) {
      const lo = y0 < 0.3 ? 0.62 : 0.88;
      const X0 = x0 + b, X1 = x1 - b, Z0 = z0 + b, Z1 = z1 - b, Y1 = y1 - b;
      quad([X0, y0, z1], [X1, y0, z1], [X1, Y1, z1], [X0, Y1, z1], hex, undefined, 1, lo);
      quad([X1, y0, z0], [X0, y0, z0], [X0, Y1, z0], [X1, Y1, z0], hex, undefined, 1, lo);
      quad([x1, y0, Z1], [x1, y0, Z0], [x1, Y1, Z0], [x1, Y1, Z1], hex, undefined, 0.94, lo);
      quad([x0, y0, Z0], [x0, y0, Z1], [x0, Y1, Z1], [x0, Y1, Z0], hex, undefined, 0.94, lo);
      quad([X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0], top);
      if (y0 > 0.25) quad([X0, y0, Z0], [X1, y0, Z0], [X1, y0, Z1], [X0, y0, Z1], hex, undefined, 0.6);
      if (!b) return;
      const e = 1.12;
      quad([X0, Y1, z1], [X1, Y1, z1], [X1, y1, Z1], [X0, y1, Z1], top, undefined, e);
      quad([X1, Y1, z0], [X0, Y1, z0], [X0, y1, Z0], [X1, y1, Z0], top, undefined, e);
      quad([x1, Y1, Z1], [x1, Y1, Z0], [X1, y1, Z0], [X1, y1, Z1], top, undefined, e);
      quad([x0, Y1, Z0], [x0, Y1, Z1], [X0, y1, Z1], [X0, y1, Z0], top, undefined, e);
      quad([X1, y0, z1], [x1, y0, Z1], [x1, Y1, Z1], [X1, Y1, z1], hex, undefined, 1, lo);
      quad([x0, y0, Z1], [X0, y0, z1], [X0, Y1, z1], [x0, Y1, Z1], hex, undefined, 1, lo);
      quad([x1, y0, Z0], [X1, y0, z0], [X1, Y1, z0], [x1, Y1, Z0], hex, undefined, 1, lo);
      quad([X0, y0, z0], [x0, y0, Z0], [x0, Y1, Z0], [X0, Y1, z0], hex, undefined, 1, lo);
    },
    // Upright round shape. r1 = top radius.
    cyl(x: number, y0: number, z: number, r0: number, y1: number, r1: number, hex: string, seg = 10, top = hex) {
      const f = buf(), c = rgb(hex), t = rgb(top), lo = y0 < 0.3 ? 0.65 : 0.9;
      const sl = (r0 - r1) / Math.max(0.01, y1 - y0), nl = Math.hypot(1, sl);
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
        const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
        const p = (s: number, k: number, r: number, y: number, sh: number, u: number, v: number) => vert(f, x + s * r, y, z + k * r, s / nl, sl / nl, k / nl, c, sh, u, v);
        p(sa, ca, r0, y0, lo, i / 4, 0); p(sb, cb, r0, y0, lo, (i + 1) / 4, 0); p(sb, cb, r1, y1, 1, (i + 1) / 4, y1 - y0);
        if (r1 > 0.001) {
          p(sa, ca, r0, y0, lo, i / 4, 0); p(sb, cb, r1, y1, 1, (i + 1) / 4, y1 - y0); p(sa, ca, r1, y1, 1, i / 4, y1 - y0);
          vert(f, x, y1, z, 0, 1, 0, t, 1, 0.5, 0.5); vert(f, x + sa * r1, y1, z + ca * r1, 0, 1, 0, t, 1, sa, ca); vert(f, x + sb * r1, y1, z + cb * r1, 0, 1, 0, t, 1, sb, cb);
        }
      }
    },
    ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, hex: string, seg = 9) {
      const f = buf(), c = rgb(hex), rows = Math.max(4, Math.round(seg * 0.6));
      const p = (i: number, j: number) => {
        const a = (i / seg) * Math.PI * 2, b = (j / rows) * Math.PI;
        const nx = Math.sin(b) * Math.sin(a), ny = Math.cos(b), nz = Math.sin(b) * Math.cos(a);
        vert(f, x + nx * rx, y + ny * ry, z + nz * rz, nx, ny, nz, c, 0.86 + ny * 0.14, i / 4, j / 4);
      };
      for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
        if (j < rows - 1) { p(i, j + 1); p(i + 1, j + 1); p(i, j); }
        if (j > 0 && j < rows - 1) { p(i + 1, j + 1); p(i + 1, j); p(i, j); }
      }
      for (let i = 0; i < seg; i++) { p(i, rows); p(i + 1, rows - 1); p(i, rows - 1); }
    },
    // A straight bar between two points.
    bar(a: V3, b: V3, r: number, hex: string) {
      const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1;
      const up: V3 = Math.abs(d[1]) / l > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let s: V3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
      const sl = Math.hypot(...s) || 1;
      s = [(s[0] / sl) * r, (s[1] / sl) * r, (s[2] / sl) * r];
      const w: V3 = [(s[1] * d[2] - s[2] * d[1]) / l, (s[2] * d[0] - s[0] * d[2]) / l, (s[0] * d[1] - s[1] * d[0]) / l];
      const at = (o: V3, i: number): V3 => {
        const k = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i & 3];
        return [o[0] + s[0] * k[0] + w[0] * k[1], o[1] + s[1] * k[0] + w[1] * k[1], o[2] + s[2] * k[0] + w[2] * k[1]];
      };
      for (let i = 0; i < 4; i++) quad(at(a, i + 1), at(a, i), at(b, i), at(b, i + 1), hex);
    },
    // Raised flat shape. Points go counter-clockwise when seen from above (x right, z down).
    prism(pts: [number, number][], y0: number, y1: number, hex: string, top = hex) {
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
        quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], hex, undefined, 1, y0 < 0.3 ? 0.65 : 0.9);
      }
      const f = buf(), c = rgb(top);
      for (let i = 1; i < n - 1; i++) for (const k of [0, i, i + 1]) vert(f, pts[k][0], y1, pts[k][1], 0, 1, 0, c, 1, pts[k][0] / 2, pts[k][1] / 2);
    },
    // Flat floor piece. The texture repeats in world units.
    floor(x0: number, z0: number, x1: number, z1: number, y: number, hex: string, size = 4) {
      quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex, [x0 / size, -z1 / size, x1 / size, -z0 / size]);
    },
    decal(x: number, z: number, w: number, d: number, hex: string, r: Rect, ry = 0, y = 0.05, k = 1) {
      kit.at(x, z, ry, () => quad([-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2], hex, r, k));
    },
    // Picture in the frame, front to +z. lean > 0 tips the face up to the camera.
    pic(x: number, y: number, z: number, w: number, h: number, r: Rect, hex = "#ffffff", lean = 0, k = 1) {
      const c = Math.cos(lean) * h, s = Math.sin(lean) * h;
      quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + c, z - s], [x - w / 2, y + c, z - s], hex, r, k);
    },
    // Glow that faces the fixed camera.
    glow(x: number, y: number, z: number, r: number, hex: string, rect: Rect, k = 1, ry = r) {
      const uy = 0.62 * ry, uz = -0.79 * ry;
      quad([x - r, y - uy, z - uz], [x + r, y - uy, z - uz], [x + r, y + uy, z + uz], [x - r, y + uy, z + uz], hex, rect, k);
    },
    geometry(name: string): THREE.BufferGeometry | null {
      const b = bufs.get(name);
      if (!b || !b.p.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(b.p), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(b.n), 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(b.c), 3));
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(b.u), 2));
      return g;
    },
  };
  return kit;
}
export type Kit = ReturnType<typeof createKit>;
