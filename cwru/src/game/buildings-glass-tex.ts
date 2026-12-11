// The picture sheet behind the window glass (buildings-glass.ts): for every kind of room two pictures of its far wall
// and two cut-outs of furniture and people that stand in the middle of it. Painted once on a canvas; no image files.
// One cell is 4.8 m wide; a wall cell is the room's full height, a furniture cell the 2.4 m above the floor.
import * as THREE from "three";
import { rng } from "./buildings-tex";

export const ROOM_ROWS = ["office", "class", "dorm", "lab", "library", "lobby", "gym", "shop"] as const;
export type RoomRow = (typeof ROOM_ROWS)[number];
export const ROOM_COLS = 4;
/** Metres of wall / furniture one cell spans. */
export const CELL_M = 4.8, CELL_WALL_H = 3.6, CELL_FURN_H = 2.4;

const CW = 256, CH = 192;

// Draws in metres with y up from the floor.
class Pen {
  constructor(public g: CanvasRenderingContext2D, public ox: number, public oy: number, public h: number, public r: () => number) {}
  X(x: number) {
    return this.ox + (x / CELL_M) * CW;
  }
  Y(y: number) {
    return this.oy + CH - (y / this.h) * CH;
  }
  box(x: number, y: number, w: number, h: number, col: string) {
    this.g.fillStyle = col;
    const x0 = this.X(x), y0 = this.Y(y + h);
    this.g.fillRect(x0, y0, this.X(x + w) - x0, this.Y(y) - y0);
  }
  oval(x: number, y: number, rx: number, ry: number, col: string) {
    this.g.fillStyle = col;
    this.g.beginPath();
    this.g.ellipse(this.X(x), this.Y(y), (rx / CELL_M) * CW, (ry / this.h) * CH, 0, 0, Math.PI * 2);
    this.g.fill();
  }
  poly(pts: [number, number][], col: string) {
    this.g.fillStyle = col;
    this.g.beginPath();
    pts.forEach(([x, y], i) => (i ? this.g.lineTo(this.X(x), this.Y(y)) : this.g.moveTo(this.X(x), this.Y(y))));
    this.g.closePath();
    this.g.fill();
  }
  pick<T>(a: T[]): T {
    return a[(this.r() * a.length) | 0];
  }

