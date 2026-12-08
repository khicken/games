// Procedural canvas textures for building facades, roofs and landmark windows. No image files.
// Facades tile `bays` window bays wide and `floors` floors tall. Geometry writes uv in meters
// (u = meters along the wall snapped to whole bays, v = meters above the building base) and the texture's
// repeat converts meters to tiles. Each facade also has an emissive map: the windows that glow at night.
import * as THREE from "three";
import { NORTH_FACADES, NORTH_SPEC, northFacade, type NorthFacadeKind } from "./buildings-tex-north";

type Ctx = CanvasRenderingContext2D;

export function rng(seed: number) {
  let s = (Math.floor(seed) ^ 0x9e3779b9) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// The last six are the real-building families (scripts/campus-buildings.mjs): Mather Quad Collegiate Gothic,
// Georgian red brick, 1950-70s brick slabs, tan brick towers, Indiana limestone, and 2000s+ brick.
export type FacadeKind = "brick" | "dorm" | "stone" | "modern" | "glass" | "concrete" | "house" | "garage" | "gothic" | "georgian" | "midcentury" | "buff" | "limestone" | "modbrick" | NorthFacadeKind;

export interface Facade {
  kind: FacadeKind;
  map: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  /** Linear spec map, half resolution: R = glass mask (1 = window glass), G = roughness. Same repeat as map. */
  spec: THREE.CanvasTexture;
  bayW: number; // meters per window bay
  floorH: number; // meters per floor
  bays: number; // bays per tile
  floors: number; // floors per tile
}

const cache = new Map<string, unknown>();

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

function tex(c: HTMLCanvasElement, srgb = true, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function rgb(r: number, g: number, b: number, k = 1) {
  return `rgb(${Math.max(0, Math.min(255, r * k)) | 0},${Math.max(0, Math.min(255, g * k)) | 0},${Math.max(0, Math.min(255, b * k)) | 0})`;
}

function speckle(g: Ctx, w: number, h: number, r: () => number, count: number, size: number, colors: string[], alpha: number) {
  g.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[(r() * colors.length) | 0];
    const s = size * (0.5 + r());
    g.fillRect(r() * w, r() * h, s, s);
  }
  g.globalAlpha = 1;
}

// Running-bond brick field.
function bricks(g: Ctx, x0: number, y0: number, w: number, h: number, r: () => number, base: [number, number, number], mortar: string, cw: number, ch: number, vary = 0.16) {
  g.fillStyle = mortar;
  g.fillRect(x0, y0, w, h);
  const rows = Math.ceil(h / ch);
  for (let row = 0; row < rows; row++) {
    const off = row % 2 ? cw / 2 : 0;
    for (let x = -off; x < w; x += cw) {
      const k = 1 - vary / 2 + r() * vary;
      const burnt = r() < 0.08 ? 0.75 : 1;
      g.fillStyle = rgb(base[0], base[1], base[2], k * burnt);
      g.fillRect(x0 + x + 0.6, y0 + row * ch + 0.6, cw - 1.2, ch - 1.2);
    }
  }
}

// Spec map being painted alongside the facade (null outside facade()): R = glass mask, G = roughness. Every glass()
// call marks its pane glossy glass with a satin frame border, so the material can reflect the real sky there.
let S: Ctx | null = null;
const SPEC_FRAME = "rgb(0,130,0)", SPEC_GLASS = "rgb(255,12,0)";
function specRect(x: number, y: number, w: number, h: number, style: string) {
  if (!S) return;
  S.fillStyle = style;
  S.fillRect(x, y, w, h);
}

// Glass pane with a sky reflection gradient.
function glass(g: Ctx, x: number, y: number, w: number, h: number, r: () => number, tint: [number, number, number] = [70, 88, 105]) {
  specRect(x - 3, y - 3, w + 6, h + 6, SPEC_FRAME);
  specRect(x, y, w, h, SPEC_GLASS);
  const gr = g.createLinearGradient(x, y, x + w * 0.3, y + h);
  gr.addColorStop(0, rgb(tint[0] + 70, tint[1] + 70, tint[2] + 70));
  gr.addColorStop(0.45, rgb(tint[0], tint[1], tint[2]));
  gr.addColorStop(1, rgb(tint[0] * 0.6, tint[1] * 0.6, tint[2] * 0.6));
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  // diagonal sheen
  g.globalAlpha = 0.12 + r() * 0.1;
  g.fillStyle = "#ffffff";
  g.beginPath();
  const s = r() * w;
  g.moveTo(x + s, y);
  g.lineTo(x + s + w * 0.25, y);
  g.lineTo(x + s - w * 0.2, y + h);
  g.lineTo(x + s - w * 0.45, y + h);
  g.closePath();
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fill();
  g.restore();
  g.globalAlpha = 1;
}

// Lit window color for the emissive map: warm mostly, some cool, some dark.
function litColor(r: () => number, dark = 0.38): string | null {
  const v = r();
  if (v < dark) return null;
  const k = 0.55 + r() * 0.45;
  if (r() < 0.18) return rgb(215, 230, 255, k);
  return rgb(255, 205 + r() * 30, 140 + r() * 40, k);
}

function litWindow(e: Ctx, x: number, y: number, w: number, h: number, r: () => number, dark = 0.38) {
  const c = litColor(r, dark);
  if (!c) return;
  e.fillStyle = c;
  e.fillRect(x, y, w, h);
  // ceiling light hot spot
  e.globalAlpha = 0.35;
  const gr = e.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, "#ffffff");
  gr.addColorStop(0.5, "rgba(255,255,255,0)");
  e.fillStyle = gr;
  e.fillRect(x, y, w, h);
  e.globalAlpha = 1;
  // blinds pulled partway on some
  if (r() < 0.3) {
    e.fillStyle = "rgba(0,0,0,0.55)";
    const bh = h * (0.2 + r() * 0.5);
    e.fillRect(x, y, w, bh);
    e.fillStyle = "rgba(0,0,0,0.3)";
    for (let yy = y; yy < y + bh; yy += 3) e.fillRect(x, yy, w, 1);
  }
}

