import * as THREE from "three";
import { MAX_POINTS, type Sight } from "./view-sight";

// scene (HDR + depth) -> grade (vision, tone map) -> finish (FXAA, tilt-shift, vignette) -> screen
const QUAD_VERT = /* glsl */ `
precision highp float;
attribute vec3 position;
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const MASK_VERT = /* glsl */ `
precision highp float;
attribute vec2 position;
uniform vec3 uArea; // center x, center z, half size
void main() { gl_Position = vec4((position - uArea.xy) / uArea.z, 0.0, 1.0); }`;
const MASK_FRAG = `precision mediump float; void main() { gl_FragColor = vec4(1.0); }`;

const BLUR_FRAG = /* glsl */ `
precision mediump float;
varying highp vec2 vUv;
uniform sampler2D tMask;
uniform vec2 uStep;
void main() {
  float a = texture2D(tMask, vUv).r * 0.227027;
  a += (texture2D(tMask, vUv + uStep * 1.384615).r + texture2D(tMask, vUv - uStep * 1.384615).r) * 0.316216;
  a += (texture2D(tMask, vUv + uStep * 3.230769).r + texture2D(tMask, vUv - uStep * 3.230769).r) * 0.070270;
  gl_FragColor = vec4(a);
}`;

const GRADE_FRAG = /* glsl */ `
precision highp float;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;
uniform sampler2D tScene;
uniform highp sampler2D tDepth;
uniform sampler2D tMask;
uniform mat4 uInv;
uniform vec2 uPx;
uniform vec3 uCam;
uniform vec3 uArea;
uniform float uRadius;
uniform float uOpen; // 1 = no limit
vec3 world(vec2 uv) {
  vec4 p = uInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  if (uOpen < 0.999) {
    vec3 p = world(vUv);
    // The shorter step on each axis stays on the same surface, so the normal is right at outlines.
    vec3 r = world(vUv + vec2(uPx.x, 0.0)) - p, l = p - world(vUv - vec2(uPx.x, 0.0));
    vec3 u = world(vUv + vec2(0.0, uPx.y)) - p, d = p - world(vUv - vec2(0.0, uPx.y));
    vec3 n = cross(dot(r, r) < dot(l, l) ? r : l, dot(u, u) < dot(d, d) ? u : d);
    n /= max(length(n), 1e-9);
    if (dot(n, uCam - p) < 0.0) n = -n;
    // An upright face takes the light of the ground in front of it.
    vec2 q = p.xz + n.xz * 0.32;
    vec2 o = q - uArea.xy;
    float see = texture2D(tMask, o / (2.0 * uArea.z) + 0.5).r;
    see = smoothstep(0.25, 0.85, see) * (1.0 - smoothstep(uRadius - 0.6, uRadius + 0.4, length(o)));
    see = max(see, uOpen);
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // Compress the bright parts, so a lamp in the dark area does not look seen.
    vec3 dark = mix(vec3(lum / (1.0 + lum * 0.8)), c, 0.12) * vec3(0.27, 0.34, 0.50) + vec3(0.004, 0.006, 0.013);
    c = mix(dark, c, see);
  }
  c = ACESFilmicToneMapping(c);
  gl_FragColor = sRGBTransferOETF(vec4(c, 1.0));
}`;

const FINISH_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uPx;
uniform float uTilt; // blur radius in px
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 fxaa(vec2 uv) {
  vec3 m = texture2D(tColor, uv).rgb;
  float nw = luma(texture2D(tColor, uv + vec2(-1.0, 1.0) * uPx).rgb), ne = luma(texture2D(tColor, uv + uPx).rgb);
  float sw = luma(texture2D(tColor, uv - uPx).rgb), se = luma(texture2D(tColor, uv + vec2(1.0, -1.0) * uPx).rgb);
  float lm = luma(m);
  float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.03, hi * 0.1)) return m;
  vec2 dir = vec2((sw + se) - (nw + ne), (nw + sw) - (ne + se));
  float k = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * 0.03125, 0.0078125));
  dir = clamp(dir * k, -8.0, 8.0) * uPx;
  vec3 a = 0.5 * (texture2D(tColor, uv - dir / 6.0).rgb + texture2D(tColor, uv + dir / 6.0).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tColor, uv - dir * 0.5).rgb + texture2D(tColor, uv + dir * 0.5).rgb);
  float lb = luma(b);
  return lb < lo || lb > hi ? a : b;
}
void main() {
  vec3 c;
  float y = abs(vUv.y - 0.47) * 2.0;
  float blur = uTilt * smoothstep(0.62, 1.05, y);
  if (blur > 0.4) {
    c = texture2D(tColor, vUv).rgb;
    float w = 1.0;
    for (int i = 1; i < 20; i++) {
      float f = float(i), a = f * 2.39996;
      c += texture2D(tColor, vUv + vec2(cos(a), sin(a)) * sqrt(f / 19.0) * blur * uPx).rgb;
      w += 1.0;
    }
    c /= w;
  } else c = fxaa(vUv);
  vec2 v = vUv - 0.5;
  c *= 1.0 - smoothstep(0.18, 0.62, dot(v, v)) * 0.42;
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

const HALF = 14; // m, half size of the mask. Bigger than the largest vision radius.

export function createPost(renderer: THREE.WebGLRenderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const area = new THREE.Vector3(0, 0, HALF);
  const raw = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    new THREE.RawShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

  const scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const graded = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const maskOpts = { depthBuffer: false, format: THREE.RedFormat, generateMipmaps: false } as const;
  const maskA = new THREE.WebGLRenderTarget(512, 512, { ...maskOpts, samples: 4 });
  const maskB = new THREE.WebGLRenderTarget(512, 512, maskOpts);

  // A fan: one center point, then the outline.
  const fan = new THREE.BufferGeometry();
  const fanPos = new THREE.BufferAttribute(new Float32Array((MAX_POINTS + 2) * 2), 2).setUsage(THREE.DynamicDrawUsage);
  fan.setAttribute("position", fanPos);
  const idx = new Uint16Array(MAX_POINTS * 3);
  for (let i = 0; i < MAX_POINTS; i++) { idx[i * 3 + 1] = i + 1; idx[i * 3 + 2] = i + 2; }
  fan.boundingSphere = new THREE.Sphere(); // the positions have no z, so three.js cannot compute it
  fan.setIndex(new THREE.BufferAttribute(idx, 1));

  const mask = raw(MASK_VERT, MASK_FRAG, { uArea: { value: area } });
  mask.side = THREE.DoubleSide;
  const blur = raw(QUAD_VERT, BLUR_FRAG, { tMask: { value: null }, uStep: { value: new THREE.Vector2() } });
  const grade = raw(QUAD_VERT, GRADE_FRAG, {
    tScene: { value: scene.texture }, tDepth: { value: scene.depthTexture }, tMask: { value: maskA.texture },
    toneMappingExposure: { value: 1 }, uInv: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() },
    uCam: { value: new THREE.Vector3() }, uArea: { value: area }, uRadius: { value: 9 }, uOpen: { value: 0 },
  });
  const finish = raw(QUAD_VERT, FINISH_FRAG, { tColor: { value: graded.texture }, uPx: { value: new THREE.Vector2() }, uTilt: { value: 0 } });

  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(tri, grade);
  mesh.frustumCulled = false;
  const holder = new THREE.Scene();
  holder.add(mesh);
  const black = new THREE.Color(0);
  const keep = new THREE.Color();

  function draw(g: THREE.BufferGeometry, m: THREE.Material, to: THREE.WebGLRenderTarget | null) {
    mesh.geometry = g;
    mesh.material = m;
    renderer.setRenderTarget(to);
    renderer.render(holder, cam);
  }

  return {
    scene,
    size(w: number, h: number, tilt: number) {
      scene.setSize(w, h);
      graded.setSize(w, h);
      grade.uniforms.uPx.value.set(1 / w, 1 / h);
      finish.uniforms.uPx.value.set(1 / w, 1 / h);
      finish.uniforms.uTilt.value = tilt * h;
    },
    maskSize(n: number) { maskA.setSize(n, n); maskB.setSize(n, n); },
    setExposure(e: number) { grade.uniforms.toneMappingExposure.value = e; },
    // Draws the scene target to the screen.
    run(camera: THREE.PerspectiveCamera, sight: Sight, x: number, z: number, radius: number, open: number) {
      if (open < 0.999) {
        area.x = x; area.y = z;
        const a = fanPos.array as Float32Array;
        a[0] = x; a[1] = z;
        for (let i = 0, n = sight.count * 2; i < n; i++) a[i + 2] = sight.points[i];
        fanPos.clearUpdateRanges();
        fanPos.addUpdateRange(0, sight.count * 2 + 2);
        fanPos.needsUpdate = true;
        fan.setDrawRange(0, (sight.count - 1) * 3);
        renderer.getClearColor(keep);
        const alpha = renderer.getClearAlpha();
        renderer.setClearColor(black, 1);
        draw(fan, mask, maskA);
        renderer.setClearColor(keep, alpha);
        const step = 0.065 / (2 * HALF); // m between blur taps
        blur.uniforms.tMask.value = maskA.texture;
        blur.uniforms.uStep.value.set(step, 0);
        draw(tri, blur, maskB);
        blur.uniforms.tMask.value = maskB.texture;
        blur.uniforms.uStep.value.set(0, step);
        draw(tri, blur, maskA);
      }
      const g = grade.uniforms;
      g.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      g.uCam.value.setFromMatrixPosition(camera.matrixWorld);
      g.uRadius.value = radius;
      g.uOpen.value = open;
      draw(tri, grade, graded);
      draw(tri, finish, null);
    },
    dispose() {
      scene.depthTexture?.dispose();
      for (const t of [scene, graded, maskA, maskB]) t.dispose();
      for (const m of [mask, blur, grade, finish]) m.dispose();
      tri.dispose();
      fan.dispose();
    },
  };
}
