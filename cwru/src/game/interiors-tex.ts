// Interior materials: canvas textures drawn once (module cache), unlit MeshBasicMaterials with baked vertex light.
// Tiling textures repeat per meter of uv; "panel" textures (boards, art, windows, signs) take explicit 0..1 uvs.
import { campusFace, face } from "./type";
import { drawArt, drawDecal, drawBrick, drawConcrete, drawSlat, drawStripe, drawTerrazzo, drawView } from "./interiors/tex-more";
import * as THREE from "three";

export type IMat = "wood" | "carpet" | "tile" | "marble" | "court" | "plaster" | "ceiling" | "furn" | "fabric" | "books" | "panel" | "window" | "light" | "metal" | "stripe" | "terrazzo" | "concrete" | "brick" | "slat" | "glass" | "view" | "art" | "decal" | "leaf" | "block";
export const IMATS: IMat[] = ["wood", "carpet", "tile", "marble", "court", "plaster", "ceiling", "furn", "fabric", "books", "panel", "window", "light", "metal", "stripe", "terrazzo", "concrete", "brick", "slat", "view", "art", "glass", "decal", "leaf", "block"];

// meters of world covered by one texture repeat (0 = explicit 0..1 uv)
const SPAN: Record<IMat, number> = { wood: 2, carpet: 1, tile: 1.2, marble: 2.4, court: 2, plaster: 2, ceiling: 1.2, furn: 1, fabric: 0.5, books: 0, panel: 0, window: 0, light: 0, metal: 1, stripe: 2, terrazzo: 1.5, concrete: 4, brick: 1.4, slat: 1.2, glass: 0, view: 0, art: 0, decal: 0, leaf: 0, block: 1.6 };

type Draw = (g: CanvasRenderingContext2D, s: number, r: () => number) => void;

function rnd(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise(g: CanvasRenderingContext2D, s: number, r: () => number, n: number, a: number, dark = true) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = dark ? `rgba(0,0,0,${a * r()})` : `rgba(255,255,255,${a * r()})`;
    const w = 1 + r() * 3;
    g.fillRect(r() * s, r() * s, w, w);
  }
}

