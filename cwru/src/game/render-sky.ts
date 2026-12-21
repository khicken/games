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
  gold: number; // 0..1 golden-hour warmth (low sun)
  glow: THREE.Color; // twilight colour of the horizon on the sun's side only (the far side stays blue-grey)
  glowK: number; // 0..1 how strong that band is
}

type Key = [alt: number, zenith: number, horizon: number, sun: number, sunI: number, hemiI: number];
// Sun altitude (deg) keyframes. The horizon here is the colour all round (and of the fog); the orange of sunset is
// only on the sun's side (GLOW below). In photos of a December dusk the sky away from the sun stays blue-grey and the
// zenith blue: one peach or mauve colour all round read as a painted backdrop.
const KEYS: Key[] = [
  // night: a city sky (Cleveland's glow on the haze: grey-brown low, dark grey-blue above), lit walls only near lamps
  [-18, 0x0e131f, 0x2e2d33, 0xb4c4ea, 0.28, 0.66],
  [-9, 0x141d35, 0x3a3a45, 0xb4c4ea, 0.3, 0.72],
  [-3, 0x2c4272, 0x7c8098, 0xd0c8d0, 0.6, 1.15],
  [2, 0x4468a4, 0xc4bab4, 0xffb070, 1.8, 1.2],
  [8, 0x3a74c4, 0xdcd6cc, 0xffcc98, 2.9, 1.08],
  [16, 0x2f78d0, 0xcfe2f2, 0xffe8cc, 3.3, 0.92],
  [30, 0x2a74d2, 0xbfdcf4, 0xfff2e2, 3.6, 0.8],
];

