// Campus life: NPC students. Walkers roam the real footpath graph around the player (recycled to stay near),
// stations stand at fixed spots (club tables, chat pairs, benches, open mic, coffee cart), and Spartie roams the quad.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AnimState, Avatar, AvatarLook, Held, HairStyle, TopStyle, BottomStyle, HatStyle, World } from "./contracts";
import { FIRST_NAMES, MAJORS } from "./life-dialogue";
import { goingTo } from "./people-lines";
import type { Proj } from "./life-throwables";

export type NpcRole = "walk" | "sit" | "chat" | "phone" | "frisbee" | "club" | "barista" | "ol" | "perform" | "audience" | "spartie";

export interface NpcTag {
  key: string;
  pos: THREE.Vector3; // label anchor (above head)
  name: string; // just the name; the rest is on the card you get by looking (person-card.ts)
  bubble: string | null;
}

export interface Npc {
  readonly idx: number;
  readonly key: string;
  name: string;
  major: string; // picks what they talk about; never shown
  seed: number; // stable while they are this person
  going: string; // "Getting lunch at Tink" ("" = just out walking)
  readonly avatar: Avatar;
  readonly role: NpcRole;
  active: boolean;
  visible: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  anim: AnimState;
  baseAnim: AnimState; // what a station does when idle
  held: Held;
  baseHeld: Held;
  // walking on the graph
  a: number;
  b: number;
  prev: number;
  goal: number;
  off: number;
  walkSpeed: number;
  pause: number;
  // station home
  homeX: number;
  homeZ: number;
  homeYaw: number;
  partner: number;
  // talking / reactions
  bubble: string | null;
  bubbleT: number;
  talkT: number; // facing the player in conversation
  emoteT: number;
  stunT: number;
  chatT: number; // chat-pair turn timer
  lineSeed: number;
  met: boolean;
  pinned: boolean; // quest target: never recycle
  // frisbee
  disc: Proj | null;
  throwT: number;
  throwTo: number; // npc idx, or -1 = player
  chaseT: number;
  cx: number;
  cz: number;
  updAcc: number;
  readonly tag: NpcTag;
  meta: string; // e.g. club name
  near: number; // only there within this far (a club fair student has a baked twin beyond it)
}

// Deterministic look from a seed (own copy so life does not import avatar.ts).
const SKIN = ["#f6d7c3", "#eac0a0", "#d9a27e", "#c68a62", "#a56b46", "#7d4f32", "#5a3824", "#f1c9a5"];
const HAIRC = ["#1a1412", "#2b1d14", "#4a3020", "#6b4423", "#a0703c", "#d9b26a", "#1a1a1a", "#3a2a1a", "#8b2e1c"];
const HAIRS: HairStyle[] = ["buzz", "short", "curly", "afro", "long", "bun", "ponytail", "short", "long", "bald"];
const TOPS: TopStyle[] = ["hoodie", "tee", "jacket", "puffer", "sweater", "hoodie", "tee", "jersey"];
const TOPC = ["#0a304e", "#626262", "#ffffff", "#1d4f91", "#8b0000", "#2f4f4f", "#c8a165", "#111111", "#6a8caf", "#3c6e47", "#7a3b69", "#e0e0e0"];
const BOTS: BottomStyle[] = ["jeans", "joggers", "jeans", "shorts", "skirt", "joggers"];
const BOTC = ["#2c3e66", "#1c1c1c", "#4a4a4a", "#6b5b45", "#24324f", "#8a7f70"];
const HATS: HatStyle[] = ["none", "none", "none", "beanie", "cap", "none", "earmuffs"];

