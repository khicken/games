// Canvas textures for world-trees.ts (no image files).
//   atlas:    8 cells of leaf clusters, twig sprays, needle boughs and bark that the near trees' cards cut from.
//   impostor: a side view and a top view of each tree variant, drawn from the variant's own cards and limbs.
// Both store R = shade (200 = neutral), G = leaf mask (0 bark .. 255 leaf), A = coverage; the shader colors them.

import * as THREE from "three";
import { rng } from "./world-geom";

type Ctx = CanvasRenderingContext2D;
export type Cell = "leafA" | "leafB" | "leafFine" | "twigA" | "twigB" | "spruce" | "pine" | "bark";
const CELLS: Cell[] = ["leafA", "leafB", "leafFine", "bark", "twigA", "twigB", "spruce", "pine"];
const C = 256, COLS = 4, AW = C * COLS, AH = C * 2;

export interface CardSpec { c: THREE.Vector3; r: THREE.Vector3; u: THREE.Vector3; cell: Cell; shade: number; leaf?: boolean }
export interface TubeSpec { pts: THREE.Vector3[]; rad: number[] }

const cellXY = (k: Cell): [number, number] => {
  const i = CELLS.indexOf(k);
  return [(i % COLS) * C, Math.floor(i / COLS) * C];
};

/** Atlas rectangle of a cell: [u left, v top, u right, v bottom], inset so mips do not bleed. */
export function cellUV(k: Cell): [number, number, number, number] {
  const [x, y] = cellXY(k), g = 3;
  return [(x + g) / AW, (y + g) / AH, (x + C - g) / AW, (y + C - g) / AH];
}

const ink = (shade: number, leaf: boolean) => `rgb(${Math.max(0, Math.min(255, shade * 200)) | 0},${leaf ? 255 : 0},0)`;

// A cluster of pointed leaves around short twigs, sparser toward the edge so overlapping cards make a ragged crown.
function leafCluster(g: Ctx, r: () => number, count: number, size: number, round: number) {
  const stems: [number, number][] = [];
  g.lineCap = "round";
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2, L = 45 + r() * 55;
    const x = 128 + Math.cos(a) * L, y = 128 + Math.sin(a) * L;
    g.strokeStyle = ink(0.8, false);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(128, 128);
    g.quadraticCurveTo(128 + Math.cos(a + 0.4) * L * 0.5, 128 + Math.sin(a + 0.4) * L * 0.5, x, y);
    g.stroke();
    for (let t = 0.3; t <= 1; t += 0.23) stems.push([128 + (x - 128) * t, 128 + (y - 128) * t]);
  }
  for (let i = 0; i < count; i++) {
    const [sx, sy] = stems[(r() * stems.length) | 0];
    const x = sx + (r() - 0.5) * 44, y = sy + (r() - 0.5) * 44;
    if (Math.hypot(x - 128, y - 128) > 112) continue;
    const L = size * (0.7 + r() * 0.6), W = L * round;
    const late = i / count; // later leaves lie on top: brighter
    g.save();
    g.translate(x, y);
    g.rotate(r() * Math.PI * 2);
    g.fillStyle = ink(0.52 + late * 0.42 + (r() - 0.5) * 0.42 - (y - 128) * 0.0012, true);
    g.beginPath();
    g.moveTo(0, -L / 2);
    g.bezierCurveTo(W * 0.75, -L * 0.2, W * 0.5, L * 0.35, 0, L / 2);
    g.bezierCurveTo(-W * 0.5, L * 0.35, -W * 0.75, -L * 0.2, 0, -L / 2);
    g.fill();
    g.restore();
  }
}