// A framed window of cols x rows panes (muntins in the frame color), lit at night pane by pane as one room.
function sash(m: Ctx, e: Ctx, x: number, y: number, w: number, h: number, r: () => number, frame: string, cols: number, rows: number, fw = 4, tint?: [number, number, number], dark = 0.4) {
  m.fillStyle = frame;
  m.fillRect(x, y, w, h);
  glass(m, x + fw, y + fw, w - 2 * fw, h - 2 * fw, r, tint);
  m.fillStyle = "rgba(0,0,0,0.32)";
  m.fillRect(x + fw, y + fw, w - 2 * fw, 3); // reveal shadow
  litWindow(e, x + fw, y + fw, w - 2 * fw, h - 2 * fw, r, dark);
  m.fillStyle = frame;
  e.fillStyle = "#000";
  const mw = Math.max(1.5, fw * 0.45);
  for (let c = 1; c < cols; c++) {
    const xx = x + (w * c) / cols - mw / 2;
    m.fillRect(xx, y, mw, h);
    e.fillRect(xx, y, mw, h);
  }
  for (let q = 1; q < rows; q++) {
    const yy = y + (h * q) / rows - mw / 2;
    m.fillRect(x, yy, w, mw);
    e.fillRect(x, yy, w, mw);
  }
}

interface Grid { W: number; H: number; PW: number; PH: number; sx: number; sy: number; bays: number; floors: number; cellY: (f: number) => number }

