// What you see out of a room's windows. The rooms float far above campus, so on the way in (while the screen is
// black) the real campus is photographed once from just outside the building, one shot per wall, and the panes show
// that: right place, hour and weather. One render target, dropped on the way out; until then panes keep their painting.
import * as THREE from "three";
import type { XZ } from "./contracts";
import { interiorMat } from "./interiors-tex";
import { ENV } from "./render-env";
import type { GlassSpec } from "./glass-spec";

const TX = Math.tan(THREE.MathUtils.degToRad(60)); // half width of a shot at distance 1
const ASPECT = 1.6, TY = TX / ASPECT;
const EYE = 2.2; // metres above the door sill

const U = {
  uOut: { value: null as THREE.Texture | null },
  uOutK: { value: 0 },
  uOutF: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 1)) }, // which way each shot looks
  uOutC: { value: new THREE.Vector3() }, // the spot in the room the shots are centred on
  // the building's glass (data/glass-specs.ts, as the outside shows it): frame colour, pane w h + mullion, see-through tint
  uWinFrame: { value: new THREE.Color(0x9a9ea2) },
  uWinGrid: { value: new THREE.Vector4(0, 0, 0.05, 0) }, // pane w, h, mullion, 1 = draw the spec's grid, 2 = stained
  uWinTint: { value: new THREE.Color(0.8, 0.86, 0.85) },
};

/** The numbers the room's windows take from a spec (window-audit compares them with the outside's table). */
export function interiorGlassValues(s: GlassSpec) {
  const t = new THREE.Color(s.tint), m = Math.max(t.r, t.g, t.b, 0.02);
  const pat = s.pattern === "frosted" ? 0.25 : s.pattern === "frit" ? 0.7 : 1;
  const k = (0.3 + 0.7 * s.clarity) * pat; // as gTrans() in buildings-glass.ts
  return {
    frame: new THREE.Color(s.frame),
    grid: new THREE.Vector4(s.pane.w, s.pane.h, s.mullion, s.pattern === "stained" ? 2 : 1), // 2: stained glass
    tint: new THREE.Color(1 + (t.r / m - 1) * 0.55, 1 + (t.g / m - 1) * 0.55, 1 + (t.b / m - 1) * 0.55).multiplyScalar(k),
  };
}
/** Set the room's windows to a building's glass: call on entering it. */
export function setInteriorGlass(s: GlassSpec | undefined) {
  if (!s) return;
  const v = interiorGlassValues(s);
  U.uWinFrame.value.copy(v.frame);
  U.uWinGrid.value.copy(v.grid);
  U.uWinTint.value.copy(v.tint);
}
/** What the room's windows show now (window-audit). */
export const interiorGlassNow = () => ({ frame: U.uWinFrame.value.clone(), grid: U.uWinGrid.value.clone(), tint: U.uWinTint.value.clone() });

const FRAG = /* glsl */ `
  if ( uOutK > 0.5 && outPane( vMapUv ) ) {
    vec3 ray = normalize( vOutW - cameraPosition ), off = vOutW - uOutC;
    vec4 sum = vec4( 0.0 );
    // the shot you look along; neighbours overlap by 30 degrees and fade into each other
    for ( int k = 0; k < 4; k++ ) {
      vec3 f = uOutF[ k ], right = vec3( -f.z, 0.0, f.x );
      float a = dot( ray, f ), w = smoothstep( 0.64, 0.77, a / max( length( ray.xz ), 1e-3 ) );
      if ( w <= 0.0 ) continue;
      // the campus stands some 25 m off: panes along a wall look at slightly different parts of it
      vec2 t = vec2( dot( ray, right ), ray.y ) / max( a, 0.02 ) + clamp( vec2( dot( off, right ), off.y ) / 25.0, -0.45, 0.45 );
      vec2 uv = clamp( t / vec2( ${TX.toFixed(4)}, ${TY.toFixed(4)} ), -0.985, 0.985 ) * 0.5 + 0.5;
      sum += vec4( textureLod( uOut, ( uv + vec2( float( k % 2 ), float( k / 2 ) ) ) * 0.5, 0.0 ).rgb, 1.0 ) * w;
    }
    diffuseColor.rgb = sum.rgb / max( sum.a, 1e-3 ) * uWinTint;
    IN_STAIN
  }
`;
// stained glass seen from inside: daylight comes through in deep colours, the lead dark (as gStain, buildings-glass.ts)
const STAIN = /* glsl */ `if ( uWinGrid.w > 1.5 ) {
      vec2 q = wWl / vec2( 0.26, 0.32 ), fq = fract( q ), iq = floor( q );
      float h = fract( sin( dot( iq, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
      vec3 c = h < 0.3 ? vec3( 0.6, 0.07, 0.05 ) : h < 0.56 ? vec3( 0.07, 0.14, 0.55 ) : h < 0.72 ? vec3( 0.75, 0.52, 0.1 ) : h < 0.85 ? vec3( 0.1, 0.38, 0.14 ) : vec3( 0.55, 0.5, 0.4 );
      vec2 e = min( fq, 1.0 - fq ) * vec2( 0.26, 0.32 );
      float lead = 1.0 - smoothstep( 0.008, 0.016, min( e.x, e.y ) );
      diffuseColor.rgb = mix( c * ( 1.2 + 0.6 * dot( diffuseColor.rgb, vec3( 0.33 ) ) ), vec3( 0.03 ), lead );
    }`;
