// Grass tufts and wildflowers near the camera: one instanced draw call placed entirely on the GPU.
// A fixed N x N grid of instances is snapped to world cells around the view centre in the vertex shader
// (gl_InstanceID -> cell), jittered by a cell hash, lifted onto the terrain from a height texture and culled by a
// 1 m "lawn mask" (lawns minus paths, buildings and water). Nothing is rebuilt on the CPU as the player moves.
// Blades sway in the wind, shrink into the ground with distance and under snow, and flowers bloom by season.

import * as THREE from "three";
import type { CampusData } from "./contracts";
import { currentSeason, ENV } from "./render-env";
import { SURF, type Ground } from "./world-ground";
import type { Terrain } from "./world-geom";

export interface Grass {
  mesh: THREE.Mesh | null;
  /** Centre the tuft field ahead of the focus (call once per frame). */
  update(focus: THREE.Vector3): void;
  dispose(): void;
}

function tuftGeometry(): THREE.InstancedBufferGeometry {
  // 9 thin blades fanned around the centre (one triangle each) + a small flower head of 2 crossed quads.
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
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aTip", new THREE.Float32BufferAttribute(tip, 1));
  g.setAttribute("aFlower", new THREE.Float32BufferAttribute(fl, 1));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

export function createGrass(data: CampusData, terrain: Terrain, ground: Ground, n: number, spacing: number): Grass {
  if (n <= 0) return { mesh: null, update() {}, dispose() {} };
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

  const season = currentSeason();
  const flowers = season === "spring" ? 0.09 : season === "summer" ? 0.06 : season === "fall" ? 0.015 : 0;
  const tall = season === "winter" ? 0.7 : season === "fall" ? 0.9 : 1.05;
  // base and tip colour of the blades (linear), tuned to sit on the lawn texture
  const base = new THREE.Color(season === "winter" ? 0x4e6c38 : 0x4a6a2c), tipC = new THREE.Color(season === "winter" ? 0x6a8c4c : season === "fall" ? 0x8e9a52 : 0x8aa456);

  const uniforms = {
    uCenter: { value: new THREE.Vector3() },
    uN: { value: n },
    uSpacing: { value: spacing },
    uRadius: { value: (n * spacing) / 2 },
    uMaskB: { value: new THREE.Vector4(b.minX, b.minZ, W, H) },
    uHB: { value: new THREE.Vector4(terrain.minX, terrain.minZ, terrain.step, terrain.cols) },
    uRows: { value: terrain.rows },
    uFlowers: { value: flowers },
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
uniform float uN, uSpacing, uRadius, uRows, uFlowers, uTall, uTime, uSnow;
uniform vec4 uMaskB, uHB;
uniform sampler2D tMask, tHeight;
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
  int gN = int(uN);
  vec2 cell = floor(uCenter.xz / uSpacing) + vec2(float(gl_InstanceID % gN), float(gl_InstanceID / gN)) - floor(uN * 0.5);
  float h1 = gHash(cell), h2 = gHash(cell + 17.31), h3 = gHash(cell + 41.7), h4 = gHash(cell + 93.1);
  vec2 wp = (cell + vec2(h1, h2)) * uSpacing;
  float m = texture2D(tMask, (wp - uMaskB.xy) / uMaskB.zw).r;
  float d = length(wp - uCenter.xz);
  float s = (1.0 - smoothstep(uRadius * 0.55, uRadius, d)) * smoothstep(0.45, 0.6, m) * (0.65 + 0.7 * h3);
  s *= 1.0 - smoothstep(0.25, 0.6, uSnow);
  // sparse wildflowers on open lawn only
  float isFl = step(h4, uFlowers) * step(0.9, m);
  float keep = mix(1.0, isFl, step(0.25, aFlower));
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
  vec3 fc = h4 < uFlowers * 0.4 ? vec3(0.95, 0.93, 0.85) : h4 < uFlowers * 0.75 ? vec3(0.98, 0.78, 0.18) : vec3(0.72, 0.5, 0.92);
  vGrassCol = mix(mix(uBase, uTipC * (0.88 + 0.24 * h3), aTip * 0.85) * mix(0.78, 1.0, smoothstep(0.6, 0.95, m)), fc, step(0.75, aFlower));
`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGrassCol;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb = vGrassCol;");
  };
  mat.customProgramCacheKey = () => "cwru-grass";

  const geo = tuftGeometry();
  geo.instanceCount = n * n;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.name = "grass";

  const R = (n * spacing) / 2;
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
    dispose() {
      geo.dispose();
      mat.dispose();
      maskTex.dispose();
      hTex.dispose();
    },
  };
}
