import type { AnimState, Held } from "./contracts";
import { HIP_Y, HIP_JOINT, THIGH, SHIN, UPPER_ARM, FOREARM, SPINE_DY, CHEST_DY, SHOULDER_DY, SHOULDER_X } from "./avatar-rig";

// Procedural poses. A pose is a flat Float32Array of joint channels; avatar.ts blends and applies them to bones.
// Conventions (radians): swing X > 0 moves a limb forward; abduct A > 0 moves it out to the side; bend K/E > 0
// flexes the knee (shin back) / elbow (forearm forward); spine SX < 0 leans forward; head NX > 0 looks up;
// hips HX < 0 pitches the whole body forward (crawl), > 0 backward (knocked). Foot F > 0 lifts the toes.
// Grounded poses (GROUND = 1) store HY as an offset; after blending, groundOffset() lifts/lowers the hips so the
// supporting foot (contact weight LC/RC, target sole height LL/RL) lands exactly on the floor. Non-grounded poses
// (GROUND = 0) give HY directly (hips height - HIP_Y).

export const C = {
  HY: 0, HZ: 1, HXP: 2, HX: 3, HYAW: 4, HROLL: 5, SX: 6, SY: 7, SZ: 8, NX: 9, NY: 10, NZ: 11,
  LSX: 12, LSA: 13, LST: 14, LE: 15, LW: 16, RSX: 17, RSA: 18, RST: 19, RE: 20, RW: 21,
  LTX: 22, LTA: 23, LK: 24, LF: 25, RTX: 26, RTA: 27, RK: 28, RF: 29,
  EYE: 30, HAPPY: 31, BROW: 32, SMILE: 33, MOUTH: 34, TAIL: 35,
  LFG: 36, RFG: 37, GROUND: 38, LC: 39, RC: 40, LL: 41, RL: 42,
  N: 43,
} as const;
export const POSE_N: number = C.N;
export type Pose = Float32Array;
export const newPose = (): Pose => new Float32Array(POSE_N);

export interface PoseCtx {
  t: number; // seconds since this anim started
  time: number; // global clock
  phase: number; // locomotion phase (radians, one stride = 2 pi)
  speed: number;
  crouch: number; // 0..1
  held: Held;
  holdW: number; // 0..1 blend of the held-item arm pose
  sitH: number; // 0 = on the ground, else seat height
  seed: number; // per-avatar variation 0..1
  armOut: number; // extra arm abduction for bulky tops
  crank: number; // bike crank angle (radians)
  air: number; // 0 on the ground, 1 going up, 2 coming down (jabbing in mid-air keeps jump legs)
}

/** Distance covered per footstep at a given speed (player.ts uses it for footstep events). */
export function stepLength(speed: number): number {
  return 0.42 + 0.2 * Math.min(speed, 6);
}

/**
 * Bike geometry the ride pose is solved for, in avatar root space (root on the ground under the saddle, -z forward).
 * The hips sit on the saddle, the hands grip the bar ends, the feet follow pedals on a crank circle:
 * right pedal = (x +pedalX, y crankY - crankR cos a, z crankZ - crankR sin a), left pedal at a + pi, where a is the
 * crank angle (avatar.setCrank, or integrated from speed at -crankPerM radians per meter rolled forward).
 */
export const RIDE = {
  hipsY: 1.08, // hips bone (pelvis center); the butt rests ~0.95
  hipsZ: 0.02,
  barY: 1.08,
  barZ: -0.45,
  barHalfW: 0.25,
  crankY: 0.3,
  crankZ: -0.13,
  crankR: 0.17,
  pedalX: 0.12,
  crankPerM: 0.42 / 0.34,
} as const;

/** E-scooter geometry the scoot pose is solved for (avatar root space, root on the ground, -z forward). */
export const SCOOT = {
  deckY: 0.14, // deck top
  frontZ: -0.12, // front (left) foot ankle z
  backZ: 0.19, // back (right) foot ankle z
  barY: 1.05, // T-bar grips
  barZ: -0.4,
  barHalfW: 0.25,
} as const;
/** Skateboard geometry: board long axis along root z (nose at -z), deck top at deckY, feet over the trucks. */
export const SKATE_G = {
  deckY: 0.12,
  footZ: 0.21, // front (left) foot at -footZ, back foot at +footZ
} as const;
/** Skateboard push-kick: one kick lasts `period` s; the pushing foot is on the ground for the first `contact` share. */
export const SKATE_PUSH = { period: 0.9, contact: 0.55 } as const;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
const frac = (v: number) => v - Math.floor(v);
const TAU = Math.PI * 2;
/** Keyframe track: [t0, v0, t1, v1, ...], smoothstep between keys, held at the ends. */
function key(t: number, k: readonly number[]): number {
  if (t <= k[0]) return k[1];
  for (let i = 2; i < k.length; i += 2) {
    if (t <= k[i]) {
      const a = (t - k[i - 2]) / (k[i] - k[i - 2]);
      return k[i - 1] + (k[i + 1] - k[i - 1]) * smooth(a);
    }
  }
  return k[k.length - 1];
}

function rest(p: Pose, c: PoseCtx) {
  p.fill(0);
  p[C.EYE] = 1;
  p[C.SMILE] = 0.6;
  p[C.LSA] = 0.07 + c.armOut;
  p[C.RSA] = 0.07 + c.armOut;
  p[C.LE] = 0.15;
  p[C.RE] = 0.15;
  p[C.LFG] = 0.35;
  p[C.RFG] = 0.35;
  p[C.GROUND] = 1;
  p[C.LC] = 1;
  p[C.RC] = 1;
}

// ---------------------------------------------------------------------------------------------
// Solvers
// ---------------------------------------------------------------------------------------------

const TOE = 0.17, HEEL = 0.06, SOLE = 0.08;
/**
 * Hips height offset (vs HIP_Y) that puts the supporting foot on the ground: for each leg, the hips height that lands
 * its sole at its target height; legs out of contact are discounted. Uses the blended pose, so feet never sink.
 */
export function groundOffset(p: Pose): number {
  const hx = p[C.HX], roll = p[C.HROLL];
  let best = -1e9;
  for (let side = -1; side <= 1; side += 2) {
    const L = side < 0;
    const a = hx + (L ? p[C.LTX] : p[C.RTX]);
    const sh = a - (L ? p[C.LK] : p[C.RK]);
    const ta = L ? p[C.LTA] : p[C.RTA];
    const lv = (THIGH * Math.cos(a) + SHIN * Math.cos(sh)) * Math.cos(ta) * Math.cos(roll);
    const q = sh + (L ? p[C.LF] : p[C.RF]);
    const cq = Math.cos(q), sq = Math.sin(q);
    const low = Math.min(-SOLE * cq + TOE * sq, -SOLE * cq - HEEL * sq);
    const jy = HIP_JOINT.y * Math.cos(hx) + side * HIP_JOINT.x * Math.sin(roll);
    const req = (L ? p[C.LL] : p[C.RL]) - low + lv - jy;
    const cand = req - (1 - clamp01(L ? p[C.LC] : p[C.RC])) * 0.6;
    if (cand > best) best = cand;
  }
  return best - HIP_Y;
}

/** Two-bone IK in the sagittal plane. Writes thigh swing (relative to hips), knee bend, flat foot (+pitch). */
function legIK(p: Pose, left: boolean, jy: number, jz: number, ty: number, tz: number, pitch = 0) {
  const dy = ty - jy, dz = tz - jz;
  const phi = Math.atan2(-dz, -dy);
  const D = clamp(Math.hypot(dy, dz), 0.08, THIGH + SHIN - 1e-4);
  const ck = clamp((D * D - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN), -1, 1);
  const k = Math.acos(ck);
  const al = Math.atan2(SHIN * Math.sin(k), THIGH + SHIN * Math.cos(k));
  const th = phi + al;
  p[left ? C.LTX : C.RTX] = th - p[C.HX];
  p[left ? C.LK : C.RK] = k;
  p[left ? C.LF : C.RF] = -(th - k) + pitch;
}

/** Hip joint (y, z) in root space for the current hips channels (absolute HY). */
function hipJoint(p: Pose): [number, number] {
  const hx = p[C.HX];
  return [HIP_Y + p[C.HY] + HIP_JOINT.y * Math.cos(hx), p[C.HZ] + HIP_JOINT.y * Math.sin(hx)];
}

