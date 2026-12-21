// Shared building kit: materials (with night window glow + snow on upward faces), the per-material Geo set,
// and extrusion helpers used by both the generic OSM buildings and the hand-built landmarks.
import * as THREE from "three";
import type { Collider, Quality, World, XZ } from "./contracts";
import { Geo, type V3 } from "./buildings-geo";
import { NORTH_FACADES, NORTH_SOLID } from "./buildings-tex-north";
import { glassFacade, glassPanel } from "./buildings-glass";
import { ENV, NOISE_GLSL } from "./render-env";
import { ashlarTex, FACADE_DEPTH, facadeTex, wallDetail, wallLum, roofFlatTex, seamTex, slateTex, windowAtlas, type Facade, type FacadeKind } from "./buildings-tex";
import { shingleTex } from "./north2-tex";

export type MatKey = FacadeKind | "ashlar" | "plain" | "roofFlat" | "slate" | "seam" | "steel" | "window" | "dark" | "shingle";
export const FACADES: FacadeKind[] = ["brick", "dorm", "stone", "modern", "glass", "concrete", "house", "garage", "gothic", "georgian", "midcentury", "buff", "limestone", "modbrick", "greystone", ...NORTH_FACADES];
export const MAT_KEYS: MatKey[] = [...FACADES, "ashlar", "plain", "roofFlat", "slate", "seam", "steel", "window", "dark", "shingle"];

export interface Kit {
  g: Record<MatKey, Geo>;
  world: World;
  quality: Quality;
  colliders: Collider[];
  extra: THREE.Object3D[]; // meshes with their own textures (signs)
  lights: { x: number; y: number; z: number; r: number; color: string }[]; // fake glow sprites at night
  signs: Sign[]; // text panels, packed into one atlas texture + one mesh
  doors: KitDoor[]; // door sills (tests / audits) and building entrances (interiors.ts)
  /** Detail drawn only near the camera, by LOD_CELL square (nearKit). */
  cells: Map<string, { x0: number; z0: number; g: Record<MatKey, Geo> }>;
}

/** A door: (x, z) 0.5 m out from the facade, sill y, outward normal, building id (interiors.ts walks you in). */
export interface KitDoor { x: number; z: number; y: number; ground: number; nx: number; nz: number; name?: string; steps: number; bid?: string; main?: boolean; w?: number; kind?: string }

// A text panel: 4 world corners (bottom-left, bottom-right, top-right, top-left seen from the front).
export interface Sign {
  lines: { text: string; size: number; y: number; weight?: string; family?: string }[]; // size/y relative to panel height
  color: string;
  bg: string;
  corners: [V3, V3, V3, V3];
  aspect: number; // width / height of the panel
}

export function newKit(world: World, quality: Quality): Kit {
  const g = {} as Record<MatKey, Geo>;
  for (const k of MAT_KEYS) g[k] = new Geo();
  return { g, world, quality, colliders: [], extra: [], lights: [], signs: [], doors: [], cells: new Map() };
}

/** Side of the squares that near detail is drawn by, and how close (to the square) the camera must be to see it. */
export const LOD_CELL = 200, LOD_NEAR = 170;
/**
 * The same kit, drawing into the geometry of the square round (x, z): shown only within LOD_NEAR m of the camera
 * (buildings.ts). Doors, colliders, lights and signs still go to the kit. Pair it with a cheap shell in the kit itself.
 */
export function nearKit(k: Kit, x: number, z: number): Kit {
  const i = Math.floor(x / LOD_CELL), j = Math.floor(z / LOD_CELL), id = i + "," + j;
  let c = k.cells.get(id);
  if (!c) {
    const g = {} as Record<MatKey, Geo>;
    for (const m of MAT_KEYS) g[m] = new Geo();
    g.steel = g.slate = g.plain; // a few draw calls a square: small parts in plain colours
    k.cells.set(id, (c = { x0: i * LOD_CELL, z0: j * LOD_CELL, g }));
  }
  return { ...k, g: c.g };
}

// ------------------------------------------------------------------------------------------------
// Materials
// ------------------------------------------------------------------------------------------------

export const snowUniform = { value: 0 };

