import * as THREE from "three";
import { canvasTex, type Kit, type Mat } from "./sr-kit";
import type { SrPart } from "./sr";

export type Bulb = { x: number; y: number; z: number; color: string; size: number; phase: number };
// spin turns the head. away: speed over the ground. up: start speed. group 1 runs only in the crisis.
export type Jet = { x: number; y: number; z: number; away: number; up: number; n: number; spin: number; group: 0 | 1; arc: number; dir: number };
export type Ctx = { k: Kit; high: boolean; bulbs: Bulb[]; jets: Jet[]; sign: ReturnType<typeof createSigns>["put"] };

const WOOD = "#a9713f", DARK = "#4a3a36", CREAM = "#f0e0c2", WHITE = "#f7f1e4", LEAF = ["#5f8f3e", "#77a045", "#8a9a3a"];

// All sign text goes in one texture.
export function createSigns(k: Kit) {
  const items: { text: string; bg: string; fg: string }[] = [];
  return {
    put(text: string, bg: string, fg: string, x: number, y: number, z: number, w: number, h: number, rx = -0.25, ry = 0) {
      const i = items.length;
      items.push({ text, bg, fg });
      const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, a = 0.004;
      for (let n = 0; n < 4; n++) uv.setXY(n, ((i % 2) + a + uv.getX(n) * (1 - 2 * a)) / 2, 1 - (((i / 2) | 0) + a + (1 - uv.getY(n)) * (1 - 2 * a)) / 12);
      k.add("sign", g, "#ffffff", x, y, z, { rx, ry });
    },
    texture() {
      if (items.length > 24) throw new Error("sr: too many signs");
      return canvasTex(1024, 1536, (g) => {
        items.forEach((s, i) => {
          const x = (i % 2) * 512, y = ((i / 2) | 0) * 128;
          g.fillStyle = s.bg;
          g.fillRect(x, y, 512, 128);
          g.strokeStyle = s.fg;
          g.lineWidth = 5;
          g.strokeRect(x + 9, y + 9, 494, 110);
          g.fillStyle = s.fg;
          g.textAlign = "center";
          g.textBaseline = "middle";
          let f = 84;
          do g.font = `900 ${(f -= 2)}px "Trebuchet MS", "Avenir Next", sans-serif`; while (g.measureText(s.text).width > 460);
          g.fillText(s.text, x + 256, y + 68);
        });
      }, false);
    },
  };
}

const flower = (c: Ctx, x: number, y: number, z: number, color: string, s = 0.09) => c.k.ball("paint", color, x, y, z, s, s * 0.7, s, 5);

function bush(c: Ctx, x: number, y: number, z: number, r: number, color: string) {
  c.k.lump("leaf", color, x, y, z, r, r * 0.8, r, 1, 0.2);
}

export function treeAt(c: Ctx, x: number, z: number, s: number, v: number, y0 = 0) {
  const { k } = c, r = k.rnd;
  const tone = [["#6f9a3f", "#8bb04c"], ["#c98a2c", "#e0a63c"], ["#4f8447", "#6a9c4b"]][v % 3];
  k.cyl("wood", "#7a5234", x, y0, z, 0.16 * s, 0.1 * s, 1.7 * s, 7);
  const n = c.high ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 6.28 + r(), q = i === 0 ? 0 : 0.55 * s;
    k.lump("leaf", tone[i % 2], x + Math.cos(t) * q, y0 + (2.1 + (i === 0 ? 0.55 : r() * 0.4)) * s, z + Math.sin(t) * q * 0.7, 0.72 * s, 0.6 * s, 0.68 * s, c.high ? 2 : 1, 0.12);
  }
}

function bird(c: Ctx, x: number, y: number, z: number, body: string, ry: number) {
  // A crow for the scarecrow. It is not a player bird: 0.25 m.
  c.k.at(x, y, z, ry, () => {
    c.k.ball("paint", body, 0, 0.12, 0, 0.1, 0.1, 0.15, 7);
    c.k.ball("paint", body, 0, 0.25, 0.1, 0.07, 0.07, 0.07, 7);
    c.k.cyl("paint", "#e8a02c", 0, 0.24, 0.16, 0.03, 0.005, 0.1, 5, { rx: Math.PI / 2 });
  });
}

const WALLS = [
  { body: "#33558a", cap: "#f1b93e" }, // gym
  { body: "#3f7d62", cap: "#f3e3bd" }, // library
  { body: "#d9e2e2", cap: "#5e8fa8" }, // office
  { body: "#e8c9a0", cap: "#ffffff" }, // garage
  { body: "#d987a0", cap: "#fff2e2" }, // boba
];