const ARM_REACH = FOREARM + 0.06; // wrist -> middle of the palm
/** Shoulder (y, z) in root space: hips -> spine -> chest -> shoulder, half of SX on spine and half on chest. */
function shoulderPos(p: Pose): [number, number] {
  const hx = p[C.HX], sx = p[C.SX];
  let y = HIP_Y + p[C.HY], z = p[C.HZ];
  y += SPINE_DY * Math.cos(hx);
  z += SPINE_DY * Math.sin(hx);
  y += CHEST_DY * Math.cos(hx + sx / 2);
  z += CHEST_DY * Math.sin(hx + sx / 2);
  y += SHOULDER_DY * Math.cos(hx + sx);
  z += SHOULDER_DY * Math.sin(hx + sx);
  return [y, z];
}
/** Two-bone arm IK (elbow bends back/down). Target is the middle of the palm. */
function armIK(p: Pose, left: boolean, sy: number, sz: number, tx: number, ty: number, tz: number) {
  const dy = ty - sy, dz = tz - sz, dx = Math.abs(tx) - SHOULDER_X;
  const phi = Math.atan2(-dz, -dy);
  const Ds = Math.hypot(dy, dz);
  const D = clamp(Math.hypot(Ds, dx), 0.1, UPPER_ARM + ARM_REACH - 1e-4);
  const ce = clamp((D * D - UPPER_ARM * UPPER_ARM - ARM_REACH * ARM_REACH) / (2 * UPPER_ARM * ARM_REACH), -1, 1);
  const e = Math.acos(ce);
  const al = Math.atan2(ARM_REACH * Math.sin(e), UPPER_ARM + ARM_REACH * Math.cos(e));
  p[left ? C.LSX : C.RSX] = phi - al - p[C.HX] - p[C.SX];
  p[left ? C.LE : C.RE] = e;
  p[left ? C.LSA : C.RSA] = Math.asin(clamp(dx / D, -1, 1));
}

const ANKLE = 0.085; // sole -> ankle
/**
 * Put a foot's ankle at a root-space point (hips may be yawed by HYAW and offset by HXP/HZ). Solves thigh abduction for
 * the sideways offset, then the sagittal two-bone IK in the abducted plane. Needs absolute HY (GROUND = 0 poses).
 */
function footAt(p: Pose, left: boolean, rx: number, ry: number, rz: number, pitch = 0) {
  const yaw = p[C.HYAW], cy = Math.cos(yaw), sy = Math.sin(yaw);
  const dx = rx - p[C.HXP], dz = rz - p[C.HZ];
  const bx = cy * dx - sy * dz, bz = sy * dx + cy * dz;
  const hx = p[C.HX];
  const jy = HIP_Y + p[C.HY] + HIP_JOINT.y * Math.cos(hx), jz = HIP_JOINT.y * Math.sin(hx);
  const ddx = bx - (left ? -HIP_JOINT.x : HIP_JOINT.x), ddy = ry - jy;
  const r = Math.hypot(ddx, ddy);
  if (left) p[C.LTA] = Math.atan2(-ddx, -ddy);
  else p[C.RTA] = Math.atan2(ddx, -ddy);
  legIK(p, left, jy, jz, jy - r, bz, pitch);
}

/** Keep the feet planted under pelvis sway / roll (adds to thigh abduction). */
function plant(p: Pose) {
  const L = 0.88;
  p[C.LTA] += p[C.HROLL] + p[C.HXP] / L;
  p[C.RTA] += -p[C.HROLL] - p[C.HXP] / L;
}

// ---------------------------------------------------------------------------------------------
// Locomotion: idle / walk / run / crouch from speed. Continuous in speed, so it never needs a crossfade.
// Each leg runs its own stance/swing cycle; the stance foot moves backward exactly as fast as the ground.
// ---------------------------------------------------------------------------------------------

interface LegOut { x: number; k: number; pitch: number; c: number; lift: number }
const legA: LegOut = { x: 0, k: 0, pitch: 0, c: 1, lift: 0 };
const legB: LegOut = { x: 0, k: 0, pitch: 0, c: 1, lift: 0 };

function legCycle(o: LegOut, u: number, d: number, X: number, w: number, r: number, crouch: number) {
  const fl = Math.max(0.001, (0.5 - d) / (1 - d)); // share of the swing spent in flight (run)
  if (u < d) {
    const s = u / d;
    o.x = X * (0.5 - s);
    const load = Math.sin(Math.PI * clamp01(s / 0.6));
    o.k = 0.04 + (0.13 * w * (1 - r) + 0.42 * r) * load;
    o.pitch = 0.28 * w * (1 - r) * (1 - smooth(s / 0.18)) - (0.55 * w + 0.25 * r) * smooth((s - 0.72) / 0.28);
    o.c = 1;
    o.lift = 0;
  } else {
    const s = (u - d) / (1 - d);
    o.x = X * (-0.5 + (1 - Math.cos(Math.PI * s)) / 2);
    const kneeSwing = 1.0 * (1 - r) + 1.85 * r;
    o.k = 0.04 + w * kneeSwing * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 1.1) + 0.2 * r * (1 - s);
    o.pitch = -(0.55 * w + 0.25 * r) * (1 - smooth(s / 0.3)) + 0.18 * w * smooth((s - 0.55) / 0.3) * (1 - smooth((s - 0.92) / 0.08));
    // contact: walk lets go right after toe-off; a runner's trailing foot "carries" the flight bounce
    const e = 0.06 + (fl - 0.06) * r;
    o.c = 1 - smooth((s - e + 0.05) / 0.1) + smooth((s - 0.93) / 0.07);
    o.lift = r * 0.07 * Math.sin(Math.PI * clamp01(s / fl)) * (s < fl ? 1 : 0);
  }
  o.k += crouch * 1.25;
}

function applyLeg(p: Pose, left: boolean, o: LegOut) {
  const k = o.k;
  const Leff = Math.sqrt(THIGH * THIGH + SHIN * SHIN + 2 * THIGH * SHIN * Math.cos(k));
  const th = Math.asin(clamp(o.x / Leff, -0.95, 0.95)) + Math.atan2(SHIN * Math.sin(k), THIGH + SHIN * Math.cos(k));
  p[left ? C.LTX : C.RTX] = th - p[C.HX];
  p[left ? C.LK : C.RK] = k;
  p[left ? C.LF : C.RF] = -(th - k) + o.pitch;
  p[left ? C.LC : C.RC] = o.c;
  p[left ? C.LL : C.RL] = o.lift;
}

