import * as THREE from "three";
import { BN, type Col, type Dims, type Limb, type Wt } from "./titan-model";

export const PLATE = [0xece8dc, 0xd8d8d2, 0xf4f1e8];

type Gear = {
  add: (g: THREE.BufferGeometry, m: THREE.Matrix4 | null, col: Col, w: Wt, limb?: Limb) => void;
  B: (i: number) => THREE.Vector3;
  d: Dims;
  one: (b: number) => Wt;
};

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), ONE);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

export function armorPlates({ add, B, d, one }: Gear) {
  const { cw, cd, ww, shY, hipY, hh, hw, hd, hb, ar, lr, nr, nl, ua, fa, hand, th, sh } = d;
  const wd = cd * 0.8;
  const P = (i: number) => PLATE[i % PLATE.length];
  for (const s of [1, -1]) {
    add(box(cw * 0.86, 0.08, 0.018), at(s * cw * 0.47, shY - 0.062, cd * 1.06, -0.12, s * 0.32, -s * 0.05), P(0), one(BN.chest));
    add(box(cw * 0.8, 0.095, 0.018), at(s * cw * 0.45, shY - 0.075, -cd * 1.04, 0.12, -s * 0.32, 0), P(1), one(BN.chest));
    add(box(ww * 0.7, 0.07, 0.016), at(s * ww * 0.38, hipY + 0.07, -wd * 1.0, -0.05, -s * 0.28, 0), P(2), one(BN.spine));
    for (let k = 0; k < 3; k++)
      add(box(ww * 0.62, 0.036, 0.014), at(s * ww * 0.36, hipY + 0.035 + k * 0.046, wd * 1.02 + k * 0.006, 0.05, s * 0.22, 0), P(k + 1), one(k < 2 ? BN.spine : BN.chest));

    const L = s > 0;
    const [ia, ifo, ih] = L ? [BN.armL, BN.foreL, BN.handL] : [BN.armR, BN.foreR, BN.handR];
    const arm: Limb = L ? "armL" : "armR";
    const sp = B(ia), ep = B(ifo), wp = B(ih);
    add(box(ar * 2.7, ar * 1.05, ar * 2.7), at(sp.x + s * ar * 0.55, sp.y + ar * 0.35, sp.z, 0, 0.3, -s * 0.42), P(0), one(ia), arm);
    add(box(ar * 2.1, ar * 0.8, ar * 2.3), at(sp.x + s * ar * 1.0, sp.y - ar * 0.55, sp.z, 0, -0.2, -s * 0.75), P(2), one(ia), arm);
    add(box(ar * 0.55, ua * 0.62, ar * 1.9), at(sp.x + s * ar * 1.0, sp.y - ua * 0.5, sp.z), P(1), one(ia), arm);
    add(box(ar * 1.7, fa * 0.68, ar * 0.5), at(ep.x, ep.y - fa * 0.45, ar * 0.82), P(0), one(ifo), arm);
    add(box(ar * 0.5, fa * 0.62, ar * 1.5), at(ep.x + s * ar * 0.82, ep.y - fa * 0.45, 0), P(2), one(ifo), arm);
    add(box(ar * 0.3, hand * 0.38, ar * 1.5), at(wp.x + s * ar * 0.45, wp.y - hand * 0.2, wp.z), P(1), one(ih), arm);

    const [it, ish, ift] = L ? [BN.thighL, BN.shinL, BN.footL] : [BN.thighR, BN.shinR, BN.footR];
    const leg: Limb = L ? "legL" : "legR";
    const hp = B(it), kp = B(ish), ap = B(ift);
    add(box(lr * 1.75, th * 0.68, lr * 0.45), at(hp.x, hp.y - th * 0.45, lr * 1.0, -0.04, 0, 0), P(0), one(it));
    add(box(lr * 0.45, th * 0.6, lr * 1.6), at(hp.x + s * lr * 1.02, hp.y - th * 0.42, 0), P(1), one(it));
    add(box(lr * 1.15, lr * 1.05, lr * 0.5), at(kp.x, kp.y + lr * 0.1, lr * 0.74, 0.12, 0, 0), P(2), one(ish), leg);
    add(box(lr * 1.0, sh * 0.62, lr * 0.42), at(kp.x, kp.y - sh * 0.45, lr * 0.52, 0.06, 0, 0), P(0), one(ish), leg);
    add(box(lr * 0.4, sh * 0.5, lr * 1.0), at(kp.x + s * lr * 0.6, kp.y - sh * 0.5, lr * 0.1), P(1), one(ish), leg);
    add(box(lr * 1.05, 0.022, hand * 0.95), at(ap.x, 0.05, ap.z + hand * 0.42, 0.12, 0, 0), P(2), one(ift), leg);

    add(box(hw * 0.38, hh * 0.32, hd * 0.55), at(s * hw * 0.74, hb + hh * 0.4, hd * 0.5, 0, s * 0.55, 0), P(1), one(BN.head));
    add(box(hw * 0.55, hh * 0.13, hd * 0.42), at(s * hw * 0.46, hb + hh * 0.13, hd * 0.52, 0, s * 0.45, 0), P(0), one(BN.jaw));
  }
  const eye = B(BN.eyeL);
  add(new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, 1.25).scale(hw * 1.12, hh * 0.5, hd * 1.1), at(0, hb + hh * 0.6, -hd * 0.12, -0.3), P(0), one(BN.head));
  add(box(hw * 1.8, hh * 0.075, hd * 0.3), at(0, eye.y + d.er * 1.35, eye.z + d.er * 0.4, 0.3, 0, 0), P(2), one(BN.head));
  add(box(hw * 0.22, hh * 0.3, hd * 0.25), at(0, hb + hh * 0.5, eye.z + d.er * 0.6, -0.3, 0, 0), P(1), one(BN.head));
  add(box(nr * 2.1, nl * 1.1, nr * 0.5), at(0, shY + 0.012, nr * 0.95), P(1), one(BN.neck));
}

