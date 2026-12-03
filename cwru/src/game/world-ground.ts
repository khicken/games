// Ground: terrain mesh in chunks with a splat-mapped surface shader. Landuse areas (lawn, plaza, parking,
// mulch, tracks, pitches) are painted into a 1 m/px splat canvas in size order, so overlaps resolve like a map
// (small areas on top) with no z-fighting and one material. Snow and wetness come from ENV uniforms.

import * as THREE from "three";
import type { Area, CampusData } from "./contracts";
import { addSnow, currentSeason, ENV } from "./render-env";
import { asphaltTexture, brickPathTexture, dirtTexture, grassTexture, noiseTexture, plazaTexture, snowTexture } from "./textures";
import { ringArea, type Terrain } from "./world-geom";

// Surface ids in the CPU map (also the splat channel order).
export const SURF = { grass: 0, plaza: 1, parking: 2, dirt: 3, track: 4, turf: 5, brick: 6, water: 7 } as const;

export interface Ground {
  group: THREE.Group;
  /** Surface id at a point (SURF.*), from the 1 m splat map. */
  surf(x: number, z: number): number;
  dispose(): void;
}

function areaSurface(a: Area): number {
  switch (a.kind) {
    case "plaza":
      return SURF.plaza;
    case "parking":
      return SURF.parking;
    case "wood":
    case "garden":
      return SURF.dirt;
    case "sports": {
      const n = (a.name || "").toLowerCase();
      return /track/.test(n) ? SURF.track : /court|tennis|basketball/.test(n) ? SURF.parking : SURF.turf;
    }
    case "water":
      return SURF.water;
    default:
      return SURF.grass;
  }
}

