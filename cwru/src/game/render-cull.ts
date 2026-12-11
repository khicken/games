// Culling: what keeps the whole 1.5 km campus out of every frame.
//
// Most of the world is built as a few huge objects (one mesh per building material, one per path surface, one
// InstancedMesh per tree part) so that draw calls stay low. The price was that nothing could be skipped: three
// culls whole objects only, so every triangle on campus was drawn in every pass, behind you or not.
// This file culls *inside* those objects without splitting them:
//
//  * Chunks   - a big static mesh has its triangles sorted into 64 m cells once. Before each draw (main, mirror or
//               shadow pass) the cells are tested against that pass's camera and only the visible runs are drawn,
//               the first through three and the rest with one WEBGL_multi_draw call. Nothing about the mesh, its
//               shader or its material changes.
//  * Instances - an InstancedMesh that its owner fills now and then is copied, and only the instances in the view
//               wedge (or whose shadow can fall in it) are kept in the buffer. Refreshed when the view turns or moves.
//               Owners keep calling setMatrixAt / count / needsUpdate as usual; a version bump is noticed here.
//
// Objects are picked up by scanning the scene, so late (staged) additions work too. An object can opt out with
// userData.noCull, and can ask to be told the view before every frame with userData.onView(view).

import * as THREE from "three";

/** Triangles below this are not worth chunking; nor are meshes narrower than MIN_EXTENT metres. */
const MIN_TRIS = 3000;
const MIN_EXTENT = 160;
const CELL = 64;
/** Instances are refreshed when the view turns this far (rad) or moves this far (m); the wedge is wider by as much. */
const TURN = 0.2;
const MOVE = 9;
/** Detail that cannot be made out past this many metres (scaled up when the camera is high above the ground). */
const FAR_LIMIT: Record<string, number> = { "rail-ties": 240, "street-solid": 420, "street-signs": 420, "street-fences": 420, "bridge-metal": 450, "details-solid": 420, "details-near": 170, "details-signs": 360, "details-ground": 170 };
/** Main-view distance limits for instanced detail. */
const INST_LIMIT: Record<string, number> = { "rail-ties": 240, "parked-bike": 220, "parked-scooter": 220 };

/** The view an owner sees in userData.onView: is a vertical cylinder at (x, y, z) inside the side planes? */
export interface CullView {
  camera: THREE.PerspectiveCamera;
  x: number;
  y: number;
  z: number;
  sees(x: number, y: number, z: number, r: number): boolean;
}

interface ShadowView {
  /** Light-space axes, focus point, half width; light = direction towards the sun. */
  right: THREE.Vector3;
  up: THREE.Vector3;
  at: THREE.Vector3;
  range: number;
  light: THREE.Vector3;
}

/** userData.cullSource: for owners that change single instances; they write here instead of into the mesh. */
interface CullSource {
  src: Float32Array;
  count: number;
  version: number;
}

/** Side planes of a view (no top/bottom: the lake mirror sees the same wedge flipped). */
class Wedge implements CullView {
  camera = null as unknown as THREE.PerspectiveCamera;
  x = 0;
  y = 0;
  z = 0;
  private lx = 0;
  private ly = 0;
  private lz = 0;
  private rx = 0;
  private ry = 0;
  private rz = 0;
  set(cam: THREE.PerspectiveCamera, slack: number, back: number) {
    const e = cam.matrixWorld.elements;
    const fx = -e[8], fy = -e[9], fz = -e[10];
    this.camera = cam;
    this.x = e[12] - fx * back;
    this.y = e[13] - fy * back;
    this.z = e[14] - fz * back;
    // half the diagonal of the view would be needed if the camera rolled; it never does
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect / cam.zoom;
    const h = Math.min(1.5, Math.atan(t) + slack), c = Math.cos(h), s = Math.sin(h);
    this.lx = e[0] * c + fx * s;
    this.ly = e[1] * c + fy * s;
    this.lz = e[2] * c + fz * s;
    this.rx = -e[0] * c + fx * s;
    this.ry = -e[1] * c + fy * s;
    this.rz = -e[2] * c + fz * s;
  }
  sees(x: number, y: number, z: number, r: number) {
    x -= this.x;
    y -= this.y;
    z -= this.z;
    return x * this.lx + y * this.ly + z * this.lz > -r && x * this.rx + y * this.ry + z * this.rz > -r;
  }
}

