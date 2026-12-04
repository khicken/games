import * as THREE from "three";

// Avatar rig: bone layout and body proportions for an adult (~7 heads tall, slim) student.
// Feet at origin, facing -z, character's right = +x. All numbers are meters in bind pose.

export const B = {
  hips: 0, spine: 1, chest: 2, head: 3,
  shL: 4, elL: 5, hdL: 6, fgL: 7,
  shR: 8, elR: 9, hdR: 10, fgR: 11,
  thL: 12, knL: 13, ftL: 14, thR: 15, knR: 16, ftR: 17,
  eyeL: 18, eyeR: 19, hapL: 20, hapR: 21, browL: 22, browR: 23, smile: 24, mouthO: 25, tail: 26,
} as const;

export const HIP_Y = 0.96; // hips bone (pelvis center)
export const HIP_JOINT = { x: 0.092, y: -0.06 }; // thigh joints relative to hips
export const THIGH = 0.42;
export const SHIN = 0.4;
export const LEG = THIGH + SHIN;
export const ANKLE_H = 0.08; // ankle height above the sole
export const SHOULDER_X = 0.19;
export const UPPER_ARM = 0.28;
export const FOREARM = 0.25;
export const PALM = 0.085;
export const SPINE_DY = 0.08;
export const CHEST_DY = 0.2;
export const NECK_DY = 0.2; // chest -> head bone (neck base)
export const SHOULDER_DY = 0.135; // chest -> shoulders
export const AVATAR_HEIGHT = 1.75;

/** Head center relative to the head bone, and its half-extents. */
export const HEAD_C = new THREE.Vector3(0, 0.18, 0.006);
const HRX = 0.084, HRY_TOP = 0.126, HRY_LOW = 0.122, HRZ_F = 0.094, HRZ_B = 0.107;

/**
 * Head surface point in head-center space. theta: 0 = front (-z), +pi/2 = right (+x). phi: -pi/2 chin .. +pi/2 crown.
 * Egg shaped skull, tapered jaw, chin forward of the neck.
 */
export function headPt(theta: number, phi: number, out = new THREE.Vector3()): THREE.Vector3 {
  const s = Math.sin(phi);
  const c = Math.max(0, Math.cos(phi));
  const cp = Math.pow(c, 0.72);
  const low = Math.max(0, -s);
  const front = Math.cos(theta);
  const rx = HRX * (1 - 0.3 * Math.pow(low, 1.5)) * (1 + 0.03 * Math.max(0, s) * (1 - Math.abs(front)));
  const rz = front > 0 ? HRZ_F * (1 - 0.1 * low) : HRZ_B * (1 - 0.5 * Math.pow(low, 1.15));
  const y = s * (s >= 0 ? HRY_TOP : HRY_LOW);
  out.set(Math.sin(theta) * rx * cp, y, -front * rz * cp);
  // flatter face plane, a hint of cheekbones
  if (front > 0 && s < 0.5) out.z *= 1 - 0.06 * front * front * (1 - Math.abs(s));
  return out;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
/** Outward unit normal of the head surface (finite differences). */
export function headN(theta: number, phi: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 0.01;
  headPt(theta + e, phi, _a);
  headPt(theta - e, phi, _b);
  headPt(theta, Math.min(Math.PI / 2 - 1e-4, phi + e), _c);
  headPt(theta, Math.max(-Math.PI / 2 + 1e-4, phi - e), _d);
  _a.sub(_b);
  _c.sub(_d);
  out.crossVectors(_a, _c).normalize();
  headPt(theta, phi, _b);
  if (out.dot(_b) < 0) out.negate();
  return out;
}

/** A point on (or off) the head surface in head-bone space. */
export function headSurf(theta: number, phi: number, off: number, out = new THREE.Vector3()): THREE.Vector3 {
  headPt(theta, phi, out);
  headN(theta, phi, _d);
  return out.addScaledVector(_d, off).add(HEAD_C);
}

// Face feature anchors (theta, phi)
export const FACE = {
  eye: { th: 0.41, ph: 0.06 },
  brow: { th: 0.4, ph: 0.3 },
  mouth: { th: 0, ph: -0.5 },
} as const;

const fp = (th: number, ph: number, off: number) => {
  const v = headSurf(th, ph, off);
  return [v.x, v.y, v.z] as const;
};
const eyeP = fp(FACE.eye.th, FACE.eye.ph, 0.0015);
const browP = fp(FACE.brow.th, FACE.brow.ph, 0.004);
const mouthP = fp(FACE.mouth.th, FACE.mouth.ph, 0.002);

// [parent, x, y, z] (offset from parent at rest; bones carry no rest rotation)
export const BONE_DEFS: readonly (readonly [number, number, number, number])[] = [
  [-1, 0, HIP_Y, 0], // hips
  [0, 0, SPINE_DY, 0], // spine (waist)
  [1, 0, CHEST_DY, 0], // chest
  [2, 0, NECK_DY, 0], // head (neck base)
  [2, -SHOULDER_X, SHOULDER_DY, 0.005], // shL
  [4, 0, -UPPER_ARM, 0], // elL
  [5, 0, -FOREARM, 0], // hdL (wrist)
  [6, 0, -PALM, 0], // fgL (knuckles)
  [2, SHOULDER_X, SHOULDER_DY, 0.005], // shR
  [8, 0, -UPPER_ARM, 0], // elR
  [9, 0, -FOREARM, 0], // hdR
  [10, 0, -PALM, 0], // fgR
  [0, -HIP_JOINT.x, HIP_JOINT.y, 0], // thL
  [12, 0, -THIGH, 0], // knL
  [13, 0, -SHIN, 0], // ftL (ankle)
  [0, HIP_JOINT.x, HIP_JOINT.y, 0], // thR
  [15, 0, -THIGH, 0], // knR
  [16, 0, -SHIN, 0], // ftR
  [3, -eyeP[0], eyeP[1], eyeP[2]], // eyeL
  [3, eyeP[0], eyeP[1], eyeP[2]], // eyeR
  [3, -eyeP[0], eyeP[1], eyeP[2]], // hapL
  [3, eyeP[0], eyeP[1], eyeP[2]], // hapR
  [3, -browP[0], browP[1], browP[2]], // browL
  [3, browP[0], browP[1], browP[2]], // browR
  [3, mouthP[0], mouthP[1], mouthP[2]], // smile
  [3, mouthP[0], mouthP[1] - 0.004, mouthP[2]], // mouthO
  [3, 0, HEAD_C.y + 0.07, HEAD_C.z + 0.1], // tail (ponytail root, back of the crown)
];
export const BONE_COUNT = BONE_DEFS.length;

let restCache: THREE.Matrix4[] | null = null;
/** Rest-pose matrices of each bone relative to the avatar root. */
export function restMatrices(): THREE.Matrix4[] {
  if (restCache) return restCache;
  const out: THREE.Matrix4[] = [];
  for (let i = 0; i < BONE_DEFS.length; i++) {
    const [p, x, y, z] = BONE_DEFS[i];
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (p >= 0) m.premultiply(out[p]);
    out.push(m);
  }
  restCache = out;
  return out;
}
/** Rest position of a bone in avatar space. */
export function restPos(bone: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.setFromMatrixPosition(restMatrices()[bone]);
}
