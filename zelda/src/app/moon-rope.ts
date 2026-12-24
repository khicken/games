import * as THREE from "three";
import type { MoonUniforms } from "./moon-glsl";

// Moon prototype: the rope from Wren's hands to the moon. A ribbon that faces the camera, hanging in a sag that the
// pull takes out, with real waves running along it (a 1D string), so a jerk at one end arrives late at the other.

const N = 96;

const VERT = /* glsl */ `
attribute vec2 aUv;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = aUv;
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uLanternPos;
uniform float uTension;
uniform float uCall;
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  float round = sqrt(max(0.0, 1.0 - vUv.y * vUv.y));
  // two strands twisted together
  float tw = sin(vUv.x * 11.0 + vUv.y * 2.4);
  float braid = 0.62 + 0.38 * smoothstep(-0.25, 0.35, tw);
  vec3 col = vec3(0.56, 0.52, 0.45) * braid * (0.35 + 0.65 * round);
  col += vec3(0.30, 0.40, 0.62) * smoothstep(0.35, 0.95, vUv.y) * 0.55;
  float warm = 1.0 - smoothstep(0.5, 6.0, length(uLanternPos - vWorld));
  col = mix(col, col * vec3(2.1, 1.25, 0.6), warm);
  // under strain the moon's light runs down it
  float pulse = pow(0.5 + 0.5 * sin(vUv.x * 0.11 + uTime * 5.0), 8.0);
  col += vec3(0.40, 0.55, 0.95) * uTension * (0.10 + pulse * 0.45);
  float call = pow(0.5 + 0.5 * sin(vUv.x * 0.22 - uTime * 3.4), 14.0);
  col += vec3(0.95, 0.80, 0.50) * call * uCall * 1.1;
  float a = 1.0 - smoothstep(0.72, 1.0, abs(vUv.y));
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Rope {
  mesh: THREE.Mesh;
  /** Point s (0 = hands, 1 = moon) as last drawn. */
  pointAt(s: number, out: THREE.Vector3): THREE.Vector3;
  /** A jerk at s (0..1), strength in m/s. */
  pluck(s: number, side: number, up: number): void;
  update(dt: number, cam: THREE.PerspectiveCamera, hand: THREE.Vector3, moonEnd: THREE.Vector3, sag: number, tension: number, time: number, floor: (x: number, z: number) => number, call: number): void;
  dispose(): void;
}

export function createRope(moon: MoonUniforms, lantern: { value: THREE.Vector3 }): Rope {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 2 * 3), uv = new Float32Array(N * 2 * 2);
  const idx: number[] = [];
  for (let i = 0; i < N - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(idx);
  const posAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const uvAttr = new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("aUv", uvAttr);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uLanternPos: lantern, uTension: { value: 0 }, uTime: { value: 0 }, uCall: { value: 0 }, uMoonPos: moon.uMoonPos },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;

  // lateral (x of each pair) and vertical waves, in metres
  const off = new Float32Array(N * 2), vel = new Float32Array(N * 2);
  const pts = Array.from({ length: N }, () => new THREE.Vector3());
  const side = new THREE.Vector3(), tan = new THREE.Vector3(), view = new THREE.Vector3(), w = new THREE.Vector3(), chord = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let sagNow = 8, sagV = 0, acc = 0;

  return {
    mesh,
    pointAt(s, out) {
      const f = Math.min(N - 1.001, Math.max(0, s * (N - 1)));
      const i = f | 0;
      return out.copy(pts[i]).lerp(pts[i + 1], f - i);
    },
    pluck(s, sideV, upV) {
      const c = Math.round(s * (N - 1));
      for (let i = Math.max(1, c - 6); i <= Math.min(N - 2, c + 6); i++) {
        const k = 0.5 + 0.5 * Math.cos(((i - c) / 7) * Math.PI);
        vel[i * 2] += sideV * k;
        vel[i * 2 + 1] += upV * k;
      }
    },
    update(dt, cam, hand, moonEnd, sag, tension, time, floor, call) {
      // the sag itself is a heavy spring: it snaps tight with a bounce and droops slowly
      const stiff = sag < sagNow ? 90 : 7;
      acc = Math.min(acc + dt, 0.1);
      const h = 1 / 120;
      const c2 = 1500 + tension * 5200; // wave speed, in segments^2 per s^2: a taut rope rings faster
      while (acc >= h) {
        acc -= h;
        sagV += ((sag - sagNow) * stiff - sagV * (sag < sagNow ? 5.5 : 5)) * h;
        sagNow += sagV * h;
        for (let i = 1; i < N - 1; i++) {
          for (let a = 0; a < 2; a++) {
            const k = i * 2 + a;
            const lap = off[k - 2] + off[k + 2] - 2 * off[k];
            vel[k] += (lap * c2 - vel[k] * 1.3 - off[k] * 3) * h;
          }
        }
        for (let i = 2; i < N * 2 - 2; i++) off[i] += vel[i] * h;
      }
      chord.subVectors(moonEnd, hand);
      side.crossVectors(chord, UP).normalize();
      const len = chord.length();
      for (let i = 0; i < N; i++) {
        // more points near the hands, where the rope is close to the camera
        const s = Math.pow(i / (N - 1), 1.7);
        const p = pts[i].copy(hand).addScaledVector(chord, s);
        p.y -= sagNow * 4 * s * (1 - s);
        const taper = Math.min(1, s * 14);
        p.addScaledVector(side, off[i * 2] * taper);
        p.y += off[i * 2 + 1] * taper;
        if (i > 0 && i < N - 1) p.y = Math.max(p.y, floor(p.x, p.z) - 0.1);
      }
      let run = 0;
      for (let i = 0; i < N; i++) {
        const p = pts[i];
        tan.subVectors(pts[Math.min(N - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
        view.subVectors(cam.position, p);
        const d = view.length();
        w.crossVectors(tan, view).normalize().multiplyScalar(Math.max(0.06, d * 0.0023) * (1 + tension * 0.25));
        if (i > 0) run += p.distanceTo(pts[i - 1]);
        for (let k = 0; k < 2; k++) {
          const v = i * 2 + k, s = k === 0 ? 1 : -1;
          pos[v * 3] = p.x + w.x * s;
          pos[v * 3 + 1] = p.y + w.y * s;
          pos[v * 3 + 2] = p.z + w.z * s;
          uv[v * 2] = run * (run > len * 0.5 ? 0.6 : 1);
          uv[v * 2 + 1] = s;
        }
      }
      posAttr.needsUpdate = true;
      uvAttr.needsUpdate = true;
      mat.uniforms.uTension.value = tension;
      mat.uniforms.uCall.value = call;
      mat.uniforms.uTime.value = time;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