interface MultiDraw {
  multiDrawElementsWEBGL(mode: number, counts: Int32Array, co: number, type: number, offsets: Int32Array, oo: number, n: number): void;
  multiDrawArraysWEBGL(mode: number, firsts: Int32Array, fo: number, counts: Int32Array, co: number, n: number): void;
}

type AnyAttr = THREE.BufferAttribute;

function spread(v: number) {
  v &= 0xffff;
  v = (v | (v << 8)) & 0x00ff00ff;
  v = (v | (v << 4)) & 0x0f0f0f0f;
  v = (v | (v << 2)) & 0x33333333;
  return (v | (v << 1)) & 0x55555555;
}

/** Cells of a sorted geometry: bounds [minx,miny,minz,maxx,maxy,maxz] and [start,count] per cell; u32 = index width. */
interface Cells {
  box: Float32Array;
  start: Int32Array;
  count: Int32Array;
  n: number;
  u32: boolean;
}

/** For geo-pack.ts, which frees the arrays after upload: sort now, so the culler finds the cells ready later. */
export function prepareCells(geo: THREE.BufferGeometry) {
  const tris = (geo.index ? geo.index.count : geo.getAttribute("position").count) / 3;
  geo.userData.cells = tris >= MIN_TRIS && !geo.groups.length ? chunkGeometry(geo) : null;
}

/** Sort a geometry's triangles into cells (in place). */
function chunkGeometry(geo: THREE.BufferGeometry): Cells | null {
  const pos = geo.getAttribute("position") as AnyAttr;
  const index = geo.index;
  const verts = index ? index.count : pos.count, tris = (verts / 3) | 0;
  const pa = pos.array, st = pos.itemSize, plain = !pos.normalized;
  const px = (v: number) => (plain ? pa[v * st] : pos.getX(v)), py = (v: number) => (plain ? pa[v * st + 1] : pos.getY(v)), pz = (v: number) => (plain ? pa[v * st + 2] : pos.getZ(v));
  const ia = index?.array;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let v = 0; v < pos.count; v++) {
    const x = px(v), z = pz(v);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  if (!(Math.max(maxX - minX, maxZ - minZ) > MIN_EXTENT)) return null;
  // cell of each triangle, in Morton order so neighbouring cells are neighbours in the buffer
  const cellOf = new Uint32Array(tris);
  const ids = new Map<number, number>();
  for (let t = 0; t < tris; t++) {
    const a = ia ? ia[t * 3] : t * 3, b = ia ? ia[t * 3 + 1] : t * 3 + 1, c = ia ? ia[t * 3 + 2] : t * 3 + 2;
    const cx = ((px(a) + px(b) + px(c)) / 3 - minX) / CELL, cz = ((pz(a) + pz(b) + pz(c)) / 3 - minZ) / CELL;
    const key = spread(cx | 0) | (spread(cz | 0) << 1);
    cellOf[t] = key;
    ids.set(key, (ids.get(key) ?? 0) + 1);
  }
  const keys = [...ids.keys()].sort((a, b) => a - b), n = keys.length;
  const start = new Int32Array(n), count = new Int32Array(n), next = new Int32Array(n);
  const slot = new Map<number, number>();
  let at = 0;
  keys.forEach((k, i) => {
    slot.set(k, i);
    start[i] = at * 3;
    count[i] = ids.get(k)! * 3;
    next[i] = at;
    at += ids.get(k)!;
  });
  const order = new Uint32Array(tris); // new triangle -> old triangle
  const box = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) box.fill(Infinity, i * 6, i * 6 + 3), box.fill(-Infinity, i * 6 + 3, i * 6 + 6);
  for (let t = 0; t < tris; t++) {
    const i = slot.get(cellOf[t])!;
    order[next[i]++] = t;
    for (let k = 0; k < 3; k++) {
      const v = ia ? ia[t * 3 + k] : t * 3 + k, x = px(v), y = py(v), z = pz(v), o = i * 6;
      if (x < box[o]) box[o] = x;
      if (y < box[o + 1]) box[o + 1] = y;
      if (z < box[o + 2]) box[o + 2] = z;
      if (x > box[o + 3]) box[o + 3] = x;
      if (y > box[o + 4]) box[o + 4] = y;
      if (z > box[o + 5]) box[o + 5] = z;
    }
  }
  const reorder = (attr: AnyAttr, k: number) => {
    // k numbers per triangle
    const src = attr.array, dst = src.slice() as typeof src;
    for (let t = 0; t < tris; t++) {
      const o = order[t] * k, p = t * k;
      for (let j = 0; j < k; j++) src[p + j] = dst[o + j];
    }
    attr.needsUpdate = true;
  };
  if (index) reorder(index, 3);
  else for (const a of Object.values(geo.attributes)) reorder(a as AnyAttr, (a as AnyAttr).itemSize * 3);
  return { box, start, count, n, u32: ia instanceof Uint32Array };
}

