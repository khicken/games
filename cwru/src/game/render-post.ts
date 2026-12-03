// Post: HDR scene target (MSAA) -> optional bloom -> one grade pass (ACES, split-tone warm/cool, saturation,
// gentle contrast, vignette, sRGB). Presets without post render straight to the canvas with ACES only.

import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export interface PostOpts {
  msaa: number;
  bloom: boolean;
}

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 1 },
    uSat: { value: 1.12 },
    uWarm: { value: new THREE.Color(1.04, 1.0, 0.93) }, // highlight tint
    uCool: { value: new THREE.Color(0.9, 0.97, 1.08) }, // shadow tint
    uContrast: { value: 1.06 },
    uVignette: { value: 0.22 },
    uLift: { value: 0.012 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uExposure, uSat, uContrast, uVignette, uLift;
uniform vec3 uWarm, uCool;
varying vec2 vUv;
// ACES fit (same curve three uses for ACESFilmicToneMapping)
vec3 gradeRRT(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 gradeAces(vec3 c) {
  const mat3 ACESInputMat = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 ACESOutputMat = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c *= uExposure / 0.6;
  c = ACESInputMat * c;
  c = gradeRRT(c);
  c = ACESOutputMat * c;
  return clamp(c, 0.0, 1.0);
}
vec3 gradeSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
void main() {
  vec3 c = gradeAces(texture2D(tDiffuse, vUv).rgb);
  c = gradeSRGB(c);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  // split tone: cool shadows, warm highlights (painterly look)
  c *= mix(uCool, uWarm, smoothstep(0.15, 0.75, l));
  // saturation and a soft S-curve around mid grey
  l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;
  c += uLift * (1.0 - c);
  // vignette
  vec2 d = vUv - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
};

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, o: PostOpts) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: o.msaa });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let bloom: UnrealBloomPass | null = null;
  if (o.bloom) {
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 0.92);
    composer.addPass(bloom);
  }
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  const u = grade.uniforms as unknown as typeof GradeShader.uniforms;
  return {
    composer,
    bloom,
    u,
    setSize(w: number, h: number, pr: number) {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
    },
    render(dt: number) {
      composer.render(dt);
    },
    dispose() {
      bloom?.dispose();
      grade.dispose();
      composer.dispose();
      rt.dispose();
    },
  };
}
export type Post = ReturnType<typeof createPost>;