// Per facade kind: the window-free band of each floor in the texture (m above the floor line), copied over
// windows that would sit too close to grade.
const SOLID: Record<FacadeKind, [number, number]> = {
  brick: [0.2, 0.62], dorm: [0.1, 0.72], stone: [0.08, 0.55], modern: [0.12, 0.85],
  glass: [0.1, 0.7], concrete: [0.12, 0.82], house: [0.05, 0.78], garage: [0.1, 1.0],
  gothic: [0.08, 0.6], georgian: [0.08, 0.6], midcentury: [0.36, 0.52], buff: [0.32, 0.85], limestone: [0.05, 0.7], modbrick: [0.08, 0.5], greystone: [0.08, 0.45],
  ...NORTH_SOLID,
};

// Masonry of each family: coursing, mortar colour, how much tone varies brick to brick, and relief strength.
type Masonry = { det: "brick" | "ashlar"; mortar: string; tone: number; bump: number };
const brick = (mortar: string, tone = 0.8): Masonry => ({ det: "brick", mortar, tone, bump: 0.55 });
const ashlar = (mortar: string, tone: number, bump: number): Masonry => ({ det: "ashlar", mortar, tone, bump });
const MASONRY: Partial<Record<FacadeKind, Masonry>> = {
  brick: brick("#b0a496"), dorm: brick("#b4a898"), gothic: brick("#958a7c", 1.0), georgian: brick("#b8ac9c"), midcentury: brick("#978a7e", 0.6),
  buff: brick("#a89f92", 0.5), modbrick: brick("#80776d", 1.0), precast: brick("#988c80"), ribbed: brick("#8c8074"),
  stone: ashlar("#6b6253", 1.1, 0.9), greystone: ashlar("#7d7a74", 0.6, 0.55), limestone: ashlar("#a39d92", 0.22, 0.25), punched: ashlar("#b3aa96", 0.2, 0.2), warehouse: ashlar("#b5ac98", 0.2, 0.2),
};

