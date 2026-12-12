// Shared environment uniforms. render.ts writes them every frame; world, trees, props (and buildings, if
// it wants) read them in their shaders, so snow cover, night glow and water ripples need no wiring in game.ts.
// Use the uniform objects directly in ShaderMaterial / onBeforeCompile: `shader.uniforms.uSnow = ENV.snow`.

import * as THREE from "three";

export const ENV = {
  time: { value: 0 }, // seconds since start, for water / particle animation
  snow: { value: 0 }, // 0..1 snow cover on the ground, roofs and trees (eases in and out with weather)
  night: { value: 0 }, // 0 day .. 1 full night: lamp heads, window glow
  wet: { value: 0 }, // 0..1 rain wetness (darker, glossier ground)
  sunDir: { value: new THREE.Vector3(0, 1, 0) }, // unit vector toward the sun (or moon at night)
  fogColor: { value: new THREE.Color(0xb0c4d8) },
  camPos: { value: new THREE.Vector3() }, // camera position (grass fade, snow glints)
  reflect: { value: 0 }, // 1 = planar water reflections (high/ultra quality), 0 = sky-only env reflections
  low: false, // quality low: plain window glass
  hours: 12, // 0..24, the sky's clock (which windows are lit)
  haze: { value: 0 }, // 0 clear .. 1 thick weather haze (eases with weather): distant skyline visibility
};

// The date and the seasons live in season.ts.
export { currentSeason, type Season } from "./season";

/**
 * Marker light columns (quests, races): bright in the middle and soft at the sides, like a shaft of light rather than
 * a painted tube, and dimmer at night, when nothing else is that bright. For an additive MeshBasicMaterial.
 */
export function softBeam<T extends THREE.MeshBasicMaterial>(mat: T): T {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = ENV.night;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBeamN;\nvarying vec3 vBeamV;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n  vBeamN = normalMatrix * vec3(position.x, 0.0, position.z);\n  vBeamV = -mvPosition.xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNight;\nvarying vec3 vBeamN;\nvarying vec3 vBeamV;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  float bf = abs(dot(normalize(vBeamN), normalize(vBeamV)));\n  diffuseColor.a *= bf * bf * mix(0.65, 0.2, uNight);");
  };
  mat.customProgramCacheKey = () => "soft-beam";
  return mat;
}

/** GLSL: value noise for weathering (buildings, paths). */
export const NOISE_GLSL = /* glsl */ `
float facHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float facNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(facHash(i), facHash(i + vec2(1.0, 0.0)), f.x), mix(facHash(i + vec2(0.0, 1.0)), facHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

/**
 * GLSL for wet paving (rain, and the hours after it): darker and glossier, with puddles that mirror the sky, and the
 * lamps' reflections drawn as streaks toward the camera. A lamp of height h seen in wet ground from an eye at height
 * e shows at the point (e / (e + h)) of the way from the eye to the lamp, so each pixel reads the lamp light map at
 * eye + (pixel - eye) * (e + h) / e: no extra pass or light. Needs uWet, facNoise (NOISE_GLSL) and a world position.
 * WET_ROUGH goes after roughnessmap_fragment, WET_EMIT after emissivemap_fragment; wp is the world position.
 */
export const WET_ROUGH = (wp: string) => /* glsl */ `
  float wPud = uWet * smoothstep(0.6, 0.7, facNoise(${wp}.xz * 0.21) * 0.75 + facNoise(${wp}.xz * 1.3 + 5.0) * 0.25);
  roughnessFactor = mix(roughnessFactor, 0.22, uWet);
  roughnessFactor = mix(roughnessFactor, 0.03, wPud);
  diffuseColor.rgb *= mix(1.0, 0.7, uWet) * mix(1.0, 0.65, wPud);
`;
export const WET_EMIT = (wp: string) => /* glsl */ `
#ifdef STANDARD
  if (uWet > 0.01 && uLampK.x > 0.001) {
    float eh = max(cameraPosition.y - ${wp}.y, 0.6);
    vec2 toP = ${wp}.xz - cameraPosition.xz;
    // four heights: a glossy surface smears each lamp into a streak running toward the eye
    vec3 wl = vec3(0.0);
    for (int i = 0; i < 7; i++) {
      float hh = 2.6 * pow(1.25, float(i)); // taps close enough that one lamp gives one unbroken streak
      vec3 e = lampE(cameraPosition.xz + toP * (eh + hh) / eh);
      e *= e;
      e *= e; // only the lamp's own spot: the reflection is of the lamp head, not of the pool it lights
      wl += vec3(1.0, 0.62, 0.3) * e.r * (i < 6 ? 1.0 : 0.3) + vec3(1.0, 0.8, 0.55) * e.g * (i > 2 ? 1.0 : 0.3);
    }
    float graze = 1.0 - abs(normalize(cameraPosition - ${wp}).y);
    float k = uWet * (0.2 + 0.8 * wPud / max(uWet, 0.01)) * (0.3 + 0.7 * graze * graze) * uLampK.x;
    totalEmissiveRadiance += wl * 7.0 * k;
  }
#endif
`;

/** GLSL snippet: snow factor for a world-space normal (call in fragment). Needs `uniform float uSnow;` */
export const SNOW_GLSL = /* glsl */ `
float snowAmount(vec3 wn, vec3 wp) {
  float up = smoothstep(0.35, 0.85, wn.y);
  float n = fract(sin(dot(floor(wp.xz * 1.7), vec2(12.9898, 78.233))) * 43758.5453);
  return clamp(uSnow * up * (0.82 + 0.18 * n) * 1.15, 0.0, 1.0);
}
`;

/**
 * Patch a MeshStandardMaterial so upward-facing surfaces whiten with ENV.snow. `strength` scales coverage
 * (e.g. 0.6 for paths that get shovelled). Returns the material for chaining.
 */
export function addSnow<T extends THREE.MeshStandardMaterial>(mat: T, strength = 1, key = "snow"): T {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    prev?.call(mat, shader, r);
    shader.uniforms.uSnow = ENV.snow;
    shader.uniforms.uSnowK = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSnowWN;\nvarying vec3 vSnowWP;")
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
#ifdef USE_INSTANCING
  vSnowWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
  vSnowWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vSnowWN = normalize(mat3(modelMatrix) * objectNormal);
  vSnowWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uSnow;\nuniform float uSnowK;\nvarying vec3 vSnowWN;\nvarying vec3 vSnowWP;\n" + SNOW_GLSL)
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
  float sAmt = snowAmount(normalize(vSnowWN), vSnowWP) * uSnowK;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.83, 0.88), sAmt); // linear albedo of fresh snow (~0.8)
  roughnessFactor = mix(roughnessFactor, 0.85, sAmt);`,
      );
  };
  mat.customProgramCacheKey = () => key + strength;
  return mat;
}