// sunward horizon band: [sun altitude, colour, strength]
const GLOW: [number, number, number][] = [
  [-14, 0x40281c, 0],
  [-7, 0x6a3a26, 0.55],
  [-2, 0xd0703e, 0.9],
  [1, 0xf28c48, 1],
  [5, 0xf4ac6c, 0.8],
  [12, 0xf0d0a0, 0.3],
  [20, 0xf0e0c8, 0],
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
  const p: SkyPalette = out || { zenith: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), sunI: 0, hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), hemiI: 0, fog: new THREE.Color(), env: 1, night: 0, stars: 0, gold: 0, glow: new THREE.Color(), glowK: 0 };
  p.zenith.copy(lerpKey(alt, 1));
  p.horizon.copy(lerpKey(alt, 2));
  p.sun.copy(lerpKey(alt, 3));
  p.sunI = lerpNum(alt, 4);
  p.hemiI = lerpNum(alt, 5);
  p.night = THREE.MathUtils.clamp((2 - alt) / 10, 0, 1);
  p.stars = THREE.MathUtils.clamp((-4 - alt) / 8, 0, 1);
  p.gold = THREE.MathUtils.clamp(1 - Math.abs(alt - 5) / 12, 0, 1);
  {
    let i = 0;
    while (i < GLOW.length - 2 && alt > GLOW[i + 1][0]) i++;
    const g0 = GLOW[i], g1 = GLOW[i + 1], t = THREE.MathUtils.clamp((alt - g0[0]) / (g1[0] - g0[0]), 0, 1);
    p.glow.set(g0[1]).lerp(_b.set(g1[1]), t);
    p.glowK = g0[2] + (g1[2] - g0[2]) * t;
  }
  // sky fill: a cool blue from above (blue-tinted shadows), warm green bounce from the lawns below
  // (weighted toward the paler horizon: the whole visible sky lights a shaded lawn, and the deep zenith blue alone
  // turned shade a saturated teal-black next to photos)
  p.hemiSky.copy(p.zenith).lerp(p.horizon, 0.55);
  // at dusk the light from overhead is a soft grey-blue: the sky's own blue-and-peach mix turned roads and paths purple
  p.hemiSky.lerp(_b.setRGB(0.5, 0.51, 0.56), 0.75 - 0.2 * THREE.MathUtils.smoothstep(alt, 4, 18));
  p.hemiI *= 1 + 0.15 * THREE.MathUtils.clamp(alt / 20, 0, 1); // a little more skylight in full day only
  p.hemiGround.setRGB(0.42, 0.44, 0.3);
  // overcast: soft blue-grey, keep a weak sun so forms still read; snow brightens everything from below
  const over = weather === "clear" ? 0 : weather === "cloudy" ? 0.7 : 0.82;
  if (over > 0) {
    const day = (1 - p.night) ** 2; // dark comes faster under cloud; at night the cloud base shows the city's glow
    p.zenith.lerp(_a.setRGB(0.5, 0.58, 0.68).multiplyScalar(0.12 + 0.88 * day), over * 0.85);
    p.horizon.lerp(_b.setRGB(0.8, 0.83, 0.87).multiplyScalar(0.11 + 0.89 * day), over * 0.85);
    p.sun.lerp(_a.setRGB(1, 0.97, 0.94), over * 0.6);
    p.sunI *= 1 - over * (0.72 + 0.14 * day);
    // overcast is dimmer than sun, never brighter (rain read brighter than a clear noon at +65% fill)
    p.hemiI *= 1 + over * (weather === "rain" ? 0.4 : 0.55);
    p.stars *= 1 - over;
    p.gold *= 1 - over;
    p.glowK *= 1 - over * 0.9;
    p.hemiSky.copy(p.zenith).lerp(p.horizon, 0.5);
  }
  if (weather === "rain") {
    // rain clouds are darker and heavier than a dry overcast
    p.zenith.multiplyScalar(0.82);
    p.horizon.multiplyScalar(0.86);
  }
  if (weather === "snow") p.hemiGround.setRGB(0.66, 0.7, 0.76);
  // moonlit floor so night stays readable (the sky colours themselves go deep blue)
  // moonlight plus city skyglow: cool but not saturated, or every lawn turns teal and every brick black
  p.hemiSky.lerp(_b.setRGB(0.4, 0.46, 0.62), p.night * 0.85);
  p.hemiGround.lerp(_b.setRGB(0.2, 0.19, 0.18), p.night);
  // snow throws the skyglow back up: the brightest nights of the year
  if (weather === "snow") {
    p.hemiGround.lerp(_b.setRGB(0.3, 0.31, 0.36), p.night);
    p.hemiI *= 1 - 0.64 * p.night;
    p.sunI *= 1 - 0.3 * p.night; // ...but still a night: white ground under the bare-lawn fill reads as noon
  }
  // aerial haze: horizon colour pulled a little toward the zenith blue so distance reads blue, not grey
  p.fog.copy(p.horizon).lerp(p.zenith, 0.16 * (1 - over * 0.6) * (1 - p.night));
  p.fog.lerp(p.glow, 0.18 * p.glowK); // the haze takes a little of the sunset (more toward the sun: in the dome)
  // the same warm city glow the dome has at the horizon
  p.fog.add(_b.setRGB(0.016, 0.011, 0.005).multiplyScalar(p.night * (1 + over)));
  p.env = 0.6 + 0.4 * (1 - p.night);
  return p;
}