  // ---- props ----
  door(x: number, col = "#6d4a30", glass = false) {
    this.box(x - 0.08, 0, 1.06, 2.2, "#8f8575");
    this.box(x, 0, 0.9, 2.1, col);
    if (glass) this.box(x + 0.25, 1.0, 0.4, 0.95, "#c9d4d8");
    this.box(x + 0.76, 1.0, 0.07, 0.07, "#d8d2c4");
  }
  books(x: number, y: number, w: number, h: number) {
    const cols = ["#7a2e2a", "#2f4a6b", "#39593f", "#8a6b3c", "#b9a988", "#4a3a5a", "#23323c", "#a5583a", "#d2c7b0"];
    for (let a = x; a < x + w - 0.03; ) {
      const bw = 0.05 + this.r() * 0.07, bh = h * (0.66 + this.r() * 0.3);
      if (this.r() < 0.9) this.box(a, y, Math.min(bw * 0.88, x + w - a), bh, this.pick(cols));
      a += bw;
    }
  }
  shelf(x: number, y: number, w: number, h: number, rows: number, col = "#5d4128") {
    this.box(x, y, w, h, "#241a12");
    const s = h / rows;
    for (let i = 0; i < rows; i++) {
      this.books(x + 0.05, y + i * s + 0.04, w - 0.1, s - 0.06);
      this.box(x, y + i * s, w, 0.045, col);
    }
    this.box(x, y, 0.06, h, col);
    this.box(x + w - 0.06, y, 0.06, h, col);
    this.box(x, y + h - 0.05, w, 0.06, col);
  }
  frame(x: number, y: number, w: number, h: number, col: string, inner: string) {
    this.box(x, y, w, h, col);
    this.box(x + 0.05, y + 0.05, w - 0.1, h - 0.1, inner);
  }
  poster(x: number, y: number, w: number, h: number) {
    const c = [["#0a304e", "#ffffff"], ["#b7412e", "#f2d6a2"], ["#26303a", "#d88c3a"], ["#e6ddc6", "#2f5f6f"], ["#3e6b4a", "#e9e2cc"], ["#6a3f7a", "#e0b8d8"]][(this.r() * 6) | 0];
    this.box(x, y, w, h, c[0]);
    this.oval(x + w * 0.5, y + h * 0.6, w * 0.3, h * 0.2, c[1]);
    this.box(x + w * 0.15, y + h * 0.14, w * 0.7, h * 0.07, c[1]);
  }
  board(x: number, y: number, w: number, h: number, dark: boolean) {
    this.frame(x - 0.05, y - 0.05, w + 0.1, h + 0.1, "#8e8a82", dark ? "#25382f" : "#eef1f1");
    const g = this.g;
    g.strokeStyle = dark ? "rgba(230,235,225,0.75)" : "rgba(30,60,140,0.7)";
    g.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const yy = y + h * (0.9 - i * 0.14), x0 = x + w * (0.06 + (i % 2) * 0.46 + this.r() * 0.05);
      g.beginPath();
      g.moveTo(this.X(x0), this.Y(yy));
      for (let k = 1; k < 9; k++) g.lineTo(this.X(x0 + k * 0.1), this.Y(yy + (this.r() - 0.5) * 0.06));
      g.stroke();
    }
  }
  plant(x: number, h = 1.3) {
    this.poly([[x - 0.17, 0.38], [x + 0.17, 0.38], [x + 0.13, 0], [x - 0.13, 0]], "#b9b2a4");
    for (let i = 0; i < 16; i++) {
      const a = (this.r() - 0.5) * 2, l = 0.4 + this.r() * (h - 0.5);
      this.poly([[x, 0.36], [x + a * 0.3 - 0.05, 0.36 + l * 0.6], [x + a * 0.52, 0.36 + l], [x + a * 0.3 + 0.06, 0.36 + l * 0.55]], this.pick(["#2f5a34", "#3f7040", "#284a30", "#557f4a"]));
    }
  }
  person(x: number, y = 0, coat?: string) {
    const top = coat ?? this.pick(["#2f4a6b", "#7a2e2a", "#3f4a3f", "#6b6b70", "#c7bda8", "#1f2a3a", "#8a5a3a", "#0a304e"]);
    const leg = this.pick(["#23283a", "#2e2e30", "#4a4438"]), skin = this.pick(["#d9a884", "#b98560", "#8a5a3c", "#e3bd9c", "#6b452f"]), hair = this.pick(["#2a1d14", "#4a3320", "#161412", "#7a5a34"]);
    const k = 0.94 + this.r() * 0.1;
    this.box(x - 0.15, y, 0.13, 0.86 * k, leg);
    this.box(x + 0.02, y, 0.13, 0.86 * k, leg);
    this.poly([[x - 0.2, y + 0.8 * k], [x - 0.24, y + 1.42 * k], [x - 0.1, y + 1.5 * k], [x + 0.1, y + 1.5 * k], [x + 0.24, y + 1.42 * k], [x + 0.2, y + 0.8 * k]], top);
    if (coat) this.poly([[x - 0.22, y + 0.5], [x - 0.22, y + 0.9], [x + 0.22, y + 0.9], [x + 0.22, y + 0.5]], coat);
    this.box(x - 0.3, y + 0.82 * k, 0.09, 0.56, top);
    this.box(x + 0.21, y + 0.82 * k, 0.09, 0.56, top);
    this.box(x - 0.05, y + 1.46 * k, 0.1, 0.1, skin);
    this.oval(x, y + 1.63 * k, 0.1, 0.13, skin);
    this.oval(x, y + 1.69 * k, 0.11, 0.085, hair);
  }
  sitter(x: number, seat = 0.46) {
    const top = this.pick(["#35506b", "#7a3a30", "#54585e", "#b9a888", "#243040", "#55704f"]), skin = this.pick(["#d9a884", "#b98560", "#8a5a3c", "#e3bd9c"]), hair = this.pick(["#2a1d14", "#4a3320", "#161412", "#8a6a3c"]);
    this.poly([[x - 0.21, seat], [x - 0.23, seat + 0.5], [x - 0.08, seat + 0.6], [x + 0.08, seat + 0.6], [x + 0.23, seat + 0.5], [x + 0.21, seat]], top);
    this.oval(x, seat + 0.74, 0.1, 0.13, skin);
    this.oval(x, seat + 0.8, 0.112, 0.09, hair);
  }
  chair(x: number, col: string) {
    this.box(x - 0.23, 0.44, 0.46, 0.06, col);
    this.box(x - 0.22, 0.5, 0.44, 0.42, col);
    this.box(x - 0.2, 0, 0.04, 0.44, "#33363a");
    this.box(x + 0.16, 0, 0.04, 0.44, "#33363a");
  }
  table(x: number, w: number, top = "#a98a62", h = 0.74, leg = "#3a3a3c") {
    this.box(x, h - 0.06, w, 0.06, top);
    this.box(x + 0.06, 0, 0.06, h - 0.06, leg);
    this.box(x + w - 0.12, 0, 0.06, h - 0.06, leg);
  }
  screen(x: number, y: number, w: number, h: number, lit = "#6d93b8") {
    this.box(x - 0.03, y - 0.03, w + 0.06, h + 0.06, "#17191b");
    this.box(x, y, w, h, lit);
  }
  lampStand(x: number) {
    this.box(x - 0.015, 0, 0.03, 1.4, "#2c2c2c");
    this.poly([[x - 0.2, 1.38], [x - 0.11, 1.68], [x + 0.11, 1.68], [x + 0.2, 1.38]], "#fff2cf");
  }
}