// The real-campus families. Wall color lives in the texture (vertex tint is only a light variation).
function campusFacade(kind: FacadeKind, m: Ctx, e: Ctx, r: () => number, G: Grid) {
  const { W, H, PW, PH, sx, sy, bays, floors, cellY } = G;
  const lime = "#d8cfbb";
  if (kind === "gothic") {
    // Mather Quad: dark red brick (Flemish-ish, with burnt headers), limestone-dressed Tudor windows: a stone
    // surround, stone mullions splitting three leaded lights, a transom, and a hood mould over the head.
    bricks(m, 0, 0, W, H, r, [138, 64, 48], "#a99a86", 0.23 * sx, 0.075 * sy * 1.6, 0.26);
    speckle(m, W, H, r, 1400, 2, ["#4a2018", "#b07a62", "#2e1a14"], 0.3);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = 2.0 * sx, wh = 2.3 * sy, sill = 0.95 * sy;
        const x = b * PW + (PW - ww) / 2, y = cellY(f) + PH - sill - wh;
        m.fillStyle = lime;
        m.fillRect(x - 6, y - 6, ww + 12, wh + 14); // surround
        m.fillRect(x - 12, y - 16, ww + 24, 8); // hood mould
        m.fillRect(x - 12, y - 16, 6, 22); // label stops
        m.fillRect(x + ww + 6, y - 16, 6, 22);
        m.fillStyle = "rgba(0,0,0,0.3)";
        m.fillRect(x - 12, y - 8, ww + 24, 2);
        m.fillRect(x - 6, y + wh + 8, ww + 12, 2);
        // three lights between stone mullions, leaded small panes, transom at 70%
        const lw = (ww - 2 * 5) / 3;
        for (let i = 0; i < 3; i++) {
          const lx = x + i * (lw + 5);
          sash(m, e, lx, y, lw, wh * 0.7 - 3, r, "#3a3530", 2, 4, 1.5, [62, 70, 74], 0.45);
          sash(m, e, lx, y + wh * 0.7 + 2, lw, wh * 0.3 - 2, r, "#3a3530", 2, 1, 1.5, [62, 70, 74], 0.45);
        }
        m.fillStyle = lime;
        m.fillRect(x, y + wh * 0.7 - 3, ww, 5); // stone transom
        e.fillStyle = "#000";
        e.fillRect(x, y + wh * 0.7 - 3, ww, 5);
      }
    // limestone string course above the ground floor
    m.fillStyle = lime;
    m.fillRect(0, cellY(0) - 7, W, 7);
    m.fillStyle = "rgba(0,0,0,0.25)";
    m.fillRect(0, cellY(0), W, 2);
  } else if (kind === "georgian") {
    // Georgian Revival: warm red brick, white 6-over-6 sash windows, splayed jack-arch lintels with a keystone.
    bricks(m, 0, 0, W, H, r, [160, 78, 54], "#c9bca8", 0.24 * sx, 0.075 * sy * 1.6, 0.18);
    speckle(m, W, H, r, 900, 2, ["#5a2e22", "#c99478"], 0.22);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = 1.05 * sx, wh = 1.75 * sy, sill = 0.85 * sy;
        const x = b * PW + (PW - ww) / 2, y = cellY(f) + PH - sill - wh;
        // jack arch: a slightly wider stone lintel, keystone proud in the middle
        m.fillStyle = "#e2dacb";
        m.beginPath();
        m.moveTo(x - 9, y - 12);
        m.lineTo(x + ww + 9, y - 12);
        m.lineTo(x + ww + 3, y);
        m.lineTo(x - 3, y);
        m.closePath();
        m.fill();
        m.fillStyle = "#f2ede2";
        m.fillRect(x + ww / 2 - 6, y - 15, 12, 15);
        m.fillStyle = "rgba(0,0,0,0.25)";
        m.fillRect(x + ww / 2 + 6, y - 15, 2, 15);
        // stone sill
        m.fillStyle = "#e2dacb";
        m.fillRect(x - 6, y + wh, ww + 12, 6);
        m.fillStyle = "rgba(0,0,0,0.3)";
        m.fillRect(x - 6, y + wh + 6, ww + 12, 2);
        // two sashes of 3 x 2 panes in white
        sash(m, e, x, y, ww, wh / 2 + 2, r, "#f4f1ea", 3, 2, 4, undefined, 0.4);
        sash(m, e, x, y + wh / 2, ww, wh / 2, r, "#f4f1ea", 3, 2, 4, undefined, 0.4);
        m.fillStyle = "#f4f1ea";
        m.fillRect(x, y + wh / 2 - 1, ww, 5); // meeting rail
      }
  } else if (kind === "midcentury") {
    // 1950-70s residence / lab slab: red-brown brick piers, an exposed concrete floor band at every slab, and
    // paired aluminum windows over a dark spandrel panel.
    bricks(m, 0, 0, W, H, r, [128, 64, 48], "#a39484", 0.24 * sx, 0.075 * sy * 1.6, 0.16);
    speckle(m, W, H, r, 900, 2, ["#4a261c", "#a07060"], 0.25);
    for (let f = 0; f < floors; f++) {
      const y0 = cellY(f);
      m.fillStyle = "#cfc8bc";
      m.fillRect(0, y0 + PH - 0.32 * sy, W, 0.32 * sy); // slab edge
      m.fillStyle = "rgba(0,0,0,0.28)";
      m.fillRect(0, y0 + PH - 0.32 * sy - 2, W, 2);
      for (let b = 0; b < bays; b++) {
        const ww = 1.9 * sx, wh = 1.35 * sy, sill = 0.9 * sy;
        const x = b * PW + (PW - ww) / 2, y = y0 + PH - sill - wh;
        // spandrel under the window (porcelain-enamel panel)
        m.fillStyle = "#4f5a5e";
        m.fillRect(x, y + wh, ww, sill - 0.55 * sy);
        m.fillStyle = "rgba(255,255,255,0.08)";
        m.fillRect(x, y + wh, ww, 3);
        sash(m, e, x, y, ww, wh, r, "#b9bdbf", 2, 1, 3, [66, 82, 92], 0.38);
        m.fillStyle = "#b9bdbf";
        m.fillRect(x, y + wh * 0.62, ww, 2); // hopper rail
      }
    }
  } else if (kind === "buff") {
    // Tan brick tower: continuous ribbon windows with aluminum mullions between buff brick bands.
    bricks(m, 0, 0, W, H, r, [186, 166, 136], "#b4ab9c", 0.24 * sx, 0.075 * sy * 1.6, 0.1);
    speckle(m, W, H, r, 800, 2, ["#94826a", "#ddd0b8"], 0.25);
    for (let f = 0; f < floors; f++) {
      const y0 = cellY(f);
      const wh = 1.4 * sy, y = y0 + PH - 0.95 * sy - wh;
      m.fillStyle = "#d9d3c6";
      m.fillRect(0, y0 + PH - 0.28 * sy, W, 0.28 * sy);
      for (let b = 0; b < bays; b++) {
        for (const half of [0, 1]) sash(m, e, b * PW + half * (PW / 2), y, PW / 2, wh, r, "#8f969a", 1, 1, 3, [62, 80, 92], 0.36);
      }
      m.fillStyle = "rgba(0,0,0,0.3)";
      m.fillRect(0, y + wh, W, 3);
    }
  } else if (kind === "limestone") {
    // Indiana limestone: smooth large blocks, tall windows in dark bronze frames recessed between piers, a
    // recessed spandrel panel between floors so each bay reads as one vertical strip.
    m.fillStyle = "#b9b2a4";
    m.fillRect(0, 0, W, H);
    const ch = 0.6 * sy;
    for (let y = 0, row = 0; y < H; y += ch, row++) {
      let x = row % 2 ? -0.7 * sx : 0;
      while (x < W) {
        const bw = (1.2 + r() * 0.6) * sx;
        m.fillStyle = rgb(226, 220, 204, 0.95 + r() * 0.07);
        m.fillRect(x + 1, y + 1, bw - 1.5, ch - 1.5);
        x += bw;
      }
    }
    speckle(m, W, H, r, 2200, 1.4, ["#c6bfae", "#ece6d6", "#a8a090"], 0.3);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = 1.55 * sx, wh = 2.45 * sy, sill = 0.75 * sy;
        const x = b * PW + (PW - ww) / 2, y = cellY(f) + PH - sill - wh;
        // recessed spandrel strip (continues the window column)
        m.fillStyle = "#a59d8c";
        m.fillRect(x, y + wh, ww, sill + 2);
        m.fillRect(x, cellY(f) - 2, ww, y - cellY(f) + 2);
        m.fillStyle = "rgba(0,0,0,0.35)";
        m.fillRect(x, cellY(f) - 2, 4, PH + 4); // pier shadow
        sash(m, e, x + 4, y, ww - 4, wh, r, "#3b3631", 2, 2, 4, [64, 76, 84], 0.42);
      }
  } else {
    // 2000s+ brick (Fayette, Noyes, Tubbs Jones, the research buildings): darker iron-spot brick with big punched
    // windows in charcoal metal frames, alternating wide and narrow bays, a few with a metal panel beside.
    bricks(m, 0, 0, W, H, r, [150, 74, 54], "#8e8478", 0.3 * sx, 0.09 * sy * 1.6, 0.22);
    speckle(m, W, H, r, 1600, 2, ["#3a1e16", "#b98a70", "#5a3a30"], 0.3);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const wide = (b + f) % 3 !== 1;
        const ww = (wide ? 2.2 : 1.1) * sx, wh = 2.2 * sy, sill = 0.7 * sy;
        const x = b * PW + (PW - ww) / 2 + (wide ? 0 : 0.5 * sx), y = cellY(f) + PH - sill - wh;
        if (!wide) {
          m.fillStyle = "#5c6166"; // metal panel
          m.fillRect(x - 0.9 * sx, y, 0.85 * sx, wh);
          m.fillStyle = "rgba(255,255,255,0.08)";
          for (let q = 0; q < 4; q++) m.fillRect(x - 0.9 * sx + q * 0.22 * sx, y, 1.5, wh);
        }
        m.fillStyle = "#6b625a";
        m.fillRect(x - 4, y + wh, ww + 8, 5); // cast stone sill
        sash(m, e, x, y, ww, wh, r, "#33383d", wide ? 3 : 1, 2, 5, [60, 78, 90], 0.36);
      }
  }
}