// Facade grade handling (walls only; aGround = NO_GROUND elsewhere): a plain plinth course from the ground up to
// PLINTH m, and any floor whose windows would start less than WIN_CLEAR m above the local ground shows solid wall
// instead (so a sloping site never cuts a window mid-pane; the uphill side reads as a wall at grade).
const FACADE_VERT_HEAD = `attribute float aGround;\nvarying float vGround;\nvarying float vRawV;\nvarying float vRawU;`;
const FACADE_VERT = `vGround = aGround;\nvRawV = uv.y;\nvRawU = uv.x;`;
const FACADE_FRAG_HEAD = /* glsl */ `uniform float uFloorH;
uniform float uRepY;
uniform float uRepX;
uniform vec2 uSolid;
uniform sampler2D uDet;
uniform vec2 uDetM;
uniform vec3 uMortar;
uniform vec3 uDetK; // on/off, tone, bump
uniform vec3 uSunDir;
uniform float uWallLum;
varying float vGround;
varying float vRawV;
varying float vRawU;
`;
const FACADE_MAP = /* glsl */ `
  float facMask = 0.0, facSun = 1.0, facAO = 1.0, facWall = 0.0;
  vec3 facN = vec3( 0.0 ), facT = vec3( 0.0 );
  vec2 facM = vec2( 1.0 ); // world metres per facade metre along the wall and up it
  vec4 facDet = vec4( 0.5 );
  vec2 facUv = vMapUv; // facade uv after the grade fix (the spec map follows it)
  {
    vec2 fuv = vMapUv;
    if (vGround > -1e4) {
      float fv = mod(vRawV, uFloorH);
      float fb = vWp.y - fv; // this floor's line in world y
      if (fb + uSolid.y < vGround + 0.35 && (fv > uSolid.x || vGround > 9e3)) {
        // ping-pong the solid band so the brick/stone courses carry on without a seam
        float h = uSolid.y - uSolid.x;
        float q = mod(fv - uSolid.x, 2.0 * h);
        q = q > h ? 2.0 * h - q : q;
        fuv.y = (vRawV - fv + uSolid.x + q) * uRepY;
        facMask = 1.0;
      }
    }
    // Window reveals: march the view ray into the relief in the spec map's B channel, so frames and glass sit back
    // behind the wall and stone trim stands out. Then look toward the sun for the shadow the wall throws on them.
    vec2 gx = dFdx( vMapUv ), gy = dFdy( vMapUv );
    vec3 px = dFdx( vWp ), py = dFdy( vWp );
    vec2 ux = dFdx( vec2( vRawU, vRawV ) ), uy = dFdy( vec2( vRawU, vRawV ) );
    facN = normalize( cross( px, py ) );
    float ud = ux.x * uy.y - ux.y * uy.x;
    vec3 tq = ( px * uy.y - py * ux.y ) * sign( ud );
    float tl = length( tq );
    vec3 toCam = cameraPosition - vWp;
    float dist = length( toCam );
    facT = tl > 1e-9 ? tq / tl : vec3( 0.0 );
    if ( abs( ud ) > 1e-12 ) facM = clamp( vec2( tl, length( py * ux.x - px * uy.x ) ) / abs( ud ), 0.2, 5.0 );
    float relief = facMask < 0.5 && abs( facN.y ) < 0.4 && tl > 1e-9 ? 1.0 - smoothstep( 45.0, 70.0, dist ) : 0.0;
    vec2 rep = vec2( uRepX, uRepY );
    if ( relief > 0.0 ) {
      vec3 vd = toCam / dist;
      float D = ${FACADE_DEPTH.toFixed(2)} * relief;
      vec2 slope = -vec2( dot( vd, facT ), vd.y ) / max( dot( vd, facN ), 0.3 ) * D * rep;
      float t = 0.0, h = textureGrad( roughnessMap, fuv, gx, gy ).b, pt = 0.0;
      for ( int i = 0; i < 12; i++ ) {
        if ( t >= h ) break;
        pt = t;
        t += 0.0834;
        h = textureGrad( roughnessMap, fuv + slope * t, gx, gy ).b;
      }
      // close in on the crossing, or the edges of narrow mullions come out as stair steps
      for ( int i = 0; i < 4; i++ ) {
        float m = 0.5 * ( pt + t );
        if ( m < textureGrad( roughnessMap, fuv + slope * m, gx, gy ).b ) pt = m;
        else t = m;
      }
      fuv += slope * t;
      vec3 lv = vec3( dot( uSunDir, facT ), uSunDir.y, dot( uSunDir, facN ) );
      if ( t > 0.4 ) {
        if ( lv.z > 0.02 ) {
          vec2 ls = lv.xy / max( lv.z, 0.2 ) * D * rep;
          float sh = 0.0;
          for ( int i = 1; i <= 3; i++ ) {
            float u = t * float( i ) * 0.3;
            sh = max( sh, smoothstep( 0.03, 0.12, t - u - textureGrad( roughnessMap, fuv + ls * u, gx, gy ).b ) );
          }
          facSun = 1.0 - sh * relief;
        }
        // and the soft corner under the head of the opening
        float up = textureGrad( roughnessMap, fuv + vec2( 0.0, 0.16 * uRepY ), gx, gy ).b;
        facAO = 1.0 - 0.4 * relief * smoothstep( 0.1, 0.4, t - up );
      }
    }
    facUv = fuv;
    vec4 sampledDiffuseColor = textureGrad( map, fuv, gx, gy );
    diffuseColor *= sampledDiffuseColor;
    // Masonry: courses, joints and brick-to-brick colour at real size, on bare wall only (not trim, frame or glass).
    vec4 fsp = textureGrad( roughnessMap, fuv, gx, gy );
    // (tested a few cm to either side too: the blurred edge between trim and frame passes through the wall's depth)
    vec2 e = vec2( 0.04 ) * rep;
    vec3 fb = vec3( fsp.b, textureGrad( roughnessMap, fuv + e, gx, gy ).b, textureGrad( roughnessMap, fuv - e, gx, gy ).b );
    vec3 fw = smoothstep( 0.06, 0.14, fb ) * ( 1.0 - smoothstep( 0.22, 0.34, fb ) );
    facWall = min( fw.x, min( fw.y, fw.z ) );
    if ( vGround > -1e4 && vGround < 9e3 && vWp.y < vGround + 0.5 ) facWall = 0.0;
    facDet = texture2D( uDet, vec2( vRawU, vWp.y ) / uDetM );
    float dk = uDetK.x * facWall;
    // fired clay is never pure red: hold the green and blue up, however strong the tint
    diffuseColor.gb = mix( diffuseColor.gb, max( diffuseColor.gb, diffuseColor.rr * vec2( 0.27, 0.18 ) ), dk );
    diffuseColor.rgb *= 1.0 + ( facDet.b - 0.5 ) * uDetK.y * dk;
    diffuseColor.rgb = mix( diffuseColor.rgb, uMortar, facDet.a * dk * 0.85 );
    // Weathering on everything but glass: broad tone drift, rain streaks, soot and damp toward the ground.
    vec2 wm = vec2( vRawU, vWp.y );
    float wn = facNoise( wm * 0.22 ) * 0.6 + facNoise( wm * vec2( 1.7, 0.16 ) ) * 0.4;
    float wk = ( 1.0 - fsp.r ) * ( uDetK.x > 0.5 ? 1.0 : 0.6 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.5, 0.2 ) ) ), 0.26 * wk );
    diffuseColor.rgb *= 1.0 + ( wn - 0.5 ) * 0.42 * wk;
    if ( vGround > -1e4 && vGround < 9e3 ) diffuseColor.rgb *= 1.0 - 0.34 * wk * ( 1.0 - smoothstep( 0.4, 2.6, vWp.y - vGround + wn * 1.2 ) );
    diffuseColor.rgb *= facAO;
    if (vGround > -1e4 && vGround < 9e3 && vWp.y < vGround + 0.5) {
      // plinth: smooth cast stone, a shadowed drip line on top
      float n = fract(sin(dot(floor(vWp.xz * 2.0 + vWp.y * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
      vec3 pc = vec3(0.34, 0.32, 0.29) * (0.93 + 0.07 * n);
      diffuseColor.rgb = vWp.y > vGround + 0.44 ? pc * 0.55 : pc;
      facMask = 1.0;
    }
  }
`;

