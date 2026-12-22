// The pigeon: one shared skinned mesh (15 bones), one painted 512 px atlas for each color, one shared mesh for each hat.
import * as THREE from "three";
import { COLORS, type Hat, type Look } from "../shared/contracts";
import type { Bird, CreateBird } from "./contracts";
import { BIRD_PAINT, HAT_PAINT, mix, paintBand } from "./portrait";

const { sin, cos, PI, max, min, abs, pow, sqrt, exp, floor } = Math;
const smooth = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- geometry builder ----------
type P3 = [number, number, number];
type Surface = (u: number, v: number) => P3;
type Skin = (p: THREE.Vector3) => [number, number][];
type GridOpts = { m?: THREE.Matrix4; uv?: (u: number, v: number) => [number, number]; color?: string | ((u: number, v: number) => string); skin?: number | Skin };

/** Collects parametric surfaces into one geometry with exact smooth normals. */
export class Builder {
  private p: number[] = []; private n: number[] = []; private t: number[] = []; private c: number[] = []; private si: number[] = []; private sw: number[] = []; private ix: number[] = [];
  grid(nu: number, nv: number, f: Surface, o: GridOpts = {}) {
    const base = this.p.length / 3, e = 1e-3, V = () => new THREE.Vector3(), at = (u: number, v: number, out: THREE.Vector3) => { out.set(...f(u, v)); return o.m ? out.applyMatrix4(o.m) : out; };
    const p = V(), a = V(), b = V(), c = V(), d = V(), mid = V(), ps: THREE.Vector3[] = [], ns: THREE.Vector3[] = [], col = new THREE.Color();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      at(u, v, p);
      // At a pole the u step has no length, so take the normal a little inside.
      let w = min(1 - 4 * e, max(4 * e, v));
      for (let k = 0; k < 8; k++, w += v > 0.5 ? -0.02 : 0.02) {
        at(u + e, w, a).sub(at(u - e, w, b)); at(u, w + e, c).sub(at(u, w - e, d));
        if (a.cross(c).lengthSq() > 1e-15) break;
      }
      ps.push(p.clone()); ns.push(a.clone().normalize()); mid.add(p);
      this.p.push(p.x, p.y, p.z);
      const q = o.uv ? o.uv(u, v) : [0, 0];
      this.t.push(q[0] / 512, q[1] / 512);
      col.set(typeof o.color === "function" ? o.color(u, v) : (o.color ?? "#ffffff")); this.c.push(col.r, col.g, col.b);
      const s = typeof o.skin === "function" ? o.skin(p) : [[o.skin ?? 0, 1]];
      for (let k = 0; k < 4; k++) { this.si.push(s[k]?.[0] ?? 0); this.sw.push(s[k]?.[1] ?? 0); }
    }
    mid.divideScalar(ps.length);
    let out = 0;
    ps.forEach((q, i) => (out += a.copy(q).sub(mid).dot(ns[i])));
    const flip = out < 0;
    ns.forEach((q) => { if (flip) q.negate(); this.n.push(q.x, q.y, q.z); });
    const tri = (i: number, j: number, k: number) => {
      const A = ps[i], B = ps[j], C = ps[k];
      if (A.distanceToSquared(B) < 1e-9 || B.distanceToSquared(C) < 1e-9 || C.distanceToSquared(A) < 1e-9) return;
      this.ix.push(base + i, base + (flip ? k : j), base + (flip ? j : k));
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; tri(k, k + 1, k + nu + 2); tri(k, k + nu + 2, k + nu + 1); }
    return this;
  }
  build(kind: "skinned" | "colored"): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (a: number[], s: number) => new THREE.Float32BufferAttribute(a, s);
    g.setAttribute("position", f(this.p, 3)); g.setAttribute("normal", f(this.n, 3)); g.setIndex(this.ix);
    if (kind === "skinned") { g.setAttribute("uv", f(this.t, 2)); g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute("skinWeight", f(this.sw, 4)); }
    else g.setAttribute("color", f(this.c, 3));
    return g;
  }
}
export const ball = (rx: number, ry = rx, rz = rx): Surface => (u, v) => [rx * sin(v * PI) * cos(u * 2 * PI), ry * cos(v * PI), rz * sin(v * PI) * sin(u * 2 * PI)];
/** Tube along y. Each row is [radius, y]. */
export const lathe = (rows: [number, number][], ripple = 0, n = 0): Surface => (u, v) => {
  const [r, y] = curve(rows, v), q = max(0, r) * (1 + ripple * cos(u * 2 * PI * n));
  return [q * cos(u * 2 * PI), y, q * sin(u * 2 * PI)];
};
/** Flat leaf along +z that bends up. */
export const leaf = (len: number, wide: number, bend: number): Surface => (u, v) => {
  const w = pow(sin(PI * pow(min(1, max(0, v)), 0.75)), 0.7), a = u * 2 * PI;
  return [wide * w * cos(a), 0.012 * w * sin(a) + bend * v * v, len * v];
};
export const place = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(s, s, s));

/** Catmull-Rom through rows, v in 0..1. */
function curve<T extends number[]>(rows: T[], v: number): T {
  const x = min(1, max(0, v)) * (rows.length - 1), i = min(rows.length - 2, floor(x)), t = x - i;
  const a = rows[max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[min(rows.length - 1, i + 2)];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)) as T;
}

