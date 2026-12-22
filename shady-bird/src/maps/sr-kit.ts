import * as THREE from "three";

// Collects many small shapes and merges them into one mesh for each material.
export type Mat = "grass" | "paver" | "plank" | "felt" | "paint" | "wood" | "leaf" | "glass" | "glow" | "sign";
const TILE: Record<Mat, number> = { grass: 5, paver: 2.4, plank: 2.4, felt: 2, paint: 2.2, wood: 1.6, leaf: 1, glass: 1, glow: 1, sign: 0 };
const FLOOR = new Set<Mat>(["grass", "paver", "plank", "felt"]);

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export type Tex = ReturnType<typeof textures>;
export function textures() {
  const r = rng(7);
  const fibers = (g: CanvasRenderingContext2D, n: number, len: number, a: number) => {
    for (let i = 0; i < n; i++) {
      g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(40,30,20,${a})`;
      const x = r() * 512, y = r() * 512, t = r() * 6.3;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(t) * len, y + Math.sin(t) * len);
      g.stroke();
    }
  };
  const base = (c: string) => (g: CanvasRenderingContext2D) => { g.fillStyle = c; g.fillRect(0, 0, 512, 512); };
  const boards = (rows: number, dark: number) => (g: CanvasRenderingContext2D) => {
    const h = 512 / rows;
    for (let i = 0; i < rows; i++) {
      const v = 226 + r() * 26;
      g.fillStyle = `rgb(${v},${v - 3},${v - 7})`;
      g.fillRect(0, i * h, 512, h);
      for (let k = 0; k < 9; k++) {
        g.strokeStyle = `rgba(70,40,20,${0.05 + r() * 0.07})`;
        g.lineWidth = 1 + r() * 2;
        const y = i * h + r() * h;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(170, y + r() * 10 - 5, 340, y + r() * 10 - 5, 512, y);
        g.stroke();
      }
      g.fillStyle = `rgba(50,28,14,${dark})`;
      g.fillRect(0, i * h, 512, 3);
      g.fillRect(((i * 197) % 512), i * h, 3, h);
    }
  };
  return {
    grass: canvasTex(512, 512, (g) => {
      base("#eeeeee")(g);
      // Mow stripes, two for each tile.
      g.fillStyle = "rgba(255,255,255,.55)";
      g.fillRect(0, 0, 256, 512);
      fibers(g, 5200, 7, 0.1);
    }),
    paver: canvasTex(512, 512, (g) => {
      base("#c9c4bb")(g);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) {
        const v = 232 + r() * 23;
        g.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
        const x = i * 256 + (j % 2) * 128;
        for (const o of [0, -512]) { g.beginPath(); g.roundRect(x + o + 3, j * 128 + 3, 250, 122, 10); g.fill(); }
      }
      fibers(g, 1500, 4, 0.06);
    }),
    plank: canvasTex(512, 512, boards(6, 0.32)),
    wood: canvasTex(512, 512, boards(5, 0.18)),
    felt: canvasTex(512, 512, (g) => { base("#f4f4f4")(g); fibers(g, 5000, 9, 0.07); }),
    paint: canvasTex(512, 512, (g) => { base("#f7f7f7")(g); fibers(g, 1400, 26, 0.035); }),
  };
}

// A box with cut edges. The small faces catch the sun, so it reads as cut card and wood.
function cutBox(w: number, h: number, d: number, e: number): THREE.BufferGeometry {
  const a = w / 2, b = h / 2, c = d / 2, q = Math.min(e, a * 0.45, b * 0.45, c * 0.45);
  const out: number[] = [];
  const n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const tri = (p: number[], s: number[], t: number[]) => {
    u.set(s[0] - p[0], s[1] - p[1], s[2] - p[2]);
    v.set(t[0] - p[0], t[1] - p[1], t[2] - p[2]);
    n.crossVectors(u, v);
    if (n.x * p[0] + n.y * p[1] + n.z * p[2] < 0) out.push(...p, ...t, ...s);
    else out.push(...p, ...s, ...t);
  };
  const quad = (p: number[], s: number[], t: number[], o: number[]) => { tri(p, s, t); tri(p, t, o); };
  // Corner points: X on the x face, Y on the y face, Z on the z face.
  const X = (i: number, j: number, k: number) => [i * a, j * (b - q), k * (c - q)];
  const Y = (i: number, j: number, k: number) => [i * (a - q), j * b, k * (c - q)];
  const Z = (i: number, j: number, k: number) => [i * (a - q), j * (b - q), k * c];
  for (const s of [-1, 1]) {
    quad(X(s, -1, -1), X(s, 1, -1), X(s, 1, 1), X(s, -1, 1));
    quad(Y(-1, s, -1), Y(1, s, -1), Y(1, s, 1), Y(-1, s, 1));
    quad(Z(-1, -1, s), Z(1, -1, s), Z(1, 1, s), Z(-1, 1, s));
    for (const t of [-1, 1]) {
      quad(X(s, t, -1), X(s, t, 1), Y(s, t, 1), Y(s, t, -1));
      quad(X(s, -1, t), X(s, 1, t), Z(s, 1, t), Z(s, -1, t));
      quad(Y(-1, s, t), Y(1, s, t), Z(1, s, t), Z(-1, s, t));
      for (const o of [-1, 1]) tri(X(s, t, o), Y(s, t, o), Z(s, t, o));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

export type Turn = { rx?: number; ry?: number; rz?: number; edge?: number };
type Batch = { p: number[]; n: number[]; u: number[]; c: number[] };
export type Kit = ReturnType<typeof createKit>;

export function createKit(sway: { value: number }) {
  const batches = new Map<Mat, Batch>();
  const m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), q4 = new THREE.Quaternion(), eu = new THREE.Euler();
  const pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), n = new THREE.Vector3(), col = new THREE.Color();
  const r = rng(99);
  const stack: THREE.Matrix4[] = [];
  let parent: THREE.Matrix4 | null = null;

  // y is the bottom of the shape for box, cyl and cone, and the center for ball.
  function add(mat: Mat, geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, t: Turn = {}, shade = !FLOOR.has(mat)) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    let b = batches.get(mat);
    if (!b) batches.set(mat, (b = { p: [], n: [], u: [], c: [] }));
    eu.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, "YXZ");
    m4.compose(pos.set(x, y, z), q4.setFromEuler(eu), one);
    if (parent) m4.premultiply(parent);
    nm.getNormalMatrix(m4);
    const gp = g.attributes.position, gn = g.attributes.normal, gu = g.attributes.uv, k = 1 / (TILE[mat] || 1);
    col.set(color);
    const j = FLOOR.has(mat) || mat === "sign" || mat === "glow" ? 1 : 0.95 + r() * 0.1;
    for (let i = 0; i < gp.count; i++) {
      p.fromBufferAttribute(gp, i).applyMatrix4(m4);
      n.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize();
      b.p.push(p.x, p.y, p.z);
      b.n.push(n.x, n.y, n.z);
      if (mat === "sign") b.u.push(gu.getX(i), gu.getY(i));
      else if (Math.abs(n.y) > 0.6) b.u.push(p.x * k, p.z * k);
      else if (Math.abs(n.x) > Math.abs(n.z)) b.u.push(p.z * k, p.y * k);
      else b.u.push(p.x * k, p.y * k);
      // Darker near the ground: cheap contact shade.
      const s = j * (shade && mat !== "glow" && mat !== "sign" ? 0.72 + 0.28 * Math.min(1, Math.max(0, p.y) / 0.7) : 1);
      b.c.push(col.r * s, col.g * s, col.b * s);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  }
  const kit = {
    add,
    rnd: r,
    // Local frame for a prop: everything in fn is relative to (x, y, z) and turned by ry.
    at(x: number, y: number, z: number, ry: number, fn: () => void, s = 1) {
      const m = new THREE.Matrix4().makeRotationY(ry).scale(one.clone().multiplyScalar(s)).setPosition(x, y, z);
      if (parent) m.premultiply(parent);
      if (parent) stack.push(parent);
      parent = m;
      fn();
      parent = stack.pop() ?? null;
    },
    box(mat: Mat, color: string, x: number, y: number, z: number, w: number, h: number, d: number, t: Turn = {}) {
      // The cut edge does not show on a thin part, and it costs 32 triangles.
      const g = Math.min(w, h, d) < 0.1 ? new THREE.BoxGeometry(w, h, d) : cutBox(w, h, d, t.edge ?? 0.05);
      if (!t.rx && !t.rz) add(mat, g, color, x, y + h / 2, z, t);
      else { g.translate(0, h / 2, 0); add(mat, g, color, x, y, z, t); }
    },
    cyl(mat: Mat, color: string, x: number, y: number, z: number, r0: number, r1: number, h: number, seg = 12, t: Turn = {}) {
      const g = new THREE.CylinderGeometry(r1, r0, h, seg);
      g.translate(0, h / 2, 0);
      add(mat, g, color, x, y, z, t);
    },
    ball(mat: Mat, color: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, seg = 10) {
      const g = new THREE.SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.65)));
      g.scale(rx, ry, rz);
      add(mat, g, color, x, y, z);
    },
    ring(mat: Mat, color: string, x: number, y: number, z: number, rad: number, tube: number, t: Turn = { rx: Math.PI / 2 }, seg = 20, arc = Math.PI * 2) {
      add(mat, new THREE.TorusGeometry(rad, tube, 6, seg, arc), color, x, y, z, t);
    },
    // Lumpy ball for leaves and rocks. Hard faces look like cut felt.
    lump(mat: Mat, color: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, detail = 1, rough = 0.16) {
      const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position, s = r() * 50;
      for (let i = 0; i < a.count; i++) {
        p.fromBufferAttribute(a, i);
        const f = 1 + rough * Math.sin(p.x * 5.1 + s) * Math.cos(p.y * 4.3 + s * 1.7) + rough * 0.6 * Math.sin(p.z * 7.7 + s * 2.3);
        a.setXYZ(i, p.x * f * rx, p.y * f * ry, p.z * f * rz);
      }
      g.computeVertexNormals();
      add(mat, g, color, x, y, z);
    },
    // Flat ground shape from [x, z] points.
    flat(mat: Mat, color: string, y: number, shape: THREE.Shape, seg = 8) {
      const g = new THREE.ShapeGeometry(shape, seg);
      g.rotateX(-Math.PI / 2);
      add(mat, g, color, 0, y, 0);
    },
    rug(mat: Mat, color: string, y: number, x0: number, z0: number, x1: number, z1: number, rad = 0.4) {
      kit.flat(mat, color, y, roundRect(x0, z0, x1, z1, rad), 5);
    },
    disc(mat: Mat, color: string, y: number, x: number, z: number, rad: number, inner = 0, seg = 40) {
      const g = inner ? new THREE.RingGeometry(inner, rad, seg) : new THREE.CircleGeometry(rad, seg);
      g.rotateX(-Math.PI / 2);
      add(mat, g, color, x, y, z);
    },
    build(root: THREE.Object3D, tex: Tex, signTex: THREE.Texture | null = null) {
      const free: { dispose(): void }[] = [];
      for (const [name, b] of batches) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(b.u, 2));
        g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3));
        let m: THREE.Material;
        if (name === "glow") m = new THREE.MeshBasicMaterial({ vertexColors: true });
        else if (name === "sign") m = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8, emissive: "#ffffff", emissiveMap: signTex, emissiveIntensity: 0.18 });
        else if (name === "glass") m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.38, roughness: 0.15, depthWrite: false });
        else if (name === "leaf") {
          m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
          m.onBeforeCompile = (s) => {
            s.uniforms.uSway = sway;
            s.vertexShader = "uniform float uSway;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
              float sw = max(position.y - .3, 0.) * .022;
              transformed.x += sin(uSway * 1.5 + position.x * .7 + position.z * .5) * sw;
              transformed.z += cos(uSway * 1.1 + position.x * .4) * sw * .6;`);
          };
        } else m = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex[name as keyof Tex], roughness: name === "plank" ? 0.72 : 0.9 });
        const mesh = new THREE.Mesh(g, m);
        mesh.name = `sr-${name}`;
        mesh.castShadow = !FLOOR.has(name) && name !== "glass" && name !== "glow" && name !== "sign";
        mesh.receiveShadow = name !== "glow";
        root.add(mesh);
        free.push(g, m);
      }
      batches.clear();
      return free;
    },
  };
  return kit;
}

export function roundRect(x0: number, z0: number, x1: number, z1: number, rad: number): THREE.Shape {
  return new THREE.Shape(round([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], rad));
}
// Rounds the corners of a polygon. Returns shape points (x, -z).
export function round(pts: [number, number][], rad: number | number[]): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const q = Math.min(Array.isArray(rad) ? rad[i] : rad, la / 2, lc / 2);
    const s = [b[0] + ((a[0] - b[0]) / la) * q, b[1] + ((a[1] - b[1]) / la) * q];
    const e = [b[0] + ((c[0] - b[0]) / lc) * q, b[1] + ((c[1] - b[1]) / lc) * q];
    if (q < 0.01) { out.push(new THREE.Vector2(b[0], -b[1])); continue; }
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, u = 1 - t;
      out.push(new THREE.Vector2(u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], -(u * u * s[1] + 2 * u * t * b[1] + t * t * e[1])));
    }
  }
  return out;
}
