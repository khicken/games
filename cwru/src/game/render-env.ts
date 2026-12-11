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

export type Season = "spring" | "summer" | "fall" | "winter";

/** Season for trees and lawns: the real Cleveland calendar, or ?season=summer|fall|winter|spring to preview. */
export function currentSeason(): Season {
  try {
    const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("season") : null;
    if (q === "spring" || q === "summer" || q === "fall" || q === "winter") return q;
  } catch {
    // ignore
  }
  const d = new Date(), m = d.getMonth(), day = d.getDate();
  if (m === 11 || m <= 2) return "winter"; // Dec..Mar: bare trees
  if (m === 3 || (m === 4 && day < 10)) return "spring";
  if (m <= 8 || (m === 9 && day < 8)) return "summer";
  return "fall"; // Oct..Nov: color
}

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
