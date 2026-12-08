// Facade textures for real buildings north of Euclid that none of the six campus families fit (facades-north
// audit, docs/map-audit2-facades-north.md). Drawn by buildings-tex.ts, which passes its canvas helpers in so
// this file adds no second copy of them.
//   precast: Murray Hill (SRV) dorms and the White Building: red brick stair and end sections, then long runs of
//            ribbon windows over beige exposed-aggregate precast spandrel bands.
//   ribbed:  Strosacker Auditorium: a windowless red-brown brick wall with vertical toothed brick ribs.
//   punched: Glennan and Olin: pale cream masonry with small, sparse punched windows.
//   warehouse: think[box] (Richey Mixon, the old Lincoln Storage warehouse): cream masonry piers with a tall narrow
//            window strip in every bay running floor to floor.
type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];

export interface NorthGrid { W: number; H: number; PW: number; PH: number; sx: number; sy: number; bays: number; floors: number; cellY: (f: number) => number }
export interface NorthKit {
  bricks: (g: Ctx, x0: number, y0: number, w: number, h: number, r: () => number, base: RGB, mortar: string, cw: number, ch: number, vary?: number) => void;
  speckle: (g: Ctx, w: number, h: number, r: () => number, count: number, size: number, colors: string[], alpha: number) => void;
  sash: (m: Ctx, e: Ctx, x: number, y: number, w: number, h: number, r: () => number, frame: string, cols: number, rows: number, fw?: number, tint?: RGB, dark?: number) => void;
}

export type NorthFacadeKind = "precast" | "ribbed" | "punched" | "warehouse";
export const NORTH_FACADES: NorthFacadeKind[] = ["precast", "ribbed", "punched", "warehouse"];

// bayW, floorH, bays, floors (the per-storey heights in scripts/campus-buildings.mjs stay those of the family each
// building had before, so heights do not move).
export const NORTH_SPEC: Record<NorthFacadeKind, [number, number, number, number]> = {
  precast: [3.0, 3.05, 8, 4],
  ribbed: [2.4, 3.6, 10, 2],
  punched: [3.0, 4.0, 6, 4],
  warehouse: [2.6, 3.6, 8, 4],
};
// Window-free band of each floor (m above the floor line), for grade masking in buildings-kit.ts.
export const NORTH_SOLID: Record<NorthFacadeKind, [number, number]> = { precast: [0.1, 0.85], ribbed: [0.1, 1.0], punched: [0.1, 0.95], warehouse: [0.05, 0.5] };
export const NORTH_TINTS: Record<NorthFacadeKind, string[]> = {
  precast: ["#ffffff", "#f4e6dc", "#fff2ea"],
  ribbed: ["#ffffff", "#f2e4dc"],
  punched: ["#ffffff", "#f6f0e4"],
  warehouse: ["#ffffff", "#f4eee2"],
};
export const NORTH_TRIM: Record<NorthFacadeKind, string> = { precast: "#d6ccb6", ribbed: "#8c8a86", punched: "#e4dccb", warehouse: "#e8e2d4" };

// Exposed-aggregate precast: warm beige with pebble speckle.
function aggregate(m: Ctx, x: number, y: number, w: number, h: number, r: () => number) {
  m.fillStyle = "#c4b394";
  m.fillRect(x, y, w, h);
  const n = Math.max(8, (w * h) / 40);
  for (let i = 0; i < n; i++) {
    const v = r();
    m.fillStyle = v < 0.35 ? "#a8977a" : v < 0.7 ? "#ddd1b8" : "#8f7f66";
    const s = 1 + r() * 1.6;
    m.fillRect(x + r() * w, y + r() * h, s, s);
  }
  m.fillStyle = "rgba(0,0,0,0.28)";
  m.fillRect(x, y + h - 2, w, 2); // drip edge shadow
  m.fillStyle = "rgba(255,255,255,0.18)";
  m.fillRect(x, y, w, 2);
}

