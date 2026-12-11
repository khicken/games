// Night lamp light: every path lamp, street light, lit doorway and floodlit front is splatted once into a campus-wide
// light map (world x, z; 2 m per texel), and every standard material reads it. So lamps light the ground, the walls
// beside them, trees, people and cars for the price of two or three texture reads, with no real lights at all.
//
// Map: R = path lamps and doorways (warm), G = street lights (taller, whiter), B = floodlights on fronts (walls, tall),
// all stored as sqrt(E / E_MAX); A = ground height, so the light can fade above the lamp heads.
// The uniforms are added to three's standard shader library before any material is built: no per-material wiring.

import * as THREE from "three";
import type { World } from "./contracts";

const CELL = 2, E_MAX = 6;

const map = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
map.magFilter = map.minFilter = THREE.LinearFilter;
map.needsUpdate = true;
const rect = new THREE.Vector4(0, 0, 1, 1); // minX, minZ, 1 / width, 1 / depth (m)
const k = new THREE.Vector4(0, 0, 1, 0); // strength (0 = off), ground base (m), ground range (m)
// three clones a shader library's uniforms for each material; these three stay shared, so one write reaches them all
map.clone = () => map;
rect.clone = () => rect;
k.clone = () => k;

const LAMP_PARS = /* glsl */ `
#ifdef STANDARD
uniform sampler2D uLampMap;
uniform vec4 uLampRect, uLampK;
vec3 lampE( vec2 xz ) { vec3 c = texture2D( uLampMap, ( xz - uLampRect.xy ) * uLampRect.zw ).rgb; return c * c; }
vec3 lampIrradiance( vec3 wp, vec3 n ) {
  vec2 p = wp.xz + n.xz * 0.9;
  vec2 uv = ( p - uLampRect.xy ) * uLampRect.zw;
  if ( uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) return vec3( 0.0 );
  vec4 c = texture2D( uLampMap, uv );
  vec3 e = c.rgb * c.rgb;
  if ( e.r + e.g + e.b < 0.0004 ) return vec3( 0.0 );
  float h = wp.y - ( c.a * uLampK.z + uLampK.y );
  float side = 1.0 - abs( n.y );
  // walls face toward or away from the lamp: which way is brighter says where it stands
  float wall = 1.0;
  if ( side > 0.15 ) {
    float e0 = e.r + e.g;
    vec2 gx = vec2( dot( lampE( p + vec2( 2.5, 0.0 ) ).rg, vec2( 1.0 ) ) - e0, dot( lampE( p + vec2( 0.0, 2.5 ) ).rg, vec2( 1.0 ) ) - e0 );
    wall = clamp( 0.55 + 0.6 * dot( n.xz, gx ) / ( length( gx ) + 0.12 * e0 + 0.01 ), 0.06, 1.0 );
  }
  float up = max( n.y, 0.0 ) + max( -n.y, 0.0 ) * 0.2 + side * wall;
  float lo = smoothstep( -5.0, -1.5, h );
  vec3 o = vec3( 1.0, 0.66, 0.33 ) * e.r * up * ( 1.0 - smoothstep( 3.2, 8.5, h ) );
  o += vec3( 1.0, 0.78, 0.5 ) * e.g * up * ( 1.0 - smoothstep( 6.0, 13.0, h ) );
  o += vec3( 1.0, 0.76, 0.48 ) * e.b * ( side + 0.25 * max( n.y, 0.0 ) ) * exp( -max( h - 1.0, 0.0 ) / 11.0 );
  return o * lo * ${E_MAX.toFixed(1)} * uLampK.x;
}
#endif
`;
const LAMP_APPLY = /* glsl */ `
#if defined( STANDARD ) && defined( RE_IndirectDiffuse )
  // world position and normal from the view ones, so no vertex shader has to change (skinning, instancing, wind all count)
  if ( uLampK.x > 0.001 ) irradiance += lampIrradiance( cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz, inverseTransformDirection( geometryNormal, viewMatrix ) );
#endif
`;