type Draw = (p: Pen) => void;
const wash = (p: Pen, wall: string, base = "#5a5048") => {
  p.box(0, 0, CELL_M, CELL_WALL_H, wall);
  p.box(0, 0, CELL_M, 0.12, base);
  const g = p.g, gr = g.createLinearGradient(0, p.oy, 0, p.oy + CH);
  gr.addColorStop(0, "rgba(0,0,0,0.16)");
  gr.addColorStop(0.25, "rgba(0,0,0,0)");
  gr.addColorStop(0.8, "rgba(0,0,0,0)");
  gr.addColorStop(1, "rgba(0,0,0,0.22)");
  g.fillStyle = gr;
  g.fillRect(p.ox, p.oy, CW, CH);
};

// [far wall A, far wall B, furniture A, furniture B]
const DRAW: Record<RoomRow, [Draw, Draw, Draw, Draw]> = {
  office: [
    (p) => {
      wash(p, "#c8c1b2");
      p.door(0.35, "#7a5638", true);
      p.shelf(2.4, 0, 1.5, 2.1, 5);
      p.frame(1.55, 1.5, 0.5, 0.62, "#3a2a1c", "#d8dccf");
      p.frame(4.15, 1.5, 0.45, 0.55, "#2b2b2b", "#a8b8c0");
    },
    (p) => {
      wash(p, "#b9c0c0");
      p.board(0.5, 1.0, 2.0, 1.1, false);
      for (let i = 0; i < 3; i++) {
        p.box(3.0 + i * 0.5, 0, 0.46, 1.32, "#85898c");
        for (let k = 0; k < 4; k++) p.box(3.04 + i * 0.5, 0.06 + k * 0.32, 0.38, 0.27, "#9aa0a3");
      }
      p.frame(3.2, 1.65, 0.9, 0.6, "#b08a4a", "#546e7c");
    },
    (p) => {
      p.table(0.5, 1.7, "#8f6f4b");
      p.box(1.7, 0.0, 0.45, 0.68, "#7a5f42");
      p.screen(0.85, 0.86, 0.62, 0.38, "#3c4c5a");
      p.box(1.1, 0.74, 0.12, 0.1, "#202224");
      p.sitter(1.9, 0.5);
      p.chair(1.9, "#26292d");
      p.lampStand(3.4);
      p.plant(4.2, 1.2);
    },
    (p) => {
      p.chair(0.6, "#31414f");
      p.chair(1.3, "#31414f");
      p.box(2.1, 0, 1.6, 0.74, "#6f573e");
      p.box(2.1, 0.7, 1.6, 0.06, "#9c7d58");
      p.screen(2.5, 0.86, 0.6, 0.36, "#2c3640");
      for (let i = 0; i < 4; i++) p.box(3.3 + (i % 2) * 0.05, 0.76 + i * 0.05, 0.3, 0.045, p.pick(["#e4e0d4", "#7a2e2a", "#2f4a6b"]));
      p.plant(4.3, 1.6);
    },
  ],
  class: [
    (p) => {
      wash(p, "#cdc7b8");
      p.board(0.5, 0.95, 3.2, 1.2, true);
      p.door(3.85, "#8a6844", true);
    },
    (p) => {
      wash(p, "#bfc6c6");
      p.frame(0.4, 1.1, 1.6, 1.1, "#a2834f", "#b98f58");
      for (let i = 0; i < 8; i++) p.box(0.5 + (i % 4) * 0.37, 1.25 + Math.floor(i / 4) * 0.45, 0.27, 0.34, p.pick(["#f1efe6", "#e4c55a", "#8db6cf", "#d88a7a"]));
      p.frame(2.4, 1.15, 2.1, 1.25, "#d4d4d0", "#eef2f4");
      p.box(2.55, 1.35, 1.1, 0.12, "#2a5a8a");
      p.box(2.55, 1.6, 1.5, 0.07, "#8a9299");
      p.box(2.55, 1.75, 1.3, 0.07, "#8a9299");
    },
    (p) => {
      for (let i = 0; i < 3; i++) {
        const x = 0.15 + i * 1.6;
        if (p.r() < 0.75) p.sitter(x + 0.35);
        if (p.r() < 0.6) p.sitter(x + 1.0);
        p.table(x, 1.35, "#c2a980", 0.75, "#5c6064");
        p.box(x + 0.15, 0.76, 0.3, 0.18, "#9ba3aa");
      }
    },
    (p) => {
      p.box(0.4, 0, 0.62, 1.12, "#6b4b30");
      p.box(0.34, 1.1, 0.74, 0.06, "#8a6544");
      p.person(1.35);
      for (let i = 0; i < 3; i++) {
        p.chair(2.4 + i * 0.85, "#3f5a6e");
        if (p.r() < 0.5) p.sitter(2.4 + i * 0.85);
      }
    },
  ],
  dorm: [
    (p) => {
      wash(p, "#cfc6b2", "#6b5236");
      p.box(0.3, 0, 2.15, 0.2, "#5d4128");
      p.box(0.3, 1.35, 2.15, 0.14, "#a27c4e");
      p.box(0.35, 1.49, 2.05, 0.22, p.pick(["#3f5f86", "#7d3c48", "#4b6b52"]));
      p.box(0.3, 0, 0.1, 2.0, "#a27c4e");
      p.box(2.35, 0, 0.1, 2.0, "#a27c4e");
      p.poster(2.8, 1.2, 0.7, 0.95);
      p.poster(3.7, 1.35, 0.55, 0.75);
      p.frame(0.8, 0.6, 1.0, 0.6, "#3b3026", "#6b7a80");
    },
    (p) => {
      wash(p, "#c2c6c2", "#6b5236");
      p.box(0.2, 0, 1.6, 2.1, "#a67f52");
      p.box(0.98, 0.1, 0.04, 1.9, "#7d5c38");
      p.box(0.85, 1.0, 0.04, 0.2, "#3a3028");
      p.box(1.1, 1.0, 0.04, 0.2, "#3a3028");
      p.poster(2.2, 1.1, 0.8, 1.05);
      p.door(3.5, "#8a623c");
      for (let i = 0; i < 12; i++) p.oval(0.2 + i * 0.4, 2.65 - Math.abs(((i * 0.4) % 1.6) - 0.8) * 0.2, 0.05, 0.05, "#fff0b8");
    },
    (p) => {
      p.table(0.4, 1.5, "#b08a58", 0.76, "#8a6a42");
      p.box(1.45, 0, 0.42, 0.7, "#a27c4e");
      p.screen(0.75, 0.86, 0.48, 0.3, "#54708a");
      p.chair(1.05, "#7a5c3a");
      if (p.r() < 0.9) p.sitter(1.05);
      p.box(1.55, 0.76, 0.03, 0.35, "#333");
      p.poly([[1.42, 1.1], [1.48, 1.25], [1.66, 1.25], [1.72, 1.1]], "#ffe7b0");
      p.oval(3.2, 0.3, 0.55, 0.32, "#6b3f6e");
      p.plant(4.4, 0.9);
    },
    (p) => {
      p.box(0.6, 0, 2.2, 0.5, "#8f6c42");
      p.box(0.6, 0.45, 2.2, 0.22, "#5a7aa0");
      p.box(0.65, 0.66, 0.55, 0.13, "#eceae2");
      p.box(3.3, 0, 0.75, 0.95, "#e7e7e4");
      p.box(3.3, 0.6, 0.75, 0.02, "#b8b8b4");
      p.person(4.4);
    },
  ],
  lab: [
    (p) => {
      wash(p, "#cfd4d3", "#43484c");
      for (let i = 0; i < 3; i++) {
        p.box(0.2 + i * 1.5, 1.35, 1.35, 0.9, "#e2e2dc");
        for (let k = 0; k < 8; k++) p.box(0.28 + i * 1.5 + k * 0.15, 1.42, 0.09, 0.15 + p.r() * 0.22, p.pick(["#7a4a1e", "#dfe9ee", "#3f7fae", "#c9a24a", "#efefef", "#4f8a5a"]));
        for (let k = 0; k < 8; k++) p.box(0.28 + i * 1.5 + k * 0.15, 1.84, 0.09, 0.12 + p.r() * 0.22, p.pick(["#7a4a1e", "#dfe9ee", "#3f7fae", "#b84a3a", "#efefef"]));
      }
      p.box(0, 0, CELL_M, 0.85, "#b6a88e");
      p.box(0, 0.85, CELL_M, 0.06, "#26292b");
    },
    (p) => {
      wash(p, "#c6cccb", "#43484c");
      p.box(0.3, 0, 1.9, 2.35, "#d9dcd8");
      p.box(0.45, 0.95, 1.6, 0.95, "#7f95a0");
      p.box(0.45, 0.95, 1.6, 0.08, "#3a4044");
      p.box(0.4, 0.1, 0.8, 0.7, "#b9bcb6");
      p.box(1.3, 0.1, 0.8, 0.7, "#b9bcb6");
      p.door(3.4, "#9aa3a6", true);
      p.box(2.6, 1.7, 0.4, 0.3, "#d8b53a");
    },
    (p) => {
      p.box(0.2, 0, 2.6, 0.86, "#c7b998");
      p.box(0.15, 0.86, 2.7, 0.06, "#1f2224");
      p.screen(0.5, 1.02, 0.5, 0.34, "#4f7f96");
      p.box(1.3, 0.92, 0.4, 0.5, "#d9dcdc");
      p.box(1.38, 1.05, 0.24, 0.2, "#33424a");
      for (let i = 0; i < 4; i++) p.box(1.95 + i * 0.17, 0.92, 0.08, 0.16 + p.r() * 0.16, p.pick(["#cfe3ea", "#3f7fae", "#c98a3a", "#5a9a6a"]));
      p.person(3.4, 0, "#e9ebea");
      p.box(4.2, 0, 0.05, 0.6, "#555");
      p.box(4.05, 0.6, 0.35, 0.06, "#23272a");
    },
    (p) => {
      p.box(1.4, 0, 3.0, 0.86, "#aeb4b4");
      p.box(1.35, 0.86, 3.1, 0.06, "#2a2d2f");
      p.box(1.5, 0.92, 0.08, 0.9, "#8d9498");
      p.box(4.2, 0.92, 0.08, 0.9, "#8d9498");
      p.box(1.5, 1.55, 2.8, 0.06, "#8d9498");
      for (let i = 0; i < 9; i++) p.box(1.7 + i * 0.28, 1.61, 0.15, 0.14 + p.r() * 0.2, p.pick(["#efefef", "#7a4a1e", "#3f7fae", "#b84a3a"]));
      p.box(2.2, 0.92, 0.12, 0.4, "#e8e8e8");
      p.box(2.1, 0.92, 0.4, 0.06, "#e8e8e8");
      p.person(0.7, 0, "#e9ebea");
    },
  ],
  library: [
    (p) => {
      wash(p, "#b59f7e", "#3f2c1c");
      for (let i = 0; i < 3; i++) p.shelf(0.05 + i * 1.6, 0, 1.5, 2.5, 6, "#5d4128");
      p.box(0, 2.5, CELL_M, 0.16, "#6f4e30");
    },
    (p) => {
      wash(p, "#cfc3aa", "#3f2c1c");
      p.shelf(0.1, 0, 1.7, 2.3, 6);
      p.frame(2.2, 1.2, 1.0, 1.2, "#8a6a30", "#4b5f5a");
      p.oval(2.7, 1.75, 0.25, 0.3, "#b8a68a");
      p.shelf(3.5, 0, 1.2, 1.2, 3);
    },
    (p) => {
      // stacks, end on
      for (const x of [0.2, 1.75, 3.3]) {
        p.shelf(x, 0, 1.2, 2.15, 5, "#6b4c30");
        p.box(x + 0.45, 1.55, 0.3, 0.18, "#e9e4d6");
      }
    },
    (p) => {
      p.sitter(1.0);
      p.sitter(2.0);
      p.table(0.4, 2.3, "#7d5430", 0.76, "#4a3020");
      for (const x of [0.9, 2.1]) {
        p.box(x - 0.015, 0.76, 0.03, 0.36, "#8a6a30");
        p.poly([[x - 0.18, 1.06], [x - 0.14, 1.2], [x + 0.14, 1.2], [x + 0.18, 1.06]], "#3f7a56");
      }
      p.box(1.3, 0.77, 0.3, 0.06, "#ece6d8");
      p.person(3.6);
      p.box(4.2, 0, 0.5, 0.95, "#6b4c30");
      p.books(4.22, 0.95, 0.46, 0.3);
    },
  ],
  lobby: [
    (p) => {
      wash(p, "#b08d63", "#3a3028");
      for (let i = 0; i < 24; i++) p.box(i * 0.2, 0.12, 0.03, 3.2, "#8a6a45");
      p.frame(0.9, 1.35, 1.4, 1.0, "#e8e2d4", "#0a304e");
      p.box(1.15, 1.75, 0.9, 0.1, "#f0f0ea");
      p.box(1.3, 1.95, 0.6, 0.06, "#f0f0ea");
      p.box(2.9, 0, 1.0, 2.3, "#d9d4c8");
      p.box(2.98, 0, 0.84, 2.2, "#6f8590");
      p.box(3.39, 0, 0.04, 2.2, "#d9d4c8");
      p.box(4.2, 2.35, 0.4, 0.16, "#b2312b");
    },
    (p) => {
      wash(p, "#d9d3c6", "#8a8378");
      p.screen(0.4, 1.25, 1.35, 0.78, "#4b7db0");
      p.box(0.5, 1.4, 0.7, 0.1, "#e9eef2");
      // stair going up
      for (let i = 0; i < 10; i++) p.box(2.2 + i * 0.24, 0, 0.24, 0.2 + i * 0.19, "#a79b88");
      for (let i = 0; i < 10; i++) p.box(2.22 + i * 0.24, 0.2 + i * 0.19, 0.03, 0.95, "#55595c");
      p.poly([[2.2, 1.12], [2.2, 1.2], [4.6, 3.1], [4.6, 3.02]], "#6b4a2e");
    },
    (p) => {
      p.box(0.2, 0, 1.9, 0.42, "#27557d");
      p.box(0.2, 0.42, 1.9, 0.36, "#2f628c");
      p.box(0.1, 0, 0.16, 0.62, "#224a6e");
      p.box(2.04, 0, 0.16, 0.62, "#224a6e");
      if (p.r() < 1) p.sitter(0.8, 0.44);
      p.table(2.5, 0.8, "#c9b48c", 0.42);
      p.plant(3.7, 1.8);
      p.person(4.35);
    },
    (p) => {
      p.person(0.6);
      p.person(1.15);
      p.box(2.0, 0, 2.2, 1.05, "#8a6844");
      p.box(1.92, 1.05, 2.36, 0.06, "#e2dccd");
      p.box(2.2, 0.15, 1.8, 0.75, "#0a304e");
      p.sitter(3.0, 0.8);
      p.screen(3.4, 1.15, 0.45, 0.3, "#27323a");
    },
  ],
  gym: [
    (p) => {
      wash(p, "#c9ccc8", "#0a304e");
      p.box(0, 0, CELL_M, 1.7, "#0f3d63");
      p.box(0, 1.7, CELL_M, 0.06, "#e9e9e4");
      for (let i = 0; i < 3; i++) p.poly([[0.5 + i * 1.5, 3.2], [1.4 + i * 1.5, 3.2], [1.4 + i * 1.5, 2.2], [0.95 + i * 1.5, 2.0], [0.5 + i * 1.5, 2.2]], i % 2 ? "#0a304e" : "#e9e9e4");
    },
    (p) => {
      wash(p, "#bfc4c4", "#33383c");
      for (let i = 0; i < 6; i++) p.box(0, 0.2 + i * 0.3, CELL_M, 0.05, "#7d6a4c");
      p.box(0, 0, CELL_M, 0.2, "#4a4f52");
      p.frame(1.4, 2.1, 2.0, 0.9, "#1b1d1f", "#26343f");
      p.box(1.7, 2.4, 0.5, 0.35, "#e0662a");
      p.box(2.5, 2.4, 0.5, 0.35, "#e0662a");
    },
    (p) => {
      for (const x of [0.2, 1.8, 3.4]) {
        p.box(x, 0, 1.15, 0.2, "#26292c");
        p.box(x + 0.95, 0.2, 0.08, 1.05, "#3a3f44");
        p.box(x + 0.75, 1.2, 0.35, 0.22, "#20262b");
        if (p.r() < 0.75) p.person(x + 0.5, 0.2);
      }
    },
    (p) => {
      p.box(0.3, 0, 0.08, 2.1, "#33383c");
      p.box(1.9, 0, 0.08, 2.1, "#33383c");
      p.box(0.1, 1.3, 2.1, 0.05, "#9aa0a4");
      p.box(0.12, 1.1, 0.1, 0.45, "#191b1d");
      p.box(2.06, 1.1, 0.1, 0.45, "#191b1d");
      p.box(2.8, 0, 1.6, 0.1, "#2a2d30");
      p.box(2.8, 0.7, 1.6, 0.1, "#2a2d30");
      for (let i = 0; i < 6; i++) p.oval(2.95 + i * 0.26, 0.86, 0.1, 0.1, "#16181a");
      p.person(1.1);
    },
  ],
  shop: [
    (p) => {
      wash(p, "#c4a884", "#33281e");
      for (let k = 0; k < 4; k++) {
        p.box(0.1, 0.3 + k * 0.55, 2.9, 0.05, "#6b4c30");
        for (let i = 0; i < 18; i++) p.box(0.15 + i * 0.16, 0.35 + k * 0.55, 0.12, 0.16 + p.r() * 0.24, p.pick(["#b8402f", "#e0b04a", "#2f6b8a", "#e9e4d6", "#4f7a4a", "#8a3a5a"]));
      }
      p.box(3.3, 1.3, 1.3, 1.0, "#1d1f20");
      for (let i = 0; i < 5; i++) p.box(3.4, 1.45 + i * 0.16, 0.5 + p.r() * 0.5, 0.05, "#e8e0cc");
    },
    (p) => {
      wash(p, "#9c5a44", "#2a2018");
      for (let y = 0; y < 24; y++) p.box(0, 0.12 + y * 0.145, CELL_M, 0.012, "#b98a74");
      p.box(0.4, 1.55, 3.4, 1.0, "#15181a");
      for (let i = 0; i < 4; i++) {
        p.box(0.55 + i * 0.82, 2.3, 0.6, 0.12, "#e0b04a");
        for (let k = 0; k < 4; k++) p.box(0.55 + i * 0.82, 1.65 + k * 0.14, 0.35 + p.r() * 0.3, 0.05, "#ded6c4");
      }
    },
    (p) => {
      p.sitter(0.5);
      p.sitter(1.6);
      p.table(0.6, 0.9, "#a5774a", 0.75, "#26282a");
      p.person(2.6);
      p.sitter(3.4);
      p.table(3.5, 0.9, "#a5774a", 0.75, "#26282a");
      p.chair(4.5, "#26282a");
    },
    (p) => {
      p.box(0.3, 0, 2.6, 1.05, "#7a5638");
      p.box(0.25, 1.05, 2.7, 0.06, "#e2dccd");
      p.box(0.5, 0.35, 1.2, 0.6, "#f2e2b8");
      p.box(1.9, 1.11, 0.35, 0.3, "#3a3f44");
      p.person(1.3, 0.12);
      p.person(3.5);
      for (const x of [0.8, 1.6, 2.4]) {
        p.box(x - 0.01, 1.95, 0.02, 0.45, "#222");
        p.oval(x, 1.92, 0.12, 0.1, "#ffe6b0");
      }
    },
  ],
};

let sheet: THREE.CanvasTexture | null = null;

/** The room sheet (made once, kept for the session like the facade textures). */
export function roomSheet(): THREE.CanvasTexture {
  if (sheet) return sheet;
  const c = document.createElement("canvas");
  c.width = CW * ROOM_COLS;
  c.height = CH * ROOM_ROWS.length;
  const g = c.getContext("2d")!;
  ROOM_ROWS.forEach((row, j) =>
    DRAW[row].forEach((d, i) => {
      g.save();
      g.beginPath();
      g.rect(i * CW, j * CH, CW, CH);
      g.clip();
      d(new Pen(g, i * CW, j * CH, i < 2 ? CELL_WALL_H : CELL_FURN_H, rng(j * 37 + i * 11 + 5)));
      g.restore();
    }),
  );
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.premultiplyAlpha = true;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 1;
  sheet = t;
  return t;
}