// Facade spec map (buildings-tex: R = glass mask, G = roughness) sampled at the grade-fixed facade uv: window glass
// is glossy and dark, so it shows the real sky / sunset from the environment map instead of a painted gradient.
const FACADE_SPEC = `
  float roughnessFactor = roughness;
  vec4 texelRoughness = textureGrad( roughnessMap, facUv, dFdx( vMapUv ), dFdy( vMapUv ) );
  float facGlass = texelRoughness.r * (1.0 - facMask);
  roughnessFactor *= mix(texelRoughness.g, 0.9, facMask);
  /*glass-rough*/
`;
const FACADE_NORMAL = /* glsl */ `
  {
    vec2 nd = ( facDet.rg * 2.0 - 1.0 ) * uDetK.x * uDetK.z * facWall;
    normal = normalize( normal + ( viewMatrix * vec4( facT * nd.x + vec3( 0.0, nd.y, 0.0 ), 0.0 ) ).xyz );
  }`;
const FACADE_SUN = `  reflectedLight.directDiffuse *= facSun;
  reflectedLight.directSpecular *= facSun;`;

// Weathering for the plain, stone, roof and metal materials (the facades have their own above): tone drift and rain
// streaks down walls, puddle stains and dust on flat roofs and ledges.
const BARE_WEATHER = /* glsl */ `
          vec2 bw = vec2( vWp.x + vWp.z, vWp.y );
          float bn = vUpY > 0.5 ? facNoise( vWp.xz * 0.16 ) * 0.6 + facNoise( vWp.xz * 0.9 ) * 0.4
                                : facNoise( bw * 0.22 ) * 0.55 + facNoise( bw * vec2( 2.1, 0.18 ) ) * 0.45;
          diffuseColor.rgb *= 1.0 + ( bn - 0.55 ) * 0.34;
          diffuseColor.rgb *= mix( vec3( 1.02, 1.0, 0.95 ), vec3( 1.0 ), bn );`;