// the window sheet's own frame and bars give way to the building's: its frame colour, its muntins on an even grid
const GRID = /* glsl */ `
  {
    vec3 px = dFdx( vOutW ), py = dFdy( vOutW );
    vec2 ux = dFdx( vMapUv ), uy = dFdy( vMapUv );
    float ud = ux.x * uy.y - ux.y * uy.x;
    vec2 wsz = abs( ud ) > 1e-12 ? vec2( 0.498 * length( px * uy.y - py * ux.y ), length( py * ux.x - px * uy.x ) ) / abs( ud ) : vec2( 1.0 );
    vec2 lw = max( fwidth( vMapUv ) * vec2( 1.0 / 0.498, 1.0 ) * wsz, vec2( 1e-4 ) );
    if ( uWinGrid.w > 0.5 && vMapUv.x < 0.5 ) {
      vec2 mg = vec2( 8.0 / 512.0, 8.0 / 1024.0 ) * wsz, in2 = wsz - 2.0 * mg;
      vec2 wl = vec2( vMapUv.x / 0.498, vMapUv.y ) * wsz - mg;
      vec2 cs = in2 / max( floor( in2 / max( uWinGrid.xy, vec2( 0.12 ) ) + 0.5 ), 1.0 );
      vec2 dd = abs( fract( wl / cs + 0.5 ) - 0.5 ) * cs;
      float mw = uWinGrid.z * 0.5;
      wWl = wl;
      wBar = max( 1.0 - smoothstep( mw - lw.x, mw + lw.x, dd.x ), 1.0 - smoothstep( mw - lw.y, mw + lw.y, dd.y ) );
      bool edge = wl.x < 0.0 || wl.y < 0.0 || wl.x > in2.x || wl.y > in2.y;
      diffuseColor.rgb = mix( diffuseColor.rgb, uWinFrame, edge ? 1.0 : wBar );
    }
  }
`;
// where the panes are in each texture (interiors-tex.ts)
const PANES: Record<"window" | "panel" | "view", string> = {
  // left half of the window sheet: the clear window, inside its painted frame, middle bar and cross bar
  window: `float wBar = 0.0;
  vec2 wWl = vec2( 0.0 );
  bool outPane( vec2 c ) {
    if ( c.x > 0.5 ) return false;
    vec2 p = vec2( c.x, 1.0 - c.y ) * 1024.0;
    if ( uWinGrid.w > 0.5 ) return p.x > 8.0 && p.x < 504.0 && p.y > 8.0 && p.y < 1016.0 && wBar < 0.5;
    return p.x > 8.0 && p.x < 504.0 && p.y > 8.0 && p.y < 1016.0 && abs( p.x - 256.0 ) > 3.0 && abs( p.y - 361.0 ) > 3.0;
  }`,
  view: "vec2 wWl = vec2( 0.0 );\nbool outPane( vec2 c ) { return true; }",
  // panel 15: the front door's two glass leaves
  panel: `bool outPane( vec2 c ) {
    vec2 p = vec2( c.x, 1.0 - c.y ) * 1024.0 - 768.0;
    if ( p.x < 0.0 || p.y < 0.0 ) return false;
    float x = mod( p.x, 128.0 );
    return x > 16.0 && x < 112.0 && p.y > 16.0 && p.y < 174.0;
  }`,
};

