// Ground: terrain mesh in chunks with a splat-mapped surface shader. Landuse areas (lawn, plaza, parking,
// mulch, tracks, pitches) are painted into a 1 m/px splat canvas in size order, so overlaps resolve like a map
// (small areas on top) with no z-fighting and one material. Snow and wetness come from ENV uniforms.

import * as THREE from "three";
import { groundLayer } from "./ground-layers";
import type { Area, CampusData } from "./contracts";
import { ENV } from "./render-env";
import { foliage, overYear, seasonAt } from "./season";
import { asphaltTexture, brickPathTexture, dirtTexture, grassTexture, noiseTexture, plazaTexture, snowTexture } from "./textures";
import { ringArea, type Terrain } from "./world-geom";
import { SUBURB_GLSL } from "./world-horizon";
import { CAMPUS } from "./data/campus";
import { SPORT_GROUND } from "./sports-data";

// Surface ids in the CPU map (also the splat channel order).
export const SURF = { grass: 0, plaza: 1, parking: 2, dirt: 3, track: 4, turf: 5, brick: 6, water: 7 } as const;

export interface Ground {
  group: THREE.Group;
  /** Surface id at a point (SURF.*), from the 1 m splat map. */
  surf(x: number, z: number): number;
  /** Height of the far-field mesh (exactly on its triangles) at a point beyond the map, NaN where it has none. */
  farAt(x: number, z: number): number;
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
      // real grass, unless SPORT_GROUND paints something else on top
      return /disanto/.test(n) ? SURF.turf : /track/.test(n) ? SURF.track : SURF.grass;
    }
    case "water":
      return SURF.water;
    default:
      return SURF.grass;
  }
}

/** Coarse ground beyond the map (see CampusExtra.far): heights on a row-major grid from (x0, z0). */
export interface FarField {
  step: number;
  x0: number;
  z0: number;
  cols: number;
  rows: number;
  h: ArrayLike<number>;
  lake: number;
}

/** Today's fallen leaves and petals under the trees, into the alpha channels of the two splat textures. */
function scatterLitter(data: CampusData, A: Uint8Array, B: Uint8Array, W: number, H: number) {
  for (let k = 3; k < A.length; k += 4) A[k] = B[k] = 0;
  const b = data.bounds, f = foliage("maple", 0.5), c = { h: 0, s: 0, l: 0 };
  for (const t of data.trees) {
    const s = Math.sin(t.x * 12.9898 + t.z * 78.233 + 6 * 37.719) * 43758.5453; // the tree's own hash, as in world-trees.ts
    foliage(t.sp ?? (t.kind === "conifer" ? "spruce" : "maple"), s - Math.floor(s), undefined, f);
    if (f.litter < 0.03) continue;
    f.litterCol.getHSL(c, THREE.SRGBColorSpace);
    // place on the colour ramp: gold 0 .. orange 0.35 .. red 0.5 .. brown 0.8, petals 1
    const hue = c.l > 0.7 || c.h > 0.6 ? 1 : c.s < 0.45 || c.l < 0.345 ? 0.8 : Math.max(0, Math.min(0.5, (0.13 - c.h) * 5));
    const R = (t.r ?? t.h * 0.33) * 1.25, x0 = t.x - b.minX, z0 = t.z - b.minZ;
    for (let j = Math.max(0, Math.floor(z0 - R)); j <= Math.min(H - 1, z0 + R); j++)
      for (let i = Math.max(0, Math.floor(x0 - R)); i <= Math.min(W - 1, x0 + R); i++) {
        const d = Math.hypot(i + 0.5 - x0, j + 0.5 - z0) / R;
        if (d >= 1) continue;
        const v = Math.round(255 * f.litter * (1 - d * d * d)), k = (j * W + i) * 4 + 3;
        if (v > A[k]) {
          A[k] = v;
          B[k] = Math.round(hue * 255);
        }
      }
  }
}

