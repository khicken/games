import * as THREE from "three";

// Who has light. Every lit surface reads the same three things:
//   uPCut  the blackout: a wave that spreads from one point, one 30 m square of the grid at a time
//   uPMap  the woken map, seen from above: when the player's thrown light reaches each spot
//   uPAll  the last wave from the great lamp, which wakes everything
// A surface also adds a delay for its height, so light climbs the walls floor by floor.

const X0 = -520;
const Z0 = -560;
const CELL = 3;
const W = 384;
const H = 520;
const NEVER = 1e7;

const map = new Uint16Array(W * H * 2);
const times = new Float32Array(W * H).fill(NEVER);
const tex = new THREE.DataTexture(map, W, H, THREE.RGFormat, THREE.HalfFloatType);
tex.magFilter = tex.minFilter = THREE.LinearFilter;
tex.needsUpdate = true;

export const POWER = {
  uPT: { value: 0 },
  uPCut: { value: new THREE.Vector4(0, 0, NEVER, 150) }, // origin x, origin z, start time, speed
  uPAll: { value: new THREE.Vector4(0, 0, NEVER, 190) },
  uPMap: { value: tex },
  uPRect: { value: new THREE.Vector4(X0, Z0, 1 / (W * CELL), 1 / (H * CELL)) },
  uPLamp: { value: new THREE.Vector4() }, // the hero's lamp in the dark: world position, strength
};

export const HEIGHT_RATE = 120; // metres of wall the light climbs per second

export function resetPower() {
  map.fill(0);
  times.fill(NEVER);
  tex.needsUpdate = true;
  POWER.uPT.value = 0;
  POWER.uPCut.value.z = NEVER;
  POWER.uPAll.value.z = NEVER;
}

const hash = (x: number, z: number) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

const set = (i: number, t: number) => {
  if (t >= times[i]) return;
  times[i] = t;
  map[i * 2] = THREE.DataUtils.toHalfFloat(t);
  map[i * 2 + 1] = THREE.DataUtils.toHalfFloat(1);
};

/** Stamps one thrown wave: a corridor up the street from (px, pz), widening a little, plus a circle around the start. */
export function throwWave(px: number, pz: number, dx: number, dz: number, len: number, half: number, t0: number, speed: number) {
  const reach = len + half + 40;
  const i0 = Math.max(1, Math.floor((px - reach - X0) / CELL));
  const i1 = Math.min(W - 2, Math.ceil((px + reach - X0) / CELL));
  const j0 = Math.max(1, Math.floor((pz - reach - Z0) / CELL));
  const j1 = Math.min(H - 2, Math.ceil((pz + reach - Z0) / CELL));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = X0 + (i + 0.5) * CELL - px;
      const z = Z0 + (j + 0.5) * CELL - pz;
      const along = x * dx + z * dz;
      const lat = Math.abs(x * -dz + z * dx);
      // Ragged edges, in the size of a house, so the lit shape does not look like a ruler.
      const rag = (hash(Math.floor((x + px) / 9), Math.floor((z + pz) / 9)) - 0.5) * 14;
      const inLane = along > -18 && along < len + rag && lat < half + Math.max(0, along) * 0.1 + rag;
      if (!inLane && Math.hypot(x, z) > 30 + rag) continue;
      set(j * W + i, t0 + Math.max(0, along) / speed + lat / 500);
    }
  }
  tex.needsUpdate = true;
}

/** Whether thrown light has reached, or is on its way to, this spot. */
export function isWoken(x: number, z: number) {
  const i = Math.floor((x - X0) / CELL);
  const j = Math.floor((z - Z0) / CELL);
  return i >= 0 && j >= 0 && i < W && j < H && times[j * W + i] < NEVER;
}

