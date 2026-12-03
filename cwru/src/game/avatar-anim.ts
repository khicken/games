import type { AnimState, Held } from "./contracts";

// Procedural poses. A pose is a flat Float32Array of joint channels; avatar.ts blends and applies them to bones.
// Conventions (radians): swing X > 0 moves a limb forward; abduct A > 0 moves it out to the side; bend K/E > 0
// flexes the knee (shin back) / elbow (forearm forward); spine SX < 0 leans forward; head NX > 0 looks up;
// hips HX < 0 pitches the whole body forward (crawl), > 0 backward (knocked).

export const C = {
  HY: 0, HZ: 1, HXP: 2, HX: 3, HYAW: 4, HROLL: 5, SX: 6, SY: 7, SZ: 8, NX: 9, NY: 10, NZ: 11, LSX: 12, LSA: 13, LST: 14, LE: 15, LW: 16, RSX: 17, RSA: 18, RST: 19, RE: 20, RW: 21, LTX: 22, LTA: 23, LK: 24, LF: 25, RTX: 26, RTA: 27, RK: 28, RF: 29, EYE: 30, HAPPY: 31, BROW: 32, SMILE: 33, MOUTH: 34, TAIL: 35, N: 36,
} as const;
export const POSE_N: number = C.N;
export type Pose = Float32Array;
export const newPose = (): Pose => new Float32Array(POSE_N);

export interface PoseCtx {
  t: number; // seconds since this anim started
  time: number; // global clock
  phase: number; // locomotion phase (radians)
  speed: number;
  crouch: number; // 0..1
  held: Held;
  holdW: number; // 0..1 blend of the held-item arm pose
  sitH: number; // 0 = on the ground, else seat height
  seed: number; // per-avatar variation
}

