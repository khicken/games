import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { B } from "./player-skel";
import { CHALK_Y, FLOOR } from "./climb-rules";

// The climb's set, all drawn in code: asphalt court, five floors of windows, roof, water tank, the city behind, chalk.
// World: the rim is at +x; the wall faces -x; screen right is +z.

export const WALL_X = 16.4;
const ROOF_Y = FLOOR * 5;
const TANK_Z = 1.8; // behind where he tops out, so every mark above the roof has something to go on
const TANK_R = 2.6;

type G = CanvasRenderingContext2D;

export interface ClimbScene {
  update(dt: number, time: number): void;
  /** One window beside him lights as he passes height y. */
  knock(y: number, z: number, n: number): void;
  /** The top: the windows either side of him flare. */
  top(y: number, z: number): void;
  /** The block wakes (0..1). */
  cheer(strength: number): void;
  /** Every light out at once. */
  dark(): void;
  /**
   * Behind him, seen from the camera: `dim` (0..1) darkens the wall so he reads on it; `cue` (0..1.5) is the burst of
   * light that says let go, `late` (0..1) turns it red as he runs out of air.
   */
  behind(eye: THREE.Vector3, chest: THREE.Vector3, ball: THREE.Vector3, dim: number, cue: number, late: number): void;
  /** Lights out, quickly: a new jump starts on a black wall. */
  fade(): void;
  /** Your chalk: the posed bones and the ball, flattened onto the wall. */
  mark(joint: (bone: number, out: THREE.Vector3) => THREE.Vector3, feet: THREE.Vector3, ball: THREE.Vector3): void;
  /** Rub out the figure on the tank. */
  wipe(): void;
  /** Chalk on the ground. */
  hold(text: string, x: number, z: number): void;
  dispose(): void;
}

interface Win {
  y: number;
  z: number;
  x: number;
  w: number;
  h: number;
  variant: number;
  lit: number; // target
  level: number;
  hot: number; // white flare
  off: number; // s until it goes out by itself, <0 never
}

