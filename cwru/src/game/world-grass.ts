// Grass tufts and wildflowers near the camera: one instanced draw call placed entirely on the GPU.
// A fixed N x N grid of instances is snapped to world cells around the view centre in the vertex shader
// (gl_InstanceID -> cell within a tile of 20 x 20 cells), jittered by a cell hash, lifted onto the terrain from a height texture and culled by a
// 1 m "lawn mask" (lawns minus paths, buildings and water). Every frame the CPU only lists the tiles that are in
// view and have lawn in them (a few hundred numbers); everything else happens in the shader.
// Blades sway in the wind, shrink into the ground with distance and under snow, and flowers bloom by season.

import * as THREE from "three";
import type { CampusData } from "./contracts";
import type { CullView } from "./render-cull";
import { ENV } from "./render-env";
import { seasonAt } from "./season";
import { SURF, type Ground } from "./world-ground";
import type { Terrain } from "./world-geom";
import { cobbleEdges } from "./world-pavers";

export interface Grass {
  mesh: THREE.Mesh | null;
  /** Centre the tuft field ahead of the focus (call once per frame). */
  update(focus: THREE.Vector3): void;
  /** No more grass within r of (x, z). */
  mow(x: number, z: number, r: number): void;
  dispose(): void;
}

const TILE = 20; // cells along a tile side
const SPARSE = 4; // flowers: at most one per 4 x 4 cells

function pack(pos: number[], tip: number[], fl: number[]): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aTip", new THREE.Float32BufferAttribute(tip, 1));
  g.setAttribute("aFlower", new THREE.Float32BufferAttribute(fl, 1));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

function tuftGeometry(): THREE.InstancedBufferGeometry {
  // 9 thin blades fanned around the centre (one triangle each)
  const pos: number[] = [], tip: number[] = [], fl: number[] = [];
  const B = 9;
  for (let i = 0; i < B; i++) {
    const a = (i / B) * Math.PI * 2 + (i % 2) * 0.4;
    const r = 0.02 + (i % 3) * 0.03;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const h = 0.075 + ((i * 37) % 5) * 0.014; // mown lawn: 7-13 cm
    const lean = 0.03 + (i % 2) * 0.03;
    const w = 0.016;
    // blade faces roughly outward (perpendicular to its lean direction)
    const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    pos.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
    tip.push(0, 0, 1);
    fl.push(0, 0, 0);
  }
  return pack(pos, tip, fl);
}

function flowerGeometry(): THREE.InstancedBufferGeometry {
  const pos: number[] = [], tip: number[] = [], fl: number[] = [];
  // flower: a flat 5-petal star facing up (5 triangles) on a thin stem triangle
  const fh = 0.11, fr = 0.028;
  for (let k = 0; k < 5; k++) {
    const a0 = (k / 5) * Math.PI * 2, a1 = a0 + 0.55, a2 = a0 - 0.55;
    pos.push(0, fh + 0.006, 0, Math.cos(a1) * fr, fh, Math.sin(a1) * fr, Math.cos(a2) * fr, fh, Math.sin(a2) * fr);
    for (let q = 0; q < 3; q++) {
      tip.push(1);
      fl.push(1);
    }
  }
  pos.push(-0.006, 0, 0, 0.006, 0, 0, 0, fh, 0);
  tip.push(0, 0, 1);
  fl.push(0.5, 0.5, 0.5);
  return pack(pos, tip, fl);
}