function rnd(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
export function npcLook(seed: number, winter: boolean): AvatarLook {
  const r = rnd(seed + 17);
  const p = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length) % a.length];
  const prints: AvatarLook["topPrint"][] = ["none", "none", "case", "cwru", "spartans", "thinkbox", "none", "number"];
  let top = p(TOPS);
  if (winter && r() < 0.6) top = r() < 0.5 ? "puffer" : "jacket";
  let hat = p(HATS);
  if (winter && r() < 0.5) hat = r() < 0.6 ? "beanie" : "earmuffs";
  return {
    skin: p(SKIN),
    hair: p(HAIRS),
    hairColor: p(HAIRC),
    top,
    topColor: p(TOPC),
    topPrint: p(prints),
    bottom: p(BOTS),
    bottomColor: p(BOTC),
    shoes: r() < 0.5 ? "#f2f2f2" : p(["#222222", "#7a4a2a", "#3355aa"]),
    hat,
    hatColor: p(["#0a304e", "#8b0000", "#222222", "#c8a165", "#ffffff"]),
    backpack: r() < 0.55,
    glasses: r() < 0.3,
  };
}

export const SPARTIE_LOOK: AvatarLook = {
  skin: "#f0c8a0",
  hair: "bald",
  hairColor: "#000000",
  top: "jersey",
  topColor: "#0a304e",
  topPrint: "spartans",
  bottom: "shorts",
  bottomColor: "#0a304e",
  shoes: "#ffffff",
  hat: "none",
  hatColor: "#000000",
  backpack: false,
  glasses: false,
};

// Spartan helmet: gold dome, cheek guards, blue horsehair crest. Added on top of the avatar head.
function buildHelmet(headY: number): THREE.Group {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: "#d4a62a", metalness: 0.75, roughness: 0.3 });
  const blue = new THREE.MeshStandardMaterial({ color: "#123f8a", roughness: 0.85 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), gold);
  dome.scale.set(1, 1.05, 1.12);
  g.add(dome);
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.17, 0.13), gold);
    cheek.position.set(s * 0.145, -0.09, -0.06);
    cheek.rotation.z = s * 0.12;
    g.add(cheek);
  }
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.12, 0.03), gold);
  nose.position.set(0, -0.06, -0.185);
  g.add(nose);
  const brow = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.018, 6, 24, Math.PI), gold);
  brow.rotation.set(Math.PI / 2, 0, Math.PI);
  brow.position.set(0, 0.0, 0);
  g.add(brow);
  // crest: arc of bristle blocks front to back
  const K = 13;
  for (let i = 0; i < K; i++) {
    const a = -1.25 + (2.5 * i) / (K - 1);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.06), blue);
    b.position.set(0, Math.cos(a) * 0.2 + 0.03, Math.sin(a) * 0.22);
    b.rotation.x = a;
    g.add(b);
  }
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.3), gold);
  stem.position.set(0, 0.17, 0);
  g.add(stem);
  // one mesh per material: 19 little parts cost 38 draw calls a frame
  const out = new THREE.Group();
  for (const mat of [gold, blue]) {
    const parts = g.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).material === mat).map((o) => {
      o.updateMatrix();
      return o.geometry.applyMatrix4(o.matrix);
    });
    const mesh = new THREE.Mesh(mergeGeometries(parts)!, mat);
    for (const p of parts) p.dispose();
    mesh.castShadow = true;
    out.add(mesh);
  }
  out.position.y = headY;
  return out;
}

export interface NpcSystem {
  readonly list: readonly Npc[];
  readonly spartie: Npc;
  readonly graphNodes: number;
  addStation(role: NpcRole, x: number, z: number, yaw: number, opts?: { name?: string; major?: string; anim?: AnimState; held?: Held; meta?: string; seed?: number; near?: number }): Npc;
  pair(a: Npc, b: Npc): void;
  // walkers budget for the time of day; called each frame
  update(dt: number, px: number, pz: number, pyaw: number, hours: number): void;
  say(n: Npc, text: string, secs?: number): void;
  faceTo(n: Npc, x: number, z: number): void;
  randomWalkerNear(px: number, pz: number, minD: number, maxD: number): Npc | null;
  tags(px: number, pz: number, maxD: number): readonly NpcTag[];
  dispose(): void;
}

const VIS = 115; // avatar visible within this distance
const RECYCLE = 165;
const MAX_WALKERS = 22;