function facade(kind: FacadeKind): Facade {
  const hit = cache.get("f-" + kind) as Facade | undefined;
  if (hit) return hit;
  const spec: Record<FacadeKind, [number, number, number, number]> = {
    // bayW, floorH, bays, floors
    brick: [3.4, 3.9, 8, 4],
    dorm: [2.8, 3.0, 8, 4],
    stone: [3.8, 4.4, 6, 3],
    modern: [3.0, 4.0, 8, 4],
    glass: [1.6, 4.0, 12, 4],
    concrete: [3.0, 3.8, 8, 4],
    house: [3.2, 3.1, 4, 2],
    garage: [4.5, 3.0, 6, 4],
    gothic: [3.6, 4.2, 6, 3],
    georgian: [3.2, 3.4, 8, 4],
    midcentury: [3.0, 3.05, 8, 4],
    buff: [3.0, 3.05, 8, 4],
    limestone: [3.4, 4.0, 6, 4],
    modbrick: [3.4, 3.5, 6, 4],
    ...NORTH_SPEC,
  };
  const [bayW, floorH, bays, floors] = spec[kind];
  const PW = 128, PH = 128;
  const W = bays * PW, H = floors * PH;
  const [mc, m] = canvas(W, H);
  const [ec, e] = canvas(W, H);
  e.fillStyle = "#000";
  e.fillRect(0, 0, W, H);
  // spec map at half resolution, drawn in the same coordinates; the wall's own roughness first
  const [scv, sctx] = canvas(W / 2, H / 2);
  sctx.scale(0.5, 0.5);
  const wallRough: Record<FacadeKind, number> = {
    brick: 0.9, dorm: 0.9, stone: 0.86, modern: 0.55, glass: 0.4, concrete: 0.9, house: 0.7, garage: 0.95,
    gothic: 0.9, georgian: 0.9, midcentury: 0.88, buff: 0.88, limestone: 0.8, modbrick: 0.86,
    precast: 0.86, ribbed: 0.9, punched: 0.88, warehouse: 0.86,
  };
  sctx.fillStyle = `rgb(0,${Math.round(wallRough[kind] * 255)},0)`;
  sctx.fillRect(0, 0, W, H);
  S = sctx;
  const r = rng(kind.length * 977 + kind.charCodeAt(0) * 13);
  // px per meter
  const sx = PW / bayW, sy = PH / floorH;
  // Canvas y is down; floor f (0 = ground) occupies rows [H - (f+1)*PH, H - f*PH].
  const cellY = (f: number) => H - (f + 1) * PH;

  if (kind === "brick" || kind === "dorm") {
    const base: [number, number, number] = kind === "brick" ? [150, 78, 58] : [158, 96, 70];
    bricks(m, 0, 0, W, H, r, base, kind === "brick" ? "#b9aa98" : "#c2b4a2", 0.24 * sx, 0.075 * sy * 1.6, 0.2);
    speckle(m, W, H, r, 900, 2, ["#5a2e22", "#c99478"], 0.25);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const pair = kind === "dorm";
        const ww = (pair ? 0.95 : 1.25) * sx, wh = (pair ? 1.45 : 2.05) * sy;
        const sill = (pair ? 0.95 : 0.85) * sy;
        const y = cellY(f) + PH - sill - wh;
        const xs = pair ? [b * PW + PW / 2 - ww - 3, b * PW + PW / 2 + 3] : [b * PW + (PW - ww) / 2];
        for (const x of xs) {
          // limestone lintel + sill
          m.fillStyle = "#d9d0bf";
          m.fillRect(x - 5, y - 9, ww + 10, 9);
          m.fillRect(x - 4, y + wh, ww + 8, 6);
          m.fillStyle = "rgba(0,0,0,0.25)";
          m.fillRect(x - 4, y + wh + 6, ww + 8, 2);
          // frame and glass
          m.fillStyle = "#ece8df";
          m.fillRect(x, y, ww, wh);
          glass(m, x + 3, y + 3, ww - 6, wh - 6, r);
          m.fillStyle = "#ece8df";
          m.fillRect(x, y + wh * 0.48, ww, 3); // meeting rail
          if (!pair) {
            m.fillRect(x + ww / 2 - 1, y, 2, wh);
          }
          // reveal shadow
          m.fillStyle = "rgba(0,0,0,0.35)";
          m.fillRect(x + 3, y + 3, ww - 6, 3);
          litWindow(e, x + 3, y + 3, ww - 6, wh - 6, r);
          e.fillStyle = "#000";
          e.fillRect(x, y + wh * 0.48, ww, 3);
          if (!pair) e.fillRect(x + ww / 2 - 1, y, 2, wh);
        }
      }
    // belt course at each floor line on brick
    if (kind === "brick")
      for (let f = 0; f < floors; f++) {
        m.fillStyle = "rgba(216,206,190,0.9)";
        m.fillRect(0, cellY(f) + PH - 5, W, 5);
      }
  } else if (kind === "stone") {
    // Sandstone ashlar with pointed (gothic) windows.
    m.fillStyle = "#8b7b63";
    m.fillRect(0, 0, W, H);
    const ch = 0.42 * sy;
    for (let y = 0, row = 0; y < H; y += ch, row++) {
      let x = row % 2 ? -0.5 * sx : 0;
      while (x < W) {
        const bw = (0.7 + r() * 0.7) * sx;
        const k = 0.86 + r() * 0.22;
        m.fillStyle = rgb(196, 176, 140, k);
        m.fillRect(x + 1, y + 1, bw - 2, ch - 2);
        x += bw;
      }
    }
    speckle(m, W, H, r, 2500, 1.6, ["#6f5f48", "#d8c8a8", "#5a5040"], 0.3);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = 1.25 * sx, wh = 2.5 * sy, sill = 0.9 * sy;
        const x = b * PW + (PW - ww) / 2, y = cellY(f) + PH - sill - wh;
        const arch = ww * 0.6;
        const path = (g: Ctx, pad: number) => {
          g.beginPath();
          g.moveTo(x + pad, y + wh - pad);
          g.lineTo(x + pad, y + arch);
          g.quadraticCurveTo(x + pad, y + pad, x + ww / 2, y + pad - arch * 0.15);
          g.quadraticCurveTo(x + ww - pad, y + pad, x + ww - pad, y + arch);
          g.lineTo(x + ww - pad, y + wh - pad);
          g.closePath();
        };
        m.fillStyle = "#cdbb98";
        path(m, -5);
        m.fill();
        m.fillStyle = "#2d2a26";
        path(m, 0);
        m.fill();
        m.save();
        path(m, 2);
        m.clip();
        glass(m, x, y, ww, wh, r, [62, 70, 74]);
        // leaded diamonds
        m.strokeStyle = "rgba(40,36,30,0.55)";
        m.lineWidth = 1;
        for (let d = -wh; d < ww + wh; d += 7) {
          m.beginPath();
          m.moveTo(x + d, y);
          m.lineTo(x + d + wh, y + wh);
          m.moveTo(x + d, y + wh);
          m.lineTo(x + d + wh, y);
          m.stroke();
        }
        m.restore();
        m.fillStyle = "#3a352e";
        m.fillRect(x + ww / 2 - 1.5, y + arch * 0.5, 3, wh - arch * 0.5);
        m.fillRect(x, y + wh * 0.62, ww, 3);
        m.fillStyle = "#cdbb98";
        m.fillRect(x - 6, y + wh, ww + 12, 7);
        e.save();
        path(e, 2);
        e.clip();
        litWindow(e, x, y, ww, wh, r, 0.45);
        e.restore();
        e.fillStyle = "#000";
        e.fillRect(x + ww / 2 - 1.5, y, 3, wh);
        e.fillRect(x, y + wh * 0.62, ww, 3);
      }
  } else if (kind === "glass") {
    // Curtain wall: mullions every bay, spandrel at each slab.
    for (let f = 0; f < floors; f++) {
      const y0 = cellY(f);
      const row = r();
      for (let b = 0; b < bays; b++) {
        glass(m, b * PW, y0, PW, PH, r, [58, 84, 98]);
        if (row > 0.3) litWindow(e, b * PW, y0 + 0.8 * sy, PW, PH - 0.8 * sy, r, 0.25);
      }
      m.fillStyle = "rgba(30,40,48,0.85)";
      m.fillRect(0, y0 + PH - 0.8 * sy, W, 0.8 * sy); // spandrel
      specRect(0, y0 + PH - 0.8 * sy, W, 0.8 * sy, "rgb(0,90,0)"); // spandrel glass is opaque-backed: satin
      e.fillStyle = "#000";
      e.fillRect(0, y0 + PH - 0.8 * sy, W, 0.8 * sy);
    }
    m.fillStyle = "#aab2b8";
    e.fillStyle = "#000";
    for (let b = 0; b <= bays; b++) {
      m.fillRect(b * PW - 3, 0, 6, H);
      e.fillRect(b * PW - 3, 0, 6, H);
    }
    for (let f = 0; f < floors; f++) {
      m.fillRect(0, cellY(f) + PH - 0.8 * sy - 2, W, 4);
      m.fillRect(0, cellY(f) + PH - 3, W, 3);
    }
  } else if (kind === "modern") {
    // Metal / terracotta panels with ribbon windows.
    m.fillStyle = "#b9b7b0";
    m.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 0.75 * sy) {
      m.fillStyle = "rgba(0,0,0,0.12)";
      m.fillRect(0, y, W, 1.5);
    }
    for (let x = 0; x < W; x += 1.5 * sx) {
      m.fillStyle = "rgba(0,0,0,0.1)";
      m.fillRect(x, 0, 1.5, H);
    }
    speckle(m, W, H, r, 800, 2, ["#9a988f", "#d0cec6"], 0.25);
    for (let f = 0; f < floors; f++) {
      const wh = 1.9 * sy, y = cellY(f) + PH - 0.95 * sy - wh;
      for (let b = 0; b < bays; b++) {
        glass(m, b * PW, y, PW, wh, r, [64, 86, 100]);
        litWindow(e, b * PW + 3, y, PW - 6, wh, r, 0.35);
      }
      m.fillStyle = "#5e646a";
      for (let b = 0; b <= bays; b++) m.fillRect(b * PW - 2, y, 4, wh);
      m.fillRect(0, y - 3, W, 3);
      m.fillStyle = "rgba(0,0,0,0.3)";
      m.fillRect(0, y + wh, W, 3);
    }
  } else if (kind === "concrete") {
    m.fillStyle = "#b5b0a6";
    m.fillRect(0, 0, W, H);
    speckle(m, W, H, r, 4000, 1.5, ["#a29d93", "#c8c3b8", "#8e897f"], 0.45);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = 1.6 * sx, wh = 1.7 * sy;
        const x = b * PW + (PW - ww) / 2, y = cellY(f) + PH - 1.0 * sy - wh;
        m.fillStyle = "#6f6b64";
        m.fillRect(x - 4, y - 4, ww + 8, wh + 8);
        glass(m, x, y, ww, wh, r, [60, 74, 84]);
        m.fillStyle = "#4a4a48";
        m.fillRect(x + ww / 3, y, 3, wh);
        m.fillStyle = "rgba(0,0,0,0.4)";
        m.fillRect(x, y, ww, 5);
        litWindow(e, x, y, ww, wh, r);
        // panel joints
        m.fillStyle = "rgba(60,58,54,0.5)";
        m.fillRect(b * PW, cellY(f), 2, PH);
      }
    for (let f = 0; f < floors; f++) {
      m.fillStyle = "rgba(60,58,54,0.5)";
      m.fillRect(0, cellY(f) + PH - 2, W, 2);
    }
  } else if (kind === "house") {
    // Clapboard siding (white, tinted per house) with shuttered windows.
    m.fillStyle = "#e9e6df";
    m.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 0.2 * sy) {
      m.fillStyle = "rgba(0,0,0,0.13)";
      m.fillRect(0, y, W, 2);
      m.fillStyle = "rgba(255,255,255,0.3)";
      m.fillRect(0, y + 2, W, 1);
    }
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = 0.95 * sx, wh = 1.6 * sy;
        const x = b * PW + (PW - ww) / 2, y = cellY(f) + PH - 0.9 * sy - wh;
        m.fillStyle = "#3b4a3f";
        m.fillRect(x - 0.45 * sx, y, 0.4 * sx, wh);
        m.fillRect(x + ww + 0.05 * sx, y, 0.4 * sx, wh);
        m.fillStyle = "#f6f4ef";
        m.fillRect(x - 3, y - 3, ww + 6, wh + 6);
        glass(m, x, y, ww, wh, r);
        m.fillStyle = "#f6f4ef";
        m.fillRect(x, y + wh / 2 - 1, ww, 3);
        m.fillRect(x + ww / 2 - 1, y, 2, wh);
        litWindow(e, x, y, ww, wh, r, 0.4);
        e.fillStyle = "#000";
        e.fillRect(x, y + wh / 2 - 1, ww, 3);
      }
  } else if (kind === "gothic" || kind === "georgian" || kind === "midcentury" || kind === "buff" || kind === "limestone" || kind === "modbrick") {
    campusFacade(kind, m, e, r, { W, H, PW, PH, sx, sy, bays, floors, cellY });
  } else if ((NORTH_FACADES as string[]).includes(kind)) {
    northFacade(kind as NorthFacadeKind, m, e, r, { W, H, PW, PH, sx, sy, bays, floors, cellY }, { bricks, speckle, sash });
  } else {
    // Parking garage: concrete with open slots.
    m.fillStyle = "#aaa69c";
    m.fillRect(0, 0, W, H);
    speckle(m, W, H, r, 3000, 1.5, ["#9a958b", "#bdb8ad"], 0.45);
    for (let f = 0; f < floors; f++) {
      const y = cellY(f) + 0.35 * sy, h = 1.55 * sy;
      m.fillStyle = "#26282a";
      m.fillRect(0, y, W, h);
      // a car or two
      for (let b = 0; b < bays; b++) {
        if (r() < 0.5) {
          m.fillStyle = ["#7a1d1d", "#d8d8d8", "#2b3a55", "#1d1d1d", "#8a8a8a"][(r() * 5) | 0];
          m.fillRect(b * PW + 20 + r() * 40, y + h - 0.9 * sy, 1.7 * sx, 0.8 * sy);
        }
      }
      e.fillStyle = "rgba(170,200,170,0.55)";
      e.fillRect(0, y, W, h * 0.4);
      m.fillStyle = "#aaa69c";
      for (let b = 0; b <= bays; b++) m.fillRect(b * PW - 0.2 * sx, y, 0.4 * sx, h);
    }
  }

  S = null;
  const map = tex(mc);
  const emissive = tex(ec);
  const specT = tex(scv, false);
  for (const t of [map, emissive, specT]) t.repeat.set(1 / (bayW * bays), 1 / (floorH * floors));
  const f: Facade = { kind, map, emissive, spec: specT, bayW, floorH, bays, floors };
  cache.set("f-" + kind, f);
  return f;
}