export function northFacade(kind: NorthFacadeKind, m: Ctx, e: Ctx, r: () => number, G: NorthGrid, K: NorthKit) {
  const { W, H, PW, PH, sx, sy, bays, floors, cellY } = G;
  if (kind === "precast") {
    // Every tile: bays 0-4 are the ribbon-window wing, bays 5-7 a blank brick stair / end section.
    K.bricks(m, 0, 0, W, H, r, [146, 70, 52], "#a69888", 0.24 * sx, 0.075 * sy * 1.6, 0.18);
    K.speckle(m, W, H, r, 1100, 2, ["#4a241a", "#b27c64", "#2e1812"], 0.25);
    const run = 5 * PW;
    for (let f = 0; f < floors; f++) {
      const y0 = cellY(f), base = y0 + PH; // floor line (canvas y grows down)
      const spH = 0.85 * sy, wh = 1.45 * sy;
      aggregate(m, 0, base - spH, run, spH, r); // spandrel band under the windows
      const wy = base - spH - wh;
      for (let b = 0; b < 5; b++)
        for (const half of [0, 1]) K.sash(m, e, b * PW + half * (PW / 2), wy, PW / 2, wh, r, "#8d8f8c", 1, 1, 3, [60, 76, 86], 0.4);
      aggregate(m, 0, y0, run, wy - y0, r); // head band up to the slab above
      m.fillStyle = "rgba(0,0,0,0.3)";
      m.fillRect(0, wy - 3, run, 3);
      m.fillRect(run, y0, 3, PH); // reveal where the brick section starts
    }
  } else if (kind === "ribbed") {
    // Blank brick; each bay has a projecting rib whose courses step in and out (toothed), lit on the left.
    K.bricks(m, 0, 0, W, H, r, [134, 62, 46], "#98897a", 0.24 * sx, 0.075 * sy * 1.6, 0.2);
    K.speckle(m, W, H, r, 1400, 2, ["#45201a", "#a87058", "#2a1510"], 0.28);
    const ch = 0.075 * sy * 1.6, rw = 0.5 * sx;
    for (let b = 0; b < bays; b++) {
      const x = b * PW + (PW - rw) / 2;
      for (let y = 0, row = 0; y < H; y += ch, row++) {
        const t = row % 2 ? 0.16 * sx : 0; // every other course sticks out further
        const k = 0.92 + r() * 0.14;
        m.fillStyle = `rgb(${(150 * k) | 0},${(72 * k) | 0},${(54 * k) | 0})`;
        m.fillRect(x - t, y + 0.6, rw + 2 * t, ch - 1.2);
        m.fillStyle = "rgba(255,230,210,0.16)";
        m.fillRect(x - t, y + 0.6, 2, ch - 1.2);
        m.fillStyle = "rgba(0,0,0,0.42)";
        m.fillRect(x + rw + t, y + 0.6, 5, ch - 1.2); // cast shadow right of the rib
      }
    }
  } else if (kind === "warehouse") {
    // Cream piers between recessed vertical strips: a narrow window per floor, dark spandrel between them, so each
    // bay reads as one tall slot up the whole wall.
    K.bricks(m, 0, 0, W, H, r, [226, 218, 198], "#cfc6b0", 0.5 * sx, 0.25 * sy, 0.04);
    K.speckle(m, W, H, r, 1400, 1.5, ["#c4b9a0", "#f2ecdf"], 0.22);
    const sw = 1.0 * sx;
    for (let b = 0; b < bays; b++) {
      const x = b * PW + (PW - sw) / 2;
      m.fillStyle = "#6f6a62";
      m.fillRect(x, 0, sw, H); // recessed strip
      m.fillStyle = "rgba(0,0,0,0.35)";
      m.fillRect(x, 0, 5, H); // pier shadow
      for (let f = 0; f < floors; f++) {
        const wh = 2.5 * sy, y = cellY(f) + PH - 0.5 * sy - wh;
        K.sash(m, e, x + 3, y, sw - 6, wh, r, "#4a4844", 1, 3, 3, [62, 72, 80], 0.42);
      }
    }
  } else {
    // Pale cream masonry, a fine block grid, one small punched window per bay with a deep reveal.
    K.bricks(m, 0, 0, W, H, r, [222, 212, 188], "#c9bfa8", 0.4 * sx, 0.2 * sy, 0.05);
    K.speckle(m, W, H, r, 1800, 1.5, ["#bfb397", "#efe8d8", "#a89c82"], 0.25);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = 1.05 * sx, wh = 1.5 * sy, sill = 1.05 * sy;
        const x = b * PW + (PW - ww) / 2, y = cellY(f) + PH - sill - wh;
        m.fillStyle = "rgba(0,0,0,0.38)";
        m.fillRect(x - 3, y - 3, ww + 6, wh + 6);
        K.sash(m, e, x, y, ww, wh, r, "#55544f", 1, 2, 4, [60, 70, 78], 0.45);
        m.fillStyle = "rgba(0,0,0,0.3)";
        m.fillRect(x, y, 6, wh); // reveal shadow on the left jamb
        m.fillStyle = "#ece5d4";
        m.fillRect(x - 5, y + wh, ww + 10, 5); // sill
      }
  }
}
