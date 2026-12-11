// Campus life: find quest places on the real campus data, and build the life props
// (club fair tables, open-mic stage, KSL coffee cart, quest beacon). Runs once at create.

import { softBeam } from "./render-env";
import { face } from "./type";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Collider, World, Zone } from "./contracts";

// Zone ids with name fragments to fall back on when the id is missing.
const ALIASES: Record<string, string[]> = {
  "case-quad": ["case quad", "quad"],
  ksl: ["kelvin smith", "ksl", "library"],
  tink: ["tinkham", "tink", "university center"],
  "wade-lagoon": ["wade lagoon", "lagoon"],
  pbl: ["peter b", "lewis", "weatherhead"],
  severance: ["severance"],
  amasa: ["amasa", "chapel"],
  leutner: ["leutner"],
  fribley: ["fribley"],
  nrv: ["north residential", "nrv"],
  srv: ["south residential", "srv"],
  veale: ["veale"],
  euclid: ["euclid"],
  uptown: ["uptown"],
  thwing: ["thwing"],
  adelbert: ["adelbert"],
  strosacker: ["strosacker"],
  nord: ["nord"],
  glennan: ["glennan"],
  sears: ["think", "sears"],
  iseb: ["iseb", "susi", "interdisciplinary"],
  "mather-quad": ["mather quad", "mather"],
  cma: ["museum of art", "cma", "art museum"],
};

export function findZone(world: World, id: string): Zone | null {
  const z = world.zone(id);
  if (z) return z;
  const keys = ALIASES[id] ?? [id];
  for (const k of keys) for (const zz of world.data.zones) if (zz.name.toLowerCase().includes(k) || zz.id.includes(k)) return zz;
  return null;
}

const tv = new THREE.Vector3();
export function blocked(world: World, x: number, z: number, r: number): boolean {
  tv.set(x, world.heightAt(x, z) + 0.05, z);
  return world.collide(tv, r, 1.7);
}

// Nearest walkable point on a footway/path (not inside a collider) to (x, z). Falls back to an open spot.
export function anchorNear(world: World, x: number, z: number, maxD = 120): { x: number; z: number } {
  let bx = x, bz = z, bd = maxD * maxD;
  const cands: number[] = [];
  for (const p of world.data.paths) {
    if (p.kind === "rail" || p.kind === "major") continue;
    const pts = p.pts;
    for (let i = 0; i + 1 < pts.length; i++) {
      const ax = pts[i][0], az = pts[i][1], cx = pts[i + 1][0], cz = pts[i + 1][1];
      const dx = cx - ax, dz = cz - az;
      const L = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t, qz = az + dz * t;
      const d = (qx - x) ** 2 + (qz - z) ** 2;
      if (d < bd) cands.push(d, qx, qz);
    }
  }
  // Sort candidate triples by distance, take the first that is not blocked.
  const idx: number[] = [];
  for (let i = 0; i < cands.length; i += 3) idx.push(i);
  idx.sort((a, b) => cands[a] - cands[b]);
  for (let k = 0; k < Math.min(idx.length, 60); k++) {
    const i = idx[k];
    if (!blocked(world, cands[i + 1], cands[i + 2], 0.4)) {
      bx = cands[i + 1];
      bz = cands[i + 2];
      return { x: bx, z: bz };
    }
  }
  return findOpen(world, x, z, 0.5, 60);
}

// Spiral search for an open, dry spot of radius r.
export function findOpen(world: World, x: number, z: number, r: number, maxD = 40, avoidPath = false): { x: number; z: number } {
  for (let d = 0; d <= maxD; d += 2) {
    const n = d === 0 ? 1 : Math.max(6, Math.round(d * 1.5));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + d * 0.37;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const s = world.surfaceAt(px, pz);
      if (s === "water" || s === "road") continue;
      if (avoidPath && s === "path") continue;
      if (!blocked(world, px, pz, r)) return { x: px, z: pz };
    }
  }
  return { x, z };
}

