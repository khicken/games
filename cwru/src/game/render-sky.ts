// Sky: real sun position over Cleveland for the current date, a gradient dome with sun disc, moon, stars and
// a soft cloud layer, and the light/fog palette for any hour and weather.

import * as THREE from "three";
import type { Weather } from "./contracts";

const LAT = 41.504, LON = -81.608; // University Circle

/** Unit vector toward the sun (x east, y up, z south) for local Cleveland clock time on the given date. */
export function sunDirection(hours: number, date = new Date(), out = new THREE.Vector3()): THREE.Vector3 {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const doy = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86400000);
  // US Eastern: DST roughly 2nd Sun Mar .. 1st Sun Nov
  const dst = doy > 69 && doy < 307;
  const utcOff = dst ? -4 : -5;
  const g = (2 * Math.PI * (doy - 1 + (hours - 12) / 24)) / 365;
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tst = hours * 60 + eqt + 4 * LON - 60 * utcOff; // true solar time, minutes
  const ha = ((tst / 4 - 180) * Math.PI) / 180;
  const lat = (LAT * Math.PI) / 180;
  const sinAlt = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const alt = Math.asin(sinAlt);
  // azimuth from north, clockwise
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) + Math.PI;
  return out.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
}

export interface SkyPalette {
  zenith: THREE.Color;
  horizon: THREE.Color;
  sun: THREE.Color; // directional light color
  sunI: number; // directional intensity
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiI: number;
  fog: THREE.Color;
  env: number; // environment (sky reflection) intensity
  night: number;
  stars: number;
}

type Key = [alt: number, zenith: number, horizon: number, sun: number, sunI: number, hemiI: number];
// Sun altitude (deg) keyframes, tuned so every hour reads well: low winter sun gives golden light most of the day.
const KEYS: Key[] = [
  [-18, 0x050811, 0x0d1424, 0x8fa6d6, 0.55, 0.22],
  [-9, 0x0b1430, 0x2a3050, 0x9fb2e0, 0.5, 0.24],
  [-3, 0x1d2b55, 0x8a5a62, 0xffa070, 0.35, 0.3],
  [2, 0x34518a, 0xf0a070, 0xffb070, 1.4, 0.42],
  [8, 0x3f6db0, 0xf2c49a, 0xffd2a0, 2.6, 0.55],
  [16, 0x3a72c2, 0xc9d8e6, 0xfff0dc, 3.2, 0.62],
  [30, 0x2f6cc4, 0xb6cfe6, 0xfff6ea, 3.5, 0.66],
];

const _a = new THREE.Color(), _b = new THREE.Color();
function lerpKey(alt: number, field: 1 | 2 | 3): THREE.Color {
  let i = 0;
  while (i < KEYS.length - 2 && alt > KEYS[i + 1][0]) i++;
  const k0 = KEYS[i], k1 = KEYS[i + 1];
  const t = THREE.MathUtils.clamp((alt - k0[0]) / (k1[0] - k0[0]), 0, 1);
  return _a.set(k0[field]).lerp(_b.set(k1[field]), t);
}
function lerpNum(alt: number, field: 4 | 5): number {
  let i = 0;
  while (i < KEYS.length - 2 && alt > KEYS[i + 1][0]) i++;
  const k0 = KEYS[i], k1 = KEYS[i + 1];
  const t = THREE.MathUtils.clamp((alt - k0[0]) / (k1[0] - k0[0]), 0, 1);
  return k0[field] + (k1[field] - k0[field]) * t;
}