export function furColor(d: Dims) {
  const tones = [0x9a7650, 0x86643f, 0xa8845c, 0x765637];
  return (p: THREE.Vector3, hex: number) => {
    const face = p.y > d.hb + d.hh * 0.08 && p.y < d.hb + d.hh * 0.76 && p.z > d.hd * 0.25 && Math.abs(p.x) < d.hw * 0.78;
    if (face) return hex;
    const n = Math.abs(Math.sin(p.x * 913.1 + p.y * 2371.7 + p.z * 531.3) * 43758.5) % 1;
    return tones[Math.floor(n * tones.length)];
  };
}

// The Beast Titan's coat: a shaggy head and mane, a thick mantle over the shoulders, a ridge down
// the back, and long fur hanging off the arms and legs. Tufts mix four tones so it reads as fur.
export function beastFur({ add, B, d, one }: Gear, color: number) {
  const { cw, cd, shY, hipY, hh, hw, hd, hb, ar, fa, ua, lr, th, sh, nr } = d;
  const r = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  const base = new THREE.Color(color);
  const tones = [0, 0.85, 1.15, 0.7].map((k) => (k ? base.clone().multiplyScalar(k).getHex() : color));
  let n = 0;
  const tuft = (x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, rad: number, bone: number, limb?: Limb) => {
    const g = new THREE.ConeGeometry(rad, len, 5).translate(0, len / 2, 0);
    _q.setFromUnitVectors(UP, _v.set(dx, dy, dz).normalize());
    add(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, ONE), tones[n++ % tones.length], one(bone), limb);
  };
  const body = (y: number) => (y > shY - 0.13 ? BN.chest : y > hipY + 0.06 ? BN.spine : BN.pelvis);

  // Head: shaggy crown and a ring of fur that frames the face.
  // Angle 0 is the back of the head; the front 100 degrees stay bare so the face shows.
  for (let i = 0; i < 22; i++) {
    const a = Math.PI * 0.72 * (i / 10.5 - 1);
    const sa = Math.sin(a), ca = Math.cos(a);
    const y = hb + hh * (0.1 + 0.8 * r(i));
    tuft(sa * hw * 0.95, y, -ca * hd * 0.85 + hd * 0.05, sa * 0.6, -1, -ca * 0.6, hh * (0.3 + r(i + 7) * 0.15), hw * 0.22, BN.head);
  }
  for (let i = 0; i < 7; i++) tuft((i / 6 - 0.5) * hw * 1.4, hb + hh * 0.98, -hd * (0.2 + r(i + 3) * 0.4), (i / 6 - 0.5), 1, -0.6, hh * 0.25, hw * 0.2, BN.head);
  // Heavy brow ridge over deep-set eyes.
  const eye = B(BN.eyeL);
  add(new THREE.SphereGeometry(1, 10, 6).scale(hw * 0.92, hh * 0.07, hd * 0.22), at(0, eye.y + d.er * 1.25, eye.z + d.er * 0.2, 0.35), 0x5e4128, one(BN.head));

  // Mantle: long fur draped over the shoulders and the top of the back, like a cape.
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * (r(i + 200) * 1.25 - 0.125);
    const x = Math.cos(a) * cw * 1.05, z = -Math.sin(a) * cd * 0.9 - cd * 0.1;
    tuft(x, shY + 0.005, z, Math.cos(a) * 0.3, -1, -Math.sin(a) * 0.3 - 0.12, 0.11 + r(i) * 0.05, cw * 0.2, BN.chest);
  }
  // Mane around the neck and down the chest.
  for (let i = 0; i < 14; i++) {
    const x = (r(i + 300) * 2 - 1) * cw * 0.75, y = shY - r(i + 310) * 0.12;
    tuft(x, y, cd * 0.9, x * 1.5, -1, 0.3, 0.07 + r(i + 320) * 0.04, cw * 0.14, BN.chest);
  }
  for (let i = 0; i < 6; i++) tuft(Math.cos(i) * nr * 1.1, shY + 0.02, Math.sin(i) * nr * 1.1, Math.cos(i), -0.6, Math.sin(i), 0.06, nr * 0.5, BN.chest);
  // Back: a ridge along the spine and shag across the lower back.
  for (let i = 0; i < 34; i++) {
    const x = (r(i + 40) * 2 - 1) * cw * 0.95, y = shY - 0.02 - r(i + 70) * (shY - hipY);
    tuft(x, y, -cd * 0.92, x * 1.5, -1, -0.35, 0.07 + r(i) * 0.04, cw * 0.14, body(y));
  }
  for (let i = 0; i < 8; i++) {
    const y = shY - 0.02 - (i / 7) * (shY - hipY - 0.04);
    tuft(0, y, -cd * 0.98, 0, -0.6, -0.8, 0.07, cw * 0.12, body(y));
  }
  // Belly and flanks.
  for (let i = 0; i < 12; i++) {
    const x = (r(i + 90) * 2 - 1) * cw * 0.85, y = shY - 0.1 - r(i + 99) * (shY - hipY - 0.1);
    tuft(x, y, cd * 0.82, x * 1.5, -1, 0.3, 0.06, cw * 0.12, body(y));
  }

  for (const s of [1, -1]) {
    const L = s > 0;
    const [ia, ifo] = L ? [BN.armL, BN.foreL] : [BN.armR, BN.foreR];
    const arm: Limb = L ? "armL" : "armR";
    const sp = B(ia), ep = B(ifo);
    // Long fur hangs off the back and outside of both arm segments.
    for (let k = 0; k < 6; k++) {
      const a = (k / 5) * Math.PI;
      tuft(sp.x + s * Math.sin(a) * ar * 0.95, sp.y - ua * (0.15 + (k / 5) * 0.7), -Math.cos(a) * ar * 0.4 - ar * 0.3, s * Math.sin(a) * 0.4, -1, -0.25, ar * 1.9, ar * 0.6, ia, arm);
      tuft(ep.x + s * Math.sin(a) * ar * 0.8, ep.y - fa * (0.1 + (k / 5) * 0.7), -Math.cos(a) * ar * 0.35 - ar * 0.25, s * Math.sin(a) * 0.4, -1, -0.25, ar * 1.8, ar * 0.5, ifo, arm);
    }

    const [it, ish] = L ? [BN.thighL, BN.shinL] : [BN.thighR, BN.shinR];
    const leg: Limb = L ? "legL" : "legR";
    const hp = B(it), kp = B(ish);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.4;
      tuft(hp.x + Math.cos(a) * lr * 1.0, hp.y - th * (0.2 + r(k + 400) * 0.6), Math.sin(a) * lr * 1.0, Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35, lr * 1.4, lr * 0.45, it);
      if (k < 4) tuft(kp.x + Math.cos(a) * lr * 0.7, kp.y - sh * (0.15 + r(k + 410) * 0.4), Math.sin(a) * lr * 0.7, Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35, lr * 1.1, lr * 0.38, ish, leg);
    }
  }
}