function locomotion(p: Pose, c: PoseCtx) {
  rest(p, c);
  const s = c.speed;
  const w = smooth(s / 0.8);
  const r = smooth((s - 2.6) / 1.6);
  const idle = 1 - w;
  const kc = c.crouch;
  const t = c.time + c.seed * 37;
  const d = 0.6 + (0.38 - 0.6) * r;
  const X = 2 * stepLength(s) * d * w;
  const uL = frac(c.phase / TAU), uR = frac(uL + 0.5);

  // pelvis: yaw with the legs, roll and sway over the stance leg
  const cyc = Math.cos(TAU * uL);
  const st = Math.cos(TAU * (uL - d / 2));
  p[C.HX] = -0.11 * r - 0.22 * kc;
  p[C.HYAW] = -(0.09 * w + 0.03 * r) * cyc;
  p[C.HROLL] = -0.05 * w * (1 - 0.6 * r) * st;
  p[C.HXP] = -0.018 * w * (1 - 0.5 * r) * st;
  p[C.HY] = 0;

  legCycle(legA, uL, d, X, w, r, kc);
  legCycle(legB, uR, d, X, w, r, kc);
  applyLeg(p, true, legA);
  applyLeg(p, false, legB);
  p[C.LTA] = 0.03 + 0.02 * idle + 0.06 * kc;
  p[C.RTA] = 0.03 + 0.02 * idle + 0.06 * kc;

  // torso: counter-rotate the shoulders, lean into the run, head stays level
  p[C.SY] = (0.09 * w + 0.03 * r + 0.12 * w) * cyc;
  p[C.SX] = -(0.03 * w + 0.22 * r) - 0.32 * kc + 0.025 * r * Math.cos(2 * TAU * uL);
  p[C.SZ] = -p[C.HROLL] * 0.6;

  // arms swing opposite to the legs, lagging a little
  const amp = 0.32 * w + 0.42 * r;
  const aL = -Math.cos(TAU * uL - 0.3), aR = -aL;
  p[C.LSX] = amp * aL + 0.08 * r + 0.3 * kc;
  p[C.RSX] = amp * aR + 0.08 * r + 0.3 * kc;
  p[C.LE] = 0.15 + 0.18 * w + 1.15 * r + 0.22 * (w + r) * Math.max(0, aL) + 0.6 * kc;
  p[C.RE] = 0.15 + 0.18 * w + 1.15 * r + 0.22 * (w + r) * Math.max(0, aR) + 0.6 * kc;
  p[C.LSA] += 0.04 * r;
  p[C.RSA] += 0.04 * r;
  p[C.LFG] = 0.35 + 0.6 * r;
  p[C.RFG] = 0.35 + 0.6 * r;

  // idle life: breathing, slow weight shifts with a relaxed knee, shoulders settle
  if (idle > 0.001) {
    const br = Math.sin(t * 1.6);
    const shRaw = Math.sin(t * 0.23) + 0.5 * Math.sin(t * 0.61 + 1.3);
    const sh = clamp(shRaw * 1.4, -1, 1) * idle;
    p[C.SX] += 0.016 * br * idle;
    p[C.NX] -= 0.01 * br * idle;
    p[C.LSA] += 0.02 * (0.5 + 0.5 * br) * idle;
    p[C.RSA] += 0.02 * (0.5 + 0.5 * br) * idle;
    p[C.HXP] += 0.028 * sh;
    p[C.HROLL] += 0.045 * sh;
    p[C.SZ] -= 0.06 * sh;
    p[C.NZ] += 0.03 * sh;
    p[C.LK] += 0.2 * Math.max(0, sh);
    p[C.RK] += 0.2 * Math.max(0, -sh);
    p[C.LTX] += 0.06 * Math.max(0, sh);
    p[C.RTX] += 0.06 * Math.max(0, -sh);
    p[C.LF] -= 0.1 * Math.max(0, sh);
    p[C.RF] -= 0.1 * Math.max(0, -sh);
    p[C.LSX] += 0.03 * Math.sin(t * 0.7) * idle;
    p[C.RSX] += 0.03 * Math.sin(t * 0.8 + 2) * idle;
  }

  plant(p);
  // head stabilization
  p[C.NY] += -(p[C.HYAW] + p[C.SY]) * 0.85;
  p[C.NX] += -(p[C.HX] + p[C.SX]) * 0.75;
  p[C.NZ] += -(p[C.HROLL] + p[C.SZ]) * 0.8;
  p[C.TAIL] = 0.25 * r * Math.sin(c.phase * 2 + 1) + 0.12 * w * Math.sin(c.phase * 2 + 1);
  heldArm(p, c);
}

/** Right-arm pose for the held item, blended by holdW. */
function heldArm(p: Pose, c: PoseCtx) {
  const h = c.held, w = c.holdW;
  if (w <= 0.001) return;
  const lerp = (i: number, v: number) => (p[i] = p[i] + (v - p[i]) * w);
  switch (h) {
    case "coffee":
      lerp(C.RSX, 0.3 + p[C.RSX] * 0.15);
      lerp(C.RE, 1.35);
      lerp(C.RSA, 0.08);
      lerp(C.RST, -0.15);
      lerp(C.RFG, 1.05);
      break;
    case "phone":
      lerp(C.RSX, 0.35);
      lerp(C.RE, 1.5);
      lerp(C.RSA, -0.02);
      lerp(C.RST, -0.55);
      lerp(C.RFG, 0.9);
      if (c.speed < 0.5) lerp(C.NX, -0.4);
      break;
    case "book":
      lerp(C.RSX, p[C.RSX] * 0.4);
      lerp(C.RE, 0.3);
      lerp(C.RSA, 0.12);
      lerp(C.RFG, 0.9);
      break;
    case "frisbee":
    case "snowball":
      lerp(C.RE, p[C.RE] + 0.25);
      lerp(C.RFG, 0.9);
      break;
  }
}

// ---------------------------------------------------------------------------------------------
// One-shots and states
// ---------------------------------------------------------------------------------------------

function jump(p: Pose, c: PoseCtx) {
  rest(p, c);
  const t = c.t;
  p[C.GROUND] = 0;
  const tuck = key(t, [0, 0.2, 0.18, 1]);
  p[C.HY] = 0.02;
  p[C.LTX] = 0.85 * tuck;
  p[C.LK] = 1.35 * tuck;
  p[C.RTX] = -0.15 + 0.1 * tuck;
  p[C.RK] = 0.55 * tuck;
  p[C.LF] = -0.2;
  p[C.RF] = -0.45;
  p[C.LSA] = 0.45;
  p[C.RSA] = 0.45;
  p[C.LSX] = -0.3;
  p[C.RSX] = 0.8;
  p[C.LE] = 0.5;
  p[C.RE] = 0.7;
  p[C.SX] = -0.08;
  p[C.NX] = 0.15;
  p[C.MOUTH] = 0.35;
  p[C.BROW] = 0.6;
  p[C.TAIL] = -0.5;
  p[C.LFG] = p[C.RFG] = 0.2;
  heldArm(p, c);
}

function fall(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const f = c.time * 11;
  p[C.LSA] = 1.1 + 0.22 * Math.sin(f);
  p[C.RSA] = 1.1 + 0.22 * Math.sin(f + 1.7);
  p[C.LSX] = 0.2 + 0.2 * Math.sin(f * 0.7);
  p[C.RSX] = 0.2 + 0.2 * Math.sin(f * 0.7 + 2);
  p[C.LE] = 0.5;
  p[C.RE] = 0.5;
  p[C.LTX] = 0.35 + 0.15 * Math.sin(f * 0.8);
  p[C.RTX] = -0.05 - 0.15 * Math.sin(f * 0.8);
  p[C.LK] = 0.6;
  p[C.RK] = 0.4;
  p[C.LF] = -0.3;
  p[C.RF] = -0.3;
  p[C.LTA] = 0.1;
  p[C.RTA] = 0.1;
  p[C.NX] = -0.12;
  p[C.MOUTH] = 0.6;
  p[C.SMILE] = 0;
  p[C.BROW] = 1;
  p[C.TAIL] = 0.6;
  p[C.LFG] = p[C.RFG] = 0.05;
}

function stance(p: Pose, bend = 0.3) {
  // boxer stance: left foot forward, knees soft
  p[C.HYAW] = 0.35;
  p[C.LTX] = 0.3;
  p[C.RTX] = -0.2;
  p[C.LK] = bend;
  p[C.RK] = bend * 0.9;
  p[C.LF] = -(p[C.LTX] - p[C.LK]);
  p[C.RF] = -(p[C.RTX] - p[C.RK]);
  p[C.LTA] = 0.08;
  p[C.RTA] = 0.1;
  p[C.SY] = -0.3;
}

function jab(p: Pose, c: PoseCtx) {
  rest(p, c);
  const t = c.t;
  stance(p);
  p[C.LSX] = 1.0;
  p[C.LE] = 2.05;
  p[C.LSA] = 0.3;
  p[C.LST] = 0.4;
  p[C.LFG] = 1.5;
  p[C.RFG] = 1.5;
  // the punch: chamber 0-0.06, strike 0.06-0.13, hold, recover by 0.4
  p[C.RSX] = key(t, [0, 0.95, 0.06, 0.9, 0.12, 1.55, 0.2, 1.5, 0.4, 1.0]);
  p[C.RE] = key(t, [0, 2.0, 0.06, 2.2, 0.12, 0.05, 0.2, 0.1, 0.4, 2.0]);
  p[C.RSA] = key(t, [0, 0.3, 0.12, 0.08, 0.4, 0.3]);
  p[C.RST] = -0.3;
  p[C.SY] += key(t, [0, 0, 0.06, -0.1, 0.12, 0.6, 0.22, 0.55, 0.4, 0]);
  p[C.HYAW] += key(t, [0, 0, 0.12, 0.12, 0.4, 0]);
  p[C.SX] = key(t, [0, -0.08, 0.12, -0.18, 0.4, -0.08]);
  p[C.RK] += key(t, [0.06, 0, 0.12, 0.1, 0.4, 0]);
  p[C.NY] = -(p[C.SY] + p[C.HYAW]) * 0.8;
  p[C.NX] = 0.05;
  p[C.BROW] = -0.6;
  p[C.SMILE] = 0.2;
  p[C.MOUTH] = key(t, [0.08, 0, 0.12, 0.35, 0.3, 0]);
}