const DRAW: Partial<Record<IMat, Draw>> = {
  stripe: drawStripe,
  terrazzo: drawTerrazzo,
  concrete: drawConcrete,
  brick: drawBrick,
  slat: drawSlat,
  view: drawView,
  art: drawArt,
  decal: drawDecal,
  // honey oak planks, staggered joints (2 m x 2 m)
  wood(g, s, r) {
    const rows = 10, h = s / rows;
    for (let i = 0; i < rows; i++) {
      let x = -r() * s * 0.5;
      while (x < s) {
        const w = s * (0.35 + r() * 0.45);
        const v = 0.85 + r() * 0.3;
        g.fillStyle = `rgb(${Math.round(196 * v)},${Math.round(150 * v)},${Math.round(104 * v)})`;
        g.fillRect(x, i * h, w, h);
        g.strokeStyle = "rgba(70,40,15,0.18)";
        for (let k = 0; k < 4; k++) {
          g.beginPath();
          const y = i * h + h * (0.2 + 0.6 * r());
          g.moveTo(x, y);
          g.bezierCurveTo(x + w * 0.3, y + (r() - 0.5) * 4, x + w * 0.6, y + (r() - 0.5) * 4, x + w, y);
          g.stroke();
        }
        g.fillStyle = "rgba(50,28,10,0.55)";
        g.fillRect(x, i * h, 2, h);
        x += w;
      }
      g.fillStyle = "rgba(50,28,10,0.45)";
      g.fillRect(0, i * h, s, 2);
    }
  },
  // 50 cm carpet tiles laid quarter-turn: a loop pile whose rows run across one tile and along the next (1 m x 1 m)
  carpet(g, s, r) {
    g.fillStyle = "#c8c8c8";
    g.fillRect(0, 0, s, s);
    const t = s / 2;
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const v = 0.96 + r() * 0.06, across = (i + j) % 2 === 0;
        g.fillStyle = `rgb(${Math.round(200 * v)},${Math.round(200 * v)},${Math.round(200 * v)})`;
        g.fillRect(i * t, j * t, t, t);
        for (let k = 0; k < t; k += 3) {
          g.fillStyle = `rgba(0,0,0,${0.05 + 0.06 * r()})`;
          if (across) g.fillRect(i * t, j * t + k, t, 1.2);
          else g.fillRect(i * t + k, j * t, 1.2, t);
        }
      }
    noise(g, s, r, 9000, 0.13);
    noise(g, s, r, 4000, 0.1, false);
    g.fillStyle = "rgba(0,0,0,0.16)";
    for (const p of [0, t]) {
      g.fillRect(p, 0, 1.5, s);
      g.fillRect(0, p, s, 1.5);
    }
  },
  // vinyl composition tile, 30 cm squares with directional chips, waxed but scuffed (1.2 m x 1.2 m)
  tile(g, s, r) {
    g.fillStyle = "#cfcfcb";
    g.fillRect(0, 0, s, s);
    const n = 4, t = s / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = 0.94 + r() * 0.06, x = i * t, y = j * t, along = (i + j) % 2 === 0;
        g.fillStyle = `rgb(${Math.round(238 * v)},${Math.round(238 * v)},${Math.round(233 * v)})`;
        g.fillRect(x + 1, y + 1, t - 2, t - 2);
        for (let k = 0; k < 70; k++) {
          const c = r(), w = 2 + r() * 7, h = 1 + r() * 2;
          g.fillStyle = c < 0.5 ? `rgba(120,118,110,${0.12 + 0.15 * r()})` : c < 0.8 ? "rgba(255,255,255,0.5)" : `rgba(160,150,130,${0.2 * r()})`;
          g.fillRect(x + 1 + r() * (t - 8), y + 1 + r() * (t - 4), along ? w : h, along ? h : w);
        }
      }
    // heel scuffs
    g.strokeStyle = "rgba(40,38,34,0.22)";
    for (let k = 0; k < 14; k++) {
      g.lineWidth = 0.8 + r() * 1.5;
      const x = r() * s, y = r() * s, a = r() * 6.28, L = 4 + r() * 14;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * L * 0.6 + 3, y + Math.sin(a) * L * 0.6, x + Math.cos(a) * L, y + Math.sin(a) * L);
      g.stroke();
    }
    noise(g, s, r, 1500, 0.07);
  },
  marble(g, s, r) {
    g.fillStyle = "#f1eee8";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(120,115,110,0.25)";
    for (let k = 0; k < 9; k++) {
      g.lineWidth = 0.5 + r() * 2;
      g.beginPath();
      let x = r() * s, y = 0;
      g.moveTo(x, y);
      while (y < s) {
        x += (r() - 0.5) * 40;
        y += 10 + r() * 30;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = "rgba(0,0,0,0.12)";
    g.fillRect(0, 0, s, 2);
    g.fillRect(0, 0, 2, s);
  },
  court(g, s, r) {
    // maple strips
    const n = 16, w = s / n;
    for (let i = 0; i < n; i++) {
      const v = 0.92 + r() * 0.12;
      g.fillStyle = `rgb(${Math.round(222 * v)},${Math.round(178 * v)},${Math.round(120 * v)})`;
      g.fillRect(i * w, 0, w, s);
      g.fillStyle = "rgba(60,30,10,0.25)";
      g.fillRect(i * w, 0, 1, s);
      g.fillRect(i * w, r() * s, w, 1);
    }
  },
  plaster(g, s, r) {
    g.fillStyle = "#f2f2f2";
    g.fillRect(0, 0, s, s);
    noise(g, s, r, 3000, 0.05);
  },
  // 2 ft acoustic tiles (fissured mineral fibre) in a white T-bar grid: 1.2 m x 1.2 m, four tiles
  ceiling(g, s, r) {
    g.fillStyle = "#ecece8";
    g.fillRect(0, 0, s, s);
    const t = s / 2;
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const v = 0.975 + r() * 0.025;
        g.fillStyle = `rgb(${Math.round(240 * v)},${Math.round(240 * v)},${Math.round(235 * v)})`;
        g.fillRect(i * t, j * t, t, t);
        // worm-like fissures and pinholes
        g.strokeStyle = "rgba(90,88,80,0.28)";
        g.lineWidth = 1;
        for (let k = 0; k < 90; k++) {
          let x = i * t + 4 + r() * (t - 8), y = j * t + 4 + r() * (t - 8);
          g.beginPath();
          g.moveTo(x, y);
          for (let q = 0, m = 2 + Math.floor(r() * 3); q < m; q++) {
            x = Math.min(i * t + t - 3, Math.max(i * t + 3, x + (r() - 0.5) * 9));
            y = Math.min(j * t + t - 3, Math.max(j * t + 3, y + (r() - 0.5) * 9));
            g.lineTo(x, y);
          }
          g.stroke();
        }
        for (let k = 0; k < 260; k++) {
          g.fillStyle = `rgba(0,0,0,${0.1 + 0.2 * r()})`;
          g.fillRect(i * t + 3 + r() * (t - 6), j * t + 3 + r() * (t - 6), 1.2, 1.2);
        }
        // the tile face sits above the grid: a soft shadow inside two edges
        g.fillStyle = "rgba(0,0,0,0.08)";
        g.fillRect(i * t + 3, j * t + 3, t - 6, 3);
        g.fillRect(i * t + 3, j * t + 3, 3, t - 6);
      }
    g.fillStyle = "#f7f7f4";
    for (const p of [0, t]) {
      g.fillRect(p - 3, 0, 6, s);
      g.fillRect(0, p - 3, s, 6);
    }
    g.fillRect(s - 3, 0, 3, s);
    g.fillRect(0, s - 3, s, 3);
    g.fillStyle = "rgba(0,0,0,0.1)";
    for (const p of [3, t + 3]) {
      g.fillRect(p, 0, 1, s);
      g.fillRect(0, p, s, 1);
    }
  },
  furn(g, s, r) {
    g.fillStyle = "#d8d0c4";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(90,60,30,0.14)";
    for (let k = 0; k < 40; k++) {
      g.lineWidth = 1 + r() * 2;
      g.beginPath();
      const y = r() * s;
      g.moveTo(0, y);
      g.bezierCurveTo(s * 0.3, y + (r() - 0.5) * 20, s * 0.6, y + (r() - 0.5) * 20, s, y);
      g.stroke();
    }
  },
  fabric(g, s, r) {
    g.fillStyle = "#d0d0d0";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 4) {
      g.fillStyle = `rgba(0,0,0,${0.05 + 0.04 * r()})`;
      g.fillRect(i, 0, 2, s);
      g.fillRect(0, i, s, 2);
    }
    noise(g, s, r, 1500, 0.08);
  },
  metal(g, s, r) {
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, "#d8dce0");
    gr.addColorStop(0.5, "#f4f6f8");
    gr.addColorStop(1, "#c8ccd2");
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 200; i++) {
      g.fillStyle = `rgba(255,255,255,${0.2 * r()})`;
      g.fillRect(0, r() * s, s, 1);
    }
  },
  // bookshelf face: 5 shelves of spines (1 unit = one bay, 1 m x 2.2 m)
  books(g, s, r) {
    const cols = ["#8b2b2b", "#2b4a8b", "#2f6b3a", "#c9a227", "#5b3a7a", "#a0522d", "#1f2f45", "#d8d0b8", "#7a1f2f", "#3d6f8f", "#b84a2a", "#40403a"];
    g.fillStyle = "#4a3222";
    g.fillRect(0, 0, s, s);
    const rows = 5, rh = s / rows;
    for (let i = 0; i < rows; i++) {
      const y0 = i * rh + rh * 0.08, y1 = (i + 1) * rh - rh * 0.06;
      g.fillStyle = "#2a1a10";
      g.fillRect(4, y0, s - 8, y1 - y0);
      let x = 6;
      while (x < s - 10) {
        const w = 5 + r() * 9, hh = (y1 - y0) * (0.7 + r() * 0.28);
        g.fillStyle = cols[(r() * cols.length) | 0];
        if (r() < 0.12) {
          g.save();
          g.translate(x, y1);
          g.rotate(-0.25);
          g.fillRect(0, -hh, w, hh);
          g.restore();
          x += w + 6;
          continue;
        }
        g.fillRect(x, y1 - hh, w, hh);
        g.fillStyle = "rgba(255,230,160,0.55)";
        g.fillRect(x + 1, y1 - hh * 0.8, w - 2, 1.5);
        g.fillRect(x + 1, y1 - hh * 0.25, w - 2, 1.5);
        x += w + 0.6;
      }
      g.fillStyle = "#6b4a32";
      g.fillRect(0, y1, s, rh * 0.06 + 1);
    }
    g.fillStyle = "#5a3d28";
    g.fillRect(0, 0, 6, s);
    g.fillRect(s - 6, 0, 6, s);
  },
  // 2x2 foliage cards on clear ground: 0 broad leaves (rubber plant, fiddle-leaf), 1 palm fronds, 2 snake plant,
  // 3 pothos. Used as crossed cards (Builder.potted), cut out by alpha test.
  leaf(g, s, r) {
    g.clearRect(0, 0, s, s);
    const c = s / 2;
    const greens = ["#2f6b2c", "#3a7a34", "#285e2a", "#467f3a", "#335f26"];
    const leafAt = (x: number, y: number, a: number, L: number, W: number, col: string, vein = true) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      const gr = g.createLinearGradient(-W, 0, W, 0);
      gr.addColorStop(0, col);
      gr.addColorStop(0.5, "#5f9e4c");
      gr.addColorStop(1, col);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(W, -L * 0.25, W * 0.8, -L * 0.8, 0, -L);
      g.bezierCurveTo(-W * 0.8, -L * 0.8, -W, -L * 0.25, 0, 0);
      g.fill();
      if (vein) {
        g.strokeStyle = "rgba(220,240,190,0.5)";
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -L * 0.95);
        g.stroke();
      }
      g.restore();
    };
    const clip = (cx: number, cy: number) => {
      g.save();
      g.translate(cx, cy);
      g.beginPath();
      g.rect(0, 0, c, c);
      g.clip();
    };
    // 0: stems from the bottom middle with big oval leaves along them
    clip(0, 0);
    for (let k = 0; k < 9; k++) {
      const bx = c / 2 + (r() - 0.5) * 20, ex = c * (0.15 + 0.7 * r()), ey = c * (0.08 + 0.35 * r());
      g.strokeStyle = "#4d5a2a";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(bx, c);
      g.quadraticCurveTo((bx + ex) / 2, c * 0.6, ex, ey);
      g.stroke();
      for (let q = 0; q < 4; q++) {
        const t = 0.35 + q * 0.2, x = bx + (ex - bx) * t, y = c + (ey - c) * t;
        leafAt(x, y, (r() - 0.5) * 2.2, c * (0.16 + 0.08 * r()), c * (0.06 + 0.03 * r()), greens[(r() * 5) | 0]);
      }
    }
    g.restore();
    // 1: arching palm fronds of narrow leaflets
    clip(c, 0);
    for (let k = 0; k < 7; k++) {
      const a = -1.2 + (k / 6) * 2.4 + (r() - 0.5) * 0.2, L = c * (0.75 + 0.2 * r());
      const P = (t: number): [number, number] => [c / 2 + Math.sin(a) * L * t, c - Math.cos(a * 0.6) * L * t * (1 - 0.35 * t)];
      g.strokeStyle = "#5a6b2a";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(...P(0));
      for (let t = 0.1; t <= 1; t += 0.1) g.lineTo(...P(t));
      g.stroke();
      for (let t = 0.15; t < 1; t += 0.045) {
        const [x, y] = P(t);
        for (const sd of [-1, 1]) leafAt(x, y, a + sd * (1.0 + 0.3 * t), c * 0.12 * (1 - t * 0.5), 2.6, greens[(r() * 5) | 0], false);
      }
    }
    g.restore();
    // 2: upright sword leaves with pale bands and yellow edges
    clip(0, c);
    for (let k = 0; k < 13; k++) {
      const x = c * (0.25 + 0.5 * r()), L = c * (0.55 + 0.4 * r()), W = c * (0.035 + 0.02 * r()), lean = (r() - 0.5) * 0.5;
      g.save();
      g.translate(x, c);
      g.rotate(lean);
      g.fillStyle = "#c9c25a";
      g.beginPath();
      g.moveTo(-W - 1.5, 0);
      g.quadraticCurveTo(-W * 1.3, -L * 0.6, 0, -L - 2);
      g.quadraticCurveTo(W * 1.3, -L * 0.6, W + 1.5, 0);
      g.fill();
      g.fillStyle = "#2f5a2c";
      g.beginPath();
      g.moveTo(-W, 0);
      g.quadraticCurveTo(-W * 1.2, -L * 0.6, 0, -L);
      g.quadraticCurveTo(W * 1.2, -L * 0.6, W, 0);
      g.fill();
      g.strokeStyle = "rgba(170,200,150,0.35)";
      g.lineWidth = 2;
      for (let y = -6; y > -L * 0.9; y -= 7 + r() * 6) {
        g.beginPath();
        g.moveTo(-W * 0.8, y);
        g.lineTo(W * 0.8, y - 3);
        g.stroke();
      }
      g.restore();
    }
    g.restore();
    // 3: pothos, heart leaves in a mound
    clip(c, c);
    for (let k = 0; k < 70; k++) {
      const a = (r() - 0.5) * 3.2, rr = c * 0.45 * Math.sqrt(r());
      const x = c / 2 + Math.sin(a) * rr, y = c * 0.95 - Math.abs(Math.cos(a)) * rr * 1.4 - c * 0.05;
      leafAt(x, y, a * 0.7 + (r() - 0.5), c * (0.09 + 0.04 * r()), c * (0.05 + 0.02 * r()), r() < 0.3 ? "#8aa84a" : greens[(r() * 5) | 0]);
    }
    g.restore();
  },
  // painted concrete block, 40 x 20 cm in running bond with struck joints (1.6 m x 1.6 m)
  block(g, s, r) {
    const bw = s / 4, bh = s / 8;
    g.fillStyle = "#cfcfca";
    g.fillRect(0, 0, s, s);
    for (let j = 0; j < 8; j++)
      for (let i = -1; i < 4; i++) {
        const x = i * bw + (j % 2 ? bw / 2 : 0), y = j * bh, v = 0.975 + r() * 0.025;
        g.fillStyle = `rgb(${Math.round(244 * v)},${Math.round(243 * v)},${Math.round(238 * v)})`;
        g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        // the pores of the block still show through the paint
        for (let k = 0; k < 120; k++) {
          g.fillStyle = `rgba(0,0,0,${0.05 + 0.07 * r()})`;
          g.fillRect(x + 3 + r() * (bw - 6), y + 3 + r() * (bh - 6), 1 + r() * 1.5, 1 + r() * 1.5);
        }
        g.fillStyle = "rgba(255,255,255,0.35)";
        g.fillRect(x + 2, y + 2, bw - 4, 1.5);
        g.fillStyle = "rgba(0,0,0,0.07)";
        g.fillRect(x + 2, y + bh - 3.5, bw - 4, 1.5);
      }
  },
  // 4x4 atlas of panels: 0 whiteboard, 1 chalkboard, 2 lecture slide, 3 TV, 4-11 paintings, 12 menu board,
  // 13 pegboard, 14 notice board, 15 door (glass leaves)
  panel(g, s, r) {
    const c = s / 4;
    const cell = (i: number, f: (x: number, y: number, w: number) => void) => {
      g.save();
      g.beginPath();
      g.rect((i % 4) * c, Math.floor(i / 4) * c, c, c);
      g.clip();
      f((i % 4) * c, Math.floor(i / 4) * c, c);
      g.restore();
    };
    cell(0, (x, y, w) => {
      g.fillStyle = "#f7f8f8";
      g.fillRect(x, y, w, w);
      g.strokeStyle = "#2a5ab8";
      g.lineWidth = 3;
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        let px = x + w * 0.1, py = y + w * (0.18 + k * 0.15);
        g.moveTo(px, py);
        for (let m = 0; m < 10; m++) g.lineTo((px += w * 0.06 + r() * w * 0.03), py + (r() - 0.5) * 8);
        g.stroke();
      }
      g.strokeStyle = "#c03030";
      g.beginPath();
      g.arc(x + w * 0.78, y + w * 0.62, w * 0.12, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "#9aa";
      g.lineWidth = 8;
      g.strokeRect(x + 4, y + 4, w - 8, w - 8);
    });
    cell(1, (x, y, w) => {
      g.fillStyle = "#24392e";
      g.fillRect(x, y, w, w);
      g.fillStyle = "rgba(240,240,230,0.85)";
      g.font = `${w * 0.09}px ${face("head")}`;
      g.fillText("∇·E = ρ/ε₀", x + w * 0.1, y + w * 0.25);
      g.fillText("F = ma", x + w * 0.12, y + w * 0.45);
      g.fillText("∫ f(x) dx", x + w * 0.5, y + w * 0.62);
      g.fillText("e^{iπ}+1=0", x + w * 0.15, y + w * 0.8);
      g.strokeStyle = "#7a5a3a";
      g.lineWidth = 10;
      g.strokeRect(x + 5, y + 5, w - 10, w - 10);
    });
    cell(2, (x, y, w) => {
      g.fillStyle = "#0a304e";
      g.fillRect(x, y, w, w);
      g.fillStyle = "#ffffff";
      g.font = `bold ${w * 0.1}px ${face("ui")}`;
      g.fillText("Lecture 12", x + w * 0.08, y + w * 0.2);
      g.font = `${w * 0.06}px ${face("ui")}`;
      g.fillText("Thermodynamics, part II", x + w * 0.08, y + w * 0.32);
      g.fillStyle = "#a6d2e6";
      for (let k = 0; k < 4; k++) g.fillRect(x + w * 0.1, y + w * (0.45 + k * 0.1), w * (0.4 + r() * 0.4), w * 0.035);
      g.fillStyle = "#f2c14e";
      g.beginPath();
      g.moveTo(x + w * 0.6, y + w * 0.9);
      for (let k = 0; k <= 10; k++) g.lineTo(x + w * (0.6 + k * 0.035), y + w * (0.9 - Math.pow(k / 10, 2) * 0.35));
      g.lineTo(x + w * 0.95, y + w * 0.9);
      g.fill();
      g.fillStyle = "#ffffff";
      g.font = `bold ${w * 0.05}px ${face("ui")}`;
      g.fillText("CASE WESTERN RESERVE", x + w * 0.08, y + w * 0.95);
    });
    cell(3, (x, y, w) => {
      const gr = g.createLinearGradient(x, y, x + w, y + w);
      gr.addColorStop(0, "#1b6fb0");
      gr.addColorStop(1, "#0b2540");
      g.fillStyle = gr;
      g.fillRect(x, y, w, w);
      g.fillStyle = "#f2f2f2";
      g.font = `bold ${w * 0.1}px ${face("ui")}`;
      g.fillText("SPARTANS", x + w * 0.12, y + w * 0.45);
      g.font = `${w * 0.06}px ${face("ui")}`;
      g.fillText("vs. Carnegie Mellon  7 PM", x + w * 0.12, y + w * 0.58);
      g.fillStyle = "#111";
      g.fillRect(x, y, w, w * 0.08);
      g.fillRect(x, y + w * 0.92, w, w * 0.08);
    });
    const pal = [
      ["#e8c547", "#30323d", "#4d5061", "#5c80bc"],
      ["#d1495b", "#edae49", "#00798c", "#30638e"],
      ["#2e4057", "#66a182", "#caffb9", "#aef78e"],
      ["#f4f1de", "#e07a5f", "#3d405b", "#81b29a"],
      ["#14213d", "#fca311", "#e5e5e5", "#000000"],
      ["#606c38", "#283618", "#fefae0", "#dda15e"],
      ["#7b2cbf", "#e0aaff", "#240046", "#ff9e00"],
      ["#0b3954", "#bfd7ea", "#ff6663", "#e0ff4f"],
    ];
    for (let i = 0; i < 8; i++)
      cell(4 + i, (x, y, w) => {
        const p = pal[i];
        g.fillStyle = p[0];
        g.fillRect(x, y, w, w);
        if (i % 3 === 0) {
          // landscape
          const gr = g.createLinearGradient(x, y, x, y + w);
          gr.addColorStop(0, p[3]);
          gr.addColorStop(1, p[2]);
          g.fillStyle = gr;
          g.fillRect(x, y, w, w * 0.6);
          g.fillStyle = p[1];
          g.beginPath();
          g.moveTo(x, y + w * 0.6);
          for (let k = 0; k <= 8; k++) g.lineTo(x + (w * k) / 8, y + w * (0.45 + 0.15 * r()));
          g.lineTo(x + w, y + w);
          g.lineTo(x, y + w);
          g.fill();
          g.fillStyle = p[0];
          g.beginPath();
          g.arc(x + w * 0.75, y + w * 0.2, w * 0.08, 0, Math.PI * 2);
          g.fill();
        } else if (i % 3 === 1) {
          // geometric abstract
          for (let k = 0; k < 7; k++) {
            g.fillStyle = p[(k % 3) + 1];
            g.fillRect(x + r() * w * 0.7, y + r() * w * 0.7, w * (0.1 + r() * 0.3), w * (0.1 + r() * 0.3));
          }
          g.strokeStyle = p[1];
          g.lineWidth = 6;
          g.beginPath();
          g.arc(x + w / 2, y + w / 2, w * 0.25, 0, Math.PI * 2);
          g.stroke();
        } else {
          // portrait silhouette
          g.fillStyle = p[2];
          g.fillRect(x, y, w, w);
          g.fillStyle = p[1];
          g.beginPath();
          g.arc(x + w / 2, y + w * 0.4, w * 0.16, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.ellipse(x + w / 2, y + w * 0.95, w * 0.3, w * 0.35, 0, 0, Math.PI * 2);
          g.fill();
        }
        // gilt frame
        g.strokeStyle = i % 2 ? "#b8913a" : "#2a2a2a";
        g.lineWidth = w * 0.06;
        g.strokeRect(x + w * 0.03, y + w * 0.03, w * 0.94, w * 0.94);
      });
    cell(12, (x, y, w) => {
      g.fillStyle = "#1d1d1f";
      g.fillRect(x, y, w, w);
      g.fillStyle = "#f2c14e";
      g.font = `bold ${w * 0.1}px ${face("ui")}`;
      g.fillText("MENU", x + w * 0.32, y + w * 0.16);
      g.font = `${w * 0.065}px ${face("ui")}`;
      const items = ["Latte ........ 4.25", "Cold brew .... 3.95", "Chai ......... 4.10", "Bagel ........ 2.50", "Cookie ....... 1.75", "Smoothie ..... 5.25"];
      g.fillStyle = "#ffffff";
      items.forEach((t, k) => g.fillText(t, x + w * 0.1, y + w * (0.3 + k * 0.11)));
    });
    cell(13, (x, y, w) => {
      g.fillStyle = "#c9a878";
      g.fillRect(x, y, w, w);
      g.fillStyle = "rgba(60,40,20,0.6)";
      for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) g.fillRect(x + (i + 0.5) * w / 12 - 1.5, y + (j + 0.5) * w / 12 - 1.5, 3, 3);
      g.strokeStyle = "#555";
      g.lineWidth = 5;
      for (let k = 0; k < 7; k++) {
        const px = x + w * (0.1 + r() * 0.8), py = y + w * (0.1 + r() * 0.7);
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + (r() - 0.5) * 20, py + w * 0.18);
        g.stroke();
      }
      g.fillStyle = "#d33";
      g.fillRect(x + w * 0.2, y + w * 0.7, w * 0.15, w * 0.08);
    });
    cell(14, (x, y, w) => {
      g.fillStyle = "#a07850";
      g.fillRect(x, y, w, w);
      g.fillStyle = "#c29a6a";
      g.fillRect(x + 8, y + 8, w - 16, w - 16);
      const cs = ["#fff6a8", "#ffffff", "#a8e6ff", "#ffc8d8", "#c8ffc8"];
      for (let k = 0; k < 9; k++) {
        g.fillStyle = cs[k % cs.length];
        const px = x + 14 + r() * (w - 60), py = y + 14 + r() * (w - 70);
        g.fillRect(px, py, 30 + r() * 20, 36 + r() * 20);
        g.fillStyle = "rgba(0,0,0,0.35)";
        for (let m = 0; m < 4; m++) g.fillRect(px + 4, py + 8 + m * 7, 20, 2);
        g.fillStyle = "#c33";
        g.beginPath();
        g.arc(px + 12, py + 3, 3, 0, Math.PI * 2);
        g.fill();
      }
    });
    cell(15, (x, y, w) => {
      g.fillStyle = "#3a4048";
      g.fillRect(x, y, w, w);
      for (const ox of [0, w / 2]) {
        g.fillStyle = "#5d6670";
        g.fillRect(x + ox + 6, y + 6, w / 2 - 12, w - 12);
        const gr = g.createLinearGradient(x, y, x, y + w);
        gr.addColorStop(0, "#cfe6f4");
        gr.addColorStop(1, "#8fb3c9");
        g.fillStyle = gr;
        g.fillRect(x + ox + 16, y + 16, w / 2 - 32, w * 0.62);
        g.fillStyle = "#c9ced4";
        g.fillRect(x + ox + 12, y + w * 0.66, w / 2 - 24, 8);
      }
    });
  },
  // 2 cells side by side: 0 clear window over campus, 1 stained glass
  window(g, s, r) {
    const w = s / 2;
    const gr = g.createLinearGradient(0, 0, 0, s);
    gr.addColorStop(0, "#9ccbf0");
    gr.addColorStop(0.6, "#d8ecf8");
    gr.addColorStop(0.62, "#7da36a");
    gr.addColorStop(1, "#5b7d4c");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, s);
    // tree tops and a far building
    g.fillStyle = "#c9a88a";
    g.fillRect(w * 0.55, s * 0.42, w * 0.3, s * 0.2);
    g.fillStyle = "#5f8f4e";
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      g.arc(r() * w, s * (0.55 + r() * 0.05), w * (0.08 + r() * 0.08), 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(255,255,255,0.18)";
    g.beginPath();
    g.moveTo(w * 0.1, 0);
    g.lineTo(w * 0.35, 0);
    g.lineTo(w * 0.05, s);
    g.lineTo(0, s);
    g.fill();
    g.fillStyle = "#e8e6e0";
    g.fillRect(0, 0, w, 8);
    g.fillRect(0, s - 8, w, 8);
    g.fillRect(0, 0, 8, s);
    g.fillRect(w - 8, 0, 8, s);
    g.fillRect(w / 2 - 3, 0, 6, s);
    g.fillRect(0, s * 0.35, w, 6);
    // stained glass
    const cs = ["#b8202a", "#1f4fa8", "#e6b422", "#2f8a4a", "#7a2c9a", "#e06a20"];
    const n = 7;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n * 2; j++) {
        g.fillStyle = cs[(r() * cs.length) | 0];
        g.fillRect(w + (i * w) / n, (j * s) / (n * 2), w / n, s / (n * 2));
      }
    g.strokeStyle = "#1a1a1a";
    g.lineWidth = 4;
    for (let i = 0; i <= n; i++) {
      g.beginPath();
      g.moveTo(w + (i * w) / n, 0);
      g.lineTo(w + (i * w) / n, s);
      g.stroke();
    }
    for (let j = 0; j <= n * 2; j++) {
      g.beginPath();
      g.moveTo(w, (j * s) / (n * 2));
      g.lineTo(s, (j * s) / (n * 2));
      g.stroke();
    }
    g.fillStyle = "rgba(255,240,200,0.25)";
    g.beginPath();
    g.arc(w * 1.5, s * 0.3, w * 0.3, 0, Math.PI * 2);
    g.fill();
  },
};