// ---------- skeleton ----------
const B = { body: 0, neck: 1, head: 2, eyeL: 3, eyeR: 4, lidL: 5, lidR: 6, jaw: 7, wingL: 8, wingR: 9, tail: 10, legL: 11, legR: 12, tuft: 13, crest: 14 } as const;
const EYE_YAW = 0.6;
const BONES: { at: P3; up: number; yaw?: number }[] = [
  { at: [0, 0.36, 0], up: -1 }, { at: [0, 0.55, 0.07], up: B.body }, { at: [0, 0.71, 0.11], up: B.neck },
  { at: [0.098, 0.805, 0.252], up: B.head, yaw: EYE_YAW }, { at: [-0.098, 0.805, 0.252], up: B.head, yaw: -EYE_YAW },
  { at: [0.098, 0.805, 0.252], up: B.eyeL, yaw: EYE_YAW }, { at: [-0.098, 0.805, 0.252], up: B.eyeR, yaw: -EYE_YAW },
  { at: [0, 0.725, 0.265], up: B.head }, { at: [0.21, 0.5, 0.09], up: B.body }, { at: [-0.21, 0.5, 0.09], up: B.body },
  { at: [0, 0.42, -0.27], up: B.body }, { at: [0.1, 0.2, 0], up: -1 }, { at: [-0.1, 0.2, 0], up: -1 },
  { at: [0, 0.39, 0], up: B.body }, { at: [0, 0.78, 0.11], up: B.head },
];
const HEAD_C: P3 = [0, 0.79, 0.115];
const restOf = (i: number) => place(...BONES[i].at, 0, BONES[i].yaw ?? 0);

// ---------- atlas (pixels of a 512 canvas, y down) ----------
const NECK = { y0: 2, y1: 206 }, BODY = { y0: 216, y1: 392 };
// Neck and head: [y, z, half width, half depth] from the shoulders to the crown.
const COLUMN: [number, number, number, number][] = [
  [0.36, 0.03, 0.235, 0.25], [0.45, 0.055, 0.232, 0.24], [0.53, 0.075, 0.2, 0.2], [0.6, 0.095, 0.17, 0.166], [0.67, 0.108, 0.172, 0.168],
  [0.74, 0.115, 0.189, 0.186], [0.81, 0.115, 0.189, 0.187], [0.88, 0.11, 0.152, 0.152], [0.925, 0.107, 0.092, 0.093], [0.942, 0.105, 0, 0],
];
const BAND = { v0: 0.15, v1: 0.42 }; // part of the column under the accent band
const colY = (v: number) => NECK.y1 + (NECK.y0 - NECK.y1) * v;
const SW = ["beak", "tip", "cere", "leg", "lid", "claw", "mouth"] as const;
const swatch = (k: (typeof SW)[number]) => (): [number, number] => [348 + SW.indexOf(k) * 24, 492];