function guard(p: Pose, c: PoseCtx) {
  rest(p, c);
  stance(p, 0.38);
  const b = Math.sin(c.time * 5);
  p[C.LK] += 0.05 * b;
  p[C.RK] += 0.05 * b;
  p[C.LSX] = 1.05;
  p[C.RSX] = 0.95;
  p[C.LE] = 2.2;
  p[C.RE] = 2.3;
  p[C.LSA] = 0.32;
  p[C.RSA] = 0.36;
  p[C.LST] = 0.55;
  p[C.RST] = 0.55;
  p[C.SX] = -0.14;
  p[C.NX] = 0.05;
  p[C.NY] = -(p[C.SY] + p[C.HYAW]) * 0.85;
  p[C.LFG] = 1.5;
  p[C.RFG] = 1.5;
  p[C.BROW] = -0.7;
  p[C.SMILE] = 0;
}

function throwPose(p: Pose, c: PoseCtx) {
  rest(p, c);
  const t = c.t;
  p[C.LTX] = key(t, [0, 0.1, 0.22, 0.45, 0.4, 0.25]);
  p[C.RTX] = key(t, [0, -0.1, 0.22, -0.3, 0.4, -0.1]);
  p[C.LK] = key(t, [0, 0.1, 0.22, 0.2, 0.4, 0.35]);
  p[C.RK] = key(t, [0, 0.15, 0.3, 0.45, 0.6, 0.2]);
  p[C.LF] = -(p[C.LTX] - p[C.LK]);
  p[C.RF] = -(p[C.RTX] - p[C.RK]) - key(t, [0.2, 0, 0.35, 0.5]);
  p[C.RSA] = key(t, [0, 0.3, 0.2, 1.65, 0.3, 0.6, 0.55, 0.15]);
  p[C.RSX] = key(t, [0, 0.0, 0.2, -0.35, 0.3, 1.5, 0.42, 1.0, 0.6, 0.1]);
  p[C.RE] = key(t, [0, 0.4, 0.2, 1.7, 0.3, 0.15, 0.6, 0.2]);
  p[C.RST] = key(t, [0, 0, 0.2, 1.2, 0.3, 0.2, 0.6, 0]);
  p[C.RFG] = key(t, [0, 1.0, 0.28, 1.0, 0.32, 0.1]);
  p[C.LSX] = key(t, [0, 0.3, 0.2, 1.1, 0.32, 0.35, 0.6, 0.1]);
  p[C.LSA] = key(t, [0, 0.2, 0.2, 0.5, 0.32, 0.25]);
  p[C.LE] = 0.4;
  p[C.SY] = key(t, [0, 0, 0.2, 0.55, 0.3, -0.5, 0.45, -0.35, 0.65, 0]);
  p[C.HYAW] = p[C.SY] * 0.35;
  p[C.SX] = key(t, [0, -0.05, 0.2, 0.12, 0.3, -0.25, 0.65, -0.05]);
  p[C.NY] = -(p[C.SY] + p[C.HYAW]) * 0.8;
  p[C.BROW] = -0.4;
  p[C.MOUTH] = key(t, [0.2, 0, 0.28, 0.4, 0.45, 0]);
}

function hit(p: Pose, c: PoseCtx) {
  rest(p, c);
  const t = c.t;
  const f = key(t, [0, 0, 0.05, 1, 0.4, 0]);
  p[C.SX] = 0.3 * f;
  p[C.NX] = 0.4 * f;
  p[C.HZ] = 0.05 * f;
  p[C.HX] = -0.08 * f;
  p[C.LSX] = 0.6 * f;
  p[C.RSX] = 0.6 * f;
  p[C.LE] = 0.15 + 1.2 * f;
  p[C.RE] = 0.15 + 1.2 * f;
  p[C.LSA] = 0.08 + 0.4 * f;
  p[C.RSA] = 0.08 + 0.4 * f;
  p[C.LK] = 0.35 * f;
  p[C.RK] = 0.35 * f;
  p[C.LTX] = 0.18 * f;
  p[C.RTX] = 0.18 * f;
  p[C.LF] = -(p[C.HX] + p[C.LTX] - p[C.LK]);
  p[C.RF] = -(p[C.HX] + p[C.RTX] - p[C.RK]);
  p[C.LFG] = p[C.RFG] = 0.1;
  p[C.EYE] = 1 - 0.8 * f;
  p[C.MOUTH] = 0.6 * f;
  p[C.SMILE] = 0;
  p[C.BROW] = 1;
}

function knocked(p: Pose, c: PoseCtx) {
  rest(p, c);
  const t = c.t;
  const down = key(t, [0, 0, 0.42, 1]);
  const fl = down * down;
  p[C.GROUND] = 0;
  p[C.HX] = 1.45 * fl;
  p[C.HY] = -0.84 * fl;
  p[C.HZ] = 0.4 * fl;
  p[C.SX] = 0.08 * fl;
  p[C.LSA] = 0.3 + 0.95 * down;
  p[C.RSA] = 0.3 + 1.2 * down;
  p[C.LSX] = 0.6 * (1 - down) + 0.15;
  p[C.RSX] = 0.6 * (1 - down) - 0.1;
  p[C.LE] = 0.6;
  p[C.RE] = 0.3;
  p[C.LTX] = 0.12 + 0.1 * (1 - down);
  p[C.RTX] = 0.15 + 0.55 * down;
  p[C.LK] = 0.2;
  p[C.RK] = 1.2 * down;
  p[C.LF] = -0.2;
  p[C.RF] = 0.1;
  p[C.LTA] = 0.14;
  p[C.RTA] = 0.1;
  p[C.LFG] = p[C.RFG] = 0.6;
  const wob = t > 0.42 ? Math.sin(t * 3) * 0.08 : 0;
  p[C.NY] = wob * 2;
  p[C.NX] = -0.15 * down;
  p[C.EYE] = 1 - 0.85 * down;
  p[C.MOUTH] = 0.4 * down;
  p[C.SMILE] = 0;
  p[C.BROW] = 1;
}

function crawl(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const ph = c.phase;
  const m = clamp01(c.speed / 0.6);
  const sn = Math.sin(ph), cs = Math.cos(ph);
  const br = Math.sin(c.time * 2) * (1 - m);
  p[C.HX] = -1.42;
  p[C.HY] = -0.47 + 0.012 * Math.cos(2 * ph) * m + 0.006 * br;
  p[C.HZ] = 0.1;
  p[C.SX] = -0.05;
  p[C.NX] = 1.25;
  // arms reach down to the floor (diagonal gait: left arm with right leg)
  const sw = 0.28 * m;
  p[C.LSX] = 1.47 + sw * sn;
  p[C.RSX] = 1.47 - sw * sn;
  p[C.LE] = 0.12 + 0.35 * Math.max(0, cs) * m;
  p[C.RE] = 0.12 + 0.35 * Math.max(0, -cs) * m;
  p[C.LSA] = 0.1;
  p[C.RSA] = 0.1;
  p[C.LW] = 1.2;
  p[C.RW] = 1.2;
  p[C.LFG] = p[C.RFG] = 0.15;
  // knees on the floor, shins flat behind
  p[C.LTX] = 1.42 - sw * sn;
  p[C.RTX] = 1.42 + sw * sn;
  p[C.LK] = 1.55 + 0.25 * Math.max(0, -cs) * m;
  p[C.RK] = 1.55 + 0.25 * Math.max(0, cs) * m;
  p[C.LF] = -0.4;
  p[C.RF] = -0.4;
  p[C.LTA] = 0.06;
  p[C.RTA] = 0.06;
  p[C.HYAW] = 0.06 * sn * m;
  p[C.SY] = -0.08 * sn * m;
  p[C.TAIL] = 0.8;
}