export const PW_GLSL = /* glsl */ `
uniform float uPT; uniform vec4 uPCut; uniform vec4 uPAll; uniform sampler2D uPMap; uniform vec4 uPRect;
uniform vec4 uPLamp;
// How squarely a face takes the moon. It comes from one side, so the two faces at a corner never match.
float pwMoon(vec3 n) { return clamp(0.4 - 0.55 * n.x + 0.16 * n.z + 0.5 * max(n.y, 0.0), 0.07, 1.0); }
// The warm pool the hero carries. Its size tells how near the next wall is.
float pwLamp(vec3 w, vec3 n) {
  vec3 to = uPLamp.xyz - w;
  float d = length(to);
  float k = max(1.0 - d / 34.0, 0.0);
  return uPLamp.w * k * k * (0.3 + 0.7 * max(dot(n, to / max(d, 0.001)), 0.0));
}
float pwH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// x: city grid still on, y: woken by the player, z: the bright front of a wave, w: dead
float pwArc = 0.0; // the blue-white spit of a square about to go out
vec4 pwAt(vec3 w) {
  vec2 cell = floor(w.xz / 30.0);
  float left = uPCut.z + distance((cell + 0.5) * 30.0, uPCut.xy) / uPCut.w + pwH(cell) * 0.25 - uPT;
  float grid = step(0.0, left);
  if (left > 0.0 && left < 0.45) {
    grid = step(0.45, pwH(cell + floor(uPT * 17.0)));
    pwArc = grid;
  }
  float up = max(w.y, 0.0) / ${HEIGHT_RATE.toFixed(1)};
  vec2 m = texture2D(uPMap, (w.xz - uPRect.xy) * uPRect.zw).rg;
  float woke = 0.0, flash = 0.0;
  if (m.g > 0.02) {
    float age = uPT - m.r / m.g - up;
    float k = smoothstep(0.3, 0.7, m.g);
    woke = smoothstep(0.0, 0.22, age) * k;
    flash = step(0.0, age) * exp(-age * 2.6) * k;
  }
  float a2 = uPT - uPAll.z - distance(w.xz, uPAll.xy) / uPAll.w - up;
  woke = max(woke, smoothstep(0.0, 0.22, a2));
  flash = max(flash, step(0.0, a2) * exp(-a2 * 2.6));
  return vec4(grid * (1.0 - woke), woke, flash, (1.0 - grid) * (1.0 - woke));
}
`;

type Shader = Parameters<NonNullable<THREE.Material["onBeforeCompile"]>>[0];

const must = (src: string, find: string, put: string) => {
  if (!src.includes(find)) console.error("blackout: shader text not found: " + find.slice(0, 60));
  return src.replace(find, () => put);
};

/** Runs `patch` after the material's own shader patch. `key` must differ for different patched code. */
function after(m: THREE.Material, key: string, patch: (s: Shader) => void) {
  const prev = m.onBeforeCompile;
  const base = m.customProgramCacheKey(); // taken before the patch: it names the material's own shader
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r);
    Object.assign(s.uniforms, POWER);
    patch(s);
  };
  m.customProgramCacheKey = () => base + "|" + key;
  m.needsUpdate = true;
}

/** Adds vPW and vPN, the world position and normal, instanced or not. */
function worldVaryings(s: Shader) {
  s.vertexShader = must(s.vertexShader, "#include <common>", "#include <common>\nvarying vec3 vPW; varying vec3 vPN;");
  s.vertexShader = must(
    s.vertexShader,
    "#include <project_vertex>",
    `#include <project_vertex>
{
  vec4 pwp = vec4(transformed, 1.0);
  vec3 pwn = normal;
  #ifdef USE_INSTANCING
    pwp = instanceMatrix * pwp;
    pwn = mat3(instanceMatrix) * pwn;
  #endif
  vPW = (modelMatrix * pwp).xyz;
  vPN = normalize(mat3(modelMatrix) * pwn);
}`,
  );
}

const pars = (s: Shader) => {
  s.fragmentShader = must(s.fragmentShader, "#include <common>", "#include <common>\nvarying vec3 vPW; varying vec3 vPN;\n" + PW_GLSL);
};