export function facadeTex(kind: FacadeKind): Facade {
  return facade(kind);
}

// Plain textures in meters (texture.repeat = 1/meters).
function simple(key: string, size: number, meters: number, draw: (g: Ctx, n: number, r: () => number) => void): THREE.CanvasTexture {
  const hit = cache.get(key) as THREE.CanvasTexture | undefined;
  if (hit) return hit;
  const [c, g] = canvas(size, size);
  draw(g, size, rng(key.length * 131 + key.charCodeAt(1)));
  const t = tex(c);
  t.repeat.set(1 / meters, 1 / meters);
  cache.set(key, t);
  return t;
}

/** Light dressed-stone blocks, near white; tint with vertex color (marble, limestone, sandstone). 4 m tile. */
export function ashlarTex() {
  return simple("ashlar", 512, 4, (g, n, r) => {
    g.fillStyle = "#d3cfc6";
    g.fillRect(0, 0, n, n);
    const ch = n / 8;
    for (let row = 0; row < 8; row++) {
      let x = row % 2 ? -n / 10 : 0;
      while (x < n) {
        const bw = n / 5 + (r() - 0.5) * n / 12;
        const k = 0.93 + r() * 0.09;
        g.fillStyle = rgb(246, 243, 237, k);
        g.fillRect(x + 1, row * ch + 1, Math.min(bw, n - x) - 2, ch - 2);
        x += bw;
      }
    }
    speckle(g, n, n, r, 3000, 1.4, ["#cfcac0", "#ffffff", "#bdb7ad"], 0.35);
  });
}