export function createGround(data: CampusData, terrain: Terrain, quality: string): Ground {
  const group = new THREE.Group();
  group.name = "ground";
  const b = data.bounds;
  const W = Math.ceil(b.maxX - b.minX), H = Math.ceil(b.maxZ - b.minZ);

  // ---- Splat map: two RGB canvases (alpha is premultiplied, so it is not used for data).
  const cA = document.createElement("canvas"), cB = document.createElement("canvas");
  cA.width = cB.width = W;
  cA.height = cB.height = H;
  const gA = cA.getContext("2d", { willReadFrequently: true })!, gB = cB.getContext("2d", { willReadFrequently: true })!;
  gA.fillStyle = gB.fillStyle = "#000";
  gA.fillRect(0, 0, W, H);
  gB.fillRect(0, 0, W, H);
  // channel colors: A = (plaza, parking, dirt), B = (track, turf, brick). grass = none. water paints dirt (lake bed).
  const COL: Record<number, [string, string]> = {
    [SURF.grass]: ["#000", "#000"],
    [SURF.plaza]: ["#f00", "#000"],
    [SURF.parking]: ["#0f0", "#000"],
    [SURF.dirt]: ["#00f", "#000"],
    [SURF.water]: ["#00f", "#000"],
    [SURF.track]: ["#000", "#f00"],
    [SURF.turf]: ["#000", "#0f0"],
    [SURF.brick]: ["#000", "#00f"],
  };
  const order = data.areas.map((a, i) => ({ a, i, s: ringArea(a.poly) })).sort((p, q) => q.s - p.s);
  const quads = data.zones.filter((z) => z.kind === "quad");
  const trace = (g: CanvasRenderingContext2D, a: Area) => {
    g.beginPath();
    for (const ring of [a.poly, ...(a.holes || [])]) {
      ring.forEach(([x, z], k) => (k ? g.lineTo(x - b.minX, z - b.minZ) : g.moveTo(x - b.minX, z - b.minZ)));
      g.closePath();
    }
  };
  const idMap = new Uint8Array(W * H); // CPU copy for surfaceAt, filled from the canvases afterwards
  for (const { a } of order) {
    let s = areaSurface(a);
    // Plazas on the campus quads are brick pavers.
    if (s === SURF.plaza) {
      const [x, z] = a.poly[0];
      if (quads.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + 40) ** 2)) s = SURF.brick;
    }
    const [ca, cb] = COL[s];
    gA.fillStyle = ca;
    gB.fillStyle = cb;
    trace(gA, a);
    gA.fill("evenodd");
    trace(gB, a);
    gB.fill("evenodd");
  }
  {
    const da = gA.getImageData(0, 0, W, H).data, db = gB.getImageData(0, 0, W, H).data;
    for (let p = 0, k = 0; p < W * H; p++, k += 4) {
      let id: number = SURF.grass, best = 96;
      const ch = [da[k], da[k + 1], da[k + 2], db[k], db[k + 1], db[k + 2]];
      for (let c = 0; c < 6; c++) if (ch[c] > best) { best = ch[c]; id = c + 1; }
      idMap[p] = id;
    }
  }
  // water: paint ids from the polygons (CPU only)
  {
    const cw = document.createElement("canvas");
    cw.width = W;
    cw.height = H;
    const gw = cw.getContext("2d", { willReadFrequently: true })!;
    gw.fillStyle = "#fff";
    for (const a of data.areas) if (a.kind === "water") { trace(gw, a); gw.fill("evenodd"); }
    const dw = gw.getImageData(0, 0, W, H).data;
    for (let p = 0, k = 0; p < W * H; p++, k += 4) if (dw[k] > 127) idMap[p] = SURF.water;
  }
  const texA = new THREE.CanvasTexture(cA), texB = new THREE.CanvasTexture(cB);
  for (const t of [texA, texB]) {
    t.flipY = false; // canvas row 0 is z = minZ, same as the CPU id map (flipped, the splat was mirrored in z)
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
  }

  // ---- Material: MeshStandardMaterial with the splat blend injected.
  const grass = grassTexture(), plaza = plazaTexture(), asphalt = asphaltTexture(), dirt = dirtTexture(), brick = brickPathTexture(), snow = snowTexture(), noise = noiseTexture();
  const season = currentSeason();
  // lawn tint (rgb) and leaf litter under trees (a), per season
  const seasonTint =
    season === "summer" ? new THREE.Vector4(1.0, 1.04, 0.92, 0.12) : season === "spring" ? new THREE.Vector4(1.04, 1.08, 0.86, 0.1) : season === "fall" ? new THREE.Vector4(1.06, 1.0, 0.82, 0.45) : new THREE.Vector4(0.98, 0.98, 0.9, 0.3);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tSplatA: { value: texA },
      tSplatB: { value: texB },
      tGrass: { value: grass },
      tPlaza: { value: plaza },
      tAsphalt: { value: asphalt },
      tDirt: { value: dirt },
      tBrick: { value: brick },
      tSnow: { value: snow },
      tNoise: { value: noise },
      uBounds: { value: new THREE.Vector4(b.minX, b.minZ, W, H) },
      uSnow: ENV.snow,
      uWet: ENV.wet,
      uCam: ENV.camPos,
      uSeason: { value: seasonTint },
    });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGW;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vGW;