function facade(m: THREE.Material) {
  after(m, "facade5-wake", (s) => {
    worldVaryings(s);
    pars(s);
    let f = s.fragmentShader;
    f = must(
      f,
      "float lit = step(mix(h1, hRow, uLit.z), litP);",
      `vec4 pw = pwAt(vec3(vPW.x + vPN.x * 4.0, vPW.y + h1 * 14.0, vPW.z + vPN.z * 4.0));
  float lit = step(mix(h1, hRow, uLit.z), mix(max(litP, 0.5), 0.74, pw.y)) * step(0.5, max(pw.x, pw.y));`,
    );
    f = must(
      f,
      "vec3 lc = fcPal(h2, warmK) * (0.75 + 0.5 * h3) * litS;",
      `vec3 lc = fcPal(h2, warmK) * (0.75 + 0.5 * h3) * litS * 2.1;
  vec3 gold = mix(vec3(1.0, 0.46, 0.1), vec3(1.0, 0.78, 0.42), h2 * h2);
  lc = mix(lc, gold * (0.35 + 1.7 * h3 * h3), pw.y) * (1.0 + 2.6 * pw.z);
  lc = mix(lc, vec3(0.6, 1.1, 2.6), pwArc);`,
    );
    f = must(
      f,
      "float lod2 = smoothstep(0.35, 1.0, fwm);",
      `float lod2 = smoothstep(0.35, 1.0, fwm);
  // Far windows melt into one tone. Keep some of them apart, so a lit street sparkles from a distance.
  float grain = mix(1.0, 2.2 * step(0.55, h1) + 0.2, 1.0 - smoothstep(0.7, 1.6, fwm));
  farE = mix(farE * 1.8 * pw.x, vec3(1.0, 0.54, 0.15) * area * 0.66 * grain, pw.y) * (1.0 + 2.6 * pw.z);
  farE += vec3(0.2, 0.4, 0.9) * area * pwArc;`,
    );
    // Dead glass still holds a little of the sky; the far room light is already gone.
    f = must(f, "vec3 refl = sky * fres * max(uGlassRM.y, 0.4) * 1.1;", "vec3 refl = sky * fres * max(uGlassRM.y, 0.4) * mix(1.1, 0.55, pw.w);");
    f = must(
      f,
      "fcAmb += nightK * (vec3(0.03, 0.035, 0.05) + vec3(0.14, 0.09, 0.045) * (1.0 - smoothstep(2.0, 14.0, vFcD.w)));",
      `fcAmb += nightK * (vec3(0.03, 0.035, 0.05) + vec3(0.14, 0.09, 0.045) * (1.0 - smoothstep(2.0, 14.0, vFcD.w)));
  // Dead streets stand in moonlight: one side bright, one in shadow, the tops paler than the feet.
  if (pw.w > 0.0) {
    float lampK = pwLamp(vPW, vPN);
    float moon = pwMoon(vPN) * (0.55 + 0.75 * vFcD.z) * (1.0 - 0.8 * min(lampK * 2.0, 1.0));
    fcAmb = mix(fcAmb, fcAmb * vec3(0.4, 0.7, 1.4) + vec3(0.04, 0.075, 0.17) * moon, pw.w);
    fcE += pw.w * vec3(0.004, 0.009, 0.022) * moon;
    // Moon haze behind: each near building stands dark against the paler ones further off.
    fcE += pw.w * vec3(0.01, 0.022, 0.058) * smoothstep(50.0, 420.0, distance(vPW.xz, cameraPosition.xz));
    fcE += pw.w * vec3(1.0, 0.4, 0.07) * (diffuseColor.rgb * 1.7 + 0.05) * lampK;
  }
  // Woken walls glow from the street up.
  fcAmb += pw.y * vec3(0.42, 0.19, 0.055) * (0.4 + 0.6 * (1.0 - smoothstep(0.0, 70.0, vFcD.w)));
  fcE += vec3(1.0, 0.62, 0.2) * pw.z * pw.z * 0.32 + vec3(0.03, 0.07, 0.2) * pwArc;`,
    );
    s.fragmentShader = f;
  });
}