export function* createGround(data: CampusData, terrain: Terrain, quality: string, far?: FarField | null): Generator<void, Ground, void> {
  const group = new THREE.Group();
  group.name = "ground";
  const b = data.bounds;
  const W = Math.ceil(b.maxX - b.minX), H = Math.ceil(b.maxZ - b.minZ);

  // ---- Splat map: two RGB canvases. Alpha is premultiplied on a canvas, so it only carries data once they are copied
  // to data textures: A's alpha = fallen leaves lying here today, B's alpha = their colour (gold .. red .. brown, petals).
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
  const trace = (g: CanvasRenderingContext2D, a: Area) => {
    g.beginPath();
    for (const ring of [a.poly, ...(a.holes || [])]) {
      ring.forEach(([x, z], k) => (k ? g.lineTo(x - b.minX, z - b.minZ) : g.moveTo(x - b.minX, z - b.minZ)));
      g.closePath();
    }
  };
  const idMap = new Uint8Array(W * H); // CPU copy for surfaceAt, filled from the canvases afterwards
  for (const { a } of order) {
    const s = areaSurface(a); // (the quads' paving is buff concrete, not brick: county aerial, spring 2026)
    const [ca, cb] = COL[s];
    gA.fillStyle = ca;
    gB.fillStyle = cb;
    trace(gA, a);
    gA.fill("evenodd");
    trace(gB, a);
    gB.fill("evenodd");
  }
  if (data === CAMPUS) for (const { k, poly } of SPORT_GROUND) {
    [gA.fillStyle, gB.fillStyle] = COL[SURF[k]];
    for (const g of [gA, gB]) trace(g, { poly, kind: "sports" }), g.fill("evenodd");
  }
  yield;
  {
    const da = gA.getImageData(0, 0, W, H).data, db = gB.getImageData(0, 0, W, H).data;
    const ch = [0, 0, 0, 0, 0, 0];
    for (let p = 0, k = 0; p < W * H; p++, k += 4) {
      let id: number = SURF.grass, best = 96;
      ch[0] = da[k]; ch[1] = da[k + 1]; ch[2] = da[k + 2]; ch[3] = db[k]; ch[4] = db[k + 1]; ch[5] = db[k + 2];
      for (let c = 0; c < 6; c++) if (ch[c] > best) { best = ch[c]; id = c + 1; }
      idMap[p] = id;
      if ((p & 0x3ffff) === 0x3ffff) yield;
    }
  }
  yield;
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
  yield;
  const px = (g: CanvasRenderingContext2D) => new Uint8Array(g.getImageData(0, 0, W, H).data.buffer as ArrayBuffer);
  const dataA = px(gA), dataB = px(gB);
  yield;
  scatterLitter(data, dataA, dataB, W, H);
  yield;
  cA.width = cA.height = cB.width = cB.height = 1; // free the canvases
  const texA = new THREE.DataTexture(dataA, W, H, THREE.RGBAFormat), texB = new THREE.DataTexture(dataB, W, H, THREE.RGBAFormat);
  for (const t of [texA, texB]) {
    // row 0 is z = minZ, same as the CPU id map
    t.generateMipmaps = true;
    t.needsUpdate = true;
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
  }

  // ---- Material: MeshStandardMaterial with the splat blend injected.
  const grass = grassTexture();
  yield;
  const plaza = plazaTexture();
  yield;
  const asphalt = asphaltTexture();
  yield;
  const dirt = dirtTexture();
  yield;
  const brick = brickPathTexture();
  yield;
  const snow = snowTexture();
  yield;
  const noise = noiseTexture();
  yield;
  // lawn tint (rgb) and leaf litter in woods and beds (a), for today's date
  const look = seasonAt();
  const seasonTint = new THREE.Vector4(look.lawn.x, look.lawn.y, look.lawn.z, look.litter);
  // One shader for the map and the far field. FAR_FIELD skips the splat (there is no landuse data out there) and
  // paints a hazy city-of-trees canopy instead, with Lake Erie from a per-vertex flag.
  const patch = (sh: THREE.WebGLProgramParametersWithUniforms) => {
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
      uCrA: { value: farPal[0] },
      uCrB: { value: farPal[1] },
      uCrC: { value: farPal[2] },
      uFarLawn: { value: farPal[3] },
      uFarBare: { value: look.bare },
    });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGW;\n#ifdef FAR_FIELD\nattribute float aLake;\nvarying float vLake;\n#endif")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#ifdef FAR_FIELD\nvLake = aLake;\n#endif");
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
#ifdef FAR_FIELD
varying float vLake;
uniform vec3 uCrA, uCrB, uCrC, uFarLawn; // crown colours (shadow, mid, accent) and the lawn tint, per season
uniform float uFarBare; // 1 in winter: bare crowns let the ground show through
${SUBURB_GLSL}
#endif
`,
      )
      .replace(
        "#include <map_fragment>",
        `
  vec2 sUV = (vGW.xz - uBounds.xy) / uBounds.zw;
#ifdef FAR_FIELD
  vec3 sa = vec3(0.0), sb = vec3(0.0);
  vec2 leafy = vec2(0.0);