export function skyPalette(sunDir: THREE.Vector3, weather: Weather, out?: SkyPalette): SkyPalette {
  const alt = (Math.asin(THREE.MathUtils.clamp(sunDir.y, -1, 1)) * 180) / Math.PI;
  const p: SkyPalette = out || { zenith: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), sunI: 0, hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), hemiI: 0, fog: new THREE.Color(), env: 1, night: 0, stars: 0 };
  p.zenith.copy(lerpKey(alt, 1));
  p.horizon.copy(lerpKey(alt, 2));
  p.sun.copy(lerpKey(alt, 3));
  p.sunI = lerpNum(alt, 4);
  p.hemiI = lerpNum(alt, 5);
  p.night = THREE.MathUtils.clamp((2 - alt) / 10, 0, 1);
  p.stars = THREE.MathUtils.clamp((-4 - alt) / 8, 0, 1);
  // overcast: flatten toward grey, kill the direct sun, raise sky light
  const over = weather === "clear" ? 0 : weather === "cloudy" ? 0.65 : 0.85;
  if (over > 0) {
    const day = 1 - p.night;
    const grey = _a.setRGB(0.62, 0.66, 0.7).multiplyScalar(0.25 + 0.75 * day);
    p.zenith.lerp(grey, over * 0.85);
    p.horizon.lerp(_b.setRGB(0.78, 0.8, 0.83).multiplyScalar(0.2 + 0.8 * day), over * 0.85);
    p.sunI *= 1 - over * 0.8;
    p.hemiI *= 1 + over * 0.5;
    p.stars *= 1 - over;
  }
  p.hemiSky.copy(p.zenith).lerp(p.horizon, 0.4);
  // moonlit floor so night stays readable (the sky colours themselves go near-black)
  p.hemiSky.lerp(_b.setRGB(0.2, 0.26, 0.42), p.night * 0.7);
  p.hemiI += p.night * 0.35;
  p.hemiGround.setRGB(0.32, 0.28, 0.24).multiplyScalar(0.3 + 0.7 * (1 - p.night));
  if (weather === "snow") p.hemiGround.setRGB(0.75, 0.78, 0.82).multiplyScalar(0.3 + 0.7 * (1 - p.night));
  p.fog.copy(p.horizon);
  p.env = 0.25 + 0.75 * (1 - p.night);
  return p;
}

/** Sky dome: big inverted sphere drawn first, no fog, follows the camera. */
export function createSkyDome() {
  const uniforms = {
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color() },
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uStars: { value: 0 },
    uCloud: { value: 0.2 },
    uTime: { value: 0 },
    uNight: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uZenith, uHorizon, uSunDir, uSunCol, uMoonDir;
uniform float uStars, uCloud, uTime, uNight;
varying vec3 vDir;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float t = pow(clamp(h, 0.0, 1.0), 0.45);
  vec3 col = mix(uHorizon, uZenith, t);
  // below the horizon: fade to the horizon/fog colour
  col = mix(col, uHorizon * 0.92, smoothstep(0.0, -0.08, h));
  // sun glow + disc
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(sd, 8.0) * 0.25 + pow(sd, 64.0) * 0.5) * (1.0 - uNight * 0.9);
  col += uSunCol * smoothstep(0.9993, 0.9996, sd) * 6.0 * step(-0.02, uSunDir.y);
  // stars
  if (uStars > 0.001 && h > 0.0) {
    vec3 q = d * 300.0;
    vec3 c = floor(q);
    float r = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float star = step(0.9975, r) * smoothstep(0.5, 0.0, length(fract(q) - 0.5));
    float tw = 0.7 + 0.3 * sin(uTime * 3.0 + r * 100.0);
    col += vec3(star * tw * uStars * 1.4) * smoothstep(0.0, 0.25, h);
  }
  // moon
  float md = dot(d, uMoonDir);
  col += vec3(0.9, 0.92, 1.0) * smoothstep(0.99955, 0.9997, md) * uNight * 1.6;
  col += vec3(0.25, 0.3, 0.45) * pow(max(md, 0.0), 30.0) * uNight * 0.35;
  // clouds on a flat layer
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.08) * 1.4 + vec2(uTime * 0.004, uTime * 0.0015);
    float n = fbm(uv);
    float cov = smoothstep(1.0 - uCloud * 0.95 - 0.15, 1.0 - uCloud * 0.95 + 0.25, n);
    vec3 cc = mix(uHorizon * 1.08, vec3(1.0), 0.35) * (1.0 - uNight * 0.75);
    cc += uSunCol * pow(sd, 4.0) * 0.3 * (1.0 - uNight);
    col = mix(col, cc, cov * smoothstep(0.0, 0.12, h) * 0.9);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const geo = new THREE.SphereGeometry(1, 48, 24);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(4000);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh,
    uniforms,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