export function createGrass(data: CampusData, terrain: Terrain, ground: Ground, n: number, spacing: number): Grass {
  if (n <= 0) return { mesh: null, update() {}, mow() {}, dispose() {} };
  const b = data.bounds;
  const W = Math.ceil(b.maxX - b.minX), H = Math.ceil(b.maxZ - b.minZ);

  // ---- Lawn mask (1 m/px): 255 open lawn, 150 under trees / beds, 0 = no grass.
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = g.fillStyle = "#fff";
  g.lineCap = g.lineJoin = "round";
  for (const p of data.paths) {
    if (p.pts.length < 2) continue;
    g.lineWidth = p.width + 0.8;
    g.beginPath();
    p.pts.forEach(([x, z], k) => (k ? g.lineTo(x - b.minX, z - b.minZ) : g.moveTo(x - b.minX, z - b.minZ)));
    g.stroke();
  }
  for (const l of cobbleEdges(data)) {
    g.lineWidth = l.half * 4 + 0.4; // the lawn's edge line, and the cobbles inside it
    g.beginPath();
    l.pts.forEach(([x, z], k) => (k ? g.lineTo(x - b.minX, z - b.minZ) : g.moveTo(x - b.minX, z - b.minZ)));
    g.stroke();
  }
  for (const bd of data.buildings) {
    g.beginPath();
    bd.poly.forEach(([x, z], k) => (k ? g.lineTo(x - b.minX, z - b.minZ) : g.moveTo(x - b.minX, z - b.minZ)));
    g.closePath();
    g.fill();
  }
  const blocked = g.getImageData(0, 0, W, H).data;
  cv.width = cv.height = 1; // free the big canvas
  const mask = new Uint8Array(W * H);
  for (let j = 0, p = 0; j < H; j++)
    for (let i = 0; i < W; i++, p++) {
      if (blocked[p * 4] > 64) continue;
      const s = ground.surf(b.minX + i + 0.5, b.minZ + j + 0.5);
      mask[p] = s === SURF.grass ? 255 : s === SURF.dirt ? 150 : 0;
    }
  // 4 m blocks with any lawn in them: tiles over none of these are never drawn
  const bw = (W >> 2) + 1, bh = (H >> 2) + 1;
  const lawn = new Uint8Array(bw * bh);
  for (let j = 0, p = 0; j < H; j++) for (let i = 0; i < W; i++, p++) if (mask[p] > 100) lawn[(j >> 2) * bw + (i >> 2)] = 1;
  const maskTex = new THREE.DataTexture(mask, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  maskTex.unpackAlignment = 1;
  maskTex.magFilter = THREE.LinearFilter;
  maskTex.minFilter = THREE.LinearFilter;
  maskTex.needsUpdate = true;

  // ---- Height texture: the terrain grid as floats, sampled with the same triangle split as terrain.at().
  const hTex = new THREE.DataTexture(terrain.H, terrain.cols, terrain.rows, THREE.RedFormat, THREE.FloatType);
  hTex.magFilter = hTex.minFilter = THREE.NearestFilter;
  hTex.unpackAlignment = 1;
  hTex.needsUpdate = true;

  // blades and wildflowers for today's date (dandelions in late April and May, clover in summer, none in winter)
  const { flowers, tall, base, tip: tipC, yellow } = seasonAt().blade;

  const uniforms = {
    uCenter: { value: new THREE.Vector3() },
    uSpacing: { value: spacing },
    uRadius: { value: (n * spacing) / 2 },
    uMaskB: { value: new THREE.Vector4(b.minX, b.minZ, W, H) },
    uHB: { value: new THREE.Vector4(terrain.minX, terrain.minZ, terrain.step, terrain.cols) },
    uRows: { value: terrain.rows },
    uFlowers: { value: flowers * SPARSE * SPARSE },
    uYellow: { value: yellow },
    uTall: { value: tall },
    uBase: { value: base },
    uTipC: { value: tipC },
    tMask: { value: maskTex },
    tHeight: { value: hTex },
    uTime: ENV.time,
    uSnow: ENV.snow,
  };

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uCenter, uBase, uTipC;
uniform float uSpacing, uRadius, uRows, uYellow, uFlowers, uTall, uTime, uSnow;
uniform vec4 uMaskB, uHB;
uniform sampler2D tMask, tHeight;
attribute vec2 aTile; // first cell of the tile
attribute float aTip;
attribute float aFlower;
varying vec3 vGrassCol;
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gTerrain(vec2 p) {
  vec2 f = clamp((p - uHB.xy) / uHB.z, vec2(0.0), vec2(uHB.w - 1.0001, uRows - 1.0001));
  ivec2 i = ivec2(floor(f));
  vec2 t = f - vec2(i);
  float h00 = texelFetch(tHeight, i, 0).r, h10 = texelFetch(tHeight, i + ivec2(1, 0), 0).r;
  float h01 = texelFetch(tHeight, i + ivec2(0, 1), 0).r, h11 = texelFetch(tHeight, i + ivec2(1, 1), 0).r;
  return t.x >= t.y ? h00 + (h10 - h00) * t.x + (h11 - h10) * t.y : h00 + (h11 - h01) * t.x + (h01 - h00) * t.y;
}`,
      )
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);")
      .replace(
        "#include <begin_vertex>",
        `
  int gI = gl_InstanceID % (GRID * GRID);
  vec2 cell = aTile + vec2(float(gI % GRID), float(gI / GRID)) * float(STRIDE);
  float h1 = gHash(cell), h2 = gHash(cell + 17.31), h3 = gHash(cell + 41.7), h4 = gHash(cell + 93.1);
  vec2 wp = (cell + vec2(h1, h2) * float(STRIDE)) * uSpacing;
  float m = texture2D(tMask, (wp - uMaskB.xy) / uMaskB.zw).r;
  float d = length(wp - uCenter.xz);
  float s = (1.0 - smoothstep(uRadius * 0.55, uRadius, d)) * smoothstep(0.45, 0.6, m) * (0.65 + 0.7 * h3);
  s *= 1.0 - smoothstep(0.25, 0.6, uSnow);
  // sparse wildflowers on open lawn only
#if STRIDE > 1
  float keep = step(h4, uFlowers) * step(0.9, m);
#else
  float keep = 1.0;
#endif
  vec3 lp = position;
  lp.y *= uTall * (0.75 + 0.5 * h2);
  float a = h1 * 6.2832, ca = cos(a), sa = sin(a);
  lp.xz = mat2(ca, -sa, sa, ca) * lp.xz;
  lp *= s * keep;
  // wind: two travelling waves across the lawn, stronger gusts now and then
  float gust = 0.6 + 0.4 * sin(uTime * 0.35 + wp.x * 0.02);
  float w = (sin(uTime * 1.9 + wp.x * 0.32 + wp.y * 0.21) * 0.6 + sin(uTime * 3.3 + wp.x * 0.9 - wp.y * 0.7) * 0.25) * gust;
  lp.xz += vec2(0.05, 0.03) * w * aTip * s;
  vec3 transformed = vec3(wp.x, gTerrain(wp) - 0.02, wp.y) + lp;
  // colour: dark at the root, sunlit at the tip; shade grass under trees is deeper
  vec3 fc = h4 < uFlowers * uYellow ? vec3(0.98, 0.78, 0.18) : h4 < uFlowers * (1.0 - (1.0 - uYellow) * 0.3) ? vec3(0.95, 0.93, 0.85) : vec3(0.72, 0.5, 0.92);
  vGrassCol = mix(mix(uBase, uTipC * (0.88 + 0.24 * h3), aTip * 0.85) * mix(0.78, 1.0, smoothstep(0.6, 0.95, m)), fc, step(0.75, aFlower));
`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGrassCol;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb = vGrassCol;")
      // both sides of a blade are lit from above like the lawn: flipping the back faces left half of them near black
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  normal = normalize(vNormal);");
  };
  mat.customProgramCacheKey = () => "cwru-grass4";
  mat.defines = { ...mat.defines, GRID: TILE, STRIDE: 1 };

  const R = (n * spacing) / 2;
  const side = TILE * spacing, span = Math.ceil((2 * R) / side) + 1, maxTiles = span * span;
  const tileAt = new Float32Array(maxTiles * 2);
  const mk = (geo: THREE.InstancedBufferGeometry, m: THREE.Material, per: number, name: string) => {
    const tiles = new THREE.InstancedBufferAttribute(tileAt, 2, false, per).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aTile", tiles);
    geo.instanceCount = 0;
    const o = new THREE.Mesh(geo, m);
    o.frustumCulled = false;
    o.receiveShadow = true;
    o.castShadow = false;
    o.matrixAutoUpdate = false;
    o.name = name;
    return { o, geo, tiles, per };
  };
  const geo = tuftGeometry();
  const layers = [mk(geo, mat, TILE * TILE, "grass")];
  const mesh = layers[0].o;
  let flMat: THREE.MeshStandardMaterial | null = null;
  if (flowers > 0) {
    const G = TILE / SPARSE;
    flMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
    flMat.onBeforeCompile = mat.onBeforeCompile;
    flMat.customProgramCacheKey = () => "cwru-grass-fl";
    flMat.defines = { ...flMat.defines, GRID: G, STRIDE: SPARSE };
    layers.push(mk(flowerGeometry(), flMat, G * G, "grass-flowers"));
    mesh.add(layers[1].o);
  }

  // Tiles to draw this frame: inside the field, in view, with lawn under them.
  mesh.userData.onView = (view: CullView) => {
    const c = uniforms.uCenter.value;
    let k = 0;
    if (ENV.snow.value < 0.6) {
      const ti = Math.floor((c.x - R) / side), tj = Math.floor((c.z - R) / side), half = side * 0.72;
      for (let j = 0; j < span; j++)
        for (let i = 0; i < span; i++) {
          const x0 = (ti + i) * side, z0 = (tj + j) * side, mx = x0 + side / 2, mz = z0 + side / 2;
          if ((mx - c.x) ** 2 + (mz - c.z) ** 2 > (R + half) ** 2 || !view.sees(mx, c.y, mz, half + 0.5)) continue;
          const i0 = Math.max(0, Math.floor((x0 - b.minX) / 4)), i1 = Math.min(bw - 1, Math.floor((x0 + side - b.minX) / 4));
          const j0 = Math.max(0, Math.floor((z0 - b.minZ) / 4)), j1 = Math.min(bh - 1, Math.floor((z0 + side - b.minZ) / 4));
          let any = false;
          for (let q = j0; q <= j1 && !any; q++) for (let p = i0; p <= i1 && !any; p++) any = lawn[q * bw + p] === 1;
          if (!any) continue;
          tileAt[k * 2] = (ti + i) * TILE;
          tileAt[k * 2 + 1] = (tj + j) * TILE;
          k++;
        }
    }
    for (const l of layers) {
      l.geo.instanceCount = k * l.per;
      l.tiles.clearUpdateRanges();
      if (k) {
        l.tiles.addUpdateRange(0, k * 2);
        l.tiles.needsUpdate = true;
      }
    }
  };

  return {
    mesh,
    update(focus) {
      // centre the field ahead of the player, away from the camera, so few tufts are wasted behind it
      const c = ENV.camPos.value;
      let dx = focus.x - c.x, dz = focus.z - c.z;
      const l = Math.hypot(dx, dz);
      if (l > 0.01) {
        dx /= l;
        dz /= l;
      }
      uniforms.uCenter.value.set(focus.x + dx * R * 0.45, focus.y, focus.z + dz * R * 0.45);
    },
    mow(x, z, r) {
      const i0 = Math.round(x - b.minX - 0.5), j0 = Math.round(z - b.minZ - 0.5), n = Math.ceil(r);
      for (let j = j0 - n; j <= j0 + n; j++)
        for (let i = i0 - n; i <= i0 + n; i++) if (i >= 0 && j >= 0 && i < W && j < H && Math.hypot(b.minX + i + 0.5 - x, b.minZ + j + 0.5 - z) <= r) mask[j * W + i] = 0;
      maskTex.needsUpdate = true;
    },
    dispose() {
      for (const l of layers) l.geo.dispose();
      mat.dispose();
      flMat?.dispose();
      maskTex.dispose();
      hTex.dispose();
    },
  };
}
