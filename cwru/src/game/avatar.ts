import * as THREE from "three";
import type { AnimState, Avatar, AvatarLook, Held } from "./contracts";
import {
  AVATAR_HEIGHT, B, HIP_Y, BONE_COUNT, BONE_DEFS, acquireLookGeo, avatarMaterial, heldGeo, printMaterial, printPatchGeo,
  releaseLookGeo, restMatrices,
} from "./avatar-geo";
import { C, RIDE, animGroup, computePose, fadeTime, groundOffset, newPose, stepLength } from "./avatar-anim";
import type { PoseCtx } from "./avatar-anim";
import { ENV } from "./render-env";

export { disposeAvatarCache } from "./avatar-geo";

/** Seconds an avatar stays wet after leaving deep water (the last third only damp). */
export const WET_T = 30;
const wetMats: THREE.MeshStandardMaterial[] = [];
/** Shared wet (0) and damp (1) versions of the avatar material: vertex colors darkened, a sheen. */
function wetMaterial(i: 0 | 1): THREE.MeshStandardMaterial {
  if (!wetMats[i]) wetMats[i] = new THREE.MeshStandardMaterial({ vertexColors: true, color: i ? 0xbdbdbd : 0x8c8c8c, roughness: i ? 0.6 : 0.32, metalness: 0 });
  return wetMats[i];
}
export { stepLength, RIDE } from "./avatar-anim";

// Stylized adult student (~7 heads tall, low-poly, flat-shaded clothes): one smooth-skinned vertex-colored mesh
// (+ chest/back print patch, + held item), procedural poses with crossfades and a foot-ground solve.
// Shared material and cached geometry per look (~2.5k triangles), so 16 players + 40 NPCs stay cheap.

// ---------------------------------------------------------------------------------------------
// Look options (avatar editor) and defaults
// ---------------------------------------------------------------------------------------------

export const CWRU = { blue: "#003071", dark: "#09143A", light: "#A6D2E6", white: "#FFFFFF", gray: "#8A8D8F" } as const;

export const LOOK_OPTIONS = {
  skins: ["#FFE3CE", "#F7D3B5", "#EDBE98", "#DDA57A", "#C08455", "#9A623D", "#774A2E", "#55331F"],
  hairStyles: ["short", "buzz", "curly", "afro", "long", "bun", "ponytail", "bald"] as AvatarLook["hair"][],
  hairColors: ["#1E1A18", "#3B2A20", "#5E3D26", "#8A5A35", "#C08A55", "#E0C07A", "#EDE0B8", "#A63A26", "#9AA0AA", "#3E5DA8", "#E07AA9"],
  tops: ["hoodie", "tee", "jersey", "jacket", "puffer", "sweater", "labcoat"] as AvatarLook["top"][],
  prints: ["none", "case", "cwru", "spartans", "thinkbox", "number"] as AvatarLook["topPrint"][],
  bottoms: ["jeans", "joggers", "shorts", "skirt"] as AvatarLook["bottom"][],
  hats: ["none", "beanie", "cap", "earmuffs", "grad"] as AvatarLook["hat"][],
  /** Clothing palette: CWRU brand colors first. */
  palette: [
    CWRU.blue, CWRU.dark, CWRU.light, CWRU.white, CWRU.gray,
    "#2A2A2E", "#C8102E", "#2E7D4F", "#F2C14E", "#E87722", "#7B4FA0", "#F4A6B8", "#5E8C9E", "#D9CBB0", "#8C2F39",
  ],
  bottomColors: ["#3E5F8A", "#2B3F5C", "#1F2430", "#4A4A50", "#8A8D8F", "#C8B994", "#5B4636", "#09143A", "#A6D2E6", "#F4F1EA"],
  shoeColors: ["#F4F1EA", "#1F1F24", "#C8102E", "#003071", "#8A8D8F", "#A6D2E6", "#E87722", "#6B4A32"],
};