export function patchSnow(m: THREE.MeshStandardMaterial, fac?: Facade) {
  const ms = fac ? MASONRY[fac.kind] : undefined, det = fac ? wallDetail(ms?.det ?? "brick") : null;
  const fu = fac && det
    ? {
        uFloorH: { value: fac.floorH }, uRepY: { value: 1 / (fac.floorH * fac.floors) }, uRepX: { value: 1 / (fac.bayW * fac.bays) }, uSolid: { value: new THREE.Vector2(...SOLID[fac.kind]) },
        uDet: { value: det.tex }, uDetM: { value: new THREE.Vector2(...det.meters) }, uMortar: { value: new THREE.Color(ms?.mortar ?? "#888888") },
        uDetK: { value: new THREE.Vector3(ms ? 1 : 0, ms?.tone ?? 0, ms?.bump ?? 0) }, uSunDir: ENV.sunDir, uWallLum: { value: wallLum(fac.kind) },
      }
    : null;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = snowUniform;
    if (fu) Object.assign(sh.uniforms, fu);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vUpY;\nvarying vec3 vWp;" + (fu ? "\n" + FACADE_VERT_HEAD : ""))
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvUpY = normal.y;\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;" + (fu ? "\n" + FACADE_VERT : ""));
    if (fu)
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + FACADE_FRAG_HEAD)
        .replace("#include <map_fragment>", FACADE_MAP)
        .replace("#include <emissivemap_fragment>", "/*glass-emit*/")
        .replace("#include <normal_fragment_maps>", FACADE_NORMAL)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n" + FACADE_SUN)
        .replace("#include <roughnessmap_fragment>", FACADE_SPEC);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + NOISE_GLSL + "\nuniform float uSnow;\nvarying float vUpY;\nvarying vec3 vWp;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          ${fu ? "" : BARE_WEATHER}
          // Real pale stone and paint reflect about half the light, never the near-white of a colour chip
          float al = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb *= (min(al, 0.28) + max(al - 0.28, 0.0) * 0.45) / max(al, 1e-3);
          float n = fract(sin(dot(floor(vWp.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
          float s = uSnow * smoothstep(0.45, 0.8, vUpY + n * 0.12);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.98), s);
        }`,
      );
    // a wall in its own colour (wallTrue, buildings-tex.ts: vertex colour + 2): the bare wall recoloured with the
    // painted masonry's light and dark kept; frames, trim and glass as painted
    if (fu)
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <color_fragment>",
        `vec3 facPre = diffuseColor.rgb;
        #include <color_fragment>
        #ifdef USE_COLOR
        if ( vColor.r > 1.5 && uWallLum > 0.0 )
          diffuseColor.rgb = mix( facPre, ( vColor.rgb - 2.0 ) * dot( facPre, vec3( 0.2126, 0.7152, 0.0722 ) ) / uWallLum, facWall );
        #endif`,
      );
    if (fac) glassFacade(sh, fac);
  };
  m.customProgramCacheKey = () => (fu ? "cwru-bld-facade" : "cwru-bld-snow");
}

export interface Mats {
  m: Record<MatKey, THREE.MeshStandardMaterial>;
  glow: THREE.MeshStandardMaterial[]; // materials whose emissiveIntensity follows night
}