type Draw = (c: Ctx, p: SrPart, x: number, z: number, w: number, d: number) => void;
export const DRAW: Partial<Record<SrPart["k"], Draw>> = {
  hedge(c, p, x, z, w, d) {
    const { k } = c, r = k.rnd, h = 1.18;
    k.box("leaf", "#4f7a35", x, 0.02, z, w, h, d, { edge: 0.16 });
    k.box("wood", "#8c6239", x, 0, z, w + 0.06, 0.14, d + 0.06);
    // Clipped felt tufts on the top and the faces.
    const n = Math.round((w + d) * (c.high ? 6.5 : 2.5));
    for (let i = 0; i < n; i++) {
      const top = r() < 0.55, tx = p.x0 + 0.12 + r() * (w - 0.24), tz = p.z0 + 0.12 + r() * (d - 0.24);
      const s = 0.13 + r() * 0.13;
      const side = r() < w / (w + d);
      k.lump("leaf", LEAF[(r() * 3) | 0], top ? tx : side ? tx : r() < 0.5 ? p.x0 + 0.06 : p.x1 - 0.06, top ? h : 0.3 + r() * 0.8, top ? tz : side ? p.z1 - 0.05 : tz, s, s * 0.75, s, 0, 0.1);
    }
    for (let i = 0; i < (w + d) * (c.high ? 1.1 : 0.4); i++)
      flower(c, p.x0 + 0.1 + r() * (w - 0.2), h + 0.12, p.z0 + 0.1 + r() * (d - 0.2), ["#fff3d6", "#f08aa0", "#ffd25e"][(p.x0 * 7 & 3) % 3], 0.075);
  },
  wall(c, p, x, z, w, d) {
    const { k } = c, s = WALLS[p.v];
    k.box("paint", s.body, x, 0, z, w, 1.08, d, { edge: 0.03 });
    k.box("paint", s.cap, x, 1.08, z, w + 0.06, 0.1, d + 0.06, { edge: 0.03 });
    k.box("wood", DARK, x, 0, z, w + 0.05, 0.16, d + 0.05, { edge: 0.02 });
  },
  wallN(c, p, x, z, w, d) {
    const { k } = c, s = WALLS[p.v];
    k.box("paint", s.body, x, 0, z, w, 2.6, d, { edge: 0.03 });
    k.box("paint", s.cap, x, 2.6, z, w + 0.1, 0.12, d + 0.1, { edge: 0.03 });
    k.box("wood", DARK, x, 0, z, w + 0.05, 0.18, d + 0.05);
    const f = p.z1 + 0.03;
    if (p.v === 0) {
      k.box("paint", "#f1b93e", x, 1.62, f, w - 0.2, 0.14, 0.04, { edge: 0.01 });
      // Championship pennants.
      for (let i = 0; i < 6; i++) k.cyl("paint", ["#e4572e", "#f7f1e4", "#f1b93e"][i % 3], p.x0 + 4.2 + i * 0.95, 2.44, f + 0.03, 0.28, 0.01, 0.6, 3, { rx: Math.PI, ry: Math.PI / 6 });
      k.box("paint", "#23262f", -13, 1.3, f + 0.08, 1.9, 1.05, 0.16);
      c.sign("88:08", "#17191f", "#ff7a3c", -13, 1.84, f + 0.18, 1.6, 0.6, 0);
    } else if (p.v === 1) {
      // Painted book spines along the back wall.
      for (let i = 0; i < 3; i++) {
        const bx = p.x0 + 2.2 + i * 2.55;
        k.box("wood", WOOD, bx, 0.9, f + 0.06, 1.9, 1.3, 0.16);
        for (let j = 0; j < 2; j++) books(c, bx, 0.98 + j * 0.6, f + 0.16, 1.7, 0.46, 0.08);
      }
      k.cyl("paint", WHITE, 11.9, 1.75, f + 0.02, 0.5, 0.5, 0.1, 24, { rx: Math.PI / 2 });
      k.box("paint", DARK, 11.9, 1.75, f + 0.14, 0.05, 0.34, 0.03, { rz: 0.5 });
      k.box("paint", "#c8432f", 11.9, 1.75, f + 0.15, 0.05, 0.26, 0.03, { rz: -1.7 });
      k.ring("wood", WOOD, 11.9, 1.75, f + 0.1, 0.52, 0.06, {}, 24);
    } else {
      // Office windows with warm light, and the one real name.
      for (let i = 0; i < 8; i++) {
        if (i === 3 || i === 4) continue;
        k.box("paint", "#5e8fa8", p.x0 + 1.2 + i * 1.8, 0.7, f, 1.4, 1.5, 0.06);
        k.box("paint", "#a9d3dc", p.x0 + 1.2 + i * 1.8, 0.78, f + 0.03, 1.24, 1.34, 0.05, { edge: 0.01 });
        k.box("paint", "#e8f4f0", p.x0 + 1 + i * 1.8, 1, f + 0.065, 0.1, 0.95, 0.02, { rz: -0.35, edge: 0.005 });
      }
      c.sign("Bluejay", "#2b6cb0", "#ffffff", 24.2, 2, f + 0.1, 3, 0.75, 0);
    }
  },
  glass(c, p, x, z, w, d) {
    const { k } = c;
    k.box("paint", "#5e8fa8", x, 0, z, w, 0.2, d, { edge: 0.02 });
    k.box("glass", "#bfe6ea", x, 0.2, z, w, 0.9, 0.08, { edge: 0.01 });
    k.box("paint", WHITE, x, 1.1, z, w, 0.09, 0.16, { edge: 0.02 });
    const n = Math.round(w / 1.3);
    for (let i = 0; i <= n; i++) k.box("paint", WHITE, p.x0 + 0.05 + ((w - 0.1) * i) / n, 0.1, z, 0.09, 1.05, 0.14, { edge: 0.02 });
  },
  fence(c, p, x, z, w, d) {
    const { k } = c, along = w > d, len = along ? w : d, n = Math.round(len / 1.2);
    for (let i = 0; i <= n; i++) k.cyl("paint", "#2f5d50", along ? p.x0 + 0.08 + ((len - 0.16) * i) / n : x, 0, along ? z : p.z0 + 0.08 + ((len - 0.16) * i) / n, 0.06, 0.06, 1.25, 6);
    for (const y of [0.3, 0.75, 1.18]) k.box("paint", "#3b7363", x, y, z, along ? w : 0.05, 0.05, along ? 0.05 : d, { edge: 0.01 });
    k.box("glass", "#cfe8da", x, 0.05, z, along ? w : 0.03, 1.15, along ? 0.03 : d, { edge: 0.005 });
  },
  tree: (c, p, x, z) => { treeAt(c, x, z, 1, p.v); c.k.ring("wood", "#8c6239", x, 0.05, z, 0.33, 0.06); },
  oak(c, _p, x, z) {
    const { k } = c;
    k.cyl("wood", "#6d4a30", x, 0, z, 0.62, 0.36, 2.6, 9);
    for (const [a, b] of [[-0.7, 0.35], [0.75, -0.3], [0.1, 0.5]]) k.cyl("wood", "#6d4a30", x, 1.9, z, 0.22, 0.12, 1.9, 7, { rz: a, rx: b * 0.4 });
    for (let i = 0; i < 6; i++) k.cyl("wood", "#6d4a30", x + Math.cos(i * 1.05) * 0.55, 0, z + Math.sin(i * 1.05) * 0.45, 0.2, 0.05, 0.5, 5, { ry: -i, rz: 0.5 });
    const blobs: [number, number, number, number][] = [[0, 4.6, -0.4, 1.7], [-1.9, 4, -0.3, 1.35], [1.9, 4.1, -0.4, 1.4], [-0.9, 4, 0.6, 1.1], [1, 3.9, 0.6, 1.1], [0.2, 5.4, -1, 1.3], [-2.9, 3.6, -0.8, 0.9], [3, 3.7, -0.9, 0.9]];
    blobs.forEach(([a, b, d, r], i) => k.lump("leaf", ["#5b7f38", "#6f9140", "#84a048"][i % 3], x + a, b, z + d, r, r * 0.75, r * 0.9, c.high ? 3 : 1, 0.12));
    // Lost kites.
    kite(c, x - 1.1, 3.1, z + 1.7, "#e4572e", "#ffd25e", 0.5);
    kite(c, x + 1.5, 3.3, z + 1.5, "#2a9d8f", "#fff1d0", -0.4);
    kite(c, x + 0.2, 4.3, z + 1.3, "#7b4b94", "#f4a6c0", 0.1);
  },
  windmill(c, _p, x, z) {
    const { k } = c;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.cyl("wood", "#c98d55", x + a * 0.78, 0, z + b * 0.78, 0.1, 0.07, 5.1, 6, { rz: a * 0.115, rx: -b * 0.115 });
    for (const [y, s] of [[1.1, 1.42], [2.4, 1.1], [3.7, 0.8]]) for (const b of [-1, 1]) {
      k.box("wood", "#a9713f", x, y, z + (b * s) / 2, s, 0.1, 0.08);
      k.box("wood", "#a9713f", x + (b * s) / 2, y, z, 0.08, 0.1, s);
    }
    k.box("wood", "#c98d55", x, 4.9, z, 1, 0.12, 1);
    k.box("paint", "#c8432f", x, 5, z, 0.5, 0.5, 0.7);
    k.cyl("wood", "#8c6239", x, 0, z, 0.55, 0.5, 0.75, 12);
    k.cyl("paint", "#6db5c4", x, 0.75, z, 0.44, 0.44, 0.03, 12);
  },
  scope(c, _p, x, z) {
    const { k } = c;
    k.box("wood", WOOD, x, 0, z, 0.66, 0.16, 0.66);
    k.cyl("paint", "#3a6f7c", x, 0.1, z, 0.13, 0.09, 0.85, 8);
    k.cyl("paint", "#e7b23c", x, 1.0, z + 0.25, 0.17, 0.22, 0.6, 12, { rx: -1.3 });
    k.cyl("paint", "#3a6f7c", x, 1.13, z - 0.3, 0.24, 0.24, 0.1, 12, { rx: -1.3 });
  },
  boulder(c, p, x, z, w, d) {
    c.k.lump("paint", "#b9a58c", x, 0.3, z, w * 0.52, 0.62, d * 0.52, 2, 0.13);
    c.k.lump("paint", "#a08c76", x + w * 0.28, 0.12, z + d * 0.25, w * 0.22, 0.3, d * 0.24, 1);
    c.k.lump("leaf", "#94933f", x - w * 0.2, 0.75, z - d * 0.05, w * 0.22, 0.1, d * 0.2, 1);
    if (p.v === 0) bird(c, x + 0.1, 0.9, z, "#4b6a9b", 0.5);
  },
  picnic(c, p, x, z, w, d) {
    const { k } = c;
    k.box("wood", "#b67b46", x, 0.62, z, w, 0.1, d * 0.5);
    for (const s of [-1, 1]) {
      k.box("wood", "#a9713f", x, 0.36, z + s * d * 0.4, w, 0.08, d * 0.18);
      k.box("wood", "#8c6239", x + s * w * 0.36, 0, z, 0.12, 0.62, d * 0.85);
    }
    k.box("felt", "#e4572e", x, 0.725, z, 0.7, 0.015, d * 0.52, { edge: 0.005 });
    k.box("wood", "#d9a55b", x - 0.7, 0.72, z, 0.5, 0.26, 0.34);
    k.ball("paint", "#6da544", x + 0.7, 0.85, z, 0.24, 0.17, 0.17);
  },
  bed(c, p, x, z, w, d) {
    const { k } = c, r = k.rnd;
    for (const s of [-1, 1]) {
      k.box("wood", "#b98350", x + s * (w / 2 - 0.05), 0, z, 0.1, 0.5, d);
      k.box("wood", "#a9713f", x, 0, z + s * (d / 2 - 0.05), w, 0.5, 0.1);
    }
    k.box("felt", "#6b4630", x, 0, z, w - 0.15, 0.4, d - 0.15);
    for (let a = p.z0 + 0.35; a < p.z1 - 0.2; a += 0.46) for (let b = p.x0 + 0.35; b < p.x1 - 0.2; b += 0.55) {
      const s = 0.8 + r() * 0.4;
      if (p.v === 0) k.lump("leaf", r() > 0.5 ? "#8fbf4d" : "#a8cc5c", b, 0.5, a, 0.23 * s, 0.16 * s, 0.23 * s, 1, 0.25);
      else if (p.v === 1) { k.cyl("leaf", "#5f8f3e", b, 0.4, a, 0.1, 0.02, 0.5 * s, 5); k.ball("paint", "#e4572e", b + 0.1, 0.62, a + 0.08, 0.1, 0.1, 0.1, 6); }
      else if (p.v === 2) { k.lump("leaf", "#4f8447", b, 0.45, a, 0.26, 0.13, 0.24, 1); if (r() > 0.45) k.ball("paint", "#e8862c", b, 0.52, a, 0.19, 0.15, 0.19, 8); }
      else { k.cyl("leaf", "#6a994e", b, 0.4, a, 0.03, 0.02, 0.45 * s, 4); k.ball("paint", ["#b36ad0", "#f08aa0", "#ffd25e"][(r() * 3) | 0], b, 0.42 + 0.45 * s, a, 0.13, 0.1, 0.13, 6); }
    }
  },
  shed(c, p, x, z, w, d) {
    const { k } = c;
    k.box("wood", "#4e9690", x, 0, z, w - 0.3, 1.25, d - 0.3);
    k.box("wood", WHITE, x, 0, p.z1 - 0.13, 0.95, 1.1, 0.06);
    k.box("wood", "#d9774e", x, 0.05, p.z1 - 0.1, 0.8, 1, 0.07);
    k.ball("paint", "#f1b93e", x + 0.28, 0.55, p.z1 - 0.04, 0.05);
    gable(c, x, 1.22, z, w, 0.62, d, "#8a4b3a");
    k.box("wood", "#8c6239", p.x1 - 0.5, 0, p.z1 - 0.1, 0.5, 0.45, 0.2);
    for (let i = 0; i < 3; i++) flower(c, p.x1 - 0.65 + i * 0.15, 0.55, p.z1 - 0.1, "#f08aa0", 0.1);
  },
  trellis(c, p, x, z, w, d) {
    const { k } = c, r = k.rnd;
    k.box("wood", "#a9713f", x, 0, z, w, 0.3, d);
    for (let i = 0; i <= 6; i++) k.box("wood", "#d9a55b", p.x0 + 0.08 + ((w - 0.16) * i) / 6, 0.2, z, 0.07, 1.15, 0.07);
    for (const y of [0.6, 1, 1.28]) k.box("wood", "#d9a55b", x, y, z, w, 0.06, 0.06);
    for (let i = 0; i < 26; i++) k.lump("leaf", LEAF[(r() * 3) | 0], p.x0 + 0.15 + r() * (w - 0.3), 0.35 + r() * 0.95, z + (r() - 0.5) * 0.4, 0.2, 0.16, 0.14, 0, 0.1);
    for (let i = 0; i < 10; i++) k.ball("paint", "#e4572e", p.x0 + 0.2 + r() * (w - 0.4), 0.45 + r() * 0.8, z + 0.25, 0.085, 0.085, 0.085, 6);
  },
  scarecrow(c, _p, x, z) {
    const { k } = c;
    k.cyl("wood", WOOD, x, 0, z, 0.06, 0.05, 1.3, 6);
    k.box("wood", WOOD, x, 0.88, z, 1, 0.07, 0.07);
    k.box("felt", "#c8432f", x, 0.5, z, 0.42, 0.5, 0.24, { edge: 0.08 });
    for (const s of [-1, 1]) k.box("felt", "#c8432f", x + s * 0.34, 0.82, z, 0.34, 0.17, 0.17, { edge: 0.05 });
    k.ball("felt", "#ecd39b", x, 1.18, z, 0.2);
    k.cyl("wood", "#d9a55b", x, 1.3, z, 0.36, 0.36, 0.04, 14);
    k.cyl("wood", "#d9a55b", x, 1.32, z, 0.2, 0.13, 0.22, 10);
    bird(c, x + 0.42, 0.95, z, "#2c2f3a", 0.6);
  },
  compost(c, _p, x, z, w, d) {
    const { k } = c;
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      k.box("wood", "#9a6a3e", x, 0.05 + i * 0.2, z + s * (d / 2 - 0.05), w, 0.14, 0.08);
      k.box("wood", "#9a6a3e", x + s * (w / 2 - 0.05), 0.05 + i * 0.2, z, 0.08, 0.14, d);
    }
    k.lump("felt", "#5b4030", x, 0.45, z, w * 0.42, 0.42, d * 0.4, 2);
    k.lump("leaf", "#a8cc5c", x + 0.2, 0.85, z, 0.16, 0.08, 0.14, 0);
    k.ball("paint", "#e8862c", x - 0.25, 0.85, z + 0.1, 0.1, 0.08, 0.1, 6);
  },
  house(c, p, x, z, w, d) {
    const { k } = c, body = ["#e59a86", "#8fb3c9"][p.v], roof = ["#a35842", "#7b7f95"][p.v], f = p.z1;
    k.box("paint", body, x, 0, z, w - 0.3, 1.3, d - 0.4);
    gable(c, x, 1.25, z + d * 0.12, w, 1.15, d * 0.76, roof);
    // Lower roof at the back, so a bird behind the house stays in view.
    k.box("wood", roof, x, 1.2, p.z0 + d * 0.13, w, 0.14, d * 0.3);
    k.box("wood", WHITE, x, 0, f - 0.18, 0.9, 1.12, 0.06);
    k.box("wood", ["#2a9d8f", "#e0a526"][p.v], x, 0.04, f - 0.14, 0.74, 1, 0.06);
    for (const s of [-1, 1]) {
      const wx = x + s * w * 0.29;
      k.box("wood", WHITE, wx, 0.45, f - 0.18, 0.95, 0.72, 0.06);
      k.box("glow", "#ffcf7a", wx, 0.52, f - 0.15, 0.78, 0.56, 0.05, { edge: 0.01 });
      k.box("wood", WHITE, wx, 0.5, f - 0.12, 0.06, 0.6, 0.04, { edge: 0.01 });
      k.box("wood", WOOD, wx, 0.28, f - 0.1, 0.95, 0.15, 0.2);
      for (let i = 0; i < 4; i++) flower(c, wx - 0.33 + i * 0.22, 0.49, f - 0.08, i % 2 ? "#f08aa0" : "#fff3d6", 0.09);
    }
    if (p.v) {
      // Solar panels lie on the south slope of the roof.
      const rz = z + d * 0.12, tilt = Math.atan2(1.15, d * 0.38), at = 0.52;
      for (let i = 0; i < 6; i++) {
        const px = x - w * 0.36 + (i % 3) * w * 0.19, u = at + (i < 3 ? -0.2 : 0.2);
        const y = 1.25 + 1.15 * (1 - u) + 0.1, pz = rz + d * 0.38 * u;
        k.box("paint", "#e8e2d2", px, y, pz, w * 0.18, 0.05, d * 0.185, { rx: tilt, edge: 0.01 });
        k.box("paint", "#2f5f8f", px, y + 0.03, pz + 0.02, w * 0.165, 0.05, d * 0.165, { rx: tilt, edge: 0.01 });
        k.box("paint", "#7fb0cf", px, y + 0.045, pz + 0.03, 0.03, 0.05, d * 0.165, { rx: tilt, edge: 0.005 });
      }
    }
    k.box("paint", "#c8644a", x + w * 0.3, 1.5, z + d * 0.2, 0.5, 1.1, 0.5);
    k.box("paint", CREAM, x + w * 0.3, 2.6, z + d * 0.2, 0.6, 0.1, 0.6);
  },
  drums(c, _p, x, z) {
    const { k } = c, red = "#c8432f";
    k.cyl("paint", red, x, 0.4, z - 0.25, 0.4, 0.4, 0.5, 18, { rx: Math.PI / 2 });
    k.cyl("paint", WHITE, x, 0.4, z + 0.25, 0.36, 0.36, 0.02, 18, { rx: Math.PI / 2 });
    k.cyl("paint", red, x - 0.55, 0.35, z - 0.1, 0.24, 0.24, 0.34, 14);
    k.cyl("paint", WHITE, x - 0.55, 0.69, z - 0.1, 0.23, 0.23, 0.02, 14);
    k.cyl("paint", red, x + 0.5, 0.42, z + 0.05, 0.22, 0.22, 0.3, 14);
    k.cyl("paint", WHITE, x + 0.5, 0.72, z + 0.05, 0.21, 0.21, 0.02, 14);
    for (const [a, b, h] of [[-0.7, 0.4, 0.95], [0.7, -0.4, 1.05]]) {
      k.cyl("paint", "#8d8d92", x + a, 0, z + b, 0.03, 0.03, h, 5);
      k.cyl("paint", "#edbd45", x + a, h, z + b, 0.34, 0.03, 0.05, 16, { rx: 0.15 });
    }
    k.cyl("paint", DARK, x, 0, z - 0.6, 0.2, 0.2, 0.42, 10);
  },
  amp(c, p, x, z, w, d) {
    const { k } = c;
    k.box("paint", "#2f2a33", x, 0, z, w * 0.8, 0.85, d * 0.8);
    k.box("felt", "#75603f", x, 0.08, z + d * 0.4, w * 0.68, 0.52, 0.05, { edge: 0.02 });
    for (let i = 0; i < 4; i++) k.ball("glow", i ? "#f2d58a" : "#ff5a3c", x - 0.25 + i * 0.16, 0.74, z + d * 0.41, 0.035, 0.035, 0.035, 5);
    if (!p.v) {
      // Guitar on the amp.
      k.lump("paint", "#e0a526", x + 0.62, 0.35, z + d * 0.5, 0.2, 0.26, 0.05, 2, 0.05);
      k.box("wood", "#7a4a2a", x + 0.62, 0.55, z + d * 0.5, 0.06, 0.62, 0.05);
    }
  },
  mailboxes(c, p, x, z, w) {
    const { k } = c;
    k.box("wood", WOOD, x, 0, z - 0.1, w * 0.9, 0.16, 0.5);
    for (let i = 0; i < 4; i++) {
      const bx = p.x0 + 0.25 + i * 0.4;
      k.box("wood", WHITE, bx, 0.1, z, 0.09, 0.7, 0.09);
      k.box("paint", ["#4a7fb0", "#e4572e", "#e0a526", "#6a994e"][i], bx, 0.78, z, 0.32, 0.3, 0.56, { edge: 0.09 });
      k.box("paint", "#d1342b", bx + 0.19, 1, z + 0.05, 0.03, 0.26, 0.1, { edge: 0.01 });
      k.box("paint", "#fff8e8", bx, 0.86, z + 0.29, 0.2, 0.13, 0.03, { edge: 0.005, rz: i * 0.1 - 0.1 });
    }
  },
  car(c, _p, x, z, w, d) {
    // The toy minivan with a surfboard, 60 km from the sea.
    const { k } = c;
    k.box("paint", "#dd9a34", x, 0.2, z, w * 0.98, 0.5, d * 0.86, { edge: 0.12 });
    k.box("paint", "#f6ead0", x - 0.15, 0.68, z, w * 0.68, 0.4, d * 0.76, { edge: 0.13 });
    k.box("paint", "#54707c", x - 0.15, 0.72, z, w * 0.6, 0.26, d * 0.79, { edge: 0.05 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      k.cyl("paint", "#2d2a30", x + a * w * 0.31, 0.24, z + b * d * 0.4 - 0.1, 0.25, 0.25, 0.2, 14, { rx: Math.PI / 2 });
      k.cyl("paint", "#e8e0d0", x + a * w * 0.31, 0.24, z + b * d * 0.4 + 0.08, 0.12, 0.12, 0.04, 10, { rx: Math.PI / 2 });
    }
    for (const b of [-1, 1]) k.ball("glow", "#ffe7a8", x + w * 0.49, 0.5, z + b * 0.5, 0.05, 0.1, 0.1, 7);
    k.ball("paint", "#4fb0ae", x - 0.1, 1.16, z, 1.25, 0.05, 0.26, 14);
    k.box("paint", "#fff3d6", x - 0.1, 1.19, z, 2.1, 0.03, 0.05, { edge: 0.01 });
  },
  bench(c, _p, x, z, w) {
    const { k } = c;
    for (let i = 0; i < 3; i++) k.box("wood", "#b67b46", x, 0.4, z - 0.18 + i * 0.17, w, 0.06, 0.13);
    for (const s of [-1, 1]) k.box("paint", "#2f5d50", x + s * w * 0.38, 0, z, 0.08, 0.42, 0.5);
    for (let i = 0; i < 2; i++) k.box("wood", "#b67b46", x, 0.58 + i * 0.18, z + 0.3, w, 0.13, 0.05);
  },
  bikes(c, p, _x, z) {
    const { k } = c;
    for (let i = 0; i < 3; i++) {
      const bx = p.x0 + 0.35 + i * 0.65, col = ["#e4572e", "#2a9d8f", "#7b4b94"][i];
      k.at(bx, 0, z, Math.PI / 2 + 0.25, () => {
        for (const s of [-1, 1]) k.ring("paint", "#2d2a30", s * 0.36, 0.28, 0, 0.25, 0.035, {}, 16);
        k.box("paint", col, 0, 0.46, 0, 0.58, 0.05, 0.05, { rz: 0.12, edge: 0.01 });
        k.box("paint", col, -0.08, 0.26, 0, 0.5, 0.05, 0.05, { rz: 0.6, edge: 0.01 });
        k.box("paint", col, 0.3, 0.3, 0, 0.05, 0.5, 0.05, { rz: 0.15, edge: 0.01 });
        k.box("paint", DARK, 0.24, 0.78, 0, 0.06, 0.05, 0.42);
        k.box("paint", DARK, -0.22, 0.58, 0, 0.24, 0.06, 0.13);
      });
    }
    k.box("paint", "#8d8d92", (p.x0 + p.x1) / 2, 0.42, z + 0.26, p.x1 - p.x0, 0.06, 0.06);
  },
  milepost(c, _p, x, z) {
    const { k } = c;
    // An old rail signal: the trail was a railroad.
    k.box("wood", WHITE, x, 0, z, 0.2, 1.3, 0.2);
    k.box("wood", WHITE, x, 1.12, z + 0.12, 1.1, 0.16, 0.05, { rz: 0.6 });
    k.box("wood", WHITE, x, 1.12, z + 0.14, 1.1, 0.16, 0.05, { rz: -0.6 });
    for (const s of [-1, 1]) k.ball("glow", "#ff4a35", x + s * 0.3, 0.8, z + 0.12, 0.1, 0.1, 0.06, 8);
  },
  playtower(c, p, x, z, w, d) {
    const { k } = c;
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box("wood", "#d9a55b", x + a * (w / 2 - 0.1), 0, z + b * (d / 2 - 0.1), 0.16, 1.55, 0.16);
    k.box("wood", "#b98350", x, 0.55, z, w - 0.1, 0.1, d - 0.1);
    for (const b of [-1, 1]) for (let i = 0; i < 5; i++) k.box("wood", ["#e4572e", "#ffd25e", "#2a9d8f"][i % 3], p.x0 + 0.35 + i * 0.38, 0.65, z + b * (d / 2 - 0.08), 0.24, 0.5, 0.06);
    k.cyl("felt", "#e4572e", x, 1.5, z, w * 0.72, 0.05, 0.75, 4, { ry: Math.PI / 4 });
    k.cyl("felt", "#ffd25e", x, 1.46, z, w * 0.75, w * 0.7, 0.1, 4, { ry: Math.PI / 4 });
    // Slide inside the box footprint.
    k.box("paint", "#3aa6c9", p.x1 - 0.36, 0.28, z, 0.55, 0.06, d * 0.98, { rx: 0.42 });
    k.box("wood", "#8c6239", x, 0, p.z1 - 0.12, 0.7, 0.55, 0.1);
  },
  swing(c, p, x, z) {
    const { k } = c;
    // Two A-frames. The scene draws the bar and the moving seats.
    for (const s of [-1, 1]) k.box("paint", "#4a7fb0", x, 0, z + s * 0.55, 0.12, 1.55, 0.12, { rx: -s * 0.36 });
    if (!p.v) k.cyl("paint", "#4a7fb0", x, 1.42, z, 0.06, 0.06, 3.3, 8, { rz: -Math.PI / 2 });
  },
  dome(c, _p, x, z, w) {
    const { k } = c, r = w / 2 - 0.1;
    for (let i = 0; i < 4; i++) k.ring("paint", ["#e4572e", "#ffd25e", "#2a9d8f", "#7b4b94"][i], x, 0, z, r, 0.05, { ry: (i * Math.PI) / 4 }, 16, Math.PI);
    k.ring("paint", WHITE, x, r * 0.5, z, r * 0.86, 0.045, undefined, 24);
    k.ring("paint", WHITE, x, r * 0.83, z, r * 0.55, 0.045, undefined, 20);
    k.ring("paint", WHITE, x, 0.05, z, r, 0.06, undefined, 24);
  },
  seesaw(c, _p, x, z, w) {
    const { k } = c;
    k.cyl("paint", "#4a7fb0", x, 0, z, 0.3, 0.08, 0.42, 4);
    k.box("wood", "#ffd25e", x, 0.4, z, w * 0.96, 0.09, 0.32, { rz: 0.13 });
    k.ball("paint", "#6da544", x + w * 0.38, 0.82, z, 0.28, 0.24, 0.24);
    k.box("paint", "#e4572e", x - w * 0.38, 0.24, z, 0.05, 0.34, 0.3);
  },
  cart(c, _p, x, z, w, d) {
    const { k } = c;
    k.box("paint", "#fff1e0", x, 0.28, z, w * 0.92, 0.68, d * 0.72, { edge: 0.1 });
    k.box("paint", "#f08aa0", x, 0.5, z, w * 0.94, 0.16, d * 0.74);
    for (const s of [-1, 1]) k.cyl("paint", "#4a3a36", x + s * 0.45, 0.25, z + d * 0.33, 0.24, 0.24, 0.08, 14, { rx: Math.PI / 2 });
    umbrella(c, x, 1.55, z, 0.95, "#f08aa0");
    // A cone, so nobody asks what it sells.
    k.cyl("paint", "#d9a55b", x + 0.5, 0.96, z + 0.1, 0.02, 0.13, 0.3, 9);
    k.ball("paint", "#8fd0b8", x + 0.5, 1.32, z + 0.1, 0.16);
  },
  pump(c, _p, x, z) {
    const { k } = c;
    k.cyl("paint", "#3aa6c9", x, 0, z, 0.28, 0.24, 0.7, 12);
    k.ball("paint", "#ffd25e", x, 0.75, z, 0.24, 0.16, 0.24);
    k.ring("paint", "#e4572e", x, 0.5, z + 0.28, 0.17, 0.035, {}, 14);
  },
  bleachers(c, p, x, z, w) {
    const { k } = c;
    for (let i = 0; i < 3; i++) {
      k.box("wood", i % 2 ? "#e0a853" : "#d39745", x, 0, p.z0 + 0.27 + (2 - i) * 0.53, w, 0.36 + i * 0.33, 0.52);
      k.box("paint", "#33558a", x, 0.36 + i * 0.33, p.z0 + 0.3 + (2 - i) * 0.53, w - 0.1, 0.05, 0.28, { edge: 0.015 });
    }
    k.box("paint", "#e4572e", x - 1.6, 1.07, p.z0 + 0.3, 0.9, 0.06, 0.4);
    k.cyl("paint", "#fff3d6", x + 1.3, 0.74, p.z0 + 0.8, 0.09, 0.12, 0.24, 8);
  },
  scorer(c, _p, x, z, w, d) {
    const { k } = c;
    k.box("wood", "#d39745", x, 0, z, w, 0.62, d);
    k.box("paint", "#e4572e", x, 0.1, z + d / 2, w * 0.9, 0.42, 0.04, { edge: 0.01 });
    k.box("paint", "#23262f", x - 0.4, 0.62, z, 0.5, 0.3, 0.12);
    k.cyl("paint", "#edbd45", x + 0.5, 0.62, z, 0.13, 0.05, 0.16, 10);
  },
  hoop(c, p, x, z) {
    const { k } = c, s = p.v ? -1 : 1;
    k.box("paint", "#33558a", x, 0, z, 0.44, 0.35, 0.55, { edge: 0.08 });
    k.cyl("paint", "#33558a", x, 0.2, z, 0.08, 0.07, 1.75, 8);
    k.box("paint", WHITE, x + s * 0.2, 1.55, z, 0.07, 0.75, 1.1);
    k.box("paint", "#e4572e", x + s * 0.245, 1.68, z, 0.02, 0.32, 0.45, { edge: 0.005 });
    k.ring("paint", "#f0742c", x + s * 0.55, 1.66, z, 0.27, 0.035, undefined, 16);
    k.cyl("glass", "#ffffff", x + s * 0.55, 1.3, z, 0.16, 0.26, 0.36, 10);
  },
  ballrack(c, p, x, z, w, d) {
    const { k } = c;
    for (const y of [0.18, 0.56]) {
      k.box("paint", "#8d8d92", x, y, z, w, 0.06, d * 0.6);
      for (let i = 0; i < 5; i++) k.ball("paint", i === 2 ? "#4a7fb0" : "#dd7a34", p.x0 + 0.25 + i * 0.33, y + 0.2, z, 0.15);
    }
    for (const s of [-1, 1]) k.box("paint", "#5b5f6b", x + s * (w / 2 - 0.04), 0, z, 0.07, 0.86, d * 0.7);
  },
  bins(c, p, _x, z) {
    const { k } = c;
    ["#4a7fb0", "#6a994e", "#6b6470"].forEach((col, i) => {
      const x = p.x0 + 0.4 + i * 0.71;
      k.cyl("paint", col, x, 0.06, z, 0.24, 0.31, 0.82, 4, { ry: Math.PI / 4 });
      k.box("paint", col, x, 0.86, z + 0.02, 0.56, 0.1, 0.62, { rx: i === 1 ? -0.35 : 0 });
    });
    k.lump("paint", WHITE, p.x0 + 1.1, 0.95, z + 0.1, 0.17, 0.12, 0.15, 1, 0.3);
  },
  shelf(c, p, x, z, w, d) {
    const { k } = c;
    k.box("wood", "#8f5c34", x, 0, z, w, 0.14, d);
    k.box("wood", "#8f5c34", x, 0.1, z, 0.1, 1.24, d);
    k.box("wood", "#a9713f", x, 1.28, z, w, 0.09, d);
    k.box("wood", "#8f5c34", x, 0.66, z, w, 0.06, d);
    for (const s of [-1, 1]) {
      k.box("wood", "#a9713f", x, 0, z + s * (d / 2 - 0.05), w, 1.32, 0.1);
      k.at(x + s * w * 0.27, 0, z, (s * Math.PI) / 2, () => { books(c, 0, 0.14, 0, d - 0.25, 0.46, 0.26); books(c, 0, 0.72, 0, d - 0.25, 0.46, 0.26); });
    }
    // Books on the top board: the camera sees the top, not the sides.
    k.at(x, 0, z, Math.PI / 2, () => { books(c, 0, 1.37, w * 0.2, d - 0.5, 0.1, w * 0.34); books(c, 0.2, 1.37, -w * 0.2, d - 1.1, 0.14, w * 0.34); });
    c.sign(["BIRDS", "MAPS", "SNACKS"][p.v], "#f3e3bd", "#3b3226", x, 1.05, p.z1 + 0.03, 0.7, 0.24, 0);
  },
  desk(c, _p, x, z, w, d) {
    const { k } = c;
    k.box("wood", "#a9713f", x, 0, z, w, 0.76, d);
    k.box("wood", "#d9a55b", x, 0.76, z, w + 0.08, 0.08, d + 0.08);
    books(c, x - 0.6, 0.84, z, 0.5, 0.3, 0.26);
    k.cyl("paint", "#2f7d5b", x + 0.6, 1.1, z, 0.22, 0.09, 0.16, 10);
    k.cyl("paint", "#edbd45", x + 0.6, 0.84, z, 0.03, 0.03, 0.3, 5);
    c.bulbs.push({ x: x + 0.6, y: 1.12, z: z + 0.15, color: "#ffcf7a", size: 0.9, phase: 0 });
  },
  rtable(c, _p, x, z, w) {
    const { k } = c;
    k.cyl("wood", "#8f5c34", x, 0, z, 0.25, 0.14, 0.5, 8);
    k.cyl("wood", "#d9a55b", x, 0.5, z, w * 0.5, w * 0.5, 0.09, 24);
    k.at(x - 0.2, 0.59, z, 0.4, () => { for (const s of [-1, 1]) k.box("paint", "#fff8e8", s * 0.15, 0, 0, 0.3, 0.03, 0.4, { rz: s * 0.14 }); });
    k.ball("paint", "#3aa6c9", x + 0.35, 0.86, z - 0.1, 0.2);
    k.lump("leaf", "#6a994e", x + 0.38, 0.9, z - 0.04, 0.16, 0.15, 0.17, 1);
  },
  bookdrop(c, p, x, z, w, d) {
    const { k } = c;
    k.box("paint", "#c8432f", x, 0, z, w * 0.86, 1.02, d * 0.9, { edge: 0.12 });
    k.box("paint", DARK, x - w * 0.42, 0.66, z, 0.06, 0.14, 0.7);
    k.box("paint", DARK, x, 0.66, p.z1 - 0.05, 0.7, 0.12, 0.05);
    books(c, x, 1.02, z, 0.5, 0.16, 0.4);
    c.sign("RETURNS", "#f3e3bd", "#c8432f", x, 0.4, p.z1 - 0.03, 0.8, 0.26, 0);
  },
  cinema(c, p, x, z, w, d) {
    const { k } = c, f = p.z1, red = "#b1402f";
    k.box("paint", "#d8b083", x, 0, z, w, 1.15, d);
    k.box("wood", "#6e4a40", x, 1.15, z - 0.1, w - 0.4, 0.1, d - 0.5);
    // Stepped front. It is tall at the plaza side only.
    k.box("paint", red, x, 0, f - 0.45, w, 2.3, 0.8);
    k.box("paint", "#c9523a", x, 0, f - 0.5, w * 0.66, 3.2, 0.72);
    k.box("paint", red, x, 0, f - 0.55, w * 0.34, 4, 0.66);
    k.box("paint", "#f1c04e", x, 4, f - 0.55, w * 0.36, 0.12, 0.76);
    for (const s of [-1, 1]) {
      k.box("paint", "#f1c04e", x + s * w * 0.25, 3.2, f - 0.5, w * 0.17, 0.12, 0.82);
      k.box("paint", "#f1c04e", x + s * w * 0.415, 2.3, f - 0.45, w * 0.175, 0.12, 0.9);
      for (let i = 0; i < 3; i++) k.box("paint", "#f1c04e", x + s * (w * 0.2 + i * 0.55), 1.7, f - 0.13, 0.12, 1.4, 0.06);
      // Poster cases.
      k.box("paint", "#f1c04e", x + s * 4.7, 0.3, f - 0.06, 1.3, 1.5, 0.08);
      k.box("glow", s > 0 ? "#6fb7b0" : "#e8a35c", x + s * 4.7, 0.42, f - 0.03, 1.08, 1.26, 0.06, { edge: 0.01 });
      k.ball("paint", s > 0 ? "#f4f0e0" : "#5b4a8a", x + s * 4.7, 0.98, f, 0.3, 0.38, 0.05, 12);
    }
    k.cyl("paint", "#edbd45", x + 4.7, 0.95, f + 0.03, 0.09, 0.01, 0.2, 4, { rx: 1.2 });
    // Marquee board.
    k.box("paint", "#f1c04e", x, 1.5, f - 0.12, 5.4, 1.25, 0.5);
    k.box("paint", "#7d2a22", x, 1.4, f - 0.12, 5.2, 0.12, 0.44);
    c.sign("NOW SHOWING:  THE EGG 2", "#fff6dc", "#b1402f", x, 2.12, f + 0.145, 5, 0.98, 0);
    c.sign("CINEMA", "#7d2a22", "#ffd98a", x, 3.35, f - 0.21, 3, 0.72, 0);
    for (let i = 0; i < 22; i++) {
      c.bulbs.push({ x: x - 2.62 + i * 0.25, y: 2.78, z: f + 0.14, color: "#ffd27a", size: 0.42, phase: i * 0.6 });
      c.bulbs.push({ x: x - 2.62 + i * 0.25, y: 1.52, z: f + 0.16, color: "#ffd27a", size: 0.42, phase: i * 0.6 + 2 });
    }
    // Doors and a carpet step.
    for (const s of [-1.5, -0.5, 0.5, 1.5]) {
      k.box("paint", "#7d2a22", x + s * 0.95, 0, f - 0.04, 0.9, 1.25, 0.06);
      k.box("glow", "#ffcf7a", x + s * 0.95, 0.35, f - 0.01, 0.6, 0.75, 0.05, { edge: 0.01 });
    }
  },
  bell(c, _p, x, z) {
    const { k } = c;
    k.cyl("paint", "#d8c3a0", x, 0, z, 0.5, 0.45, 0.3, 8);
    for (const s of [-1, 1]) k.box("wood", "#8c5a34", x + s * 0.36, 0.25, z, 0.12, 1.15, 0.16);
    k.box("wood", "#8c5a34", x, 1.36, z, 1, 0.13, 0.2);
    gable(c, x, 1.47, z, 1.15, 0.24, 0.6, "#b1402f");
    k.cyl("paint", "#e9b63f", x, 0.72, z, 0.31, 0.15, 0.46, 16);
    k.ring("paint", "#c98f28", x, 0.73, z, 0.31, 0.045, undefined, 18);
    k.ball("paint", "#e9b63f", x, 1.2, z, 0.16, 0.12, 0.16);
    k.ball("paint", "#6b4a1e", x, 0.66, z, 0.09);
  },
  fountain(c, p) {
    if (p.x1 - p.x0 < 3) return; // the two boxes make one round pool
    const { k } = c, x = 5.8, z = -3.6;
    k.cyl("paint", "#dcc7a4", x, 0, z, 1.72, 1.68, 0.42, 28);
    k.ring("paint", "#f0dfc2", x, 0.44, z, 1.6, 0.13, undefined, 32);
    k.cyl("paint", "#4fb3bf", x, 0.42, z, 1.5, 1.5, 0.03, 28);
    k.cyl("paint", "#dcc7a4", x, 0.4, z, 0.26, 0.18, 0.55, 10);
    k.cyl("paint", "#f0dfc2", x, 0.92, z, 0.24, 0.72, 0.18, 20);
    k.cyl("paint", "#6cc7cf", x, 1.08, z, 0.64, 0.64, 0.03, 20);
    c.jets.push({ x, y: 1.1, z, away: 0.55, up: 3.1, n: 150, spin: 0, group: 0, arc: 6.28, dir: 0 });
    c.jets.push({ x, y: 1.05, z, away: 1.6, up: 1.2, n: 110, spin: 0, group: 0, arc: 6.28, dir: 0 });
  },
  heater(c, _p, x, z) {
    const { k } = c;
    k.cyl("paint", "#5b5f6b", x, 0, z, 0.24, 0.2, 0.28, 12);
    k.cyl("paint", "#8d8d92", x, 0.2, z, 0.05, 0.05, 1.15, 7);
    k.cyl("glow", "#ff9440", x, 1.22, z, 0.12, 0.15, 0.24, 10);
    k.cyl("paint", "#c9743c", x, 1.46, z, 0.4, 0.06, 0.16, 16);
    k.ball("paint", "#edbd45", x, 1.64, z, 0.07, 0.07, 0.07, 6);
    c.bulbs.push({ x, y: 1.32, z: z + 0.16, color: "#ff8a3a", size: 1.5, phase: x });
  },
  cafe(c, p, x, z, w) {
    const { k } = c, col = ["#e4572e", "#2a9d8f", "#e0a526"][p.v];
    k.cyl("paint", DARK, x, 0, z, 0.2, 0.06, 0.5, 8);
    k.cyl("wood", "#e2b173", x, 0.5, z, 0.42, 0.42, 0.06, 18);
    for (const [a, b] of [[-1, 0], [1, 0], [0, -1]]) { k.cyl("paint", col, x + a * w * 0.38, 0, z + b * w * 0.38, 0.13, 0.17, 0.34, 9); }
    k.cyl("paint", WHITE, x + 0.12, 0.56, z + 0.05, 0.06, 0.08, 0.13, 8);
    k.ball("paint", "#d9a55b", x - 0.15, 0.6, z + 0.1, 0.12, 0.05, 0.07, 7);
  },
  kiosk(c, _p, x, z, w, d) {
    const { k } = c;
    k.cyl("wood", "#3a7d78", x, 0, z, 0.76, 0.72, 1.2, 6);
    k.cyl("wood", "#e0a526", x, 1.2, z, 1, 0.08, 0.62, 6);
    k.ball("paint", WHITE, x, 1.86, z, 0.1);
    c.sign("MAP + GOSSIP", "#fff3d6", "#3a7d78", x, 0.72, z + d * 0.44, w * 0.52, 0.34, 0);
  },
  pot(c, p, x, z) {
    const { k } = c;
    k.cyl("paint", "#cf7a4d", x, 0, z, 0.28, 0.42, 0.46, 12);
    if (p.x0 > -10) k.lump("leaf", "#6a994e", x, 0.82, z, 0.42, 0.44, 0.42, 2, 0.08);
    else { bush(c, x, 0.62, z, 0.42, "#77a045"); for (let i = 0; i < 7; i++) flower(c, x + Math.cos(i) * 0.28, 0.86 + (i % 2) * 0.08, z + Math.sin(i) * 0.28, "#f08aa0", 0.09); }
  },
  blower(c, _p, x, z) {
    const { k } = c;
    // Leaf blower on a cart, with a big red switch.
    k.box("wood", WOOD, x, 0.2, z, 1.2, 0.12, 0.8);
    for (const s of [-1, 1]) k.cyl("paint", "#2d2a30", x + s * 0.4, 0.2, z + 0.36, 0.2, 0.2, 0.08, 12, { rx: Math.PI / 2 });
    k.box("paint", "#e8862c", x - 0.15, 0.32, z, 0.62, 0.46, 0.5, { edge: 0.12 });
    k.cyl("paint", "#2d2a30", x + 0.1, 0.52, z, 0.15, 0.1, 0.72, 10, { rz: -1.45 });
    k.cyl("paint", "#d1342b", x - 0.2, 0.76, z + 0.05, 0.13, 0.13, 0.1, 10);
    for (let i = 0; i < 9; i++) k.lump("leaf", ["#c98a2c", "#d9774e", "#e0a63c"][i % 3], x + 0.7 + k.rnd() * 0.9, 0.06, z + 0.6 + k.rnd() * 0.6 - 0.8, 0.13, 0.05, 0.1, 0);
  },
  reception(c, _p, x, z, w, d) {
    const { k } = c;
    k.box("wood", "#c58a55", x, 0, z, w, 0.88, d, { edge: 0.25 });
    k.box("paint", WHITE, x, 0.88, z, w + 0.1, 0.1, d + 0.1);
    k.box("paint", "#3b4252", x - 0.6, 0.98, z, 0.6, 0.36, 0.06);
    k.box("glow", "#8fd3e8", x - 0.6, 1.02, z + 0.035, 0.5, 0.26, 0.02, { edge: 0.004 });
    k.cyl("paint", "#e4572e", x + 0.8, 0.98, z, 0.12, 0.17, 0.22, 10);
    for (let i = 0; i < 5; i++) flower(c, x + 0.8 + Math.cos(i * 1.3) * 0.13, 1.3 + (i % 2) * 0.08, z + Math.sin(i * 1.3) * 0.13, "#ffd25e", 0.1);
  },
  desks(c, p, x, z, w, d) {
    const { k } = c;
    k.box("wood", "#e2b173", x, 0.6, z, w, 0.08, d);
    for (const s of [-1, 1]) k.box("paint", WHITE, x + s * (w / 2 - 0.1), 0, z, 0.1, 0.6, d * 0.9);
    k.box("felt", "#5e8fa8", x, 0.4, z, w * 0.96, 0.6, 0.07);
    for (let i = 0; i < 2; i++) for (const s of [-1, 1]) {
      const dx = x + (i - 0.5) * w * 0.5;
      k.box("paint", "#3b4252", dx, 0.75, z + s * d * 0.22, 0.52, 0.34, 0.05);
      k.box("glow", s > 0 ? "#9fe0c4" : "#8fd3e8", dx, 0.79, z + s * d * 0.22 + 0.03, 0.44, 0.24, 0.02, { edge: 0.004 });
      k.cyl("felt", "#e0a526", dx, 0, z + s * d * 0.36, 0.2, 0.22, 0.44, 10);
    }
  },
  coffeebar(c, _p, x, z, w, d) {
    const { k } = c;
    k.box("wood", "#8f5c34", x, 0, z, w, 0.86, d);
    k.box("paint", WHITE, x, 0.86, z, w + 0.05, 0.08, d + 0.05);
    k.cyl("glass", "#8a5a34", x - 0.7, 0.94, z, 0.2, 0.2, 0.62, 12);
    k.cyl("paint", "#6b4326", x - 0.7, 0.95, z, 0.17, 0.17, 0.42, 12);
    k.box("paint", "#c0c4cb", x + 0.2, 0.94, z, 0.7, 0.55, 0.45, { edge: 0.08 });
    for (let i = 0; i < 3; i++) k.cyl("paint", ["#e4572e", "#fff3d6", "#2a9d8f"][i], x + 0.85 + i * 0.18, 0.94, z + 0.1, 0.05, 0.07, 0.14, 8);
  },
  palm(c, _p, x, z) {
    const { k } = c;
    k.cyl("paint", WHITE, x, 0, z, 0.34, 0.46, 0.5, 14);
    k.cyl("wood", "#8a6a45", x, 0.4, z, 0.09, 0.06, 0.55, 6);
    for (let i = 0; i < 9; i++) k.at(x, 0.9, z, i * 0.7, () => {
      k.box("leaf", i % 2 ? "#5b9a55" : "#77b060", 0, 0, 0, 0.17, 0.04, 0.68, { rx: -0.5 + (i % 3) * 0.12, edge: 0.02 });
    });
  },
  counter(c, p, x, z, w, d) {
    const { k } = c;
    k.box("wood", "#e2b173", x, 0, p.z0 + 0.3, w, 1.35, 0.5);
    k.box("paint", "#8a5fa8", x, 0, p.z1 - 0.42, w, 0.82, 0.8);
    for (let i = 0; i < 9; i++) k.box("paint", i % 2 ? "#fff2e2" : "#f1b0c0", p.x0 + 0.17 + i * 0.333, 0.08, p.z1 - 0.01, 0.3, 0.66, 0.05, { edge: 0.02 });
    k.box("paint", WHITE, x, 0.82, p.z1 - 0.42, w + 0.05, 0.09, 0.9);
    // One huge cup of boba: the shop can be seen from the lake.
    const cx = x + 0.75, cz = p.z0 + 0.8;
    k.cyl("paint", "#d9a878", cx, 0.9, cz, 0.36, 0.5, 1, 20);
    k.cyl("paint", "#fff4e2", cx, 1.72, cz, 0.505, 0.515, 0.2, 20);
    for (let i = 0; i < 16; i++) k.ball("paint", "#3b2420", cx + Math.sin(i * 1.9) * 0.36, 1 + (i % 3) * 0.17, cz + Math.abs(Math.cos(i * 1.9)) * 0.36, 0.085, 0.085, 0.085, 7);
    k.cyl("paint", "#e8557a", cx + 0.1, 1.8, cz, 0.07, 0.07, 0.75, 8, { rz: -0.2 });
    for (let i = 0; i < 4; i++) {
      const bx = p.x0 + 0.35 + i * 0.36;
      k.cyl("paint", ["#c9a0dc", "#a8cc5c", "#f4a6a0", "#e8b04a"][i], bx, 0.91, p.z1 - 0.4, 0.09, 0.12, 0.28, 10);
      k.cyl("paint", WHITE, bx, 1.19, p.z1 - 0.4, 0.125, 0.12, 0.03, 10);
    }
  },
  stool(c, p, x, z, w) {
    const { k } = c;
    k.cyl("paint", WHITE, x, 0, z, 0.2, 0.08, 0.48, 10);
    k.cyl("paint", "#f1b0c0", x, 0.48, z, 0.44, 0.44, 0.08, 20);
    for (const [a, b] of [[-1, -0.4], [1, -0.4], [0, 1]]) { k.cyl("paint", "#8a5fa8", x + a * w * 0.38, 0, z + b * w * 0.38, 0.12, 0.17, 0.34, 10); }
    k.cyl("paint", ["#d9a878", "#a8cc5c", "#c9a0dc"][p.v], x, 0.56, z, 0.08, 0.11, 0.24, 9);
    k.cyl("paint", "#e8557a", x, 0.7, z, 0.02, 0.02, 0.24, 5, { rz: 0.2 });
  },
  stall(c, p, x, z, w, d) {
    const { k } = c, r = k.rnd, a = [["#e4572e", "#fff3d6"], ["#5c9a48", "#fff3d6"], ["#e0a526", "#fff3d6"], ["#4a7fb0", "#fff3d6"], ["#9a5fb0", "#fff3d6"]][p.v];
    k.box("wood", "#b98350", x, 0, z, w - 0.1, 0.56, d - 0.2);
    const goods = [["#e4572e", "#b32f2f"], ["#4d7a35", "#6b9440"], ["#ffcf4a", "#f0a030"], ["#6d8fd0", "#4a5fa0"], ["#8a4a9a", "#e8862c"]][p.v];
    for (let i = 0; i < 3; i++) {
      const bx = p.x0 + w * (0.19 + i * 0.31);
      k.box("wood", "#e2b173", bx, 0.52, p.z1 - 0.38, w * 0.27, 0.2, 0.6, { rx: 0.25 });
      for (let j = 0; j < (c.high ? 9 : 4); j++) k.ball("paint", goods[(i + j) % 2], bx + ((j % 3) - 1) * w * 0.075, 0.78 - ((j / 3) | 0) * 0.045, p.z1 - 0.6 + ((j / 3) | 0) * 0.19, 0.1 + r() * 0.02, p.v === 1 ? 0.13 : 0.1, 0.1, 7);
    }
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box("wood", WHITE, x + s * (w / 2 - 0.08), 0, z + t * (d / 2 - 0.08), 0.09, t < 0 ? 1.2 : 1.02, 0.09);
    // Striped awning over the back half, so the goods stay in view.
    const n = 8;
    for (let i = 0; i < n; i++) {
      const sx = p.x0 + (w * (i + 0.5)) / n;
      k.box("felt", a[i % 2], sx, 1.2, p.z0 + 0.32, w / n - 0.005, 0.05, 0.86, { rx: 0.3, edge: 0.01 });
      k.cyl("felt", a[i % 2], sx, 0.93, p.z0 + 0.74, w / n / 2, w / n / 2, 0.03, 10, { rx: Math.PI / 2 });
      k.box("felt", a[i % 2], sx, 0.93, p.z0 + 0.755, w / n - 0.005, 0.17, 0.03, { edge: 0.005 });
    }
    c.sign(["BERRIES", "AVOCADOS", "LEMONS", "PLUMS", "SQUASH"][p.v], "#fff3d6", a[0], x, 0.3, p.z1 - 0.07, 1.5, 0.38, 0);
  },
  truck(c, _p, x, z, w, d) {
    const { k } = c;
    k.box("paint", "#5a9a93", x + w * 0.32, 0.22, z, w * 0.32, 0.62, d * 0.88, { edge: 0.12 });
    k.box("paint", "#5a9a93", x + w * 0.24, 0.75, z, w * 0.2, 0.44, d * 0.8, { edge: 0.1 });
    k.box("paint", "#cfe5e2", x + w * 0.24, 0.82, z, w * 0.21, 0.24, d * 0.7, { edge: 0.03 });
    k.box("wood", "#a9713f", x - w * 0.18, 0.28, z, w * 0.62, 0.42, d * 0.88);
    k.box("felt", "#6b4630", x - w * 0.18, 0.6, z, w * 0.56, 0.12, d * 0.76);
    for (let i = 0; i < 10; i++) k.ball("paint", i % 3 ? "#e8862c" : "#f0b04a", x - w * 0.4 + (i % 5) * 0.34, 0.8, z + (i < 5 ? -0.25 : 0.25), 0.2, 0.16, 0.2, 9);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl("paint", "#2d2a30", x + a * w * 0.3, 0.24, z + b * d * 0.4 - 0.08, 0.24, 0.24, 0.16, 12, { rx: Math.PI / 2 });
  },
  pumpkin(c, _p, x, z) {
    const { k } = c;
    k.box("wood", WOOD, x, 0, z, 1.5, 0.16, 1.1);
    k.cyl("paint", "#c0c4cb", x, 0.14, z, 0.6, 0.6, 0.06, 20);
    for (let i = 0; i < 9; i++) k.ball("paint", i % 2 ? "#e8862c" : "#dd7722", x + Math.cos(i * 0.7) * 0.28, 0.56, z + Math.sin(i * 0.7) * 0.24, 0.32, 0.38, 0.3, 9);
    k.cyl("wood", "#6a994e", x, 0.88, z, 0.09, 0.05, 0.22, 6, { rz: 0.3 });
  },
  post(c, p, x, z) {
    const { k } = c;
    k.box("wood", "#8c6239", x, 0, z, 0.16, 1.4, 0.16);
    c.sign("FARMERS MARKET", "#5c9a48", "#fff3d6", x + 0.2, 1.15, p.z1 - 0.05, 1.8, 0.42, -0.1);
    k.box("wood", "#b98350", x + 0.2, 0.93, p.z1 - 0.12, 1.86, 0.46, 0.07);
  },
  net(c, p, x, z, w) {
    const { k } = c;
    for (const s of [-1, 1]) k.cyl("paint", "#2f5d50", x + s * (w / 2 - 0.05), 0, z, 0.07, 0.07, 0.82, 8);
    k.box("paint", WHITE, x, 0.7, z, w, 0.09, 0.05, { edge: 0.01 });
    k.box("glass", "#22303a", x, 0.08, z, w - 0.1, 0.62, 0.02, { edge: 0.004 });
    for (let i = 1; i < 26; i++) k.box("paint", "#39464f", p.x0 + (w * i) / 26, 0.08, z, 0.018, 0.62, 0.018, { edge: 0.004 });
    for (const y of [0.22, 0.38, 0.54]) k.box("paint", "#39464f", x, y, z, w, 0.018, 0.018, { edge: 0.004 });
  },
  umpire(c, _p, x, z) {
    const { k } = c;
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box("wood", WHITE, x + a * 0.32, 0, z + b * 0.36, 0.08, 0.95, 0.08);
    k.box("wood", "#2f7d5b", x, 0.92, z, 0.72, 0.09, 0.74);
    k.box("wood", "#2f7d5b", x + 0.34, 0.98, z, 0.08, 0.42, 0.7);
    for (const y of [0.25, 0.5, 0.74]) k.box("wood", WHITE, x - 0.33, y, z, 0.06, 0.07, 0.7);
  },
  backboard(c, _p, x, z, w) {
    const { k } = c;
    k.box("wood", "#2f7d5b", x, 0, z, w, 1.3, 0.24);
    k.box("paint", WHITE, x, 0.62, z + 0.14, w, 0.07, 0.03, { edge: 0.01 });
    k.box("paint", WHITE, x, 0, z, w, 0.12, 0.38);
    for (let i = 0; i < 4; i++) k.ball("paint", "#d7e04a", x - 1 + i * 0.6 + k.rnd() * 0.2, 0.1, z + 0.35 + k.rnd() * 0.3, 0.08, 0.08, 0.08, 7);
  },
  valve(c, _p, x, z) {
    const { k } = c;
    k.cyl("paint", "#4a7fb0", x, 0, z, 0.13, 0.13, 0.62, 10);
    k.box("paint", "#4a7fb0", x, 0.1, z, 0.5, 0.2, 0.22, { edge: 0.06 });
    k.ring("paint", "#d1342b", x, 0.72, z, 0.24, 0.05, undefined, 16);
    k.box("paint", "#d1342b", x, 0.69, z, 0.44, 0.05, 0.06);
    k.box("paint", "#d1342b", x, 0.69, z, 0.06, 0.05, 0.44);
  },
};