export const DEFAULT_LOOK: AvatarLook = {
  skin: "#EDBE98",
  hair: "short",
  hairColor: "#3B2A20",
  top: "hoodie",
  topColor: CWRU.blue,
  topPrint: "case",
  bottom: "jeans",
  bottomColor: "#3E5F8A",
  shoes: "#F4F1EA",
  hat: "none",
  hatColor: CWRU.light,
  backpack: true,
  glasses: false,
};

function mulberry(seed: number) {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A believable random student. Same seed, same look. */
export function randomLook(seed: number): AvatarLook {
  const r = mulberry(seed * 2654435761 + 12345);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length) % a.length];
  const w = <T,>(items: readonly (readonly [T, number])[]) => {
    let s = 0;
    for (const [, k] of items) s += k;
    let x = r() * s;
    for (const [v, k] of items) if ((x -= k) <= 0) return v;
    return items[0][0];
  };
  const top = w<AvatarLook["top"]>([["hoodie", 5], ["tee", 3], ["jersey", 1.2], ["jacket", 2], ["puffer", 2], ["sweater", 2], ["labcoat", 0.6]]);
  const brand = r() < 0.55;
  const topColor = top === "labcoat" ? "#F4F1EA" : brand ? pick([CWRU.blue, CWRU.blue, CWRU.dark, CWRU.light, CWRU.white, CWRU.gray]) : pick(LOOK_OPTIONS.palette);
  const hair = w<AvatarLook["hair"]>([["short", 4], ["buzz", 2], ["curly", 2], ["afro", 1.2], ["long", 3], ["bun", 1.5], ["ponytail", 2], ["bald", 0.4]]);
  const hairColor = r() < 0.06 ? pick(LOOK_OPTIONS.hairColors.slice(7)) : pick(LOOK_OPTIONS.hairColors.slice(0, 7));
  const bottom = w<AvatarLook["bottom"]>([["jeans", 5], ["joggers", 3], ["shorts", 1.5], ["skirt", 1.2]]);
  const hat = w<AvatarLook["hat"]>([["none", 7], ["beanie", 2], ["cap", 1.6], ["earmuffs", 0.6], ["grad", 0.25]]);
  const print = top === "labcoat" || top === "puffer" ? "none"
    : top === "jersey" ? "number"
    : w<AvatarLook["topPrint"]>([["none", 3], ["case", 2.5], ["cwru", 2], ["spartans", 1.5], ["thinkbox", 1], ["number", 0.4]]);
  return {
    skin: pick(LOOK_OPTIONS.skins),
    hair,
    hairColor,
    top,
    topColor,
    topPrint: print,
    bottom,
    bottomColor: pick(LOOK_OPTIONS.bottomColors),
    shoes: pick(LOOK_OPTIONS.shoeColors),
    hat,
    hatColor: pick(LOOK_OPTIONS.palette),
    backpack: r() < 0.45,
    glasses: r() < 0.28,
  };
}

/** Validate a look from the network or storage: whitelist enums, clamp colors. */
export function sanitizeLook(l: Partial<AvatarLook> | null | undefined): AvatarLook {
  const d = DEFAULT_LOOK;
  const hex = (v: unknown, f: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : f);
  const one = <T extends string>(v: unknown, list: readonly T[], f: T) => (list.includes(v as T) ? (v as T) : f);
  const x = l ?? {};
  return {
    skin: hex(x.skin, d.skin),
    hair: one(x.hair, LOOK_OPTIONS.hairStyles, d.hair),
    hairColor: hex(x.hairColor, d.hairColor),
    top: one(x.top, LOOK_OPTIONS.tops, d.top),
    topColor: hex(x.topColor, d.topColor),
    topPrint: one(x.topPrint, LOOK_OPTIONS.prints, d.topPrint),
    bottom: one(x.bottom, LOOK_OPTIONS.bottoms, d.bottom),
    bottomColor: hex(x.bottomColor, d.bottomColor),
    shoes: hex(x.shoes, d.shoes),
    hat: one(x.hat, LOOK_OPTIONS.hats, d.hat),
    hatColor: hex(x.hatColor, d.hatColor),
    backpack: !!x.backpack,
    glasses: !!x.glasses,
  };
}