// ---------------------------------------------------------------------------------------------
// Canvas text texture (banner/sign).
function textTex(lines: string[], bg: string, fg: string, w = 512, h = 128): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(255,255,255,0.5)";
  g.lineWidth = 6;
  g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = fg;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const n = lines.length;
  for (let i = 0; i < n; i++) {
    const size = i === 0 ? Math.floor(h * (n > 1 ? 0.36 : 0.5)) : Math.floor(h * 0.22);
    g.font = `800 ${size}px ${face("block")}`;
    let s = size;
    while (g.measureText(lines[i]).width > w - 40 && s > 10) {
      s -= 2;
      g.font = `800 ${s}px ${face("block")}`;
    }
    g.fillText(lines[i], w / 2, (h * (i + 0.5)) / n + (n > 1 && i === 0 ? 4 : 0));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export interface Built {
  group: THREE.Group;
  colliders: Collider[];
  dispose(): void;
}

function boxAt(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

// A world-axis collider for a box of size (w, d) centered at (x, z), rotated by yaw (uses the rotated bounds).
function colliderFor(x: number, y0: number, z: number, w: number, h: number, d: number, yaw: number): Collider {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const hx = (w * c + d * s) / 2, hz = (w * s + d * c) / 2;
  return { minX: x - hx, maxX: x + hx, minY: y0, maxY: y0 + h, minZ: z - hz, maxZ: z + hz };
}

const shared = {
  wood: null as THREE.MeshStandardMaterial | null,
  metal: null as THREE.MeshStandardMaterial | null,
  dark: null as THREE.MeshStandardMaterial | null,
};
function mats() {
  shared.wood ??= new THREE.MeshStandardMaterial({ color: "#8a5a35", roughness: 0.8 });
  shared.metal ??= new THREE.MeshStandardMaterial({ color: "#9aa3ab", roughness: 0.4, metalness: 0.6 });
  shared.dark ??= new THREE.MeshStandardMaterial({ color: "#222428", roughness: 0.7 });
  return shared as { wood: THREE.MeshStandardMaterial; metal: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial };
}

// Club fair table: cloth-covered folding table + upright banner with the club name.
export function buildClubTable(world: World, x: number, z: number, yaw: number, name: string, color: string): Built {
  const g = new THREE.Group();
  const y0 = world.heightAt(x, z);
  g.position.set(x, y0, z);
  g.rotation.y = yaw;
  const m = mats();
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const top = new THREE.Mesh(boxAt(1.9, 0.76, 0.8, 0, 0.38, 0), cloth);
  top.castShadow = top.receiveShadow = true;
  g.add(top);
  // banner on two poles behind the table (behind = +z local since the table faces -z)
  const poles = new THREE.Mesh(mergeGeometries([boxAt(0.04, 2.2, 0.04, -0.85, 1.1, 0.55), boxAt(0.04, 2.2, 0.04, 0.85, 1.1, 0.55)])!, m.metal);
  g.add(poles);
  const tex = textTex([name, "SIGN UP!"], color, "#ffffff");
  const bannerMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.48), bannerMat);
  banner.position.set(0, 1.9, 0.53);
  const bBack = new THREE.Mesh(boxAt(1.82, 0.5, 0.02, 0, 1.9, 0.55), cloth);
  g.add(bBack);
  banner.rotation.y = Math.PI; // plane faces +z by default; visitors stand on the -z side
  g.add(banner);
  // flyers + a candy bowl
  const flyers = new THREE.Mesh(mergeGeometries([boxAt(0.22, 0.01, 0.3, -0.5, 0.765, -0.1), boxAt(0.22, 0.01, 0.3, -0.2, 0.765, -0.05)])!, new THREE.MeshStandardMaterial({ color: "#f2f2ee" }));
  g.add(flyers);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.08, 10), new THREE.MeshStandardMaterial({ color: "#e8c547", roughness: 0.5 }));
  bowl.position.set(0.5, 0.8, -0.05);
  g.add(bowl);
  return {
    group: g,
    colliders: [colliderFor(x, y0, z, 1.9, 0.76, 0.8, yaw)],
    dispose() {
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (o.material !== m.metal) (o.material as THREE.Material).dispose();
        }
      });
      tex.dispose();
    },
  };
}