/** Flat roof membrane with seams and gravel. 8 m tile. */
export function roofFlatTex() {
  return simple("rflat", 256, 8, (g, n, r) => {
    g.fillStyle = "#9d9b96";
    g.fillRect(0, 0, n, n);
    speckle(g, n, n, r, 5000, 1.4, ["#8a8883", "#b3b1ab", "#7c7a75"], 0.6);
    g.fillStyle = "rgba(60,60,60,0.25)";
    for (let x = 0; x < n; x += n / 8) g.fillRect(x, 0, 2, n);
  });
}

/** Slate shingles. 3 m tile. */
export function slateTex() {
  return simple("slate", 256, 3, (g, n, r) => {
    g.fillStyle = "#4a4c52";
    g.fillRect(0, 0, n, n);
    const rows = 12, ch = n / rows;
    for (let row = 0; row < rows; row++) {
      const cw = n / 10;
      for (let x = row % 2 ? -cw / 2 : 0; x < n; x += cw) {
        const k = 0.8 + r() * 0.4;
        g.fillStyle = rgb(112, 116, 124, k);
        g.fillRect(x + 1, row * ch + 1, cw - 2, ch - 2);
        g.fillStyle = "rgba(0,0,0,0.35)";
        g.fillRect(x + 1, row * ch + ch - 3, cw - 2, 2);
      }
    }
  });
}