function ground(m: THREE.MeshStandardMaterial, key: string) {
  after(m, key, (s) => {
    s.fragmentShader = must(s.fragmentShader, "#include <common>", "#include <common>\n" + PW_GLSL);
    let f = s.fragmentShader;
    f = must(f, "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.9) * (0.94 + 0.08 * gB.r), gSnow);", "gSnow = 0.0;\nvec4 pw = pwAt(vec3(gw.x, 0.0, gw.y));");
    f = must(
      f,
      "totalEmissiveRadiance += vec3(1.0, 0.68, 0.38) * gL * gNight * (diffuseColor.rgb * 1.5 + 0.06 + 0.3 * gWet * gL);",
      `totalEmissiveRadiance += vec3(1.0, 0.68, 0.38) * gL * (0.35 * pw.x + 1.25 * pw.y) * (diffuseColor.rgb * 1.5 + 0.06 + 0.3 * gWet * gL);
  totalEmissiveRadiance += pw.y * (diffuseColor.rgb * vec3(0.6, 0.32, 0.12) + vec3(0.028, 0.012, 0.002));
  totalEmissiveRadiance += vec3(1.0, 0.55, 0.14) * pw.z * pw.z * 0.6 + vec3(0.12, 0.28, 0.8) * pwArc;
  // The dead street ahead keeps its paint and kerbs in the moon, and catches the lamp passing over.
  if (pw.w > 0.0) {
    totalEmissiveRadiance += pw.w * (diffuseColor.rgb * vec3(0.13, 0.23, 0.5) + vec3(0.002, 0.004, 0.011));
    float pool = max(1.0 - distance(gw, uPLamp.xz) / 34.0, 0.0);
    totalEmissiveRadiance += pw.w * uPLamp.w * pool * pool * vec3(1.0, 0.5, 0.14) * (diffuseColor.rgb * 0.7 + 0.012);
  }`,
    );
    s.fragmentShader = f;
  });
}

// The paint used for every snow cap in the city (0xe9eef5, as the vertex color arrives: linear).
// Snow on the branches becomes the last autumn leaves.
const LEAVES = `
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
if (vColor.r > 0.65 && vColor.b - vColor.r > 0.07) diffuseColor.rgb = vec3(0.3, 0.105, 0.018);
#endif`;

const NO_SNOW = `
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
if (vColor.r > 0.65 && vColor.b - vColor.r > 0.07) diffuseColor.rgb = vec3(0.075, 0.07, 0.072);
#endif`;

function solid(m: THREE.Material, key: string) {
  after(m, key, (s) => {
    worldVaryings(s);
    pars(s);
    // Roofs, parapets and cornices: the paler tops draw each building's outline.
    s.fragmentShader = must(
      s.fragmentShader,
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
{
  vec4 pw = pwAt(vPW);
  if (pw.w > 0.0) {
    float lampK = pwLamp(vPW, vPN);
    vec3 moon = (diffuseColor.rgb * vec3(0.17, 0.3, 0.66) + vec3(0.012, 0.024, 0.055)) * pwMoon(vPN) * (1.0 - 0.8 * min(lampK * 2.0, 1.0));
    totalEmissiveRadiance += pw.w * (moon + vec3(1.0, 0.4, 0.07) * (diffuseColor.rgb * 1.4 + 0.04) * lampK);
  }
}`,
    );
    s.fragmentShader = must(s.fragmentShader, "float sSnow = smoothstep(", "float sSnow = 0.0 * smoothstep(");
    s.fragmentShader = must(s.fragmentShader, "#include <color_fragment>", "#include <color_fragment>\n" + NO_SNOW);
  });
}

/** Shop fronts: emissive map. */
function shop(m: THREE.Material) {
  after(m, "shop-wake", (s) => {
    worldVaryings(s);
    pars(s);
    s.fragmentShader = must(
      s.fragmentShader,
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
{
  vec4 pw = pwAt(vec3(vPW.x + vPN.x * 4.0, vPW.y, vPW.z + vPN.z * 4.0));
  totalEmissiveRadiance *= pw.x + 1.5 * pw.y + 2.0 * pw.z;
  totalEmissiveRadiance += vec3(1.0, 0.62, 0.2) * pw.z * 0.4;
}`,
    );
  });
}

/** Unlit glowing things: neon, lamp heads, billboards, ticker, signals, headlights. */
function glow(m: THREE.Material, key: string) {
  after(m, key, (s) => {
    worldVaryings(s);
    pars(s);
    s.fragmentShader = must(
      s.fragmentShader,
      "#include <color_fragment>",
      `#include <color_fragment>
{
  vec4 pw = pwAt(vec3(vPW.x + vPN.x * 4.0, vPW.y, vPW.z + vPN.z * 4.0));
  diffuseColor.rgb *= pw.x + 1.25 * pw.y + 1.5 * pw.z + 0.012;
}`,
    );
  });
}