// Honeylocust: feathery compound leaves, rows of tiny leaflets that let light through.
function fineLeaves(g: Ctx, r: () => number) {
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2, d = r() * 72, L = 40 + r() * 26;
    g.save();
    g.translate(128 + Math.cos(a) * d * 0.9, 128 + Math.sin(a) * d * 0.9);
    g.rotate(a + (r() - 0.5) * 1.8);
    const sh = 0.72 + (i / 34) * 0.3 + (r() - 0.5) * 0.12;
    g.strokeStyle = ink(sh * 0.85, true);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(L, 0);
    g.stroke();
    g.fillStyle = ink(sh, true);
    for (let x = 4; x < L; x += 5)
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(x, s * 5, 5.5, 2.3, s * 1.1, 0, 7);
        g.fill();
      }
    g.restore();
  }
}

// Bare twig spray rooted at the bottom middle.
function twigs(g: Ctx, r: () => number) {
  g.lineCap = "round";
  const grow = (x: number, y: number, a: number, L: number, w: number, depth: number) => {
    const n = 4;
    let px = x, py = y, aa = a;
    for (let i = 0; i < n; i++) {
      aa += (r() - 0.5) * 0.28 - Math.sin(aa) * 0.04;
      const nx = px + Math.sin(aa) * (L / n), ny = py - Math.cos(aa) * (L / n);
      if (nx < 5 || nx > 251 || ny < 5) return;
      g.strokeStyle = ink(0.8 + r() * 0.2, false);
      g.lineWidth = Math.max(1.15, w * (1 - (i / n) * 0.45));
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(nx, ny);
      g.stroke();
      px = nx;
      py = ny;
      if (depth > 0 && (i > 0 || depth < 3)) grow(px, py, aa + (i % 2 ? 1 : -1) * (0.42 + r() * 0.4), L * (0.5 + r() * 0.18), w * 0.62, depth - 1);
    }
  };
  grow(128, 253, (r() - 0.5) * 0.15, 205, 5.5, 3);
  grow(128, 253, -0.45 - r() * 0.2, 150, 3.6, 2);
  grow(128, 253, 0.45 + r() * 0.2, 150, 3.6, 2);
}

// Spruce bough: a spine with side shoots, all brushed with short needles.
function spruceBough(g: Ctx, r: () => number) {
  const shoot = (x: number, y: number, a: number, L: number, sh: number) => {
    const dx = Math.sin(a), dy = -Math.cos(a);
    g.strokeStyle = ink(sh * 0.7, true);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + dx * L, y + dy * L);
    g.stroke();
    g.lineWidth = 1.7;
    for (let t = 0; t < L; t += 1.9)
      for (const s of [-1, 1]) {
        const na = a + s * (0.6 + r() * 0.5), nl = 8 + r() * 6;
        g.strokeStyle = ink(sh * (0.75 + r() * 0.45), true);
        g.beginPath();
        g.moveTo(x + dx * t, y + dy * t);
        g.lineTo(x + dx * t + Math.sin(na) * nl, y + dy * t - Math.cos(na) * nl);
        g.stroke();
      }
  };
  shoot(128, 252, 0, 225, 0.95);
  for (let i = 0; i < 9; i++) {
    const t = i / 9, y = 240 - t * 190;
    // uneven shoots with gaps between them, so a bough has fingers instead of a leaf outline
    for (const s of [-1, 1]) shoot(128, y + (r() - 0.5) * 12, s * (0.75 - t * 0.2 + (r() - 0.5) * 0.3), 112 * (1 - t * 0.7) * (0.55 + r() * 0.55), 0.75 + r() * 0.4);
  }
}

// Pine: bursts of long needles.
function pineTuft(g: Ctx, r: () => number) {
  for (let i = 0; i < 12; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 76, x = 128 + Math.cos(a) * d, y = 135 + Math.sin(a) * d * 0.8;
    g.lineWidth = 1.8;
    for (let k = 0; k < 38; k++) {
      const na = r() * Math.PI * 2, L = 22 + r() * 22;
      g.strokeStyle = ink(0.55 + (i / 12) * 0.35 + r() * 0.3 - Math.sin(na) * 0.12, true);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(na) * L, y + Math.sin(na) * L * 0.9);
      g.stroke();
    }
  }
}

