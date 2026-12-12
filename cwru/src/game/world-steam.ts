// Steam from roof vents in the cold months: Cleveland's big flat-roofed buildings (hospital, labs, halls) breathe
// white plumes all winter that drift east with the wind. One instanced mesh of camera-facing soft puffs, animated
// in the vertex shader from ENV.time, so it costs one draw call and no work per frame.

import * as THREE from "three";
import type { CampusData } from "./contracts";
import { ENV } from "./render-env";
import { overYear } from "./season";
import { pointInPoly } from "./world-geom";

const PUFFS = 10; // per vent
export function createSteam(data: CampusData, groundAt: (x: number, z: number) => number, maxVents: number) {
  // how much shows over the year: all winter, fading out in a cold spring and back in late autumn
  const amount = overYear([[1, 1], [80, 1], [110, 0], [295, 0], [325, 1], [365, 1]]);
  const group = new THREE.Group();
  group.name = "steam";
  if (amount < 0.02 || maxVents <= 0) return { group, dispose() {} };

  // vents: the biggest flat roofs that stand high enough to be seen over the trees, one per building
  const cands: { x: number; y: number; z: number; a: number }[] = [];
  for (const b of data.buildings) {
    if (b.roof !== "flat" || b.height < 14 || b.minHeight) continue;
    let a = 0, cx = 0, cz = 0, g = Infinity;
    const p = b.poly;
    for (let i = 0; i < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length], c = x0 * z1 - x1 * z0;
      a += c;
      cx += (x0 + x1) * c;
      cz += (z0 + z1) * c;
      g = Math.min(g, groundAt(x0, z0));
    }
    a /= 2;
    if (Math.abs(a) < 1400) continue;
    cx /= 6 * a;
    cz /= 6 * a;
    // a little off the middle, where a rooftop unit would be (fixed per building)
    const h = (parseInt(b.id.replace(/\D/g, "").slice(-6) || "1", 10) % 1000) / 1000;
    const vx = cx + Math.cos(h * 6.28) * 4, vz = cz + Math.sin(h * 6.28) * 4;
    if (!pointInPoly(vx, vz, p, b.holes)) continue;
    cands.push({ x: vx, y: g + b.height + 1.2, z: vz, a: Math.abs(a) });
  }
  cands.sort((p, q) => q.a - p.a);
  const vents = cands.slice(0, maxVents);
  if (!vents.length) return { group, dispose() {} };

  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute("position", base.getAttribute("position"));
  geo.setAttribute("uv", base.getAttribute("uv"));
  const n = vents.length * PUFFS, at = new Float32Array(n * 4);
  vents.forEach((v, i) => {
    const big = Math.min(1.6, 0.7 + v.a / 6000); // bigger buildings, bigger plumes
    for (let j = 0; j < PUFFS; j++) at.set([v.x, v.y, v.z, Math.floor(big * 10) + ((j / PUFFS + i * 0.137) % 1)], (i * PUFFS + j) * 4); // size x10 . phase
  });
  geo.setAttribute("aVent", new THREE.InstancedBufferAttribute(at, 4));
  geo.instanceCount = n;

  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: ENV.time, uNight: ENV.night, uFog: ENV.fogColor, uSun: ENV.sunDir, uAmt: { value: amount } },
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
attribute vec4 aVent;
uniform float uTime;
varying vec2 vUv;
varying float vA, vD, vSeed;
void main() {
  float big = floor(aVent.w) / 10.0;
  float ph = fract(aVent.w);
  float life = 7.0 * big;
  float age = fract(uTime / life + ph); // 0 at the vent .. 1 gone
  vSeed = floor(uTime / life + ph) + ph * 17.0;
  // rises, slows, and leans downwind (from the west-south-west)
  vec3 c = aVent.xyz + vec3(0.0, (1.0 - (1.0 - age) * (1.0 - age)) * 13.0 * big, 0.0) + vec3(0.92, 0.0, 0.38) * age * age * 14.0 * big;
  c.x += sin(vSeed * 3.1 + age * 4.0) * 0.8 * age;
  float size = (2.2 + age * 8.0) * big;
  vec4 mv = viewMatrix * vec4(c, 1.0);
  mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv;
  vUv = uv;
  vA = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.45, 1.0, age));
  vD = -mv.z;
}`,
    fragmentShader: /* glsl */ `
uniform float uNight, uAmt;
uniform vec3 uFog, uSun;
varying vec2 vUv;
varying float vA, vD, vSeed;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 q = vUv - 0.5;
  float r = length(q);
  float n = vn(vUv * 3.0 + vSeed) * 0.6 + vn(vUv * 7.0 - vSeed) * 0.4;
  float a = smoothstep(0.5, 0.12, r + (n - 0.5) * 0.28) * vA * uAmt;
  a *= smoothstep(650.0, 250.0, vD) * smoothstep(1.5, 6.0, vD);
  if (a < 0.004) discard;
  // white in daylight with a sunlit side, grey-blue in shade, dim warm grey at night (the city's glow)
  float day = 1.0 - uNight;
  vec3 col = mix(vec3(0.12, 0.115, 0.11), vec3(1.2, 1.22, 1.25), day);
  col *= 0.85 + 0.25 * clamp(dot(normalize(vec3(-q.x, q.y, 0.3)), normalize(vec3(uSun.x, max(uSun.y, 0.1), 0.3))), 0.0, 1.0) * day;
  col = mix(col, uFog, 0.25 + 0.5 * smoothstep(150.0, 600.0, vD));
  gl_FragColor = vec4(col, a * 0.8 * (0.6 + 0.4 * day));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "steam-glow"; // soft helper: placement-test skips glow/marker meshes
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  group.add(mesh);
  return {
    group,
    dispose() {
      base.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