const cache: Partial<Record<IMat, THREE.MeshBasicMaterial>> = {};

/** A shared interior material (made on first use, kept for the session like the facade textures). */
export function interiorMat(k: IMat): THREE.MeshBasicMaterial {
  const hit = cache[k];
  if (hit) return hit;
  const d = DRAW[k];
  let map: THREE.CanvasTexture | null = null;
  if (d) {
    const s = k === "panel" || k === "books" || k === "window" || k === "view" || k === "art" || k === "decal" ? 1024 : k === "fabric" || k === "terrazzo" || k === "slat" ? 256 : 512;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    d(c.getContext("2d")!, s, rnd(101 + IMATS.indexOf(k) * 977));
    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = k === "view" ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    map.anisotropy = 4;
    if (SPAN[k] > 0) map.repeat.set(1 / SPAN[k], 1 / SPAN[k]);
  }
  const m = new THREE.MeshBasicMaterial({ map, vertexColors: true, fog: false, side: k === "light" || k === "glass" || k === "leaf" ? THREE.DoubleSide : THREE.FrontSide });
  if (k === "leaf") m.alphaTest = 0.5;
  if (k === "decal") {
    m.transparent = true;
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -4;
  }
  if (k === "glass") {
    m.transparent = true;
    m.opacity = 0.2;
    m.depthWrite = false;
  }
  cache[k] = m;
  return m;
}