export function* createNpcs(group: THREE.Group, world: World, mkAvatar: (look: AvatarLook) => Avatar, winter: boolean): Generator<void, NpcSystem, void> {
  // ---------------- footpath graph ----------------
  const nx: number[] = [], nz: number[] = [];
  const adj: number[][] = [];
  const keyOf = new Map<number, number>();
  const b = world.data.bounds;
  const nodeAt = (x: number, z: number): number => {
    const k = Math.round(x + 5000) * 20000 + Math.round(z + 5000);
    let i = keyOf.get(k);
    if (i === undefined) {
      i = nx.length;
      nx.push(x);
      nz.push(z);
      adj.push([]);
      keyOf.set(k, i);
    }
    return i;
  };
  const link = (i: number, j: number) => {
    if (i === j) return;
    if (!adj[i].includes(j)) adj[i].push(j);
    if (!adj[j].includes(i)) adj[j].push(i);
  };
  const usePaths = world.data.paths.filter((p) => p.kind === "footway" || p.kind === "steps" || p.kind === "cycleway" || p.kind === "service");
  const src = usePaths.length > 20 ? usePaths : world.data.paths.filter((p) => p.kind !== "rail");
  for (const p of src) {
    let prev = -1;
    for (let k = 0; k < p.pts.length; k++) {
      const [x, z] = p.pts[k];
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) {
        prev = -1;
        continue;
      }
      if (prev >= 0) {
        // subdivide long segments so nodes are <= 14 m apart
        const px = nx[prev], pz = nz[prev];
        const L = Math.hypot(x - px, z - pz);
        const steps = Math.floor(L / 14);
        let last = prev;
        for (let s = 1; s <= steps; s++) {
          const t = s / (steps + 1);
          const m = nodeAt(px + (x - px) * t, pz + (z - pz) * t);
          link(last, m);
          last = m;
        }
        const cur = nodeAt(x, z);
        link(last, cur);
        prev = cur;
      } else prev = nodeAt(x, z);
    }
  }
  const nodeCount = nx.length;
  // Fallback: no paths -> a ring of zone centers.
  if (nodeCount < 4) {
    const zs = world.data.zones;
    for (let i = 0; i < zs.length; i++) nodeAt(zs[i].x, zs[i].z);
    for (let i = 0; i < zs.length; i++) link(i, (i + 1) % zs.length);
  }
  const N = nx.length;

  // ---------------- NPC objects ----------------
  const list: Npc[] = [];
  let nameSeed = Math.floor(Math.random() * 1000);
  const majors = Object.keys(MAJORS);
  const newIdentity = (n: Npc) => {
    nameSeed++;
    // a first name nobody active is using
    let name = FIRST_NAMES[0];
    for (let k = 0; k < 12; k++) {
      name = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
      let used = false;
      for (const o of list) if (o !== n && o.name === name) { used = true; break; }
      if (!used) break;
    }
    n.name = name;
    n.major = majors[Math.floor(Math.random() * majors.length)];
    n.seed = Math.floor(Math.random() * 1e6);
    n.tag.name = n.name;
    n.met = false;
    n.lineSeed = Math.floor(Math.random() * 1000);
  };

  const make = (role: NpcRole, look: AvatarLook): Npc => {
    const avatar = mkAvatar(look);
    avatar.root.visible = false;
    group.add(avatar.root);
    const idx = list.length;
    const n: Npc = {
      idx, key: `npc-${idx}`, name: "", major: "", seed: 0, going: "", avatar, role, active: false, visible: false,
      x: 0, y: 0, z: 0, yaw: 0, speed: 0, anim: "idle", baseAnim: "idle", held: "none", baseHeld: "none",
      a: 0, b: 0, prev: -1, goal: 0, off: 0, walkSpeed: 1.35, pause: 0,
      homeX: 0, homeZ: 0, homeYaw: 0, partner: -1,
      bubble: null, bubbleT: 0, talkT: 0, emoteT: 0, stunT: 0, chatT: 2 + Math.random() * 6, lineSeed: 0, met: false, pinned: false,
      disc: null, throwT: 0, throwTo: -1, chaseT: 0, cx: 0, cz: 0, updAcc: 0,
      tag: { key: `npc-${idx}`, pos: new THREE.Vector3(), name: "", bubble: null },
      meta: "",
      near: VIS,
    };
    list.push(n);
    return n;
  };

  // Spartie first (index 0).
  const spartie = make("spartie", SPARTIE_LOOK);
  spartie.name = "Spartie";
  spartie.major = "Mascot";
  spartie.tag.name = spartie.name;
  spartie.avatar.root.scale.setScalar(1.08);
  const helmet = buildHelmet(spartie.avatar.height - 0.13);
  spartie.avatar.root.add(helmet);

  // Walkers.
  const walkers: Npc[] = [];
  for (let i = 0; i < MAX_WALKERS; i++) {
    yield;
    const n = make("walk", npcLook(1000 + i * 31, winter));
    newIdentity(n);
    n.off = (Math.random() - 0.5) * 1.6;
    n.walkSpeed = 1.2 + Math.random() * 0.45;
    const r = Math.random();
    n.baseHeld = r < 0.3 ? "phone" : r < 0.45 ? "coffee" : r < 0.55 ? "book" : "none";
    n.held = n.baseHeld;
    n.avatar.setHeld(n.held);
    walkers.push(n);
  }

  const dist2 = (i: number, x: number, z: number) => (nx[i] - x) ** 2 + (nz[i] - z) ** 2;
  const randomNode = (px: number, pz: number, rMin: number, rMax: number, pyaw: number, preferBehind: boolean): number => {
    let best = -1;
    for (let k = 0; k < 24; k++) {
      const i = Math.floor(Math.random() * N);
      const d = Math.sqrt(dist2(i, px, pz));
      if (d < rMin || d > rMax || adj[i].length === 0) continue;
      if (preferBehind && k < 16) {
        // forward = (-sin, -cos)
        const fx = -Math.sin(pyaw), fz = -Math.cos(pyaw);
        const dot = ((nx[i] - px) * fx + (nz[i] - pz) * fz) / (d || 1);
        if (dot > 0.2 && d < 100) continue;
      }
      best = i;
      break;
    }
    return best;
  };
  // Somewhere they would really go at this hour, not too far off, and say so on their card.
  const zoneNode = new Map<string, number>();
  let hour = 12;
  const pickGoal = (n: Npc) => {
    const zs = world.data.zones;
    n.going = "";
    if (zs.length && Math.random() < 0.85) {
      for (let k = 0; k < 14; k++) {
        const z = zs[Math.floor(Math.random() * zs.length)];
        const d = Math.hypot(z.x - n.x, z.z - n.z);
        if (d < 60 || d > 620) continue;
        const going = goingTo(z, hour, n.seed);
        if (!going) continue;
        let node = zoneNode.get(z.id);
        if (node === undefined) {
          node = 0;
          for (let i = 1; i < N; i++) if (dist2(i, z.x, z.z) < dist2(node, z.x, z.z)) node = i;
          zoneNode.set(z.id, node);
        }
        n.goal = node;
        n.going = going;
        return;
      }
    }
    n.goal = Math.floor(Math.random() * N);
  };
  const spawnWalker = (n: Npc, node: number) => {
    n.a = node;
    n.prev = -1;
    n.b = adj[node].length ? adj[node][Math.floor(Math.random() * adj[node].length)] : node;
    const t = Math.random();
    n.x = nx[node] + (nx[n.b] - nx[node]) * t;
    n.z = nz[node] + (nz[n.b] - nz[node]) * t;
    n.y = world.heightAt(n.x, n.z);
    n.active = true;
    n.pause = 0;
    n.talkT = n.stunT = n.emoteT = 0;
    n.bubble = null;
    pickGoal(n);
  };
  const nextNode = (n: Npc) => {
    const nb = adj[n.b];
    if (!nb.length) {
      n.prev = n.b;
      return;
    }
    let choice = -1;
    if (nb.length === 1) choice = nb[0];
    else if (Math.random() < 0.82) {
      let bd = Infinity;
      for (const j of nb) {
        if (j === n.a) continue;
        const d = dist2(j, nx[n.goal], nz[n.goal]);
        if (d < bd) { bd = d; choice = j; }
      }
    }
    if (choice < 0) {
      for (let k = 0; k < 4; k++) {
        choice = nb[Math.floor(Math.random() * nb.length)];
        if (choice !== n.a) break;
      }
    }
    n.prev = n.a;
    n.a = n.b;
    n.b = choice;
    if (dist2(n.a, nx[n.goal], nz[n.goal]) < 20 * 20) {
      pickGoal(n);
      if (Math.random() < 0.45) n.pause = 3 + Math.random() * 9; // stop and check the phone
    }
  };

  const say = (n: Npc, text: string, secs = 4.5) => {
    n.bubble = text;
    n.bubbleT = secs;
  };
  const faceTo = (n: Npc, x: number, z: number) => {
    n.yaw = Math.atan2(-(x - n.x), -(z - n.z));
  };
  const turnToward = (n: Npc, want: number, dt: number, rate: number) => {
    let d = want - n.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    n.yaw += d * Math.min(1, dt * rate);
  };

  let inited = false;
  let spartieTx = 0, spartieTz = 0, spartieT = 0;
  const bump = new THREE.Vector3();
  const tagOut: NpcTag[] = [];

  const sys: NpcSystem = {
    list,
    spartie,
    graphNodes: N,
    addStation(role, x, z, yaw, opts = {}) {
      const n = make(role, npcLook(opts.seed ?? 5000 + list.length * 17, winter));
      newIdentity(n);
      if (opts.name) n.name = opts.name;
      if (opts.major) n.major = opts.major;
      n.tag.name = n.name;
      n.homeX = n.x = x;
      n.homeZ = n.z = z;
      n.homeYaw = n.yaw = yaw;
      n.y = world.heightAt(x, z);
      n.baseAnim = n.anim = opts.anim ?? "idle";
      n.baseHeld = n.held = opts.held ?? "none";
      n.avatar.setHeld(n.held);
      n.meta = opts.meta ?? "";
      n.near = opts.near ?? VIS;
      n.active = true;
      return n;
    },
    pair(a, c) {
      a.partner = c.idx;
      c.partner = a.idx;
    },
    say,
    faceTo,
    update(dt, px, pz, pyaw, hours) {
      hour = hours;
      // ---- walker budget by schedule ----
      const min = (hours % 1) * 60;
      const classChange = hours >= 8 && hours < 18 && (min >= 48 || min < 4);
      const night = hours < 6.5 || hours >= 23;
      const want = night ? 5 : classChange ? MAX_WALKERS : hours >= 20 ? 11 : 16;
      if (!inited) {
        inited = true;
        for (let i = 0; i < want; i++) {
          const node = randomNode(px, pz, 6, 110, pyaw, false);
          if (node >= 0) spawnWalker(walkers[i], node);
        }
        spartieTx = spartie.homeX;
        spartieTz = spartie.homeZ;
      }
      let activeW = 0;
      for (const w of walkers) if (w.active) activeW++;
      if (activeW < want) {
        for (const w of walkers)
          if (!w.active) {
            const node = randomNode(px, pz, 45, 120, pyaw, true);
            if (node >= 0) {
              newIdentity(w);
              spawnWalker(w, node);
            }
            break;
          }
      }

      for (const n of list) {
        if (!n.active) continue;
        const dpx = px - n.x, dpz = pz - n.z;
        const dp = Math.hypot(dpx, dpz);
        if (n.bubbleT > 0) {
          n.bubbleT -= dt;
          if (n.bubbleT <= 0) n.bubble = null;
        }
        // recycle far walkers (or retire one if over budget and out of sight)
        if (n.role === "walk" && !n.pinned && (dp > RECYCLE || (activeW > want && dp > VIS))) {
          if (activeW > want) {
            n.active = false;
            n.avatar.root.visible = false;
            n.visible = false;
            activeW--;
            continue;
          }
          const node = randomNode(px, pz, 50, 125, pyaw, true);
          if (node >= 0) {
            newIdentity(n);
            spawnWalker(n, node);
          }
          continue;
        }
        const far = dp > n.near;
        if (far && n.role !== "walk" && n.role !== "spartie") {
          // stations do nothing out of sight
          if (n.visible) {
            n.visible = false;
            n.avatar.root.visible = false;
          }
          continue;
        }

        let anim: AnimState = n.baseAnim;
        let speed = 0;
        if (n.stunT > 0) {
          n.stunT -= dt;
          anim = "hit";
        } else if (n.talkT > 0) {
          n.talkT -= dt;
          turnToward(n, Math.atan2(-dpx, -dpz), dt, 8);
          anim = n.emoteT > 0 ? "cheer" : n.role === "sit" ? "sit" : "talk";
          if (n.talkT <= 0 && n.role !== "walk" && n.role !== "spartie") n.yaw = n.homeYaw;
        } else if (n.emoteT > 0) {
          n.emoteT -= dt;
          anim = n.anim; // keep the chosen emote
        } else if (n.disc) {
          // holding a frisbee: wind up and throw (handled by life.ts when throwT <= 0)
          n.throwT -= dt;
          anim = n.throwT < 0.35 ? "throw" : "idle";
        } else if (n.chaseT > 0) {
          // chasing a frisbee to (cx, cz), set by life.ts
          n.chaseT -= dt;
          const dx = n.cx - n.x, dz = n.cz - n.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.3) {
            speed = 3.6;
            const s = Math.min(d, speed * dt);
            n.x += (dx / d) * s;
            n.z += (dz / d) * s;
            turnToward(n, Math.atan2(-dx, -dz), dt, 8);
            anim = "run";
          } else anim = "idle";
        } else if (n.role === "walk") {
          if (n.pause > 0) {
            n.pause -= dt;
            anim = "idle";
            if (n.held === "none" && n.pause > 1) {
              n.held = "phone";
              n.avatar.setHeld("phone");
            }
          } else {
            if (n.held !== n.baseHeld) {
              n.held = n.baseHeld;
              n.avatar.setHeld(n.held);
            }
            // yield to the player standing in the way
            const ahead = dpx * -Math.sin(n.yaw) + dpz * -Math.cos(n.yaw);
            if (dp < 1.4 && ahead > 0.3) {
              anim = "idle";
            } else {
              // move toward node b with a lateral offset
              const ax = nx[n.a], az = nz[n.a], bx = nx[n.b], bz = nz[n.b];
              const sx = bx - ax, sz = bz - az;
              const L = Math.hypot(sx, sz) || 1;
              const tx = bx + (-sz / L) * n.off, tz = bz + (sx / L) * n.off;
              const dx = tx - n.x, dz = tz - n.z;
              const d = Math.hypot(dx, dz);
              speed = n.walkSpeed * (n.held === "phone" ? 0.85 : 1);
              if (d < 0.5) nextNode(n);
              else {
                const s = Math.min(d, speed * dt);
                n.x += (dx / d) * s;
                n.z += (dz / d) * s;
                turnToward(n, Math.atan2(-dx, -dz), dt, 6);
              }
              anim = "walk";
            }
          }
        } else if (n.role === "spartie") {
          spartieT -= dt;
          const dx = spartieTx - n.x, dz = spartieTz - n.z;
          const d = Math.hypot(dx, dz);
          if (dp < 7 && dp > 1.2) {
            // notices the player: turn and wave now and then
            turnToward(n, Math.atan2(-dpx, -dpz), dt, 5);
            anim = spartieT < 1.5 ? "wave" : "idle";
            if (spartieT <= 0) spartieT = 6;
          } else if (d > 0.6) {
            speed = 1.25;
            const s = Math.min(d, speed * dt);
            n.x += (dx / d) * s;
            n.z += (dz / d) * s;
            // around the booths, not through them; stuck against one, he goes somewhere else
            bump.set(n.x, n.y + 0.05, n.z);
            if (world.collide(bump, 0.4, 1.7)) {
              n.x = bump.x;
              n.z = bump.z;
              if (spartieT < -4) spartieTx = n.x, spartieTz = n.z;
            }
            turnToward(n, Math.atan2(-dx, -dz), dt, 5);
            anim = "walk";
          } else if (spartieT <= 0) {
            // new roam target near home, or a little show
            if (Math.random() < 0.4) {
              n.anim = (["flex", "dance", "cheer", "wave"] as const)[Math.floor(Math.random() * 4)];
              n.emoteT = 2.5;
              anim = n.anim;
            }
            const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 16;
            const tx = n.homeX + Math.cos(a) * r, tz = n.homeZ + Math.sin(a) * r;
            const s = world.surfaceAt(tx, tz);
            if (s !== "water" && s !== "road") {
              spartieTx = tx;
              spartieTz = tz;
            }
            spartieT = 3 + Math.random() * 4;
          } else anim = "idle";
        } else if (n.role === "frisbee") {
          // walk back home after a catch
          const dx = n.homeX - n.x, dz = n.homeZ - n.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.5) {
            speed = 1.8;
            const s = Math.min(d, speed * dt);
            n.x += (dx / d) * s;
            n.z += (dz / d) * s;
            turnToward(n, Math.atan2(-dx, -dz), dt, 6);
            anim = "walk";
          } else {
            const p = n.partner >= 0 ? list[n.partner] : null;
            if (p) turnToward(n, Math.atan2(-(p.x - n.x), -(p.z - n.z)), dt, 4);
            anim = "idle";
          }
        } else {
          // stations: chat pairs take turns, audience claps, performer sings
          if (n.role === "chat" || n.role === "club" || n.role === "barista" || n.role === "ol") turnToward(n, n.homeYaw, dt, 3);
          if (n.role === "audience" && Math.sin(n.chatT * 0.7 + n.idx) > 0.92) anim = "clap";
        }

        if (speed > 0 || n.role === "walk" || n.role === "spartie" || n.role === "frisbee") n.y = world.heightAt(n.x, n.z);
        n.anim = n.emoteT > 0 ? n.anim : anim;
        n.speed = speed;

        // visibility + avatar update (lower rate when far)
        const vis = !far;
        if (vis !== n.visible) {
          n.visible = vis;
          n.avatar.root.visible = vis;
        }
        if (vis) {
          n.updAcc += dt;
          const every = dp < 35 ? 0 : dp < 70 ? 1 / 30 : 1 / 15;
          if (n.updAcc >= every) {
            n.avatar.root.position.set(n.x, n.y, n.z);
            n.avatar.root.rotation.y = n.yaw;
            n.avatar.update(n.updAcc, n.anim, speed);
            n.updAcc = 0;
          }
        }
      }
      for (const n of list) if (n.active) n.chatT += dt;
    },
    randomWalkerNear(px, pz, minD, maxD) {
      let best: Npc | null = null;
      for (const n of walkers) {
        if (!n.active || n.pinned) continue;
        const d = Math.hypot(n.x - px, n.z - pz);
        if (d >= minD && d <= maxD && (!best || Math.random() < 0.5)) best = n;
      }
      return best;
    },
    tags(px, pz, maxD) {
      tagOut.length = 0;
      for (const n of list) {
        if (!n.visible) continue;
        const d = Math.hypot(n.x - px, n.z - pz);
        if (d > maxD && !(n.bubble && d < maxD * 1.5)) continue;
        n.tag.pos.set(n.x, n.y + n.avatar.height * n.avatar.root.scale.y + 0.25, n.z);
        n.tag.bubble = n.bubble;
        tagOut.push(n.tag);
      }
      return tagOut;
    },
    dispose() {
      for (const n of list) {
        group.remove(n.avatar.root);
        n.avatar.dispose();
      }
      helmet.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    },
  };
  return sys;
}