// ---- swimming (player-swim.ts): the root is 1.1 m under the water surface, so y 1.1 here is the waterline ----
const SWIM_TMP = new Float32Array(POSE_N);
/** Front crawl: body flat just under the surface, alternating overarm strokes, flutter kick, a breath every stroke. */
function crawlStroke(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const ph = c.phase;
  p[C.HX] = -1.5;
  p[C.HY] = 0.02 + 0.02 * Math.sin(2 * ph);
  p[C.HZ] = 0.1;
  p[C.HROLL] = 0.38 * Math.sin(ph);
  p[C.SY] = -0.1 * Math.sin(ph);
  p[C.NX] = 0.75;
  p[C.NY] = 0.85 * Math.max(0, Math.sin(ph + 0.6)) ** 2; // turn to breathe as the right arm recovers
  const arm = (a: number, L: boolean) => {
    const s = Math.PI - (a - TAU * Math.floor(a / TAU)); // reach (pi), pull (pi/2), push (0), recover over the top (< 0)
    p[L ? C.LSX : C.RSX] = s;
    p[L ? C.LE : C.RE] = s < 0 ? 1.4 * Math.sin(-s) + 0.2 : 0.25 + 0.3 * Math.sin(s);
    p[L ? C.LSA : C.RSA] = s < 0 ? 0.25 + 0.35 * Math.sin(-s) : 0.1;
    p[L ? C.LW : C.RW] = 0.1;
  };
  arm(ph, true);
  arm(ph + Math.PI, false);
  p[C.LFG] = p[C.RFG] = 0.05;
  const k = Math.sin(ph * 3);
  p[C.LTX] = 0.22 * k;
  p[C.RTX] = -0.22 * k;
  p[C.LK] = 0.25 + 0.2 * Math.max(0, k);
  p[C.RK] = 0.25 + 0.2 * Math.max(0, -k);
  p[C.LF] = p[C.RF] = -0.85;
  p[C.LTA] = p[C.RTA] = 0.05;
  p[C.MOUTH] = 0.3 * Math.max(0, Math.sin(ph + 0.6));
  p[C.EYE] = 0.7;
}
/** Breaststroke: head up, both arms sweep out and in under the chest, then a frog kick and a glide. */
function breastStroke(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const u = frac(c.phase / TAU);
  p[C.HX] = -1.27 + 0.12 * key(u, [0, 0, 0.4, 1, 0.6, 0]); // torso 22-30 deg off the water, head up
  p[C.HY] = 0.04 + 0.08 * key(u, [0, 0, 0.4, 1, 0.65, 0]);
  p[C.HZ] = 0.08;
  p[C.NX] = 1.15 + 0.15 * key(u, [0, 0, 0.4, 1, 0.7, 0]);
  p[C.SX] = 0.1;
  const sx = key(u, [0, 2.9, 0.3, 2.1, 0.48, 1.55, 0.7, 2.9]);
  const sa = key(u, [0, 0.15, 0.3, 0.95, 0.48, 0.35, 0.7, 0.12]);
  const e = key(u, [0, 0.15, 0.3, 0.8, 0.48, 1.9, 0.7, 0.15]);
  p[C.LSX] = p[C.RSX] = sx;
  p[C.LSA] = p[C.RSA] = sa;
  p[C.LE] = p[C.RE] = e;
  p[C.LW] = p[C.RW] = -0.3;
  p[C.LFG] = p[C.RFG] = 0.05;
  // legs: draw the heels up (thighs forward, knees out), whip round and snap together, glide
  const tx = key(u, [0, 0, 0.35, 0, 0.55, 0.75, 0.72, 0.05, 1, 0]);
  const kn = key(u, [0, 0.1, 0.35, 0.15, 0.55, 2.0, 0.72, 0.15, 1, 0.1]);
  const ta = key(u, [0, 0.05, 0.4, 0.15, 0.58, 0.55, 0.72, 0.08, 1, 0.05]);
  p[C.LTX] = p[C.RTX] = tx;
  p[C.LK] = p[C.RK] = kn;
  p[C.LTA] = p[C.RTA] = ta;
  p[C.LF] = p[C.RF] = key(u, [0, -0.8, 0.45, -0.8, 0.58, 0.5, 0.75, -0.8]);
  p[C.SMILE] = 0.3;
}
/** In deep water: breaststroke slow, front crawl fast (Shift), blended on the speed. */
function swim(p: Pose, c: PoseCtx) {
  const w = smooth((c.speed - 1.15) / 0.5);
  if (w >= 1) return crawlStroke(p, c);
  breastStroke(p, c);
  if (w <= 0) return;
  crawlStroke(SWIM_TMP, c);
  for (let i = 0; i < POSE_N; i++) p[i] += (SWIM_TMP[i] - p[i]) * w;
}
/** Diving off a board: arms swing up overhead, body straight, legs together, tipping head first over the flight. */
function dive(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const k = smooth(c.t / 0.85);
  p[C.HY] = 0.02;
  p[C.HX] = -0.35 - 2.45 * k; // -1.5 is face down level (crawlStroke), past it head first
  p[C.NX] = 0.1 - 0.25 * k;
  p[C.LSX] = p[C.RSX] = 2.3 + 0.84 * smooth(c.t / 0.3);
  p[C.LSA] = p[C.RSA] = 0.12;
  p[C.LE] = p[C.RE] = 0.05;
  p[C.LW] = p[C.RW] = 0.1;
  p[C.LTX] = p[C.RTX] = 0.15 * (1 - k);
  p[C.LK] = p[C.RK] = 0.1 * (1 - k);
  p[C.LF] = p[C.RF] = -0.85;
  p[C.LFG] = p[C.RFG] = 0.05;
  p[C.EYE] = 0.6;
  p[C.MOUTH] = 0.2;
}
/** Treading water: upright, shoulders at the waterline, hands sculling, eggbeater legs. */
function tread(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const ph = c.phase, s = Math.sin(ph), t = Math.sin(c.time * 1.3 + c.seed * 5);
  p[C.HY] = -0.12 + 0.03 * Math.sin(2 * ph);
  p[C.HX] = -0.18;
  p[C.SX] = 0.05;
  p[C.NX] = 0.12 + 0.04 * t;
  p[C.LSX] = 0.55 + 0.18 * s;
  p[C.RSX] = 0.55 - 0.18 * s;
  p[C.LSA] = 0.85 + 0.25 * s;
  p[C.RSA] = 0.85 - 0.25 * s;
  p[C.LE] = p[C.RE] = 1.0;
  p[C.LW] = 0.3 * s;
  p[C.RW] = -0.3 * s;
  p[C.LTX] = 0.75 + 0.25 * s;
  p[C.RTX] = 0.75 - 0.25 * s;
  p[C.LK] = 1.35 + 0.35 * Math.cos(ph);
  p[C.RK] = 1.35 - 0.35 * Math.cos(ph);
  p[C.LTA] = p[C.RTA] = 0.4;
  p[C.LF] = p[C.RF] = -0.4;
  p[C.SMILE] = 0.7;
}

function sit(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const t = c.time + c.seed * 7;
  if (c.sitH <= 0.05) {
    // on the ground, knees up, leaning back on the hands
    p[C.HY] = 0.15 - HIP_Y;
    p[C.HZ] = 0.05;
    p[C.HX] = 0.12;
    p[C.SX] = 0.12;
    const [jy, jz] = hipJoint(p);
    legIK(p, true, jy, jz, 0.09, -0.5, 0.1);
    legIK(p, false, jy, jz, 0.085, -0.62, 0.15);
    p[C.LTA] = 0.12;
    p[C.RTA] = 0.22;
    const [sy, sz] = shoulderPos(p);
    armIK(p, true, sy, sz, -0.27, 0.03, sz + 0.24);
    armIK(p, false, sy, sz, 0.27, 0.03, sz + 0.24);
    p[C.LW] = -0.9;
    p[C.RW] = -0.9;
    p[C.LFG] = p[C.RFG] = 0.15;
    p[C.NX] = -0.05 + 0.05 * Math.sin(t * 0.5);
  } else {
    // on a bench / ledge: thighs on the seat, feet on the ground
    p[C.HY] = c.sitH + 0.135 - HIP_Y;
    p[C.HZ] = 0.06;
    p[C.SX] = 0.05;
    const [jy, jz] = hipJoint(p);
    legIK(p, true, jy, jz, 0.08, -0.38, 0.05);
    legIK(p, false, jy, jz, 0.08, -0.3, 0);
    p[C.LTA] = 0.05;
    p[C.RTA] = 0.08;
    p[C.LSX] = 0.6;
    p[C.RSX] = 0.6;
    p[C.LE] = 0.7;
    p[C.RE] = 0.7;
    p[C.LSA] = 0.14;
    p[C.RSA] = 0.14;
    p[C.LFG] = p[C.RFG] = 0.5;
  }
  p[C.NY] = 0.25 * Math.sin(t * 0.31) * Math.sin(t * 0.17);
  p[C.SX] += 0.015 * Math.sin(t * 1.6);
  heldArm(p, { ...c, speed: 0 });
}