let patched = false;
function patch() {
  if (patched) return;
  patched = true;
  for (const k of ["window", "panel", "view"] as const) {
    const m = interiorMat(k), prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev?.call(m, sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vOutW;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvOutW = ( modelMatrix * vec4( position, 1.0 ) ).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform sampler2D uOut;\nuniform float uOutK;\nuniform vec3 uOutF[ 4 ];\nuniform vec3 uOutC;\nuniform vec3 uWinFrame;\nuniform vec4 uWinGrid;\nuniform vec3 uWinTint;\nvarying vec3 vOutW;\n${PANES[k]}`)
        .replace("#include <map_fragment>", "#include <map_fragment>\n" + (k === "window" ? GRID : "") + FRAG.replace("IN_STAIN", k === "window" ? STAIN : k === "view" ? "wWl = vec2( vOutW.x + vOutW.z, vOutW.y ); // a curtain or tall view: leads along the wall\n" + STAIN : ""));
    };
    m.customProgramCacheKey = () => "cwru-outside-" + k;
    m.needsUpdate = true;
  }
}

/** How far along (dx, dz) from (x, z) the last wall of the footprint is. */
function farWall(poly: XZ[], x: number, z: number, dx: number, dz: number) {
  let far = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ex = b[0] - a[0], ez = b[1] - a[1], d = dx * ez - dz * ex;
    if (Math.abs(d) < 1e-6) continue;
    const t = ((a[0] - x) * ez - (a[1] - z) * ex) / d, s = ((a[0] - x) * dz - (a[1] - z) * dx) / d;
    if (s >= 0 && s <= 1 && t > far) far = t;
  }
  return far;
}

export interface OutsideView {
  /** The hour has moved on since the pictures were taken. */
  stale(): boolean;
  /** Take the pictures: call after entering is decided and before the outdoors is hidden. */
  shoot(o: { poly: XZ[]; door: { x: number; y: number; z: number; nx: number; nz: number }; yaw: number; room: THREE.Vector3; depth: number; hide: THREE.Object3D[] }): void;
  /** Back outside: free the picture. */
  drop(): void;
}

export function createOutsideView(o: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; heightAt(x: number, z: number): number }): OutsideView {
  const { renderer, scene, camera: cam } = o;
  let rt: THREE.WebGLRenderTarget | null = null;
  const drop = () => {
    U.uOutK.value = 0;
    U.uOut.value = null;
    rt?.dispose();
    rt = null;
  };
  let hour = 0;
  return {
    drop,
    stale: () => !!rt && Math.abs(ENV.hours - hour) > 0.2,
    shoot({ poly, door, yaw, room, depth, hide }) {
      drop();
      try {
        patch();
        hour = ENV.hours;
        const w = ENV.low ? 512 : 1024, h = Math.round(w / ASPECT);
        rt = new THREE.WebGLRenderTarget(w * 2, h * 2, { type: THREE.HalfFloatType, generateMipmaps: false });
        const s = Math.sin(yaw), c = Math.cos(yaw);
        // left, right, back and front walls of the room (interiors.ts: +x = (c, -s), into the building = (s, c))
        const dirs: XZ[] = [[-c, s], [c, -s], [s, c], [-s, -c]];
        const ix = door.x - door.nx * depth * 0.5, iz = door.z - door.nz * depth * 0.5;
        // the game's own camera, so culling and level of detail work as they do outdoors
        const keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, aspect: cam.aspect, near: cam.near };
        const was = hide.map((x) => x.visible), shadows = renderer.shadowMap.autoUpdate, target = renderer.getRenderTarget();
        hide.forEach((x) => (x.visible = false));
        renderer.shadowMap.autoUpdate = false;
        cam.fov = THREE.MathUtils.radToDeg(Math.atan(TY)) * 2;
        cam.aspect = ASPECT;
        cam.near = 0.2;
        cam.updateProjectionMatrix();
        dirs.forEach(([dx, dz], i) => {
          const t = i === 3 ? 0 : farWall(poly, ix, iz, dx, dz);
          const x = i === 3 ? door.x + door.nx * 2 : ix + dx * (t + 1), z = i === 3 ? door.z + door.nz * 2 : iz + dz * (t + 1);
          const y = Math.max(door.y + EYE, o.heightAt(x, z) + 1.6);
          cam.position.set(x, y, z);
          cam.lookAt(x + dx, y, z + dz);
          cam.updateMatrixWorld();
          U.uOutF.value[i].set(dx, 0, dz);
          const R = rt!;
          R.viewport.set((i % 2) * w, (i >> 1) * h, w, h);
          R.scissor.copy(R.viewport);
          R.scissorTest = true;
          renderer.setRenderTarget(R);
          renderer.render(scene, cam);
        });
        renderer.setRenderTarget(target);
        renderer.shadowMap.autoUpdate = shadows;
        hide.forEach((x, i) => (x.visible = was[i]));
        cam.position.copy(keep.p);
        cam.quaternion.copy(keep.q);
        cam.fov = keep.fov;
        cam.aspect = keep.aspect;
        cam.near = keep.near;
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        U.uOutC.value.set(room.x, room.y + EYE, room.z);
        U.uOut.value = rt.texture;
        U.uOutK.value = 1;
      } catch (e) {
        console.warn("view outside failed", e);
        drop();
      }
    },
  };
}