// ---------------------------------------------------------------------------------------------
// Avatar
// ---------------------------------------------------------------------------------------------

/** createAvatar returns these extras on top of the contracts Avatar. */
export interface AvatarX extends Avatar {
  readonly look: AvatarLook;
  /** Locomotion phase in radians (one stride = 2 pi). */
  readonly phase: number;
  /** Restart the current one-shot (a second jab while already jabbing). */
  trigger(): void;
  /** In the air: 0 no, 1 going up, 2 coming down. Only read by one-shots (a mid-air jab keeps jump legs). */
  setAir(a: 0 | 1 | 2): void;
  /** 0 = sit on the ground; else seat height above the feet (bench ~0.45). */
  setSitHeight(h: number): void;
  /** 0..1 voice level: flaps the mouth (voice chat). */
  setVoice(level: number): void;
  /** Bike crank angle (radians) for the ride pose; once called, the avatar stops integrating its own. See RIDE. */
  setCrank(angle: number): void;
}

const ORDER_ZXY: THREE.EulerOrder = "ZXY";
const ORDER_YXZ: THREE.EulerOrder = "YXZ";
/** Skinned casters share one depth material of their own: three's default one is shared with instanced and plain
 *  meshes, and every switch between the kinds makes it look its shader program up again. */
const SKIN_DEPTH = new THREE.MeshDepthMaterial();
const BIG_SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.35);
let avatarSeq = 0;