function ride(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const pedal = clamp01(c.speed / 0.5);
  const t = c.time + c.seed * 5;
  p[C.HY] = RIDE.hipsY - HIP_Y;
  p[C.HZ] = RIDE.hipsZ;
  p[C.HX] = -0.22;
  p[C.SX] = -0.24 - 0.04 * clamp01(c.speed / 6);
  // small rock of the hips with the crank
  const a = c.crank;
  p[C.HROLL] = 0.03 * Math.sin(a) * pedal;
  p[C.SZ] = -0.02 * Math.sin(a) * pedal;
  const [jy, jz] = hipJoint(p);
  // feet on the pedals: ankle above and a bit behind the pedal axle
  const R = RIDE.crankR;
  const ry = RIDE.crankY - R * Math.cos(a), rz = RIDE.crankZ - R * Math.sin(a);
  const ly = RIDE.crankY + R * Math.cos(a), lz = RIDE.crankZ + R * Math.sin(a);
  legIK(p, false, jy, jz, ry + 0.085, rz + 0.075, -0.12 + 0.12 * Math.sin(a));
  legIK(p, true, jy, jz, ly + 0.085, lz + 0.075, -0.12 - 0.12 * Math.sin(a));
  p[C.LTA] = 0.04;
  p[C.RTA] = 0.04;
  // hands on the bar ends
  const [sy, sz] = shoulderPos(p);
  armIK(p, true, sy, sz, -RIDE.barHalfW, RIDE.barY + 0.01, RIDE.barZ);
  armIK(p, false, sy, sz, RIDE.barHalfW, RIDE.barY + 0.01, RIDE.barZ);
  p[C.LW] = -0.25;
  p[C.RW] = -0.25;
  p[C.LFG] = p[C.RFG] = 1.25;
  // look ahead, a glance around now and then
  p[C.NX] = -(p[C.HX] + p[C.SX]) * 0.85 + 0.05;
  p[C.NY] = 0.18 * Math.sin(t * 0.37) * Math.sin(t * 0.21);
  p[C.SMILE] = 0.8;
  p[C.TAIL] = 0.4 * clamp01(c.speed / 6);
}

/** E-scooter: standing tall, both hands on the T-bar, left foot forward on the deck, right foot behind it. Gliding. */
function scoot(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const t = c.time + c.seed * 5;
  const v = clamp01(c.speed / 7);
  p[C.HY] = 1.05 - HIP_Y + 0.006 * Math.sin(t * 2.3);
  p[C.HZ] = 0.07;
  p[C.HX] = -0.06 - 0.04 * v;
  p[C.SX] = -0.22 - 0.06 * v;
  p[C.HYAW] = 0.12; // hips square-ish, a little open to the back foot
  p[C.SY] = -0.1;
  const ay = SCOOT.deckY + ANKLE;
  footAt(p, true, -0.035, ay, SCOOT.frontZ, 0);
  footAt(p, false, 0.055, ay, SCOOT.backZ, 0);
  const [sy, sz] = shoulderPos(p);
  armIK(p, true, sy, sz, -SCOOT.barHalfW, SCOOT.barY + 0.01, SCOOT.barZ);
  armIK(p, false, sy, sz, SCOOT.barHalfW, SCOOT.barY + 0.01, SCOOT.barZ);
  p[C.LW] = -0.2;
  p[C.RW] = -0.2;
  p[C.LFG] = p[C.RFG] = 1.25;
  p[C.NX] = -(p[C.HX] + p[C.SX]) * 0.8 + 0.04;
  p[C.NY] = -0.12 + 0.15 * Math.sin(t * 0.37) * Math.sin(t * 0.21);
  p[C.SMILE] = 0.85;
  p[C.TAIL] = 0.35 * v;
}

/** Skateboard, rolling: side stance (regular: left foot at the nose), knees bent, arms out, looking where it goes. */
function skate(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const t = c.time + c.seed * 5;
  const v = clamp01(c.speed / 7);
  p[C.HYAW] = -Math.PI / 2 + 0.12; // facing the toe side (root +x), opened a touch toward the nose
  p[C.HY] = 0.9 - HIP_Y - 0.03 * v + 0.008 * Math.sin(t * 1.9);
  p[C.HXP] = 0.03;
  p[C.HX] = -0.12;
  p[C.SX] = -0.1;
  p[C.SY] = 0.35;
  const ay = SKATE_G.deckY + ANKLE;
  footAt(p, true, 0.0, ay, -SKATE_G.footZ, 0);
  footAt(p, false, 0.0, ay, SKATE_G.footZ, 0);
  // arms loose and out for balance, front arm leading
  const sw = 0.08 * Math.sin(t * 1.3);
  p[C.LSX] = 0.25 + sw;
  p[C.LSA] = 0.55 + c.armOut;
  p[C.LE] = 0.45;
  p[C.RSX] = -0.15 - sw;
  p[C.RSA] = 0.5 + c.armOut;
  p[C.RE] = 0.55;
  p[C.LFG] = p[C.RFG] = 0.3;
  // head turned to look down the board (body faces +x, travel is -z = body left)
  p[C.NY] = Math.PI / 2 - 0.12 - p[C.SY] * 0.9 + 0.1 * Math.sin(t * 0.33) * Math.sin(t * 0.19);
  p[C.NX] = 0.05;
  p[C.SMILE] = 0.9;
  p[C.TAIL] = 0.35 * v;
}

/** Skateboard push-kick: front foot on the board over the front truck, back foot pushes along the ground. */
function push(p: Pose, c: PoseCtx) {
  rest(p, c);
  p[C.GROUND] = 0;
  const u = frac(c.t / SKATE_PUSH.period);
  const ct = SKATE_PUSH.contact;
  p[C.HYAW] = -Math.PI / 2 + 1.05; // turned most of the way toward travel
  // foot on the ground: slides back during contact, swings forward after it
  let fz: number, lift: number;
  if (u < ct) {
    const s = u / ct;
    fz = -0.12 + 0.6 * (s - Math.sin(TAU * s) / (TAU * 1.6));
    lift = 0;
  } else {
    const s = (u - ct) / (1 - ct);
    fz = 0.48 - 0.6 * smooth(s);
    lift = 0.13 * Math.sin(Math.PI * s);
  }
  const reach = u < ct ? Math.sin((Math.PI * u) / ct) : 0; // bends deepest mid-kick
  p[C.HY] = 0.86 - HIP_Y - 0.06 * reach;
  p[C.HZ] = -0.06;
  p[C.HXP] = 0.06;
  p[C.HX] = -0.2;
  p[C.SX] = -0.18;
  p[C.SY] = -0.25;
  footAt(p, true, 0.0, SKATE_G.deckY + ANKLE, -SKATE_G.footZ + 0.02, 0);
  footAt(p, false, 0.21, ANKLE + lift, fz, u < ct ? 0.15 * smooth((u / ct - 0.6) / 0.4) : -0.2);
  // arms counter-swing with the kicking leg
  const a = Math.sin(TAU * u);
  p[C.LSX] = 0.35 * a;
  p[C.RSX] = -0.35 * a;
  p[C.LSA] = 0.22 + c.armOut;
  p[C.RSA] = 0.22 + c.armOut;
  p[C.LE] = 0.5;
  p[C.RE] = 0.5;
  p[C.LFG] = p[C.RFG] = 0.3;
  p[C.NY] = Math.PI / 2 - 1.05 - p[C.SY] * 0.9;
  p[C.NX] = -(p[C.HX] + p[C.SX]) * 0.6;
  p[C.SMILE] = 0.9;
}

