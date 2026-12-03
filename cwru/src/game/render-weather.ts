// Precipitation: one Points draw call. Flakes live in a box that wraps around the camera in the vertex
// shader, so nothing is updated on the CPU. Snow drifts and tumbles; rain falls fast as thin streaks.

import * as THREE from "three";

export function createPrecip(maxCount: number) {
  const BOX = new THREE.Vector3(70, 34, 70);
  const pos = new Float32Array(maxCount * 3), seed = new Float32Array(maxCount);
  for (let i = 0; i < maxCount; i++) {
    pos[i * 3] = Math.random() * BOX.x;
    pos[i * 3 + 1] = Math.random() * BOX.y;
    pos[i * 3 + 2] = Math.random() * BOX.z;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  geo.setDrawRange(0, 0);
  const uniforms = {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uBox: { value: BOX },
    uRain: { value: 0 }, // 0 snow, 1 rain
    uAmount: { value: 0 }, // 0..1 fade
    uColor: { value: new THREE.Color(1, 1, 1) },
    uWind: { value: new THREE.Vector2(0.8, 0.3) },
    uScale: { value: 400 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
uniform float uTime, uRain, uAmount, uScale;
uniform vec3 uCam, uBox;
uniform vec2 uWind;
attribute float aSeed;
varying float vA;
varying float vRain;
void main() {
  float speed = mix(1.1 + aSeed * 0.6, 11.0 + aSeed * 3.0, uRain);
  vec3 p = position;
  p.y -= uTime * speed;
  p.xz += uWind * uTime * mix(1.0, 0.4, uRain);
  // tumble
  p.x += sin(uTime * 1.3 + aSeed * 40.0) * 0.4 * (1.0 - uRain);
  p.z += cos(uTime * 1.1 + aSeed * 23.0) * 0.4 * (1.0 - uRain);
  // wrap into a box centred on the camera
  vec3 org = uCam - uBox * 0.5;
  p = org + mod(p - org, uBox);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  float sz = mix(0.09 + aSeed * 0.07, 0.06, uRain);
  gl_PointSize = uScale * sz / max(dist, 0.1) * mix(1.0, 3.0, uRain);
  // fade near the camera (no big blobs) and at the box edge (no popping)
  vec3 rel = abs(p - uCam) / (uBox * 0.5);
  float edge = 1.0 - smoothstep(0.75, 1.0, max(rel.x, max(rel.y, rel.z)));
  vA = uAmount * edge * smoothstep(0.6, 2.5, dist) * step(aSeed, uAmount * 1.2);
  vRain = uRain;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uColor;
varying float vA;
varying float vRain;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float snow = smoothstep(0.5, 0.1, length(c));
  float rain = smoothstep(0.08, 0.0, abs(c.x)) * smoothstep(0.5, 0.2, abs(c.y));
  float a = mix(snow, rain * 0.5, vRain) * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 10;
  return {
    points,
    uniforms,
    setCount(n: number) {
      geo.setDrawRange(0, Math.min(maxCount, n));
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