// Open mic stage near Thwing: platform, mic stand, speakers, a sign, rows of chairs in front.
export function buildStage(world: World, x: number, z: number, yaw: number): Built & { seats: { x: number; z: number; yaw: number }[]; mic: { x: number; z: number } } {
  const g = new THREE.Group();
  const y0 = world.heightAt(x, z);
  g.position.set(x, y0, z);
  g.rotation.y = yaw;
  const m = mats();
  const deckMat = new THREE.MeshStandardMaterial({ color: "#3b2a20", roughness: 0.85 });
  const deck = new THREE.Mesh(boxAt(5, 0.45, 3.2, 0, 0.225, 0), deckMat);
  deck.castShadow = deck.receiveShadow = true;
  g.add(deck);
  const trim = new THREE.Mesh(boxAt(5.05, 0.08, 0.06, 0, 0.42, -1.6), new THREE.MeshStandardMaterial({ color: "#f0c040", emissive: "#f0c040", emissiveIntensity: 0.6 }));
  g.add(trim);
  const stand = new THREE.Mesh(mergeGeometries([boxAt(0.03, 1.4, 0.03, 0, 0.45 + 0.7, -0.6), boxAt(0.3, 0.02, 0.3, 0, 0.46, -0.6)])!, m.metal);
  g.add(stand);
  const mic = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), m.dark);
  mic.position.set(0, 1.88, -0.65);
  g.add(mic);
  const spk = new THREE.Mesh(mergeGeometries([boxAt(0.6, 1.0, 0.5, -2.1, 0.95, -0.9), boxAt(0.6, 1.0, 0.5, 2.1, 0.95, -0.9)])!, m.dark);
  spk.castShadow = true;
  g.add(spk);
  // back wall with sign
  const tex = textTex(["OPEN MIC", "@ THWING  ·  ALL WELCOME"], "#1c2b4a", "#ffd35a", 512, 160);
  const signMat = new THREE.MeshStandardMaterial({ map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.35 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.3), signMat);
  sign.position.set(0, 2.6, 1.55);
  sign.rotation.y = Math.PI;
  g.add(sign);
  const backing = new THREE.Mesh(boxAt(4.3, 1.4, 0.04, 0, 2.6, 1.58), m.dark);
  g.add(backing);
  const back = new THREE.Mesh(mergeGeometries([boxAt(0.08, 3.3, 0.08, -2.3, 1.65, 1.58), boxAt(0.08, 3.3, 0.08, 2.3, 1.65, 1.58)])!, m.metal);
  g.add(back);
  // string lights: small emissive spheres
  const bulbs: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    bulbs.push(boxAt(0.07, 0.07, 0.07, -2.3 + t * 4.6, 3.25 - Math.sin(t * Math.PI) * 0.25, 1.5));
  }
  const bulbMat = new THREE.MeshStandardMaterial({ color: "#fff2c0", emissive: "#ffd27a", emissiveIntensity: 1.4 });
  g.add(new THREE.Mesh(mergeGeometries(bulbs)!, bulbMat));
  for (const b of bulbs) b.dispose();
  // chairs in front (front = -z local)
  const seatsLocal: [number, number][] = [[-1.6, -3.4], [-0.55, -3.4], [0.55, -3.4], [1.6, -3.4], [-1.1, -4.6], [0, -4.6], [1.1, -4.6]];
  const chairGeo: THREE.BufferGeometry[] = [];
  for (const [cx, cz] of seatsLocal) {
    chairGeo.push(boxAt(0.46, 0.05, 0.44, cx, 0.45, cz), boxAt(0.46, 0.5, 0.05, cx, 0.7, cz + 0.2), boxAt(0.04, 0.45, 0.04, cx - 0.2, 0.225, cz - 0.18), boxAt(0.04, 0.45, 0.04, cx + 0.2, 0.225, cz - 0.18), boxAt(0.04, 0.45, 0.04, cx - 0.2, 0.225, cz + 0.18), boxAt(0.04, 0.45, 0.04, cx + 0.2, 0.225, cz + 0.18));
  }
  const chairs = new THREE.Mesh(mergeGeometries(chairGeo)!, new THREE.MeshStandardMaterial({ color: "#c8102e", roughness: 0.6 }));
  chairs.castShadow = true;
  g.add(chairs);
  for (const c of chairGeo) c.dispose();
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const toWorld = (lx: number, lz: number) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  const seats = seatsLocal.map(([lx, lz]) => ({ ...toWorld(lx, lz), yaw: yaw + Math.PI })); // seats face the stage (+z local)
  return {
    group: g,
    seats,
    mic: toWorld(0, -0.3),
    colliders: [colliderFor(x, y0, z, 5, 0.45, 3.2, yaw)],
    dispose() {
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (o.material !== m.metal && o.material !== m.dark) (o.material as THREE.Material).dispose();
        }
      });
      tex.dispose();
    },
  };
}

