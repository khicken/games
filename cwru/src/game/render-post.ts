// Post: HDR scene target (MSAA, with a resolved depth texture) -> optional ambient occlusion from depth ->
// optional bloom -> one grade pass (AO, ACES, split-tone warm/cool, saturation, gentle contrast, vignette, sRGB).
// Presets without post render straight to the canvas with ACES only.
//
// AO is screen-space obscurance from the depth buffer alone (no extra scene pass, so no extra draw calls): view
// positions and normals are rebuilt from depth, a rotated spiral of taps measures how much nearby geometry hides
// the hemisphere, then a depth-aware 4x4 blur removes the noise. It darkens where walls meet the ground, under
// eaves, benches and tree crowns, and in window reveals: the contact shading a real photo always has.

import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export interface PostOpts {
  msaa: number;
  bloom: boolean;
  /** Ambient occlusion taps (0 = off). Runs at half resolution. */
  ao: number;
  /** Cheaper buffers for laptops: a packed 11-11-10 HDR target (half the memory traffic) and quarter-size bloom. */
  lean?: boolean;
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Shared helpers: view-space position from the depth texture.
const DEPTH_GLSL = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uProjInv;
uniform vec4 uProj; // proj[0][0], proj[1][1], near, far
vec3 viewPos(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  vec4 p = uProjInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
`;

const AO_FRAG = /* glsl */ `
${DEPTH_GLSL}
uniform vec2 uTexel; // 1 / full-res size
uniform float uRadius, uIntensity, uFar;
varying vec2 vUv;
#ifndef TAPS
#define TAPS 12
#endif
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  // work at the full-res texel centre under this half-res pixel: nearest depth taps between texels flip the
  // one-sided normal from column to column and stripe grazing walls
  vec2 uv = (floor(vUv / uTexel) + 0.5) * uTexel;
  float d = texture2D(tDepth, uv).x;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewPos(uv);
  float dist = -p.z;
  if (dist > uFar) { gl_FragColor = vec4(1.0); return; }
  // normal from the smaller of the two one-sided differences (keeps silhouettes clean)
  vec3 pr = viewPos(uv + vec2(uTexel.x, 0.0)), pl = viewPos(uv - vec2(uTexel.x, 0.0));
  vec3 pu = viewPos(uv + vec2(0.0, uTexel.y)), pd = viewPos(uv - vec2(0.0, uTexel.y));
  vec3 dx = abs(pr.z - p.z) < abs(p.z - pl.z) ? pr - p : p - pl;
  vec3 dy = abs(pu.z - p.z) < abs(p.z - pd.z) ? pu - p : p - pd;
  vec3 n = normalize(cross(dx, dy));
  // world radius -> uv radius (capped so close-ups do not sample the whole screen)
  float rUv = min(uRadius * uProj.y * 0.5 / dist, 0.12);
  float ang = ign(gl_FragCoord.xy) * 6.2831853;
  float occ = 0.0;
  float r2 = uRadius * uRadius;
  for (int i = 0; i < TAPS; i++) {
    float t = (float(i) + 0.5) / float(TAPS);
    float a = ang + float(i) * 2.3999632; // golden angle spiral
    vec2 o = vec2(cos(a), sin(a)) * t * rUv;
    o.x *= uProj.x / uProj.y; // keep the disc round on screen (uv x spans the wider side)
    vec3 q = viewPos(uv + o);
    vec3 v = q - p;
    float vv = dot(v, v);
    float vn = dot(v, n);
    float f = max(r2 - vv, 0.0) / r2;
    occ += f * max(vn - 0.004 * dist - 0.02, 0.0) / (vv + 0.05 * r2);
  }
  float ao = clamp(1.0 - uIntensity * uRadius * occ / float(TAPS), 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(uFar * 0.6, uFar, dist));
  gl_FragColor = vec4(ao, ao, ao, 1.0);
}`;

// Depth-aware 4x4 blur of the half-res AO.
const BLUR_FRAG = /* glsl */ `
${DEPTH_GLSL}
uniform sampler2D tAO;
uniform vec2 uAoTexel;
varying vec2 vUv;
float lin(vec2 uv) { return -viewPos(uv).z; }
void main() {
  float z0 = lin(vUv);
  float s = 0.0, w = 0.0;
  for (int x = -2; x < 2; x++)
    for (int y = -2; y < 2; y++) {
      vec2 uv = vUv + (vec2(float(x), float(y)) + 0.5) * uAoTexel;
      float k = 1.0 / (1.0 + abs(lin(uv) - z0) * 8.0 / max(z0 * 0.05, 0.1));
      s += texture2D(tAO, uv).r * k;
      w += k;
    }
  float ao = s / max(w, 1e-4);
  gl_FragColor = vec4(ao, ao, ao, 1.0);
}`;

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tAO: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
    uBloom: { value: 0 },
    uAO: { value: 0 }, // AO strength (0 = off)
    uExposure: { value: 1 },
    uSat: { value: 1.12 },
    uWarm: { value: new THREE.Color(1.04, 1.0, 0.93) }, // highlight tint
    uCool: { value: new THREE.Color(0.9, 0.97, 1.08) }, // shadow tint
    uContrast: { value: 1.06 },
    uVignette: { value: 0.22 },
    uLift: { value: 0.012 },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse, tAO, tBloom;
uniform float uBloom, uAO, uExposure, uSat, uContrast, uVignette, uLift;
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
  vec3 hdr = texture2D(tDiffuse, vUv).rgb;
  if (uAO > 0.0) {
    // occlusion darkens reflected light, not light sources: lit windows and lamps keep their glow
    float ao = texture2D(tAO, vUv).r;
    float hot = smoothstep(1.2, 3.0, dot(hdr, vec3(0.2126, 0.7152, 0.0722)));
    hdr *= mix(1.0, ao, uAO * (1.0 - hot));
  }
  if (uBloom > 0.0) hdr += texture2D(tBloom, vUv).rgb;
  vec3 c = gradeAces(hdr);
  c = gradeSRGB(c);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  // split tone: cool shadows, warm highlights
  c *= mix(uCool, uWarm, smoothstep(0.15, 0.75, l));
  // saturation and a soft S-curve around mid grey
  l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  // an S-curve that keeps black and white where they are (a straight gain crushed the dark end to nothing at night)
  c += (uContrast - 1.0) * 4.0 * c * (1.0 - c) * (c - 0.5);
  c += uLift * (1.0 - c);
  // vignette
  vec2 d = vUv - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
  // half a step of noise: the long dark gradients of a night sky band without it
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
};

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, o: PostOpts) {
  const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: o.lean ? THREE.UnsignedInt101111Type : THREE.HalfFloatType, format: o.lean ? THREE.RGBFormat : THREE.RGBAFormat, samples: o.msaa, depthTexture: depth });
  rt.texture.name = "post.scene";
  const aoOn = o.ao > 0;
  const aoRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const aoRT2 = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const projInv = { value: new THREE.Matrix4() }, proj = { value: new THREE.Vector4() };
  const aoMat = new THREE.ShaderMaterial({
    defines: { TAPS: Math.max(4, o.ao) },
    uniforms: { tDepth: { value: depth }, uProjInv: projInv, uProj: proj, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1.8 }, uIntensity: { value: 1.2 }, uFar: { value: 220 } },
    vertexShader: VERT,
    fragmentShader: AO_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tDepth: { value: depth }, uProjInv: projInv, uProj: proj, tAO: { value: aoRT.texture }, uAoTexel: { value: new THREE.Vector2() } },
    vertexShader: VERT,
    fragmentShader: BLUR_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const grade = new THREE.ShaderMaterial({ uniforms: GradeShader.uniforms, vertexShader: VERT, fragmentShader: GradeShader.fragmentShader, depthTest: false, depthWrite: false });
  // fresh uniform objects per instance (GradeShader.uniforms is a template)
  grade.uniforms = THREE.UniformsUtils.clone(GradeShader.uniforms);
  const u = grade.uniforms as unknown as typeof GradeShader.uniforms;
  u.tDiffuse.value = rt.texture;
  u.tAO.value = aoRT2.texture;
  u.uAO.value = aoOn ? 1 : 0;
  const quad = new FullScreenQuad(grade);
  // Bloom reads a half-res copy of the scene (its last step adds back into its input, and drawing into the MSAA
  // scene target again after it was resolved is undefined); the grade pass adds the bloom texture itself.
  let bloom: UnrealBloomPass | null = null;
  let bloomIn: THREE.WebGLRenderTarget | null = null;
  const copyMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: rt.texture } },
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }`,
    depthTest: false,
    depthWrite: false,
  });
  if (o.bloom) {
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 0.92);
    bloom.blendMaterial.colorWrite = false; // skip its add-back: the grade pass adds tBloom
    bloomIn = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    u.tBloom.value = bloom.renderTargetsHorizontal[0].texture;
    u.uBloom.value = 1;
  }

  return {
    bloom,
    u,
    /** AO strength 0..1 (render.ts eases it with the light: soft under overcast, gone at night). */
    setAO(v: number) {
      u.uAO.value = aoOn ? v : 0;
    },
    setSize(w: number, h: number, pr: number) {
      const W = Math.max(1, Math.floor(w * pr)), H = Math.max(1, Math.floor(h * pr));
      rt.setSize(W, H);
      const aw = Math.max(1, W >> 1), ah = Math.max(1, H >> 1);
      aoRT.setSize(aw, ah);
      aoRT2.setSize(aw, ah);
      aoMat.uniforms.uTexel.value.set(1 / W, 1 / H);
      blurMat.uniforms.uAoTexel.value.set(1 / aw, 1 / ah);
      if (o.lean) bloom?.setSize(aw, ah);
      else bloom?.setSize(W, H);
      bloomIn?.setSize(aw, ah);
    },
    render(dt: number, warm?: boolean) {
      renderer.setRenderTarget(rt);
      if (warm) renderer.compile(scene, camera);
      renderer.render(scene, camera);
      if (aoOn && u.uAO.value > 0.001) {
        projInv.value.copy(camera.projectionMatrixInverse);
        const e = camera.projectionMatrix.elements;
        proj.value.set(e[0], e[5], camera.near, camera.far);
        quad.material = aoMat;
        renderer.setRenderTarget(aoRT);
        quad.render(renderer);
        quad.material = blurMat;
        renderer.setRenderTarget(aoRT2);
        quad.render(renderer);
      }
      if (bloom && bloomIn) {
        quad.material = copyMat;
        renderer.setRenderTarget(bloomIn);
        quad.render(renderer);
        bloom.render(renderer, rt, bloomIn, dt, false);
      }
      quad.material = grade;
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
    dispose() {
      bloom?.dispose();
      bloomIn?.dispose();
      copyMat.dispose();
      grade.dispose();
      aoMat.dispose();
      blurMat.dispose();
      quad.dispose();
      rt.dispose();
      depth.dispose();
      aoRT.dispose();
      aoRT2.dispose();
    },
  };
}
export type Post = ReturnType<typeof createPost>;