const _m = new THREE.Matrix4();

export interface Culler {
  /** Light-space box of the shadow map, set by render.ts every frame. */
  shadow: ShadowView;
  /** Triangles sorted / instances tracked, for debugging. */
  stats(): { chunked: number; instanced: number };
  dispose(): void;
}

export function createCuller(renderer: THREE.WebGLRenderer, scene: THREE.Scene, mainCam: THREE.PerspectiveCamera): Culler {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const multi = gl.getExtension("WEBGL_multi_draw") as MultiDraw | null;
  const shadow: ShadowView = { right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 0, 1), at: new THREE.Vector3(), range: 100, light: new THREE.Vector3(0, 1, 0) };

  // ---- planes of the camera being drawn (cached; recomputed when the camera or the frame changes) ----
  const planes = new Float64Array(24);
  const setPlanes = (cam: THREE.Camera) => {
    const e = _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
    // left, right, bottom, top, far (near is left out: it only ever rejects the cell you stand in)
    for (let i = 0; i < 5; i++) {
      const axis = i >> 1, s = i % 2 || i === 4 ? -1 : 1;
      const o = i * 4;
      for (let k = 0; k < 4; k++) planes[o + k] = e[k * 4 + 3] + s * e[k * 4 + (i === 4 ? 2 : axis)];
    }
  };
  let planeCam: THREE.Camera | null = null;
  // Oblique near planes (the lake mirror) bend the far plane, so only perspective views without one use it.
  let nPlanes = 4;
  const usePlanes = (cam: THREE.Camera) => {
    if (planeCam === cam) return;
    planeCam = cam;
    setPlanes(cam);
    nPlanes = cam === mainCam ? 5 : 4;
  };
  const boxIn = (b: Float32Array, o: number) => {
    for (let i = 0; i < nPlanes; i++) {
      const q = i * 4, nx = planes[q], ny = planes[q + 1], nz = planes[q + 2];
      if (nx * b[nx > 0 ? o + 3 : o] + ny * b[ny > 0 ? o + 4 : o + 1] + nz * b[nz > 0 ? o + 5 : o + 2] + planes[q + 3] < 0) return false;
    }
    return true;
  };

  // ---- chunked static meshes ----
  let limitK = 1; // distance limits grow with altitude (map, title and aerial views)
  let eyeX = 0, eyeZ = 0;
  let chunked = 0;
  const chunk = (mesh: THREE.Mesh) => {
    const geo = mesh.geometry;
    const c = geo.userData.cells !== undefined ? (geo.userData.cells as Cells | null) : chunkGeometry(geo);
    if (!c) return;
    chunked++;
    const limit = FAR_LIMIT[mesh.name] ?? Infinity;
    const firsts = new Int32Array(c.n + 1), counts = new Int32Array(c.n + 1);
    let runs = 0;
    const select = (cam: THREE.Camera, far: number) => {
      runs = 0;
      if (mesh.geometry !== geo) return;
      usePlanes(cam);
      let end = -1;
      const f2 = far * far;
      for (let i = 0; i < c.n; i++) {
        const o = i * 6;
        if (!boxIn(c.box, o)) continue;
        if (far < Infinity) {
          const dx = Math.max(c.box[o] - eyeX, 0, eyeX - c.box[o + 3]), dz = Math.max(c.box[o + 2] - eyeZ, 0, eyeZ - c.box[o + 5]);
          if (dx * dx + dz * dz > f2) continue;
        }
        if (c.start[i] === end) counts[runs - 1] += c.count[i];
        else {
          firsts[runs] = c.start[i];
          counts[runs++] = c.count[i];
        }
        end = c.start[i] + c.count[i];
      }
      geo.drawRange.start = runs ? firsts[0] : 0;
      geo.drawRange.count = runs ? counts[0] : 0;
    };
    const rest = () => {
      // program, vertex array and state are still bound from the first run
      if (runs > 1) {
        const n = runs - 1, idx = geo.index;
        const type = idx ? (c.u32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT) : 0, bytes = idx ? (c.u32 ? 4 : 2) : 1;
        let total = 0;
        for (let i = 1; i <= n; i++) total += counts[i];
        if (idx) for (let i = 1; i <= n; i++) firsts[i] *= bytes;
        if (multi) {
          if (idx) multi.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 1, type, firsts, 1, n);
          else multi.multiDrawArraysWEBGL(gl.TRIANGLES, firsts, 1, counts, 1, n);
          renderer.info.update(total, gl.TRIANGLES, 1);
        } else
          for (let i = 1; i <= n; i++) {
            if (idx) gl.drawElements(gl.TRIANGLES, counts[i], type, firsts[i]);
            else gl.drawArrays(gl.TRIANGLES, firsts[i], counts[i]);
            renderer.info.update(counts[i], gl.TRIANGLES, 1);
          }
      }
      runs = 0;
      geo.drawRange.start = 0;
      geo.drawRange.count = Infinity;
    };
    mesh.onBeforeRender = (_r, _s, cam) => select(cam, limit * limitK);
    mesh.onAfterRender = rest;
    mesh.onBeforeShadow = (_r, _o, _c, shadowCam) => select(shadowCam, Infinity);
    mesh.onAfterShadow = rest;
  };

  // ---- instanced meshes ----
  interface Inst {
    mesh: THREE.InstancedMesh;
    /** Owner-written buffers and our copies of them. */
    attrs: { attr: THREE.InstancedBufferAttribute; src: Float32Array; size: number }[];
    spheres: Float32Array;
    n: number; // instances the owner asked for
    casting: number; // of those kept, the first this many cast shadows
    version: number;
    srcVersion: number;
    limit: number;
    busy: number; // frames in a row the owner rewrote it
    off: boolean;
    vis: Int32Array;
  }
  const insts: Inst[] = [];
  // three's own depth material is shared by plain, skinned and instanced casters, which makes it look its program up
  // again at every switch between them; instanced casters get their own (with and without a colour per instance)
  const depthMats = [new THREE.MeshDepthMaterial(), new THREE.MeshDepthMaterial()];
  const giveDepth = (mesh: THREE.InstancedMesh) => {
    const m = mesh.material as THREE.Material;
    if (mesh.castShadow && !mesh.customDepthMaterial && !Array.isArray(m) && !m.alphaTest && !m.alphaToCoverage) mesh.customDepthMaterial = depthMats[mesh.instanceColor ? 1 : 0];
  };
  const adopt = (mesh: THREE.InstancedMesh) => {
    const geo = mesh.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const cap = mesh.instanceMatrix.count;
    const list = [mesh.instanceMatrix, mesh.instanceColor, ...Object.values(geo.attributes)].filter((a): a is THREE.InstancedBufferAttribute => !!(a as THREE.InstancedBufferAttribute)?.isInstancedBufferAttribute);
    for (const a of list) a.setUsage(THREE.DynamicDrawUsage); // refilled as the view turns
    const it: Inst = {
      mesh,
      attrs: list.map((attr) => ({ attr, src: new Float32Array(attr.array.length), size: attr.itemSize })),
      spheres: new Float32Array(cap * 4),
      n: 0,
      casting: 0,
      version: -1,
      srcVersion: -1,
      limit: INST_LIMIT[mesh.name] ?? Infinity,
      busy: 0,
      off: false,
      vis: new Int32Array(cap),
    };
    insts.push(it);
    mesh.frustumCulled = false;
    let all = 0;
    if (mesh.castShadow) {
      mesh.onBeforeShadow = () => {
        all = mesh.count;
        if (!it.off) mesh.count = it.casting;
      };
      mesh.onAfterShadow = () => {
        mesh.count = all;
      };
    }
  };
  const release = (it: Inst) => {
    // the owner rewrites this one every frame: leave it alone from now on
    it.off = true;
    for (const { attr } of it.attrs) attr.clearUpdateRanges();
  };
  const snapshot = (it: Inst) => {
    const { mesh } = it;
    const own = mesh.userData.cullSource as CullSource | undefined;
    it.n = own ? own.count : mesh.count;
    // setColorAt creates the colour buffer on first use
    const ic = mesh.instanceColor;
    if (ic && !it.attrs.some((a) => a.attr === ic)) it.attrs.push({ attr: ic, src: new Float32Array(ic.array.length), size: ic.itemSize });
    for (const { attr, src } of it.attrs) src.set(own && attr === mesh.instanceMatrix ? own.src : (attr.array as Float32Array));
    if (own) it.srcVersion = own.version;
    const s = mesh.geometry.boundingSphere!, e = it.attrs[0].src;
    for (let i = 0; i < it.n; i++) {
      const o = i * 16;
      const sx = Math.hypot(e[o], e[o + 1], e[o + 2]), sy = Math.hypot(e[o + 4], e[o + 5], e[o + 6]), sz = Math.hypot(e[o + 8], e[o + 9], e[o + 10]);
      const c = s.center;
      it.spheres[i * 4] = e[o] * c.x + e[o + 4] * c.y + e[o + 8] * c.z + e[o + 12];
      it.spheres[i * 4 + 1] = e[o + 1] * c.x + e[o + 5] * c.y + e[o + 9] * c.z + e[o + 13];
      it.spheres[i * 4 + 2] = e[o + 2] * c.x + e[o + 6] * c.y + e[o + 10] * c.z + e[o + 14];
      it.spheres[i * 4 + 3] = s.radius * Math.max(sx, sy, sz);
    }
  };
  const wedge = new Wedge();
  const select = (it: Inst) => {
    const { mesh, spheres: s, vis } = it;
    const cast = mesh.castShadow && renderer.shadowMap.enabled;
    const lim = it.limit * limitK;
    const { right: R, up: U, at: A, light: L } = shadow;
    const range = shadow.range + MOVE;
    const ly = Math.max(0.12, L.y);
    let n = 0, tail = it.n;
    // casters first; the rest are collected from the back of `vis`
    for (let i = 0; i < it.n; i++) {
      const x = s[i * 4], y = s[i * 4 + 1], z = s[i * 4 + 2], r = s[i * 4 + 3];
      const dx = x - wedge.x, dz = z - wedge.z;
      if (lim < Infinity && dx * dx + dz * dz > lim * lim) continue;
      if (cast) {
        const ax = x - A.x, ay = y - A.y, az = z - A.z;
        if (Math.abs(ax * R.x + ay * R.y + az * R.z) < range + r && Math.abs(ax * U.x + ay * U.y + az * U.z) < range + r) {
          const half = Math.min(60, (2 * r) / ly) / 2;
          if (wedge.sees(x - L.x * half, y - L.y * half, z - L.z * half, r + half)) {
            vis[n++] = i;
            continue;
          }
        }
      }
      if (wedge.sees(x, y, z, r)) vis[--tail] = i;
    }
    it.casting = n;
    const extra = it.n - tail;
    vis.copyWithin(n, tail, it.n);
    n += extra;
    for (const { attr, src, size } of it.attrs) {
      const dst = attr.array as Float32Array;
      for (let k = 0; k < n; k++) {
        const o = vis[k] * size, p = k * size;
        for (let j = 0; j < size; j++) dst[p + j] = src[o + j];
      }
      attr.clearUpdateRanges();
      if (n) {
        attr.addUpdateRange(0, n * size);
        attr.needsUpdate = true;
      }
    }
    mesh.count = n;
    it.version = mesh.instanceMatrix.version;
  };

  // ---- scan ----
  const seen = new WeakSet<THREE.Object3D>();
  const views: ((v: CullView) => void)[] = [];
  // Small single objects (booth banners, microphones, trash) get no drawing at all once they are a few pixels big.
  // Layers, not visible: owners switch visible on and off themselves.
  const small: { o: THREE.Mesh; r: number }[] = [];
  const hideSmall = () => {
    for (const { o, r } of small) {
      const e = o.matrixWorld.elements;
      const d = Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z);
      o.layers.mask = d > Math.max(60, r * 250) ? 0 : 1;
    }
  };
  const identity = (m: THREE.Matrix4) => {
    const e = m.elements;
    return e[0] === 1 && e[5] === 1 && e[10] === 1 && e[12] === 0 && e[13] === 0 && e[14] === 0;
  };
  const look = (o: THREE.Object3D) => {
    if (o.name === "avatar") return;
    if (!seen.has(o)) {
      seen.add(o);
      if (o.userData.onView) views.push(o.userData.onView);
      const m = o as THREE.Mesh;
      if ((o as THREE.InstancedMesh).isInstancedMesh) giveDepth(o as THREE.InstancedMesh);
      // glass: one draw instead of back faces then front faces (which also makes three look the program up twice a frame)
      if (m.isMesh && !Array.isArray(m.material) && m.material.transparent && m.material.side === THREE.DoubleSide) m.material.forceSinglePass = true;
      if (m.isMesh && !o.userData.noCull && !(o as THREE.InstancedMesh).isInstancedMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh && o.frustumCulled && o.layers.mask === 1 && m.geometry?.getAttribute("position")) {
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const r = m.geometry.boundingSphere!.radius * o.matrixWorld.getMaxScaleOnAxis();
        // (the far limit is measured to the object's own origin, so only for meshes modelled around it)
        if (r > 0 && r < 3 && m.geometry.boundingSphere!.center.length() < r * 4) small.push({ o: m, r });
      }
      if (m.isMesh && !o.userData.noCull && m.geometry && identity(o.matrixWorld)) {
        const mat = m.material as THREE.Material;
        const im = o as THREE.InstancedMesh;
        if (im.isInstancedMesh) {
          if (im.instanceMatrix.usage === THREE.StaticDrawUsage && im.instanceMatrix.count > 12) adopt(im);
        } else if (!Array.isArray(mat) && !(o as THREE.SkinnedMesh).isSkinnedMesh && !Object.hasOwn(o, "onBeforeRender")) {
          const g = m.geometry, p = g.getAttribute("position") as AnyAttr | undefined;
          const tris = (g.index ? g.index.count : (p?.count ?? 0)) / 3;
          const simple = p && !(p as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !(g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry && !g.groups.length && (g.userData.cells !== undefined || p.array?.length > 0);
          if (simple && tris >= MIN_TRIS) chunk(m);
        }
      }
    }
    const ch = o.children;
    for (let i = 0; i < ch.length; i++) look(ch[i]);
  };

  // ---- every frame, before three walks the scene ----
  let frame = 0;
  const built = new THREE.Vector3(), builtDir = new THREE.Vector3(0, 0, 0), builtFocus = new THREE.Vector3(), builtSun = new THREE.Vector3();
  let builtFov = 0, builtRange = 0, builtK = 0;
  const dir = new THREE.Vector3(), eye = new THREE.Vector3();
  const exact = new Wedge();
  scene.onBeforeRender = (_r, _s, camera) => {
    planeCam = null;
    if ((camera as THREE.Camera) !== mainCam) return;
    if (frame % 60 === 0) look(scene);
    eye.setFromMatrixPosition(mainCam.matrixWorld);
    eyeX = eye.x;
    eyeZ = eye.z;
    if (frame++ % 20 === 0) hideSmall();
    dir.set(0, 0, -1).transformDirection(mainCam.matrixWorld);
    limitK = Math.max(1, Math.min(4, (eye.y - shadow.at.y) / 18));
    exact.set(mainCam, 0.02, 0.5);
    for (const f of views) f(exact);

    const fov = mainCam.fov * 100 + mainCam.aspect;
    const turned =
      dir.dot(builtDir) < Math.cos(TURN) || eye.distanceToSquared(built) > MOVE * MOVE || shadow.at.distanceToSquared(builtFocus) > MOVE * MOVE || shadow.light.dot(builtSun) < 0.999 || fov !== builtFov || shadow.range !== builtRange || Math.abs(limitK - builtK) > 0.15;
    if (turned) {
      built.copy(eye);
      builtDir.copy(dir);
      builtFocus.copy(shadow.at);
      builtSun.copy(shadow.light);
      builtFov = fov;
      builtRange = shadow.range;
      builtK = limitK;
      wedge.set(mainCam, TURN + 0.03, MOVE + 2);
    }
    for (const it of insts) {
      if (it.off) continue;
      const own = it.mesh.userData.cullSource as CullSource | undefined;
      const fresh = own ? own.version !== it.srcVersion : it.mesh.instanceMatrix.version !== it.version;
      if (fresh) {
        if (++it.busy > 30) {
          release(it);
          continue;
        }
        snapshot(it);
      } else it.busy = 0;
      if (fresh || turned) select(it);
    }
  };

  return {
    shadow,
    stats: () => ({ chunked, instanced: insts.filter((i) => !i.off).length }),
    dispose() {
      scene.onBeforeRender = () => {};
      for (const m of depthMats) m.dispose();
    },
  };
}