function barkCell(g: Ctx, r: () => number) {
  g.fillStyle = ink(0.95, false);
  g.fillRect(0, 0, C, C);
  for (let i = 0; i < 260; i++) {
    const x = r() * C, w = 3 + r() * 5, h = 30 + r() * 80, y = r() * C - 30;
    g.fillStyle = ink(r() < 0.5 ? 0.62 + r() * 0.2 : 1.02 + r() * 0.2, false);
    g.globalAlpha = 0.5;
    g.fillRect(x, y, w, h);
  }
  g.globalAlpha = 1;
}

function drawAtlas(): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = AW;
  cv.height = AH;
  const g = cv.getContext("2d", { willReadFrequently: true })!;
  const r = rng(90210);
  const paint: Record<Cell, () => void> = {
    leafA: () => leafCluster(g, r, 300, 17, 0.62),
    leafB: () => leafCluster(g, r, 230, 20, 0.52),
    leafFine: () => fineLeaves(g, r),
    bark: () => barkCell(g, r),
    twigA: () => twigs(g, r),
    twigB: () => twigs(g, r),
    spruce: () => spruceBough(g, r),
    pine: () => pineTuft(g, r),
  };
  for (const k of CELLS) {
    const [x, y] = cellXY(k);
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.rect(0, 0, C, C);
    g.clip();
    paint[k]();
    g.restore();
  }
  return cv;
}

// Straight-alpha data texture from a canvas: empty texels get a neutral shade and their neighbourhood's leaf mask
// (`leafAt`), so filtering and mips never pull a dark fringe in from the empty parts.
function toTexture(cv: HTMLCanvasElement, leafAt: (x: number, y: number) => boolean): THREE.DataTexture {
  const w = cv.width, h = cv.height;
  const d = cv.getContext("2d")!.getImageData(0, 0, w, h).data;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4)
      if (d[i + 3] < 24) {
        d[i] = 165;
        d[i + 1] = leafAt(x, y) ? 255 : 0;
      }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer as ArrayBuffer), w, h, THREE.RGBAFormat);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

let atlasCv: HTMLCanvasElement | null = null;
const isLeafCell = (x: number, y: number) => {
  const k = CELLS[Math.floor(y / C) * COLS + Math.floor(x / C)];
  return k !== "bark" && k !== "twigA" && k !== "twigB";
};

export function atlasTexture(): THREE.DataTexture {
  atlasCv ??= drawAtlas();
  return toTexture(atlasCv, isLeafCell);
}

// Impostor sheet: up to 32 pictures. Side views 8 across, then top views 16 across in the strip below.
const SC = 256, TC = 128, IW = 2048;
export const IMP = {
  H: 10.6, // meters a side view covers, from the ground up
  cols: 8,
  su: SC / IW,
  tu: TC / IW,
};

/** Half width (m, at reference scale) of a crown of cards. */
export function cardHalfWidth(cards: CardSpec[]): number {
  let w = 1;
  for (const c of cards) w = Math.max(w, Math.abs(c.c.x) + Math.abs(c.r.x) + Math.abs(c.u.x), Math.abs(c.c.z) + Math.abs(c.r.z) + Math.abs(c.u.z));
  return w * 0.97;
}

/**
 * Draws every picture. userData: hw[i], the half width (m, at reference scale) picture i covers; sv, tv, top, where the
 * cells are on the sheet (it grows with the number of pictures).
 */