#else
  vec4 sA4 = texture2D(tSplatA, sUV), sB4 = texture2D(tSplatB, sUV);
  vec3 sa = sA4.rgb, sb = sB4.rgb;
  vec2 leafy = vec2(sA4.a, sB4.a);
#endif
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
  // thin, worn and dormant patches a few metres across: the lawn's straw shows through
  float worn = smoothstep(0.5, 0.78, texture2D(tNoise, vGW.xz / 37.0 + 0.71).r * 0.65 + texture2D(tNoise, vGW.xz / 7.3).r * 0.35);
  gr = mix(gr, dot(gr, vec3(0.4, 0.5, 0.1)) * vec3(1.22, 1.0, 0.56), worn * 0.4);
  vec3 col = gr;
  // paving weathers in patches too: stains, wear, repairs
  float stain = 0.8 + 0.4 * mix(macro2, texture2D(tNoise, vGW.xz / 5.7 + 0.13).r, 0.45);
  float farCover = 0.0;
#ifdef FAR_FIELD
  // Cleveland Heights from afar: a city of trees. Streets, house lots and yards follow the same warped grid as the
  // 3D dressing (world-horizon.ts). Every detail fades to its average as the pixel footprint grows, so nothing
  // shimmers at range, and only value noise is used (the tiling textures mip down to flat colour out here).
  vec2 fp = vGW.xz;
  float fpx = max(length(fwidth(fp)), 0.02); // metres per pixel
  vec4 fr = sbFrame(fp);
  float cem = sbCemetery(fp), wds = sbWoods(fp);
  float town = (1.0 - cem) * (1.0 - wds);
  // streets: E-W rows and N-S cross streets, antialiased, then their mean cover
  float road = max(1.0 - smoothstep(4.0 - fpx, 4.0 + fpx, abs(fr.z)), 1.0 - smoothstep(4.0 - fpx, 4.0 + fpx, abs(fr.w)));
  road = mix(road, 0.09, smoothstep(1.5, 5.0, fpx)) * town;
  // roofs on the house lots
  float side = step(0.0, fr.z);
  float cell = floor(fr.x / SB_LOT);
  float lotOK = step(SB_LOT_MIN, sbHash(vec2(cell, fr.y * 2.0 + side))) * step(16.0, abs(fr.w));
  float fu = abs(fract(fr.x / SB_LOT) - 0.5) * SB_LOT;
  float roofM = (1.0 - smoothstep(5.2 - fpx, 5.2 + fpx, fu)) * (1.0 - smoothstep(6.0 - fpx, 6.0 + fpx, abs(abs(fr.z) - SB_HOUSE_LZ))) * lotOK;
  roofM = mix(roofM, 0.11, smoothstep(4.0, 14.0, fpx)) * town;
  float rh = sbHash(vec2(cell + 31.0, fr.y * 2.0 + side));
  vec3 roofC = mix(vec3(0.05, 0.05, 0.055), vec3(0.12, 0.065, 0.045), step(0.62, rh)) * (0.75 + 0.5 * fract(rh * 7.0));
  // canopy: crown-sized blobs at three scales, each fading to its mean when it gets smaller than a few pixels
  float w1 = 1.0 - smoothstep(1.0, 3.5, fpx), w2 = 1.0 - smoothstep(3.0, 10.0, fpx), w3 = 1.0 - smoothstep(9.0, 32.0, fpx);
  float c1 = mix(0.5, sbNoise(fp / 6.0), w1);
  float c2 = mix(0.5, sbNoise(fp / 16.0 + 3.7), w2);
  float c3 = mix(0.5, sbNoise(fp / 52.0 + 9.1), w3);
  float c4 = sbNoise(fp / 420.0 + 1.3);
  float cn = c1 * 0.42 + c2 * 0.3 + c3 * 0.16 + c4 * 0.12;
  // trees grow in the back yards and along the verges, not on the street or the roofs; parks are woods
  float yard = smoothstep(31.0, 37.0, abs(fr.z)) * 0.08 + (1.0 - smoothstep(3.0, 6.0, abs(abs(fr.z) - 11.0))) * 0.08;
  float tv = cn + yard * town + 0.06 * smoothstep(3.0, 20.0, fpx) - road * 0.3 - roofM * 0.28 + wds * 0.18 - cem * 0.04 - smoothstep(-1200.0, -2600.0, fp.x) * 0.1;
  float soft = 0.025 + 0.06 * smoothstep(2.0, 24.0, fpx);
  float cover = smoothstep(0.4 - soft, 0.4 + soft, tv) * mix(1.0, 0.72, uFarBare);
  float hv = mix(0.5, sbNoise(fp / 6.0 + 17.3), w1) * 0.6 + sbNoise(fp / 80.0 + 4.0) * 0.4;
  vec3 crown = mix(uCrA, uCrB, smoothstep(0.32, 0.55, hv));
  crown = mix(crown, uCrC, smoothstep(0.6, 0.75, hv));
  // rounded crowns: lit tops, darker rims (averages out at range)
  crown *= mix(0.95, 0.62 + 0.6 * smoothstep(0.4, 0.55, tv), w2 * (1.0 - uFarBare * 0.6));
  vec3 lawnAvg = texture2D(tGrass, fp / 8.0, 12.0).rgb * uSeason.rgb * uFarLawn;
  vec3 lawn = lawnAvg * (0.86 + 0.2 * c3) * (0.66 + 0.34 * smoothstep(0.24, 0.38, tv)); // shade at the crown edges
  lawn = mix(lawn, lawnAvg * 1.08, cem * 0.6); // the cemetery's open lawns
  vec3 fcol = mix(lawn, roofC, roofM);
  fcol = mix(fcol, vec3(0.06, 0.06, 0.066), road * mix(1.0, 0.6, smoothstep(1.5, 5.0, fpx)));
  fcol = mix(fcol, crown, cover);
  // hand over from the map lawn at the seam to the suburb over the first ~110 m
  vec2 out2 = max(max(uBounds.xy - vGW.xz, vGW.xz - uBounds.xy - uBounds.zw), 0.0);
  float seam = smoothstep(4.0, 60.0, length(out2));
  col = mix(gr, fcol, seam);
  farCover = cover * seam;
