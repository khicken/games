import * as THREE from "three";
import { LAMP_GLSL, SKY_GLSL, WET_GLSL, type MoonUniforms } from "./moon-glsl";

// Moon prototype: the ground that the sea leaves behind. Patched into the terrain's shader at run time, so the game's
// own terrain code is untouched. Silt, weed beds and ripple marks below the old waterline; then wet mud that mirrors
// the moon, puddles, foam scum at the tide line, lamp light, and the pool of light under the moon.

const HEAD = /* glsl */ `
uniform sampler2D uNoise;
uniform float uSwell;
${SKY_GLSL}
${WET_GLSL}
${LAMP_GLSL}
`;

const BED = /* glsl */ `
  float drowned = smoothstep(0.55, -0.7, vWorld.y + (big.a - 0.5) * 0.6);
  if (drowned > 0.0) {
    vec4 mn = texture2D(uNoise, xz * 0.031);
#ifdef MOON_LOW
    vec4 mf = mn.abgr;
#else
    vec4 mf = texture2D(uNoise, xz * 0.19 + 0.21);
#endif
    vec3 silt = mix(vec3(0.026, 0.019, 0.015), vec3(0.120, 0.084, 0.046), smoothstep(0.36, 0.68, mn.g));
    // ripple marks the tide combed into it
    float rip = sin(dot(xz, vec2(0.45, 1.0)) * 4.3 + mn.a * 11.0);
    silt *= 1.0 + rip * 0.20 * (1.0 - fade) * smoothstep(0.35, 0.6, mn.g);
    float weed = smoothstep(0.51, 0.62, mn.a * 0.55 + mf.g * 0.45);
    silt = mix(silt, mix(vec3(0.004, 0.030, 0.014), vec3(0.052, 0.095, 0.012), mf.b) * (0.5 + 1.1 * mf.a), weed * 0.95);
#ifndef MOON_LOW
    float shell = smoothstep(0.80, 0.93, texture2D(uNoise, xz * 0.73).b) * smoothstep(0.55, 0.7, mf.a);
    silt += shell * 0.17;
#endif
    silt *= 0.8 + 0.45 * mf.b;
    col = mix(col, silt, drowned * (1.0 - rock * 0.55));
  }
  col *= 0.74 + 0.10 * big.g;
  // dry sand under a moon is grey silver, not snow
  col *= mix(vec3(1.0), vec3(0.50, 0.53, 0.60) * (0.8 + 0.5 * det.b), sa.r * (1.0 - drowned));
`;

// The same wet ground on the low preset, with one noise read and no powers of the sky.
const WET_LOW = /* glsl */ `
  {
    float level = moonLevel(xz);
    float y = vWorld.y;
    if (y > level - 0.25) {
      float peak = wetPeak(xz);
      float wet = (1.0 - smoothstep(peak - 0.2, peak + 0.35, y)) * smoothstep(level - 0.25, level + 0.05, y);
      if (wet > 0.01) {
        vec4 pn = texture2D(uNoise, xz * 0.031 + 0.4);
        float pud = smoothstep(0.50, 0.54, pn.g + (pn.b - 0.5) * 0.3) * smoothstep(0.86, 0.97, n.y);
        vec3 md = normalize(uMoonPos - vWorld);
        vec3 R = reflect(-V, mix(nL, vec3(0.0, 1.0, 0.0), pud));
        R.xz += (pn.ga - 0.5) * 0.09 * (1.0 - pud * 0.7);
        float s = max(dot(normalize(R), md), 0.0);
        float s8 = s * s; s8 *= s8; s8 *= s8;
        float s32 = s8 * s8; s32 *= s32;
        lit *= 1.0 - 0.56 * wet;
        lit = mix(lit, vec3(0.022, 0.046, 0.100) + SILVER * (s32 * s32 * 0.34 + s8 * 0.025), wet * pud * 0.78);
        vec2 a = normalize(R.xz), b = normalize(md.xz);
        float road = max(dot(a, b), 0.0);
        road *= road; road *= road; road *= road; road *= road; road *= road; road *= road;
        lit += SILVER * wet * (s32 * 0.11 + road * (0.02 + pud * 0.14 + smoothstep(0.66, 0.82, det.b) * 0.34 * (1.0 - fade)) * smoothstep(-0.02, 0.08, R.y) * (1.0 - smoothstep(0.16, 0.55, R.y - md.y)));
      }
    }
    lit -= SILVER * max(lit.b - 0.17, 0.0) * 0.55;
    lit += col * lampLight(vWorld, nL) * 3.2;
    lit += col * SILVER * uSwell * 0.30 * max(nL.y, 0.0);
  }
`;