uniform sampler2D tSplatA, tSplatB, tGrass, tPlaza, tAsphalt, tDirt, tBrick, tSnow, tNoise;
uniform vec4 uBounds;
uniform float uSnow, uWet;
uniform vec3 uCam;
uniform vec4 uSeason; // rgb lawn tint, a = leaf litter amount under trees
`,
      )
      .replace(
        "#include <map_fragment>",
        `
  vec2 sUV = (vGW.xz - uBounds.xy) / uBounds.zw;
  vec3 sa = texture2D(tSplatA, sUV).rgb;
  vec3 sb = texture2D(tSplatB, sUV).rgb;
  // the splat is 1 m/px: sharpen the bilinear ramp so paving edges read crisp instead of smeared
  sa = smoothstep(0.25, 0.75, sa);
  sb = smoothstep(0.25, 0.75, sb);
  float macro = texture2D(tNoise, vGW.xz / 90.0).r;
  float macro2 = texture2D(tNoise, vGW.xz / 23.0 + 0.37).r;
  // Lawn: stylized, saturated green with soft large-scale tone patches (mowing / sun-and-shade variation).
  vec3 gr = texture2D(tGrass, vGW.xz / 8.0).rgb * 0.55 + texture2D(tGrass, vGW.xz / 2.9 + 0.5).rgb * 0.45;
  gr *= mix(vec3(0.9, 0.96, 0.86), vec3(1.07, 1.05, 0.9), smoothstep(0.3, 0.72, macro));
  gr = mix(gr, gr * vec3(1.06, 1.03, 0.82), smoothstep(0.62, 0.88, macro2) * 0.3);
  gr *= uSeason.rgb;
  vec3 col = gr;
  col = mix(col, texture2D(tPlaza, vGW.xz / 4.0).rgb, sa.r);
  col = mix(col, texture2D(tAsphalt, vGW.xz / 6.0).rgb * 0.95, sa.g);
  // under trees / planting beds: deeper, cooler grass with a little leaf litter or mulch, never bare mud
  vec3 shadeGr = gr * vec3(0.8, 0.88, 0.84);
  vec3 litter = texture2D(tDirt, vGW.xz / 4.0).rgb;
  float lit = uSeason.a * smoothstep(0.45, 0.75, texture2D(tNoise, vGW.xz / 3.0).r);
  col = mix(col, mix(shadeGr, litter, lit), sa.b);
  col = mix(col, vec3(0.62, 0.27, 0.20) * (0.85 + 0.3 * macro2), sb.r);
  col = mix(col, vec3(0.26, 0.45, 0.22) * (0.9 + 0.2 * macro), sb.g);
  vec3 bk = texture2D(tBrick, vGW.xz / 2.0).rgb;
  col = mix(col, mix(vec3(dot(bk, vec3(0.3, 0.59, 0.11))), bk, 0.72) * 1.05, sb.b);
  float paved = clamp(sa.r + sa.g + sb.b, 0.0, 1.0);
  // snow: thinner on paved areas (shovelled), broken up by macro noise
  float sn = uSnow * mix(1.0, 0.55, paved) * smoothstep(0.15, 0.45, uSnow * 0.9 + macro * 0.3);
  vec3 snowCol = texture2D(tSnow, vGW.xz / 10.0).rgb * mix(0.95, 1.03, macro); // drifts: gentle large-scale variation
  col = mix(col, snowCol, clamp(sn, 0.0, 1.0));
  col *= mix(1.0, 0.72, uWet * (1.0 - sn));
  diffuseColor.rgb *= col;
  float gPaved = paved;
  float gSnow = clamp(sn, 0.0, 1.0);
  // snow glints: sparse cells that twinkle as the camera moves
  vec2 gq = vGW.xz * 24.0;
  vec2 gc = floor(gq);
  float gh = fract(sin(dot(gc + floor(uCam.xz * 0.6 + uCam.y), vec2(12.9898, 78.233))) * 43758.5453);
  float glint = step(0.996, gh) * gSnow * smoothstep(22.0, 3.0, length(vGW - uCam)) * smoothstep(0.32, 0.05, length(fract(gq) - 0.5));