function books(c: Ctx, x: number, y: number, z: number, len: number, h: number, d: number) {
  const { k } = c, r = k.rnd, tones = ["#c8432f", "#e0a526", "#3a7d78", "#4a5fa0", "#f0e0c2", "#8a4a7a", "#5c8a48"];
  // One low box for each book on high, wide blocks on low.
  for (let a = -len / 2; a < len / 2 - 0.05; ) {
    const w = Math.min(len / 2 - a, (c.high ? 0.1 : 0.3) + r() * 0.12), bh = h * (0.72 + r() * 0.28);
    const g = new THREE.BoxGeometry(w - 0.015, bh, d);
    k.add("paint", g, tones[(r() * 7) | 0], x + a + w / 2, y + bh / 2, z);
    a += w;
  }
}

export function gable(c: Ctx, x: number, y: number, z: number, w: number, h: number, d: number, color: string, mat: Mat = "wood") {
  // Ridge from east to west.
  const a = Math.atan2(h, d / 2), s = Math.hypot(h, d / 2) + 0.12;
  for (const t of [-1, 1]) c.k.box(mat, color, x, y + h / 2 - 0.02, z + (t * d) / 4, w + 0.16, 0.1, s, { rx: t * a });
  const g = new THREE.BufferGeometry(), e = w / 2 - 0.1, q = d / 2 - 0.05;
  const v: number[] = [];
  for (const t of [-1, 1]) v.push(...(t > 0 ? [t * e, 0, q, t * e, 0, -q, t * e, h, 0] : [t * e, 0, -q, t * e, 0, q, t * e, h, 0]));
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  c.k.add("paint", g, CREAM, x, y, z);
}

function umbrella(c: Ctx, x: number, y: number, z: number, r: number, color: string) {
  c.k.cyl("wood", WHITE, x, 0.9, z, 0.035, 0.035, y - 0.7, 6);
  c.k.cyl("felt", color, x, y, z, r, 0.04, 0.32, 8);
}

function kite(c: Ctx, x: number, y: number, z: number, a: string, b: string, rz: number) {
  const { k } = c;
  k.at(x, y, z, 0, () => {
    k.box("felt", a, 0, -0.3, 0, 0.6, 0.6, 0.03, { rz: rz + Math.PI / 4, rx: -0.4, edge: 0.01 });
    k.box("felt", b, 0, -0.02, 0.05, 0.24, 0.24, 0.03, { rz: rz + Math.PI / 4, rx: -0.4, edge: 0.01 });
    for (let i = 0; i < 4; i++) k.box("felt", b, Math.sin(i * 1.2) * 0.08 - rz * 0.3, -0.55 - i * 0.17, 0.05, 0.12, 0.07, 0.02, { rz: i, edge: 0.005 });
  });
}