#endif
  col = mix(col, texture2D(tPlaza, vGW.xz / 4.0).rgb * stain, sa.r);
  col = mix(col, texture2D(tAsphalt, vGW.xz / 6.0).rgb * 0.95 * stain, sa.g);
  // under trees / planting beds: deeper, cooler grass with a little leaf litter or mulch, never bare mud
  vec3 shadeGr = gr * vec3(0.92, 0.94, 0.86);
  vec3 litter = texture2D(tDirt, vGW.xz / 4.0).rgb;
  float lit = uSeason.a * smoothstep(0.45, 0.75, texture2D(tNoise, vGW.xz / 3.0).r);
  col = mix(col, mix(shadeGr, litter, lit), sa.b);
  // running track (brick-red rubber) and synthetic turf: colours off the county's 2026 aerial, with a fine grain
  if (sb.r + sb.g > 0.0) {
    float grain = texture2D(tNoise, vGW.xz / 0.9).r * 0.5 + texture2D(tNoise, vGW.xz / 5.3 + 0.2).r * 0.5;
    col = mix(col, vec3(0.255, 0.075, 0.042) * (0.7 + 0.35 * grain + 0.25 * macro2), sb.r);
    col = mix(col, vec3(0.05, 0.142, 0.056) * (0.65 + 0.45 * grain + 0.25 * macro), sb.g);
  }
  vec3 bk = texture2D(tBrick, vGW.xz / 2.0).rgb;
  col = mix(col, mix(vec3(dot(bk, vec3(0.3, 0.59, 0.11))), bk, 0.72) * 1.05, sb.b);
  float paved = clamp(sa.r + sa.g + sb.b, 0.0, 1.0);
  // fallen leaves (or petals) under the crowns: clumps of leaf-sized flecks, fewer on paving where they blow away
  if (leafy.x > 0.01) {
    float ln = texture2D(tNoise, vGW.xz / 1.7).r * 0.55 + texture2D(tNoise, vGW.xz / 0.31 + 0.2).r * 0.45;
    float lk0 = smoothstep(0.0, 0.16, ln - (0.72 - 0.36 * leafy.x * (1.0 - 0.6 * paved)));
    vec3 lc = leafy.y < 0.5 ? mix(vec3(0.62, 0.4, 0.03), vec3(0.46, 0.13, 0.02), leafy.y * 2.0) : leafy.y < 0.85 ? mix(vec3(0.46, 0.13, 0.02), vec3(0.17, 0.09, 0.04), (leafy.y - 0.5) / 0.35) : vec3(0.82, 0.6, 0.65);
    col = mix(col, lc * (0.6 + 0.8 * texture2D(tNoise, vGW.xz / 0.23 + 0.6).r), lk0 * 0.85);
  }
  // snow: thinner on paved areas (shovelled), broken up by macro noise
  float sn = uSnow * mix(1.0, 0.55, paved) * smoothstep(0.15, 0.45, uSnow * 0.9 + macro * 0.3);
  sn *= 1.0 - 0.35 * farCover; // snow sits on the ground under the trees, not on the twigs
  vec3 snowCol = texture2D(tSnow, vGW.xz / 10.0).rgb * mix(0.95, 1.03, macro); // drifts: gentle large-scale variation
  col = mix(col, snowCol, clamp(sn, 0.0, 1.0));
  col *= mix(1.0, 0.72, uWet * (1.0 - sn));