function talk(p: Pose, c: PoseCtx) {
  locomotion(p, { ...c, speed: 0 });
  const t = c.t + c.seed * 3;
  p[C.RSX] = 0.45 + 0.3 * Math.sin(t * 2.9);
  p[C.RE] = 1.15 + 0.35 * Math.sin(t * 4.1);
  p[C.RSA] = 0.18 + 0.1 * Math.sin(t * 2.2);
  p[C.RST] = -0.3;
  p[C.LSX] = 0.3 + 0.25 * Math.sin(t * 2.3 + 1);
  p[C.LE] = 0.95 + 0.3 * Math.sin(t * 3.4 + 2);
  p[C.LSA] = 0.16;
  p[C.LST] = 0.3;
  p[C.LFG] = p[C.RFG] = 0.2 + 0.2 * Math.sin(t * 1.9);
  p[C.NX] += 0.06 * Math.sin(t * 3.1);
  p[C.NY] += 0.12 * Math.sin(t * 1.3);
  p[C.NZ] += 0.06 * Math.sin(t * 0.9);
  const flap = Math.abs(Math.sin(t * 11)) * (0.5 + 0.5 * Math.sin(t * 1.7));
  p[C.MOUTH] = 0.15 + 0.55 * flap;
  p[C.BROW] = 0.3 + 0.3 * Math.sin(t * 2);
  p[C.SMILE] = 0.5;
}

function wave(p: Pose, c: PoseCtx) {
  locomotion(p, { ...c, speed: 0 });
  const t = c.t;
  const up = key(t, [0, 0, 0.25, 1]);
  p[C.RSA] = 0.1 + 1.2 * up;
  p[C.RSX] = 0.35 * up;
  p[C.RST] = -1.35 * up;
  p[C.RE] = 0.1 + 1.55 * up;
  p[C.RSA] += 0.28 * Math.sin(t * 11) * up;
  p[C.RW] = 0.25 * Math.sin(t * 11 + 0.6) * up;
  p[C.RFG] = 0.35 * (1 - up);
  p[C.NZ] += 0.15 * up;
  p[C.NY] += -0.1 * up;
  p[C.SZ] -= 0.05 * up;
  p[C.HAPPY] = up;
  p[C.SMILE] = 1;
  p[C.MOUTH] = 0.25 * up;
  p[C.BROW] = 0.6;
}

function danceMove(p: Pose, move: number, b: number) {
  // b = beat phase (radians, one beat = 2pi)
  const s = Math.sin(b / 2), bc = 0.5 + 0.5 * Math.cos(b);
  switch (move) {
    case 0: {
      // bounce + alternating fist pumps ("raise the roof")
      const k = 0.12 + 0.3 * bc;
      p[C.LK] = p[C.RK] = k;
      p[C.LTX] = p[C.RTX] = k * 0.5;
      p[C.LF] = p[C.RF] = -k * 0.5;
      p[C.HROLL] = 0.1 * s;
      p[C.HXP] = 0.04 * s;
      p[C.SZ] = -0.1 * s;
      p[C.SX] = -0.06;
      p[C.LSA] = 1.0 + 0.5 * Math.max(0, -s);
      p[C.RSA] = 1.0 + 0.5 * Math.max(0, s);
      p[C.LST] = -1.2;
      p[C.RST] = -1.2;
      p[C.LE] = 1.5 - 0.6 * Math.max(0, -s);
      p[C.RE] = 1.5 - 0.6 * Math.max(0, s);
      p[C.LSX] = 0.2;
      p[C.RSX] = 0.2;
      p[C.LFG] = p[C.RFG] = 1.5;
      p[C.NX] = 0.1 * Math.cos(b);
      p[C.NZ] = -0.12 * s;
      break;
    }
    case 1: {
      // disco point: right arm up-right / down-left, left hand on hip, hip swing
      const sm = 0.5 + 0.5 * Math.sin(b / 2);
      const k = 0.1 + 0.22 * bc;
      p[C.LK] = p[C.RK] = k;
      p[C.LTX] = p[C.RTX] = k * 0.5;
      p[C.LF] = p[C.RF] = -k * 0.5;
      p[C.HROLL] = 0.12 * s;
      p[C.HXP] = 0.06 * s;
      p[C.SZ] = -0.15 * s;
      p[C.RSA] = 0.4 + 2.0 * sm;
      p[C.RSX] = 0.6 - 0.4 * sm;
      p[C.RE] = 0.1;
      p[C.RFG] = 1.2;
      p[C.LSA] = 0.75;
      p[C.LSX] = -0.15;
      p[C.LE] = 1.9;
      p[C.LST] = 1.5;
      p[C.NY] = -0.3 * sm + 0.1;
      p[C.NX] = 0.25 * sm - 0.05;
      break;
    }
    default: {
      // floss: straight arms swing side to side together, alternating front/back; hips swing the other way
      const sw = Math.sin(b / 2);
      const fbs = Math.cos(b / 2);
      p[C.HXP] = -0.07 * sw;
      p[C.HROLL] = -0.12 * sw;
      p[C.SZ] = 0.12 * sw;
      p[C.LK] = p[C.RK] = 0.15 + 0.1 * Math.abs(sw);
      p[C.LTX] = p[C.RTX] = 0.08;
      p[C.LF] = p[C.RF] = -0.08;
      p[C.RSA] = 0.35 + 0.35 * sw;
      p[C.LSA] = 0.35 - 0.35 * sw;
      p[C.RSX] = 0.45 * fbs;
      p[C.LSX] = -0.45 * fbs;
      p[C.RE] = 0.05;
      p[C.LE] = 0.05;
      p[C.LFG] = p[C.RFG] = 1.3;
      p[C.SY] = 0.15 * fbs;
      p[C.NZ] = 0.08 * sw;
    }
  }
}
const dTmp = new Float32Array(POSE_N);
function dance(p: Pose, c: PoseCtx) {
  const bpm = 124;
  const beat = (c.t * bpm) / 60;
  const b = beat * Math.PI * 2;
  const bar = 8; // beats per move
  const mv = Math.floor(beat / bar) % 3;
  rest(p, c);
  danceMove(p, mv, b);
  // blend into the next move over the last half beat
  const into = (beat % bar) - (bar - 0.5);
  if (into > 0) {
    dTmp.set(p);
    rest(p, c);
    danceMove(p, (mv + 1) % 3, b);
    const k = smooth(into / 0.5);
    for (let i = 0; i < POSE_N; i++) p[i] = dTmp[i] + (p[i] - dTmp[i]) * k;
  }
  plant(p);
  p[C.HAPPY] = 1;
  p[C.SMILE] = 1;
  p[C.MOUTH] = 0.2;
  p[C.BROW] = 0.4;
  p[C.EYE] = 1;
  p[C.TAIL] = 0.5 * Math.sin(b);
}

function cheer(p: Pose, c: PoseCtx) {
  rest(p, c);
  const t = c.t;
  const up = key(t, [0, 0, 0.18, 1]);
  const pump = Math.sin(t * 8);
  const hop = Math.max(0, Math.sin(t * 8));
  const k = 0.12 + 0.25 * (1 - hop);
  p[C.LK] = p[C.RK] = k;
  p[C.LTX] = p[C.RTX] = k * 0.5;
  p[C.LF] = p[C.RF] = -k * 0.5 - 0.3 * hop * up;
  p[C.HY] = 0.05 * hop * up;
  p[C.LSA] = 0.1 + (2.45 + 0.15 * pump) * up;
  p[C.RSA] = 0.1 + (2.45 + 0.15 * pump) * up;
  p[C.LSX] = 0.25 * up;
  p[C.RSX] = 0.25 * up;
  p[C.LE] = 0.25 + 0.25 * pump;
  p[C.RE] = 0.25 + 0.25 * pump;
  p[C.LFG] = p[C.RFG] = 1.5;
  p[C.NX] = 0.25 * up;
  p[C.SX] = 0.08 * up;
  p[C.HAPPY] = up;
  p[C.MOUTH] = 0.85 * up;
  p[C.SMILE] = 1;
  p[C.BROW] = 1;
  p[C.TAIL] = 0.6 * pump;
}

