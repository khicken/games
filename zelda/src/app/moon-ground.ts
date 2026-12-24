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
    vec3 silt = mix(vec3(0.044, 0.036, 0.030), vec3(0.135, 0.108, 0.072), smoothstep(0.34, 0.70, mn.g));
    // ripple marks the tide combed into it
    float rip = sin(dot(xz, vec2(0.45, 1.0)) * 4.3 + mn.a * 11.0);
    silt *= 1.0 + rip * 0.20 * (1.0 - fade) * smoothstep(0.35, 0.6, mn.g);
    float weed = smoothstep(0.56, 0.69, mn.a * 0.55 + mf.g * 0.45);
    silt = mix(silt, mix(vec3(0.016, 0.052, 0.028), vec3(0.070, 0.105, 0.030), mf.b) * (0.6 + 0.9 * mf.a), weed * 0.9);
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
      float pud = smoothstep(0.54, 0.585, pn.g + (pf.a - 0.5) * 0.30) * flat_ * (0.55 + 0.45 * fresh);
#ifdef MOON_LOW
      vec2 rn = (pf.ga - 0.5) * 0.06;
#else
      vec2 rn = (texture2D(uNoise, xz * 0.37 + uTime * 0.013).ga - 0.5) * 0.055 + (texture2D(uNoise, xz * 0.09 - uTime * 0.009).ag - 0.5) * 0.05;
#endif
      vec3 wn = normalize(mix(nL, vec3(rn.x * 0.4, 1.0, rn.y * 0.4), pud) + vec3(rn.x, 0.0, rn.y) * (1.0 - pud) * 3.0 * (1.0 - fade));
      vec3 R = reflect(-V, wn);
      float s = max(dot(R, md), 0.0);
      float fr = pow(1.0 - clamp(dot(wn, V), 0.0, 1.0), 4.0);
      vec3 mirror = nightSky(R, md) * 1.25 + SILVER * (smoothstep(0.978, 0.986, s) * 0.55 + pow(s, 90.0) * 0.30);
      lit *= 1.0 - 0.42 * wet;
      lit += wet * (SILVER * (pow(s, 26.0) * 0.20 + pow(s, 5.0) * 0.030) * (0.5 + pf.b) + nightSky(R, md) * (0.10 + fr * 0.75) * (0.35 + 0.65 * fresh));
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
      lit += vec3(0.16, 0.22, 0.33) * smoothstep(0.55, 0.95, lace) * scum * wet * 0.85;
    }
    lit += col * lampLight(vWorld, nL) * 3.2;
    vec2 pm = xz - uMoonPos.xz;
    lit += col * SILVER * (exp(-dot(pm, pm) / 7000.0) * 0.28 + uSwell * 0.30) * max(dot(nL, md), 0.0);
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
  swap("void main() {", `${HEAD}\nvoid main() {`);
  swap("float wd = max(-vWorld.y, lakeD);", "float wd = max(moonLevel(xz) - vWorld.y, lakeD);");
  swap("col *= mix(0.58, 1.0, ao);", `${BED}\n  col *= mix(0.58, 1.0, ao);`);
  swap("lit = hmFogP(lit, vWorld);", `${WET}\n  lit = hmFogP(lit, vWorld);`);
  found.fragmentShader = src;
  if (low) found.defines = { ...found.defines, MOON_LOW: 1 };
  Object.assign(found.uniforms, moon);
  found.needsUpdate = true;
  return found;
}