export function impostorTexture(vs: { cards: CardSpec[]; tubes: TubeSpec[]; hw?: number }[]): THREE.DataTexture {
  atlasCv ??= drawAtlas();
  const TY = Math.ceil(vs.length / IMP.cols) * SC, IH = TY + Math.ceil(vs.length / 16) * TC;
  // brightness copies of the atlas, picked per card
  const src = atlasCv.getContext("2d")!.getImageData(0, 0, AW, AH);
  const SH = [0.55, 0.75, 0.95, 1.1];
  const copies = SH.map((k) => {
    const cv = document.createElement("canvas");
    cv.width = AW;
    cv.height = AH;
    const im = new ImageData(new Uint8ClampedArray(src.data), AW, AH);
    for (let i = 0; i < im.data.length; i += 4) im.data[i] = Math.min(255, im.data[i] * k);
    cv.getContext("2d")!.putImageData(im, 0, 0);
    return cv;
  });
  const out = document.createElement("canvas");
  out.width = IW;
  out.height = IH;
  const g = out.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  const hw: number[] = [], leafy: boolean[] = [];
  vs.forEach((v, i) => {
    const w = v.hw ?? cardHalfWidth(v.cards);
    hw.push(w);
    leafy.push(v.cards.some((c) => c.cell !== "twigA" && c.cell !== "twigB"));
    for (const top of [false, true]) {
      const S = top ? TC : SC;
      const ox = top ? (i % 16) * TC : (i % IMP.cols) * SC, oy = top ? TY + Math.floor(i / 16) * TC : Math.floor(i / IMP.cols) * SC;
      const kx = (S / 2 - 1) / w, ky = top ? -kx : (S - 2) / IMP.H;
      // screen = origin + (x * kx, -b * ky), b = y (side) or z (top, so +z is down the cell like the level card's uv)
      const cx = ox + S / 2, cy = top ? oy + S / 2 : oy + S - 1;
      const B = (p: THREE.Vector3) => (top ? p.z : p.y), Dp = (p: THREE.Vector3) => (top ? p.y : p.z);
      g.save();
      g.beginPath();
      g.rect(ox + 1, oy + 1, S - 2, S - 2);
      g.clip();
      g.lineCap = "round";
      for (const t of v.tubes)
        for (let k = 0; k + 1 < t.pts.length; k++) {
          g.strokeStyle = ink(top ? 0.8 : 0.82 + Dp(t.pts[k]) * 0.03, false);
          g.lineWidth = Math.max(0.9, (t.rad[k] + t.rad[k + 1]) * kx * 0.95);
          g.beginPath();
          g.moveTo(cx + t.pts[k].x * kx, cy - B(t.pts[k]) * ky);
          g.lineTo(cx + t.pts[k + 1].x * kx, cy - B(t.pts[k + 1]) * ky);
          g.stroke();
        }
      for (const c of v.cards.slice().sort((a, b) => Dp(a.c) - Dp(b.c))) {
        const sh = c.shade + (top ? 0 : Dp(c.c) * 0.02);
        let best = 0;
        SH.forEach((k, j) => {
          if (Math.abs(k - sh) < Math.abs(SH[best] - sh)) best = j;
        });
        const [sx, sy] = cellXY(c.cell), h = C / 2;
        const rx = c.r.x * kx, ry = -B(c.r) * ky, ux = c.u.x * kx, uy = -B(c.u) * ky;
        g.setTransform(rx / h, ry / h, -ux / h, -uy / h, cx + c.c.x * kx - rx + ux, cy - B(c.c) * ky - ry + uy);
        // bare twigs stay see-through, or a distant row of winter trees turns into a solid brown hedge
        g.globalAlpha = c.cell === "twigA" || c.cell === "twigB" ? 0.65 : 1;
        g.drawImage(copies[best], sx, sy, C, C, 0, 0, C, C);
      }
      g.restore();
    }
  });
  const t = toTexture(out, (x, y) => leafy[y < TY ? Math.floor(y / SC) * 8 + Math.floor(x / SC) : Math.floor((y - TY) / TC) * 16 + Math.floor(x / TC)] ?? false);
  Object.assign(t.userData, { hw, sv: SC / IH, tv: TC / IH, top: TY / IH });
  return t;
}