export function makeMats(): Mats {
  const m = {} as Record<MatKey, THREE.MeshStandardMaterial>;
  const glow: THREE.MeshStandardMaterial[] = [];
  for (const k of FACADES) {
    const f = facadeTex(k);
    // roughness comes from the facade spec map (glass, frames, wall); see FACADE_SPEC
    const mat = new THREE.MeshStandardMaterial({
      map: f.map,
      emissiveMap: f.emissive,
      roughnessMap: f.spec,
      emissive: new THREE.Color(1, 1, 1),
      emissiveIntensity: 0,
      vertexColors: true,
      roughness: 1,
      metalness: 0,
    });
    glow.push(mat);
    m[k] = mat;
  }
  const at = windowAtlas();
  m.window = new THREE.MeshStandardMaterial({ map: at.map, emissiveMap: at.emissive, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: 0.3, metalness: 0.1 });
  glow.push(m.window);
  m.ashlar = new THREE.MeshStandardMaterial({ map: ashlarTex(), bumpMap: ashlarTex(), bumpScale: 1.5, vertexColors: true, roughness: 0.82 });
  m.plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  m.roofFlat = new THREE.MeshStandardMaterial({ map: roofFlatTex(), vertexColors: true, roughness: 0.95 });
  m.slate = new THREE.MeshStandardMaterial({ map: slateTex(), bumpMap: slateTex(), bumpScale: 1.5, vertexColors: true, roughness: 0.75 });
  m.seam = new THREE.MeshStandardMaterial({ map: seamTex(), vertexColors: true, roughness: 0.55, metalness: 0.2 });
  // Stainless steel without an env map: the shine is baked into vertex colors (see steelColor), plus a tight highlight.
  m.steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.12, side: THREE.DoubleSide });
  // Peter B. Lewis: real metal, so it mirrors the sky (north2-pbl.ts).
  m.shingle = new THREE.MeshStandardMaterial({ map: shingleTex(), vertexColors: true, roughness: 0.34, metalness: 0.82, side: THREE.DoubleSide });
  // Night-lit dark panels (lobby glass, lit signage backs).
  m.dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, emissive: 0xffd9a0, emissiveIntensity: 0 });
  // Glass and printed walls give way to a trim, band or door frame drawn in their plane, instead of flickering
  // with it (scripts/window-audit.mjs lists those): their depth goes back one step.
  for (const k of [...FACADES, "window", "dark"] as MatKey[]) Object.assign(m[k], { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  for (const k of MAT_KEYS) patchSnow(m[k], (FACADES as string[]).includes(k) ? facadeTex(k as FacadeKind) : undefined);
  glassPanel(m.dark, "dark");
  glassPanel(m.window, "window");
  return { m, glow };
}

// ------------------------------------------------------------------------------------------------
// Ground / footprint helpers
// ------------------------------------------------------------------------------------------------

export function groundRange(world: World, pts: XZ[]) {
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) {
    const h = world.heightAt(p[0], p[1]);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  if (!isFinite(lo)) lo = hi = 0;
  return { lo, hi };
}

// ------------------------------------------------------------------------------------------------
// Extrusion helpers
// ------------------------------------------------------------------------------------------------

// Walls along a ring (positive area = outer, negative = hole). top may be a function of (x, z) for curved roofs:
// edges are then split every `step` meters so the wall top follows it. vs scales the facade v (texture meters per
// world meter) so a building whose storey height differs from the texture's floorH still shows one window row per storey.
export function walls(
  g: Geo,
  ring: XZ[],
  y0: number,
  top: number | ((x: number, z: number) => number),
  vBase: number,
  fac: Facade | null,
  uOff = 0,
  step = 3,
  vs = 1,
  skip?: (a: XZ, b: XZ) => boolean, // edges left open (a glass tower drawn by its feature)
) {
  const n = ring.length;
  let u = uOff;
  // Facade walls carry the ground height per vertex (see Geo.gnd); split them where the ground bends so the
  // interpolated grade line follows the terrain.
  const gf = fac ? wallGround : null;
  g.groundFn = gf;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05 || skip?.(a, b)) continue;
    let uLen = len;
    if (fac) {
      const bays = Math.max(1, Math.round(len / fac.bayW));
      uLen = bays * fac.bayW;
      if (len < fac.bayW * 0.6) uLen = len; // sliver: don't stretch a whole window bay
    }
    const segs = typeof top === "number" ? 1 : Math.max(1, Math.ceil(len / step));
    const ts: number[] = [];
    for (let s = 0; s < segs; s++) {
      const s0 = s / segs, s1 = (s + 1) / segs;
      ts.push(s0);
      if (gf) splitGround(gf, a, b, len, s0, s1, ts, 0);
    }
    ts.push(1);
    for (let s = 0; s < ts.length - 1; s++) {
      const t0 = ts[s], t1 = ts[s + 1];
      const ax = a[0] + (b[0] - a[0]) * t0, az = a[1] + (b[1] - a[1]) * t0;
      const bx = a[0] + (b[0] - a[0]) * t1, bz = a[1] + (b[1] - a[1]) * t1;
      const ta = typeof top === "number" ? top : top(ax, az);
      const tb = typeof top === "number" ? top : top(bx, bz);
      const ua = u + uLen * t0, ub = u + uLen * t1;
      // b -> a winding faces outward (dz, -dx) for a positive-area ring.
      g.quad([bx, y0, bz], [ax, y0, az], [ax, ta, az], [bx, tb, bz], [ub, (y0 - vBase) * vs, ua, (y0 - vBase) * vs, ua, (ta - vBase) * vs, ub, (tb - vBase) * vs]);
    }
    // Keep the bay phase continuous only on facades; restart at whole bays so corners don't cut windows.
    u += fac ? Math.round(uLen / fac.bayW) * fac.bayW : uLen;
  }
  g.groundFn = null;
}

