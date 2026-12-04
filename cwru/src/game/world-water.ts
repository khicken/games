// Water (Wade Lagoon and friends): flat triangulated surfaces at the baked water level, with an animated
// ripple normal, sky reflections via scene.environment, and ice when the snow cover is high.

import * as THREE from "three";
import type { CampusData } from "./contracts";
import { ENV } from "./render-env";
import { triangulate } from "./world-geom";

export interface Water {
  group: THREE.Group;
  /** Water surface y at a point, or NaN if not over water. */
  levelAt(x: number, z: number): number;
  dispose(): void;
}

/**
 * `streams`: open stream centre lines (Doan Brook), samples [x, y, z, ...] with y = water surface. They are drawn
 * as thin ribbons in the same mesh (one draw call), lying in the channel the data build carved for them.
 */
export function createWater(data: CampusData, waterY: Float32Array, inside: (x: number, z: number, i: number) => boolean, streams: readonly { w: number; pts: ArrayLike<number> }[] = []): Water {
  const group = new THREE.Group();
  group.name = "water";
  const pos: number[] = [], idx: number[] = [];
  const list: { i: number; y: number; box: [number, number, number, number] }[] = [];
  data.areas.forEach((a, i) => {
    if (a.kind !== "water" || Number.isNaN(waterY[i])) return;
    const y = waterY[i];
    const { pts, idx: tri } = triangulate(a.poly, a.holes);
    const base = pos.length / 3;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of pts) {
      pos.push(x, y, z);
      x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
    }
    for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]);
    list.push({ i, y, box: [x0, z0, x1, z1] });
  });
  for (const s of streams) {
    const p = s.pts, n = p.length / 3, hw = s.w / 2;
    if (n < 2) continue;
    const base = pos.length / 3;
    for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
      let tx = p[b * 3] - p[a * 3], tz = p[b * 3 + 2] - p[a * 3 + 2];
      const l = Math.hypot(tx, tz) || 1;
      tx /= l;
      tz /= l;
      // taper the ends so a run does not stop in a square edge
      const w = hw * (k === 0 || k === n - 1 ? 0.5 : 1);
      pos.push(p[k * 3] - tz * w, p[k * 3 + 1], p[k * 3 + 2] + tx * w, p[k * 3] + tz * w, p[k * 3 + 1], p[k * 3 + 2] - tx * w);
      if (k) {
        const q = base + (k - 1) * 2;
        idx.push(q, q + 1, q + 3, q, q + 3, q + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  // triangulation winding varies with ring orientation: make every triangle face up
  {
    const ix = geo.getIndex()!;
    for (let k = 0; k < ix.count; k += 3) {
      const ax = pos[ix.getX(k) * 3], az = pos[ix.getX(k) * 3 + 2], bx = pos[ix.getX(k + 1) * 3], bz = pos[ix.getX(k + 1) * 3 + 2], cx = pos[ix.getX(k + 2) * 3], cz = pos[ix.getX(k + 2) * 3 + 2];
      // y of cross((b-a),(c-a)) = (bz-az)(cx-ax) - (bx-ax)(cz-az); want > 0 for up-facing
      if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0) {
        const t = ix.getX(k + 1);
        ix.setX(k + 1, ix.getX(k + 2));
        ix.setX(k + 2, t);
      }
    }
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({ color: 0x284a52, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.2 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = ENV.time;
    sh.uniforms.uSnow = ENV.snow;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWW;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vWW;
uniform float uTime, uSnow;
float wH(vec2 p) {
  // incommensurate directions so the pattern never reads as a grid
  return sin(dot(p, vec2(0.83, 0.31)) + uTime * 1.1) * 0.45 + sin(dot(p, vec2(-0.42, 1.21)) - uTime * 0.9) * 0.4
       + sin(dot(p, vec2(1.9, -1.37)) + uTime * 1.7) * 0.22 + sin(dot(p, vec2(-2.71, -1.93)) - uTime * 2.1) * 0.14
       + sin(dot(p, vec2(4.3, 2.9)) + uTime * 2.9) * 0.07;
}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
  float ice = smoothstep(0.45, 0.8, uSnow);
  float crack = smoothstep(0.92, 1.0, sin(vWW.x * 0.7 + sin(vWW.z * 0.3) * 3.0) * 0.5 + 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.87, 0.92) - crack * 0.12, ice);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.45, ice);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
  {
    vec2 p = vWW.xz * 0.6;
    float e = 0.15;
    float h0 = wH(p), hx = wH(p + vec2(e, 0.0)), hz = wH(p + vec2(0.0, e));
    float amp = 0.05 * mix(1.0, 0.35, smoothstep(25.0, 160.0, length(vViewPosition)));
    vec3 wn = normalize(vec3(-(hx - h0) / e * amp, 1.0, -(hz - h0) / e * amp));
    wn = normalize(mix(wn, vec3(0.0, 1.0, 0.0), ice));
    normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  }`,
      );
  };
  mat.customProgramCacheKey = () => "cwru-water";
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  group.add(mesh);

  return {
    group,
    levelAt(x, z) {
      for (const w of list) {
        if (x < w.box[0] || x > w.box[2] || z < w.box[1] || z > w.box[3]) continue;
        if (inside(x, z, w.i)) return w.y;
      }
      return NaN;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