/** Sky dome: big inverted sphere drawn first, no fog, follows the camera. Painted cumulus on a flat layer. */
export function createSkyDome() {
  const uniforms = {
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color() },
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uStars: { value: 0 },
    uCloud: { value: 0.4 },
    uOvercast: { value: 0 },
    uTime: { value: 0 },
    uNight: { value: 0 },
    uGlow: { value: new THREE.Color() },
    uGlowK: { value: 0 },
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
uniform float uStars, uCloud, uOvercast, uTime, uNight, uGlowK;
uniform vec3 uGlow;
varying vec3 vDir;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
// cumulus density: billowy (abs-warped) shapes with a soft core
float cloud(vec2 uv, float cover) {
  vec2 w = vec2(fbm(uv * 0.5 + 3.1), fbm(uv * 0.5 + 7.7));
  float n = fbm(uv + w * 0.9);
  float base = 1.0 - cover;
  return smoothstep(base, base + 0.18, n);
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float t = pow(clamp(h, 0.0, 1.0), 0.5);
  vec3 col = mix(uHorizon, uZenith, t);
  // a brighter, slightly warm band right at the horizon (painted look)
  col = mix(col, uHorizon * 1.06 + vec3(0.02, 0.015, 0.0), smoothstep(0.12, 0.0, abs(h)) * 0.5);
  // twilight: an orange band low on the sun's side only, fading up into the blue and round to the far side
  float sunSide = 0.5 + 0.5 * dot(normalize(d.xz + vec2(1e-4)), normalize(uSunDir.xz + vec2(1e-4)));
  float band = uGlowK * pow(sunSide, 2.5) * exp(-max(h, 0.0) * (5.0 - 2.0 * sunSide));
  col = mix(col, uGlow, clamp(band, 0.0, 1.0));
  // below the horizon: fade to the horizon/fog colour
  col = mix(col, uHorizon * 0.94, smoothstep(0.0, -0.08, h));
  // city glow on the haze: warm, low, strongest to the west over downtown
  float west = 0.5 + 0.5 * dot(normalize(d.xz + vec2(1e-4)), vec2(-0.87, -0.49));
  col += vec3(0.032, 0.021, 0.009) * uNight * (0.5 + 1.6 * west * west) * exp(-max(h, 0.0) * 5.0) * (1.0 + uOvercast);
  // sun glow + disc
  float sd = max(dot(d, uSunDir), 0.0);
  float day = 1.0 - uNight * 0.9;
  col += uSunCol * (pow(sd, 6.0) * 0.22 + pow(sd, 48.0) * 0.45) * day * (1.0 - uOvercast * 0.7);
  col += uSunCol * smoothstep(0.9992, 0.9996, sd) * 8.0 * step(-0.02, uSunDir.y) * (1.0 - uOvercast);
  // stars
  if (uStars > 0.001 && h > 0.0) {
    vec3 q = d * 300.0;
    vec3 c = floor(q);
    float r = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float star = step(0.9987, r) * smoothstep(0.5, 0.0, length(fract(q) - 0.5)) * (0.4 + 0.6 * fract(r * 977.0));
    float tw = 0.7 + 0.3 * sin(uTime * 3.0 + r * 100.0);
    col += vec3(star * tw * uStars * 1.2) * smoothstep(0.0, 0.25, h);
  }
  // moon
  float md = dot(d, uMoonDir);
  col += vec3(0.95, 0.96, 1.0) * smoothstep(0.99955, 0.9997, md) * uNight * 2.2 * (1.0 - uOvercast * 0.95);
  col += vec3(0.3, 0.38, 0.6) * pow(max(md, 0.0), 24.0) * uNight * 0.45 * (1.0 - uOvercast * 0.6);
  // clouds on a flat layer: crisp painted cumulus, lit from the sun side, blue-grey undersides
  if (h > -0.02) {
    float hh = max(h, 0.0);
    vec2 uv = d.xz / (hh + 0.06) * 0.9 + vec2(uTime * 0.006, uTime * 0.002);
    // more cover toward the horizon: a cloud bank like a real skyline
    float cover = uCloud * 0.62 + smoothstep(0.35, 0.02, hh) * 0.16;
    float c0 = cloud(uv, cover);
    if (c0 > 0.001) {
      vec2 toSun = normalize(uSunDir.xz + vec2(1e-4)) * 0.18;
      float c1 = cloud(uv + toSun, cover);
      float lit = clamp(0.62 + (c0 - c1) * 1.6, 0.0, 1.0);
      // low sun: undersides go warm lilac/peach instead of grey, tops catch the sun colour
      float gold = smoothstep(0.42, 0.06, uSunDir.y) * smoothstep(-0.12, 0.0, uSunDir.y);
      vec3 shade = mix(uZenith * 0.55 + uHorizon * 0.45, vec3(0.72, 0.76, 0.86), 0.5) * (1.0 - uNight * 0.7);
      shade = mix(shade, uHorizon * 0.82 + uSunCol * 0.12 + vec3(0.04, 0.0, 0.06), gold * 0.85);
      vec3 bright = mix(vec3(1.0, 0.99, 0.97), uSunCol, 0.35 + 0.45 * gold) * (1.0 - uNight * 0.82) * (1.0 + 0.25 * gold);
      bright += uSunCol * pow(sd, 5.0) * 0.4 * day;
      vec3 cc = mix(shade, bright, lit);
      // overcast: flat soft grey layer
      cc = mix(cc, mix(uHorizon, uZenith, 0.3) * 1.04, uOvercast * 0.55);
      // fade into the haze at the horizon
      float fade = smoothstep(-0.02, 0.1, h);
      col = mix(col, cc, c0 * fade * (0.95 - uOvercast * 0.15));
    }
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