// Ground sampler for facade walls; set by createBuildings while it builds (null: no grade masking).
let wallGround: ((x: number, z: number) => number) | null = null;
export function setWallGround(fn: ((x: number, z: number) => number) | null) {
  wallGround = fn;
}

// Push interior split points (in (t0, t1), ascending) where the ground along a->b departs from a straight line.
function splitGround(gf: (x: number, z: number) => number, a: XZ, b: XZ, len: number, t0: number, t1: number, out: number[], depth: number) {
  if (depth > 6 || (t1 - t0) * len < 1.5) return;
  const tm = (t0 + t1) / 2;
  const G = (t: number) => gf(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
  // check the quarter points too, so a bump between samples is not missed
  const g0 = G(t0), g1 = G(t1);
  let dev = 0;
  for (const q of [0.25, 0.5, 0.75]) dev = Math.max(dev, Math.abs(G(t0 + (t1 - t0) * q) - (g0 + (g1 - g0) * q)));
  if (dev < 0.12) return;
  splitGround(gf, a, b, len, t0, tm, out, depth + 1);
  out.push(tm);
  splitGround(gf, a, b, len, tm, t1, out, depth + 1);
}

// Horizontal cap (with holes). up = faces +y. y may be a function for sloped caps. uv = world x, z in meters.
export function cap(g: Geo, outer: XZ[], holes: XZ[][] | undefined, y: number | ((x: number, z: number) => number), up = true) {
  const contour = outer.map((p) => new THREE.Vector2(p[0], p[1]));
  const hs = (holes ?? []).map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));
  let tris: number[][];
  try {
    tris = THREE.ShapeUtils.triangulateShape(contour, hs);
  } catch {
    return;
  }
  const all = contour.concat(...hs);
  const Y = (x: number, z: number) => (typeof y === "number" ? y : y(x, z));
  for (const [ia, ib, ic] of tris) {
    const A = all[ia], B = all[ib], C = all[ic];
    if (!A || !B || !C) continue;
    // normal y of triangle (A,B,C) in xz: (B-A) x (C-A) gives ny = dz1*dx2 - dx1*dz2
    const ny = (B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y);
    const a: V3 = [A.x, Y(A.x, A.y), A.y], b: V3 = [B.x, Y(B.x, B.y), B.y], c: V3 = [C.x, Y(C.x, C.y), C.y];
    if (ny > 0 === up) g.tri(a, b, c, [A.x, A.y, B.x, B.y, C.x, C.y]);
    else g.tri(a, c, b, [A.x, A.y, C.x, C.y, B.x, B.y]);
  }
}

// Ring band between two offsets of a ring (e.g. parapet top, cornice soffit). Faces up or down.
export function band(g: Geo, inner: XZ[], outer: XZ[], y: number, up: boolean) {
  const n = inner.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a: V3 = [inner[i][0], y, inner[i][1]], b: V3 = [inner[j][0], y, inner[j][1]];
    const c: V3 = [outer[j][0], y, outer[j][1]], d: V3 = [outer[i][0], y, outer[i][1]];
    g.quadOut(a, b, c, d, 0, up ? 1 : -1, 0, [a[0], a[2], b[0], b[2], c[0], c[2], d[0], d[2]]);
  }
}

// Reverse a ring (to make walls face inward, e.g. inner face of a parapet).
export function rev(r: XZ[]): XZ[] {
  return r.slice().reverse();
}

// Fake shiny stainless steel color from a normal: sky reflection up top, dark horizon band, bright ground bounce.
export function steelColor(out: THREE.Color, nx: number, ny: number, nz: number, phase = 0) {
  const t = ny * 0.5 + 0.5;
  const streak = 0.5 + 0.5 * Math.sin((nx * 2.3 + nz * 1.7) * 3 + phase);
  const sky = new THREE.Color(0.86, 0.9, 0.96);
  const hor = new THREE.Color(0.6, 0.63, 0.67);
  const gnd = new THREE.Color(0.78, 0.76, 0.72);
  if (t > 0.5) out.copy(hor).lerp(sky, Math.min(1, (t - 0.5) * 2.6));
  else out.copy(gnd).lerp(hor, Math.min(1, t * 2));
  out.multiplyScalar(0.88 + streak * 0.24);
  return out;
}
