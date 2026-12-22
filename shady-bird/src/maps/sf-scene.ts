import * as THREE from "three";
import type { BuildScene } from "../game/contracts";
import { sfParts } from "./sf";
import { backdrop, gateTop, towerTop } from "./sf-backdrop";
import { groundGeometry, paintGround } from "./sf-ground";
import { Atlas, Kit } from "./sf-kit";
import { cableCar, drawPart } from "./sf-props";

const CAM_TILT = -0.9; // the game camera never turns, so flat glow pictures can face it all the time
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function soft(size: number, puff: boolean) {
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d")!;
  const blob = (x: number, y: number, r: number, a: number) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.45, `rgba(255,255,255,${a * 0.42})`); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, size, size); };
  if (puff) for (const [x, y, r] of [[0.3, 0.55, 0.28], [0.5, 0.45, 0.32], [0.7, 0.55, 0.28], [0.5, 0.62, 0.3]]) blob(x * size, y * size, r * size, 0.42); else blob(size / 2, size / 2, size / 2, 1);
  return new THREE.CanvasTexture(c);
}
function waves() {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d")!; g.fillStyle = "#8a93a8"; g.fillRect(0, 0, 256, 256);
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) { const x = r() * 256, y = r() * 256, w = 14 + r() * 34; g.strokeStyle = r() < 0.6 ? "rgba(214,226,240,.34)" : "rgba(60,70,104,.4)"; g.lineWidth = 1.2 + r() * 1.6; for (const dx of [0, -256]) for (const dy of [0, -256]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.quadraticCurveTo(x + w / 2 + dx, y - 5 + dy, x + w + dx, y + dy); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const buildSf: BuildScene = (map, q) => {
  const low = q === "low", root = new THREE.Group(), trash: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(t: T) => { trash.push(t); return t; };
  const mat = (o: THREE.MeshStandardMaterialParameters) => own(low ? new THREE.MeshLambertMaterial(o as THREE.MeshLambertMaterialParameters) : new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0, ...o }));
  const atlas = new Atlas(low ? 1024 : 2048, low ? 58 : 130);
  // The same atlas draws at a smaller scale on low.
  if (low) { const add = atlas.add.bind(atlas); atlas.add = (w, h, d) => add(w, h, d, 58); }

  const lit = mat({ vertexColors: true }), glow = own(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const signTex = own(new THREE.CanvasTexture(atlas.cv)); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4;
  const sign = mat({ map: signTex, emissive: "#ffffff", emissiveMap: signTex, emissiveIntensity: 0.42 }) as THREE.MeshStandardMaterial;

  // ---------- ground and water ----------
  const cv = paintGround(map, low ? 30 : 60), gTex = own(new THREE.CanvasTexture(cv)); gTex.colorSpace = THREE.SRGBColorSpace; gTex.anisotropy = low ? 2 : 8;
  const ground = new THREE.Mesh(groundGeometry(map), mat({ map: gTex, roughness: 0.92 })); ground.receiveShadow = true; root.add(ground);
  const wTex = own(waves()); wTex.repeat.set(26, 20);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(210, 160).rotateX(-Math.PI / 2), mat({ map: wTex, color: "#4f7c9c", roughness: 0.38 })); water.position.y = -1.22; root.add(water);

  // ---------- static city ----------
  const k = new Kit(low, atlas, 6, -34, 34);
  for (const p of sfParts) drawPart(k, p);
  for (const h of map.hatches) {
    k.box(h.x, 0, h.z, 1, 0.05, 1, "#4a3a34"); for (let i = 0; i < 4; i++) k.box(h.x - 0.33 + i * 0.22, 0.04, h.z, 0.2, 0.04, 0.84, i % 2 ? "#a27a52" : "#8f6a46", { ch: 0 });
    k.box(h.x, 0.08, h.z - 0.3, 0.84, 0.02, 0.09, "#5a5560", { ch: 0 }); k.box(h.x, 0.08, h.z + 0.24, 0.3, 0.05, 0.07, "#d9b36a", { ch: 0 });
  }
  // Water in the lagoon.
  k.box(-15.6, 0.02, -15.2, 5.4, 0.14, 2.6, "#4f8a9c", { ch: 0 });
  // Floats for the sea lions.
  const naps: [number, number, number][] = [[-4.2, -19.2, 0.4], [-3.4, -17.4, -0.5], [-1.5, -18.8, 2.6], [-0.5, -17.2, 0.3], [-2, -16.9, 1.2]];
  for (const [x, z, r] of [[-3.7, -18.3, 0.05], [-1.1, -17.9, -0.08]]) { k.push(x, -0.95, z, r); for (let i = 0; i < 6; i++) k.box(-0.95 + i * 0.38, 0, 0, 0.35, 0.16, 2.7, i % 2 ? "#a88a68" : "#9a7c5c"); k.box(0, -0.14, 0, 2.3, 0.16, 2.5, "#5a463a"); k.pop(); }

  // ---------- strings of bulbs and paper lanterns ----------
  const wire: number[] = [], pools: [number, number, number, number, string, boolean][] = []; // x, y, z, radius, color, lies on the floor
  const lanternAt: number[] = [];
  const hang = (a: [number, number, number], b: [number, number, number], sag: number, step: number, each: (x: number, y: number, z: number, i: number) => void) => {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(len / step), at = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n * 2; i++) wire.push(...at(i / (n * 2)), ...at((i + 1) / (n * 2)));
    for (let i = 1; i < n; i++) { const p = at(i / n); each(p[0], p[1], p[2], i); }
  };
  const bulb = (x: number, y: number, z: number, i: number) => { k.ball(x, y - 0.07, z, 0.055, 0.07, 0.055, "#ffe0a0", 0, { glow: true }); if (i % 2) pools.push([x, y - 0.06, z, 0.3, "#5a3c18", false]); };
  const post = (x: number, z: number, h: number, c = "#6b4a35") => k.box(x, 0, z, 0.12, h, 0.12, c);
  for (const z of [-4.6, 3.4]) { post(-9.85, z, 2.5); post(5.85, z, 2.5); hang([-9.85, 2.45, z], [5.85, 2.45, z], 0.35, 0.62, bulb); }
  for (const [a, b] of [[[-10.6, 2.4, 14.4], [-9.6, 2.2, 23.3]], [[-4.4, 2.4, 14.4], [-9.6, 2.2, 23.3]], [[-4.4, 2.4, 14.4], [2, 2.2, 23.3]], [[4.7, 2.5, 14.3], [2, 2.2, 23.3]]] as [[number, number, number], [number, number, number]][]) hang(a, b, 0.4, 0.62, bulb);
  post(-9.6, 23.35, 2.25); post(2, 23.35, 2.25);
  for (const z of [-4.9, -1.9, 1.2, 4.3]) { const w = z < -3 || z > 1.1 ? 11.9 : 11.9; hang([5.85, 2.3, z], [w, 2.5, z], 0.28, 0.98, (x, y, Z) => lanternAt.push(x, y, Z)); post(5.85, z, 2.35, "#b3382f"); if (z === -1.9) post(11.9, z, 2.5, "#b3382f"); }
  hang([12, 2.2, -1.6], [18.9, 2.1, -1.0], 0.2, 1.1, (x, y, Z) => lanternAt.push(x, y, Z)); post(18.95, -2.75, 2.2, "#b3382f");
  for (const s of sfParts) if (s.k === "bloom" && !low) hang([s.x0 + 0.2, 1.35, (s.z0 + s.z1) / 2], [s.x1 - 0.2, 1.35, (s.z0 + s.z1) / 2], 0.16, 0.5, bulb);
  if (!low) for (const s of sfParts) if (s.k === "bloom") for (const x of [s.x0 + 0.2, s.x1 - 0.2]) k.box(x, 0.6, (s.z0 + s.z1) / 2, 0.06, 0.8, 0.06, "#5a4a3a", { ch: 0 });
  // Warm light on the floor.
  const warm = "#6b4218", P = (x: number, z: number, r: number, c = warm) => pools.push([x, 0.03, z, r, c, true]);
  for (const s of sfParts) if (s.k === "lamp") { const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2; P(x, z + 0.4, 2.6); for (const o of [-0.3, 0.3]) pools.push([x + o, 2.02, z + 0.1, 0.55, "#a8702c", false]); }
  for (let i = 0; i < 5; i++) P(-30.9 + i * 2.2, -1.5, 1.4, "#4a3014");
  P(-7.5, 15.6, 3.6, "#4f3216"); P(12.7, -19.8, 3, "#5a3a18"); P(25.5, -0.6, 2.8, "#4a3a20"); P(13.9, -1, 2.6, "#4f2814"); P(13.9, 5.9, 2.6, "#4f2814"); P(9, -5, 3, "#40200f"); P(9, 2.4, 3, "#40200f"); P(26.9, -18.8, 1.8); P(-15.5, -18.2, 2.8, "#5f3418"); P(-2.5, -4.2, 3.4, "#4a3420"); P(-23, 16, 3.4, "#4a3018"); P(-29, 21, 2.4, "#4a3018"); P(3.6, -12.9, 1.6); P(0, 13.6, 2.6, "#5a3a18");
  pools.push([12.7, 2.75, -21, 1.5, "#6b4a20", false], [26.9, 5.1, -21, 1.9, "#7a5020", false], [25.5, 6.4, -4.8, 0.9, "#8a6a34", false], [-15.5, 1.3, -18.8, 1.9, "#4a2810", false], [-7.5, 2.3, 14.9, 2.6, "#4a2a12", false], [-2.5, 1.6, -5.8, 2.9, "#26303f", false]);

  k.cyl(3.6, 1.8, -14.2, 0.025, 0.02, 0.95, "#efe2c6", 5); k.cyl(-28.5, 1.05, -9.2, 0.025, 0.02, 1.2, "#efe2c6", 5);
  backdrop(k);
  k.bake(root, lit, glow, sign);

  // Tops that go over a street.
  const tops = [{ x0: 5.6, x1: 12.4, z0: -11.2, z1: -7, f: gateTop }, { x0: -32, x1: -24.6, z0: -18.6, z1: -13.9, f: towerTop }].map((t) => {
    const g = new THREE.Group(), kit = new Kit(low, atlas), m = [lit, glow, sign].map((s) => { const c = own((s as THREE.Material).clone()); c.transparent = true; return c; });
    t.f(kit); kit.bake(g, m[0], m[1], m[2]); root.add(g); return { ...t, m, o: 1 };
  });

  // ---------- glow pictures ----------
  const dot = own(soft(64, false)), puff = own(soft(128, true));
  const halo = own(new THREE.MeshBasicMaterial({ map: dot, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  {
    const p: number[] = [], u: number[] = [], c: number[] = [], C = new THREE.Color(), cy = Math.cos(CAM_TILT), sy = Math.sin(CAM_TILT);
    for (const [x, y, z, r, col, flat] of pools) { C.set(col); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(x + a * r, flat ? y : y + b * r * cy, flat ? z - b * r * 0.85 : z + b * r * sy); u.push((a + 1) / 2, (b + 1) / 2); c.push(C.r, C.g, C.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, halo); m.renderOrder = 2; root.add(m);
    const w = new THREE.BufferGeometry(); w.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3)); root.add(new THREE.LineSegments(w, own(new THREE.LineBasicMaterial({ color: "#2a2433" }))));
  }

  // ---------- things that move ----------
  const M = new THREE.Matrix4(), V = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const inst = (make: (k: Kit) => void, n: number, m: THREE.Material, shadow = true) => { const kit = new Kit(low, null); make(kit); const i = new THREE.InstancedMesh(kit.bakeGeometry(), m, n); i.castShadow = i.receiveShadow = shadow; i.frustumCulled = false; root.add(i); return i; };
  const set = (i: THREE.InstancedMesh, n: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number) => { M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)); i.setMatrixAt(n, M); };

  const paper = own(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const lanterns = inst((a) => { a.cyl(0, -0.03, 0, 0.012, 0.012, 0.1, "#2a2433", 4); a.cyl(0, -0.1, 0, 0.1, 0.08, 0.07, "#8a5a1c", 8); a.ball(0, -0.27, 0, 0.21, 0.19, 0.21, "#e8452c", 2); a.ball(0, -0.3, 0.03, 0.15, 0.11, 0.185, "#ff9a4a", 2); a.cyl(0, -0.5, 0, 0.08, 0.1, 0.06, "#8a5a1c", 8); a.cyl(0, -0.74, 0, 0.035, 0.02, 0.25, "#c98a2c", 5); }, lanternAt.length / 3, paper, false);
  const lions = inst((a) => { const c = "#8a6248"; a.ball(0, 0.2, 0, 0.3, 0.22, 0.62, c, 2); a.ball(0, 0.22, 0.55, 0.19, 0.17, 0.26, "#96705a", 2); a.ball(0, 0.18, 0.82, 0.1, 0.09, 0.1, "#b08a70", 1); a.ball(0, 0.22, 0.92, 0.04, 0.035, 0.03, "#2a2433", 0); for (const s of [-1, 1]) { a.box(s * 0.36, 0.03, 0.2, 0.34, 0.05, 0.2, "#6f4e3a", { ry: s * 0.5 }); a.box(s * 0.12, 0.05, -0.72, 0.16, 0.05, 0.3, "#6f4e3a", { ry: -s * 0.4 }); a.box(s * 0.09, 0.32, 0.72, 0.07, 0.015, 0.03, "#2a2433", { ch: 0 }); } }, naps.length, lit);
  const swans = inst((a) => { const w = "#f6f1e6"; { a.push(0, 0, 0); a.ball(0, 0.12, 0, 0.17, 0.13, 0.28, w, 2); a.ball(0, 0.2, -0.24, 0.08, 0.1, 0.12, w, 1); a.cyl(0, 0.16, 0.24, 0.05, 0.04, 0.34, w, 7); a.ball(0, 0.52, 0.28, 0.07, 0.065, 0.09, w, 1); a.cyl(0, 0.5, 0.4, 0.035, 0.01, 0.12, "#e0803a", 6, { rx: Math.PI / 2 }); a.pop(); } }, 2, lit);
  const wheels = inst((a) => { a.torus(0, 0, 0, 1, 0.1, "#c4bfbd", 24); a.torus(0, 0, 0, 0.88, 0.05, "#c8553d", 24); for (let i = 0; i < 4; i++) a.box(0, -0.88, 0, 0.12, 1.76, 0.08, "#c8553d", { ch: 0, rz: 0 }), a.box(0, 0, 0, 0.12, 0.88, 0.08, "#d98a3a", { ch: 0, rz: (i * Math.PI) / 2 + 0.4 }); a.cyl(0, 0, 0, 0.2, 0.2, 0.3, "#d9b36a", 10, { rx: Math.PI / 2 }); }, 2, lit);
  const gulls = inst((a) => { a.ball(0, 0, 0, 0.09, 0.08, 0.24, "#f4f1ea", 1); a.ball(0, 0.04, 0.22, 0.07, 0.07, 0.08, "#f4f1ea", 1); a.cyl(0, 0.03, 0.32, 0.03, 0.01, 0.09, "#e8a03a", 5, { rx: Math.PI / 2 }); for (const s of [-1, 1]) { a.box(s * 0.25, 0.08, 0, 0.36, 0.03, 0.18, "#f4f1ea", { rz: s * 0.5, ch: 0 }); a.box(s * 0.52, 0.13, -0.03, 0.3, 0.025, 0.13, "#9aa3b4", { rz: -s * 0.25, ch: 0 }); } }, 5, lit);
  const flags = inst((a) => { const c = ["#c8553d", "#efe2c6"]; for (let i = 0; i < 5; i++) a.box(0.07 + i * 0.13, Math.sin(i * 1.4) * 0.03, Math.sin(i * 1.3) * 0.05, 0.14, 0.38, 0.025, c[i % 2], { ch: 0, ry: Math.cos(i * 1.3) * 0.4 }); }, 3, lit);
  const flagAt = [12.74, 6.4, -22.05, 3.62, 2.5, -14.2, -28.48, 2.0, -9.2];
  const hands = inst((a) => a.box(0, 0, 0, 0.07, 0.5, 0.03, "#2a2433", { ch: 0 }), 2, lit, false);
  // Buoys and boats rock a little: one bell buoy at the pier.
  naps.forEach(([x, z, r], i) => set(lions, i, x, -0.79, z, 0, r, 0, 1, 1, 1));

  // The cable car on the hill.
  const car = new THREE.Group(); { const kit = new Kit(low, atlas); cableCar(kit, "59"); kit.bake(car, lit, glow, sign); } car.position.x = -16.5; root.add(car);
  signTex.needsUpdate = true;
  let carS = 0.2, carDir = 1, carWait = 0;
  const sparks = inst((a) => a.ball(0, 0, 0, 0.05, 0.05, 0.05, "#ffd070", 0), 10, own(new THREE.MeshBasicMaterial({ vertexColors: true })), false); sparks.visible = false;

  // Fog: small wisps at the rim all the time, and a big bank in the "dim" trouble.
  const wispM = own(new THREE.MeshBasicMaterial({ map: puff, color: "#b9b4cc", transparent: true, opacity: 0.34, depthWrite: false, fog: false }));
  const bankM = own(new THREE.MeshBasicMaterial({ map: puff, color: "#a9afc6", transparent: true, opacity: 0, depthWrite: false, fog: false }));
  const plane = new THREE.PlaneGeometry(1, 1);
  const spots: [number, number, number, number][] = [[-23.5, -0.5, -16.5, 4.5], [-23.5, -0.6, -13, 4.5], [-28.5, 0.4, -28, 9], [-31, -0.3, -26, 8], [-25, 0, -30, 8], [-35, -0.4, -20, 7], [-35.5, -0.4, -12, 7], [-34.8, -0.6, -6, 5], [-36, -0.4, -26, 8], [-18, -0.6, -28, 7], [-8, -0.8, -29, 7], [4, -0.8, -30, 8], [18, -0.6, -29, 8], [28, -0.5, -29, 7], [36, -0.7, -22, 7], [36, -0.8, -9, 6], [36, -0.8, 6, 6], [36, -0.8, 19, 7], [-36, -0.7, 8, 6], [-36, -0.7, 20, 7], [-20, -0.9, 26.5, 7], [-4, -0.9, 27, 8], [10, -0.9, 26.5, 7], [24, -0.9, 27, 8]];
  const wisps = new THREE.InstancedMesh(plane, wispM, spots.length); wisps.frustumCulled = false; wisps.renderOrder = 3; root.add(wisps);
  const BANK = low ? 16 : 30, bank = new THREE.InstancedMesh(plane, bankM, BANK); bank.frustumCulled = false; bank.renderOrder = 4; bank.visible = false; root.add(bank);
  // Red rings around the two brakes, and an amber one at the horn.
  const alarmG = new THREE.BufferGeometry(); { const p: number[] = [], u: number[] = []; for (const t of [...map.troubles.crisis.panels, ...map.troubles.dim.panels]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(t.x + a * 2.6, 0.05, t.z - b * 2.4); u.push((a + 1) / 2, (b + 1) / 2); } alarmG.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); alarmG.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); }
  const alarmM = own(new THREE.MeshBasicMaterial({ map: dot, color: "#ff3a1c", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0 })), alarm = new THREE.Mesh(alarmG, alarmM); alarm.visible = false; alarm.renderOrder = 2; root.add(alarm);

  // ---------- real lights ----------
  const lights = ([[-2, 3.2, 1.2, "#ffb870", 20, 11], [12.7, 3.2, -16.6, "#ffbe78", 16, 11], [9, 2.6, 0.6, "#ff8a54", 9, 9], [-5, 3, 17.4, "#ffae68", 14, 11]] as const).slice(0, low ? 2 : 4).map(([x, y, z, c, i, d]) => { const l = new THREE.PointLight(c, i, d, 1.5); l.position.set(x, y, z); root.add(l); return { l, i }; });

  let trouble: "dim" | "crisis" | null = null, dark = 0, panic = 0;
  const sway = (i: number, t: number) => Math.sin(t * 1.1 + i * 1.7) * 0.09;
  return {
    root,
    sky: { background: "#4a5072", fog: "#5a5f82", key: "#ffc592", keyIntensity: 2.5, ambient: "#8f9ddb", ambientIntensity: 1.05 },
    setTrouble(kind) { trouble = kind; },
    update(dt, t, me) {
      dark += ((trouble === "dim" ? 1 : 0) - dark) * Math.min(1, dt * 1.8); panic += ((trouble === "crisis" ? 1 : 0) - panic) * Math.min(1, dt * 3);
      const flick = dark > 0.02 ? 1 - dark * (0.72 + 0.06 * Math.sin(t * 9)) : 1;
      glow.color.setScalar(1.12 * flick); paper.color.setScalar(1.1 * flick); sign.emissiveIntensity = 0.42 * flick; { const a = panic * (0.5 + 0.5 * Math.sin(t * 7)); halo.color.setRGB(flick * (1 + a * 0.8), flick * (1 - a * 0.65), flick * (1 - a * 0.8)); }
      for (const l of lights) l.l.intensity = l.i * flick;
      wTex.offset.set(t * 0.006, Math.sin(t * 0.12) * 0.02 + t * 0.003);

      for (const h of tops) { const hide = me.x > h.x0 && me.x < h.x1 && me.z > h.z0 && me.z < h.z1; h.o += ((hide ? 0.22 : 1) - h.o) * Math.min(1, dt * 7); for (const m of h.m) { m.opacity = h.o; m.depthWrite = h.o > 0.9; } h.m[1].opacity = h.o * h.o; (h.m[1] as THREE.MeshBasicMaterial).color.setScalar(1.12 * flick); }

      for (let i = 0; i < lanternAt.length / 3; i++) set(lanterns, i, lanternAt[i * 3], lanternAt[i * 3 + 1], lanternAt[i * 3 + 2], sway(i, t) * 0.6, i, sway(i + 3, t), 1, 1, 1);
      lanterns.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < naps.length; i++) { const b = Math.sin(t * 1.3 + i * 1.9), n = naps[i]; set(lions, i, n[0], -0.79, n[1], 0, n[2], 0, 1 + b * 0.02, 1 + b * 0.07, 1); } lions.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 2; i++) { const a = t * 0.16 + i * 2.5, dx = Math.cos(a) * 1.85, dz = -Math.sin(a) * 0.72; set(swans, i, -15.6 + Math.sin(a) * 1.85, 0.12 + Math.sin(t * 1.4 + i) * 0.012, -15.2 + Math.cos(a) * 0.72, 0, Math.atan2(dx, dz), 0, 1, 1, 1); } swans.instanceMatrix.needsUpdate = true;
      const spin = t * (1.1 + panic * 5); set(wheels, 0, -29.2, 0.52, 14.1, 0, 0, spin, 0.78, 0.78, 0.78); set(wheels, 1, -25.8, 0.52, 14.1, 0, 0, spin, 0.78, 0.78, 0.78); wheels.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 5; i++) { const a = t * (0.32 + i * 0.03) + i * 1.3, r = 4 + i * 1.2; set(gulls, i, -2 + Math.cos(a) * r, 2.9 + i * 0.35 + Math.sin(t + i) * 0.2, -24.5 + Math.sin(a) * r * 0.5, 0, -a, -0.25, 1, 1 + Math.sin(t * 6 + i * 2) * (Math.sin(t * 0.7 + i) > 0 ? 1.6 : 0.2), 1); } gulls.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 3; i++) set(flags, i, flagAt[i * 3], flagAt[i * 3 + 1], flagAt[i * 3 + 2], 0, Math.sin(t * 1.6 + i) * 0.35, Math.sin(t * 2.3 + i) * 0.06, 1, 1, 1); flags.instanceMatrix.needsUpdate = true;
      const min = -t * 0.12, hr = -t * 0.01 - 2; for (let i = 0; i < 2; i++) { const a = i ? hr : min, L = i ? 0.36 : 0.52; set(hands, i, 12.7 - Math.sin(a) * L * 0.5, 2.75 + Math.cos(a) * L * 0.5, -21.05 + i * 0.03, 0, 0, a, i ? 1.3 : 0.9, L * 2, 1); } hands.instanceMatrix.needsUpdate = true;

      // The car climbs, waits and comes back. In the crisis it races.
      if (panic > 0.3) { carS += carDir * dt * 0.75; if (carS > 1) { carS = 1; carDir = -1; } if (carS < 0) { carS = 0; carDir = 1; } }
      else if (carWait > 0) carWait -= dt; else { carS += carDir * dt * 0.085; if (carS > 1 || carS < 0) { carS = clamp(carS, 0, 1); carDir = -carDir; carWait = 2.5; } }
      const cz = 4.7 - carS * 9.8, cy = clamp((6.3 - cz) / 10.3, 0, 1) * 2.06, tip = clamp((cz + 4.6) / 1.2, 0, 1);
      car.position.set(-16.5 + Math.sin(t * 31) * 0.03 * panic, cy + 0.02, cz); car.rotation.set(0.197 * tip, 0, Math.sin(t * 2.1) * 0.008 + Math.sin(t * 19) * 0.05 * panic);
      sparks.visible = panic > 0.1; if (sparks.visible) { for (let i = 0; i < 10; i++) { const f = (t * 2.6 + i * 0.37) % 1; set(sparks, i, -16.5 + (i % 2 ? 0.6 : -0.6) + Math.sin(i * 9) * f * 0.8, cy + 0.15 + f * 0.7 - f * f * 0.9, cz + 1 - (i / 10) * 2, 0, 0, 0, 1 - f, 1 - f, 1 - f); } sparks.instanceMatrix.needsUpdate = true; }

      for (let i = 0; i < spots.length; i++) { const s = spots[i]; set(wisps, i, s[0] + Math.sin(t * 0.11 + i * 2.1) * 1.3, s[1] + Math.sin(t * 0.3 + i) * 0.12, s[2] + Math.cos(t * 0.09 + i) * 0.5, CAM_TILT, 0, 0, s[3] * 1.5, s[3] * 0.62, 1); } wisps.instanceMatrix.needsUpdate = true;
      bank.visible = dark > 0.02; if (bank.visible) { bankM.opacity = dark * 0.3; for (let i = 0; i < BANK; i++) { const x = ((i * 13.7 + t * (0.5 + (i % 3) * 0.2)) % 30) - 15, z = ((i * 7.3) % 20) - 11; set(bank, i, me.x + x, 1.1 + (i % 4) * 0.3, me.z + z, CAM_TILT, 0, 0, 13, 5.5, 1); } bank.instanceMatrix.needsUpdate = true; }
      alarm.visible = panic > 0.02 || dark > 0.02; if (alarm.visible) { if (dark > panic) alarmG.setDrawRange(12, 6); else alarmG.setDrawRange(0, 12); } if (alarm.visible) alarmM.opacity = Math.max(panic, dark) * (0.55 + 0.4 * Math.sin(t * 7));
    },
    dispose() {
      root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
      for (const d of trash) d.dispose();
      root.removeFromParent();
    },
  };
};