// KSL coffee cart: green kiosk with an awning and a sign.
export function buildCart(world: World, x: number, z: number, yaw: number): Built {
  const g = new THREE.Group();
  const y0 = world.heightAt(x, z);
  g.position.set(x, y0, z);
  g.rotation.y = yaw;
  const m = mats();
  const green = new THREE.MeshStandardMaterial({ color: "#0b6b45", roughness: 0.6 });
  const body = new THREE.Mesh(boxAt(1.8, 1.05, 0.9, 0, 0.525, 0), green);
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  const counter = new THREE.Mesh(boxAt(1.9, 0.05, 1.0, 0, 1.07, 0), new THREE.MeshStandardMaterial({ color: "#d9d4c7", roughness: 0.5 }));
  g.add(counter);
  const posts = new THREE.Mesh(mergeGeometries([boxAt(0.05, 1.3, 0.05, -0.85, 1.7, 0.4), boxAt(0.05, 1.3, 0.05, 0.85, 1.7, 0.4)])!, m.metal);
  g.add(posts);
  const awnTex = document.createElement("canvas");
  awnTex.width = 64;
  awnTex.height = 8;
  const ag = awnTex.getContext("2d")!;
  for (let i = 0; i < 8; i++) {
    ag.fillStyle = i % 2 ? "#f4efe4" : "#0b6b45";
    ag.fillRect(i * 8, 0, 8, 8);
  }
  const at = new THREE.CanvasTexture(awnTex);
  at.colorSpace = THREE.SRGBColorSpace;
  const awning = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 1.3), new THREE.MeshStandardMaterial({ map: at, roughness: 0.8 }));
  awning.position.set(0, 2.38, -0.05);
  awning.rotation.x = -0.18;
  awning.castShadow = true;
  g.add(awning);
  const tex = textTex(["KSL COFFEE", "Coffee · tea · snacks"], "#0b6b45", "#ffffff", 512, 128);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshStandardMaterial({ map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.25 }));
  sign.position.set(0, 0.62, -0.456);
  sign.rotation.y = Math.PI;
  g.add(sign);
  // cups on the counter
  const cups = new THREE.Mesh(mergeGeometries([0, 1, 2].map((i) => {
    const c = new THREE.CylinderGeometry(0.045, 0.035, 0.13, 8);
    c.translate(-0.5 + i * 0.14, 1.16, -0.25);
    return c;
  }))!, new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 }));
  g.add(cups);
  return {
    group: g,
    colliders: [colliderFor(x, y0, z, 1.8, 1.1, 0.9, yaw)],
    dispose() {
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (o.material !== m.metal) (o.material as THREE.Material).dispose();
        }
      });
      tex.dispose();
      at.dispose();
    },
  };
}

// Quest beacon: tall soft beam + pulsing ground ring at the tracked target. Visible from far away.
export interface Beacon {
  readonly group: THREE.Group;
  set(x: number, y: number, z: number, on: boolean): void;
  update(dt: number, camDist: number): void;
  dispose(): void;
}

export function createBeacon(): Beacon {
  const g = new THREE.Group();
  const beamGeo = new THREE.CylinderGeometry(0.55, 0.55, 80, 16, 1, true);
  beamGeo.translate(0, 40, 0);
  // vertical fade via vertex colors
  const pos = beamGeo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / 80;
    const a = (1 - t) * (1 - t);
    col[i * 3] = a;
    col[i * 3 + 1] = a;
    col[i * 3 + 2] = a;
  }
  beamGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const beamMat = softBeam(new THREE.MeshBasicMaterial({ color: "#ffcf3a", vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.frustumCulled = false;
  beam.renderOrder = 5;
  const ringGeo = new THREE.RingGeometry(1.1, 1.45, 40);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: "#ffd84a", transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.06;
  ring.renderOrder = 5;
  // floating chevron
  const chevGeo = new THREE.ConeGeometry(0.35, 0.6, 4);
  chevGeo.rotateX(Math.PI);
  const chevMat = new THREE.MeshBasicMaterial({ color: "#ffd84a", fog: false });
  const chev = new THREE.Mesh(chevGeo, chevMat);
  g.add(beam, ring, chev);
  g.visible = false;
  let t = 0;
  return {
    group: g,
    set(x, y, z, on) {
      g.visible = on;
      g.position.set(x, y, z);
    },
    update(dt, camDist) {
      t += dt;
      const s = 1 + Math.sin(t * 4) * 0.12;
      ring.scale.set(s, 1, s);
      ringMat.opacity = 0.55 + Math.sin(t * 4) * 0.25;
      chev.position.y = 2.9 + Math.sin(t * 3) * 0.2;
      chev.rotation.y = t * 1.5;
      // wider beam when far so it stays readable; fade when right on top of it
      const w = Math.min(5, Math.max(1, camDist / 40));
      beam.scale.set(w, 1, w);
      beamMat.opacity = camDist < 6 ? 0.15 : 0.55;
    },
    dispose() {
      beamGeo.dispose();
      beamMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      chevGeo.dispose();
      chevMat.dispose();
    },
  };
}

// A floating marker (e.g. "Leutner door", "CMA photo spot"): small glowing diamond. Shared geometry.
export function buildSpot(color: string): THREE.Mesh {
  const geo = new THREE.OctahedronGeometry(0.22);
  const mat = new THREE.MeshBasicMaterial({ color });
  return new THREE.Mesh(geo, mat);
}