function paintAtlas(color: number): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d")!, { body, accent } = COLORS[color];
  const dark = mix(body, "#17141c", 0.3), light = mix(body, "#ffffff", 0.34), wing = mix(body, "#17141c", 0.14);
  g.fillStyle = body; g.fillRect(0, 0, 512, 512);
  // Head and neck column. The seam (u = 0) is at the back of the neck.
  const h = g.createLinearGradient(0, 0, 0, colY(BAND.v1));
  h.addColorStop(0, mix(body, "#17141c", 0.12)); h.addColorStop(0.5, body); h.addColorStop(1, mix(body, "#17141c", 0.1));
  g.fillStyle = h; g.fillRect(0, 0, 512, colY(BAND.v1));
  paintBand(g, color, 0, colY(BAND.v1), 512, colY(BAND.v0) - colY(BAND.v1), 14);
  g.fillStyle = mix(accent, "#17141c", 0.35); g.fillRect(0, colY(BAND.v0), 512, 2);
  // Body: u = 0.25 is the back, 0.75 the belly.
  g.fillStyle = body; g.fillRect(0, 210, 512, 186);
  const belly = g.createRadialGradient(384, 270, 10, 384, 270, 150);
  belly.addColorStop(0, light); belly.addColorStop(1, body + "00");
  g.fillStyle = belly; g.fillRect(226, 210, 286, 186);
  g.strokeStyle = dark; g.globalAlpha = 0.32; g.lineWidth = 3;
  for (let r = 3; r < 8; r++) for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(i * 32 + (r & 1) * 16, 226 + r * 21, 11, 0.25, PI - 0.25); g.stroke(); }
  g.globalAlpha = 1;
  // Wing panel: shoulder on the left, tip on the right, two bars.
  const w = g.createLinearGradient(0, 0, 200, 0); w.addColorStop(0, mix(body, "#ffffff", 0.14)); w.addColorStop(0.4, wing); w.addColorStop(1, mix(body, "#17141c", 0.5));
  g.fillStyle = w; g.fillRect(0, 398, 204, 114);
  const bar = (x: number) => { for (const [s, t] of [[mix(body, "#17141c", 0.55), 21], [accent, 14]] as const) { g.strokeStyle = s; g.lineWidth = t; g.beginPath(); g.moveTo(x + 12, 396); g.quadraticCurveTo(x - 10, 456, x + 4, 514); g.stroke(); } };
  bar(84); bar(124);
  g.strokeStyle = mix(body, "#17141c", 0.62); g.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(146, 414 + i * 24); g.quadraticCurveTo(176, 428 + i * 16, 202, 446 + i * 8); g.stroke(); }
  // Tail: root on top, dark band and a light edge at the end.
  g.fillStyle = body; g.fillRect(206, 398, 124, 114); g.fillStyle = mix(body, "#17141c", 0.55); g.fillRect(206, 464, 124, 30); g.fillStyle = mix(accent, "#ffffff", 0.15); g.fillRect(206, 494, 124, 18);
  g.strokeStyle = dark; g.lineWidth = 2.5; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(268, 390); g.lineTo(208 + i * 24, 512); g.stroke(); }
  // Eye disc, then tuft feather, then flat swatches.
  const disc = (r: number, s: string, x = 368, y = 432) => { g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  g.fillStyle = BIRD_PAINT.white; g.fillRect(334, 398, 70, 68); disc(20, BIRD_PAINT.iris); disc(13, BIRD_PAINT.pupil); disc(4.5, "#ffffff", 372, 425);
  const tuft = g.createLinearGradient(408, 0, 512, 0); tuft.addColorStop(0, dark); tuft.addColorStop(1, light); g.fillStyle = tuft; g.fillRect(406, 398, 106, 68);
  const flat = { beak: BIRD_PAINT.beak, tip: mix(BIRD_PAINT.beak, "#000000", 0.35), cere: BIRD_PAINT.cere, leg: BIRD_PAINT.leg, lid: mix(body, "#17141c", 0.26), claw: mix(BIRD_PAINT.leg, "#17141c", 0.5), mouth: "#e85a6b" };
  SW.forEach((k, i) => { g.fillStyle = flat[k]; g.fillRect(336 + i * 24, 468, 24, 44); });
  // Felt: short random fibers.
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.lineWidth = 1;
  for (let i = 0; i < 5200; i++) { const x = rnd() * 512, y = rnd() * 396, a = rnd() * 7; g.strokeStyle = i & 1 ? "rgba(255,255,255,.1)" : "rgba(20,16,30,.09)"; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * 6, y + sin(a) * 6); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------- the shared body mesh ----------
function buildBody(): THREE.BufferGeometry {
  const b = new Builder(), TAU = PI * 2;
  b.grid(24, 24, (u, v) => { const [y, z, rx, rz] = curve(COLUMN, v), a = u * TAU; return [-max(0, rx) * sin(a), y, z - max(0, rz) * cos(a)]; }, {
    uv: (u, v) => [u * 512, colY(v)],
    skin: (p) => { const n = smooth(0.44, 0.58, p.y), h = smooth(0.58, 0.7, p.y); return [[B.body, 1 - n], [B.neck, n - h], [B.head, h]]; },
  });
  b.grid(24, 15, (u, v) => {
    const th = v * PI, z = cos(th), back = max(0, -z), r = pow(max(0, sin(th)), 0.86) * (1 - 0.3 * back * back), a = u * TAU, s = sin(a);
    return [0.278 * r * cos(a) * (1 - 0.1 * s), 0.385 + 0.05 * back * back + 0.235 * r * s, z * (z > 0 ? 0.285 : 0.36)];
  }, { uv: (u, v) => [u * 512, BODY.y0 + (BODY.y1 - BODY.y0) * v], skin: B.body });
  for (const side of [1, -1]) {
    const L = side > 0, wing = restOf(L ? B.wingL : B.wingR), eye = restOf(L ? B.eyeL : B.eyeR), leg = restOf(L ? B.legL : B.legR);
    b.grid(14, 14, (u, v) => {
      const k = pow(max(0, sin(PI * pow(min(1, max(0, v)), 0.62))), 0.62), notch = 1 - 0.1 * smooth(0.6, 0.8, v) * (1 - cos(v * 44)) * 0.5, a = u * TAU;
      return [side * (0.034 * k * cos(a) + 0.02 - 0.15 * v * v), -0.075 + 0.06 * v + 0.142 * k * notch * sin(a), 0.06 - 0.5 * v];
    }, { m: wing, skin: L ? B.wingL : B.wingR, uv: (u, v) => [4 + 194 * v, 456 - 50 * sin(u * TAU)] });
    b.grid(14, 8, ball(0.082), { m: eye.clone().multiply(place(0, 0, 0, PI / 2)), skin: L ? B.eyeL : B.eyeR, uv: (u, v) => { const r = min(32, v * 58); return [368 + side * -r * cos(u * TAU), 432 + r * sin(u * TAU)]; } });
    b.grid(14, 4, (u, v) => ball(0.088)(u, v * 0.5), { m: eye, skin: L ? B.lidL : B.lidR, uv: swatch("lid") });
    const S = { skin: L ? B.legL : B.legR };
    b.grid(7, 2, lathe([[0.034, 0.02], [0.019, -0.08], [0.021, -0.18]]), { ...S, m: leg, uv: swatch("leg") });
    for (const [yaw, len, z] of [[0, 0.17, 0], [0.62 * side, 0.15, 0], [-0.62 * side, 0.15, 0], [PI, 0.09, 0]]) {
      const m = leg.clone().multiply(place(0, -0.178, z, 0, yaw));
      b.grid(6, 4, (u, v) => { const r = 0.024 * (1 - 0.35 * v) * sqrt(max(0, 1 - pow(abs(v * 2 - 1), 6))); return [r * 1.15 * cos(u * TAU), r * sin(u * TAU) - 0.003, -0.015 + len * v]; }, { ...S, m, uv: (_, v) => swatch(v > 0.9 ? "claw" : "leg")() });
    }
  }
  // Beak: a short hook with the white cere on top.
  const beak = (len: number, r: number, drop: number, up: number): Surface => (u, v) => { const k = r * pow(max(0, 1 - pow(v, 1.7)), 0.7), a = u * TAU; return [k * 1.05 * cos(a), k * sin(a) * (sin(a) > 0 ? up : 0.35) - drop * v * v, len * v]; };
  b.grid(12, 6, beak(0.19, 0.058, 0.055, 1), { m: place(0, 0.715, 0.274), skin: B.head, uv: (_, v) => swatch(v > 0.7 ? "tip" : "beak")() });
  b.grid(10, 4, beak(0.13, 0.044, 0.01, 0.3), { m: place(0, 0.698, 0.277), skin: B.jaw, uv: (_, v) => swatch(v < 0.3 ? "mouth" : "tip")() });
  for (const s of [1, -1]) b.grid(9, 6, ball(0.025, 0.017, 0.034), { m: place(0.02 * s, 0.762, 0.318, 0.45, 0.25 * s), skin: B.head, uv: swatch("cere") });
  // Tail fan
  b.grid(20, 5, (u, v) => {
    const a = u * TAU, x = cos(a), wide = 0.075 + 0.105 * pow(v, 0.8), end = sqrt(max(0, 1 - pow(max(0, v), 10))), scal = 0.024 * abs(cos(x * PI * 2)) * v;
    return [wide * x, (0.026 - 0.008 * v) * sin(a) * end + 0.045 * v, 0.05 - 0.31 * v - scal + 0.05 * x * x * v];
  }, { m: restOf(B.tail), skin: B.tail, uv: (u, v) => [268 + 58 * cos(u * TAU), 400 + 110 * v] });
  // Hidden spikes that the startle pose pushes out through the felt.
  const spikes = (bone: number, r: P3, n: number, lo: number, hi: number) => {
    for (let i = 0; i < n; i++) {
      const y = lo + ((hi - lo) * (i + 0.5)) / n, a = i * 2.39996, q = sqrt(1 - y * y), d = new THREE.Vector3(q * cos(a) * r[0], y * r[1], q * sin(a) * r[2]);
      const m = restOf(bone).multiply(new THREE.Matrix4().compose(d.clone().multiplyScalar(0.8), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(1, 1, 1)));
      b.grid(5, 2, (u, v) => [0.068 * (1 - v * v) * cos(u * TAU), d.length() * 0.5 * v, 0.022 * (1 - v) * sin(u * TAU)], { m, skin: bone, uv: (_, v) => [420 + 80 * v, 432] });
    }
  };
  spikes(B.tuft, [0.28, 0.24, 0.33], 26, -0.5, 0.95); spikes(B.crest, [0.17, 0.165, 0.17], 12, 0.25, 1);
  return b.build("skinned");
}

// ---------- hats: built around the middle of the head ----------
function buildHat(hat: Hat): THREE.BufferGeometry {
  const b = new Builder(), P = HAT_PAINT, T = PI * 2, deep = (c: string, t = 0.28) => mix(c, "#17141c", t);
  const on = (tilt = -0.16, y = 0.07) => place(0, y, -0.012, tilt);
  const round = (m: THREE.Matrix4, color: string, rows: [number, number][], nu = 22, nv = rows.length * 2, ripple = 0, n = 0) => b.grid(nu, nv, lathe(rows, ripple, n), { m, color });
  if (hat === "beanie") {
    const m = on();
    round(m, P.beanie, [[0.172, 0.02], [0.176, 0.07], [0.15, 0.135], [0.085, 0.18], [0, 0.19]], 48, 8, 0.03, 12);
    round(m, P.cream, [[0.168, -0.01], [0.194, 0], [0.197, 0.03], [0.192, 0.058], [0.168, 0.062]], 24, 6);
    b.grid(12, 8, ball(0.062), { m: m.clone().multiply(place(0, 0.215, 0)), color: P.cream });
  } else if (hat === "cap") {
    const m = on(0.06);
    round(m, P.cap, [[0.176, 0], [0.18, 0.055], [0.15, 0.12], [0.08, 0.155], [0, 0.162]]);
    b.grid(8, 4, ball(0.022, 0.014), { m: m.clone().multiply(place(0, 0.163, 0)), color: "#ffffff" });
    b.grid(14, 6, (u, v) => { const a = (u - 0.5) * 2, r = 0.16 + 0.15 * sin(v * PI) * pow(max(0, cos(a * 1.35)), 0.5); return [r * sin(a), 0.012 + 0.01 * cos(v * PI) - 0.02 * sin(v * PI) - 0.03 * sin(a) ** 2 * sin(v * PI), -r * cos(a)]; }, { m, color: deep(P.cap, 0.14) });
    round(m, "#ffffff", [[0.176, -0.004], [0.186, 0], [0.187, 0.018], [0.177, 0.022]], 24, 4);
  } else if (hat === "beret") {
    const m = on(-0.12, 0.085);
    round(m, deep(P.beret, 0.4), [[0.155, -0.01], [0.172, 0], [0.17, 0.03], [0.15, 0.035]], 22, 5);
    b.grid(24, 10, ball(0.232, 0.062, 0.215), { m: m.clone().multiply(place(0.05, 0.065, -0.02, 0, 0, -0.24)), color: P.beret });
    b.grid(6, 3, lathe([[0.013, 0], [0.011, 0.03], [0, 0.055]]), { m: m.clone().multiply(place(0.06, 0.12, -0.02, 0, 0, -0.3)), color: P.beret });
  } else if (hat === "hardhat") {
    const m = on(-0.14);
    round(m, P.hardhat, [[0.184, 0], [0.186, 0.06], [0.155, 0.13], [0.085, 0.17], [0, 0.178]]);
    b.grid(26, 4, (u, v) => { const a = u * T, r = 0.18 + (0.045 + 0.05 * max(0, sin(a)) ** 2) * sin(v * PI); return [r * cos(a), 0.006 + 0.011 * cos(v * PI) - 0.012 * sin(v * PI), r * sin(a)]; }, { m, color: deep(P.hardhat, 0.12) });
    for (const x of [-0.06, 0, 0.06]) b.grid(6, 12, (u, v) => { const a = (v - 0.5) * 2.7, r = 0.188 - x * x * 2.2 + 0.016 * sin(u * T); return [x + 0.018 * cos(u * T), r * cos(a) * 0.97, r * sin(a)]; }, { m, color: x ? mix(P.hardhat, "#ffffff", 0.25) : "#ffffff" });
  } else if (hat === "bucket") {
    const m = on(-0.2, 0.075);
    round(m, P.bucket, [[0.172, 0], [0.165, 0.05], [0.153, 0.1], [0.142, 0.15], [0.12, 0.172], [0, 0.175]], 22, 10);
    round(m, P.bucketDark, [[0.17, 0.018], [0.18, 0.02], [0.174, 0.055], [0.165, 0.058]], 22, 4);
    round(m, mix(P.bucket, "#1b3a5a", 0.12), [[0.165, 0.02], [0.215, 0], [0.272, -0.042], [0.262, -0.052], [0.21, -0.014], [0.165, 0]], 26, 8);
  } else if (hat === "headphones") {
    b.grid(8, 20, (u, v) => { const a = v * PI, r = 0.205 + 0.016 * cos(u * T); return [r * cos(a), 0.01 + r * sin(a) * 0.98, 0.034 * sin(u * T) - 0.035]; }, { color: P.band });
    for (const s of [1, -1]) {
      const m = place(0.178 * s, 0, -0.045, 0, 0, (-s * PI) / 2);
      b.grid(16, 5, lathe([[0.06, -0.02], [0.078, 0], [0.078, 0.025], [0.066, 0.034], [0.05, 0.034]]), { m, color: P.phones });
      b.grid(16, 4, lathe([[0.062, 0.03], [0.058, 0.05], [0.035, 0.057], [0, 0.058]]), { m, color: P.cups });
    }
  } else if (hat === "sunhat") {
    const m = on(-0.2, 0.08);
    round(m, P.straw, [[0.17, 0], [0.168, 0.07], [0.14, 0.13], [0.08, 0.158], [0, 0.163]]);
    round(m, P.ribbon, [[0.168, 0.012], [0.182, 0.014], [0.18, 0.052], [0.166, 0.056]], 22, 4);
    b.grid(36, 8, (u, v) => { const a = u * T, k = v < 0.5 ? v * 2 : 2 - v * 2, r = 0.16 + 0.195 * k; return [r * cos(a), (v < 0.5 ? 0.014 : 0) - 0.03 * k * k + 0.018 * k * k * sin(a * 5), r * sin(a)]; }, { m, color: (_, v) => (abs(v - 0.5) < 0.2 ? P.straw : mix(P.straw, "#8a5a20", 0.2)) });
  } else if (hat === "bow") {
    const m = place(0, 0.185, -0.02, -0.25, 0, 0.1);
    for (const s of [1, -1]) {
      b.grid(14, 9, (u, v) => { const k = pow(sin(PI * pow(min(1, max(0, v)), 1.6)), 0.7), a = u * T; return [s * (0.01 + 0.2 * v), 0.02 * v + (0.018 + 0.095 * k) * sin(a), (0.018 + 0.045 * k) * cos(a)]; }, { m, color: P.bow });
      b.grid(8, 5, (u, v) => [s * (0.02 + 0.09 * v) + 0.03 * cos(u * T), -0.02 - 0.075 * v + 0.012 * v * v, -0.02 - 0.07 * v + 0.01 * sin(u * T)], { m, color: P.bowDark });
    }
    b.grid(12, 8, ball(0.036, 0.044, 0.04), { m, color: P.bowDark });
  } else if (hat === "scarf") {
    // Relative to the neck, but in the same frame as the other hats.
    const y = -0.165, stripes = 12;
    for (let i = 0; i < stripes; i++) b.grid(3, 8, (u, v) => { const a = ((i + u) / stripes) * T, q = v * T, r = 0.185 + 0.036 * cos(q); return [r * cos(a), y + 0.044 * sin(q) + 0.012 * sin(a), -0.02 + r * sin(a)]; }, { color: i & 1 ? P.cream : P.scarf });
    for (let i = 0; i < 4; i++) b.grid(8, 2, (u, v) => { const k = (i + v) / 4, a = u * T; return [0.1 + 0.045 * cos(a) + 0.03 * k, y - 0.02 - 0.2 * k, 0.17 + 0.05 * sin(k * 2.2) + 0.017 * sin(a)]; }, { color: i & 1 ? P.cream : P.scarf });
    b.grid(8, 5, ball(0.05, 0.045, 0.035), { m: place(0.1, y - 0.01, 0.165), color: P.scarf });
  }
  return b.build("colored");
}

function buildHalo(): THREE.BufferGeometry {
  const b = new Builder();
  for (let i = 0; i < 8; i++) b.grid(6, 5, leaf(0.17, 0.034, 0.03), { m: new THREE.Matrix4().makeRotationY((i * PI) / 4).multiply(place(0.19, 0, -0.08, 0.15, 0.25, 0.35)), color: "#fff6d8" });
  return b.build("colored");
}

// ---------- shared GPU resources ----------
const SHEEN = `
  float feltEdge = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.2);
  outgoingLight *= 1.0 + 0.55 * feltEdge;
#include <opaque_fragment>`;
const IRID = `#include <normal_fragment_maps>
  {
    float inBand = smoothstep(${(colY(BAND.v1) / 512).toFixed(4)}, ${((colY(BAND.v1) + 3) / 512).toFixed(4)}, vMapUv.y) * (1.0 - step(${(colY(BAND.v0) / 512).toFixed(4)}, vMapUv.y));
    float turn = 0.5 + 0.5 * sin(dot(normalize(vViewPosition), normal) * 8.0 + vMapUv.x * 12.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.gbr * 0.9 + 0.12, inBand * turn * 0.3);
  }`;
function felt(o: { map?: THREE.Texture; spirit: boolean }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, map: o.map ?? null, vertexColors: !o.map });
  if (o.spirit) { m.transparent = true; m.opacity = 0.68; m.emissive.set("#a9d2f5"); m.emissiveIntensity = 0.42; }
  m.onBeforeCompile = (s) => {
    let f = s.fragmentShader.replace("#include <opaque_fragment>", SHEEN);
    if (o.map) f = f.replace("#include <normal_fragment_maps>", IRID);
    if (o.spirit) f = f.replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.9, 1.0), 0.36);");
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `felt${o.map ? 1 : 0}${o.spirit ? 1 : 0}`;
  return m;
}
/** The back faces, a little larger, in ink: a drawn line around the bird. */
function ink(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: "#1b2036", side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * 0.014;"); };
  m.customProgramCacheKey = () => "ink";
  return m;
}
const cache = new Map<string, { dispose(): void }>();
let users = 0;
/** One GPU object for each key, for all birds, feather piles and crates. */
export function shared<T extends { dispose(): void }>(key: string, make: () => T): T {
  let v = cache.get(key) as T | undefined;
  if (!v) cache.set(key, (v = make()));
  return v;
}
/** Counts the users. After the last one, the GPU copies go. The CPU copies stay, and three.js uploads them again when needed. */
export function retain(): () => void {
  users++;
  let live = true;
  return () => { if (live) { live = false; if (--users === 0) cache.forEach((v) => v.dispose()); } };
}
export const paintedMaterial = () => shared("mat", () => felt({ spirit: false }));
export const hatGeometry = (hat: Hat) => shared(`hat/${hat}`, () => buildHat(hat));
const skinOf = (color: number, spirit: boolean) => shared(`skin/${color}/${spirit}`, () => felt({ map: shared(`atlas/${color}`, () => paintAtlas(color)), spirit }));