#ifdef FAR_FIELD
  float lk = smoothstep(0.5, 1.0, vLake);
  col = mix(col, mix(vec3(0.16, 0.27, 0.31), vec3(0.78, 0.83, 0.87), smoothstep(0.6, 0.9, uSnow)), lk);
#endif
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
  roughnessFactor = mix(roughnessFactor, 0.9, gSnow);
#ifdef FAR_FIELD
  roughnessFactor = mix(roughnessFactor, 0.3, lk);
#endif`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * glint * 2.5;`,
      );
  };
  // far-field canopy per season (linear): crown shadow, crown mid, accent (fall greens, winter evergreens), lawn tint
  const V = (r: number, g: number, b: number) => new THREE.Vector3(r, g, b);
  const FP: Record<string, THREE.Vector3[]> = {
    fall: [V(0.2, 0.075, 0.025), V(0.3, 0.17, 0.03), V(0.08, 0.11, 0.035), V(0.85, 0.78, 0.6)],
    winter: [V(0.12, 0.095, 0.085), V(0.16, 0.125, 0.105), V(0.03, 0.06, 0.03), V(0.95, 0.66, 0.5)],
    spring: [V(0.045, 0.11, 0.028), V(0.09, 0.2, 0.045), V(0.16, 0.26, 0.06), V(0.9, 0.92, 0.76)],
    summer: [V(0.03, 0.075, 0.02), V(0.055, 0.13, 0.03), V(0.095, 0.17, 0.04), V(0.6, 0.65, 0.5)],
  };
  const mix = { winter: overYear([[1, 1], [108, 1], [128, 0], [300, 0], [322, 1]]), spring: overYear([[108, 0], [126, 1], [134, 1], [160, 0]]), summer: overYear([[134, 0], [160, 1], [268, 1], [290, 0]]), fall: overYear([[268, 0], [290, 1], [302, 1], [322, 0]]) };
  const mixW = mix.winter + mix.spring + mix.summer + mix.fall || 1;
  const farPal = [0, 1, 2, 3].map((i) => (Object.keys(mix) as (keyof typeof mix)[]).reduce((o, k) => o.addScaledVector(FP[k][i], mix[k] / mixW), V(0, 0, 0)));
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  groundLayer(mat, 0);
  mat.onBeforeCompile = patch;
  mat.customProgramCacheKey = () => "cwru-ground";
  const farMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  groundLayer(farMat, 0);
  farMat.defines = { FAR_FIELD: "" };
  farMat.onBeforeCompile = patch;
  farMat.customProgramCacheKey = () => "cwru-ground-far";

  // ---- Terrain mesh in chunks (frustum culled separately).
  const { cols, rows, H: TH, step } = terrain;
  // cells per chunk side: chunks 240 / 320 m across whatever the grid step (same draw calls on the 2.5 m grid)
  const CH = Math.min(128, Math.round((quality === "low" ? 240 : 320) / step));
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
      const flat = terrain.flat, bc = (cols - 1) / 2, br = (rows - 1) / 2;
      if (flat && !(ci & 1) && !(cj & 1) && !(nx & 1) && !(nz & 1)) {
        // 2 x 2 blocks (world-geom.ts flatTriangles): a flat big triangle is one triangle, or a fan where the block
        // beside it is cut finer (its in-between node is then a corner here too, so no T-junction cracks)
        const F = (bi: number, bj: number, h: number) => bi < 0 || bj < 0 || bi >= bc || bj >= br || flat[(bj * bc + bi) * 2 + h] === 1;
        const ring: number[] = [];
        const fan = () => {
          let m = ring.findIndex((v, k) => k & 1 && v >= 0);
          if (m < 0) return idx.push(ring[0], ring[4], ring[2]);
          const r = [...ring.slice(m), ...ring.slice(0, m)].filter((v) => v >= 0);
          for (let k = r.length - 1; k > 1; k--) idx.push(r[0], r[k], r[k - 1]);
        };
        for (let j = 0; j < nz; j += 2)
          for (let i = 0; i < nx; i += 2) {
            const bi = (ci + i) / 2, bj = (cj + j) / 2, q = (bj * bc + bi) * 2;
            const v = (di: number, dj: number) => (j + dj) * vx + i + di;
            for (const h of [0, 1]) {
              if (flat[q + h]) {
                // corners and edge middles in order a, (ab), b, (bc), c, (ca) (+x side) / a, (ac), c, (cd), d, (da);
                // an edge middle is used when the triangle across that edge is not flat
                ring.length = 0;
                if (h === 0) ring.push(v(0, 0), F(bi, bj - 1, 1) ? -1 : v(1, 0), v(2, 0), F(bi + 1, bj, 1) ? -1 : v(2, 1), v(2, 2), flat[q + 1] ? -1 : v(1, 1));
                else ring.push(v(0, 0), flat[q] ? -1 : v(1, 1), v(2, 2), F(bi, bj + 1, 0) ? -1 : v(1, 2), v(0, 2), F(bi - 1, bj, 0) ? -1 : v(0, 1));
                fan();
                continue;
              }
              // the four small triangles on this side of the block's diagonal, wound as below
              for (const [di, dj] of h === 0 ? [[0, 0], [1, 0], [1, 1]] : [[0, 0], [0, 1], [1, 1]]) {
                const a = v(di, dj), bb = a + 1, c = a + vx + 1, d = a + vx;
                const both = di !== dj; // cells (1, 0) and (0, 1) lie wholly on one side
                if (h === 0) { idx.push(a, c, bb); if (both) idx.push(a, d, c); }
                else { idx.push(a, d, c); if (both) idx.push(a, c, bb); }
              }
            }
          }
      } else
        for (let j = 0; j < nz; j++)
          for (let i = 0; i < nx; i++) {
            const a = j * vx + i, bb = a + 1, c = a + vx + 1, d = a + vx;
            // diagonal a-c, wound so normals face up (+y): (a, c, b) and (a, d, c)
            idx.push(a, c, bb, a, d, c);
          }
      // only the vertices the triangles use
      const used = new Int32Array(vx * vz).fill(-1);
      let nv = 0;
      for (let k = 0; k < idx.length; k++) {
        const o = idx[k];
        if (used[o] < 0) used[o] = nv++;
        idx[k] = used[o];
      }
      const pk = new Float32Array(nv * 3);
      for (let o = 0; o < vx * vz; o++) if (used[o] >= 0) pk.set(pos.subarray(o * 3, o * 3 + 3), used[o] * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pk, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      geos.push(g);
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
      yield;
    }

  // ---- Far field beyond the mapped area: real coarse ground out past the fog, stitched to the map edge.
  const farGeo = far ? farFieldGeometry(terrain, far) : flatFarGeometry(terrain);
  const farMesh = new THREE.Mesh(farGeo, farMat);
  farMesh.name = "far-field";
  farMesh.userData.keepGeometry = true; // farAt samples it
  const farAt = triSampler(farGeo);
  farMesh.receiveShadow = false;
  farMesh.matrixAutoUpdate = false;
  group.add(farMesh);

  return {
    group,
    surf(x, z) {
      const i = Math.floor(x - b.minX), j = Math.floor(z - b.minZ);
      if (i < 0 || j < 0 || i >= W || j >= H) return SURF.grass;
      return idMap[j * W + i];
    },
    farAt,
    dispose() {
      for (const g of geos) g.dispose();
      farGeo.dispose();
      mat.dispose();
      farMat.dispose();
      texA.dispose();
      texB.dispose();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Far field geometry. A tensor grid whose lines run 100 m apart around the map and widen geometrically outward
// (a few thousand triangles out to 5 km), with a rectangular hole around the map. A stitch band zips the map's
// exact edge vertices (every terrain vertex, so no cracks) to the hole's border vertices; band heights blend
// linearly from the map edge to the coarse DEM over 60..160 m. Earth curvature drops the distant ground a little.

const EARTH_R = 6371000;

function farFieldGeometry(terrain: Terrain, far: FarField): THREE.BufferGeometry {
  const fx1 = far.x0 + (far.cols - 1) * far.step, fz1 = far.z0 + (far.rows - 1) * far.step;
  const farH = (x: number, z: number) => {
    const u0 = Math.min(far.cols - 1.0001, Math.max(0, (x - far.x0) / far.step));
    const v0 = Math.min(far.rows - 1.0001, Math.max(0, (z - far.z0) / far.step));
    const i = Math.floor(u0), j = Math.floor(v0), u = u0 - i, v = v0 - j, h = far.h, c = far.cols;
    return (h[j * c + i] * (1 - u) + h[j * c + i + 1] * u) * (1 - v) + (h[(j + 1) * c + i] * (1 - u) + h[(j + 1) * c + i + 1] * u) * v;
  };
  const S = 100;
  const axis = (lo: number, hi: number, min: number, max: number) => {
    const h0 = Math.floor((lo - 60) / S) * S, h1 = Math.ceil((hi + 60) / S) * S;
    const mid: number[] = [];
    for (let v = h0; v <= h1 + 1e-6; v += S) mid.push(v);
    const left: number[] = [], right: number[] = [];
    for (let v = h0, s = S; v > min; ) { s *= 1.25; v = v - s - min < s * 0.6 ? min : v - s; left.push(v); }
    for (let v = h1, s = S; v < max; ) { s *= 1.25; v = max - v - s < s * 0.6 ? max : v + s; right.push(v); }
    return { a: [...left.reverse(), ...mid, ...right], i0: left.length, i1: left.length + mid.length - 1 };
  };
  const ax = axis(terrain.minX, terrain.maxX, far.x0, fx1), az = axis(terrain.minZ, terrain.maxZ, far.z0, fz1);
  const nx = ax.a.length, nz = az.a.length;
  const cx = (terrain.minX + terrain.maxX) / 2, cz = (terrain.minZ + terrain.maxZ) / 2;
  const pos: number[] = [], lake: number[] = [], idx: number[] = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = ax.a[i], z = az.a[j], h = farH(x, z);
      pos.push(x, h - ((x - cx) ** 2 + (z - cz) ** 2) / (2 * EARTH_R), z);
      lake.push(h <= far.lake + 0.05 ? 1 : 0);
    }
  const node = (i: number, j: number) => j * nx + i;
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      if (i >= ax.i0 && i < ax.i1 && j >= az.i0 && j < az.i1) continue; // the hole
      const a = node(i, j), b = node(i + 1, j), c = node(i + 1, j + 1), d = node(i, j + 1);
      idx.push(a, c, b, a, d, c);
    }
  // stitch band: inner loop = map edge vertices, outer loop = hole border nodes, side by side (corners shared)
  const { cols, rows, H, step } = terrain;
  const inner = (gi: number, gj: number) => {
    pos.push(terrain.minX + gi * step, H[gj * cols + gi], terrain.minZ + gj * step);
    lake.push(0);
    return pos.length / 3 - 1;
  };
  const innerIds: number[] = [];
  const side = (A: number[], tA: number[], B: number[], tB: number[]) => {
    let p = 0, q = 0;
    while (p < A.length - 1 || q < B.length - 1) {
      if (q >= B.length - 1 || (p < A.length - 1 && tA[p + 1] <= tB[q + 1])) { idx.push(A[p], A[p + 1], B[q]); p++; }
      else { idx.push(A[p], B[q + 1], B[q]); q++; }
    }
  };
  const ramp = (n: number) => Array.from({ length: n }, (_, k) => k / (n - 1));
  // corner vertices of the map edge are shared between sides
  const c00 = inner(0, 0), c10 = inner(cols - 1, 0), c11 = inner(cols - 1, rows - 1), c01 = inner(0, rows - 1);
  innerIds.push(c00, c10, c11, c01);
  const edgeRun = (fixed: "n" | "e" | "s" | "w") => {
    const out: number[] = [];
    if (fixed === "n") { out.push(c00); for (let i = 1; i < cols - 1; i++) out.push(inner(i, 0)); out.push(c10); }
    if (fixed === "e") { out.push(c10); for (let j = 1; j < rows - 1; j++) out.push(inner(cols - 1, j)); out.push(c11); }
    if (fixed === "s") { out.push(c11); for (let i = cols - 2; i > 0; i--) out.push(inner(i, rows - 1)); out.push(c01); }
    if (fixed === "w") { out.push(c01); for (let j = rows - 2; j > 0; j--) out.push(inner(0, j)); out.push(c00); }
    for (let k = 1; k < out.length - 1; k++) innerIds.push(out[k]);
    return out;
  };
  const holeRun = (fixed: "n" | "e" | "s" | "w") => {
    const out: number[] = [];
    if (fixed === "n") for (let i = ax.i0; i <= ax.i1; i++) out.push(node(i, az.i0));
    if (fixed === "e") for (let j = az.i0; j <= az.i1; j++) out.push(node(ax.i1, j));
    if (fixed === "s") for (let i = ax.i1; i >= ax.i0; i--) out.push(node(i, az.i1));
    if (fixed === "w") for (let j = az.i1; j >= az.i0; j--) out.push(node(ax.i0, j));
    return out;
  };
  for (const f of ["n", "e", "s", "w"] as const) {
    const A = edgeRun(f), B = holeRun(f);
    side(A, ramp(A.length), B, ramp(B.length));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aLake", new THREE.Float32BufferAttribute(lake, 1));
  g.setIndex(idx);
  faceUp(g);
  g.computeVertexNormals();
  // map-edge vertices: take the normal from the map's own slope, so the shading carries across the seam
  const nrm = g.getAttribute("normal") as THREE.BufferAttribute;
  const e = step;
  for (const id of innerIds) {
    const x = pos[id * 3], z = pos[id * 3 + 2];
    const xl = Math.max(terrain.minX, x - e), xr = Math.min(terrain.maxX, x + e), zu = Math.max(terrain.minZ, z - e), zd = Math.min(terrain.maxZ, z + e);
    const gx = (terrain.at(xr, z) - terrain.at(xl, z)) / (xr - xl), gz = (terrain.at(x, zd) - terrain.at(x, zu)) / (zd - zu);
    const l = Math.hypot(gx, 1, gz);
    nrm.setXYZ(id, -gx / l, 1 / l, -gz / l);
  }
  g.computeBoundingSphere();
  return g;
}

/** Height sampler on a mesh's own triangles (xz bucketed), NaN outside them. */
function triSampler(g: THREE.BufferGeometry): (x: number, z: number) => number {
  const p = g.getAttribute("position") as THREE.BufferAttribute, ix = g.getIndex()!;
  g.computeBoundingBox();
  const bb = g.boundingBox!, C = 200;
  const nx = Math.ceil((bb.max.x - bb.min.x) / C) + 1, nz = Math.ceil((bb.max.z - bb.min.z) / C) + 1;
  const cells: number[][] = Array.from({ length: nx * nz }, () => []);
  for (let t = 0; t < ix.count; t += 3) {
    const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2);
    const x0 = Math.min(p.getX(a), p.getX(b), p.getX(c)), x1 = Math.max(p.getX(a), p.getX(b), p.getX(c));
    const z0 = Math.min(p.getZ(a), p.getZ(b), p.getZ(c)), z1 = Math.max(p.getZ(a), p.getZ(b), p.getZ(c));
    for (let j = Math.floor((z0 - bb.min.z) / C); j <= Math.floor((z1 - bb.min.z) / C); j++)
      for (let i = Math.floor((x0 - bb.min.x) / C); i <= Math.floor((x1 - bb.min.x) / C); i++) cells[j * nx + i].push(t);
  }
  return (x, z) => {
    const i = Math.floor((x - bb.min.x) / C), j = Math.floor((z - bb.min.z) / C);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return NaN;
    for (const t of cells[j * nx + i]) {
      const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2);
      const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b), bz = p.getZ(b), cx = p.getX(c), cz = p.getZ(c);
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(det) < 1e-9) continue;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      return l1 * p.getY(a) + l2 * p.getY(b) + l3 * p.getY(c);
    }
    return NaN;
  };
}