/** Standing-seam metal (tinted: copper patina, grey zinc). 2 m tile. */
export function seamTex() {
  return simple("seam", 128, 2, (g, n, r) => {
    g.fillStyle = "#e6e6e6";
    g.fillRect(0, 0, n, n);
    for (let x = 0; x < n; x += n / 4) {
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(x, 0, 2, n);
      g.fillStyle = "rgba(255,255,255,0.5)";
      g.fillRect(x + 2, 0, 1, n);
    }
    speckle(g, n, n, r, 400, 2, ["#cfd8d0", "#ffffff", "#bfc4c0"], 0.3);
  });
}

/** Window atlas for hand-built landmark windows: 4x4 cells; map + emissive (random lit per cell). */
export function windowAtlas(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const hit = cache.get("watlas") as { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } | undefined;
  if (hit) return hit;
  const N = 4, C = 128;
  const [mc, m] = canvas(N * C, N * C);
  const [ec, e] = canvas(N * C, N * C);
  e.fillStyle = "#000";
  e.fillRect(0, 0, N * C, N * C);
  const r = rng(4242);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const x = i * C, y = j * C;
      m.fillStyle = "#2a2a2a";
      m.fillRect(x, y, C, C);
      glass(m, x + 6, y + 6, C - 12, C - 12, r, [60, 76, 88]);
      m.fillStyle = "#3a3632";
      m.fillRect(x + C / 2 - 2, y, 4, C);
      m.fillRect(x, y + C * 0.45, C, 4);
      litWindow(e, x + 6, y + 6, C - 12, C - 12, r, 0.3);
      e.fillStyle = "#000";
      e.fillRect(x + C / 2 - 2, y, 4, C);
      e.fillRect(x, y + C * 0.45, C, 4);
    }
  const out = { map: tex(mc), emissive: tex(ec) };
  cache.set("watlas", out);
  return out;
}

/** Text sign texture (not cached). */
export function signTex(lines: { text: string; font: string; color: string; y: number }[], w: number, h: number, bg: string): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const l of lines) {
    g.font = l.font;
    g.fillStyle = l.color;
    g.fillText(l.text, w / 2, l.y * h);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