export function createClimbScene(scene: THREE.Scene): ClimbScene {
  const root = new THREE.Group();
  scene.add(root);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  const G_ = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g);
  const M_ = <T extends THREE.Material>(m: T) => (mats.push(m), m);
  function canvasTex(w: number, h: number, draw: (g: G) => void) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    texs.push(t);
    return t;
  }
  const std = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) =>
    M_(new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, ...o }));
  function add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) {
    const m = new THREE.Mesh(G_(geo), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    root.add(m);
    return m;
  }
  /** A plane facing the camera (-x). */
  const facing = (w: number, h: number) => new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2);

  // ---- brick ----
  const brick = canvasTex(512, 512, (g) => {
    g.fillStyle = "#6d6660";
    g.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 32; r++)
      for (let c = -1; c < 16; c++) {
        const v = rnd();
        g.fillStyle = `hsl(${9 + rnd() * 12} ${38 + rnd() * 18}% ${24 + v * 14}%)`;
        g.fillRect(c * 34 + (r % 2) * 17 + 1, r * 16 + 1, 31, 13);
      }
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  function brickBox(w: number, h: number, d: number, tint: string) {
    const g = new THREE.BoxGeometry(d, h, w);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 4, (uv.getY(i) * h) / 4);
    return [g, std(tint, { map: brick })] as const;
  }
  {
    const [g, m] = brickBox(32, ROOF_Y, 0.6, "#c9bfbd");
    add(g, m, WALL_X + 0.3, ROOF_Y / 2, 0);
    for (const [z, h] of [[-23, 10.4], [23, 12.2]]) {
      const [sg, sm] = brickBox(13.6, h, 0.6, "#6f6a75");
      add(sg, sm, WALL_X + 0.9, h / 2, z);
    }
  }
  const stone = std("#8d8378");
  const dim = std("#4a443f");
  for (let i = 1; i < 5; i++) add(new THREE.BoxGeometry(0.22, 0.16, 32), stone, WALL_X - 0.08, i * FLOOR + 0.05, 0);
  add(new THREE.BoxGeometry(0.5, 0.55, 32.4), stone, WALL_X + 0.1, ROOF_Y + 0.15, 0);
  add(new THREE.BoxGeometry(0.3, 0.9, 32), dim, WALL_X - 0.1, 0.45, 0);

  // ---- rooftop: stair house (left) and water tank (right) ----
  {
    const [g, m] = brickBox(5.8, 3.9, 2.4, "#b3a7a6");
    add(g, m, WALL_X + 1.35, ROOF_Y + 1.95, -5.8);
    add(new THREE.BoxGeometry(2.8, 0.22, 6.2), stone, WALL_X + 1.3, ROOF_Y + 4, -5.8);
    const tankLight = new THREE.PointLight("#ffc98a", 26, 9, 1.8);
    tankLight.position.set(WALL_X - 2, ROOF_Y + 1.4, TANK_Z);
    root.add(tankLight);
    add(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), std("#0c0e14"), 0, -0.05, 0);
  }
  const wood = canvasTex(512, 256, (g) => {
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `hsl(${22 + rnd() * 8} 24% ${17 + rnd() * 9}%)`;
      g.fillRect(i * 12.8, 0, 12.8, 256);
      g.fillStyle = "rgba(0,0,0,0.45)";
      g.fillRect(i * 12.8, 0, 1.5, 256);
    }
    g.fillStyle = "#171412";
    for (const y of [20, 130, 236]) g.fillRect(0, y, 512, 7);
  });
  const TX = WALL_X + 2.4;
  const FACE = TX - TANK_R - 0.05;
  add(new THREE.CylinderGeometry(TANK_R, TANK_R, 5.6, 48), std("#cbbfb6", { map: wood }), TX, 17.6, TANK_Z);
  add(new THREE.ConeGeometry(TANK_R + 0.3, 1.3, 48), std("#3b4048"), TX, 21.05, TANK_Z);
  for (const dx of [-1.7, 1.7])
    for (const dz of [-1.8, 1.8]) add(new THREE.BoxGeometry(0.22, 1, 0.22), dim, TX + dx, ROOF_Y + 0.4, TANK_Z + dz);

  // ---- windows ----
  const wins: Win[] = [];
  const win = (x: number, y: number, z: number, w: number, h: number) =>
    wins.push({ x, y, z, w, h, variant: Math.floor(rnd() * 4), lit: 0, level: 0, hot: 0, off: -1 });
  for (let r = 0; r < 5; r++) for (let c = 0; c < 12; c++) win(WALL_X, r * FLOOR + 1.6, -13.2 + c * 2.4, 1.15, 1.55);
  for (const y of [15.25, 16.9]) for (const z of [-7.2, -4.4]) win(WALL_X + 0.15, y, z, 1, 1.1);
  for (const y of [15.3, 16.9]) for (const z of [TANK_Z - 2.45, TANK_Z + 2.45]) win(TX - 1.3, y, z, 0.34, 0.34);

  for (const side of [-1, 1])
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) win(WALL_X + 0.6, r * FLOOR + 1.6, side * (18.4 + c * 2.7), 1.05, 1.5);

  const paneTex = [0, 1, 2, 3].map((v) =>
    canvasTex(128, 176, (g) => {
      const grad = g.createLinearGradient(0, 0, 0, 176);
      grad.addColorStop(0, "#fff3d8");
      grad.addColorStop(1, "#c99a66");
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 176);
      g.fillStyle = ["#a4503c", "#46705c", "#8a5a86", "#4b5f8c"][v];
      if (v === 0 || v === 2) {
        for (const s of [0, 1]) {
          g.beginPath();
          g.moveTo(s * 128, 0);
          g.quadraticCurveTo(64 + (s ? 30 : -30), 40, s * 128 + (s ? -26 : 26), 176);
          g.lineTo(s * 128, 176);
          g.fill();
        }
      } else if (v === 1) g.fillRect(0, 0, 128, 58);
      else for (let y = 0; y < 90; y += 14) g.fillRect(0, y, 128, 8);
      g.fillStyle = "#1b1512";
      g.fillRect(60, 0, 8, 176);
      g.fillRect(0, 82, 128, 8);
      g.lineWidth = 10;
      g.strokeStyle = "#1b1512";
      g.strokeRect(0, 0, 128, 176);
    }),
  );
  // three neighbours: one arm up, both arms up, leaning on the sill
  const folk = [0, 1, 2].map((v) =>
    canvasTex(128, 176, (g) => {
      g.fillStyle = g.strokeStyle = "#0a0708";
      const head = v === 2 ? 98 : v === 1 ? 70 : 76;
      g.beginPath();
      g.arc(v === 2 ? 54 : 64, head, v === 2 ? 23 : 26, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(v === 2 ? 4 : 18, 176);
      g.quadraticCurveTo(20, head + 28, 64, head + 28);
      g.quadraticCurveTo(108, head + 28, v === 2 ? 124 : 110, 176);
      g.fill();
      g.lineWidth = 16;
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      if (v === 0) {
        g.moveTo(96, 132);
        g.lineTo(116, 100);
        g.lineTo(108, 48);
      } else if (v === 1) {
        for (const s of [-1, 1]) {
          g.moveTo(64 + s * 30, 116);
          g.lineTo(64 + s * 52, 76);
          g.lineTo(64 + s * 40, 26);
        }
      } else {
        g.moveTo(10, 164);
        g.lineTo(118, 164);
      }
      g.stroke();
    }),
  );
  const halo = canvasTex(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,0.55)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.14)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });

  const N = wins.length;
  const unit = G_(facing(1, 1));
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number) => {
    const m = new THREE.InstancedMesh(geo, M_(mat), count);
    m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v3 = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  const col = new THREE.Color();
  const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
    mesh.setMatrixAt(i, m4.compose(v3.set(x, y, z), q, s3.set(sx, sy, sz)));

  const frames = inst(G_(new THREE.BoxGeometry(1, 1, 1)), new THREE.MeshStandardMaterial({ color: "#57504a", roughness: 0.9 }), N * 2);
  wins.forEach((w, i) => {
    put(frames, i * 2, w.x - 0.02, w.y, w.z, 0.08, w.h + 0.18, w.w + 0.18);
    put(frames, i * 2 + 1, w.x - 0.1, w.y - w.h / 2 - 0.12, w.z, 0.24, 0.1, w.w + 0.34);
  });
  const slotOf: number[] = [];
  const panes = paneTex.map((map, v) => {
    const mine = wins.filter((w) => w.variant === v);
    const mesh = inst(unit, new THREE.MeshBasicMaterial({ map }), Math.max(1, mine.length));
    mesh.count = mine.length;
    mine.forEach((w, k) => {
      slotOf[wins.indexOf(w)] = k;
      put(mesh, k, w.x - 0.075, w.y, w.z, 1, w.h, w.w);
    });
    return mesh;
  });
  const people = folk.map((map) => inst(unit, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide }), N));
  const glows = inst(unit, new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), N);
  for (const p of people) p.renderOrder = 2;
  let roar = 0; // s the block keeps jumping about
  glows.renderOrder = 1;

  function paint(i: number, time: number) {
    const w = wins[i];
    const l = w.level;
    const flick = 1 + 0.03 * Math.sin(time * 9 + i * 7);
    col.setRGB(0.035 + l * 1.15 * flick + w.hot * 2.6, 0.05 + l * 0.74 * flick + w.hot * 2.4, 0.09 + l * 0.34 + w.hot * 1.7);
    panes[w.variant].setColorAt(slotOf[i], col);
    const up = Math.min(1, l * 1.3);
    const small = w.w < 0.5;
    const who = (i * 5 + 1) % 3;
    const hop = roar > 0 ? Math.max(0, Math.sin(time * 11 + i * 2.3)) * 0.16 * Math.min(1, roar) : 0;
    for (let k = 0; k < 3; k++) {
      const h = small || i % 7 === 3 || k !== who ? 0 : w.h * up;
      put(people[k], i, w.x - 0.085, w.y - w.h * 0.5 * (1 - up) + hop, w.z + ((i % 3) - 1) * 0.12, 1, h, w.w * (i % 2 ? 0.85 : -0.85));
    }
    put(glows, i, w.x - 0.13, w.y, w.z, 1, w.h * (2.4 + w.hot * 2.2), Math.max(w.w, 0.9) * (2.6 + w.hot * 2.4));
    glows.setColorAt(i, col.setRGB(l * 0.3 + w.hot * 0.9, l * 0.17 + w.hot * 0.75, l * 0.07 + w.hot * 0.4));
  }

  // ---- ground ----
  {
    const X0 = -20;
    const W = WALL_X - X0;
    const D = 44;
    const P = 48;
    const tex = canvasTex(Math.round(D * P), Math.round(W * P), (g) => {
      // canvas right = +z, canvas up = +x
      const X = (z: number) => (z + D / 2) * P;
      const Y = (x: number) => (WALL_X - x) * P;
      g.fillStyle = "#2b2d33";
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      for (let i = 0; i < 26000; i++) {
        const l = 10 + rnd() * 22;
        g.fillStyle = `hsl(220 6% ${l}%)`;
        g.fillRect(rnd() * g.canvas.width, rnd() * g.canvas.height, 1 + rnd() * 3, 1 + rnd() * 3);
      }
      g.strokeStyle = "rgba(216,208,190,0.55)";
      g.lineWidth = 0.07 * P;
      const rimX = 12.75;
      g.strokeRect(X(-2.45), Y(14.33), 4.9 * P, 5.8 * P);
      g.beginPath();
      g.arc(X(0), Y(14.33 - 5.8), 1.8 * P, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(X(0), Y(rimX), 6.75 * P, -0.08, Math.PI + 0.08);
      g.stroke();
      g.strokeRect(X(-7.6), Y(14.33), 15.2 * P, 14.33 * P);
    });
    const ground = new THREE.Mesh(G_(new THREE.PlaneGeometry(D, W).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2)), std("#c4c4cc", { map: tex }));
    ground.position.set(X0 + W / 2, 0, 0);
    ground.receiveShadow = true;
    root.add(ground);
  }

  // ---- the one lamp ----
  {
    const z = -8.6;
    add(new THREE.CylinderGeometry(0.07, 0.1, 6, 10), std("#2a2d33"), 14.9, 3, z);
    add(new THREE.BoxGeometry(0.9, 0.08, 0.08), std("#2a2d33"), 14.5, 6, z);
    add(new THREE.SphereGeometry(0.2, 16, 10), M_(new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.4, 2.2) })), 14.1, 5.85, z);
    const lamp = new THREE.PointLight("#ffb461", 90, 24, 2);
    lamp.position.set(13.9, 5.6, z);
    root.add(lamp);
  }

  // ---- sky and city ----
  {
    const sky = new THREE.SphereGeometry(300, 32, 24);
    const pos = sky.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const zenith = new THREE.Color("#05070f");
    const mid = new THREE.Color("#16213f");
    const low = new THREE.Color("#6a3a4c");
    for (let i = 0; i < pos.count; i++) {
      const e = Math.max(0, pos.getY(i) / 300);
      col.copy(low).lerp(mid, Math.min(1, e / 0.14));
      col.lerp(zenith, Math.min(1, Math.max(0, (e - 0.14) / 0.55)));
      colors.set([col.r, col.g, col.b], i * 3);
    }
    sky.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    add(sky, M_(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false })), 0, 0, 0).renderOrder = -1;
    const stars = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = rnd() * Math.PI * 2;
      const e = 0.12 + rnd() * 1.3;
      stars.set([Math.cos(a) * Math.cos(e) * 280, Math.sin(e) * 280, Math.sin(a) * Math.cos(e) * 280], i * 3);
    }
    const sg = G_(new THREE.BufferGeometry());
    sg.setAttribute("position", new THREE.BufferAttribute(stars, 3));
    root.add(new THREE.Points(sg, M_(new THREE.PointsMaterial({ color: "#aab8e8", size: 1.6, sizeAttenuation: false }))));
    add(new THREE.CircleGeometry(7, 40).rotateY(-Math.PI / 2), M_(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.85, 1.6) })), 250, 62, -70);

    const lights = canvasTex(256, 256, (g) => {
      g.fillStyle = "#0b0f1d";
      g.fillRect(0, 0, 256, 256);
      for (let y = 8; y < 256; y += 21)
        for (let x = 6; x < 256; x += 18) {
          const r = rnd();
          g.fillStyle = r > 0.86 ? "#ffcf7d" : r > 0.83 ? "#9fd4ff" : "#121829";
          g.fillRect(x, y, 8, 11);
        }
    });
    lights.wrapS = lights.wrapT = THREE.RepeatWrapping;
    const blocks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 260; i++) {
      const x = 27 + rnd() * 140;
      const z = (rnd() - 0.5) * 260;
      const w = 4 + rnd() * 9;
      const h = x > 80 && rnd() < 0.3 ? 17 + rnd() * 24 : 4 + rnd() * 9;
      const g = new THREE.BoxGeometry(w, h, w);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const u0 = rnd();
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * w) / 17 + u0, (uv.getY(k) * h) / 17);
      const near = Math.max(0.22, 1 - (x - 27) / 130);
      const tint = new Float32Array(uv.count * 3);
      for (let k = 0; k < uv.count; k++) tint.set([near * near, near * near, near * 0.9 + 0.1], k * 3);
      g.setAttribute("color", new THREE.BufferAttribute(tint, 3));
      blocks.push(g.translate(x, h / 2, z));
    }
    const merged = mergeGeometries(blocks);
    for (const b of blocks) b.dispose();
    add(merged, M_(new THREE.MeshBasicMaterial({ map: lights, color: new THREE.Color(1.5, 1.5, 1.7), vertexColors: true })), 0, 0, 0);
  }

  // ---- chalk ----
  const PX = 128;
  const CW = 3.4;
  const CH = 3.8;
  const FEET = 0.45; // metres of board under the feet
  /** Figure as strokes in metres from between the feet: polylines, a head and a ball. */
  function chalk(g: G, color: string, lines: [number, number][][], head: [number, number], ball: [number, number]) {
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    // drawn a quarter larger than life, so the pose reads from the court
    const X = (u: number) => g.canvas.width / 2 + u * PX * 1.25;
    const Y = (v: number) => g.canvas.height - (v * 1.25 + FEET) * PX;
    g.strokeStyle = color;
    g.lineCap = g.lineJoin = "round";
    for (let pass = 0; pass < 6; pass++) {
      g.lineWidth = pass === 0 ? 12 : 3;
      g.globalAlpha = 0.75;
      const j = () => (rnd() - 0.5) * (pass === 0 ? 3 : 13);
      for (const l of lines) {
        g.beginPath();
        l.forEach(([u, v], i) => (i ? g.lineTo(X(u) + j(), Y(v) + j()) : g.moveTo(X(u) + j(), Y(v) + j())));
        g.stroke();
      }
      const bx = X(ball[0]) + j() / 2;
      const by = Y(ball[1]) + j() / 2;
      const r = 0.17 * PX;
      g.beginPath();
      g.arc(bx, by, r, 0, Math.PI * 2);
      g.moveTo(bx - r, by);
      g.lineTo(bx + r, by);
      g.moveTo(bx, by - r);
      g.quadraticCurveTo(bx + r * 0.9, by, bx, by + r);
      g.stroke();
      g.beginPath();
      g.arc(X(head[0]) + j() / 2, Y(head[1]) + j() / 2, 0.18 * PX, 0, Math.PI * 2);
      g.stroke();
    }
    // the height, scored under the feet
    g.globalAlpha = 0.8;
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(X(-1.1), Y(0));
    g.lineTo(X(1.1), Y(0));
    g.stroke();
    g.globalAlpha = 1;
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 5200; i++) g.fillRect(rnd() * g.canvas.width, rnd() * g.canvas.height, 3, 3);
    g.globalCompositeOperation = "source-over";
  }
  function board(x: number) {
    const tex = canvasTex(CW * PX, Math.round(CH * PX), () => {});
    const mesh = new THREE.Mesh(G_(facing(CW, CH)), M_(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })));
    mesh.position.x = x;
    mesh.renderOrder = 3;
    root.add(mesh);
    return { mesh, tex, g: (tex.image as HTMLCanvasElement).getContext("2d")! };
  }
  const theirs = board(FACE);
  theirs.mesh.position.set(FACE, CHALK_Y + CH / 2 - FEET, TANK_Z + 0.9);
  chalk(
    theirs.g,
    "#ff8fc4",
    [
      [[0, 1.66], [-0.06, 1.34], [-0.12, 0.98]],
      [[-0.3, 1.62], [0, 1.68], [0.28, 1.68]],
      [[-0.28, 0.96], [0.06, 0.98]],
      [[-0.3, 1.62], [-0.68, 1.4], [-1.04, 1.62]],
      [[0.28, 1.68], [0.66, 2.02], [0.36, 2.42]],
      [[-0.28, 0.96], [-0.62, 0.6], [-0.5, 0.04]],
      [[0.06, 0.98], [0.46, 0.6], [0.9, 0.34]],
    ],
    [0.03, 1.9],
    [0.24, 2.62],
  );
  const yours = board(WALL_X - 0.16);
  yours.mesh.visible = false;
  let beaten = false;

  // the ground chalk
  const holdTex = canvasTex(512, 192, () => {});
  const holdMesh = new THREE.Mesh(
    G_(new THREE.PlaneGeometry(2.6, 0.98).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2)),
    M_(new THREE.MeshBasicMaterial({ map: holdTex, transparent: true, depthWrite: false })),
  );
  root.add(holdMesh);
  let holdText = "";

  let time = 0;
  function update(dt: number, t: number) {
    time = t;
    for (let i = 0; i < N; i++) {
      const w = wins[i];
      if (w.off > 0 && (w.off -= dt) <= 0) w.lit = 0;
      w.level += (w.lit - w.level) * Math.min(1, dt * (w.lit > w.level ? 22 : 2.2));
      w.hot *= Math.exp(-dt * 2.4);
      paint(i, time);
    }
    for (const p of panes) if (p.instanceColor) p.instanceColor.needsUpdate = true;
    for (const p of people) p.instanceMatrix.needsUpdate = true;
    roar = Math.max(0, roar - dt);
    glows.instanceMatrix.needsUpdate = true;
    glows.instanceColor!.needsUpdate = true;
  }

  /** The unlit window closest to height y, on one side of z and not hidden behind him. */
  function beside(y: number, z: number, side: number, reach: number): Win | null {
    let best: Win | null = null;
    let bd = 1e9;
    for (const w of wins) {
      const dz = (w.z - z) * side;
      if (dz < 1.1 || w.lit > 0) continue;
      const d = Math.abs(w.y - y) * 3 + Math.abs(dz - reach);
      if (d < bd) {
        bd = d;
        best = w;
      }
    }
    return best;
  }
  const lightUp = (w: Win | null, hot: number) => {
    if (!w) return;
    w.lit = 1;
    w.hot = hot;
    w.off = -1;
  };

  // ---- behind him ----
  const soft = canvasTex(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(2,4,10,0.82)");
    grad.addColorStop(0.5, "rgba(2,4,10,0.6)");
    grad.addColorStop(1, "rgba(2,4,10,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
  // a corona with uneven rays, dark in the middle so his white kit stays on black
  const burstTex = canvasTex(512, 512, (g) => {
    const ring = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    ring.addColorStop(0.16, "rgba(255,255,255,0)");
    ring.addColorStop(0.36, "rgba(255,255,255,0.85)");
    ring.addColorStop(0.55, "rgba(255,255,255,0.22)");
    ring.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = ring;
    g.fillRect(0, 0, 512, 512);
    const ray = g.createRadialGradient(256, 256, 70, 256, 256, 256);
    ray.addColorStop(0, "rgba(255,255,255,0.9)");
    ray.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = ray;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
      const len = i % 2 ? 170 + rnd() * 40 : 236 + rnd() * 20;
      g.beginPath();
      g.moveTo(256 + Math.cos(a - 0.05) * 70, 256 + Math.sin(a - 0.05) * 70);
      g.lineTo(256 + Math.cos(a) * len, 256 + Math.sin(a) * len);
      g.lineTo(256 + Math.cos(a + 0.05) * 70, 256 + Math.sin(a + 0.05) * 70);
      g.fill();
    }
  });
  const sprite = (map: THREE.Texture, add: boolean, order: number) => {
    const s = new THREE.Sprite(M_(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })));
    s.renderOrder = order;
    s.material.opacity = 0;
    root.add(s);
    return s;
  };
  const shade = sprite(soft, false, 3);
  const corona = sprite(burstTex, true, 4);
  const spark = sprite(halo, true, 5);
  const GOLD = new THREE.Color(1.5, 1.05, 0.4);
  const RED = new THREE.Color(1.6, 0.14, 0.05);
  const away = new THREE.Vector3();

  update(0, 0);
  return {
    update,
    behind(eye, chest, ball, dim, cue, late) {
      away.subVectors(chest, eye).normalize();
      shade.position.copy(chest).addScaledVector(away, 0.7);
      shade.scale.setScalar(5.2);
      shade.material.opacity = dim;
      corona.position.copy(chest).addScaledVector(away, 0.6);
      corona.scale.setScalar(5.6 * (0.55 + 0.45 * Math.max(1, cue)));
      corona.material.opacity = Math.min(1, cue);
      corona.material.color.lerpColors(GOLD, RED, late);
      spark.position.copy(ball).addScaledVector(away, 0.25);
      spark.scale.setScalar(2.1 * Math.max(1, cue));
      spark.material.opacity = Math.min(1, cue);
      spark.material.color.copy(corona.material.color).multiplyScalar(2);
    },
    knock(y, z, n) {
      lightUp(beside(y, z, n % 2 ? 1 : -1, 1.8 + (n % 3) * 1.3), 0.12);
    },
    top(y, z) {
      // eyes on the player or anywhere else: the whole wall jumps
      for (const w of wins) if (w.lit > 0) w.hot = 0.75;
      for (const side of [-1, 1]) {
        lightUp(beside(y, z, side, 1.8), 1);
        lightUp(beside(y, z, side, 4), 0.8);
      }
    },
    cheer(strength) {
      roar = Math.max(roar, strength * 3);
      for (const w of wins) {
        // the column behind the rim stays black, so he and the hoop stand out against the roar
        if (Math.abs(w.z) < 2.6 && w.y < 6) {
          w.lit = w.hot = 0;
          w.level *= 0.15;
          continue;
        }
        if (w.lit > 0) w.hot = Math.max(w.hot, 0.35 * strength);
        else if (rnd() < strength * 0.75) lightUp(w, 0);
        if (w.lit > 0) w.off = 1.5 + rnd() * 3.5;
      }
    },
    dark() {
      for (const w of wins) {
        w.lit = w.level = w.hot = 0;
        w.off = -1;
      }
    },
    fade() {
      roar = 0;
      for (const w of wins) {
        w.lit = w.hot = 0;
        w.level *= 0.4;
        w.off = -1;
      }
    },
    mark(joint, feet, ball) {
      const t = new THREE.Vector3();
      // drawn half side-on, so the cocked arm and the bent legs both show
      const at = (p: THREE.Vector3): [number, number] => [(p.z - feet.z) * 1.15 + (p.x - feet.x) * 0.9, p.y - feet.y];
      const chain = (...bones: number[]) => bones.map((b) => at(joint(b, t)));
      chalk(
        yours.g,
        "#9fdcff",
        [
          chain(B.neck, B.chest, B.hips),
          chain(B.armL, B.neck, B.armR),
          chain(B.thighL, B.hips, B.thighR),
          chain(B.armL, B.foreL, B.handL),
          chain(B.armR, B.foreR, B.handR),
          chain(B.thighL, B.shinL, B.footL),
          chain(B.thighR, B.shinR, B.footR),
        ],
        at(joint(B.head, t).setY(t.y + 0.1)),
        at(ball),
      );
      yours.tex.needsUpdate = true;
      const high = feet.y > ROOF_Y - 1;
      yours.mesh.position.set(high ? FACE - 0.02 : WALL_X - 0.16, feet.y + CH / 2 - FEET, high ? (beaten ? TANK_Z + 0.9 : TANK_Z - 1.2) : feet.z);
      yours.mesh.visible = true;
    },
    wipe() {
      beaten = true;
      theirs.mesh.visible = false;
      if (yours.mesh.visible) yours.mesh.position.z = TANK_Z + 0.9;
    },
    hold(text, x, z) {
      holdMesh.position.set(x, 0.012, z);
      if (text === holdText) return;
      holdText = text;
      const g = (holdTex.image as HTMLCanvasElement).getContext("2d")!;
      g.clearRect(0, 0, 512, 192);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = "900 130px 'Comic Sans MS', 'Segoe Print', cursive";
      g.fillStyle = g.strokeStyle = "rgba(235,235,225,0.9)";
      g.fillText(text, 256, 100);
      g.lineWidth = 2;
      for (let i = 0; i < 4; i++) g.strokeText(text, 256 + (rnd() - 0.5) * 8, 100 + (rnd() - 0.5) * 8);
      holdTex.needsUpdate = true;
    },
    dispose() {
      scene.remove(root);
      for (const x of geos) x.dispose();
      for (const x of mats) x.dispose();
      for (const x of texs) x.dispose();
      root.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
    },
  };
}
