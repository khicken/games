import * as THREE from "three";
import type { Bulb, Jet } from "./sr-props";

// Water drops, small lights and dust. Each kind is one Points draw call, and the shader moves it.
const END = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";

export function createFx(jets: Jet[], bulbs: Bulb[], beacons: { x: number; z: number }[], high: boolean) {
  const time = { value: 0 }, crisis = { value: 0 }, dust = { value: 0 }, scale = { value: 800 };
  const root = new THREE.Group();
  const free: { dispose(): void }[] = [];
  const points = (attrs: Record<string, [number[], number]>, vert: string, frag: string, blending: THREE.Blending = THREE.NormalBlending) => {
    const g = new THREE.BufferGeometry();
    for (const [n, [a, k]] of Object.entries(attrs)) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    const m = new THREE.ShaderMaterial({ uniforms: { uT: time, uCrisis: crisis, uDust: dust, uScale: scale }, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    root.add(p);
    free.push(g, m);
    p.onBeforeRender = (r, _s, cam) => { scale.value = r.domElement.height * 0.5 * (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5]; };
    return p;
  };

  const o: number[] = [], v: number[] = [], w: number[] = [];
  let seed = 1;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const j of jets) for (let i = 0, n = Math.round(j.n * (high ? 1 : 0.45)); i < n; i++) {
    o.push(j.x, j.y, j.z);
    v.push(j.away * (0.8 + r() * 0.35), j.up * (0.88 + r() * 0.2), j.spin ? j.dir : j.dir + (r() - 0.5) * j.arc);
    w.push(r(), j.spin, j.group);
  }
  points({ position: [o, 3], aV: [v, 3], aW: [w, 3] }, `
    attribute vec3 aV; attribute vec3 aW; uniform float uT, uCrisis, uScale; varying float vA;
    void main() {
      float life = (aV.y + sqrt(aV.y * aV.y + 19.6 * max(position.y, 0.05))) / 9.8;
      float a = fract(uT / life + aW.x) * life;
      float ang = aV.z + aW.y * (uT - a);
      vec3 p = position + vec3(cos(ang) * aV.x * a, aV.y * a - 4.9 * a * a, sin(ang) * aV.x * a);
      vA = .85 * mix(1., uCrisis, aW.z) * smoothstep(0., .08, a / life);
      vec4 mv = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = vA < .02 ? 0. : (.055 + .05 * a / life + .03 * aW.z) * uScale / -mv.z;
    }`, `
    varying float vA;
    void main() { float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(mix(vec3(1.), vec3(.55, .83, .92), smoothstep(.1, .5, d)), vA * smoothstep(.5, .25, d)); ${END} }`);

  const bp: number[] = [], bc: number[] = [], bs: number[] = [], c = new THREE.Color();
  for (const b of bulbs) { c.set(b.color); bp.push(b.x, b.y, b.z); bc.push(c.r, c.g, c.b); bs.push(b.size, b.phase, 0); }
  for (const b of beacons) { bp.push(b.x, 1.15, b.z); bc.push(1, 0.12, 0.05); bs.push(3.2, 0, 1); }
  points({ position: [bp, 3], aC: [bc, 3], aS: [bs, 3] }, `
    attribute vec3 aC; attribute vec3 aS; uniform float uT, uCrisis, uScale; varying vec3 vC;
    void main() {
      float k = mix(.7 + .3 * sin(uT * 4. - aS.y), uCrisis * (.55 + .45 * sin(uT * 7.)), aS.z);
      vC = aC * k;
      vec4 mv = viewMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aS.x * uScale / -mv.z;
    }`, `
    varying vec3 vC;
    void main() { float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 2.4); gl_FragColor = vec4(vC * (a + smoothstep(.22, .1, d) * 1.2), 1.); ${END} }`, THREE.AdditiveBlending);

  const dp: number[] = [], ds: number[] = [], n = high ? 210 : 90;
  for (let i = 0; i < n; i++) { dp.push(-34 + r() * 68, 0.5 + r() * 1.5, -24 + r() * 48); ds.push(r(), 3 + r() * 3.6); }
  const cloud = points({ position: [dp, 3], aS: [ds, 2] }, `
    attribute vec2 aS; uniform float uT, uDust, uScale; varying float vA; varying float vS;
    void main() {
      vec3 p = position;
      p.x = mod(p.x + 34. + uT * (1.6 + aS.x * 1.4), 68.) - 34.;
      p.z += sin(uT * .5 + aS.x * 20.) * .8;
      vA = uDust * smoothstep(0., 5., 34. - abs(p.x)) * (.2 + .14 * aS.x); vS = aS.x;
      vec4 mv = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aS.y * uScale / -mv.z;
    }`, `
    varying float vA; varying float vS;
    void main() {
      vec2 q = gl_PointCoord - .5; float t = atan(q.y, q.x);
      float d = length(q) * (2.1 + .22 * sin(t * 3. + vS * 9.) + .12 * sin(t * 7. + vS * 5.));
      gl_FragColor = vec4(mix(vec3(.60, .42, .24), vec3(.86, .68, .42), vS), vA * smoothstep(1., .15, d)); ${END}
    }`);
  cloud.visible = false;
  cloud.renderOrder = 5;

  let mode: "dim" | "crisis" | null = null;
  return {
    root,
    set(k: typeof mode) { mode = k; },
    get wet() { return crisis.value; },
    update(dt: number, t: number) {
      time.value = t;
      const k = Math.min(1, dt * 2.2);
      crisis.value += ((mode === "crisis" ? 1 : 0) - crisis.value) * k;
      dust.value += ((mode === "dim" ? 1 : 0) - dust.value) * k;
      cloud.visible = dust.value > 0.01;
    },
    dispose() { for (const f of free) f.dispose(); },
  };
}
