import * as THREE from "three";
import type { Look, World } from "./contracts";
import { Mesher, glowTexture, haloSprite } from "./landmark-kit";
import type { MoonUniforms } from "./moon-glsl";
import { seaLevel, type MoonState } from "./moon-sim";
import { hull } from "./moon-village";

// Moon prototype: what the second pull finds. Once the village has been seen, a drowned ship comes up on the crown of
// the sea under the resting moon, lanterns lit, and goes wherever the moon drags that hill of water.

/** Where it lies: under the moon's resting place. */
const REST = { x: -55, z: 666 };
const L = 24, B = 4.2, D = 4.2;

const SAIL_VERT = /* glsl */ `
uniform float uTime;
uniform float uWind;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float belly = sin(uv.x * 3.14159) * sin(uv.y * 3.14159);
  p.x += belly * (0.7 + uWind * 1.4) + sin(uv.y * 9.0 + uTime * (2.0 + uWind * 5.0) + uv.x * 4.0) * 0.14 * (1.0 - uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const SAIL_FRAG = /* glsl */ `
uniform sampler2D uNoise;
uniform float uGlow;
varying vec2 vUv;
void main() {
  float torn = texture2D(uNoise, vUv * vec2(0.9, 0.55)).a + vUv.y * 0.30;
  if (torn < 0.52) discard;
  float weave = texture2D(uNoise, vUv * 2.3).g;
  float seam = 1.0 - 0.25 * step(0.9, fract(vUv.x * 5.0));
  vec3 col = mix(vec3(0.06, 0.15, 0.17), vec3(0.30, 0.55, 0.52), weave) * seam * (0.6 + 0.5 * vUv.y);
  col += vec3(0.20, 0.55, 0.42) * (1.0 - smoothstep(0.52, 0.60, torn)) * uGlow;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Ship {
  group: THREE.Group;
  /** 0..1 how far it has come up. */
  lift: number;
  /** Deck points in the world, for water to run off. */
  rail: THREE.Vector3[];
  /** True on the frame its masts break the sea. */
  update(dt: number, moon: MoonState, time: number, awake: boolean): boolean;
  dispose(): void;
}

export function createShip(world: World, look: Look, uniforms: MoonUniforms): Ship {
  const group = new THREE.Group();
  group.visible = false;
  group.scale.setScalar(1.4);
  const tilt = new THREE.Group();
  group.add(tilt);

  const mat = look.toon({ color: "#ffffff", vertexColors: true, rim: 0.9 });
  const m = new Mesher(311);
  hull(m, L, B, D, 311);
  // stern castle and a bowsprit
  m.box(-L * 0.34, D * 0.86, 0, 5.0, 2.2, 4.8, "#5e4630");
  m.box(-L * 0.34, D * 0.86 + 2.2, 0, 5.5, 0.22, 5.3, "#3e2f22");
  m.beam(L * 0.46, D * 1.2, 0, L * 0.74, D * 1.8, 0, 0.34, "#5e4630");
  const masts: readonly [number, number][] = [[L * 0.16, 17], [-L * 0.12, 20]];
  for (const [x, h] of masts) {
    m.cyl(x, D * 0.6, 0, 0.34, 0.16, h, "#4a3826", 8);
    for (const y of [h * 0.46, h * 0.92]) m.beam(x, D * 0.6 + y, -4.6 * (y > h * 0.6 ? 0.75 : 1), x, D * 0.6 + y, 4.6 * (y > h * 0.6 ? 0.75 : 1), 0.2, "#3e2f22");
    for (const s of [-1, 1]) m.beam(x, D * 0.6 + h * 0.92, 0, x - 2.4, D * 1.1, s * B * 0.92, 0.06, "#2c241c");
  }
  const body = m.build(look, mat);
  body.userData.hmNoShadow = true;
  tilt.add(body);

  const uTime = { value: 0 }, uWind = { value: 0 }, uGlow = { value: 1 };
  const sailMat = new THREE.ShaderMaterial({
    vertexShader: SAIL_VERT, fragmentShader: SAIL_FRAG, side: THREE.DoubleSide,
    uniforms: { uNoise: uniforms.uNoise, uTime, uWind, uGlow },
  });
  const sailGeos: THREE.BufferGeometry[] = [];
  for (const [x, h] of masts) {
    const g = new THREE.PlaneGeometry(8.6, h * 0.45, 10, 8).rotateY(Math.PI / 2);
    const sail = new THREE.Mesh(g, sailMat);
    sail.position.set(x + 0.25, D * 0.6 + h * 0.69, 0);
    sail.userData.hmNoShadow = true;
    tilt.add(sail);
    sailGeos.push(g);
  }

  // ghost lamps: cold green, so nobody takes it for the village
  const tex = glowTexture();
  const lampGeo = new THREE.BoxGeometry(0.42, 0.55, 0.42);
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.6, 1.15), fog: false });
  const halos: THREE.Sprite[] = [];
  const lampSpots: [number, number, number][] = [
    [-L * 0.48, D * 2.0, 0], [-L * 0.34, D * 1.15, 2.5], [-L * 0.34, D * 1.15, -2.5], [0, D * 1.25, B * 0.95], [0, D * 1.25, -B * 0.95],
    [L * 0.47, D * 1.45, 0], [L * 0.16, D * 0.6 + 17.4, 0], [-L * 0.12, D * 0.6 + 20.4, 0],
  ];
  for (const [x, y, z] of lampSpots) {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(x, y, z);
    lamp.userData.hmNoShadow = true;
    const halo = haloSprite(tex, "#5cffc4", 5.5);
    halo.position.copy(lamp.position);
    halo.userData.hmNoShadow = true;
    tilt.add(lamp, halo);
    halos.push(halo);
  }

  const local: THREE.Vector3[] = [];
  for (let k = 0; k < 12; k++) {
    const u = (k / 11) * 1.7 - 0.85;
    for (const s of [-1, 1]) local.push(new THREE.Vector3((u * L) / 2, D * (1 + 0.34 * u * u), s * B * Math.pow(1 - Math.pow(Math.abs(u), 2.3), 0.72)));
  }

  let x = REST.x, z = REST.z, yaw = 0.35, roll = 0, pitch = 0, breached = false;
  const restY = world.heightAt(REST.x, REST.z) - 1;

  const api: Ship = {
    group,
    lift: 0,
    rail: local.map(() => new THREE.Vector3()),
    update(dt, moon, time, awake) {
      const near = Math.hypot(moon.wx - x, moon.wz - z);
      // it wakes to a moon hanging quiet over it, or one taking hold of the water there again
      if (awake && (api.lift > 0 || (near < 30 && (moon.held || moon.freeT > 4)))) api.lift = Math.min(1, api.lift + dt / 3.2);
      group.visible = api.lift > 0;
      if (!group.visible) return false;
      const up = api.lift * api.lift * (3 - 2 * api.lift);
      // then it goes where the hill goes, riding just this side of the crown
      let vx = (moon.wx - x) * 0.85 * up, vz = (moon.wz - 7 - z) * 0.85 * up;
      const sp = Math.hypot(vx, vz);
      if (sp > 26) {
        vx *= 26 / sp;
        vz *= 26 / sp;
      }
      x += vx * dt;
      z += vz * dt;
      if (sp > 2.5) {
        // hull runs along +x; turn the short way, bow or stern first as suits it
        let d = Math.atan2(-vz, vx) - yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) > Math.PI / 2) d -= Math.sign(d) * Math.PI;
        yaw += d * Math.min(1, dt * 0.7);
      }
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const at = (along: number, across: number) => seaLevel(x + cy * along + sy * across, z - sy * along + cy * across, moon.wx, moon.wz);
      const bow = at(L * 0.4, 0), stern = at(-L * 0.4, 0), port = at(0, -B), star = at(0, B);
      const ground = world.heightAt(x, z);
      const afloat = Math.max((bow + stern + port + star) / 4 - D * 0.55, ground + 0.2);
      group.position.set(x, restY + (afloat - restY) * up, z);
      group.rotation.y = yaw;
      const aground = afloat <= ground + 0.3 ? 1 : 0;
      roll += ((aground ? 0.3 : Math.atan2(port - star, B * 2)) - roll) * Math.min(1, dt * 2);
      pitch += ((aground ? 0 : Math.atan2(bow - stern, L * 0.8)) - pitch) * Math.min(1, dt * 2);
      tilt.rotation.set(roll * up + (1 - up) * 0.85 + Math.sin(time * 1.1) * 0.035, 0, pitch * up + Math.sin(time * 0.8) * 0.02);
      uTime.value = time;
      uWind.value = Math.min(1, sp / 18);
      uGlow.value = 0.7 + 0.3 * Math.sin(time * 1.9);
      for (const h of halos) (h.material as THREE.SpriteMaterial).opacity = (0.5 + 0.18 * Math.sin(time * 3 + h.position.x)) * up;
      group.updateMatrixWorld(true);
      for (let i = 0; i < local.length; i++) api.rail[i].copy(local[i]).applyMatrix4(tilt.matrixWorld);
      const first = !breached && api.lift > 0.42;
      breached ||= first;
      return first;
    },
    dispose() {
      body.geometry.dispose();
      for (const g of sailGeos) g.dispose();
      sailMat.dispose();
      lampGeo.dispose();
      lampMat.dispose();
      tex.dispose();
      for (const h of halos) h.material.dispose();
    },
  };
  return api;
}
