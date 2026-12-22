import * as THREE from "three";
import type { ViewMarker } from "./contracts";

// ---------- particles: one pool, one draw call ----------
const MAX = 256;
const FX_VERT = /* glsl */ `
attribute vec4 aPos;  // xyz, size
attribute vec4 aCol;  // rgb, alpha
attribute vec2 aKind; // 0 feather, 1 poof, 2 sparkle; angle
varying vec2 vP;
varying vec4 vCol;
varying float vKind;
void main() {
  float c = cos(aKind.y), s = sin(aKind.y);
  vP = position.xy * 2.0;
  vCol = aCol;
  vKind = aKind.x;
  vec4 v = viewMatrix * vec4(aPos.xyz, 1.0);
  v.xy += mat2(c, s, -s, c) * position.xy * aPos.w * (aKind.x < 0.5 ? vec2(0.55, 1.0) : vec2(1.0));
  gl_Position = projectionMatrix * v;
}`;
const FX_FRAG = /* glsl */ `
varying vec2 vP;
varying vec4 vCol;
varying float vKind;
void main() {
  float a;
  vec3 c = vCol.rgb;
  float add = 0.0;
  if (vKind < 0.5) {
    float w = 0.92 * sqrt(max(0.0, 1.0 - vP.y * vP.y)) * (0.75 - 0.25 * vP.y);
    a = smoothstep(0.0, 0.14, w - abs(vP.x));
    c *= 0.82 + 0.26 * step(0.0, vP.x) - 0.35 * smoothstep(0.12, 0.0, abs(vP.x));
  } else if (vKind < 1.5) {
    float r = length(vP);
    a = smoothstep(1.0, 0.72, r);
    c *= 0.72 + 0.38 * smoothstep(-0.9, 0.7, vP.y - vP.x * 0.4);
  } else {
    vec2 q = abs(vP);
    a = smoothstep(0.34, 0.0, sqrt(q.x) * sqrt(q.y) * 1.6 + length(q) * 0.3);
    c *= 2.2;
    add = 1.0;
  }
  a *= vCol.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c * a, a * (1.0 - add));
}`;

export function createFx() {
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute("position", quad.getAttribute("position"));
  const attr = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage);
  const pos = attr(4), col = attr(4), kind = attr(2);
  geo.setAttribute("aPos", pos);
  geo.setAttribute("aCol", col);
  geo.setAttribute("aKind", kind);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    vertexShader: FX_VERT, fragmentShader: FX_FRAG, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;

  // x y z vx vy vz | r g b | size grow | life max | kind angle spin
  const S = 16;
  const p = new Float32Array(MAX * S);
  let n = 0;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);

  function add(k: number, x: number, z: number, i: number, count: number, c: THREE.Color) {
    if (n === MAX) return;
    const o = n++ * S;
    const a = (i / count) * Math.PI * 2 + rnd(-0.3, 0.3);
    const v = k === 0 ? rnd(0.8, 2.6) : k === 1 ? rnd(0.9, 1.7) : rnd(0.4, 1.2);
    p[o] = x + Math.cos(a) * 0.15; p[o + 1] = rnd(0.25, 0.75); p[o + 2] = z + Math.sin(a) * 0.15;
    p[o + 3] = Math.cos(a) * v; p[o + 4] = k === 0 ? rnd(1.6, 3.6) : k === 1 ? rnd(0.2, 1) : rnd(0.8, 2); p[o + 5] = Math.sin(a) * v;
    const s = rnd(0.85, 1.1);
    p[o + 6] = c.r * s; p[o + 7] = c.g * s; p[o + 8] = c.b * s;
    p[o + 9] = k === 0 ? rnd(0.2, 0.36) : k === 1 ? rnd(0.35, 0.7) : rnd(0.16, 0.34);
    p[o + 10] = k === 1 ? 0.9 : 0;
    p[o + 11] = p[o + 12] = k === 0 ? rnd(1.1, 1.9) : k === 1 ? rnd(0.35, 0.6) : rnd(0.5, 0.9);
    p[o + 13] = k; p[o + 14] = rnd(0, 6.28); p[o + 15] = k === 0 ? rnd(-5, 5) : 0;
  }

  return {
    mesh,
    puff(x: number, z: number, k: "feathers" | "poof" | "sparkle", c: THREE.Color) {
      const id = k === "feathers" ? 0 : k === "poof" ? 1 : 2;
      const count = id === 0 ? 22 : id === 1 ? 14 : 12;
      for (let i = 0; i < count; i++) add(id, x, z, i, count, c);
    },
    update(dt: number) {
      for (let i = 0; i < n; i++) {
        let o = i * S;
        p[o + 11] -= dt;
        if (p[o + 11] <= 0) {
          n--;
          p.copyWithin(o, n * S, n * S + S);
          i--;
          continue;
        }
        const k = p[o + 13];
        const drag = Math.exp(-dt * (k === 0 ? 2.4 : k === 1 ? 4 : 2));
        p[o + 3] *= drag; p[o + 5] *= drag; p[o + 4] *= drag;
        if (k === 0) p[o + 4] -= dt * 4.5;
        p[o] += p[o + 3] * dt; p[o + 1] += p[o + 4] * dt; p[o + 2] += p[o + 5] * dt;
        if (p[o + 1] < 0.06) { p[o + 1] = 0.06; p[o + 4] = 0; p[o + 15] *= 0.8; }
        p[o + 9] += p[o + 10] * dt;
        p[o + 14] += p[o + 15] * dt;
        const life = p[o + 11] / p[o + 12];
        const j = i * 4;
        o = i * S;
        pos.array[j] = p[o]; pos.array[j + 1] = p[o + 1]; pos.array[j + 2] = p[o + 2]; pos.array[j + 3] = p[o + 9];
        col.array[j] = p[o + 6]; col.array[j + 1] = p[o + 7]; col.array[j + 2] = p[o + 8];
        col.array[j + 3] = Math.min(1, life * (k === 0 ? 4 : 1.6));
        kind.array[i * 2] = k; kind.array[i * 2 + 1] = p[o + 14];
      }
      geo.instanceCount = n;
      mesh.visible = n > 0;
      if (n) pos.needsUpdate = col.needsUpdate = kind.needsUpdate = true;
    },
    dispose() { geo.dispose(); quad.dispose(); mat.dispose(); },
  };
}