/** Distance covered per footstep at a given speed (player.ts uses it for footstep events). */
export function stepLength(speed: number): number {
  return 0.42 + 0.2 * Math.min(speed, 6);
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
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

function rest(p: Pose) {
  p.fill(0);
  p[C.EYE] = 1;
  p[C.SMILE] = 0.6;
  p[C.LSA] = 0.08;
  p[C.RSA] = 0.08;
  p[C.LE] = 0.12;
  p[C.RE] = 0.12;
}

// ---------------------------------------------------------------------------------------------
// Locomotion: idle / walk / run / crouch from speed. Continuous in speed, so it never needs a crossfade.
// ---------------------------------------------------------------------------------------------

function locomotion(p: Pose, c: PoseCtx) {
  rest(p);
  const s = c.speed;
  const w = clamp01(s / 1.6);
  const r = clamp01((s - 2) / 2.8);
  const ph = c.phase;
  const sn = Math.sin(ph), cs = Math.cos(ph);
  const idle = 1 - w;
  const t = c.time + c.seed * 10;

  // legs
  const amp = 0.5 * w + 0.38 * r;
  p[C.LTX] = amp * sn;
  p[C.RTX] = -amp * sn;
  const kb = 0.55 * w + 0.95 * r;
  p[C.LK] = 0.08 * w + kb * Math.max(0, cs) + 0.25 * r * Math.max(0, -sn);
  p[C.RK] = 0.08 * w + kb * Math.max(0, -cs) + 0.25 * r * Math.max(0, sn);
  p[C.LF] = -(p[C.LTX] - p[C.LK]) * 0.55 - 0.1 * w * Math.max(0, -sn);
  p[C.RF] = -(p[C.RTX] - p[C.RK]) * 0.55 - 0.1 * w * Math.max(0, sn);
  p[C.LTA] = 0.02 + 0.03 * idle;
  p[C.RTA] = 0.02 + 0.03 * idle;

  // body bounce, twist, lean
  const c2 = Math.cos(2 * ph);
  p[C.HY] = (0.022 * w + 0.05 * r) * c2 - 0.015 * w - 0.04 * r;
  p[C.HYAW] = 0.14 * (w - 0.4 * r) * sn;
  p[C.HROLL] = 0.035 * w * cs * (1 - r);
  p[C.SY] = -0.2 * (w + 0.3 * r) * sn;
  p[C.SX] = -(0.05 * w + 0.24 * r) + 0.02 * r * c2;
  p[C.NX] = 0.03 * w * c2 + 0.16 * r;
  p[C.NY] = -p[C.SY] * 0.6 - p[C.HYAW] * 0.6;

  // arms swing opposite to the legs
  const aa = 0.42 * w + 0.6 * r;
  p[C.LSX] = -aa * sn + 0.06 * r;
  p[C.RSX] = aa * sn + 0.06 * r;
  p[C.LE] = 0.18 + 0.22 * w + 1.15 * r + 0.25 * r * Math.max(0, -sn);
  p[C.RE] = 0.18 + 0.22 * w + 1.15 * r + 0.25 * r * Math.max(0, sn);
  p[C.LSA] = 0.1 + 0.06 * r;
  p[C.RSA] = 0.1 + 0.06 * r;

  // idle breathing, weight shift
  const br = Math.sin(t * 1.7);
  p[C.SX] += 0.018 * br * idle;
  p[C.LSA] += 0.025 * (0.5 + 0.5 * br) * idle;
  p[C.RSA] += 0.025 * (0.5 + 0.5 * br) * idle;
  p[C.HY] += -0.004 * br * idle;
  const sway = Math.sin(t * 0.45);
  p[C.HXP] = 0.012 * sway * idle;
  p[C.HROLL] += 0.025 * sway * idle;
  p[C.SZ] = -0.02 * sway * idle;
  p[C.LK] += (0.03 + 0.04 * Math.max(0, -sway)) * idle;
  p[C.RK] += (0.03 + 0.04 * Math.max(0, sway)) * idle;
  p[C.TAIL] = 0.25 * r * Math.sin(ph * 2 + 1) + 0.12 * w * Math.sin(ph * 2 + 1);

  // crouch / sneak
  const k = c.crouch;
  if (k > 0) {
    p[C.HY] -= 0.3 * k;
    p[C.LTX] += 0.85 * k;
    p[C.RTX] += 0.85 * k;
    p[C.LK] += 1.45 * k;
    p[C.RK] += 1.45 * k;
    p[C.LF] += 0.6 * k;
    p[C.RF] += 0.6 * k;
    p[C.SX] -= 0.38 * k;
    p[C.NX] += 0.3 * k;
    p[C.LSX] += 0.35 * k;
    p[C.RSX] += 0.35 * k;
    p[C.LE] += 0.5 * k;
    p[C.RE] += 0.5 * k;
    p[C.LTA] += 0.12 * k;
    p[C.RTA] += 0.12 * k;
  }
  heldArm(p, c);
}

/** Right-arm pose for the held item, blended by holdW. */
function heldArm(p: Pose, c: PoseCtx) {
  const h = c.held, w = c.holdW;
  if (w <= 0.001) return;
  const lerp = (i: number, v: number) => (p[i] = p[i] + (v - p[i]) * w);
  switch (h) {
    case "coffee":
      lerp(C.RSX, 0.32 + p[C.RSX] * 0.15);
      lerp(C.RE, 1.25);
      lerp(C.RSA, 0.05);
      lerp(C.RST, -0.2);
      break;
    case "phone":
      lerp(C.RSX, 0.4);
      lerp(C.RE, 1.25);
      lerp(C.RSA, -0.05);
      lerp(C.RST, -0.5);
      if (c.speed < 0.5) lerp(C.NX, -0.35);
      break;
    case "book":
      lerp(C.RSX, p[C.RSX] * 0.4);
      lerp(C.RE, 0.35);
      lerp(C.RSA, 0.14);
      break;
    case "frisbee":
    case "snowball":
      lerp(C.RE, p[C.RE] + 0.25);
      break;
  }
}

// ---------------------------------------------------------------------------------------------
// One-shots and states
// ---------------------------------------------------------------------------------------------

function jump(p: Pose, c: PoseCtx) {
  rest(p);
  const t = c.t;
  const tuck = key(t, [0, 0.2, 0.18, 1]);
  p[C.LTX] = 0.75 * tuck;
  p[C.LK] = 1.25 * tuck;
  p[C.RTX] = -0.15;
  p[C.RK] = 0.45 * tuck;
  p[C.LF] = 0.3;
  p[C.RF] = 0.4;
  p[C.LSA] = 0.55;
  p[C.RSA] = 0.55;
  p[C.LSX] = -0.35;
  p[C.RSX] = 0.75;
  p[C.LE] = 0.45;
  p[C.RE] = 0.65;
  p[C.SX] = -0.08;
  p[C.NX] = 0.12;
  p[C.MOUTH] = 0.35;
  p[C.BROW] = 0.6;
  p[C.TAIL] = -0.5;
  heldArm(p, c);
}

function fall(p: Pose, c: PoseCtx) {
  rest(p);
  const f = c.time * 11;
  p[C.LSA] = 1.15 + 0.22 * Math.sin(f);
  p[C.RSA] = 1.15 + 0.22 * Math.sin(f + 1.7);
  p[C.LSX] = 0.2 + 0.2 * Math.sin(f * 0.7);
  p[C.RSX] = 0.2 + 0.2 * Math.sin(f * 0.7 + 2);
  p[C.LE] = 0.5;
  p[C.RE] = 0.5;
  p[C.LTX] = 0.35 + 0.15 * Math.sin(f * 0.8);
  p[C.RTX] = -0.05 - 0.15 * Math.sin(f * 0.8);
  p[C.LK] = 0.55;
  p[C.RK] = 0.35;
  p[C.LTA] = 0.12;
  p[C.RTA] = 0.12;
  p[C.NX] = -0.12;
  p[C.MOUTH] = 0.6;
  p[C.SMILE] = 0;
  p[C.BROW] = 1;
  p[C.TAIL] = 0.6;
}

function jab(p: Pose, c: PoseCtx) {
  rest(p);
  const t = c.t;
  // guard stance
  p[C.LTX] = 0.28;
  p[C.RTX] = -0.22;
  p[C.LK] = 0.3;
  p[C.RK] = 0.25;
  p[C.LF] = 0.1;
  p[C.HY] = -0.04;
  p[C.LSX] = 0.95;
  p[C.LE] = 2.1;
  p[C.LSA] = 0.25;
  p[C.LST] = 0.4;
  // the punch: chamber 0-0.06, strike 0.06-0.13, hold, recover by 0.4
  p[C.RSX] = key(t, [0, 0.6, 0.06, 0.55, 0.12, 1.55, 0.2, 1.5, 0.4, 0.8]);
  p[C.RE] = key(t, [0, 1.9, 0.06, 2.2, 0.12, 0.05, 0.2, 0.1, 0.4, 1.9]);
  p[C.RSA] = key(t, [0, 0.25, 0.12, 0.05, 0.4, 0.25]);
  p[C.RST] = -0.3;
  p[C.SY] = key(t, [0, -0.15, 0.06, -0.25, 0.12, 0.45, 0.22, 0.4, 0.4, 0]);
  p[C.HYAW] = key(t, [0, 0, 0.12, 0.15, 0.4, 0]);
  p[C.SX] = key(t, [0, -0.08, 0.12, -0.18, 0.4, -0.08]);
  p[C.NY] = -p[C.SY] * 0.7;
  p[C.BROW] = -0.6;
  p[C.SMILE] = 0.2;
  p[C.MOUTH] = key(t, [0.08, 0, 0.12, 0.35, 0.3, 0]);
}

function guard(p: Pose, c: PoseCtx) {
  rest(p);
  const b = Math.sin(c.time * 5) * 0.015;
  p[C.HY] = -0.06 + b;
  p[C.LTX] = 0.3;
  p[C.RTX] = -0.15;
  p[C.LK] = 0.35;
  p[C.RK] = 0.3;
  p[C.LF] = 0.05;
  p[C.LSX] = 1.05;
  p[C.RSX] = 1.05;
  p[C.LE] = 2.25;
  p[C.RE] = 2.25;
  p[C.LSA] = 0.32;
  p[C.RSA] = 0.32;
  p[C.LST] = 0.55;
  p[C.RST] = 0.55;
  p[C.SX] = -0.14;
  p[C.NX] = -0.08;
  p[C.BROW] = -0.7;
  p[C.SMILE] = 0;
}

function throwPose(p: Pose, c: PoseCtx) {
  rest(p);
  const t = c.t;
  p[C.LTX] = key(t, [0, 0.1, 0.22, 0.45, 0.4, 0.2]);
  p[C.RTX] = key(t, [0, -0.1, 0.22, -0.3, 0.4, -0.05]);
  p[C.LK] = 0.25;
  p[C.RK] = key(t, [0, 0.2, 0.3, 0.45, 0.6, 0.15]);
  p[C.RSA] = key(t, [0, 0.3, 0.2, 1.75, 0.3, 0.6, 0.55, 0.15]);
  p[C.RSX] = key(t, [0, 0.0, 0.2, -0.35, 0.3, 1.5, 0.42, 1.0, 0.6, 0.1]);
  p[C.RE] = key(t, [0, 0.4, 0.2, 1.7, 0.3, 0.15, 0.6, 0.2]);
  p[C.RST] = key(t, [0, 0, 0.2, 1.2, 0.3, 0.2, 0.6, 0]);
  p[C.LSX] = key(t, [0, 0.3, 0.2, 1.1, 0.32, 0.35, 0.6, 0.1]);
  p[C.LSA] = key(t, [0, 0.2, 0.2, 0.5, 0.32, 0.25]);
  p[C.LE] = 0.4;
  p[C.SY] = key(t, [0, 0, 0.2, 0.55, 0.3, -0.5, 0.45, -0.35, 0.65, 0]);
  p[C.SX] = key(t, [0, -0.05, 0.2, 0.12, 0.3, -0.25, 0.65, -0.05]);
  p[C.NY] = -p[C.SY] * 0.75;
  p[C.BROW] = -0.4;
  p[C.MOUTH] = key(t, [0.2, 0, 0.28, 0.4, 0.45, 0]);
}

function hit(p: Pose, c: PoseCtx) {
  rest(p);
  const t = c.t;
  const f = key(t, [0, 0, 0.05, 1, 0.4, 0]);
  p[C.SX] = 0.3 * f;
  p[C.NX] = 0.45 * f;
  p[C.HZ] = 0.05 * f;
  p[C.LSX] = 0.6 * f;
  p[C.RSX] = 0.6 * f;
  p[C.LE] = 0.12 + 1.2 * f;
  p[C.RE] = 0.12 + 1.2 * f;
  p[C.LSA] = 0.08 + 0.4 * f;
  p[C.RSA] = 0.08 + 0.4 * f;
  p[C.LK] = 0.3 * f;
  p[C.RK] = 0.3 * f;
  p[C.EYE] = 1 - 0.8 * f;
  p[C.MOUTH] = 0.6 * f;
  p[C.SMILE] = 0;
  p[C.BROW] = 1;
}

function knocked(p: Pose, c: PoseCtx) {
  rest(p);
  const t = c.t;
  const down = key(t, [0, 0, 0.42, 1]);
  const fall = down * down;
  p[C.HX] = 1.42 * fall;
  p[C.HY] = -0.68 * fall;
  p[C.HZ] = 0.25 * fall;
  p[C.LSA] = 0.3 + 1.0 * down;
  p[C.RSA] = 0.3 + 1.2 * down;
  p[C.LSX] = 0.6 * (1 - down) + 0.2;
  p[C.RSX] = 0.6 * (1 - down) - 0.1;
  p[C.LE] = 0.5;
  p[C.RE] = 0.3;
  p[C.LTX] = 0.15 + 0.15 * down;
  p[C.RTX] = 0.2 + 0.5 * down;
  p[C.LK] = 0.25;
  p[C.RK] = 0.9 * down;
  p[C.LTA] = 0.15;
  p[C.RTA] = 0.1;
  const wob = t > 0.42 ? Math.sin(t * 3) * 0.08 : 0;
  p[C.NY] = wob * 2;
  p[C.NX] = -0.2 * down;
  p[C.EYE] = 1 - 0.85 * down;
  p[C.MOUTH] = 0.4 * down;
  p[C.SMILE] = 0;
  p[C.BROW] = 1;
}

function crawl(p: Pose, c: PoseCtx) {
  rest(p);
  const ph = c.phase;
  const m = clamp01(c.speed / 0.6);
  const sn = Math.sin(ph), cs = Math.cos(ph);
  const br = Math.sin(c.time * 2) * (1 - m);
  p[C.HX] = -1.38;
  p[C.HY] = -0.38 + 0.012 * Math.cos(2 * ph) * m + 0.006 * br;
  p[C.HZ] = 0.06;
  p[C.SX] = 0.05;
  p[C.NX] = 1.15;
  // arms reach down to the floor (diagonal gait: left arm with right leg)
  p[C.LSX] = 1.38 + 0.32 * sn * m;
  p[C.RSX] = 1.38 - 0.32 * sn * m;
  p[C.LE] = 0.15 + 0.35 * Math.max(0, cs) * m;
  p[C.RE] = 0.15 + 0.35 * Math.max(0, -cs) * m;
  p[C.LSA] = 0.12;
  p[C.RSA] = 0.12;
  p[C.LW] = -0.9;
  p[C.RW] = -0.9;
  // knees on the floor, shins back
  p[C.LTX] = 1.5 - 0.3 * sn * m;
  p[C.RTX] = 1.5 + 0.3 * sn * m;
  p[C.LK] = 1.45 + 0.25 * Math.max(0, -cs) * m;
  p[C.RK] = 1.45 + 0.25 * Math.max(0, cs) * m;
  p[C.LF] = 0.6;
  p[C.RF] = 0.6;
  p[C.LTA] = 0.06;
  p[C.RTA] = 0.06;
  p[C.HYAW] = 0.08 * sn * m;
  p[C.SY] = -0.1 * sn * m;
  p[C.TAIL] = 0.8;
}

function sit(p: Pose, c: PoseCtx) {
  rest(p);
  const t = c.time + c.seed * 7;
  if (c.sitH <= 0.05) {
    // on the ground, knees up, leaning back on the hands
    p[C.HY] = -0.69;
    p[C.HZ] = 0.04;
    p[C.LTX] = 1.85;
    p[C.RTX] = 1.6;
    p[C.LK] = 2.0;
    p[C.RK] = 1.5;
    p[C.LF] = 0.4;
    p[C.RF] = 0.2;
    p[C.LTA] = 0.12;
    p[C.RTA] = 0.2;
    p[C.SX] = 0.22;
    p[C.LSX] = -0.55;
    p[C.RSX] = -0.55;
    p[C.LSA] = 0.25;
    p[C.RSA] = 0.25;
    p[C.LE] = 0.05;
    p[C.RE] = 0.05;
    p[C.NX] = -0.1 + 0.05 * Math.sin(t * 0.5);
  } else {
    // on a bench / ledge: hips at seat height, shins down
    p[C.HY] = c.sitH + 0.1 - 0.8;
    p[C.HZ] = 0.04;
    p[C.LTX] = 1.5;
    p[C.RTX] = 1.45;
    p[C.LK] = 1.45;
    p[C.RK] = 1.3;
    p[C.LF] = 0.05;
    p[C.LTA] = 0.06;
    p[C.RTA] = 0.08;
    p[C.SX] = 0.06;
    p[C.LSX] = 0.55;
    p[C.RSX] = 0.55;
    p[C.LE] = 0.75;
    p[C.RE] = 0.75;
    p[C.LSA] = 0.12;
    p[C.RSA] = 0.12;
  }
  p[C.NY] = 0.25 * Math.sin(t * 0.31) * Math.sin(t * 0.17);
  p[C.SX] += 0.015 * Math.sin(t * 1.6);
  heldArm(p, { ...c, speed: 0 });
}

function talk(p: Pose, c: PoseCtx) {
  locomotion(p, { ...c, speed: 0 });
  const t = c.t + c.seed * 3;
  p[C.RSX] = 0.45 + 0.3 * Math.sin(t * 2.9);
  p[C.RE] = 1.1 + 0.35 * Math.sin(t * 4.1);
  p[C.RSA] = 0.2 + 0.1 * Math.sin(t * 2.2);
  p[C.RST] = -0.3;
  p[C.LSX] = 0.3 + 0.25 * Math.sin(t * 2.3 + 1);
  p[C.LE] = 0.9 + 0.3 * Math.sin(t * 3.4 + 2);
  p[C.LSA] = 0.18;
  p[C.LST] = 0.3;
  p[C.NX] = 0.06 * Math.sin(t * 3.1);
  p[C.NY] = 0.12 * Math.sin(t * 1.3);
  p[C.NZ] = 0.06 * Math.sin(t * 0.9);
  const flap = Math.abs(Math.sin(t * 11)) * (0.5 + 0.5 * Math.sin(t * 1.7));
  p[C.MOUTH] = 0.15 + 0.55 * flap;
  p[C.BROW] = 0.3 + 0.3 * Math.sin(t * 2);
  p[C.SMILE] = 0.5;
}

function wave(p: Pose, c: PoseCtx) {
  locomotion(p, { ...c, speed: 0 });
  const t = c.t;
  const up = key(t, [0, 0, 0.25, 1]);
  p[C.RSA] = 0.1 + 1.25 * up;
  p[C.RSX] = 0.35 * up;
  p[C.RST] = -1.35 * up;
  p[C.RE] = 0.1 + 1.55 * up;
  p[C.RSA] += 0.3 * Math.sin(t * 11) * up;
  p[C.RW] = 0.25 * Math.sin(t * 11 + 0.6) * up;
  p[C.NZ] = 0.15 * up;
  p[C.NY] = -0.1 * up;
  p[C.HROLL] -= 0.04 * up;
  p[C.HAPPY] = up;
  p[C.SMILE] = 1;
  p[C.MOUTH] = 0.25 * up;
  p[C.BROW] = 0.6;
}

function danceMove(p: Pose, c: PoseCtx, move: number, b: number) {
  // b = beat phase (radians, one beat = 2pi)
  const s = Math.sin(b / 2), bc = 0.5 + 0.5 * Math.cos(b);
  const bounce = Math.abs(Math.sin(b / 2));
  switch (move) {
    case 0: {
      // bounce + alternating fist pumps ("raise the roof")
      p[C.HY] = -0.05 * bc;
      p[C.LK] = p[C.RK] = 0.15 + 0.28 * bc;
      p[C.LTX] = p[C.RTX] = 0.08 + 0.14 * bc;
      p[C.LF] = p[C.RF] = -0.1 - 0.14 * bc;
      p[C.HROLL] = 0.1 * s;
      p[C.HXP] = 0.04 * s;
      p[C.SZ] = -0.08 * s;
      p[C.SX] = -0.05;
      p[C.LSA] = 1.0 + 0.5 * Math.max(0, -s);
      p[C.RSA] = 1.0 + 0.5 * Math.max(0, s);
      p[C.LST] = -1.2;
      p[C.RST] = -1.2;
      p[C.LE] = 1.5 - 0.6 * Math.max(0, -s);
      p[C.RE] = 1.5 - 0.6 * Math.max(0, s);
      p[C.LSX] = 0.2;
      p[C.RSX] = 0.2;
      p[C.NX] = 0.1 * Math.cos(b);
      p[C.NZ] = -0.12 * s;
      break;
    }
    case 1: {
      // disco point: right arm up-right / down-left, left hand on hip, hip swing
      const up = Math.sin(b / 2) > 0 ? 1 : 0;
      const sm = 0.5 + 0.5 * Math.sin(b / 2 - Math.PI / 2 + Math.PI / 2);
      void up;
      p[C.HY] = -0.035 * bc;
      p[C.LK] = p[C.RK] = 0.12 + 0.2 * bc;
      p[C.HROLL] = 0.12 * s;
      p[C.HXP] = 0.06 * s;
      p[C.SZ] = -0.14 * s;
      p[C.RSA] = 0.4 + 2.0 * sm;
      p[C.RSX] = 0.6 - 0.4 * sm;
      p[C.RE] = 0.1;
      p[C.RST] = 0;
      p[C.LSA] = 0.75;
      p[C.LSX] = -0.15;
      p[C.LE] = 1.9;
      p[C.LST] = 1.5;
      p[C.NY] = -0.3 * sm + 0.1;
      p[C.NX] = 0.25 * sm - 0.05;
      p[C.LTA] = 0.1 + 0.08 * Math.max(0, -s);
      p[C.RTA] = 0.1 + 0.08 * Math.max(0, s);
      break;
    }
    default: {
      // floss: straight arms swing side to side together, alternating front/back; hips swing the other way
      const sw = Math.sin(b / 2);
      const fb = Math.cos(b / 2) >= 0 ? 1 : -1;
      const fbs = Math.cos(b / 2) * 1.0;
      void fb;
      p[C.HXP] = -0.07 * sw;
      p[C.HROLL] = -0.12 * sw;
      p[C.SZ] = 0.1 * sw;
      p[C.HY] = -0.03 * bounce;
      p[C.LK] = p[C.RK] = 0.15;
      p[C.RSA] = 0.35 + 0.35 * sw;
      p[C.LSA] = 0.35 - 0.35 * sw;
      p[C.RSX] = 0.45 * fbs;
      p[C.LSX] = -0.45 * fbs;
      p[C.RE] = 0.05;
      p[C.LE] = 0.05;
      p[C.SY] = 0.15 * fbs;
      p[C.NZ] = 0.08 * sw;
      p[C.LTA] = 0.06 + 0.06 * Math.max(0, sw);
      p[C.RTA] = 0.06 + 0.06 * Math.max(0, -sw);
    }
  }
}
const dTmp = new Float32Array(POSE_N);
function dance(p: Pose, c: PoseCtx) {
  rest(p);
  const bpm = 124;
  const beat = (c.t * bpm) / 60;
  const b = beat * Math.PI * 2;
  const bar = 8; // beats per move
  const mv = Math.floor(beat / bar) % 3;
  danceMove(p, c, mv, b);
  // blend into the next move over the last half beat
  const into = (beat % bar) - (bar - 0.5);
  if (into > 0) {
    dTmp.set(p);
    rest(p);
    danceMove(p, c, (mv + 1) % 3, b);
    const k = smooth(into / 0.5);
    for (let i = 0; i < POSE_N; i++) p[i] = dTmp[i] + (p[i] - dTmp[i]) * k;
  }
  p[C.HAPPY] = 1;
  p[C.SMILE] = 1;
  p[C.MOUTH] = 0.2;
  p[C.BROW] = 0.4;
  p[C.EYE] = 1;
  p[C.TAIL] = 0.5 * Math.sin(b);
}

function cheer(p: Pose, c: PoseCtx) {
  rest(p);
  const t = c.t;
  const up = key(t, [0, 0, 0.18, 1]);
  const pump = Math.sin(t * 8);
  const hop = Math.max(0, Math.sin(t * 8));
  p[C.HY] = 0.05 * hop * up - 0.03;
  p[C.LK] = p[C.RK] = 0.1 + 0.2 * (1 - hop);
  p[C.LTX] = p[C.RTX] = 0.06 + 0.1 * (1 - hop);
  p[C.LF] = p[C.RF] = -0.08 - 0.12 * (1 - hop);
  p[C.LSA] = 0.1 + (2.45 + 0.15 * pump) * up;
  p[C.RSA] = 0.1 + (2.45 + 0.15 * pump) * up;
  p[C.LSX] = 0.25 * up;
  p[C.RSX] = 0.25 * up;
  p[C.LE] = 0.25 + 0.25 * pump;
  p[C.RE] = 0.25 + 0.25 * pump;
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
  p[C.LE] = 0.12 + 1.15 * up;
  p[C.RE] = 0.12 + 1.15 * up;
  p[C.LST] = 0.9 * up;
  p[C.RST] = 0.9 * up;
  p[C.LSA] = 0.08 + (-0.2 + 0.45 * o) * up;
  p[C.RSA] = 0.08 + (-0.2 + 0.45 * o) * up;
  p[C.NX] = 0.05;
  p[C.NZ] = 0.06 * Math.sin(t * 2.5);
  p[C.HY] -= 0.012 * (1 - o);
  p[C.HAPPY] = 0.9 * up;
  p[C.SMILE] = 1;
  p[C.MOUTH] = 0.3;
  p[C.BROW] = 0.5;
}

function point(p: Pose, c: PoseCtx) {
  locomotion(p, { ...c, speed: 0 });
  const t = c.t;
  const up = key(t, [0, 0, 0.18, 1]);
  const jab = Math.sin(t * 6) * 0.04 * up;
  p[C.RSX] = 1.5 * up + jab;
  p[C.RSA] = 0.1;
  p[C.RE] = 0.05;
  p[C.RST] = -0.3 * up;
  p[C.LSA] = 0.1 + 0.6 * up;
  p[C.LSX] = -0.15 * up;
  p[C.LE] = 0.12 + 1.75 * up;
  p[C.LST] = 1.5 * up;
  p[C.SY] = 0.12 * up;
  p[C.NY] = -0.1 * up;
  p[C.NX] = 0.06 * up;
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
  p[C.SX] = 0.28 * back - 0.45 * fwd + shake;
  p[C.NX] = 0.35 * back - 0.1 * fwd + shake;
  p[C.HY] -= 0.04 * fwd;
  p[C.LK] += 0.3 * fwd;
  p[C.RK] += 0.3 * fwd;
  p[C.LTX] += 0.2 * fwd;
  p[C.RTX] += 0.2 * fwd;
  // left hand on belly, right hand slaps the knee when folding forward
  p[C.LSX] = 0.45;
  p[C.LE] = 1.65;
  p[C.LSA] = -0.05;
  p[C.LST] = 0.6;
  p[C.RSA] = 0.25 + 0.2 * back;
  p[C.RSX] = 0.25 * back + 0.35 * fwd;
  p[C.RE] = 0.35 + 0.2 * back;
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
  p[C.LE] = 0.12 + (1.7 + 0.35 * pulse) * up;
  p[C.RE] = 0.12 + (1.7 + 0.35 * pulse) * up;
  p[C.LSX] = 0.1 * up;
  p[C.RSX] = 0.1 * up;
  p[C.SX] = 0.06 * up;
  p[C.HY] -= 0.02 * up;
  p[C.LTA] = 0.12;
  p[C.RTA] = 0.12;
  p[C.NX] = 0.1 * up;
  p[C.NY] = 0.3 * Math.sin(t * 1.5) * up;
  p[C.BROW] = -0.4 + 1.2 * pulse;
  p[C.SMILE] = 1;
  p[C.MOUTH] = 0.15;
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
      break;
    case "guard":
      guard(p, c);
      break;
    case "throw":
      throwPose(p, c);
      break;
    case "hit":
      hit(p, c);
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
    case "talk":
      talk(p, c);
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
  if (to === "jump") return 0.1;
  if (from === "knocked") return 0.45;
  if (to === "knocked") return 0.1;
  if (to === "crawl" || from === "crawl") return 0.3;
  if (to === "sit" || from === "sit") return 0.35;
  return 0.2;
}