/** Strings of holiday bulbs: points with their own shader, in world space. */
function bulbs(m: THREE.ShaderMaterial) {
  Object.assign(m.uniforms, POWER);
  m.vertexShader = must(m.vertexShader, "#include <fog_pars_vertex>", "#include <fog_pars_vertex>\n" + PW_GLSL);
  m.vertexShader = must(m.vertexShader, "vColor = color * b * min(1.0, px / 2.0 + 0.35);", "vec4 pw = pwAt(position);\nvColor = color * b * min(1.0, px / 2.0 + 0.35) * (pw.x + pw.y);");
  m.needsUpdate = true;
}

/** The painted far city past the streets. */
function skyline(m: THREE.ShaderMaterial) {
  Object.assign(m.uniforms, POWER);
  // Its daytime towers are a flat blue-grey, which reads as a fault against a sunset.
  m.fragmentShader = must(m.fragmentShader, "vec3 c = mix(vec3(0.3, 0.33, 0.38),", "vec3 c = mix(vec3(0.085, 0.052, 0.062),");
  m.vertexShader = must(m.vertexShader, "varying vec2 vUv;", "varying vec2 vUv; varying vec3 vPW;");
  m.vertexShader = must(m.vertexShader, "vUv = uv;", "vUv = uv; vPW = position;");
  m.fragmentShader = must(m.fragmentShader, "varying vec2 vUv;", "varying vec2 vUv; varying vec3 vPW;\n" + PW_GLSL);
  m.fragmentShader = must(
    m.fragmentShader,
    "c = mix(c, wc * mix(0.35, 3.2, n), lit * mix(0.25, 1.0, n));",
    `vec4 pw = pwAt(vec3(vPW.x, vPW.y + t.b * 30.0, vPW.z));
        float n2 = max(n, 0.35);
        c = mix(c, vec3(0.008, 0.012, 0.028), pw.w);
        wc = mix(wc, vec3(1.0, 0.6, 0.2), pw.y);
        float on = t.g * step(1.0 - mix(0.2, 0.62, pw.y), t.b);
        c = mix(c, wc * (mix(0.45, 2.6, pw.y) + 3.0 * pw.z), on * max(pw.x * n2, pw.y));`,
  );
  m.needsUpdate = true;
}

/** Finds every material of the city that gives off or catches light, and hands it the power rules. */
export function powerCity(city: THREE.Object3D) {
  const done = new Set<THREE.Material>();
  city.traverse((o) => {
    const mesh = o as THREE.Mesh;
    for (const m of mesh.material ? ([] as THREE.Material[]).concat(mesh.material) : []) {
      if (done.has(m)) continue;
      done.add(m);
      const std = m as THREE.MeshStandardMaterial;
      const sh = m as THREE.ShaderMaterial;
      const key = m.customProgramCacheKey();
      if (sh.isShaderMaterial) {
        if (sh.vertexShader.includes("attribute vec2 seed")) mesh.visible = false; // winter steam reads as white blobs
        else if (sh.uniforms.uScale && sh.vertexShader.includes("attribute vec3 data")) bulbs(sh);
        else if (sh.vertexShader.includes("fog_pars_vertex") && sh.fragmentShader.includes("float lit = t.g")) skyline(sh);
      } else if (key === "facade4") facade(m);
      else if (key.startsWith("ground")) ground(std, key + "-wake");
      else if (key === "solid") solid(m, "solid-wake");
      else if (key === "park") {
        std.color.setRGB(0.09, 0.14, 0.07); // the white winter lawn, as a dark one
        solid(m, "park-wake");
      } else if (std.isMeshStandardMaterial && std.emissiveMap) shop(m);
      else if (std.isMeshStandardMaterial && std.vertexColors) after(m, "tree-wake", (s) => (s.fragmentShader = must(s.fragmentShader, "#include <color_fragment>", "#include <color_fragment>\n" + LEAVES)));
      else if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial && m.toneMapped === false) {
        if (key === "riversign") mesh.visible = false; // real brand names
        else glow(m, "glow-wake-" + key.slice(0, 12).replace(/\W/g, "") + (std.map ? "m" : "") + (std.vertexColors ? "c" : ""));
      }
    }
  });
}