// ---------- station markers: drawn over the finished picture, one draw call ----------
const MARKS = 64;
const MARK_VERT = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec4 aPos; // xyz, size px
attribute vec4 aCol;
uniform mat4 uVP;
uniform vec2 uRes;
varying vec2 vP;
varying vec4 vCol;
varying float vPx;
void main() {
  vP = position.xy * 2.0;
  vCol = aCol;
  vPx = aPos.w;
  gl_Position = uVP * vec4(aPos.xyz, 1.0);
  gl_Position.xy += position.xy * aPos.w * 2.0 / uRes * gl_Position.w;
}`;
const MARK_FRAG = /* glsl */ `
precision highp float;
varying vec2 vP;
varying vec4 vCol;
varying float vPx;
void main() {
  float d = abs(vP.x) * 1.25 + abs(vP.y);  // diamond, 0.62 is the edge
  float aa = 4.0 / vPx;
  float body = 1.0 - smoothstep(0.62 - aa, 0.62, d);
  float rim = 1.0 - smoothstep(0.76 - aa, 0.76, d);
  float glow = max(0.0, 1.0 - length(vP)) * 0.35;
  vec3 c = vCol.rgb * (vP.x < 0.0 ? 1.0 : 0.78) * (vP.y > 0.0 ? 1.08 : 0.86);
  c = mix(vec3(0.08, 0.09, 0.15), min(c, 1.0), body);
  float a = max(rim * mix(0.75, 1.0, body), glow) * vCol.a;
  gl_FragColor = vec4(rim > 0.01 ? c : vCol.rgb, a);
}`;
const STYLE = {
  job: { color: new THREE.Color(1, 0.8, 0.36), y: 1.9, far: 24, near: 33, alpha: 0.9 },
  fix: { color: new THREE.Color(1, 0.27, 0.27), y: 2, far: 30, near: 38, alpha: 1 },
  bell: { color: new THREE.Color(0.98, 0.93, 0.8), y: 2.4, far: 16, near: 24, alpha: 0.7 },
  hatch: { color: new THREE.Color(0.75, 0.56, 1), y: 1.1, far: 16, near: 24, alpha: 0.75 },
} as const;

export function createMarkers() {
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute("position", quad.getAttribute("position"));
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(MARKS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.InstancedBufferAttribute(new Float32Array(MARKS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aPos", pos);
  geo.setAttribute("aCol", col);
  const mat = new THREE.RawShaderMaterial({
    vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uVP: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() } },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  return {
    scene,
    update(list: readonly ViewMarker[], t: number, camera: THREE.PerspectiveCamera, w: number, h: number) {
      const n = Math.min(MARKS, list.length);
      for (let i = 0; i < n; i++) {
        const m = list[i], s = STYLE[m.kind], j = i * 4;
        const beat = m.kind === "fix" ? 0.5 + 0.5 * Math.sin(t * 7) : 0;
        pos.array[j] = m.x;
        pos.array[j + 1] = s.y + Math.sin(t * 2.6 + i * 1.7) * 0.07;
        pos.array[j + 2] = m.z;
        pos.array[j + 3] = (m.near ? s.near : s.far) * (1 + beat * 0.3);
        const lift = m.near ? 0.25 : 0;
        col.array[j] = s.color.r + (1 - s.color.r) * lift;
        col.array[j + 1] = s.color.g + (1 - s.color.g) * lift;
        col.array[j + 2] = s.color.b + (1 - s.color.b) * lift;
        col.array[j + 3] = m.near ? 1 : s.alpha;
      }
      geo.instanceCount = n;
      mesh.visible = n > 0;
      if (n) pos.needsUpdate = col.needsUpdate = true;
      mat.uniforms.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      mat.uniforms.uRes.value.set(w, h);
    },
    dispose() { geo.dispose(); quad.dispose(); mat.dispose(); },
  };
}
