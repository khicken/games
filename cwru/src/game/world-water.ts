// Water (Wade Lagoon and friends): flat triangulated surfaces at the baked water level, with an animated
// ripple normal, sky reflections via scene.environment, and ice when the snow cover is high. On high/ultra
// (ENV.reflect) the nearest lake also gets a half-resolution planar mirror of the scene (trees, buildings, sky).

import * as THREE from "three";
import type { CampusData } from "./contracts";
import { ENV } from "./render-env";
import { triangulate } from "./world-geom";

export interface Water {
  group: THREE.Group;
  /** Water surface y at a point, or NaN if not over water. */
  levelAt(x: number, z: number): number;
  /** Doan Brook: stream surface y at a point, or NaN if not in a stream. */
  streamAt(x: number, z: number): number;
  /** Swimmer i (0..3): rings and a V wake at (x, z) moving at (vx, vz) m/s, strength k 0..1. */
  wake(i: number, x: number, z: number, vx: number, vz: number, k: number): void;
  /** How many wakes to draw this frame (0 on low quality). */
  wakes(n: number): void;
  /** The same water (ripples, swimmers' wakes) for an indoor pool: clear blue, no ice, no mirror. Shared; do not dispose. */
  poolMaterial(): THREE.Material;
  dispose(): void;
}

/**
 * `streams`: open stream centre lines (Doan Brook), samples [x, y, z, ...] with y = water surface. They are drawn
 * as thin ribbons in the same mesh (one draw call), lying in the channel the data build carved for them.
 */
