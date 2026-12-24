import * as THREE from "three";
import { LAMP_GLSL, WET_GLSL, type MoonUniforms } from "./moon-glsl";

// Moon prototype: the water still coming off everything the sea has just quit. A curtain under each eave, thick as it
// surfaces, breaking into threads after.

export interface PourLine {
  /** Points along the eave, in order. */
  points: THREE.Vector3[];
  /** Which way is away from the wall, per point. */
  out: THREE.Vector3[];
  group: number;
}

export const POUR_N = 9;
const ROWS = 6;

const VERT = /* glsl */ `
attribute vec3 aOut;
attribute vec4 aData; // metres along the eave, 0..1 down, ground below, group
uniform float uPour[${POUR_N}];
${WET_GLSL}
varying vec3 vWorld;
varying vec3 vData; // along, down, strength
void main() {
  float t = aData.y;
  float fall = max(position.y - max(aData.z, moonLevel(position.xz)), 0.0);
  // thrown a little clear of the wall, then straight down
  vec3 p = position + aOut * (0.10 + 0.55 * sqrt(t) * min(fall, 4.0) * 0.3 + 0.07 * sin(aData.x * 8.0));
  p.y -= fall * t;
  vWorld = p;
  vData = vec3(aData.x, t, uPour[int(aData.w + 0.5)] * step(0.08, fall));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform sampler2D uNoise;
${LAMP_GLSL}
varying vec3 vWorld;
varying vec3 vData;
void main() {
  float pour = vData.z;
  if (pour < 0.01) discard;
  float a1 = texture2D(uNoise, vec2(vData.x * 0.30, vWorld.y * 0.055 + uTime * 0.75)).b;
  float a2 = texture2D(uNoise, vec2(vData.x * 0.71 + 0.3, vWorld.y * 0.10 + uTime * 1.15)).a;
  float s = a1 * 0.55 + a2 * 0.45;
  float th = 0.62 - 0.30 * pour;
  float a = smoothstep(th, th + 0.22, s) * (0.35 + 0.6 * pour);
  // it breaks white where it lands
  float foot = smoothstep(0.78, 1.0, vData.y);
  a = max(a, foot * smoothstep(0.35, 0.7, a2) * pour) * smoothstep(0.0, 0.05, vData.y) ;
  vec3 col = vec3(0.30, 0.43, 0.66) * (0.7 + 0.8 * smoothstep(0.6, 0.85, s) + foot * 0.5) + lampLight(vWorld, vec3(0.0, 1.0, 0.0)) * 0.5;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Pour {
  mesh: THREE.Mesh;
  strength: number[];
  dispose(): void;
}

export function createPour(lines: PourLine[], ground: (x: number, z: number) => number, moon: MoonUniforms, time: { value: number }): Pour {
  const pos: number[] = [], out: number[] = [], data: number[] = [], idx: number[] = [];
  for (const line of lines) {
    let along = line.group * 3.7;
    const first = pos.length / 3, n = line.points.length;
    for (let i = 0; i < n; i++) {
      const p = line.points[i], o = line.out[i];
      if (i) along += p.distanceTo(line.points[i - 1]);
      const g = ground(p.x + o.x * 0.6, p.z + o.z * 0.6);
      for (let r = 0; r <= ROWS; r++) {
        pos.push(p.x, p.y, p.z);
        out.push(o.x, o.y, o.z);
        data.push(along, r / ROWS, g, line.group);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let r = 0; r < ROWS; r++) {
        const a = first + i * (ROWS + 1) + r, b = a + ROWS + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aOut", new THREE.Float32BufferAttribute(out, 3));
  geo.setAttribute("aData", new THREE.Float32BufferAttribute(data, 4));
  geo.setIndex(idx);
  const strength = new Array<number>(POUR_N).fill(0);
  const mat = new THREE.ShaderMaterial({
    name: "hm-moonpour", vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...moon, uPour: { value: strength }, uTime: time },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.userData.hmNoShadow = true;
  return {
    mesh,
    strength,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
