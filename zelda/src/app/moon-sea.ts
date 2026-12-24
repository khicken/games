import * as THREE from "three";
import type { Look } from "./contracts";
import { BOX_N, LAMP_GLSL, LAMP_N, SKY_GLSL, WET_GLSL, type MoonUniforms } from "./moon-glsl";
import { SEA } from "./moon-sim";

// Moon prototype: the sea. A polar grid fixed over the village, lifted in the vertex shader by the same formula the
// game reads (moon-sim seaLevel), with foam where it runs off the land, streaks where it runs after the moon, a glow
// inside the hill of water, and the moon's road across it.

const CENTRE = { x: -40, z: 606 };

function seaGrid(segments: number, far: number): THREE.BufferGeometry {
  const radii = [0];
  let r = 0, step = 1.7;
  while (r < far) {
    r += step;
    radii.push(r);
    if (r > 70) step *= 1.075;
    else if (r > 36) step = 2.2;
  }
  const pos: number[] = [CENTRE.x, 0, CENTRE.z];
  const idx: number[] = [];
  for (let i = 1; i < radii.length; i++) {
    for (let s = 0; s < segments; s++) {
      const a = ((s + (i % 2) * 0.5) / segments) * Math.PI * 2;
      pos.push(CENTRE.x + Math.cos(a) * radii[i], 0, CENTRE.z + Math.sin(a) * radii[i]);
    }
  }
  for (let s = 0; s < segments; s++) idx.push(0, 1 + ((s + 1) % segments), 1 + s);
  for (let i = 1; i < radii.length - 1; i++) {
    const a = 1 + (i - 1) * segments, b = 1 + i * segments;
    for (let s = 0; s < segments; s++) {
      const n = (s + 1) % segments;
      idx.push(a + s, a + n, b + s, a + n, b + n, b + s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const GROUND = /* glsl */ `
uniform highp sampler2D uTHeight;
float groundAt(vec2 xz) {
  vec2 g = xz + 640.0;
  if (g.x < 0.0 || g.y < 0.0 || g.x >= 1280.0 || g.y >= 1280.0) return -30.0;
  ivec2 i = ivec2(g);
  vec2 f = fract(g);
  float a = texelFetch(uTHeight, i, 0).r, b = texelFetch(uTHeight, i + ivec2(1, 0), 0).r;
  float c = texelFetch(uTHeight, i + ivec2(0, 1), 0).r, d = texelFetch(uTHeight, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

const VERT = /* glsl */ `
uniform float uTime;
uniform sampler2D uNoise;
${WET_GLSL}
${GROUND}
varying vec3 vWorld;
varying float vLevel;
varying vec3 vNormal;

uniform float uStrain;
uniform float uBreak;
// the fight over the village: it shivers while it hangs on, and a ring runs out when it lets go
float fight(vec2 xz) {
  vec2 v = xz - vec2(-40.0, 598.0);
  float d = length(v);
  float shiver = uStrain * sin(xz.x * 1.25 + uTime * 17.0) * sin(xz.y * 1.05 - uTime * 14.0) * 0.34 * exp(-d * d / 1100.0);
  float ring = exp(-pow((d - uBreak * 24.0) / 3.2, 2.0)) * max(0.0, 1.0 - uBreak / 2.6) * 1.9;
  return shiver + ring * step(0.0, 2.6 - uBreak);
}

float surface(vec2 xz, float amp) {
  float swell = sin(dot(xz, vec2(0.11, 0.21)) - uTime * 1.3) * 0.55 + sin(dot(xz, vec2(-0.29, 0.13)) - uTime * 1.9) * 0.3
    + sin(dot(xz, vec2(0.05, -0.08)) + uTime * 0.7) * 0.6;
  // the hill under the moon boils
  float l = moonLevel(xz);
  float boil = smoothstep(0.8, ${SEA.heap.toFixed(1)}, l);
  float churn = (textureLod(uNoise, xz * 0.011 + vec2(uTime * 0.035, -uTime * 0.02), 0.0).g - 0.5) * boil * (2.2 + uMoonW.z * 0.07);
  return l + swell * amp + churn + fight(xz);
}

void main() {
  vec2 xz = position.xz;
  float depth = moonLevel(xz) - groundAt(xz);
  float amp = clamp(depth * 0.12, 0.0, 0.2 + min(uMoonW.z, 30.0) * 0.008);
  float h = surface(xz, amp);
  const float e = 1.6;
  vNormal = normalize(vec3(h - surface(xz + vec2(e, 0.0), amp), e, h - surface(xz + vec2(0.0, e), amp)));
  vLevel = moonLevel(xz);
  vWorld = vec3(xz.x, h, xz.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

const frag = (lookGlsl: string) => /* glsl */ `
uniform sampler2D uNoise;
uniform float uFlow;
uniform float uFar;
uniform float uSwell;
uniform float uStrain;
uniform float uBreak;
uniform vec4 uBoxes[${BOX_N}];
uniform float uBoxTops[${BOX_N}];
${lookGlsl}
${SKY_GLSL}
${WET_GLSL}
${LAMP_GLSL}
${GROUND}
varying vec3 vWorld;
varying float vLevel;
varying vec3 vNormal;

void main() {
  vec2 xz = vWorld.xz;
  float ground = groundAt(xz);
  float depth = vWorld.y - ground;
  if (depth < 0.012) discard;
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 away = xz - uMoonW.xy;
  float r = length(away);
  vec2 dir = away / max(r, 0.001);
  float speed = uMoonW.z;
  float run = smoothstep(1.5, 22.0, speed);
  float far = smoothstep(60.0, 380.0, dist);

  // ripples: two crossing sets, and one that runs toward the moon
  vec2 w1 = texture2D(uNoise, xz * 0.034 + vec2(uTime * 0.016, uTime * 0.011)).ga - 0.5;
#ifdef MOON_LOW
  vec2 w2 = w1.yx;
#else
  vec2 w2 = texture2D(uNoise, xz * 0.089 + vec2(-uTime * 0.021, uTime * 0.027)).ag - 0.5;
#endif
  vec2 w3 = texture2D(uNoise, (xz + dir * uFlow) * 0.055).ga - 0.5;
  vec2 sl = (w1 * 0.55 + w2 * 0.45 + w3 * (0.15 + run * 0.7)) * mix(0.55, 0.16, far);
  vec3 n = normalize(vNormal + vec3(sl.x, 0.0, sl.y));

  float heapK = smoothstep(0.4, ${SEA.heap.toFixed(1)}, vLevel);
  float deepK = smoothstep(0.0, 5.0, depth);
  vec3 col = mix(vec3(0.016, 0.095, 0.105), vec3(0.0022, 0.0150, 0.0310), deepK);
  // moonlight through the hill of water
  float thin = pow(1.0 - clamp(dot(vNormal, V), 0.0, 1.0), 1.5);
#ifdef MOON_LOW
  col += vec3(0.012, 0.150, 0.160) * heapK * (0.35 + 0.8 * thin);
#else
  col += vec3(0.012, 0.150, 0.160) * heapK * (0.35 + 0.8 * thin) * (0.7 + 0.6 * texture2D(uNoise, xz * 0.02 - dir * uFlow * 0.01).g);
#endif

  vec3 md = normalize(uMoonPos - vWorld);
  vec3 R = reflect(-V, n);
  if (R.y < 0.02) R.y = 0.02;
  R = normalize(R);
  float fr = 0.025 + 0.975 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 4.0);
  col = mix(col, nightSky(R, md), clamp(fr, 0.0, 0.9));

  // the moon's road: the disc broken up by the ripples, and sparks on top of it
  float s = dot(R, md);
  float road = smoothstep(0.962, 0.999, s);
#ifdef MOON_LOW
  float sparkN = texture2D(uNoise, xz * 0.21 + vec2(uTime * 0.04, -uTime * 0.03)).b;
  sparkN *= sparkN;
#else
  float sparkN = texture2D(uNoise, xz * 0.21 + vec2(uTime * 0.04, -uTime * 0.03)).b * texture2D(uNoise, xz * 0.17 - vec2(uTime * 0.03, uTime * 0.035)).b;
#endif
  float spark = smoothstep(0.36, 0.55, sparkN) * smoothstep(0.86, 0.985, s);
  col += SILVER * (road * road * 0.30 + spark * 1.7 * (1.0 - far * 0.4));
  // out past the village: long swells catching the light, and the odd spark, so the open sea is not one flat slab
  float open = smoothstep(30.0, 90.0, dist) * deepK;
#ifndef MOON_LOW
  float band = texture2D(uNoise, vec2(xz.x * 0.0045, xz.y * 0.021 - uTime * 0.012) + w1 * 0.05).g;
  col += vec3(0.020, 0.040, 0.072) * smoothstep(0.52, 0.72, band) * open;
  col *= 1.0 - 0.30 * smoothstep(0.50, 0.30, band) * open;
#endif
  col += SILVER * smoothstep(0.50, 0.66, sparkN) * open * (0.25 + 0.35 * s * s);

#ifndef MOON_LOW
  // village lamps on the water
  for (int i = 0; i < ${LAMP_N}; i++) {
    if (uLamps[i].w < 0.01) continue;
    vec3 l = uLamps[i].xyz - vWorld;
    float a = max(dot(R, normalize(l)), 0.0);
    col += LAMP_COL * uLamps[i].w * (pow(a, 260.0) * 1.3 + pow(a, 40.0) * 0.10) / (1.0 + length(l) * 0.04);
  }

#endif
  // foam where the sea meets anything
  float lace = texture2D(uNoise, (xz + dir * uFlow * 0.8) * 0.085 + w1 * 0.05).r;
#ifdef MOON_LOW
  float lace2 = lace;
  float ragged = clamp(w1.x * 1.6 + 0.5, 0.0, 1.0);
#else
  float lace2 = texture2D(uNoise, (xz + dir * uFlow) * 0.031 - vec2(uTime * 0.008)).r;
  float ragged = texture2D(uNoise, xz * 0.06 + vec2(uTime * 0.03, 0.0)).a;
#endif
  // still shallows left behind lie dark; only moving water breaks white (else a drained flat looks like snow)
  float edgeW = 0.16 + run * 1.45;
  float edge = 1.0 - smoothstep(0.0, edgeW * (0.45 + ragged * 1.1), depth);
  float foam = edge * smoothstep(0.55, 1.0, lace + edge * 0.55);
  float lap = smoothstep(0.86, 0.98, sin(depth * 7.0 - uTime * 2.2 + ragged * 7.0)) * (1.0 - smoothstep(0.15, 0.85, depth));
  foam = max(foam, lap * (0.28 + run * 0.4));
  // streaks: the water running after the moon
  float ang = atan(dir.y, dir.x) / 6.2831853;
  float streak = texture2D(uNoise, vec2(ang * 26.0, (r + uFlow * 1.4) * 0.0105)).g;
#ifdef MOON_LOW
  float streak2 = streak;
#else
  float streak2 = texture2D(uNoise, vec2(ang * 57.0, (r + uFlow * 1.9) * 0.021)).a;
#endif
  float run2 = run * (1.0 - smoothstep(130.0, 250.0, r)) * smoothstep(8.0, 34.0, r);
  float st = smoothstep(0.56, 0.78, streak * 0.55 + streak2 * 0.45) * run2;
  foam = max(foam, st * smoothstep(0.1, 0.7, lace + lace2 * 0.6) * (0.55 + 0.45 * (1.0 - deepK)));
  // the crown of the hill
  float crown = smoothstep(0.42, 1.0, heapK) * (0.25 + 0.75 * run);
  foam = max(foam, crown * smoothstep(0.55, 1.05, lace2 + lace * 0.5 + crown * 0.12));
#ifndef MOON_LOW
  // round the walls that stand in it
  for (int i = 0; i < ${BOX_N}; i++) {
    vec4 b = uBoxes[i];
    if (b.z <= 0.0) continue;
    vec2 q = abs(xz - b.xy) - b.zw;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    if (d > 2.2) continue;
    float shows = 1.0 - smoothstep(uBoxTops[i] - 0.3, uBoxTops[i] + 1.4, vWorld.y);
    float ring = (1.0 - smoothstep(0.0, 0.55 + ragged * 1.2 + run, d)) * shows;
    foam = max(foam, ring * smoothstep(0.35, 0.95, lace + ring * 0.5));
  }
#endif
  // boiling where it hangs on; the white ring when it gives
  if (uStrain > 0.0 || uBreak < 2.6) {
    float dv = length(xz - vec2(-40.0, 598.0));
    float boil = texture2D(uNoise, xz * 0.13 + vec2(uTime * 0.23, -uTime * 0.17)).b * texture2D(uNoise, xz * 0.09 - vec2(uTime * 0.19, uTime * 0.21)).a;
    foam = max(foam, uStrain * smoothstep(0.34 - uStrain * 0.12, 0.46, boil) * exp(-dv * dv / 1300.0) * 1.2);
    float ring = exp(-pow((dv - uBreak * 24.0) / 4.5, 2.0)) * max(0.0, 1.0 - uBreak / 2.6);
    foam = max(foam, ring * smoothstep(0.2, 0.8, lace + ring * 0.6));
  }
  foam = clamp(foam, 0.0, 1.0);
  vec3 foamCol = vec3(0.23, 0.31, 0.44) * (0.75 + 0.5 * max(dot(n, md), 0.0)) + lampLight(vWorld, n) * 0.25 + SILVER * spark * 0.5;
  col = mix(col, foamCol, foam * 0.92);

  float a = mix(0.42, 0.965, smoothstep(0.0, 3.2, depth));
  a = max(a, max(foam, fr));
  a = max(a, smoothstep(3.2, 3.9, depth)); // past this the bed is not drawn at all
  a *= smoothstep(0.012, 0.09, depth) * 0.25 + 0.75;
  float haze = smoothstep(uFar * 0.42, uFar * 0.9, dist);
  vec3 hz = nightSky(normalize(vec3(-V.x, 0.0, -V.z)), normalize(uMoonPos - cameraPosition));
  col = mix(col, hz, haze);
  a = mix(a, 1.0, haze);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface Sea {
  mesh: THREE.Mesh;
  setFar(far: number): void;
  dispose(): void;
}

export function createSea(look: Look, moon: MoonUniforms, heightTex: { value: THREE.Texture }, low: boolean, far: number): Sea {
  const uFar = { value: far };
  const mat = new THREE.ShaderMaterial({
    name: "hm-moonsea",
    vertexShader: VERT,
    fragmentShader: frag(look.glsl),
    transparent: true,
    defines: low ? { MOON_LOW: 1 } : {},
    uniforms: { ...look.uniforms, ...moon, uTHeight: heightTex, uFar },
  });
  let geo = seaGrid(low ? 96 : 144, far);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "sea";
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return {
    mesh,
    setFar(f) {
      uFar.value = f;
      geo.dispose();
      geo = seaGrid(low ? 96 : 144, f);
      mesh.geometry = geo;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
