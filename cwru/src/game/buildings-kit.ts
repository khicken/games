// Shared building kit: materials (with night window glow + snow on upward faces), the per-material Geo set,
// and extrusion helpers used by both the generic OSM buildings and the hand-built landmarks.
import * as THREE from "three";
import type { Collider, Quality, World, XZ } from "./contracts";
import { Geo, type V3 } from "./buildings-geo";
import { ashlarTex, facadeTex, roofFlatTex, seamTex, slateTex, windowAtlas, type Facade, type FacadeKind } from "./buildings-tex";

export type MatKey = FacadeKind | "ashlar" | "plain" | "roofFlat" | "slate" | "seam" | "steel" | "window" | "dark";
export const MAT_KEYS: MatKey[] = ["brick", "dorm", "stone", "modern", "glass", "concrete", "house", "garage", "ashlar", "plain", "roofFlat", "slate", "seam", "steel", "window", "dark"];
export const FACADES: FacadeKind[] = ["brick", "dorm", "stone", "modern", "glass", "concrete", "house", "garage"];

export interface Kit {
  g: Record<MatKey, Geo>;
  world: World;
  quality: Quality;
  colliders: Collider[];
  extra: THREE.Object3D[]; // meshes with their own textures (signs)
  lights: { x: number; y: number; z: number; r: number; color: string }[]; // fake glow sprites at night
  signs: Sign[]; // text panels, packed into one atlas texture + one mesh
}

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
  return { g, world, quality, colliders: [], extra: [], lights: [], signs: [] };
}

// ------------------------------------------------------------------------------------------------
// Materials
// ------------------------------------------------------------------------------------------------

export const snowUniform = { value: 0 };

function patchSnow(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = snowUniform;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vUpY;\nvarying vec3 vWp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvUpY = normal.y;\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uSnow;\nvarying float vUpY;\nvarying vec3 vWp;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          float n = fract(sin(dot(floor(vWp.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
          float s = uSnow * smoothstep(0.45, 0.8, vUpY + n * 0.12);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.98), s);
        }`,
      );
  };
  m.customProgramCacheKey = () => "cwru-bld-snow";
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
    const glassy = k === "glass" || k === "modern";
    const mat = new THREE.MeshStandardMaterial({
      map: f.map,
      emissiveMap: f.emissive,
      emissive: new THREE.Color(1, 1, 1),
      emissiveIntensity: 0,
      vertexColors: true,
      roughness: glassy ? 0.45 : 0.88,
      metalness: glassy ? 0.15 : 0,
    });
    glow.push(mat);
    m[k] = mat;
  }
  const at = windowAtlas();
  m.window = new THREE.MeshStandardMaterial({ map: at.map, emissiveMap: at.emissive, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: 0.3, metalness: 0.1 });
  glow.push(m.window);
  m.ashlar = new THREE.MeshStandardMaterial({ map: ashlarTex(), vertexColors: true, roughness: 0.82 });
  m.plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  m.roofFlat = new THREE.MeshStandardMaterial({ map: roofFlatTex(), vertexColors: true, roughness: 0.95 });
  m.slate = new THREE.MeshStandardMaterial({ map: slateTex(), vertexColors: true, roughness: 0.75 });
  m.seam = new THREE.MeshStandardMaterial({ map: seamTex(), vertexColors: true, roughness: 0.55, metalness: 0.2 });
  // Stainless steel without an env map: the shine is baked into vertex colors (see steelColor), plus a tight highlight.
  m.steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.12, side: THREE.DoubleSide });
  // Night-lit dark panels (lobby glass, lit signage backs).
  m.dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, emissive: 0xffd9a0, emissiveIntensity: 0 });
  for (const k of MAT_KEYS) patchSnow(m[k]);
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
// edges are then split every `step` meters so the wall top follows it.
export function walls(
  g: Geo,
  ring: XZ[],
  y0: number,
  top: number | ((x: number, z: number) => number),
  vBase: number,
  fac: Facade | null,
  uOff = 0,
  step = 3,
) {
  const n = ring.length;
  let u = uOff;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    let uLen = len;
    if (fac) {
      const bays = Math.max(1, Math.round(len / fac.bayW));
      uLen = bays * fac.bayW;
      if (len < fac.bayW * 0.6) uLen = len; // sliver: don't stretch a whole window bay
    }
    const segs = typeof top === "number" ? 1 : Math.max(1, Math.ceil(len / step));
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs;
      const ax = a[0] + (b[0] - a[0]) * t0, az = a[1] + (b[1] - a[1]) * t0;
      const bx = a[0] + (b[0] - a[0]) * t1, bz = a[1] + (b[1] - a[1]) * t1;
      const ta = typeof top === "number" ? top : top(ax, az);
      const tb = typeof top === "number" ? top : top(bx, bz);
      const ua = u + uLen * t0, ub = u + uLen * t1;
      // b -> a winding faces outward (dz, -dx) for a positive-area ring.
      g.quad([bx, y0, bz], [ax, y0, az], [ax, ta, az], [bx, tb, bz], [ub, y0 - vBase, ua, y0 - vBase, ua, ta - vBase, ub, tb - vBase]);
    }
    // Keep the bay phase continuous only on facades; restart at whole bays so corners don't cut windows.
    u += fac ? Math.round(uLen / fac.bayW) * fac.bayW : uLen;
  }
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