/** uv rect of a cell in the 4x4 "art" atlas. */
export const artUV = (i: number) => panelUV(i);

/** uv rect [u0, v0, u1, v1] of a cell in the 4x4 panel atlas (v up). */
export function panelUV(i: number): [number, number, number, number] {
  const c = i % 4, r = Math.floor(i / 4);
  return [c / 4 + 0.004, 1 - (r + 1) / 4 + 0.004, (c + 1) / 4 - 0.004, 1 - r / 4 - 0.004];
}

/** Sign atlas: one canvas per interior, one row per sign. */
export interface SignSpec { text: string; sub?: string; fg: string; bg: string; font?: string }
export function signAtlas(signs: SignSpec[]): { mat: THREE.MeshBasicMaterial; uv(i: number): [number, number, number, number]; aspect: number } {
  const W = 1024, H = 128, n = Math.max(1, signs.length);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H * n;
  const g = c.getContext("2d")!;
  signs.forEach((s, i) => {
    const y = i * H;
    g.fillStyle = s.bg;
    g.fillRect(0, y, W, H);
    g.fillStyle = s.fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const fam = campusFace(s.font ?? "Helvetica");
    let size = s.sub ? 58 : 76;
    g.font = `bold ${size}px ${fam}`;
    while (g.measureText(s.text).width > W * 0.92 && size > 20) g.font = `bold ${(size -= 4)}px ${fam}`;
    g.fillText(s.text, W / 2, y + (s.sub ? H * 0.4 : H / 2));
    if (s.sub) {
      g.font = `30px ${fam}`;
      g.globalAlpha = 0.8;
      g.fillText(s.sub, W / 2, y + H * 0.8);
      g.globalAlpha = 1;
    }
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map, vertexColors: true, fog: false });
  return { mat, aspect: W / H, uv: (i) => [0, 1 - (i + 1) / n + 0.002, 1, 1 - i / n - 0.002] };
}
