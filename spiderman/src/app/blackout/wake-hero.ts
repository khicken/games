import * as THREE from "three";
import { createHero } from "../hero";
import type { PartKey } from "../hero-body";
import { halo } from "./wake-fx";

// A plain stand-in hero: work clothes in flat colours, a knit cap, a long scarf, and a glass lamp on the back.

const PAINT: Record<PartKey, string> = {
  torso: "#1d6a6e", pelvis: "#2b2f3b", thigh: "#2b2f3b", shin: "#2b2f3b", upperArm: "#1d6a6e", forearm: "#1d6a6e",
  handL: "#6e4527", handR: "#6e4527", neck: "#c68a63", head: "#c68a63", foot: "#3a2418",
};
const LINKS = 12;
const LINK = 0.11;

export function createWakeHero(scene: THREE.Scene, glow: THREE.Texture) {
  const made = new Map<string, THREE.MeshStandardMaterial>();
  // A little of its own colour, so the figure never turns into a black cut-out against a dark street.
  const paint = (hex: string) => {
    let m = made.get(hex);
    if (!m) made.set(hex, (m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, emissive: hex, emissiveIntensity: 0.07 })));
    return m;
  };
  const hero = createHero((part) => paint(PAINT[part]));

  const part = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  part(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), paint("#d79a26"), hero.head, 0, 0.152, 0.008).scale.set(0.092, 0.092, 0.108);
  part(new THREE.SphereGeometry(0.03, 8, 6), paint("#f0e3c8"), hero.head, 0, 0.248, 0.0);
  part(new THREE.TorusGeometry(0.072, 0.033, 8, 16).rotateX(Math.PI / 2), paint("#b8472a"), hero.spine, 0, 0.475, 0.008);

  // The lamp: a brass cage with a glass heart.
  const brass = new THREE.MeshStandardMaterial({ color: "#c79a47", metalness: 0.8, roughness: 0.32, emissive: "#7a5212", emissiveIntensity: 0.4 });
  const lamp = new THREE.Group();
  lamp.position.set(0, 0.22, -0.215);
  hero.spine.add(lamp);
  const glass = part(new THREE.SphereGeometry(0.1, 20, 14), new THREE.MeshBasicMaterial({ color: "#ffb347", toneMapped: false }), lamp, 0, 0, 0);
  glass.scale.set(1, 1.25, 0.85);
  glass.castShadow = false;
  for (const y of [-0.13, 0.13]) part(new THREE.CylinderGeometry(0.07, 0.085, 0.035, 12), brass, lamp, 0, y, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    part(new THREE.CylinderGeometry(0.008, 0.008, 0.27, 5), brass, lamp, Math.cos(a) * 0.098, 0, Math.sin(a) * 0.084);
  }
  part(new THREE.TorusGeometry(0.035, 0.009, 6, 12), brass, lamp, 0, 0.175, 0);
  const shine = halo(glow, 0xffa530, 0.9);
  shine.renderOrder = 6;
  lamp.add(shine);
  const light = new THREE.PointLight(0xffa24a, 0, 46, 1.5);
  scene.add(light);

  // The scarf: a chain of points that trails behind the neck.
  const pts = Array.from({ length: LINKS }, () => new THREE.Vector3());
  const old = pts.map(() => new THREE.Vector3());
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(LINKS * 2 * 3);
  const idx: number[] = [];
  for (let i = 0; i < LINKS - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const scarf = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: "#d4562c", side: THREE.DoubleSide, roughness: 0.9, emissive: "#d4562c", emissiveIntensity: 0.16 }));
  scarf.frustumCulled = false;
  scene.add(scarf);

  const neck = new THREE.Vector3();
  const at = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const side = new THREE.Vector3();
  const back = new THREE.Vector3();
  let placed = false;
  let flare = 0;

  return {
    hero,
    lampWorld: at,
    flare(k: number) {
      flare = Math.max(flare, k);
    },
    /** `charge` 0..1 builds while airborne; `cue` is the pull of the release window; `dark` 0..1 is the blackout. */
    update(dt: number, t: number, charge: number, cue: number, dark: number, camera: THREE.Camera) {
      flare *= Math.exp(-3.2 * dt);
      const beat = 1 + 0.06 * Math.sin(t * 3.1) + 0.04 * Math.sin(t * 7.7);
      const k = beat * (0.62 + 0.14 * dark + 0.6 * charge + 1.1 * cue + 3 * flare);
      (glass.material as THREE.MeshBasicMaterial).color.setRGB(2.6 * k, 1.25 * k, 0.32 * k);
      shine.scale.setScalar(0.4 + 0.25 * charge + 0.5 * cue + 2.2 * flare + 0.15 * dark);
      shine.material.opacity = 0.45 + 0.35 * dark;
      lamp.getWorldPosition(at);
      back.set(0, 0, -1).transformDirection(hero.root.matrixWorld);
      // Set off the body, so it rims the hero's own back instead of burning it white.
      light.position.copy(at).addScaledVector(back, 1.5);
      light.position.y += 1.3;
      light.intensity = dark * (4.5 + 5 * charge + 24 * flare) * beat;

      hero.spine.localToWorld(neck.set(0.05, 0.47, -0.09));
      const h = Math.min(dt, 1 / 30);
      if (!placed || neck.distanceToSquared(pts[0]) > 60) {
        for (let i = 0; i < LINKS; i++) old[i].copy(pts[i].copy(neck).addScaledVector(back, i * LINK));
        placed = true;
      }
      old[0].copy(pts[0]);
      pts[0].copy(neck);
      for (let i = 1; i < LINKS; i++) {
        const p = pts[i];
        tmp.copy(p).sub(old[i]).multiplyScalar(0.9);
        old[i].copy(p);
        p.add(tmp);
        p.y -= 7 * h * h;
        p.addScaledVector(back, 6 * h * h);
        p.x += Math.sin(t * 9 - i * 0.7) * 2.4 * h * h;
        tmp.copy(p).sub(pts[i - 1]);
        const len = tmp.length() || 1;
        p.copy(pts[i - 1]).addScaledVector(tmp, LINK / len);
      }
      for (let i = 0; i < LINKS; i++) {
        tmp.copy(pts[Math.min(LINKS - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]);
        side.copy(camera.position).sub(pts[i]).cross(tmp).normalize();
        const w = 0.07 - 0.035 * (i / (LINKS - 1));
        const c = pts[i];
        side.multiplyScalar(w);
        pos[i * 6] = c.x + side.x;
        pos[i * 6 + 1] = c.y + side.y;
        pos[i * 6 + 2] = c.z + side.z;
        pos[i * 6 + 3] = c.x - side.x;
        pos[i * 6 + 4] = c.y - side.y;
        pos[i * 6 + 5] = c.z - side.z;
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}