const chunks = THREE.ShaderChunk as unknown as Record<string, string>;
if (!chunks.lights_fragment_end.includes("lampIrradiance")) {
  chunks.lights_pars_begin += LAMP_PARS;
  chunks.lights_fragment_end = LAMP_APPLY + chunks.lights_fragment_end;
  for (const lib of [THREE.ShaderLib.physical, THREE.ShaderLib.standard]) Object.assign(lib.uniforms, { uLampMap: { value: map }, uLampRect: { value: rect }, uLampK: { value: k } });
}

/** Lamps come on a little after sunset and are full by the end of dusk. */
export const lampsOn = (night: number) => THREE.MathUtils.smoothstep(night, 0.12, 0.55);

/** render.ts: how brightly the lamps burn (0 = off). */
export function setLampLight(v: number) {
  k.x = v;
}

export interface LampSplat {
  x: number;
  z: number;
  /** 0 path lamp / doorway, 1 street light, 2 floodlit wall */
  ch: 0 | 1 | 2;
  /** Peak irradiance (a path lamp is about 4). */
  e: number;
  /** Lamp height (m): sets how tight the pool is. */
  h: number;
  /** Radius where it reaches zero (m). */
  r: number;
}

let pending: LampSplat[] = [];
export function addLampLight(s: LampSplat) {
  pending.push(s);
}

/** Bake every light queued so far (once, after the buildings are up). */
export function* bakeLampMap(world: World): Generator<void, void, void> {
  const b = world.data.bounds;
  const W = Math.ceil((b.maxX - b.minX) / CELL), H = Math.ceil((b.maxZ - b.minZ) / CELL);
  const acc = new Float32Array(W * H * 3);
  const list = pending;
  pending = [];
  for (const s of list) {
    const i0 = Math.max(0, Math.floor((s.x - s.r - b.minX) / CELL)), i1 = Math.min(W - 1, Math.ceil((s.x + s.r - b.minX) / CELL));
    const j0 = Math.max(0, Math.floor((s.z - s.r - b.minZ) / CELL)), j1 = Math.min(H - 1, Math.ceil((s.z + s.r - b.minZ) / CELL));
    const h2 = s.h * s.h;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = b.minX + (i + 0.5) * CELL - s.x, dz = b.minZ + (j + 0.5) * CELL - s.z;
        const d2 = dx * dx + dz * dz, w = 1 - d2 / (s.r * s.r);
        if (w <= 0) continue;
        const o = (j * W + i) * 3 + s.ch;
        const v = s.e * Math.pow(h2 / (h2 + d2), 1.2) * w * w;
        // floodlights line a wall: overlapping ones do not add up
        acc[o] = s.ch === 2 ? Math.max(acc[o], v) : acc[o] + v;
      }
  }
  yield;
  // ground heights, sampled every 8 m
  const G = 4, gw = Math.ceil(W / G) + 1, gh = Math.ceil(H / G) + 1, gy = new Float32Array(gw * gh);
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      const y = world.heightAt(Math.min(b.maxX - 1, b.minX + i * G * CELL), Math.min(b.maxZ - 1, b.minZ + j * G * CELL));
      gy[j * gw + i] = y;
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  yield;
  const data = new Uint8Array(W * H * 4), range = Math.max(1, hi - lo);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const o = (j * W + i) * 4, a = (j * W + i) * 3;
      for (let c = 0; c < 3; c++) data[o + c] = Math.min(255, Math.round(Math.sqrt(acc[a + c] / E_MAX) * 255));
      const u = (i + 0.5) / G, v = (j + 0.5) / G, gi = Math.floor(u), gj = Math.floor(v), fu = u - gi, fv = v - gj;
      const p = gj * gw + gi;
      const y = (gy[p] * (1 - fu) + gy[p + 1] * fu) * (1 - fv) + (gy[p + gw] * (1 - fu) + gy[p + gw + 1] * fu) * fv;
      data[o + 3] = Math.round(((y - lo) / range) * 255);
    }
  yield;
  map.dispose();
  map.image = { data, width: W, height: H } as unknown as typeof map.image;
  map.needsUpdate = true;
  rect.set(b.minX, b.minZ, 1 / (W * CELL), 1 / (H * CELL));
  k.y = lo;
  k.z = range;
}
