import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { halo } from "./wake-fx";

// The two things this mode adds to the city: the great lamp at the end of the avenue, and the crane the player
// starts on.

export const LAMP = new THREE.Vector3(46, 143, -300);

const parts = () => {
  const list: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rz = 0) => {
    g.rotateZ(rz);
    g.rotateY(ry);
    g.translate(x, y, z);
    list.push(g.index ? g.toNonIndexed() : g);
  };
  const mesh = (m: THREE.Material) => {
    const out = new THREE.Mesh(mergeGeometries(list), m);
    out.receiveShadow = true;
    return out;
  };
  return { add, mesh };
};

export function createGreatLamp(scene: THREE.Scene, glow: THREE.Texture) {
  const group = new THREE.Group();
  group.position.set(LAMP.x, 0, LAMP.z);
  const stone = parts();
  const brass = parts();
  stone.add(new THREE.CylinderGeometry(15, 17, 7, 8), 0, 3.5, 0);
  stone.add(new THREE.CylinderGeometry(5, 9, 120, 8), 0, 67, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    stone.add(new THREE.BoxGeometry(3, 46, 1.6), Math.cos(a) * 9, 28, Math.sin(a) * 9, -a, 0);
  }
  for (const [y, r] of [[34, 8.6], [72, 7.2], [108, 6]] as const) brass.add(new THREE.CylinderGeometry(r, r, 2.2, 8), 0, y, 0);
  brass.add(new THREE.CylinderGeometry(16, 7, 6, 8), 0, 124, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    brass.add(new THREE.BoxGeometry(0.9, 32, 0.9), Math.sin(a) * 12.2, 143, Math.cos(a) * 12.2, a);
  }
  for (const y of [135, 151]) brass.add(new THREE.TorusGeometry(12.1, 0.35, 6, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8), 0, y, 0);
  brass.add(new THREE.CylinderGeometry(14, 14, 1.8, 8), 0, 160, 0);
  brass.add(new THREE.ConeGeometry(12.5, 15, 8), 0, 168.5, 0);
  brass.add(new THREE.CylinderGeometry(0.4, 0.9, 16, 6), 0, 183, 0);
  brass.add(new THREE.SphereGeometry(1.5, 10, 8), 0, 191, 0);
  const stoneMat = new THREE.MeshStandardMaterial({ color: "#4a4552", roughness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ color: "#a8803c", roughness: 0.38, metalness: 0.75, emissive: "#ff9a30", emissiveIntensity: 0 });
  group.add(stone.mesh(stoneMat), brass.mesh(brassMat));

  const uniforms = { uOn: { value: 1 }, uT: { value: 0 } };
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(11.6, 11.6, 31, 8, 1, false, Math.PI / 8),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main() {
          vP = position;
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOn; uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main() {
          float ndv = abs(dot(normalize(vN), normalize(vV)));
          float mid = 1.0 - smoothstep(0.0, 16.0, abs(vP.y));
          float panes = 0.8 + 0.2 * step(0.5, fract(vP.y / 7.75 + 0.5));
          vec3 lit = mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.82, 0.45), mid * ndv) * (1.6 + 2.6 * mid * ndv) * panes;
          float flick = 0.7 + 0.2 * sin(uT * 7.3) + 0.1 * sin(uT * 17.0);
          vec3 dead = vec3(0.012, 0.02, 0.045) + vec3(0.05, 0.08, 0.17) * pow(max(1.0 - ndv, 0.0), 2.0);
          // What is left after the blackout: one small flame in the middle.
          dead += vec3(2.8, 1.15, 0.2) * flick * pow(ndv, 3.0) * (1.0 - smoothstep(2.0, 9.0, abs(vP.y + 4.0)));
          gl_FragColor = vec4(mix(dead, lit, uOn), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  glass.position.y = LAMP.y;
  group.add(glass);

  const big = halo(glow, 0xffa640, 130);
  big.position.y = LAMP.y;
  const ember = halo(glow, 0xff8a20, 30);
  ember.position.y = LAMP.y - 4;
  group.add(big, ember);

  const beamU = { uOn: { value: 0 }, uT: uniforms.uT };
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(46, 9, 700, 24, 1, true),
    new THREE.ShaderMaterial({
      uniforms: beamU,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV; varying vec2 vUv;
        void main() {
          vUv = uv;
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOn; uniform float uT; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
        void main() {
          float ndv = abs(dot(normalize(vN), normalize(vV)));
          float run = 0.8 + 0.2 * sin(vUv.y * 60.0 - uT * 9.0 + vUv.x * 25.0);
          float a = pow(ndv, 3.0) * pow(max(1.0 - vUv.y, 0.0), 1.6) * run * uOn;
          gl_FragColor = vec4(vec3(1.0, 0.66, 0.24) * a * 1.5, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  beam.position.y = LAMP.y + 16 + 350;
  beam.frustumCulled = false;
  group.add(beam);

  // The flat ring that crosses the sky when the lamp wakes.
  const ringU = { uOn: { value: 0 } };
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1, 96).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: ringU,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: "varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform float uOn; varying vec2 vP;
        void main() {
          float k = clamp((length(vP) - 0.82) / 0.18, 0.0, 1.0);
          gl_FragColor = vec4(vec3(1.0, 0.7, 0.3) * k * k * uOn, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  ring.position.y = LAMP.y;
  ring.frustumCulled = false;
  group.add(ring);
  scene.add(group);

  let lit = -1; // seconds since it woke, or -1
  return {
    group,
    wake() {
      lit = 0;
    },
    /** `dead` is 1 once the blackout has passed over the lamp. */
    update(dt: number, t: number, dead: number) {
      uniforms.uT.value = t;
      if (lit >= 0) lit += dt;
      const on = lit >= 0 ? Math.min(1, lit / 0.5) : 1 - dead;
      uniforms.uOn.value = on;
      brassMat.emissiveIntensity = on * 0.35;
      big.material.opacity = on * (lit >= 0 ? 1 : 0.45);
      big.scale.setScalar(lit >= 0 ? 150 + 240 * Math.exp(-lit * 1.3) : 110);
      // Dead, it still calls: a flame and a thin slow-breathing shaft, the one warm thing far off.
      const call = 0.5 + 0.5 * Math.sin(t * 2.4);
      ember.material.opacity = (1 - on) * (0.8 + 0.2 * call);
      ember.scale.setScalar(48 + 26 * call);
      beamU.uOn.value = lit >= 0 ? Math.min(1, lit / 0.7) * (0.55 + 0.45 * Math.exp(-lit * 0.6)) : (1 - on) * (0.2 + 0.12 * call);
      beam.visible = beamU.uOn.value > 0;
      ringU.uOn.value = lit >= 0 ? Math.exp(-lit * 0.75) : 0;
      ring.visible = ringU.uOn.value > 0.02;
      ring.scale.setScalar(Math.max(1, lit * 240));
    },
  };
}

/** A tower crane beside the avenue. The tip of its arm, out over the road, is where the game starts. */
export function createCrane(scene: THREE.Scene, mast: { x: number; z: number }, tip: { x: number; z: number }, y: number) {
  const steel = parts();
  const iron = parts();
  const bar = (p: ReturnType<typeof parts>, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const d = b.clone().sub(a);
    const g = new THREE.BoxGeometry(r, d.length(), r);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    p.add(g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  // Built with the mast at the origin and the arm along +x, then turned toward the tip.
  const V = (x: number, yy: number, zz: number) => new THREE.Vector3(x, yy, zz);
  const reach = Math.hypot(tip.x - mast.x, tip.z - mast.z);
  const top = y + 9;
  for (const [dx, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) bar(steel, V(dx, 0, dz), V(dx, top, dz), 0.26);
  for (let h = 0; h < top - 3; h += 3) {
    const flip = (h / 3) % 2 ? 1 : -1;
    for (const s of [-1, 1]) {
      bar(steel, V(-flip, h, s), V(flip, h + 3, s), 0.1);
      bar(steel, V(s, h, -flip), V(s, h + 3, flip), 0.1);
    }
  }
  for (const s of [-0.6, 0.6]) bar(steel, V(-10, y - 0.1, s), V(reach, y - 0.1, s), 0.16);
  bar(steel, V(-10, y - 1.3, 0), V(reach - 0.3, y - 1.3, 0), 0.14);
  for (let x = -10; x < reach - 0.4; x += 1.2) {
    for (const s of [-0.6, 0.6]) {
      bar(steel, V(x, y - 0.1, s), V(x + 0.6, y - 1.3, 0), 0.07);
      bar(steel, V(x + 0.6, y - 1.3, 0), V(Math.min(reach, x + 1.2), y - 0.1, s), 0.07);
    }
    bar(iron, V(x, y - 0.1, -0.6), V(x, y - 0.1, 0.6), 0.09);
  }
  iron.add(new THREE.BoxGeometry(1.6, 0.1, 1.3), reach - 0.8, y - 0.05, 0);
  bar(iron, V(0, top + 3, 0), V(reach * 0.62, y, 0), 0.07);
  bar(iron, V(0, top + 3, 0), V(-9, y, 0), 0.07);
  bar(steel, V(0, top - 1, 0), V(0, top + 3, 0), 0.3);
  iron.add(new THREE.BoxGeometry(3, 2.2, 2.4), -8.5, y - 1.3, 0);
  const crane = new THREE.Group();
  crane.add(
    steel.mesh(new THREE.MeshStandardMaterial({ color: "#d08f1c", roughness: 0.55, metalness: 0.35 })),
    iron.mesh(new THREE.MeshStandardMaterial({ color: "#2a2b30", roughness: 0.6, metalness: 0.5 })),
  );
  crane.position.set(mast.x, 0, mast.z);
  crane.rotation.y = Math.atan2(-(tip.z - mast.z), tip.x - mast.x);
  scene.add(crane);
  return { box: { minX: tip.x - 0.8, maxX: tip.x + 0.8, minZ: tip.z - 0.8, maxZ: tip.z + 1, minY: y - 0.6, maxY: y } };
}