// ---------- the bird ----------
type Action = Parameters<Bird["play"]>[0];
const LASTS: Record<Action, number> = { peck: 1, flap: 0.9, bag: 0.6, startle: 1, cheer: 1.5 };
const REST: P3[] = BONES.map((b) => (b.up < 0 ? b.at : (b.at.map((x, i) => x - BONES[b.up].at[i]) as P3)));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 1.5);

export const createBird: CreateBird = (first) => {
  const release = retain(), root = new THREE.Group(), rig = new THREE.Group();
  root.add(rig);
  const bones = BONES.map(() => new THREE.Bone());
  const body = shared("body", buildBody), mesh = new THREE.SkinnedMesh(body, skinOf(first.color, false));
  BONES.forEach((d, i) => {
    bones[i].position.set(...REST[i]);
    if (d.yaw && i < B.lidL) bones[i].rotation.y = d.yaw; // a lid takes the yaw from its eye
    if (i === B.lidL || i === B.lidR) bones[i].position.set(0, 0, 0);
    (d.up < 0 ? mesh : bones[d.up]).add(bones[i]);
  });
  mesh.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  mesh.boundingSphere = SPHERE; mesh.castShadow = mesh.receiveShadow = true;
  rig.add(mesh);
  const hat = new THREE.Mesh(hatGeometry("none"), paintedMaterial());
  hat.castShadow = true;
  const edge = new THREE.SkinnedMesh(body, shared("ink", ink)), hatEdge = new THREE.Mesh(hat.geometry, shared("ink", ink));
  edge.bind(skeleton, mesh.bindMatrix); edge.boundingSphere = SPHERE;
  rig.add(edge); hat.add(hatEdge);
  // Spirit only: a depth pass first, so that the inside of the bird does not show.
  const depth = new THREE.SkinnedMesh(body, shared("depth", () => new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })));
  depth.bind(skeleton, mesh.bindMatrix); depth.boundingSphere = SPHERE; depth.renderOrder = 1; depth.visible = false;
  const halo = new THREE.Mesh(shared("halo", buildHalo), shared("spirit", () => felt({ spirit: true })));
  halo.renderOrder = 3; halo.visible = false;
  rig.add(depth, halo);

  let look: Look = first, spirit = false, act: Action | null = null, at = 0;
  let step = Math.random(), go = 0, seed = Math.random() * 100, lookIn = Math.random() * 2, wantYaw = 0, wantTilt = 0, yaw = 0, tilt = 0, blinkIn = 1 + Math.random() * 3, float = 0;

  function dress() {
    mesh.material = skinOf(look.color, spirit);
    hat.geometry = hatEdge.geometry = hatGeometry(look.hat); edge.visible = hatEdge.visible = !spirit; hat.visible = look.hat !== "none";
    hat.material = spirit ? halo.material : paintedMaterial();
    const up = look.hat === "scarf" ? B.neck : B.head, at = BONES[up].at;
    bones[up].add(hat); hat.scale.setScalar(look.hat === "scarf" ? 1.04 : 1.08); hat.position.set(HEAD_C[0] - at[0], HEAD_C[1] - at[1], HEAD_C[2] - at[2]);
    mesh.renderOrder = hat.renderOrder = spirit ? 2 : 0;
    mesh.castShadow = hat.castShadow = !spirit;
    depth.visible = halo.visible = spirit;
  }
  dress();

  function wing(i: number, side: number, out: number, beat: number, tuck: number) {
    // Turn the panel flat, swing the tip out, then beat up and down.
    const q = bones[i].quaternion;
    q.setFromAxisAngle(Z, side * (beat * out + 0.04)); q1.setFromAxisAngle(Y, -side * (1.25 * out + tuck)); q2.setFromAxisAngle(Z, side * 1.45 * out);
    q.multiply(q1).multiply(q2);
  }

  return {
    root,
    setLook(l) { if (l.color === look.color && l.hat === look.hat) return; look = { ...l }; dress(); },
    setSpirit(on) { if (on !== spirit) { spirit = on; dress(); } },
    play(a) { act = a; at = 0; },
    update(dt, t, speed) {
      const ease = 1 - exp(-12 * dt), walk = spirit ? 0 : min(1, speed / 1.2);
      go += (walk - go) * ease; float += ((spirit ? 1 : 0) - float) * (1 - exp(-5 * dt));
      if (speed > 0.05) step = (step + dt * (0.8 + min(speed, 8) * 0.47)) % 1; // one cycle is two steps
      else step += ((step < 0.25 ? 0 : step < 0.75 ? 0.5 : 1) - step) * ease;
      const s2 = sin(step * PI * 2), half = (step * 2) % 1, time = t + seed;

      // Head bob: it stays behind while the body moves on, then snaps forward.
      const bob = half < 0.62 ? 1 - (2 * half) / 0.62 : -1 + 2 * smooth(0.62, 0.95, half);
      if ((lookIn -= dt) < 0) { lookIn = 0.5 + Math.random() * 2.2; wantYaw = Math.random() < 0.3 ? 0 : (Math.random() - 0.5) * 2.1; wantTilt = Math.random() < 0.3 ? (Math.random() - 0.5) * 1.1 : 0; }
      const snap = 1 - exp(-20 * dt);
      yaw += (wantYaw * (1 - go) - yaw) * snap; tilt += (wantTilt * (1 - go) - tilt) * snap;
      if ((blinkIn -= dt) < -0.16) blinkIn = Math.random() < 0.2 ? 0.12 : 1.5 + Math.random() * 3.5;
      let lid = blinkIn < 0 ? sin((-blinkIn / 0.16) * PI) : 0;

      let y = 0, z = 0, pitch = 0, spin = 0, neck = 0, nod = 0, headZ = 0, headY = 0, jaw = 0, out = 0, beat = 0, puff = 0, eye = 1, squash = 0, kick = 0, fan = 0;
      if (act) {
        at += dt;
        const p = at / LASTS[act], env = smooth(0, 0.14, p) * (1 - smooth(0.76, 1, p));
        if (p >= 1) act = null;
        else if (act === "peck") {
          const k = pow(max(0, sin(p * PI * 3)), 0.6) * 0.45 + env * 0.55;
          pitch = 0.62 * k; neck = 0.75 * k; nod = 0.45 * k; headZ = 0.05 * k; headY = -0.03 * k; fan = 0.3 * env; jaw = p % 0.33 > 0.22 ? 0.35 : 0;
        } else if (act === "flap") {
          out = env; beat = 0.35 + sin(p * PI * 10) * 0.95; y = 0.22 * sin(p * PI) + 0.03 * sin(p * PI * 10) * env; pitch = -0.2 * env; fan = env; lid = max(lid, 0); eye = 1 + 0.12 * env; kick = 0.5 * env;
        } else if (act === "bag") {
          // Wind up low, shoot forward with an open beak, snap shut.
          const wind = smooth(0, 0.22, p) * (1 - smooth(0.24, 0.36, p)), hit = smooth(0.24, 0.4, p) * (1 - smooth(0.62, 1, p));
          z = -0.12 * wind + 0.5 * hit; y = -0.03 * wind + 0.1 * hit * sin(p * PI); pitch = -0.3 * wind + 0.5 * hit; squash = 0.2 * wind - 0.12 * hit;
          neck = -0.1 * hit; headZ = -0.05 * wind + 0.13 * hit; nod = -0.35 * hit; jaw = p < 0.48 ? 1 * (wind + hit) : 0; out = max(0.25 * wind, hit); beat = 0.95; fan = hit; eye = 1 + 0.25 * hit; kick = 0.9 * hit;
        } else if (act === "startle") {
          puff = min(1, p * 12) * (1 - smooth(0.7, 1, p)); y = 0.2 * max(0, sin(min(1, p * 2.6) * PI)); out = 0.55 * puff; beat = 0.5 + sin(p * 90) * 0.12; eye = 1 + 0.38 * puff; lid = -0.7 * puff; jaw = 0.8 * puff; headY = 0.05 * puff; fan = puff; spin = sin(p * 110) * 0.05 * puff;
        } else {
          const hop = abs(sin(p * PI * 4)); y = 0.2 * hop * env; squash = 0.1 * (1 - hop) * env; out = env; beat = 0.75 + sin(p * PI * 14) * 0.4; nod = -0.35 * env; jaw = env * (hop > 0.4 ? 0.7 : 0.1); spin = sin(p * PI * 4) * 0.25 * env; fan = env; lid = max(lid, 0.6 * env); kick = 0.35 * hop * env;
        }
      }
      const calm = 1 - go, breath = sin(time * 2.4) * 0.012 * calm;

      rig.position.set(s2 * 0.018 * go, y + abs(s2) * 0.03 * go + float * (0.22 + sin(time * 1.7) * 0.05), z);
      rig.rotation.set(0, spin + s2 * 0.09 * go, -s2 * 0.13 * go + float * sin(time * 1.1) * 0.06);
      const b = bones[B.body], fat = breath + puff * 0.1 + squash * 0.5;
      b.rotation.set(pitch + go * 0.09 + float * 0.08, 0, 0); b.scale.set(1 + fat, 1 + breath + puff * 0.06 - squash, 1 + fat * 0.8);
      const nk = bones[B.neck], hd = bones[B.head];
      nk.position.z = REST[B.neck][2] + headZ * 0.5 + bob * 0.03 * go; nk.rotation.set(neck - go * 0.05, yaw * 0.25, 0);
      hd.position.y = REST[B.head][1] + headY; hd.position.z = REST[B.head][2] + headZ + bob * 0.055 * go;
      // The head stays level while the body rolls.
      hd.rotation.set(nod - go * 0.04, yaw * 0.75 - s2 * 0.07 * go, tilt + s2 * 0.12 * go);
      const open = lid < 0 ? -0.36 + lid * 1.1 : -0.36 + lid * 1.93; // half shut when at rest
      bones[B.lidL].rotation.x = bones[B.lidR].rotation.x = open;
      bones[B.eyeL].scale.setScalar(eye); bones[B.eyeR].scale.setScalar(eye);
      bones[B.jaw].rotation.x = jaw * 0.6;
      const drift = float * (0.28 + sin(time * 3) * 0.12);
      wing(B.wingL, 1, max(out, drift), beat, 0.03 + breath + abs(s2) * 0.05 * go); wing(B.wingR, -1, max(out, drift), beat, 0.03 + breath + abs(s2) * 0.05 * go);
      const tl = bones[B.tail]; tl.rotation.set(0.1 + fan * 0.25 - s2 * s2 * 0.06 * go, s2 * 0.16 * go + sin(time * 13) * 0.12 * smooth(0.94, 1, sin(time * 0.7)), 0); tl.scale.x = 1 + fan * 0.5;
      bones[B.tuft].scale.setScalar(0.6 + 0.42 * puff); bones[B.crest].scale.setScalar(0.55 + 0.45 * puff);
      const c2 = cos(step * PI * 2), dangle = float * 0.55 + kick, L = bones[B.legL], R = bones[B.legR];
      L.rotation.set(s2 * 0 + -c2 * 0.62 * go + dangle, 0, 0); R.rotation.set(c2 * 0.62 * go + dangle + float * sin(time * 2) * 0.12, 0, 0);
      L.position.y = REST[B.legL][1] + max(0, s2) * 0.07 * go; R.position.y = REST[B.legR][1] + max(0, -s2) * 0.07 * go;
      if (spirit) { halo.position.set(0, 1.2 + sin(time * 2.1) * 0.02, 0.1); halo.quaternion.setFromAxisAngle(Y, time * 0.7); q1.setFromAxisAngle(X, 0.12); halo.quaternion.premultiply(q1); }
    },
    dispose() { root.removeFromParent(); skeleton.dispose(); release(); },
  };
};