const WET = /* glsl */ `
  {
    float level = moonLevel(xz);
    float peak = wetPeak(xz);
    float y = vWorld.y;
    float wet = (1.0 - smoothstep(peak - 0.2, peak + 0.35, y)) * smoothstep(level - 0.25, level + 0.05, y);
    float fresh = clamp((peak - max(y, level)) * 0.45, 0.0, 1.0);
    vec3 md = normalize(uMoonPos - vWorld);
    if (wet > 0.01) {
      vec4 pn = texture2D(uNoise, xz * 0.023);
      vec4 pf = texture2D(uNoise, xz * 0.11 + 0.4);
      float flat_ = smoothstep(0.86, 0.97, n.y);
      float pud = smoothstep(0.515, 0.54, pn.g + (pf.a - 0.5) * 0.34) * flat_ * (0.65 + 0.35 * fresh);
#ifdef MOON_LOW
      vec2 rn = (pf.ga - 0.5) * 0.06;
#else
      vec2 rn = (texture2D(uNoise, xz * 0.37 + uTime * 0.013).ga - 0.5) * 0.055 + (texture2D(uNoise, xz * 0.09 - uTime * 0.009).ag - 0.5) * 0.05;
#endif
      // the mud keeps the combing of the tide, so the light on it breaks into lines
      float comb = cos(dot(xz, vec2(0.45, 1.0)) * 4.3 + pn.a * 11.0) * 0.22 * (1.0 - fade) * smoothstep(0.4, -0.6, y);
      vec3 wn = normalize(mix(nL, vec3(rn.x * 0.4, 1.0, rn.y * 0.4), pud) + vec3(rn.x * 3.0 + comb * 0.42, 0.0, rn.y * 3.0 + comb) * (1.0 - pud) * (1.0 - fade));
      vec3 R = reflect(-V, wn);
      float s = max(dot(R, md), 0.0);
      float fr = pow(1.0 - clamp(dot(wn, V), 0.0, 1.0), 4.0);
      vec3 mirror = nightSky(R, md) * 0.95 + SILVER * (smoothstep(0.984, 0.990, s) * 0.46 + pow(s, 120.0) * 0.12);
      lit *= 1.0 - 0.58 * wet;
      lit += wet * (SILVER * pow(s, 34.0) * 0.12 * (0.5 + pf.b) + nightSky(R, md) * (0.04 + fr * 0.55) * (0.35 + 0.65 * fresh));
      // the moon's road laid over the flats: long, toward it, broken into sparks by everything that sticks up
      float road = pow(max(dot(normalize(R.xz), normalize(md.xz)), 0.0), 60.0) * smoothstep(-0.02, 0.08, R.y) * (1.0 - smoothstep(0.16, 0.55, R.y - md.y));
      float glit = smoothstep(0.60, 0.84, texture2D(uNoise, xz * 0.47).b) * (1.0 - fade * 0.6);
      lit += SILVER * road * wet * (0.022 + pud * 0.18 + glit * 0.40);
      lit = mix(lit, mirror, wet * pud * (0.62 + 0.38 * fr));
#ifndef MOON_LOW
      // the last of it running back down to the sea
      vec2 down = n.xz / max(length(n.xz), 1e-3);
      float across = dot(xz, vec2(-down.y, down.x)), along = dot(xz, down);
      float run = texture2D(uNoise, vec2(across * 0.11 + pf.g * 0.14, along * 0.017 - uTime * 0.11)).a;
      float riv = smoothstep(0.66, 0.71, run) * smoothstep(0.015, 0.06, length(n.xz)) * fresh;
      lit += SILVER * riv * wet * (0.035 + pow(s, 8.0) * 0.25 + texture2D(uNoise, vec2(across * 0.5, along * 0.2 - uTime * 0.9)).b * 0.09);
#endif
#ifndef MOON_LOW
      // lamps lie long and orange on wet ground
      for (int i = 0; i < ${8}; i++) {
        if (uLamps[i].w < 0.01) continue;
        vec3 l = uLamps[i].xyz - vWorld;
        float d2 = dot(l, l);
        float ls = max(dot(R, l * inversesqrt(d2)), 0.0);
        lit += LAMP_COL * uLamps[i].w * (pow(ls, 120.0) * 1.3 + pow(ls, 18.0) * 0.10) * (0.35 + 0.65 * pud) * wet / (1.0 + d2 * 0.004);
      }
#endif
      // scum of foam left along the line the sea has just quit
      float scum = smoothstep(0.02, 0.35, peak - y) * (1.0 - smoothstep(0.35, 1.5, peak - y)) * smoothstep(0.02, 0.4, y - level);
      float lace = texture2D(uNoise, xz * 0.16).r * (0.7 + 0.9 * pf.r);
      lit += vec3(0.16, 0.22, 0.33) * smoothstep(0.62, 0.98, lace) * scum * wet * 0.55;
      // toward the moon all of that piles up into sheets as white as snow: hold the cold light down, leave the lamps
      lit -= SILVER * max(lit.b - 0.17, 0.0) * 0.55;
    }
    lit += col * lampLight(vWorld, nL) * 3.2;
    vec2 pm = xz - uMoonPos.xz;
    lit += col * SILVER * (exp(-dot(pm, pm) / 7000.0) * 0.28 + uSwell * 0.30) * max(dot(nL, md), 0.0);
  }
`;