function clap(p: Pose, c: PoseCtx) {
  locomotion(p, { ...c, speed: 0 });
  const t = c.t;
  const up = key(t, [0, 0, 0.2, 1]);
  const o = 0.5 + 0.5 * Math.cos(t * 10);
  p[C.LSX] = 0.95 * up;
  p[C.RSX] = 0.95 * up;
  p[C.LE] = 0.15 + 1.15 * up;
  p[C.RE] = 0.15 + 1.15 * up;
  p[C.LST] = 0.9 * up;
  p[C.RST] = 0.9 * up;
  p[C.LSA] = 0.08 + (-0.22 + 0.45 * o) * up;
  p[C.RSA] = 0.08 + (-0.22 + 0.45 * o) * up;
  p[C.LFG] = p[C.RFG] = 0.1;
  p[C.NX] += 0.05;
  p[C.NZ] += 0.06 * Math.sin(t * 2.5);
  p[C.HAPPY] = 0.9 * up;
  p[C.SMILE] = 1;
  p[C.MOUTH] = 0.3;
  p[C.BROW] = 0.5;
}

function point(p: Pose, c: PoseCtx) {
  locomotion(p, { ...c, speed: 0 });
  const t = c.t;
  const up = key(t, [0, 0, 0.18, 1]);
  const jb = Math.sin(t * 6) * 0.04 * up;
  p[C.RSX] = 1.5 * up + jb;
  p[C.RSA] = 0.1;
  p[C.RE] = 0.05;
  p[C.RST] = -0.3 * up;
  p[C.RFG] = 0.35 + 0.9 * up;
  p[C.LSA] = 0.1 + 0.6 * up;
  p[C.LSX] = -0.15 * up;
  p[C.LE] = 0.15 + 1.75 * up;
  p[C.LST] = 1.5 * up;
  p[C.SY] = 0.12 * up;
  p[C.NY] = -0.1 * up;
  p[C.NX] += 0.06 * up;
  p[C.BROW] = 0.8;
  p[C.MOUTH] = 0.35 * up;
  p[C.SMILE] = 0.8;
}

function laugh(p: Pose, c: PoseCtx) {
  locomotion(p, { ...c, speed: 0 });
  const t = c.t;
  const cyc = t % 2.4;
  const back = key(cyc, [0, 0, 0.2, 1, 1.1, 1, 1.35, 0, 2.2, 0, 2.4, 0]);
  const fwd = key(cyc, [1.1, 0, 1.35, 1, 2.15, 1, 2.4, 0]);
  const shake = Math.sin(t * 22) * 0.035;
  p[C.SX] = 0.24 * back - 0.45 * fwd + shake;
  p[C.NX] = 0.35 * back - 0.05 * fwd + shake;
  p[C.LK] += 0.3 * fwd;
  p[C.RK] += 0.3 * fwd;
  p[C.LTX] += 0.15 * fwd;
  p[C.RTX] += 0.15 * fwd;
  p[C.LF] -= 0.15 * fwd;
  p[C.RF] -= 0.15 * fwd;
  // left hand on belly, right hand slaps the knee when folding forward
  p[C.LSX] = 0.45;
  p[C.LE] = 1.65;
  p[C.LSA] = -0.05;
  p[C.LST] = 0.6;
  p[C.RSA] = 0.25 + 0.2 * back;
  p[C.RSX] = 0.25 * back + 0.35 * fwd;
  p[C.RE] = 0.35 + 0.2 * back;
  p[C.LFG] = p[C.RFG] = 0.2;
  p[C.HAPPY] = 1;
  p[C.MOUTH] = 0.75 + 0.25 * Math.abs(Math.sin(t * 14));
  p[C.SMILE] = 1;
  p[C.BROW] = 0.9;
}

function flex(p: Pose, c: PoseCtx) {
  locomotion(p, { ...c, speed: 0 });
  const t = c.t;
  const up = key(t, [0, 0, 0.25, 1]);
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  p[C.LSA] = 0.08 + 1.4 * up;
  p[C.RSA] = 0.08 + 1.4 * up;
  p[C.LST] = -1.4 * up;
  p[C.RST] = -1.4 * up;
  p[C.LE] = 0.15 + (1.7 + 0.35 * pulse) * up;
  p[C.RE] = 0.15 + (1.7 + 0.35 * pulse) * up;
  p[C.LSX] = 0.1 * up;
  p[C.RSX] = 0.1 * up;
  p[C.LFG] = p[C.RFG] = 0.35 + 1.2 * up;
  p[C.SX] = 0.06 * up;
  p[C.NX] = 0.1 * up;
  p[C.NY] = 0.3 * Math.sin(t * 1.5) * up;
  p[C.BROW] = -0.4 + 1.2 * pulse;
  p[C.SMILE] = 1;
  p[C.MOUTH] = 0.15;
}

// Punching, throwing and getting hit are upper-body moves: the legs keep doing what the body is doing (walk, run, jump).
// Full-body versions of these froze the legs in a planted stance while the player kept walking, which read as sliding.
const LEGS: readonly number[] = [C.HY, C.HZ, C.HXP, C.HX, C.HYAW, C.HROLL, C.LTX, C.LTA, C.LK, C.LF, C.RTX, C.RTA, C.RK, C.RF, C.GROUND, C.LC, C.RC, C.LL, C.RL];
const _legs = newPose();
function overLegs(p: Pose, c: PoseCtx) {
  const air = c.air > 0;
  const w = air ? 1 : smooth(c.speed / 0.6);
  if (w < 0.01) return;
  const turn = p[C.SY] + p[C.HYAW]; // how far the punch twists the chest, whatever the hips do
  if (c.air === 1) jump(_legs, c);
  else if (air) fall(_legs, c);
  else locomotion(_legs, c);
  for (const i of LEGS) p[i] += (_legs[i] - p[i]) * w;
  p[C.SY] = turn - p[C.HYAW];
  if (!air) p[C.SX] += _legs[C.SX] * w; // keep leaning into a run
  p[C.NY] = -turn * 0.8;
  p[C.NX] -= (_legs[C.HX] + _legs[C.SX]) * 0.75 * w;
  p[C.TAIL] = _legs[C.TAIL];
}

/** Compute the target pose for an anim state. Locomotion states share one continuous function. */
export function computePose(anim: AnimState, p: Pose, c: PoseCtx) {
  switch (anim) {
    case "idle":
    case "walk":
    case "run":
    case "crouch":
      locomotion(p, c);
      break;
    case "jump":
      jump(p, c);
      break;
    case "fall":
      fall(p, c);
      break;
    case "jab":
      jab(p, c);
      overLegs(p, c);
      break;
    case "guard":
      guard(p, c);
      break;
    case "throw":
      throwPose(p, c);
      overLegs(p, c);
      break;
    case "hit":
      hit(p, c);
      overLegs(p, c);
      break;
    case "knocked":
      knocked(p, c);
      break;
    case "crawl":
      crawl(p, c);
      break;
    case "sit":
      sit(p, c);
      break;
    case "ride":
      ride(p, c);
      break;
    case "scoot":
      scoot(p, c);
      break;
    case "skate":
      skate(p, c);
      break;
    case "push":
      push(p, c);
      break;
    case "talk":
      talk(p, c);
      break;
    case "swim":
      swim(p, c);
      break;
    case "tread":
      tread(p, c);
      break;
    case "dive":
      dive(p, c);
      break;
    case "wave":
      wave(p, c);
      break;
    case "dance":
      dance(p, c);
      break;
    case "cheer":
      cheer(p, c);
      break;
    case "clap":
      clap(p, c);
      break;
    case "point":
      point(p, c);
      break;
    case "laugh":
      laugh(p, c);
      break;
    case "flex":
      flex(p, c);
      break;
    default:
      locomotion(p, c);
  }
}

/** Anims that are one continuous family (no crossfade between them). */
export function animGroup(a: AnimState): string {
  return a === "idle" || a === "walk" || a === "run" || a === "crouch" ? "loco" : a;
}
/** Crossfade time into `to` from `from`. */
export function fadeTime(from: AnimState, to: AnimState): number {
  if (to === "jab") return 0.06;
  if (to === "hit" || to === "throw") return 0.08;
  if (to === "jump" || to === "dive") return 0.1;
  if (from === "knocked") return 0.45;
  if (to === "knocked") return 0.1;
  if (to === "crawl" || from === "crawl") return 0.3;
  if (to === "swim" || from === "swim" || to === "tread" || from === "tread") return 0.4;
  if (to === "sit" || from === "sit") return 0.35;
  if (to === "ride" || from === "ride") return 0.25;
  if ((to === "skate" && from === "push") || (to === "push" && from === "skate")) return 0.16;
  if (to === "scoot" || from === "scoot" || to === "skate" || from === "skate" || to === "push" || from === "push") return 0.22;
  return 0.2;
}