function hashLook(l: AvatarLook): number {
  const s = l.topColor + l.skin + l.bottomColor + l.hairColor;
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function createAvatar(lookIn: AvatarLook): AvatarX {
  let look = sanitizeLook(lookIn);
  const root = new THREE.Group();
  root.name = "avatar";

  // skeleton
  const bones: THREE.Bone[] = [];
  for (let i = 0; i < BONE_COUNT; i++) {
    const [p, x, y, z] = BONE_DEFS[i];
    const bn = new THREE.Bone();
    bn.position.set(x, y, z);
    bones.push(bn);
    if (p >= 0) bones[p].add(bn);
  }
  for (const i of [B.shL, B.shR, B.thL, B.thR]) bones[i].rotation.order = ORDER_ZXY;
  for (const i of [B.hips, B.spine, B.chest, B.head]) bones[i].rotation.order = ORDER_YXZ;
  const inv = restMatrices().map((m) => m.clone().invert());
  const skeleton = new THREE.Skeleton(bones, inv);

  let wetT = 0, wetLevel = 0;
  let geo = acquireLookGeo(look);
  const mesh = new THREE.SkinnedMesh(geo.g, avatarMaterial());
  mesh.add(bones[0]);
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.boundingSphere = BIG_SPHERE.clone();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = SKIN_DEPTH;
  root.add(mesh);

  const prints: (THREE.SkinnedMesh | null)[] = [null, null];
  let held: Held = "none";
  let heldMesh: THREE.Mesh | null = null;

  // A crowd is ~30 objects per person: skip the matrix walk and the bone upload of anyone hidden or standing
  // exactly as they were drawn last (far people are only re-posed 15 to 30 times a second).
  let moved = true, bonesDue = true, lastParent: THREE.Object3D | null = null;
  const lastP = new THREE.Vector3(NaN), lastQ = new THREE.Quaternion(), lastS = new THREE.Vector3();
  root.updateMatrixWorld = (force?: boolean) => {
    if (!root.visible) {
      moved = true;
      return;
    }
    // shirt prints and shadows are only made out close by
    const d2 = root.position.distanceToSquared(ENV.camPos.value);
    mesh.castShadow = d2 < 50 * 50;
    if (heldMesh) heldMesh.castShadow = d2 < 25 * 25;
    for (const pm of prints) if (pm) pm.visible = pm.userData.on && d2 < 32 * 32;
    if (!moved && !force && root.parent === lastParent && lastP.equals(root.position) && lastQ.equals(root.quaternion) && lastS.equals(root.scale)) return;
    moved = false;
    bonesDue = true;
    lastParent = root.parent;
    lastP.copy(root.position);
    lastQ.copy(root.quaternion);
    lastS.copy(root.scale);
    THREE.Object3D.prototype.updateMatrixWorld.call(root, force);
  };
  const poseBones = skeleton.update.bind(skeleton);
  skeleton.update = () => {
    if (!bonesDue) return;
    bonesDue = false;
    poseBones();
  };

  const syncPrint = () => {
    const mat = printMaterial(look.topPrint, look.topColor, 1 + (hashLook(look) % 99));
    for (let i = 0; i < 2; i++) {
      const back = i === 1;
      let pm = prints[i];
      if (!mat || (back && look.topPrint !== "number")) {
        if (pm) pm.visible = pm.userData.on = false;
        continue;
      }
      const g = printPatchGeo(look.top, back);
      if (!pm) {
        pm = new THREE.SkinnedMesh(g, mat);
        pm.bind(skeleton, new THREE.Matrix4());
        pm.boundingSphere = BIG_SPHERE.clone();
        pm.renderOrder = 1;
        root.add(pm);
        prints[i] = pm;
      }
      pm.geometry = g;
      pm.material = mat;
      pm.visible = pm.userData.on = true;
    }
  };
  syncPrint();


  // animation state
  const out = newPose(), from = newPose(), target = newPose();
  let cur: AnimState = "idle";
  let animT = 0;
  let fadeT = 1, fadeDur = 0;
  let time = Math.random() * 100;
  let phase = 0;
  let crouchW = 0, holdW = 0;
  let sitH = 0;
  let voice = 0, voiceS = 0;
  let blinkIn = 1 + Math.random() * 3, blinkT = -1;
  let gazeIn = 2, gazeX = 0, gazeY = 0, gazeTX = 0, gazeTY = 0;
  let prevYaw = 0, lean = 0, prevSpeed = 0, pitchLean = 0;
  let tailV = 0, tailA = 0;
  let crank = 0, crankExt = false;
  const armOutOf = (l: AvatarLook) => (l.top === "puffer" ? 0.12 : l.top === "hoodie" || l.top === "jacket" || l.top === "labcoat" ? 0.03 : 0);
  const seed = (avatarSeq++ * 0.6180339) % 1;
  const ctx: PoseCtx = { t: 0, time: 0, phase: 0, speed: 0, crouch: 0, held: "none", holdW: 0, sitH: 0, seed, armOut: 0, crank: 0, air: 0 };

  const startFade = (dur: number) => {
    from.set(out);
    fadeT = 0;
    fadeDur = dur;
  };

  const apply = () => {
    moved = true;
    const p = out;
    const bn = bones;
    bn[B.hips].position.set(p[C.HXP], HIP_Y + p[C.HY] + p[C.GROUND] * groundOffset(p), p[C.HZ]);
    bn[B.hips].rotation.set(p[C.HX], p[C.HYAW], p[C.HROLL] + lean * 0.5);
    bn[B.spine].rotation.set(p[C.SX] * 0.5 + pitchLean * 0.5, p[C.SY] * 0.5, p[C.SZ] * 0.5 - lean * 0.3);
    bn[B.chest].rotation.set(p[C.SX] * 0.5 + pitchLean * 0.5, p[C.SY] * 0.5, p[C.SZ] * 0.5 - lean * 0.3);
    bn[B.head].rotation.set(p[C.NX] + gazeX, p[C.NY] + gazeY, p[C.NZ] - lean * 0.2);
    bn[B.shL].rotation.set(p[C.LSX], -p[C.LST], -p[C.LSA]);
    bn[B.shR].rotation.set(p[C.RSX], p[C.RST], p[C.RSA]);
    bn[B.elL].rotation.x = p[C.LE];
    bn[B.elR].rotation.x = p[C.RE];
    bn[B.hdL].rotation.x = p[C.LW];
    bn[B.hdR].rotation.x = p[C.RW];
    bn[B.fgL].rotation.z = p[C.LFG];
    bn[B.fgR].rotation.z = -p[C.RFG];
    bn[B.thL].rotation.set(p[C.LTX], 0, -p[C.LTA]);
    bn[B.thR].rotation.set(p[C.RTX], 0, p[C.RTA]);
    bn[B.knL].rotation.x = -p[C.LK];
    bn[B.knR].rotation.x = -p[C.RK];
    bn[B.ftL].rotation.x = p[C.LF];
    bn[B.ftR].rotation.x = p[C.RF];
    // face
    let blink = 1;
    if (blinkT >= 0) blink = Math.abs(blinkT / 0.07 - 1);
    const happy = Math.min(1, Math.max(0, p[C.HAPPY]));
    const eye = Math.max(0.08, Math.min(1.1, p[C.EYE])) * blink * (1 - happy);
    const eo = Math.max(0.001, 1 - happy);
    bn[B.eyeL].scale.set(eo, Math.max(0.001, eye), eo);
    bn[B.eyeR].scale.set(eo, Math.max(0.001, eye), eo);
    const hs = Math.max(0.001, happy);
    bn[B.hapL].scale.setScalar(hs);
    bn[B.hapR].scale.setScalar(hs);
    const brow = p[C.BROW];
    bn[B.browL].position.y = BONE_DEFS[B.browL][2] + 0.012 * brow;
    bn[B.browR].position.y = BONE_DEFS[B.browR][2] + 0.012 * brow;
    bn[B.browL].rotation.z = brow < 0 ? brow * 0.35 : -brow * 0.08;
    bn[B.browR].rotation.z = brow < 0 ? -brow * 0.35 : brow * 0.08;
    const mouth = Math.min(1, Math.max(0, p[C.MOUTH] + voiceS * 0.8));
    const sm = Math.min(1, Math.max(0, p[C.SMILE]));
    const smileK = Math.max(0.001, 1 - Math.min(1, mouth * 2.5));
    bn[B.smile].scale.set((0.55 + 0.45 * sm) * smileK, (0.2 + 0.8 * sm) * smileK, smileK);
    const mo = Math.max(0.001, mouth);
    bn[B.mouthO].scale.set(0.6 + 0.4 * mo, mo, mo > 0.01 ? 1 : 0.001);
    bn[B.tail].rotation.set(0.15 + p[C.TAIL] * 0.3 + tailA, 0, Math.sin(time * 1.3) * 0.05);
  };

  const avatar: AvatarX = {
    root,
    height: AVATAR_HEIGHT,
    get look() {
      return look;
    },
    get phase() {
      return phase;
    },
    setLook(l) {
      const nl = sanitizeLook(l);
      const old = geo.key;
      look = nl;
      geo = acquireLookGeo(nl);
      mesh.geometry = geo.g;
      releaseLookGeo(old);
      syncPrint();
      moved = true;
    },
    setHeld(h) {
      if (h === held) return;
      moved = true;
      held = h;
      const g = heldGeo(h);
      if (!g) {
        if (heldMesh) heldMesh.visible = false;
        return;
      }
      if (!heldMesh) {
        heldMesh = new THREE.Mesh(g, avatarMaterial());
        heldMesh.castShadow = true;
        bones[B.hdR].add(heldMesh);
      }
      heldMesh.geometry = g;
      heldMesh.visible = true;
    },
    setAir(a) {
      ctx.air = a;
    },
    trigger() {
      startFade(fadeTime(cur, cur));
      animT = 0;
    },
    setSitHeight(h) {
      sitH = Math.max(0, h);
    },
    setVoice(level) {
      voice = Math.max(0, Math.min(1, level));
    },
    setCrank(angle) {
      crank = angle;
      crankExt = true;
    },
    update(dtIn, anim, speed) {
      const dt = Math.min(Math.max(dtIn, 0), 1 / 20);
      time += dt;
      const spd = Math.max(0, speed);
      // locomotion phase: half a cycle per footstep
      if (anim === "crawl") phase += dt * spd * 11;
      else if (anim === "swim") phase += dt * Math.PI * 2 * (0.42 + 0.22 * spd); // strokes a second
      else if (anim === "tread") phase += dt * Math.PI * 2 * 0.75;
      else phase += (dt * spd * Math.PI) / stepLength(spd);
      // wet for a while after swimming: darker, glossier clothes
      if (anim === "swim" || anim === "tread") wetT = WET_T;
      else if (wetT > 0) wetT -= dt;
      const wl = wetT <= 0 ? 0 : wetT > WET_T * 0.35 ? 2 : 1;
      if (wl !== wetLevel) {
        wetLevel = wl;
        mesh.material = wl === 2 ? wetMaterial(0) : wl === 1 ? wetMaterial(1) : avatarMaterial();
      }
      if (phase > 1e4) phase -= Math.PI * 2 * 1000;
      if (anim === "ride" && !crankExt) {
        crank -= dt * spd * RIDE.crankPerM;
        if (crank < -1e4) crank += Math.PI * 2 * 1000;
      }

      if (anim !== cur) {
        if (animGroup(anim) !== animGroup(cur)) startFade(fadeTime(cur, anim));
        cur = anim;
        animT = 0;
      } else animT += dt;
      if (fadeT < 1) fadeT = Math.min(1, fadeT + dt / Math.max(0.001, fadeDur));

      const k = 1 - Math.exp(-dt * 8);
      crouchW += ((cur === "crouch" ? 1 : 0) - crouchW) * k;
      holdW += ((held !== "none" ? 1 : 0) - holdW) * (1 - Math.exp(-dt * 6));
      voiceS += (voice - voiceS) * (1 - Math.exp(-dt * 25));

      ctx.t = animT;
      ctx.time = time;
      ctx.phase = phase;
      ctx.speed = spd;
      ctx.crouch = crouchW;
      ctx.held = held;
      ctx.holdW = holdW;
      ctx.sitH = sitH;
      ctx.armOut = armOutOf(look);
      ctx.crank = crank;
      computePose(cur, target, ctx);
      if (fadeT < 1) {
        const f = fadeT * fadeT * (3 - 2 * fadeT);
        for (let i = 0; i < out.length; i++) out[i] = from[i] + (target[i] - from[i]) * f;
      } else out.set(target);

      // secondary motion: lean into turns, pitch with acceleration
      let dy = root.rotation.y - prevYaw;
      prevYaw = root.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      const loco = animGroup(cur) === "loco";
      const turn = dt > 0 ? dy / dt : 0;
      const wantLean = loco ? Math.max(-0.22, Math.min(0.22, turn * spd * 0.035)) : 0;
      lean += (wantLean - lean) * (1 - Math.exp(-dt * 6));
      const acc = dt > 0 ? (spd - prevSpeed) / dt : 0;
      prevSpeed = spd;
      const wantPitch = loco ? Math.max(-0.12, Math.min(0.12, -acc * 0.012)) : 0;
      pitchLean += (wantPitch - pitchLean) * (1 - Math.exp(-dt * 5));
      // ponytail spring
      const tailTarget = -acc * 0.03 + spd * 0.04;
      tailV += ((tailTarget - tailA) * 60 - tailV * 7) * dt;
      tailA += tailV * dt;

      // blink
      if (blinkT >= 0) {
        blinkT += dt;
        if (blinkT > 0.14) {
          blinkT = -1;
          blinkIn = 1.5 + Math.random() * 3.5;
        }
      } else if ((blinkIn -= dt) <= 0) blinkT = 0;
      // idle gaze
      const idle = loco && spd < 0.3;
      if ((gazeIn -= dt) <= 0) {
        gazeIn = 2 + Math.random() * 4;
        const lookAround = Math.random() < 0.6;
        gazeTY = lookAround ? (Math.random() - 0.5) * 1.0 : 0;
        gazeTX = lookAround ? (Math.random() - 0.4) * 0.25 : 0;
      }
      const gk = 1 - Math.exp(-dt * 4);
      gazeY += ((idle ? gazeTY : 0) - gazeY) * gk;
      gazeX += ((idle ? gazeTX : 0) - gazeX) * gk;

      apply();
    },
    dispose() {
      root.removeFromParent();
      releaseLookGeo(geo.key);
      skeleton.dispose();
    },
  };
  avatar.update(0, "idle", 0);
  return avatar;
}