`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.8, gPaved);
  roughnessFactor = mix(roughnessFactor, 0.35, uWet * gPaved);
  roughnessFactor = mix(roughnessFactor, 0.9, gSnow);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * glint * 2.5;`,
      );
  };
  mat.customProgramCacheKey = () => "cwru-ground";

  // ---- Terrain mesh in chunks (frustum culled separately).
  const CH = quality === "low" ? 48 : 64; // cells per chunk side
  const { cols, rows, H: TH, step } = terrain;
  const geos: THREE.BufferGeometry[] = [];
  for (let cj = 0; cj < rows - 1; cj += CH)
    for (let ci = 0; ci < cols - 1; ci += CH) {
      const nx = Math.min(CH, cols - 1 - ci), nz = Math.min(CH, rows - 1 - cj);
      const vx = nx + 1, vz = nz + 1;
      const pos = new Float32Array(vx * vz * 3);
      for (let j = 0; j < vz; j++)
        for (let i = 0; i < vx; i++) {
          const k = (j * vx + i) * 3, gi = ci + i, gj = cj + j;
          pos[k] = terrain.minX + gi * step;
          pos[k + 1] = TH[gj * cols + gi];
          pos[k + 2] = terrain.minZ + gj * step;
        }
      const idx: number[] = [];
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) {
          const a = j * vx + i, bb = a + 1, c = a + vx + 1, d = a + vx;
          // diagonal a-c, wound so normals face up (+y): (a, c, b) and (a, d, c)
          idx.push(a, c, bb, a, d, c);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      geos.push(g);
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }

  // ---- Skirt beyond the mapped area so the horizon is never a cliff: a flat ring at the mean edge height.
  let edge = 0, ne = 0;
  for (let i = 0; i < cols; i++) { edge += TH[i] + TH[(rows - 1) * cols + i]; ne += 2; }
  edge /= ne;
  const skirtMat = addSnow(new THREE.MeshStandardMaterial({ color: 0x5c7a3e, roughness: 1 }), 1, "skirt");
  const skirtGeo = new THREE.BufferGeometry();
  {
    const x0 = terrain.minX, z0 = terrain.minZ, x1 = terrain.maxX, z1 = terrain.maxZ, R = 6000;
    const inner: [number, number, number][] = [], outer: [number, number, number][] = [];
    const N = 24;
    const push = (x: number, z: number) => inner.push([x, terrain.at(x, z) - 0.05, z]);
    for (let k = 0; k < N; k++) push(x0 + ((x1 - x0) * k) / N, z0);
    for (let k = 0; k < N; k++) push(x1, z0 + ((z1 - z0) * k) / N);
    for (let k = 0; k < N; k++) push(x1 - ((x1 - x0) * k) / N, z1);
    for (let k = 0; k < N; k++) push(x0, z1 - ((z1 - z0) * k) / N);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (const p of inner) {
      const a = Math.atan2(p[2] - cz, p[0] - cx);
      outer.push([cx + Math.cos(a) * R, edge - 4, cz + Math.sin(a) * R]);
    }
    const pos: number[] = [], idx: number[] = [];
    const n = inner.length;
    for (const p of inner) pos.push(...p);
    for (const p of outer) pos.push(...p);
    for (let k = 0; k < n; k++) {
      const a = k, bb = (k + 1) % n, c = n + ((k + 1) % n), d = n + k;
      idx.push(a, bb, c, a, c, d);
    }
    skirtGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    skirtGeo.setIndex(idx);
    skirtGeo.computeVertexNormals();
    // make sure normals face up
    const nrm = skirtGeo.getAttribute("normal") as THREE.BufferAttribute;
    if (nrm.getY(0) < 0) {
      const ix = skirtGeo.getIndex()!;
      for (let k = 0; k < ix.count; k += 3) { const t = ix.getX(k + 1); ix.setX(k + 1, ix.getX(k + 2)); ix.setX(k + 2, t); }
      skirtGeo.computeVertexNormals();
    }
  }
  const skirt = new THREE.Mesh(skirtGeo, skirtMat);
  skirt.receiveShadow = false;
  group.add(skirt);

  return {
    group,
    surf(x, z) {
      const i = Math.floor(x - b.minX), j = Math.floor(z - b.minZ);
      if (i < 0 || j < 0 || i >= W || j >= H) return SURF.grass;
      return idMap[j * W + i];
    },
    dispose() {
      for (const g of geos) g.dispose();
      skirtGeo.dispose();
      mat.dispose();
      skirtMat.dispose();
      texA.dispose();
      texB.dispose();
    },
  };
}