/** No far data (tests, mocks): a flat apron at the mean map-edge height, stitched the same way to the edge. */
function flatFarGeometry(terrain: Terrain): THREE.BufferGeometry {
  const { cols, rows, H } = terrain;
  let edge = 0, ne = 0;
  for (let i = 0; i < cols; i++) { edge += H[i] + H[(rows - 1) * cols + i]; ne += 2; }
  edge /= ne;
  const R = 6000, c = 2;
  const h = new Float32Array(c * c).fill(edge - 2);
  return farFieldGeometry(terrain, { step: 2 * R, x0: terrain.minX - R, z0: terrain.minZ - R, cols: c, rows: c, h, lake: -1e9 });
}

/** Flip any triangle whose normal points down. */
function faceUp(g: THREE.BufferGeometry) {
  const p = g.getAttribute("position") as THREE.BufferAttribute, ix = g.getIndex()!;
  for (let k = 0; k < ix.count; k += 3) {
    const a = ix.getX(k), b = ix.getX(k + 1), c = ix.getX(k + 2);
    const ax = p.getX(a), az = p.getZ(a);
    if ((p.getZ(b) - az) * (p.getX(c) - ax) - (p.getX(b) - ax) * (p.getZ(c) - az) < 0) {
      ix.setX(k + 1, c);
      ix.setX(k + 2, b);
    }
  }
}