// Low preset: the game's terrain shader is the dearest thing on screen (biplanar rock, strata, toon light), and at night
// on a drowned sea bed almost none of it shows. So the moon's low preset draws the ground with this instead.
const LOW_MAIN = /* glsl */ `
void main() {
  float level = moonLevel(vWorld.xz);
  if (vWorld.y < level - 4.0) discard; // deep under the sea nothing of the bed shows through
  vec2 xz = vWorld.xz;
  vec4 nt = texture2D(uTNormal, (xz + 640.5) / 1281.0);
  vec3 n = normalize(nt.xyz * 2.0 - 1.0);
  vec2 suv = (xz + 641.0) / 1282.0;
  vec4 sa = texture2D(uTSplatA, suv);
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 1e-4);
  vec4 det = texture2D(uTDetail, xz * 0.15);
  vec4 big = texture2D(uTNoise, xz * 0.0024);
  float fade = smoothstep(50.0, 260.0, dist);
  float rock = max(smoothstep(0.38, 0.62, sa.g + (det.g - 0.5) * 0.55), 1.0 - smoothstep(0.66, 0.79, n.y));
  vec3 col = mix(uCGrass * (0.84 + 0.3 * det.r), uCForest, smoothstep(0.2, 0.8, sa.a));
  col = mix(col, uCDirt * (0.78 + 0.42 * det.a), smoothstep(0.38, 0.62, sa.b));
  col = mix(col, uCSand * (0.86 + 0.26 * det.b), smoothstep(0.38, 0.62, sa.r + (det.b - 0.5) * 0.55));
  col = mix(col, uCRock * (0.6 + 0.8 * det.g), rock);
  vec3 nL = n;
  /*BED*/
  col *= mix(0.58, 1.0, nt.a);
  float band = 0.30 + 0.70 * smoothstep(-0.05, 0.35, dot(nL, uSunDir));
  vec3 ld = uLanternPos - vWorld;
  float att = 1.0 - smoothstep(0.6, 9.0, length(ld));
  vec3 lit = col * ((mix(uHmAmbGnd, uHmAmbSky, nL.y * 0.5 + 0.5) + uSunColor) * band + uLanternColor * att * att);
  /*WET*/
  lit = hmFogP(lit, vWorld);
  lit = mix(lit, uFogColor, smoothstep(uFade * 0.78, uFade * 0.9, dist));
  gl_FragColor = vec4(lit, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Call after createTerrain. Throws if the terrain shader no longer has the lines this hooks into. */
export function patchGround(scene: THREE.Scene, moon: MoonUniforms, low: boolean): THREE.ShaderMaterial {
  let mat: THREE.ShaderMaterial | null = null;
  scene.getObjectByName("terrain")?.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
    if (m?.name === "hm-terrain") mat = m;
  });
  const found = mat as THREE.ShaderMaterial | null;
  if (!found) throw new Error("moon: terrain material not found");
  let src = found.fragmentShader;
  const swap = (anchor: string, next: string) => {
    if (!src.includes(anchor)) throw new Error(`moon: terrain shader line not found: ${anchor}`);
    src = src.replace(anchor, next);
  };
  if (low) {
    const at = src.indexOf("void main() {");
    if (at < 0) throw new Error("moon: terrain shader has no main");
    src = `${src.slice(0, at)}${HEAD}\n${LOW_MAIN.replace("/*BED*/", () => BED).replace("/*WET*/", () => WET_LOW)}`;
  } else {
    // deep under the sea nothing of the bed shows through, so it is not shaded at all
    swap("void main() {", `${HEAD}\nvoid main() {\n  if (vWorld.y < moonLevel(vWorld.xz) - 4.0) discard;`);
    swap("float wd = max(-vWorld.y, lakeD);", "float wd = max(moonLevel(xz) - vWorld.y, lakeD);");
    swap("col *= mix(0.58, 1.0, ao);", `${BED}\n  col *= mix(0.58, 1.0, ao);`);
    swap("lit = hmFogP(lit, vWorld);", `${WET}\n  lit = hmFogP(lit, vWorld);`);
  }
  found.fragmentShader = src;
  if (low) found.defines = { ...found.defines, MOON_LOW: 1 };
  Object.assign(found.uniforms, moon);
  found.needsUpdate = true;
  return found;
}
