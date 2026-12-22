import type { Art, } from "./ny-art";
import type { Kit } from "./ny-kit";
import { SOLIDS, WEDGE, type Solid } from "./ny-layout";

// Draws one entry of the layout list. Low walls (1.2 m) stand where a bird can walk north of them.
const CUT = 1.2;
const LIT = ["#ffc56b", "#ffb24a", "#ffd890", "#ff9d4d", "#ffe3a8"];
const hash = (a: number, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

const WALLS: Record<string, { base: string; up: string; cap: string }> = {
  deli: { base: "#8f2b2b", up: "#e2cfa4", cap: "#f3e4bd" },
  subway: { base: "#1c7f7b", up: "#d9dccf", cap: "#f2efe0" },
  station: { base: "#8a6f4d", up: "#cdb588", cap: "#ecd9ab" },
  bodega: { base: "#c0322f", up: "#eeb52e", cap: "#ffd55e" },
  suds: { base: "#2f9c92", up: "#f08bb0", cap: "#ffc4d8" },
};

export function createProps(k: Kit, art: Art) {
  const R = art.rects;
  const card = () => k.use("card");
  const glow = (x: number, y: number, z: number, r: number, hex: string, i = 0.5) => { k.use("glow").glow(x, y, z, r, hex, art.round, i); card(); };
  const pool = (x: number, z: number, w: number, d: number, hex: string, i = 0.4) => { k.use("glow").decal(x, z, w, d, hex, art.round, 0, 0.07, i); card(); };
  // Neon on wet ground: long streaks toward the camera.
  const streak = (x: number, z: number, w: number, d: number, hex: string, i = 0.5) => { k.use("glow").decal(x, z, w, d, hex, art.streak, 0, 0.075, i); card(); };
  const pic = (name: string, x: number, y: number, z: number, w: number, h: number, lean = 0) => { k.use("sign").pic(x, y, z, w, h, R[name], "#ffffff", lean); card(); };
  const print = (name: string, x: number, y: number, z: number, w: number, h: number, lean = 0, hex = "#ffffff") => { k.use("print").pic(x, y, z, w, h, R[name], hex, lean); card(); };
  const flat = (name: string, x: number, z: number, w: number, d: number, ry = 0, y = 0.055, hex = "#ffffff") => { k.use("print").decal(x, z, w, d, hex, R[name], ry, y); card(); };
  const lit = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: string) => { k.use("lit").box(x0, y0, z0, x1, y1, z1, hex); card(); };
  const bulb = (x: number, y: number, z: number, r: number, hex: string, set = "lit") => { k.use(set).ball(x, y, z, r, r, r, hex, 6); card(); };

  // Window with a frame and a sill on a wall that faces +z at z = 0.
  const win = (x: number, y: number, w: number, h: number, seed: number, trim: string, on = 0.72) => {
    k.box(x - w / 2 - 0.08, y - 0.08, 0, x + w / 2 + 0.08, y + h + 0.08, 0.07, trim);
    const L = hash(seed, 3) < on;
    if (L) k.use("lit");
    const c = L ? LIT[Math.floor(hash(seed, 7) * LIT.length)] : "#26324e";
    k.quad([x - w / 2, y, 0.08], [x + w / 2, y, 0.08], [x + w / 2, y + h, 0.08], [x - w / 2, y + h, 0.08], c, undefined, 1, 0.62);
    card();
    k.small(() => {
      k.box(x - 0.025, y, 0.08, x + 0.025, y + h, 0.11, trim);
      k.box(x - w / 2, y + h * 0.5, 0.08, x + w / 2, y + h * 0.5 + 0.05, 0.11, trim);
      if (L && hash(seed, 9) < 0.3) { k.box(x - 0.1, y, 0.085, x + 0.12, y + h * 0.42, 0.1, "#5a2c22"); k.ball(x + 0.03, y + h * 0.5, 0.1, 0.1, 0.1, 0.03, "#5a2c22", 6); }
    });
    k.box(x - w / 2 - 0.14, y - 0.16, 0, x + w / 2 + 0.14, y - 0.06, 0.18, trim);
  };
  const bulbRow = (x0: number, x1: number, y: number, z: number, step = 0.32) => {
    const n = Math.round((x1 - x0) / step);
    for (let i = 0; i <= n; i++) bulb(x0 + ((x1 - x0) * i) / n, y, z, 0.065, "#ffe9a8", i % 2 ? "bulbA" : "bulbB");
  };
  const lamp = (x: number, z: number, hex = "#ffc76e") => {
    k.cyl(x, 0, z, 0.16, 0.3, 0.1, "#263a38", 8); k.cyl(x, 0.3, z, 0.05, 2.5, 0.04, "#263a38", 6);
    k.cyl(x, 2.5, z, 0.09, 2.86, 0.17, "#fff", 6, "#263a38"); k.use("lit").cyl(x, 2.52, z, 0.1, 2.84, 0.175, hex, 6); card();
    k.cyl(x, 2.85, z, 0.22, 3.05, 0.02, "#263a38", 6);
    glow(x, 2.7, z, 1, hex, 0.5); pool(x, z + 0.3, 5, 4, hex, 0.34); streak(x, z + 1.3, 0.7, 3, hex, 0.4);
  };
  const tank = (x: number, y: number, z: number, r: number, h: number, legs: number) => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.bar([x + a * r * 0.7, y, z + b * r * 0.7], [x + a * r * 0.55, y + legs, z + b * r * 0.55], 0.05, "#3a2c28");
    k.bar([x - r * 0.65, y + legs * 0.2, z + r * 0.68], [x + r * 0.6, y + legs * 0.9, z + r * 0.6], 0.03, "#3a2c28");
    k.cyl(x, y + legs, z, r, y + legs + h, r * 0.94, "#a9683c", 14); 
    for (const t of [0.15, 0.5, 0.85]) k.cyl(x, y + legs + h * t, z, r * 1.02, y + legs + h * t + 0.05, r * 1.01, "#4a3028", 14);
    k.cyl(x, y + legs + h, z, r * 1.12, y + legs + h + r * 0.75, 0.03, "#5c4a48", 14);
  };
  const ac = (x: number, y: number, z: number) => { k.box(x - 0.35, y, z - 0.28, x + 0.35, y + 0.42, z + 0.28, "#9aa3a8", 0.04); k.cyl(x, y + 0.42, z, 0.2, y + 0.45, 0.2, "#3d454c", 8); };
  const plant = (x: number, y: number, z: number, r: number, i: number) => { const g = ["#5f9a4c", "#3f8056", "#87ad4a"][i % 3]; k.ball(x, y + r * 0.7, z, r, r * 0.9, r, g, 7); k.small(() => { if (i % 2) k.ball(x + r * 0.5, y + r * 1.3, z + r * 0.4, r * 0.3, r * 0.3, r * 0.3, ["#ff7d9a", "#ffd05a", "#ffffff"][i % 3], 5); }); };
  const cat = (x: number, y: number, z: number, body: string) => {
    k.ball(x, y + 0.17, z, 0.27, 0.18, 0.18, body, 9); k.ball(x + 0.22, y + 0.34, z + 0.08, 0.15, 0.14, 0.14, body, 8);
    for (const e of [-0.07, 0.07]) { k.cyl(x + 0.22 + e, y + 0.43, z + 0.08, 0.055, y + 0.57, 0.005, body, 4); k.ball(x + 0.22 + e * 0.8, y + 0.36, z + 0.21, 0.025, 0.035, 0.015, "#d9ff6a", 5); }
    k.ball(x - 0.05, y + 0.17, z + 0.14, 0.09, 0.12, 0.06, "#fff3e0", 6);
  };
  const letters = (x: number, y: number, z: number) => glow(x, y, z, 0.7, "#ff5a78", 0.4);

  const wall = (s: Solid) => {
    if (s.v === "deliback") {
      k.box(s.x0, 0, s.z0, s.x1, 3.4, s.z1, "#e2cfa4", 0.06, "#6b2a26");
      k.box(s.x0, 0, s.z1, s.x1, 1.1, s.z1 + 0.04, "#8f2b2b");
      k.box(s.x0, 2.75, s.z1, s.x1, 2.9, s.z1 + 0.14, "#6b4128");
      pic("deli", 11, 2.15, s.z1 + 0.35, 4.6, 1.42, 0.3); pic("menu", 7.5, 1.25, s.z1 + 0.06, 2, 0.95); 
      for (let i = 0; i < 9; i++) { const x = 13.9 + (i % 5) * 0.4, l = 0.5 + hash(i) * 0.4; if (i > 4) break; k.bar([x, 2.75, s.z1 + 0.25], [x, 2.5, s.z1 + 0.25], 0.012, "#e8dcc0"); k.cyl(x, 2.5 - l, s.z1 + 0.25, 0.08, 2.5, 0.1, ["#b0452f", "#8a2f2c", "#c9683f"][i % 3], 7); }
      k.box(13.4, 1.3, s.z1, 15.6, 1.4, s.z1 + 0.35, "#6b4128");
      for (let i = 0; i < 7; i++) k.cyl(13.6 + i * 0.29, 1.4, s.z1 + 0.18, 0.1, 1.72, 0.1, ["#9ac23c", "#6fae44", "#e0b94a"][i % 3], 7, "#c03a2c");
      glow(11, 2.6, s.z1 + 0.6, 2.8, "#7dff4d", 0.28); streak(11, s.z1 + 2.1, 3.4, 3.2, "#7dff4d", 0.3);
      return;
    }
    const w = WALLS[s.v], thinX = s.x1 - s.x0 < s.z1 - s.z0;
    k.box(s.x0, 0, s.z0, s.x1, CUT - 0.1, s.z1, w.up);
    k.box(s.x0 - 0.03, 0, s.z0 - 0.03, s.x1 + 0.03, 0.5, s.z1 + 0.03, w.base, 0.02);
    k.box(s.x0 - 0.05, CUT - 0.1, s.z0 - 0.05, s.x1 + 0.05, CUT, s.z1 + 0.05, w.cap, 0.025);
    const len = thinX ? s.z1 - s.z0 : s.x1 - s.x0;
    if (len < 1.4) return;
    // Pilasters break the long runs.
    const n = Math.max(1, Math.round(len / 1.9));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (thinX) { const z = s.z0 + 0.14 + (len - 0.28) * t; k.box(s.x0 - 0.07, 0, z - 0.12, s.x1 + 0.07, CUT + 0.04, z + 0.12, w.cap, 0.02); }
      else { const x = s.x0 + 0.14 + (len - 0.28) * t; k.box(x - 0.12, 0, s.z0 - 0.07, x + 0.12, CUT + 0.04, s.z1 + 0.07, w.cap, 0.02); }
    }
    // Lit windows on the south side.
    if (!thinX) k.at(0, s.z1 + 0.01, 0, () => {
      for (let i = 0; i < n; i++) {
        const x = s.x0 + 0.14 + ((len - 0.28) * (i + 0.5)) / n, ww = Math.min(1.1, len / n - 0.5);
        if (ww < 0.3) continue;
        if (s.v === "station" || s.v === "bodega" || s.v === "suds" || (s.v === "deli" && s.z1 < -12)) { k.use("lit").quad([x - ww / 2, 0.58, 0.03], [x + ww / 2, 0.58, 0.03], [x + ww / 2, 1.02, 0.03], [x - ww / 2, 1.02, 0.03], s.v === "suds" ? "#b8fff0" : "#ffc873", undefined, 1, 0.7); card(); pool(x, 1.0, 2.2, 1.7, s.v === "suds" ? "#ff9ac4" : "#ffb45a", 0.28); }
      }
    });
  };

  const taxi = (s: Solid) => {
    const alongX = s.v === "x";
    k.at((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, alongX ? Math.PI / 2 : 0, () => {
      const Y = "#f5b81c", D = "#23252d";
      k.box(-0.85, 0.22, -1.85, 0.85, 0.72, 1.85, Y, 0.1);
      k.prism([[-0.72, 0.95], [0.72, 0.95], [0.72, -1.25], [-0.72, -1.25]], 0.7, 0.78, D);
      k.box(-0.7, 0.72, -1.15, 0.7, 1.18, 0.7, D, 0.09); k.box(-0.68, 1.12, -1.1, 0.68, 1.26, 0.62, Y, 0.06);
      for (const a of [-1, 1]) { k.box(a * 0.71 - 0.02, 0.72, -0.25, a * 0.71 + 0.02, 1.15, -0.13, Y); for (let i = 0; i < 12; i++) if (i % 2) k.box(a * 0.86 - 0.012, 0.5, -1.6 + i * 0.27, a * 0.86 + 0.012, 0.6, -1.33 + i * 0.27, D); }
      for (const a of [-0.78, 0.78]) for (const z of [-1.15, 1.15]) { k.at(a, z, Math.PI / 2, () => { k.box(-0.3, 0.02, -0.1, 0.3, 0.6, 0.1, "#15161b", 0.12); }); }
      k.box(-0.8, 0.2, 1.82, 0.8, 0.36, 1.92, "#c9ced2", 0.02); k.box(-0.8, 0.2, -1.92, 0.8, 0.36, -1.82, "#c9ced2", 0.02);
      for (const a of [-0.58, 0.58]) { lit(a - 0.15, 0.44, 1.84, a + 0.15, 0.6, 1.89, "#fff0b8"); lit(a - 0.15, 0.44, -1.89, a + 0.15, 0.58, -1.84, "#ff4636"); glow(a, 0.55, 2, 0.6, "#ffe09a", 0.45); glow(a, 0.5, -1.95, 0.45, "#ff4030", 0.4); }
      lit(-0.3, 1.26, -0.42, 0.3, 1.4, -0.1, "#fff0bd"); k.use("sign").decal(0, -0.26, 0.58, 0.3, "#ffffff", R.taxi, 0, 1.41); card();
      k.use("glow").decal(0, 3.3, 2.4, 3.2, "#ffe2a0", art.round, 0, 0.07, 0.4); k.use("glow").decal(0, -2.7, 1.8, 1.8, "#ff3a2a", art.round, 0, 0.07, 0.35); card();
    });
  };

  const draw: Record<string, (s: Solid, cx: number, cz: number) => void> = {
    wall, taxi,
    showfront: (s) => {
      k.box(s.x0, 0, s.z0, s.x1, 2.6, s.z1, "#7a3048", 0.08, "#3b2434"); k.box(s.x0, 2.6, s.z0, s.x1, 2.8, s.z1 + 0.15, "#d9a84a", 0.04, "#4a2c3c");
      k.at(0, s.z1, 0, () => {
        // Three theater doors under one long canopy.
        for (let i = 0; i < 8; i++) { const x = -30.9 + i * 1.86; if (i === 0) continue; k.box(x - 0.62, 0, 0, x + 0.62, 1.5, 0.06, "#4b1b2d"); lit(x - 0.5, 0.15, 0.06, x - 0.04, 1.35, 0.09, "#ffcf7a"); lit(x + 0.04, 0.15, 0.06, x + 0.5, 1.35, 0.09, "#ffbf5e"); }
        k.box(-29.6, 1.62, 0, -17.2, 2.12, 0.62, "#a3162f", 0.05); pic("marquee", -23.4, 2.15, 0.6, 7.2, 0.95, 0.95); bulbRow(-29.5, -17.3, 2.16, 0.6); bulbRow(-29.5, -17.3, 1.6, 0.6);
        // Leaning billboards on wooden scaffolds.
        const B: [string, number, number, number, number, string][] = [["coo", -26.2, 5.4, 3.3, 2.2, "#ff3f93"], ["crumbs", -21.4, 3.3, 2.9, 2.5, "#24d5e8"], ["hoot", -18, 2.7, 3, 2.25, "#9a6bff"], ["soda", -30.4, 2.2, 2.7, 2.3, "#ffae2e"]];
        for (const [n, x, w, h, y, c] of B) {
          const l = 0.32, by = -Math.sin(l) * h;
          k.at(x, -0.35, 0, () => {
            k.box(-w / 2 - 0.1, y - 0.14, -0.12, w / 2 + 0.1, y, 0.12, "#5a3a2a", 0.02);
            for (const a of [-0.4, 0, 0.4]) { k.bar([a * w, 2.6, -0.1], [a * w, y, -0.05], 0.05, "#5a3a2a"); k.bar([a * w, 2.6, -1.4], [a * w, y + h * 0.7, by * 0.7 - 0.1], 0.04, "#5a3a2a"); }
            k.quad([w / 2 + 0.08, y, -0.03], [-w / 2 - 0.08, y, -0.03], [-w / 2 - 0.08, y + Math.cos(l) * h + 0.08, by - 0.03], [w / 2 + 0.08, y + Math.cos(l) * h + 0.08, by - 0.03], "#33222a");
            pic(n, 0, y, 0, w, h, l); glow(0, y + h * 0.45, 0.5, w * 0.95, c, 0.3);
          });
          streak(x, 3.1, w * 0.95, 5.6, c, 0.62); pool(x, 1.8, w * 1.6, 4.6, c, 0.32);
        }
        streak(-23.4, 1.6, 10, 2.6, "#ffd98a", 0.4);
      });
    },
    showside: (s, cx, cz) => {
      k.box(s.x0, 0, s.z0, s.x1, 3.2, s.z1, "#3d4a74", 0.08, "#2b3050"); k.box(s.x0, 3.2, s.z0, s.x1 + 0.12, 3.4, s.z1, "#8d97bd", 0.04, "#343a5e");
      k.at(s.x1, cz, Math.PI / 2, () => { for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) win(-3.9 + i * 1.55, 0.55 + r * 1.35, 0.75, 0.9, i * 3 + r * 17, "#8d97bd"); });
      ac(cx, 3.4, -18); ac(cx, 3.4, -13.4); tank(cx, 3.4, -15.7, 0.55, 0.9, 0.6);
    },
    stagehouse: (s, cx) => {
      k.box(s.x0, 0, s.z0, s.x1, 3.4, s.z1, "#9c4a36", 0.08, "#4a2c2a"); k.box(s.x0 - 0.08, 3.4, s.z0, s.x1 + 0.08, 3.6, s.z1 + 0.08, "#d58a5c", 0.04, "#4a3432");
      k.at(cx, s.z1, 0, () => { k.box(-0.42, 0, 0, 0.42, 1.35, 0.08, "#123b45"); pic("stage", 0, 1.55, 0.12, 1.5, 0.62, 0.2); win(-0.45, 2.4, 0.5, 0.7, 5, "#e8b48c"); win(0.45, 2.4, 0.5, 0.7, 6, "#e8b48c"); });
      for (const side of [-1, 1]) k.at(cx + side, -19, (side * Math.PI) / 2, () => {
        for (let i = 0; i < 4; i++) for (let r = 0; r < 2; r++) win(-2.7 + i * 1.75, 0.6 + r * 1.35, 0.7, 0.85, i * 5 + r * 11 + side, "#e8b48c");
        // Fire escape
        for (const y of [1.55, 2.95]) { k.box(-1.6, y, 0.02, 1.6, y + 0.05, 0.55, "#22252c"); for (let i = 0; i <= 8; i++) k.bar([-1.6 + i * 0.4, y, 0.53], [-1.6 + i * 0.4, y + 0.38, 0.53], 0.014, "#22252c"); k.bar([-1.6, y + 0.38, 0.53], [1.6, y + 0.38, 0.53], 0.02, "#22252c"); }
        k.bar([-1.2, 1.6, 0.4], [0.9, 2.95, 0.4], 0.035, "#22252c"); k.bar([-1.2, 1.6, 0.18], [0.9, 2.95, 0.18], 0.035, "#22252c");
      });
      glow(cx, 1.9, s.z1 + 0.4, 1.3, "#56e8d0", 0.35); streak(cx, s.z1 + 1.3, 1.4, 2.4, "#56e8d0", 0.45);
    },
    bleacher: (s, cx) => {
      for (let i = 0; i < 4; i++) { const z1 = s.z1 - i * 0.7, y = 0.32 * (i + 1); k.box(s.x0, 0, s.z0, s.x1, y, z1, "#c22a3c", 0.03, "#e0404a"); lit(s.x0 + 0.05, y - 0.1, z1, s.x1 - 0.05, y - 0.05, z1 + 0.02, "#ff9a8a"); }
      pool(cx, s.z1 + 0.6, 6, 2.6, "#ff4a50", 0.4);
    },
    boothback: (s, cx) => {
      k.box(s.x0, 0, s.z0, s.x1, 1.75, s.z1, "#a3162f", 0.05, "#ffd77a"); pic("tickets", cx, 1.72, s.z1 + 0.02, 2.4, 0.6, 0.35); bulbRow(s.x0 + 0.2, s.x1 - 0.2, 1.68, s.z1 + 0.05, 0.4);
      k.at(cx, s.z0, Math.PI, () => { for (const x of [-1.2, 0, 1.2]) lit(x - 0.4, 0.75, 0, x + 0.4, 1.35, 0.03, "#ffe0a0"); }); 
    },
    newsstand: (s, cx, cz) => {
      k.box(s.x0, 0, s.z0, s.x1, 1.25, s.z1, "#1f7a5a", 0.05); k.box(s.x0 - 0.12, 1.25, s.z0 - 0.1, s.x1 + 0.12, 1.42, s.z1 + 0.35, "#efe2bd", 0.05, "#2f9870");
      k.use("print").pic(cx, 0.55, s.z1 + 0.02, 2.5, 0.55, R.books); card(); pic("news", cx, 1.42, s.z1 + 0.1, 2, 0.5, 0.4);
      for (let i = 0; i < 4; i++) k.box(s.x0 + 0.2 + i * 0.6, 0, s.z1 - 0.1, s.x0 + 0.65 + i * 0.6, 0.3 + (i % 3) * 0.1, s.z1 + 0.06, "#efe9d8");
      glow(cx, 1.2, s.z1 + 0.5, 1.6, "#ffd58a", 0.25); pool(cx, s.z1 + 1, 3.6, 2.2, "#ffd58a", 0.4); void cz;
    },
    cart: (s, cx, cz) => {
      const p = s.v === "pretzel" ? ["#e2483a", "#fff0cf"] : ["#f0b62e", "#7a2f1c"];
      k.box(s.x0 + 0.1, 0.3, s.z0 + 0.1, s.x1 - 0.1, 0.95, s.z1 - 0.1, "#cfd5d6", 0.05); k.box(s.x0, 0.92, s.z0, s.x1, 1.02, s.z1, p[0], 0.03);
      for (const x of [s.x0 + 0.4, s.x1 - 0.4]) k.box(x - 0.24, 0.02, s.z1 - 0.12, x + 0.24, 0.5, s.z1, "#20222a", 0.1);
      print(s.v, cx, 0.42, s.z1 - 0.08, 1.4, 0.42);
      k.bar([cx, 1, cz], [cx, 1.75, cz], 0.03, "#e8e2d0");
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, b = ((i + 1) / 10) * 6.283; k.quad([cx + Math.sin(a) * 1.05, 1.72, cz + Math.cos(a) * 0.85], [cx + Math.sin(b) * 1.05, 1.72, cz + Math.cos(b) * 0.85], [cx, 2.1, cz], [cx, 2.1, cz], p[i % 2]); }
      for (let i = 0; i < 4; i++) k.ball(cx - 0.6 + i * 0.22, 1.08, cz + 0.2, 0.1, 0.07, 0.1, "#b86a2c", 6);
      glow(cx, 1.2, cz + 0.6, 1.2, "#ffcf80", 0.3); pool(cx, s.z1 + 0.6, 3, 1.8, "#ffcf80", 0.45);
    },
    library: (s, cx) => {
      const C = "#c9bda2", D = "#a5967a";
      k.box(s.x0, 0, s.z0, s.x1, 3.5, s.z1 - 0.7, D, 0.06, "#5d6a66"); k.box(s.x0 - 0.05, 3.3, s.z0, s.x1 + 0.05, 3.75, s.z1, C, 0.08, "#6d7d76");
      k.box(-13, 3.75, s.z0, 5, 3.95, s.z1 - 0.3, C, 0.05, "#6d7d76"); print("library", cx, 3.32, s.z1 + 0.02, 8, 0.42, 0);
      // Pediment
      k.quad([cx - 4.4, 3.75, s.z1 - 0.2], [cx + 4.4, 3.75, s.z1 - 0.2], [cx, 4.9, s.z1 - 0.4], [cx, 4.9, s.z1 - 0.4], C); k.quad([cx + 4.4, 3.75, s.z1 - 0.2], [cx + 4.4, 3.75, s.z0], [cx, 4.9, s.z0], [cx, 4.9, s.z1 - 0.4], "#6d7d76"); k.quad([cx - 4.4, 3.75, s.z0], [cx - 4.4, 3.75, s.z1 - 0.2], [cx, 4.9, s.z1 - 0.4], [cx, 4.9, s.z0], "#7e8f87");
      k.box(s.x0, 0, s.z1 - 0.7, s.x1, 0.5, s.z1, C, 0.05);
      for (let i = 0; i < 9; i++) { const x = -12.9 + i * 2.225; k.box(x - 0.34, 0.5, s.z1 - 0.66, x + 0.34, 0.66, s.z1 - 0.02, C, 0.03); k.cyl(x, 0.66, s.z1 - 0.34, 0.26, 3.08, 0.21, C, 12); k.box(x - 0.34, 3.08, s.z1 - 0.66, x + 0.34, 3.3, s.z1 - 0.02, C, 0.03); }
      for (let i = 0; i < 8; i++) { const x = -11.79 + i * 2.225; lit(x - 0.5, i === 3 || i === 4 ? 0.5 : 1, s.z1 - 0.7, x + 0.5, 2.5, s.z1 - 0.66, "#ffcf7c"); k.use("lit").ball(x, 2.5, s.z1 - 0.7, 0.5, 0.4, 0.04, "#ffcf7c", 10); card(); k.box(x - 0.03, 0.6, s.z1 - 0.66, x + 0.03, 2.9, s.z1 - 0.62, D); k.box(x - 0.5, 1.7, s.z1 - 0.66, x + 0.5, 1.76, s.z1 - 0.62, D); glow(x, 1.8, s.z1 - 0.2, 1, "#ffb95c", 0.25); }
    },
    steps: (s, cx) => {
      for (let i = 0; i < 6; i++) k.box(s.x0 + i * 0.12, 0, s.z0, s.x1 - i * 0.12, 0.165 * (i + 1), s.z1 - i * 0.5, "#b9ae96", 0.02, i % 2 ? "#cdc2a8" : "#c4b89d");
      k.box(cx - 0.9, 0.16, s.z1 - 0.5, cx + 0.9, 0.172, s.z1 - 0.02, "#a43b3b"); for (let i = 0; i < 6; i++) k.box(cx - 0.9, 0.165 * (i + 1), s.z0, cx + 0.9, 0.165 * (i + 1) + 0.012, s.z1 - i * 0.5 - 0.02, "#a43b3b");
      pool(cx, s.z1 + 0.6, 12, 3, "#ffc070", 0.3);
    },
    lion: (s, cx, cz) => {
      const L = "#d8cdb4";
      k.box(s.x0, 0, s.z0, s.x1, 0.62, s.z1, "#8f8570", 0.06); k.box(s.x0 + 0.12, 0.62, s.z0 + 0.12, s.x1 - 0.12, 0.72, s.z1 - 0.12, "#a89d85", 0.03);
      k.ball(cx, 1.05, cz - 0.35, 0.4, 0.38, 0.75, L, 10); k.ball(cx, 1.05, cz + 0.3, 0.38, 0.42, 0.42, L, 10);
      for (const a of [-0.24, 0.24]) { k.box(cx + a - 0.12, 0.72, cz + 0.4, cx + a + 0.12, 0.92, cz + 1.05, L, 0.05); k.ball(cx + a * 1.3, 0.9, cz - 0.75, 0.2, 0.24, 0.32, L, 8); }
      for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283; k.ball(cx + Math.sin(a) * 0.36, 1.52 + Math.cos(a) * 0.34, cz + 0.42, 0.19, 0.19, 0.2, "#b9a883", 6); }
      k.ball(cx, 1.52, cz + 0.55, 0.33, 0.32, 0.3, L, 10); k.ball(cx, 1.42, cz + 0.84, 0.17, 0.12, 0.12, "#efe6d0", 8); k.ball(cx, 1.49, cz + 0.95, 0.06, 0.045, 0.04, "#5b4636", 6);
      for (const a of [-0.13, 0.13]) k.ball(cx + a, 1.6, cz + 0.83, 0.035, 0.045, 0.025, "#2b2320", 5);
      // A small pigeon sits on the head.
      k.ball(cx, 1.95, cz + 0.42, 0.13, 0.11, 0.17, "#7d8ba1", 7); k.ball(cx, 2.07, cz + 0.53, 0.08, 0.08, 0.08, "#5f6d86", 6); k.cyl(cx, 2.03, cz + 0.62, 0.02, 2.08, 0.015, "#ffb53d", 4);
      pool(cx, cz + 1.7, 3.4, 2.4, "#ffd9a0", 0.35);
    },
    readtable: (s, cx, cz) => {
      k.box(s.x0, 0.62, s.z0, s.x1, 0.72, s.z1, "#8a5230", 0.03); for (const x of [s.x0 + 0.15, s.x1 - 0.15]) k.box(x - 0.08, 0, s.z0 + 0.15, x + 0.08, 0.62, s.z1 - 0.15, "#5e3620");
      for (const x of [cx - 0.75, cx + 0.75]) { k.cyl(x, 0.72, cz, 0.1, 0.76, 0.08, "#b98d3e", 8); k.bar([x, 0.75, cz], [x, 1.02, cz], 0.02, "#b98d3e"); k.use("lit").cyl(x, 1, cz, 0.2, 1.13, 0.1, "#3fce8a", 8); card(); glow(x, 1, cz, 0.7, "#7dffb8", 0.35); }
      k.box(cx - 0.2, 0.72, cz - 0.1, cx + 0.2, 0.78, cz + 0.2, "#c64a3c"); k.box(cx - 0.14, 0.78, cz - 0.06, cx + 0.2, 0.84, cz + 0.16, "#3d6f9c"); pool(cx, cz + 0.9, 3.8, 2.2, "#8dffc0", 0.22);
    },
    bookcase: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x1, 1.35, s.z1, "#6d4128", 0.04); for (const r of [1, -1]) k.at(cx + r * 0.3, cz, (r * Math.PI) / 2, () => print("books", 0, 0.2, 0.01, 1.6, 0.95)); },
    delicounter: (s, cx) => {
      k.box(s.x0, 0, s.z0, s.x1, 0.62, s.z1, "#8f2b2b", 0.04); k.box(s.x0, 0.95, s.z0, s.x1, 1.05, s.z1 - 0.25, "#efe3c4", 0.03);
      k.use("print").pic(cx, 0.1, s.z1 + 0.01, 5.2, 0.42, R.shelf, "#c8c8c8"); card();
      lit(s.x0 + 0.1, 0.62, s.z0 + 0.1, s.x1 - 0.1, 0.66, s.z1 - 0.08, "#fff0c0");
      for (let i = 0; i < 12; i++) { const x = s.x0 + 0.35 + i * 0.44; if (i % 3 === 0) k.ball(x, 0.76, s.z1 - 0.28, 0.18, 0.11, 0.15, "#d98a7a", 7); else if (i % 3 === 1) { k.ball(x, 0.74, s.z1 - 0.28, 0.17, 0.09, 0.12, "#e4a64a", 7); } else k.box(x - 0.14, 0.66, s.z1 - 0.4, x + 0.14, 0.84, s.z1 - 0.16, "#f4d26a", 0.02); }
      for (const x of [s.x0 + 0.04, s.x1 - 0.04]) k.box(x - 0.04, 0.6, s.z0, x + 0.04, 0.96, s.z1, "#efe3c4");
      // Coffee machine, at the job spot
      k.box(11.9, 1.05, s.z0 + 0.1, 12.9, 1.65, s.z0 + 0.6, "#b9c2c6", 0.06, "#d13a34"); k.cyl(12.4, 1.05, s.z0 + 0.72, 0.09, 1.25, 0.11, "#fff", 8); lit(12.05, 1.45, s.z0 + 0.6, 12.2, 1.55, s.z0 + 0.63, "#58ff9a");
      pool(cx, s.z1 + 0.8, 8, 2.8, "#ffd48a", 0.35);
    },
    delibooth: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x0 + 0.45, 1.05, s.z1, "#d13a34", 0.06); k.box(s.x1 - 0.45, 0, s.z0, s.x1, 1.05, s.z1, "#d13a34", 0.06); k.box(s.x0 + 0.45, 0, s.z0 + 0.1, s.x0 + 0.85, 0.45, s.z1, "#a32a2c", 0.04); k.box(s.x1 - 0.85, 0, s.z0 + 0.1, s.x1 - 0.45, 0.45, s.z1, "#a32a2c", 0.04); k.box(s.x0 + 0.9, 0.6, s.z0 + 0.2, s.x1 - 0.9, 0.68, s.z1 - 0.1, "#f2ead2", 0.03); k.box(cx - 0.1, 0, cz - 0.1, cx + 0.1, 0.6, cz + 0.1, "#777"); k.cyl(cx - 0.15, 0.68, cz - 0.3, 0.05, 0.86, 0.04, "#d13a34", 6); k.cyl(cx + 0.05, 0.68, cz - 0.3, 0.05, 0.86, 0.04, "#f0c040", 6); },
    delitable: (s, cx, cz) => { k.box(s.x0, 0.62, s.z0, s.x1, 0.7, s.z1, "#f2ead2", 0.04); k.cyl(cx, 0, cz, 0.35, 0.62, 0.1, "#55585e", 8); for (let i = 0; i < 5; i++) { const a = i * 1.26; k.cyl(cx + Math.sin(a) * 0.38, 0.7, cz + Math.cos(a) * 0.38, 0.15, 0.8, 0.13, ["#c9782c", "#e0a04a", "#7a4a22"][i % 3], 8); } },
    barrel: (s, cx, cz) => { k.cyl(cx, 0, cz, 0.32, 0.5, 0.4, "#8a5a34", 10); k.cyl(cx, 0.5, cz, 0.4, 0.95, 0.33, "#8a5a34", 10, "#5f8f3a"); for (const y of [0.22, 0.72]) k.cyl(cx, y, cz, 0.4, y + 0.06, 0.4, "#3c3f46", 10); for (let i = 0; i < 4; i++) k.ball(cx + (hash(i, cz) - 0.5) * 0.36, 0.97, cz + (hash(i, 2) - 0.5) * 0.36, 0.12, 0.07, 0.07, "#8cc63e", 6); },
    tower: (s, cx) => {
      const G = "#a78667", H = "#c7a37f", y = 6.2;
      // Three stone legs with two pointed arches between them.
      for (const [a, b] of [[19.5, 21.4], [24.1, 25.9], [28.6, 30.5]]) { k.box(a, 0, s.z0, b, y, s.z1, G, 0.1); for (let i = 0; i < 9; i++) k.box(a - 0.03, 0.5 + i * 0.62, s.z1 - 0.04, b + 0.03, 0.56 + i * 0.62, s.z1 + 0.04, H); k.box(a - 0.1, 0, s.z0, b + 0.1, 0.4, s.z1 + 0.1, H, 0.05); }
      for (const m of [22.75, 27.25]) { const w = 1.35; for (let i = 0; i < 8; i++) for (const d of [-1, 1]) { const t = i / 8, u = (i + 1) / 8, xa = w * Math.cos(t * 1.4), yy = 3 + 1.9 * Math.sin((t * Math.PI) / 2), y2 = 3 + 1.9 * Math.sin((u * Math.PI) / 2); const x = m + d * xa; k.box(Math.min(x, m + d * w), yy, s.z0 + 0.2, Math.max(x, m + d * w) + 0.001, Math.max(y2, yy + 0.02), s.z1 - 0.1, G); } k.box(m - w, 4.85, s.z0 + 0.2, m + w, y, s.z1 - 0.1, G); 
        k.box(m - w, 0, s.z0 + 0.5, m + w, 1, s.z0 + 0.8, "#4b3b33", 0.03); for (let i = 0; i < 6; i++) k.box(m - w + 0.1 + i * 0.45, 0.25, s.z0 + 0.8, m - w + 0.4 + i * 0.45, 0.75, s.z0 + 0.84, i % 2 ? "#f0ede2" : "#d8452f"); lit(m - 0.1, 1, s.z0 + 0.55, m + 0.1, 1.2, s.z0 + 0.75, "#ff5a3a"); glow(m, 1.1, s.z0 + 0.9, 0.8, "#ff5a3a", 0.5); }
      k.box(s.x0 - 0.2, y, s.z0, s.x1 + 0.2, y + 0.35, s.z1 + 0.2, H, 0.08); k.box(s.x0 + 0.2, y + 0.35, s.z0, s.x1 - 0.2, y + 0.6, s.z1, G, 0.06);
      print("bridge", 25, 2.05, s.z1 + 0.06, 1.75, 0.34); 
      // Cables sweep down to the deck.
      for (const [x, d] of [[19.75, -1], [30.25, 1]]) { let py = 6.3, pz = -21; for (let i = 1; i <= 11; i++) { const t = i / 11, z = -21 + t * 10.8, yy = 1.05 + 5.25 * (1 - t) ** 2.1; k.bar([x, py, pz], [x, yy, z], 0.07, "#3c4a50"); k.bar([x, 0.9, z], [x, yy, z], 0.022, "#8fa0a5"); bulb(x, yy + 0.1, z, 0.08, "#fff0be"); if (i % 2) glow(x, yy + 0.1, z, 0.5, "#ffe2a0", 0.5); if (i > 1) for (const o of [1, 3]) k.bar([x, yy, z], [x, 0.9, z - o * 0.5], 0.012, "#8fa0a5"); py = yy; pz = z; } void d; }
      for (const m of [22.75, 27.25]) pool(m, -20, 3.4, 3, "#7fb8ff", 0.35); void cx;
    },
    river: (s) => {
      k.use("water").floor(s.x0, s.z0, s.x1, s.z1, 0.02, "#1f5f86", 5); card();
      const rail = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.1)); k.box(Math.min(x0, x1) - 0.07, 0, Math.min(z0, z1) - 0.07, Math.max(x0, x1) + 0.07, 0.14, Math.max(z0, z1) + 0.07, "#6b5a4a"); k.bar([x0, 0.88, z0], [x1, 0.88, z1], 0.05, "#c4573a"); k.bar([x0, 0.5, z0], [x1, 0.5, z1], 0.03, "#c4573a"); for (let i = 0; i <= n; i++) k.box(x0 + ((x1 - x0) * i) / n - 0.05, 0, z0 + ((z1 - z0) * i) / n - 0.05, x0 + ((x1 - x0) * i) / n + 0.05, 0.95, z0 + ((z1 - z0) * i) / n + 0.05, "#8f3c2a"); };
      if (s.v === "e") { rail(s.x0 + 0.08, -20.8, s.x0 + 0.08, s.z1); rail(s.x0, s.z1 - 0.08, s.x1, s.z1 - 0.08); }
      if (s.v === "nw") { rail(s.x1 - 0.08, -20.8, s.x1 - 0.08, s.z1); rail(s.x0, s.z1 - 0.08, s.x1, s.z1 - 0.08); }
      if (s.v === "sw") { rail(s.x1 - 0.08, s.z0, s.x1 - 0.08, s.z1); rail(s.x0, s.z0 + 0.08, s.x1, s.z0 + 0.08); rail(s.x0, s.z1 - 0.08, s.x1, s.z1 - 0.08); }
      for (let i = 0; i < 5; i++) streak(s.x0 + 0.4 + hash(i, s.z0) * (s.x1 - s.x0 - 0.8), s.z0 + 0.8 + hash(i, 5) * (s.z1 - s.z0 - 1.6), 0.35, 1.6, ["#ffd27a", "#ff7ab8", "#7ad8ff"][i % 3], 0.45);
    },
    van: (s, cx, cz) => { k.box(s.x0, 0.25, s.z0, s.x1, 1.6, s.z1 - 1, "#efe0bd", 0.1, "#d9583e"); k.box(s.x0 + 0.05, 0.25, s.z1 - 1.05, s.x1 - 0.05, 0.85, s.z1, "#d9583e", 0.1); k.box(s.x0 + 0.12, 0.8, s.z1 - 1.05, s.x1 - 0.12, 1.35, s.z1 - 0.5, "#26303c", 0.08); for (const x of [s.x0, s.x1]) for (const z of [s.z0 + 0.8, s.z1 - 0.7]) k.box(x - 0.08, 0.02, z - 0.34, x + 0.08, 0.68, z + 0.34, "#17181d", 0.06); for (const r of [-1, 1]) k.at(cx + r * 0.96, cz - 0.5, (r * Math.PI) / 2, () => print("bread", 0, 0.6, 0.01, 2.3, 0.82)); for (const a of [-0.6, 0.6]) { lit(cx + a - 0.14, 0.45, s.z1, cx + a + 0.14, 0.65, s.z1 + 0.03, "#fff0b8"); glow(cx + a, 0.55, s.z1 + 0.15, 0.6, "#ffe09a", 0.5); } pool(cx, s.z1 + 1.3, 2.8, 3, "#ffe2a0", 0.5); 
      // A giant loaf on the roof
      k.ball(cx, 1.75, cz - 0.6, 0.55, 0.36, 1.2, "#d2893c", 10); for (const z of [-1.2, -0.6, 0]) k.ball(cx, 2.02, cz + z, 0.42, 0.1, 0.09, "#f4d9a0", 7); },
    crates: (s) => { k.box(s.x0, 0, s.z0, s.x0 + 0.85, 0.75, s.z1, "#a8743f", 0.04); k.box(s.x0 + 0.9, 0, s.z0 + 0.2, s.x1, 0.95, s.z1, "#8d5c33", 0.04); k.box(s.x0 + 0.15, 0.75, s.z0 + 0.3, s.x0 + 0.95, 1.3, s.z0 + 1.1, "#bb8650", 0.04); },
    bench: (s, cx, cz) => { const ry = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[s.v] ?? 0; const len = Math.max(s.x1 - s.x0, s.z1 - s.z0); k.at(cx, cz, ry, () => { for (const x of [-len / 2 + 0.15, len / 2 - 0.15]) k.box(x - 0.06, 0, -0.32, x + 0.06, 0.42, 0.32, "#263a38"); for (let i = 0; i < 3; i++) k.box(-len / 2, 0.42, -0.2 + i * 0.18, len / 2, 0.49, -0.05 + i * 0.18, "#b5713c"); for (let i = 0; i < 2; i++) k.box(-len / 2, 0.6 + i * 0.17, -0.34, len / 2, 0.73 + i * 0.17, -0.27, "#b5713c"); for (const x of [-len / 2 + 0.15, len / 2 - 0.15]) k.box(x - 0.05, 0.4, -0.36, x + 0.05, 0.9, -0.28, "#263a38"); }); },
    trainseat: (s) => {
      const S = "#b9c3c9";
      k.box(s.x0, 0, s.z0, s.x0 + 0.3, 2.3, s.z1, S, 0.05, "#e8eef0"); k.box(s.x0 + 0.3, 0, s.z0, s.x1, 0.42, s.z1, "#e8702c", 0.05, "#f28a3c"); k.box(s.x0 + 0.3, 0.42, s.z0, s.x0 + 0.42, 0.95, s.z1, "#e8702c", 0.04);
      for (let i = 0; i < 6; i++) k.at(s.x0 + 0.3, -5.4 + i * 2.35, Math.PI / 2, () => { k.box(-0.85, 1.05, 0, 0.85, 1.85, 0.04, "#6f7d86"); lit(-0.75, 1.12, 0.04, 0.75, 1.78, 0.06, i % 3 === 1 ? "#5b77b0" : "#36507f"); });
      for (let i = 0; i < 9; i++) k.box(s.x0 + 0.42, 0.42, s.z0 + i * 1.6, s.x1, 0.55, s.z0 + i * 1.6 + 0.06, "#b9531e");
      lit(s.x0 + 0.3, 2.05, s.z0 + 0.2, s.x0 + 0.38, 2.15, s.z1 - 0.2, "#eaffff"); pool(-30, 0.5, 4.5, 16, "#d8f4ff", 0.3);
    },
    train: (s, cx) => { k.box(s.x0, 0, s.z0, s.x1, 1.1, s.z1, "#b9c3c9", 0.04, "#eef4f6"); k.box(s.x0 - 0.02, 0.3, s.z0, s.x1 + 0.03, 0.48, s.z1, "#e8702c"); k.box(s.x0 - 0.02, 0.52, s.z0, s.x1 + 0.03, 0.58, s.z1, "#2d5fae"); const n = Math.round((s.z1 - s.z0) / 1.5); for (let i = 0; i < n; i++) k.at(s.x1, s.z0 + ((i + 0.5) * (s.z1 - s.z0)) / n, Math.PI / 2, () => lit(-0.5, 0.66, 0.0, 0.5, 0.98, 0.03, "#cfefff")); pool(cx + 1.2, (s.z0 + s.z1) / 2, 2.6, s.z1 - s.z0 + 1, "#cfefff", 0.3); },
    mosaic: (s, cx) => { k.box(s.x0, 0, s.z0, s.x1, 1.3, s.z1, "#efe7d0", 0.03, "#1c7f7b"); print("mosaic", cx, 0.3, s.z1 + 0.01, 5.3, 0.88); k.at(cx, s.z0, Math.PI, () => print("mosaic", 0, 0.3, 0.01, 5.3, 0.88)); k.box(s.x0 - 0.05, 0, s.z0 - 0.05, s.x1 + 0.05, 0.22, s.z1 + 0.05, "#1c7f7b"); pic("subway", cx, 1.32, 0.15, 2.6, 0.42, 0.35); glow(cx, 1.5, 0.4, 1.4, "#fff2d0", 0.22); },
    pillar: (s, cx, cz) => { k.box(s.x0 + 0.08, 0, s.z0 + 0.08, s.x1 - 0.08, 1.95, s.z1 - 0.08, "#2c6e68", 0.05); k.box(s.x0, 0, s.z0, s.x1, 0.35, s.z1, "#1b4b48", 0.04); k.box(s.x0 - 0.05, 1.95, s.z0 - 0.05, s.x1 + 0.05, 2.15, s.z1 + 0.05, "#e9d9a0", 0.04); lit(cx - 0.3, 1.6, s.z1 - 0.08, cx + 0.3, 1.82, s.z1 - 0.02, "#fff0c8"); glow(cx, 1.7, s.z1 + 0.2, 1, "#ffeec0", 0.3); pool(cx, cz + 0.8, 4, 3.2, "#ffeec0", 0.3); },
    turnstile: (s, cx, cz) => { k.box(s.x0, 0, s.z0 + 0.1, s.x1, 0.9, s.z1 - 0.1, "#9aa7ad", 0.05, "#d8dfe2"); lit(cx - 0.1, 0.9, cz - 0.1, cx + 0.1, 0.94, cz + 0.1, "#58ff9a"); for (const a of [-1, 1]) for (const t of [-0.25, 0.25]) k.bar([cx, 0.65, cz + a * 0.3], [cx + t, 0.6 - Math.abs(t) * 0.4, cz + a * 0.78], 0.028, "#e8eef0"); },
    stationfront: (s) => {
      const C = "#d3bd90", n = Math.max(1, Math.round((s.x1 - s.x0) / 2.1));
      const m = s.z1 - 0.62, L = 0.85, H = 2.5; // the roof falls to the north, so that the lane behind it stays in view
      k.box(s.x0, 0, m, s.x1, H, s.z1, C, 0.06); k.box(s.x0 - 0.08, H, m - 0.04, s.x1 + 0.08, H + 0.22, s.z1 + 0.1, "#ecd9ab", 0.05, "#58a08c");
      k.box(s.x0, 0, s.z0, s.x1, L, m, C, 0.04);
      k.quad([s.x0, L, s.z0], [s.x0, L, m], [s.x0, H, m], [s.x0, H, m], C); k.quad([s.x1, L, m], [s.x1, L, s.z0], [s.x1, H, m], [s.x1, H, m], C);
      const bays = Math.round((s.x1 - s.x0) / 1.6), bw = (s.x1 - s.x0) / bays;
      for (let i = 0; i < bays; i++) { const x = s.x0 + i * bw; k.quad([x + bw, L, s.z0], [x, L, s.z0], [x, H, m], [x + bw, H, m], i % 2 ? "#4d8d7c" : "#58a08c"); }
      for (let i = 0; i <= bays; i++) { const x = Math.min(s.x1 - 0.05, Math.max(s.x0 + 0.05, s.x0 + i * bw)); k.bar([x, L + 0.02, s.z0 + 0.02], [x, H + 0.02, m], 0.05, "#3f7a6b"); }
      k.at((s.x0 + s.x1) / 2, s.z1, 0, () => { for (let i = 0; i < n; i++) { const w = (s.x1 - s.x0) / n, x = -((s.x1 - s.x0) / 2) + (i + 0.5) * w; k.box(x - 0.72, 0.42, 0, x + 0.72, 1.6, 0.05, "#7d633f"); k.ball(x, 1.6, 0, 0.72, 0.66, 0.05, "#7d633f", 14); lit(x - 0.6, 0.52, 0.04, x + 0.6, 1.6, 0.07, "#ffd383"); k.use("lit").ball(x, 1.6, 0.04, 0.6, 0.54, 0.04, "#ffd383", 14); card(); for (const m of [-0.2, 0.2]) k.box(x + m - 0.025, 0.5, 0.07, x + m + 0.025, 2.05, 0.1, "#7d633f"); k.box(x - 0.6, 1.2, 0.07, x + 0.6, 1.26, 0.1, "#7d633f"); k.box(x + w / 2 - 0.16, 0, 0, x + w / 2 + 0.02, 2.4, 0.12, "#ecd9ab", 0.02); glow(x, 1.4, 0.3, 1.1, "#ffbe62", 0.2); pool(x, 1.1, 2.3, 2.6, "#ffbe62", 0.36); } });
      if (s.x1 > 0) { pic("station", -2.6, 2.1, s.z1 + 0.17, 3.8, 0.5); print("clock", -1.6, 1.05, s.z1 + 0.16, 0.95, 0.95, 0.1); }
    },
    clockbooth: (s, cx, cz) => {
      k.cyl(cx, 0, cz, 0.72, 0.16, 0.7, "#6d4a2b", 12); k.cyl(cx, 0.16, cz, 0.62, 0.9, 0.62, "#c79643", 12, "#f0dcae"); k.cyl(cx, 0.9, cz, 0.72, 1, 0.72, "#f0dcae", 12);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.52; k.at(cx + Math.sin(a) * 0.61, cz + Math.cos(a) * 0.61, a, () => lit(-0.17, 0.3, 0, 0.17, 0.76, 0.02, "#ffd383")); }
      k.cyl(cx, 1, cz, 0.16, 1.55, 0.1, "#b5812f", 8); k.ball(cx, 1.98, cz, 0.44, 0.44, 0.44, "#c79643", 12);
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; k.at(cx, cz, a, () => { k.use("sign").pic(0, 1.57, 0.47, 0.84, 0.84, R.clock, "#ffffff", i === 0 ? 0.18 : 0); card(); }); }
      // The bell on top
      k.cyl(cx, 2.42, cz, 0.24, 2.62, 0.14, "#ffd166", 10); k.ball(cx, 2.62, cz, 0.14, 0.12, 0.14, "#ffd166", 8); k.ball(cx, 2.4, cz, 0.06, 0.06, 0.06, "#7a4b1c", 6);
      glow(cx, 2, cz + 0.5, 1.7, "#ffcf7a", 0.38); pool(cx, cz + 0.4, 7.5, 6.6, "#ffc873", 0.4);
    },
    timetable: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x1, 1.35, s.z1, "#5b4230", 0.04, "#d8c59a"); for (const r of [-1, 1]) k.at(cx + r * 0.2, cz, (r * Math.PI) / 2, () => { for (const x of [-1.25, 1.25]) k.use("sign").pic(x, 0.3, 0.02, 1.8, 0.95, R.times); card(); }); for (const z of [s.z0 + 0.2, s.z1 - 0.2]) { k.cyl(cx, 1.35, z, 0.1, 1.5, 0.08, "#b5812f", 8); bulb(cx, 1.65, z, 0.17, "#ffe2a4"); glow(cx, 1.65, z, 0.9, "#ffcf7a", 0.4); } pool(cx - 1, cz, 2.6, 5, "#ffb84a", 0.25); pool(cx + 1, cz, 2.6, 5, "#ffb84a", 0.25); },
    maildesk: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x1, 0.85, s.z1, "#27508f", 0.04, "#8a5a34"); print("mail", cx, 0.2, s.z0 - 0.01, 1, 0.3); for (let i = 0; i < 5; i++) { k.box(s.x0 + 0.1 + i * 0.66, 0.85, cz - 0.05, s.x0 + 0.68 + i * 0.66, 1.25, s.z1 - 0.1, "#b98a52", 0.03); k.box(s.x0 + 0.2 + i * 0.66, 0.92, cz - 0.3, s.x0 + 0.55 + i * 0.66, 0.94 + (i % 3) * 0.05, cz - 0.1, ["#fff4da", "#ffd9b0", "#cfe4ff"][i % 3]); } },
    luggage: (s) => { k.box(s.x0, 0.12, s.z0, s.x1, 0.2, s.z1, "#c79643", 0.02); const c: [number, number, number, number, number, string][] = [[0.05, 0.2, 0.1, 0.8, 0.75, "#a4432f"], [0.85, 0.2, 0.15, 1.5, 0.6, "#2f6d6a"], [0.15, 0.75, 0.2, 0.75, 1.1, "#d8a441"], [0.9, 0.6, 0.3, 1.4, 0.95, "#6d4b7c"]]; for (const [x, y, z, x2, y2, h] of c) { k.box(s.x0 + x, y, s.z0 + z, s.x0 + x2, y2, s.z1 - 0.15, h, 0.05); k.box(s.x0 + (x + x2) / 2 - 0.06, y, s.z0 + z - 0.015, s.x0 + (x + x2) / 2 + 0.06, y2 + 0.01, s.z1 - 0.135, "#e8d3a4"); } for (const x of [s.x0, s.x1]) k.bar([x, 0.1, s.z0 + 0.1], [x, 1.25, s.z0 + 0.1], 0.03, "#c79643"); },
    wedge: (s) => { if (s.v === "all") wedge(); },
    phone: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x1, 0.12, s.z1, "#a3162f", 0.02); for (const x of [s.x0 + 0.05, s.x1 - 0.05]) for (const z of [s.z0 + 0.05, s.z1 - 0.05]) k.box(x - 0.05, 0.1, z - 0.05, x + 0.05, 1.75, z + 0.05, "#d92b3f"); k.box(s.x0 - 0.04, 1.7, s.z0 - 0.04, s.x1 + 0.04, 1.95, s.z1 + 0.04, "#d92b3f", 0.05); lit(s.x0 + 0.1, 1.76, s.z1 + 0.04, s.x1 - 0.1, 1.9, s.z1 + 0.06, "#fff3cf"); k.box(cx - 0.22, 0.7, s.z0 + 0.08, cx + 0.22, 1.35, s.z0 + 0.3, "#2a2d36", 0.03); k.box(s.x0 + 0.05, 0.12, s.z0 + 0.05, s.x1 - 0.05, 0.6, s.z1 - 0.05, "#d92b3f"); glow(cx, 1.4, cz + 0.3, 1.1, "#fff0c8", 0.4); pool(cx, s.z1 + 0.5, 2.6, 2, "#fff0c8", 0.4); },
    hedge: (s) => { const lx = s.x1 - s.x0, lz = s.z1 - s.z0, n = Math.max(1, Math.round(Math.max(lx, lz) / 0.62)); k.box(s.x0, 0, s.z0, s.x1, 0.22, s.z1, "#7a5a42", 0.03); k.box(s.x0 + 0.05, 0.2, s.z0 + 0.05, s.x1 - 0.05, 0.95, s.z1 - 0.05, "#2f6b46", 0.1); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = lx > lz ? s.x0 + lx * t : (s.x0 + s.x1) / 2, z = lx > lz ? (s.z0 + s.z1) / 2 : s.z0 + lz * t; k.ball(x, 0.95 + hash(i, s.x0) * 0.08, z, 0.38, 0.26, 0.33, ["#3d8052", "#4a9159", "#35724a"][i % 3], 7); if (i % 3 === 1) k.small(() => k.ball(x + 0.1, 1.2, z + 0.12, 0.07, 0.07, 0.07, i % 2 ? "#ffb7d0" : "#fff1c4", 5)); } },
    pond: (s) => {
      k.box(s.x0, 0, s.z0, s.x1, 0.3, s.z1, "#a59a88", 0.08); k.use("water").floor(s.x0 + 0.3, s.z0 + 0.3, s.x1 - 0.3, s.z1 - 0.3, 0.32, "#2f86a0", 4); card();
      for (let i = 0; i < 5; i++) { const x = s.x0 + 0.8 + hash(i, s.z0) * 4.8, z = s.z0 + 0.6 + hash(i, 3) * 1.8; k.cyl(x, 0.32, z, 0.26, 0.35, 0.24, "#5fa85a", 8); if (i % 2) k.ball(x, 0.42, z, 0.1, 0.08, 0.1, "#ffb7d0", 6); }
      for (let i = 0; i < 4; i++) { k.use("glow").decal(s.x0 + 1 + i * 1.5, (s.z0 + s.z1) / 2 + 0.2, 0.3, 1.7, ["#ffd58a", "#ff9ac4"][i % 2], art.streak, 0, 0.36, 0.45); card(); }
      // Footbridge rails, on the side that faces the path.
      const z = s.v === "n" ? s.z1 - 0.06 : s.z0 + 0.06; for (let i = 0; i <= 7; i++) { const t = i / 7, x = s.x0 + 0.1 + t * 6.2, y = 0.75 + Math.sin(t * Math.PI) * 0.22; k.box(x - 0.06, 0, z - 0.06, x + 0.06, y, z + 0.06, "#b4452f"); if (i < 7) { const t2 = (i + 1) / 7; k.bar([x, y, z], [s.x0 + 0.1 + t2 * 6.2, 0.75 + Math.sin(t2 * Math.PI) * 0.22, z], 0.06, "#d65f3c"); } }
    },
    tree: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x1, 0.3, s.z1, "#8a6b52", 0.04, "#4a3a2c"); k.cyl(cx, 0.3, cz, 0.13, 1.7, 0.08, "#6b4a34", 7); for (let i = 0; i < 6; i++) k.ball(cx + (hash(i, cx) - 0.5) * 0.62, 1.75 + hash(i, cz) * 0.75, cz + (hash(i, 9) - 0.5) * 0.5, 0.34, 0.3, 0.32, ["#e98fae", "#f4a9c2", "#d97798"][i % 3], 7); for (let i = 0; i < 5; i++) bulb(cx + (hash(i, 31) - 0.5) * 1.3, 1.6 + hash(i, 33) * 1, cz + 0.42, 0.045, "#fff0b8"); },
    streettree: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x1, 0.2, s.z1, "#3f4650", 0.03, "#4a3a2c"); k.cyl(cx, 0.2, cz, 0.12, 1.7, 0.07, "#6b4a34", 7); for (let i = 0; i < 6; i++) k.ball(cx + (hash(i, 2) - 0.5) * 0.62, 1.8 + hash(i, 4) * 0.75, cz + (hash(i, 6) - 0.5) * 0.5, 0.34, 0.3, 0.32, ["#d98a3a", "#e8a546", "#c56d30"][i % 3], 7); k.small(() => { for (let i = 0; i < 12; i++) k.box(cx + (hash(i, 41) - 0.5) * 4, 0.03, cz + (hash(i, 43) - 0.3) * 3, cx + (hash(i, 41) - 0.5) * 4 + 0.13, 0.045, cz + (hash(i, 43) - 0.3) * 3 + 0.09, ["#d98a3a", "#c56d30"][i % 2]); }); },
    houses: (s) => {
      const cols = s.v === "a" ? ["#a4503a", "#7d5a6e"] : ["#c08a4e", "#5d7a72"], w = (s.x1 - s.x0) / 2;
      cols.forEach((c, i) => {
        const x0 = s.x0 + i * w, x1 = x0 + w, H = 3.1 + (i ? 0.25 : 0), mx = (x0 + x1) / 2, trim = "#ead7b0", sx = s.v === "a" ? (i ? -24.4 : -27.8) : i ? -15 : -18.4;
        // The back goes down in steps, so that the lane behind the houses stays in view.
        k.box(x0, 0, s.z0, x1, 1.05, s.z0 + 1, c, 0.04, "#5a5068"); k.box(x0, 0, s.z0 + 1, x1, 2, s.z0 + 1.7, c, 0.04, "#50485e"); k.box(x0, 0, s.z0 + 1.7, x1, H, s.z1, c, 0.04, "#4c4658"); k.box(x0 - 0.05, H - 0.3, s.z1 - 0.1, x1 + 0.05, H + 0.1, s.z1 + 0.2, trim, 0.05);
        for (let d = 0; d < 6; d++) k.box(x0 + 0.15 + d * 0.6, H - 0.5, s.z1, x0 + 0.27 + d * 0.6, H - 0.3, s.z1 + 0.16, trim);
        k.box(x0 + 0.3, H - 0.1, s.z0 + 1.9, x0 + 0.85, H + 0.5, s.z0 + 2.35, "#8c4434", 0.04, "#2e2a30"); ac(x1 - 0.8, 1.05, s.z0 + 0.5);
        k.box(mx - 0.1, H, s.z0 + 2, mx + 0.9, H + 0.2, s.z0 + 2.65, "#3b4a60", 0.03); lit(mx, H + 0.2, s.z0 + 2.08, mx + 0.8, H + 0.22, s.z0 + 2.57, "#ffd890");
        k.at(0, s.z1, 0, () => {
          k.box(sx - 0.48, 0.9, 0, sx + 0.48, 2.1, 0.09, trim, 0.02); k.box(sx - 0.34, 0.95, 0.09, sx + 0.34, 1.85, 0.12, ["#1f5a3c", "#a3162f", "#27508f", "#d89a2c"][i + (s.v === "a" ? 0 : 2)]); lit(sx - 0.3, 1.88, 0.09, sx + 0.3, 2.04, 0.12, "#ffe0a0"); glow(sx, 1.9, 0.3, 0.9, "#ffcb7a", 0.4); print(["no1", "no2", "no3", "no4"][i + (s.v === "a" ? 0 : 2)], sx + 0.62, 1.35, 0.03, 0.28, 0.28);
          const ox = sx < mx ? sx + 1.75 : sx - 1.75; win(ox, 0.75, 1, 1.05, i * 3 + s.x0, trim, 1); win(ox, 2.05, 0.75, 0.62, i * 7 + s.x0, trim); win(sx, 2.35, 0.6, 0.4, i * 5 + s.x0 + 2, trim); pool(ox, 1.1, 2.4, 2, "#ffb95c", 0.32); k.small(() => { k.box(ox - 0.55, 0.5, 0.05, ox + 0.55, 0.68, 0.3, "#6b4128", 0.02); for (let f = 0; f < 5; f++) plant(ox - 0.42 + f * 0.21, 0.66, 0.18, 0.11, f + i); });
        });
      });
    },
    stoop: (s, cx) => { for (let i = 0; i < 5; i++) k.box(s.x0 + 0.18, 0, s.z0, s.x1 - 0.18, 0.18 * (i + 1), s.z1 - i * 0.32, "#a98268", 0.02, "#c29a7c"); for (const x of [s.x0 + 0.09, s.x1 - 0.09]) { k.bar([x, 1.35, s.z0 + 0.1], [x, 0.7, s.z1 - 0.1], 0.04, "#23262e"); for (let i = 0; i < 5; i++) { const t = i / 4; k.bar([x, 0, s.z0 + 0.1 + t * 1.5], [x, 1.35 - t * 0.65, s.z0 + 0.1 + t * 1.5], 0.022, "#23262e"); } k.cyl(x, 0, s.z1 - 0.1, 0.1, 0.78, 0.08, "#8a6650", 6); k.ball(x, 0.86, s.z1 - 0.1, 0.11, 0.11, 0.11, "#c29a7c", 6); } void cx; },
    trash: (s) => { for (let i = 0; i < 2; i++) { const x = s.x0 + 0.4 + i * 0.8, z = (s.z0 + s.z1) / 2; k.cyl(x, 0, z, 0.3, 0.8, 0.35, "#7d8a90", 10); k.cyl(x, 0.8, z, 0.38, 0.9, 0.3, "#9aa7ad", 10); k.ball(x, 0.93, z, 0.06, 0.04, 0.06, "#5b666c", 5); } },
    mailbox: (s, cx, cz) => { for (const a of [-0.3, 0.3]) k.box(cx + a - 0.06, 0, cz - 0.25, cx + a + 0.06, 0.2, cz + 0.25, "#1c3d73"); k.box(s.x0 + 0.05, 0.18, s.z0 + 0.05, s.x1 - 0.05, 0.85, s.z1 - 0.05, "#2f66b8", 0.04); k.at(cx, cz, Math.PI / 2, () => k.prism([[-0.35, 0.45], [0.35, 0.45], [0.35, -0.45], [-0.35, -0.45]], 0.85, 0.86, "#2f66b8")); k.ball(cx, 0.85, cz, 0.45, 0.32, 0.35, "#2f66b8", 12); k.box(cx - 0.28, 0.85, cz + 0.3, cx + 0.28, 0.93, cz + 0.38, "#16305c"); k.box(cx - 0.2, 0.4, cz + 0.35, cx + 0.2, 0.62, cz + 0.37, "#fff4da"); },
    hydrant: (_, cx, cz) => { k.cyl(cx, 0, cz, 0.2, 0.08, 0.2, "#9c241c", 8); k.cyl(cx, 0.08, cz, 0.13, 0.52, 0.13, "#e2432f", 8); k.ball(cx, 0.54, cz, 0.16, 0.14, 0.16, "#e2432f", 8); k.bar([cx - 0.24, 0.36, cz], [cx + 0.24, 0.36, cz], 0.06, "#f0c040"); },
    fridges: (s, cx) => { k.box(s.x0, 0, s.z0, s.x1, 1.55, s.z1, "#5c7f8a", 0.04, "#9fc4cc"); pic("fridge", cx, 0.2, s.z1 + 0.01, 5.3, 1.25); glow(cx, 0.9, s.z1 + 0.4, 2.8, "#8fe6ff", 0.22); streak(cx, s.z1 + 1, 5, 2, "#8fe6ff", 0.4); },
    shelf: (s, cx) => { k.box(s.x0, 0, s.z0, s.x1, 1.2, s.z1, "#a8743f", 0.03, "#d29a5a"); print("shelf", cx, 0.12, s.z1 + 0.01, 5.05, 1); k.at(cx, s.z0, Math.PI, () => print("shelf", 0, 0.12, 0.01, 5.05, 1)); for (let i = 0; i < 11; i++) k.box(s.x0 + 0.15 + i * 0.46, 1.2, s.z0 + 0.12, s.x0 + 0.48 + i * 0.46, 1.32 + hash(i, s.z0) * 0.16, s.z1 - 0.12, ["#ef5b4c", "#ffd05a", "#4fc3a1", "#4d86d6", "#f28ab0"][(i * 3) % 5], 0.02); },
    bodegacounter: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x1, 0.85, s.z1, "#1c5b38", 0.04, "#e6d2a0"); k.box(cx - 0.3, 0.85, cz + 0.3, cx + 0.3, 1.15, cz + 0.8, "#3d454c", 0.05); lit(cx - 0.2, 1.05, cz + 0.8, cx + 0.2, 1.12, cz + 0.82, "#58ff9a"); cat(cx - 0.05, 0.85, cz - 0.45, "#e58a34"); k.cyl(cx + 0.2, 0.85, cz - 0.95, 0.09, 1.08, 0.11, "#2d5fae", 8, "#5b3a22"); pool(cx + 1, cz, 3.4, 4, "#ffd48a", 0.35); },
    fruit: (s, cx) => { k.quad([s.x0, 0.45, s.z1], [s.x1, 0.45, s.z1], [s.x1, 0.8, s.z0], [s.x0, 0.8, s.z0], "#8d5c33"); k.box(s.x0, 0, s.z0, s.x1, 0.45, s.z1, "#8d5c33", 0.03); for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) k.ball(s.x0 + 0.2 + i * 0.86 + (j % 3) * 0.24, 0.56 + (2 - ((j / 3) | 0)) * 0.11, s.z1 - 0.62 + ((j / 3) | 0) * 0.24, 0.13, 0.12, 0.13, ["#f08a2c", "#d8362f", "#f2cf3a", "#7ab83e"][i], 6); void cx; },
    washers: (s, cx) => { const n = Math.round((s.x1 - s.x0) / 0.92), w = (s.x1 - s.x0) / n; for (const [z, ry] of s.v === "mid" ? ([[s.z1, 0], [s.z0, Math.PI]] as const) : ([[s.z1, 0]] as const)) k.at(cx, z, ry, () => { for (let i = 0; i < n; i++) { const x = -((n - 1) / 2) * w + i * w; k.use("sign").pic(x, 0.18, 0.015, w * 0.8, 0.78, R.washer); card(); } streak(0, 1.1, n * w, 2, "#6fdcf4", 0.38); }); for (let i = 0; i < n; i++) k.box(s.x0 + i * w + 0.02, 0, s.z0, s.x0 + (i + 1) * w - 0.02, 1.1, s.z1, "#eef4f2", 0.05, i % 2 ? "#ffd1e0" : "#c9f2ea"); for (let i = 0; i < n; i += 2) k.box(s.x0 + i * w + 0.2, 1.1, s.z0 + 0.15, s.x0 + i * w + 0.65, 1.35, s.z1 - 0.2, ["#ffb52e", "#3f7df0", "#ff5a8a"][(i / 2) % 3], 0.05); },
    foldtable: (s, cx, cz) => { k.box(s.x0, 0.62, s.z0, s.x1, 0.72, s.z1, "#fff3e0", 0.03, "#ffe1ec"); for (const x of [s.x0 + 0.2, s.x1 - 0.2]) k.box(x - 0.06, 0, s.z0 + 0.1, x + 0.06, 0.62, s.z1 - 0.1, "#2f9c92"); for (let i = 0; i < 4; i++) k.box(cx + 0.1 + (i % 2) * 0.55, 0.72 + ((i / 2) | 0) * 0.1, cz - 0.25, cx + 0.55 + (i % 2) * 0.55, 0.81 + ((i / 2) | 0) * 0.1, cz + 0.2, ["#ffb52e", "#4fc3a1", "#f28ab0", "#4d86d6"][i], 0.03); k.box(cx - 1.2, 0.72, cz - 0.2, cx - 0.3, 0.82, cz + 0.25, "#d92b3f", 0.03); k.bar([cx - 0.75, 0.8, cz], [cx - 0.75, 1.2, cz], 0.04, "#c9ced2"); k.bar([cx - 1.15, 1.2, cz], [cx - 0.35, 1.2, cz], 0.03, "#c9ced2"); for (const a of [-1.15, -0.35]) k.cyl(cx + a, 1.02, cz, 0.1, 1.08, 0.2, "#f0c040", 8); },
    basket: (_, cx, cz) => { k.cyl(cx, 0, cz, 0.38, 0.62, 0.48, "#e0c080", 10); for (let i = 0; i < 6; i++) k.ball(cx + (hash(i, 1) - 0.5) * 0.55, 0.66, cz + (hash(i, 2) - 0.5) * 0.55, 0.2, 0.14, 0.18, ["#ff5a8a", "#fff", "#4d86d6", "#ffb52e"][i % 4], 6); },
    bulkhead: (s, cx) => {
      k.box(s.x0, 0, s.z0, s.x1, 1.5, s.z0 + 2, "#5d6f8c", 0.06, "#3c4a66"); k.box(s.x0, 0, s.z0 + 2, s.x1, 2.3, s.z1, "#6f82a0", 0.06, "#4a5876"); k.box(s.x0 - 0.05, 2.3, s.z0 + 2, s.x1 + 0.05, 2.45, s.z1 + 0.08, "#c6cfdd", 0.04, "#4a5876");
      k.at(0, s.z1, 0, () => { win(27.6, 0.7, 0.9, 1, 1, "#c6cfdd", 1); win(31, 1.2, 0.8, 0.8, 4, "#c6cfdd", 1); k.box(28.8, 0, 0, 29.8, 1.7, 0.06, "#c6cfdd"); k.box(28.9, 0, 0.06, 29.7, 1.6, 0.09, "#d9583e"); lit(29.2, 1.78, 0, 29.4, 1.92, 0.12, "#ffe0a0"); glow(29.3, 1.8, 0.3, 1.2, "#ffcf80", 0.45); pool(29.3, 1, 4.5, 2.6, "#ffcf80", 0.42); });
      tank(cx + 0.2, 2.45, 11.6, 1.15, 1.7, 0.75); print("bluejay", 27.8, 2.45, 12.6, 1.8, 0.45, 0.25); ac(30.9, 1.5, 9);
    },
    parapet: (s) => { k.box(s.x0, 0, s.z0, s.x1, 0.72, s.z1, "#a4503a", 0.03); k.box(s.x0 - 0.05, 0.72, s.z0 - 0.05, s.x1 + 0.05, 0.84, s.z1 + 0.05, "#d9c3a0", 0.03); },
    coop: (s, cx, cz) => { k.box(s.x0, 0.15, s.z0, s.x1, 1.05, s.z1, "#3d8f8a", 0.04); k.quad([s.x0 - 0.12, 1.02, s.z1 + 0.15], [s.x1 + 0.12, 1.02, s.z1 + 0.15], [s.x1 + 0.12, 1.55, cz], [s.x0 - 0.12, 1.55, cz], "#d9583e"); k.quad([s.x1 + 0.12, 1.02, s.z0 - 0.15], [s.x0 - 0.12, 1.02, s.z0 - 0.15], [s.x0 - 0.12, 1.55, cz], [s.x1 + 0.12, 1.55, cz], "#b8432e"); for (const [x, ry] of [[s.x1, 1], [s.x0, -1]]) k.at(x, cz, (ry * Math.PI) / 2, () => k.quad([-0.7, 1.03, 0], [0.7, 1.03, 0], [0, 1.53, 0], [0, 1.53, 0], "#3d8f8a")); for (let i = 0; i < 4; i++) { const x = s.x0 + 0.35 + i * 0.63; k.use("lit").cyl(x, 0.42, s.z1 - 0.18, 0.2, 0.86, 0.2, "#ffd890", 10); card(); if (i !== 2) { k.ball(x, 0.6, s.z1 + 0.05, 0.13, 0.14, 0.1, ["#7d8ba1", "#ead9b5", "#fff", "#c8623a"][i], 7); k.ball(x, 0.77, s.z1 + 0.08, 0.085, 0.085, 0.08, ["#5f6d86", "#d8c59a", "#eee", "#a84e2e"][i], 6); k.cyl(x, 0.74, s.z1 + 0.17, 0.02, 0.79, 0.015, "#ffb53d", 4); } } k.box(s.x0, 0.32, s.z1, s.x1, 0.4, s.z1 + 0.22, "#e6d2a0"); pool(cx, s.z1 + 0.7, 3.6, 2, "#ffd890", 0.35); },
    greenhouse: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x1, 0.35, s.z1, "#d9c3a0", 0.03, "#4a3a2c"); for (let i = 0; i < 9; i++) plant(s.x0 + 0.45 + (i % 3) * 0.85, 0.35, s.z0 + 0.45 + ((i / 3) | 0) * 0.85, 0.3, i); const F = "#f1f4ea"; for (const x of [s.x0, cx, s.x1]) { for (const z of [s.z0, s.z1]) k.bar([x, 0.3, z], [x, 1.15, z], 0.035, F); k.bar([x, 1.15, s.z1], [x, 1.7, cz], 0.035, F); k.bar([x, 1.15, s.z0], [x, 1.7, cz], 0.035, F); } for (const z of [s.z0, s.z1]) k.bar([s.x0, 1.15, z], [s.x1, 1.15, z], 0.035, F); k.bar([s.x0, 1.7, cz], [s.x1, 1.7, cz], 0.04, F); k.use("glass"); k.quad([s.x0, 0.35, s.z1], [s.x1, 0.35, s.z1], [s.x1, 1.15, s.z1], [s.x0, 1.15, s.z1], "#d8fff0"); k.quad([s.x0, 1.15, s.z1], [s.x1, 1.15, s.z1], [s.x1, 1.7, cz], [s.x0, 1.7, cz], "#d8fff0"); card(); glow(cx, 0.9, cz, 2, "#a8ff9a", 0.4); pool(cx, cz + 1, 5.5, 4.5, "#a8ff9a", 0.35); },
    planter: (s) => { k.box(s.x0, 0, s.z0, s.x1, 0.42, s.z1, "#9a6238", 0.04, "#3f3026"); const n = 6; for (let i = 0; i < n * 2; i++) plant(s.x0 + 0.22 + (i % n) * 0.35, 0.42, s.z0 + 0.28 + ((i / n) | 0) * 0.44, 0.17 + hash(i, s.z0) * 0.07, i); },
    vent: (s, cx, cz) => { k.box(s.x0, 0, s.z0, s.x1, 0.55, s.z1, "#9aa3a8", 0.04); k.cyl(cx, 0.55, cz, 0.18, 0.85, 0.18, "#c6cfd4", 8); k.ball(cx, 0.95, cz, 0.3, 0.24, 0.3, "#dfe6ea", 10); },
  };

  // The wedge: one tall flat-iron shape whose prow points at the player.
  function wedge() {
    const { x, z0, z1, half0, half1 } = WEDGE, C = "#d9a27a", T = "#f3dcb4";
    const hw = (z: number) => half0 + (half1 - half0) * ((z - z0) / (z1 - z0));
    const tri = (a: number, b: number, o = 0): [number, number][] => [[x - hw(b) - o, b + o], [x + hw(b) + o, b + o], [x + hw(a) + o, a - o], [x - hw(a) - o, a - o]];
    // Lower steps at the north keep the street behind it in view.
    const parts: [number, number, number][] = [[z0, -4.2, 1.7], [-4.2, -2.2, 3.3], [-2.2, z1, 5.4]];
    for (const [a, b, h] of parts) {
      k.prism(tri(a, b), 0, h, C, "#544556"); k.prism(tri(a, b, 0.1), h, h + 0.22, T, "#5d4c60"); k.prism(tri(a, b, 0.07), 1.45, 1.6, T); if (h > 4) k.prism(tri(a, b, 0.07), 3.2, 3.32, T);
      const ang = Math.atan2(half0 - half1, z1 - z0), len = (b - a) / Math.cos(ang), n = Math.max(1, Math.round(len / 1.15));
      for (const d of [-1, 1]) k.at(x + d * hw((a + b) / 2), (a + b) / 2, d * (Math.PI / 2 - ang), () => {
        for (let i = 0; i < n; i++) { const u = -len / 2 + ((i + 0.5) * len) / n; k.use("lit"); k.quad([u - 0.42, 0.3, 0.03], [u + 0.42, 0.3, 0.03], [u + 0.42, 1.18, 0.03], [u - 0.42, 1.18, 0.03], hash(i, a + d) < 0.5 ? "#ffcf80" : "#ffa95a", undefined, 1, 0.7); card(); k.box(u - 0.5, 1.2, 0, u + 0.5, 1.32, 0.42, i % 2 ? "#1f5a63" : "#e8d3a4", 0.02); if (h > 3) win(u, 1.98, 0.52, 0.85, i + a * 3 + d, T); if (h > 5) win(u, 3.7, 0.52, 0.95, i * 7 + a + d, T); }
        k.use("glow").decal(0, 1.1, len + 0.6, 2.4, "#ffb45a", art.round, 0, 0.07, 0.42); card();
      });
    }
    // Prow
    k.cyl(x, 0, z1 - 0.12, half1, 5.4, half1, C, 14, "#544556"); k.cyl(x, 5.4, z1 - 0.12, half1 + 0.12, 5.62, half1 + 0.12, T, 14); k.cyl(x, 1.45, z1 - 0.12, half1 + 0.07, 1.6, half1 + 0.07, T, 14);
    k.at(x, z1 + half1 - 0.12, 0, () => { win(0, 3.7, 0.5, 0.95, 2, T, 1); win(0, 1.98, 0.5, 0.35, 2, T, 1); });
    print("clock", x, 2.5, z1 + half1 + 0.03, 0.95, 0.95, 0.14); glow(x, 3, z1 + 0.9, 1.1, "#ffd890", 0.35); pic("wedge", x, 1.02, z1 + half1 + 0.05, 1.5, 0.42, 0.3); streak(x, z1 + 2.1, 1.7, 3.4, "#ffb84a", 0.5);
    k.at(x, z0, Math.PI, () => { print("hats", -2.2, 1.05, 0.1, 2.4, 0.42, 0.1); print("keys", 1.8, 1.05, 0.1, 2.6, 0.42, 0.1); for (const u of [-3.4, -2, -0.6, 0.8, 2.2, 3.5]) { lit(u - 0.5, 0.25, 0, u + 0.5, 0.98, 0.04, "#ffc873"); pool(u, 0.9, 1.8, 2, "#ffb45a", 0.35); } });
    tank(x, 5.62, 0.6, 0.62, 0.95, 0.5); ac(x - 1, 5.62, -1.2); ac(x + 1.2, 3.5, -3.1); k.cyl(x, 5.62, 4.6, 0.04, 7, 0.02, "#3a2c28", 5); bulb(x, 7, 4.6, 0.09, "#ff4a3a"); glow(x, 7, 4.6, 0.7, "#ff4a3a", 0.6);
    print("bluejay", x, 5.65, 3.3, 1.5, 0.4, 0.3);
  }

  const cx = (s: Solid) => (s.x0 + s.x1) / 2, cz = (s: Solid) => (s.z0 + s.z1) / 2;
  return {
    pool, streak, glow, pic, print, flat, lit, bulb, lamp, tank, ac, win, letters, bulbRow,
    all() {
      for (const s of SOLIDS) {
        const f = draw[s.kind];
        if (!f) throw new Error(`ny has no drawing for ${s.kind}`);
        card(); f(s, cx(s), cz(s)); card();
      }
    },
  };
}
export type Props = ReturnType<typeof createProps>;