export function createWater(data: CampusData, waterY: Float32Array, inside: (x: number, z: number, i: number) => boolean, streams: readonly { w: number; pts: ArrayLike<number> }[] = []): Water {
  const group = new THREE.Group();
  group.name = "water";
  const pos: number[] = [], idx: number[] = [];
  const list: { i: number; y: number; box: [number, number, number, number] }[] = [];
  data.areas.forEach((a, i) => {
    if (a.kind !== "water" || Number.isNaN(waterY[i])) return;
    const y = waterY[i];
    const { pts, idx: tri } = triangulate(a.poly, a.holes);
    const base = pos.length / 3;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of pts) {
      pos.push(x, y, z);
      x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
    }
    for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]);
    list.push({ i, y, box: [x0, z0, x1, z1] });
  });
  for (const s of streams) {
    const p = s.pts, n = p.length / 3, hw = s.w / 2;
    if (n < 2) continue;
    const base = pos.length / 3;
    for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
      let tx = p[b * 3] - p[a * 3], tz = p[b * 3 + 2] - p[a * 3 + 2];
      const l = Math.hypot(tx, tz) || 1;
      tx /= l;
      tz /= l;
      // taper the ends so a run does not stop in a square edge
      const w = hw * (k === 0 || k === n - 1 ? 0.5 : 1);
      pos.push(p[k * 3] - tz * w, p[k * 3 + 1], p[k * 3 + 2] + tx * w, p[k * 3] + tz * w, p[k * 3 + 1], p[k * 3 + 2] - tx * w);
      if (k) {
        const q = base + (k - 1) * 2;
        idx.push(q, q + 1, q + 3, q, q + 3, q + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  // triangulation winding varies with ring orientation: make every triangle face up
  {
    const ix = geo.getIndex()!;
    for (let k = 0; k < ix.count; k += 3) {
      const ax = pos[ix.getX(k) * 3], az = pos[ix.getX(k) * 3 + 2], bx = pos[ix.getX(k + 1) * 3], bz = pos[ix.getX(k + 1) * 3 + 2], cx = pos[ix.getX(k + 2) * 3], cz = pos[ix.getX(k + 2) * 3 + 2];
      // y of cross((b-a),(c-a)) = (bz-az)(cx-ax) - (bx-ax)(cz-az); want > 0 for up-facing
      if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0) {
        const t = ix.getX(k + 1);
        ix.setX(k + 1, ix.getX(k + 2));
        ix.setX(k + 2, t);
      }
    }
  }
  geo.computeVertexNormals();

  // planar reflection: an oblique-clipped mirror camera rendered from the water mesh's onBeforeRender
  const refl = {
    rt: null as THREE.WebGLRenderTarget | null,
    cam: new THREE.PerspectiveCamera(),
    on: { value: 0 },
    y: { value: 0 },
    tex: { value: null as THREE.Texture | null },
    mtx: { value: new THREE.Matrix4() },
  };
  const _size = new THREE.Vector2(), _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4();
  const _camPos = new THREE.Vector3(), _look = new THREE.Vector3(), _up = new THREE.Vector3();
  const _bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  let hidden: THREE.Object3D[] | null = null;
  let tick = 0, lastY = NaN;
  const _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _box = new THREE.Box3();
  const lakeNear = (x: number, z: number, cam: THREE.Camera): number => {
    // water level of the nearest on-screen lake (not a stream) whose box is within 90 m (farther, it is a sliver and not worth drawing the campus twice), or NaN
    _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let best = NaN, bd = 90;
    for (const w of list) {
      _box.min.set(w.box[0], w.y - 0.1, w.box[1]);
      _box.max.set(w.box[2], w.y + 0.1, w.box[3]);
      if (!_frustum.intersectsBox(_box)) continue;
      const dx = Math.max(w.box[0] - x, 0, x - w.box[2]), dz = Math.max(w.box[1] - z, 0, z - w.box[3]);
      const d = Math.hypot(dx, dz);
      if (d < bd) {
        bd = d;
        best = w.y;
      }
    }
    return best;
  };
  const renderReflection = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => {
    refl.on.value = 0;
    const had = lastY;
    lastY = NaN;
    if (ENV.reflect.value < 0.5 || ENV.snow.value > 0.6 || camera === refl.cam || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    const cam = camera as THREE.PerspectiveCamera;
    _camPos.setFromMatrixPosition(cam.matrixWorld);
    const y = lakeNear(_camPos.x, _camPos.z, cam);
    if (Number.isNaN(y) || _camPos.y < y + 0.05) return;
    lastY = y;
    // every other frame is enough behind the ripples: the lookup uses the matrix the mirror was drawn with, so
    // the picture stays put while it waits
    if (y === had && tick++ % 2) {
      refl.on.value = 1;
      return;
    }
    renderer.getDrawingBufferSize(_size);
    const w = Math.max(2, Math.round(_size.x * 0.5)), h = Math.max(2, Math.round(_size.y * 0.5));
    if (!refl.rt) refl.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true });
    else if (refl.rt.width !== w || refl.rt.height !== h) refl.rt.setSize(w, h);
    // mirror the camera about y = water level
    const rc = refl.cam;
    rc.copy(cam, false);
    rc.position.set(_camPos.x, 2 * y - _camPos.y, _camPos.z);
    _look.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _look.y = -_look.y;
    _up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    _up.y = -_up.y;
    rc.up.copy(_up);
    rc.lookAt(_look.add(rc.position));
    rc.far = Math.min(cam.far, 700);
    rc.updateMatrixWorld();
    rc.updateProjectionMatrix();
    refl.mtx.value.copy(_bias).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    // oblique near plane = the water plane (Lengyel), so nothing under the water leaks into the mirror
    _plane.set(new THREE.Vector3(0, 1, 0), -y).applyMatrix4(rc.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const pm = rc.projectionMatrix.elements;
    _q.set((Math.sign(_clip.x) + pm[8]) / pm[0], (Math.sign(_clip.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    pm[2] = _clip.x;
    pm[6] = _clip.y;
    pm[10] = _clip.z + 1;
    pm[14] = _clip.w;
    // fine detail (lawn tufts, benches and bins, the water itself) is not worth a second draw in a rippled mirror
    if (!hidden) {
      hidden = [];
      scene.traverse((o) => {
        if (o.name === "grass" || o.name === "grass-flowers" || o.name === "props" || o.name === "racks" || o.name === "rail-ties" || o.name === "paths" || o.name === "stairs" || o.name === "details" || o.name === "rail" || o.name === "dash") hidden!.push(o);
      });
    }
    const vis = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    mesh.visible = false;
    const prevRT = renderer.getRenderTarget(), prevShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    const prevAuto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false; // nothing has moved since the main pass started
    renderer.setRenderTarget(refl.rt);
    renderer.clear();
    renderer.render(scene, rc);
    renderer.setRenderTarget(prevRT);
    renderer.shadowMap.autoUpdate = prevShadow;
    scene.matrixWorldAutoUpdate = prevAuto;
    mesh.visible = true;
    hidden.forEach((o, i) => (o.visible = vis[i]));
    refl.tex.value = refl.rt.texture;
    refl.y.value = y;
    refl.on.value = 1;
  };

  // swimmers (player-swim.ts / swim-fx.ts): ring ripples and a V wake, summed into the ripple normal
  const wakeP = { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) };
  const wakeV = { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) };
  const wakeN = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c3424, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.0 });
  const OFF = { value: 0 };
  const compile = (indoor: boolean) => (sh: THREE.WebGLProgramParametersWithUniforms) => {
    sh.uniforms.uWake = wakeP;
    sh.uniforms.uWakeV = wakeV;
    sh.uniforms.uWakeN = wakeN;
    sh.uniforms.uTime = ENV.time;
    sh.uniforms.uSnow = indoor ? OFF : ENV.snow;
    sh.uniforms.uReflOn = indoor ? OFF : refl.on;
    sh.uniforms.uReflY = refl.y;
    sh.uniforms.tRefl = refl.tex;
    sh.uniforms.uReflMtx = refl.mtx;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWW;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vWW;
uniform float uTime, uSnow, uReflOn, uReflY;
uniform sampler2D tRefl;
uniform mat4 uReflMtx;
uniform vec4 uWake[4];
uniform vec4 uWakeV[4];
uniform int uWakeN;
vec3 waterWN;
// a swimmer: rings from the strokes, a V behind when moving (world xz, metres)
float wK(vec2 w) {
  float h = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uWakeN) break;
    vec4 s = uWake[i];
    vec2 d = w - s.xy;
    float r = length(d);
    if (r > 10.0) continue;
    h += s.z * sin(r * 7.0 - uTime * 5.0) * exp(-r * 0.6) * smoothstep(0.2, 0.6, r);
    vec2 v = uWakeV[i].xy;
    float sp = length(v);
    if (sp > 0.2) {
      vec2 f = v / sp;
      float back = -dot(d, f), side = abs(dot(d, vec2(-f.y, f.x)));
      if (back > 0.0) h += s.z * min(1.0, sp) * 1.2 * sin(back * 6.0 + side * 2.0 - uTime * 4.0) * exp(-back * 0.3) * exp(-(side - back * 0.36) * (side - back * 0.36) * 4.0);
    }
  }
  return h;
}
float wFoam(vec2 w) {
  float f = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uWakeN) break;
    float r = length(w - uWake[i].xy);
    f += uWake[i].z * (1.0 - smoothstep(0.35, 1.1, r)) * (0.55 + 0.45 * sin(r * 13.0 - uTime * 7.0));
  }
  return clamp(f, 0.0, 1.0);
}
float wH(vec2 p) {
  // incommensurate directions so the pattern never reads as a grid
  return sin(dot(p, vec2(0.83, 0.31)) + uTime * 1.1) * 0.45 + sin(dot(p, vec2(-0.42, 1.21)) - uTime * 0.9) * 0.4
       + sin(dot(p, vec2(1.9, -1.37)) + uTime * 1.7) * 0.22 + sin(dot(p, vec2(-2.71, -1.93)) - uTime * 2.1) * 0.14
       + sin(dot(p, vec2(4.3, 2.9)) + uTime * 2.9) * 0.07;
}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
  float ice = smoothstep(0.45, 0.8, uSnow);
  float crack = smoothstep(0.92, 1.0, sin(vWW.x * 0.7 + sin(vWW.z * 0.3) * 3.0) * 0.5 + 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.87, 0.92) - crack * 0.12, ice);
  if (uWakeN > 0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.8), wFoam(vWW.xz) * 0.45 * (1.0 - ice));`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.45, ice);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
  {
    vec2 p = vWW.xz * 0.6;
    float e = 0.15;
    float h0 = wH(p), hx = wH(p + vec2(e, 0.0)), hz = wH(p + vec2(0.0, e));
    float amp = 0.05 * mix(1.0, 0.35, smoothstep(25.0, 160.0, length(vViewPosition)));
    vec3 wn = normalize(vec3(-(hx - h0) / e * amp, 1.0, -(hz - h0) / e * amp));
    if (uWakeN > 0) {
      vec2 w = vWW.xz;
      float ew = 0.08, k0 = wK(w), kx = wK(w + vec2(ew, 0.0)), kz = wK(w + vec2(0.0, ew));
      wn = normalize(wn + vec3(-(kx - k0) / ew, 0.0, -(kz - k0) / ew) * 0.06);
    }
    wn = normalize(mix(wn, vec3(0.0, 1.0, 0.0), ice));
    waterWN = wn;
    normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  }`,
      )
      .replace(
        "#include <lights_fragment_maps>",
        `#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
  if (uReflOn > 0.5) {
    // mirrored scene instead of the sky-only env map; ripples shift the lookup, streams at other levels keep the sky
    vec4 rp = uReflMtx * vec4(vWW, 1.0);
    vec2 ruv = rp.xy / rp.w + waterWN.xz * 0.06 / (1.0 + length(vViewPosition) * 0.04);
    vec3 rc = texture2D(tRefl, clamp(ruv, vec2(0.001), vec2(0.999))).rgb * vec3(0.88, 0.9, 0.82); // silty pond, not a mirror
    float k = (1.0 - smoothstep(0.15, 0.4, abs(vWW.y - uReflY))) * (1.0 - smoothstep(0.45, 0.8, uSnow));
    radiance = mix(radiance, rc, k);
  }
#endif`,
      );
  };
  mat.onBeforeCompile = compile(false);
  mat.customProgramCacheKey = () => "cwru-water3";
  let pool: THREE.MeshStandardMaterial | null = null;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.onBeforeRender = (renderer, scene, camera) => renderReflection(renderer, scene, camera);
  group.add(mesh);

  return {
    group,
    levelAt(x, z) {
      for (const w of list) {
        if (x < w.box[0] || x > w.box[2] || z < w.box[1] || z > w.box[3]) continue;
        if (inside(x, z, w.i)) return w.y;
      }
      return NaN;
    },
    streamAt(x, z) {
      for (const s of streams) {
        const p = s.pts, n = p.length / 3, hw = s.w / 2;
        for (let k = 1; k < n; k++) {
          const ax = p[k * 3 - 3], az = p[k * 3 - 1], bx = p[k * 3], bz = p[k * 3 + 2];
          if (x < Math.min(ax, bx) - hw || x > Math.max(ax, bx) + hw || z < Math.min(az, bz) - hw || z > Math.max(az, bz) + hw) continue;
          const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
          const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
          if (Math.hypot(x - ax - dx * t, z - az - dz * t) <= hw) return p[k * 3 - 2] + (p[k * 3 + 1] - p[k * 3 - 2]) * t;
        }
      }
      return NaN;
    },
    wake(i, x, z, vx, vz, k) {
      if (i < 0 || i > 3) return;
      wakeP.value[i].set(x, z, k, 0);
      wakeV.value[i].set(vx, vz, 0, 0);
    },
    wakes(n) {
      wakeN.value = Math.max(0, Math.min(4, n | 0));
    },
    poolMaterial() {
      if (!pool) {
        // chlorinated pool: light blue, see-through to the lane lines, a dim reflection of the hall
        pool = new THREE.MeshStandardMaterial({ color: 0x3aa6d8, roughness: 0.08, metalness: 0, envMapIntensity: 0.35, transparent: true, opacity: 0.72, depthWrite: false });
        pool.onBeforeCompile = compile(true);
        pool.customProgramCacheKey = () => "cwru-water3-pool";
      }
      return pool;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      pool?.dispose();
      refl.rt?.dispose();
    },
  };
}
