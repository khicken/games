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

// The last seven are the real-building families (scripts/campus-buildings.mjs): Mather Quad Collegiate Gothic,
// Georgian red brick, 1950-70s brick slabs, tan brick towers, Indiana limestone, 2000s+ brick, and the
// grey limestone Gothic of the Church of the Covenant.
export type FacadeKind = "brick" | "dorm" | "stone" | "modern" | "glass" | "concrete" | "house" | "garage" | "gothic" | "georgian" | "midcentury" | "buff" | "limestone" | "modbrick" | "greystone" | NorthFacadeKind;
/** The wall colour each masonry or panel facade is painted in (sRGB 0-255): the wall's vertex colour multiplies it. */
export const WALL_BASE: Partial<Record<FacadeKind, [number, number, number]>> = {
  brick: [150, 78, 58], dorm: [158, 96, 70], gothic: [138, 64, 48], georgian: [160, 78, 54], midcentury: [128, 64, 48],
  buff: [186, 166, 136], limestone: [218, 212, 197], modbrick: [150, 74, 54], modern: [185, 183, 176],
};

export interface Facade {
  kind: FacadeKind;
  map: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  /** Linear spec map, half resolution: R = glass mask (1 = window glass), G = roughness, B = depth behind the face
   *  (0 = proud stone trim, ~0.18 = wall, frame and glass deeper; see FACADE_DEPTH). Same repeat as map. */
  spec: THREE.CanvasTexture;
  bayW: number; // meters per window bay
  floorH: number; // meters per floor
  bays: number; // bays per tile
  floors: number; // floors per tile
  /** Every pane of glass in one tile, in metres [u0, u1, v0, v1] (v up from the tile's foot): where the rooms inside
   *  put their windows (glass-openings.ts). */
  panes: [number, number, number, number][];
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

// Masonry base coat: the courses, joints and per-brick tone come from wallDetail() in the shader at real brick size, so
// this only lays down the colour and broad, soft firing / weathering patches.
function bricks(g: Ctx, x0: number, y0: number, w: number, h: number, r: () => number, base: [number, number, number], _mortar: string, _cw: number, _ch: number, vary = 0.16) {
  g.fillStyle = rgb(base[0], base[1], base[2]);
  g.fillRect(x0, y0, w, h);
  mottle(g, x0, y0, w, h, r, vary);
}

function mottle(g: Ctx, x0: number, y0: number, w: number, h: number, r: () => number, vary: number) {
  const n = Math.round((w * h) / 2600);
  for (let i = 0; i < n; i++) {
    const R = 14 + r() * 40, x = x0 + r() * w, y = y0 + r() * h;
    const gr = g.createRadialGradient(x, y, 0, x, y, R);
    const c = r() < 0.5 ? "0,0,0" : "255,240,220";
    gr.addColorStop(0, `rgba(${c},${(vary * 0.28).toFixed(3)})`);
    gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr;
    g.fillRect(x - R, y - R, R * 2, R * 2);
  }
}

/**
 * Tiling masonry detail, shared by every facade of a family: RG = surface normal (0.5 = flat), B = brick tone,
 * A = mortar. Laid out at real size (modular brick 21 x 6.8 cm; 40 cm ashlar courses) in `meters`.
 */
export function wallDetail(kind: "brick" | "ashlar"): { tex: THREE.DataTexture; meters: [number, number] } {
  const hit = cache.get("det-" + kind) as { tex: THREE.DataTexture; meters: [number, number] } | undefined;
  if (hit) return hit;
  const N = 512, r = rng(kind === "brick" ? 771 : 1337);
  const ht = new Float32Array(N * N), tone = new Float32Array(N * N), mort = new Float32Array(N * N);
  // tiling value noise
  const grid = (n: number) => {
    const g = Float32Array.from({ length: n * n }, () => r());
    return (x: number, y: number) => {
      const fx = (x / N) * n, fy = (y / N) * n, i = Math.floor(fx), j = Math.floor(fy);
      const sx = (fx - i) ** 2 * (3 - 2 * (fx - i)), sy = (fy - j) ** 2 * (3 - 2 * (fy - j));
      const G = (a: number, b: number) => g[((b + n) % n) * n + ((a + n) % n)];
      return (G(i, j) * (1 - sx) + G(i + 1, j) * sx) * (1 - sy) + (G(i, j + 1) * (1 - sx) + G(i + 1, j + 1) * sx) * sy;
    };
  };
  const fine = grid(128), mid = grid(40);
  const block = (x0: number, y0: number, w: number, h: number, joint: number, t: number, rough: number) => {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        const k = (y % N) * N + (((x % N) + N) % N);
        const e = Math.min(x - x0, x0 + w - 1 - x, y - y0, y0 + h - 1 - y); // px from the edge
        mort[k] = e < joint ? 1 : 0;
        ht[k] = Math.min(1, Math.max(0, (e - joint + 1) / 2)) + (e >= joint ? (mid(x, y) - 0.5) * rough + (fine(x, y) - 0.5) * rough * 0.7 : 0);
        tone[k] = t + (fine(x, y) - 0.5) * 0.16 + (mid(x, y) - 0.5) * 0.12;
      }
  };
  const meters: [number, number] = kind === "brick" ? [3.41, 2.17] : [3.6, 2.4];
  if (kind === "brick") {
    for (let row = 0; row < 32; row++)
      for (let c = 0; c < 16; c++) {
        const v = r();
        block(c * 32 + (row % 2) * 16, row * 16, 32, 16, 1, v < 0.1 ? 0.22 + r() * 0.1 : v > 0.93 ? 0.8 : 0.42 + r() * 0.2, 0.35);
      }
  } else {
    // six courses, heights alternating a little, blocks of varied length
    const hs = [96, 74, 88, 82, 98, 74];
    let y = 0;
    for (const h of hs) {
      const off = Math.floor(r() * 120);
      let x = 0;
      while (x < N) {
        let w = 78 + Math.floor(r() * 80);
        if (N - x - w < 70) w = N - x;
        block(x + off, y, w, h, 1, 0.34 + r() * 0.34, 0.9);
        x += w;
      }
      y += h;
    }
  }
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const k = y * N + x, at = (a: number, b: number) => ht[((b + N) % N) * N + ((a + N) % N)];
      d[k * 4] = 128 - Math.max(-1, Math.min(1, (at(x + 1, y) - at(x - 1, y)) * 0.6)) * 127;
      d[k * 4 + 1] = 128 - Math.max(-1, Math.min(1, (at(x, y + 1) - at(x, y - 1)) * 0.6)) * 127;
      d[k * 4 + 2] = Math.max(0, Math.min(255, tone[k] * 255));
      d[k * 4 + 3] = mort[k] * 255;
    }
  const tex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  const out = { tex, meters };
  cache.set("det-" + kind, out);
  return out;
}

// Spec map being painted alongside the facade (null outside facade()): R = glass mask, G = roughness. Every glass()
// call marks its pane glossy glass with a satin frame border, so the material can reflect the real sky there.
let S: Ctx | null = null;
const SPEC_FRAME = "rgb(0,130,196)", SPEC_GLASS = "rgb(255,12,215)", SPEC_PROUD = "rgb(0,215,0)", SPEC_RECESS = "rgb(0,200,165)";
/** Meters of relief the spec map's B channel spans (0..255), and the wall face's place in it. */
export const FACADE_DEPTH = 0.2, SPEC_WALL_B = 46;
let PANES: number[][] | null = null; // glass() rects in canvas pixels while a facade is painted
function specRect(x: number, y: number, w: number, h: number, style: string) {
  if (!S) return;
  if (style === SPEC_GLASS) PANES?.push([x, y, w, h]);
  S.fillStyle = style;
  S.fillRect(x, y, w, h);
}
// Dressed stone standing a few cm proud of the wall (sills, lintels, string courses): painted on the facade and raised
// in the spec map.
function proud(m: Ctx, x: number, y: number, w: number, h: number) {
  m.fillRect(x, y, w, h);
  specRect(x, y, w, h, SPEC_PROUD);
}
// Panels set back in the wall (spandrels between piers).
function recess(m: Ctx, x: number, y: number, w: number, h: number) {
  m.fillRect(x, y, w, h);
  specRect(x, y, w, h, SPEC_RECESS);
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
  specRect(x, y, w, h, SPEC_FRAME);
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
    specRect(xx, y, mw, h, SPEC_FRAME);
    e.fillRect(xx, y, mw, h);
  }
  for (let q = 1; q < rows; q++) {
    const yy = y + (h * q) / rows - mw / 2;
    m.fillRect(x, yy, w, mw);
    specRect(x, yy, w, mw, SPEC_FRAME);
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
    bricks(m, 0, 0, W, H, r, WALL_BASE.gothic!, "#a99a86", 0.23 * sx, 0.075 * sy * 1.6, 0.26);
    speckle(m, W, H, r, 1400, 2, ["#4a2018", "#b07a62", "#2e1a14"], 0.3);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = 2.0 * sx, wh = 2.3 * sy, sill = 0.95 * sy;
        const x = b * PW + (PW - ww) / 2, y = cellY(f) + PH - sill - wh;
        m.fillStyle = lime;
        proud(m, x - 6, y - 6, ww + 12, wh + 14); // surround
        proud(m, x - 12, y - 16, ww + 24, 8); // hood mould
        proud(m, x - 12, y - 16, 6, 22); // label stops
        proud(m, x + ww + 6, y - 16, 6, 22);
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
        proud(m, x, y + wh * 0.7 - 3, ww, 5); // stone transom
        e.fillStyle = "#000";
        e.fillRect(x, y + wh * 0.7 - 3, ww, 5);
      }
    // limestone string course above the ground floor
    m.fillStyle = lime;
    proud(m, 0, cellY(0) - 7, W, 7);
    m.fillStyle = "rgba(0,0,0,0.25)";
    m.fillRect(0, cellY(0), W, 2);
  } else if (kind === "georgian") {
    // Georgian Revival: warm red brick, white 6-over-6 sash windows, splayed jack-arch lintels with a keystone.
    bricks(m, 0, 0, W, H, r, WALL_BASE.georgian!, "#c9bca8", 0.24 * sx, 0.075 * sy * 1.6, 0.18);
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
        specRect(x - 6, y - 12, ww + 12, 12, SPEC_PROUD);
        m.fillStyle = "#f2ede2";
        proud(m, x + ww / 2 - 6, y - 15, 12, 15);
        m.fillStyle = "rgba(0,0,0,0.25)";
        m.fillRect(x + ww / 2 + 6, y - 15, 2, 15);
        // stone sill
        m.fillStyle = "#e2dacb";
        proud(m, x - 6, y + wh, ww + 12, 6);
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
    bricks(m, 0, 0, W, H, r, WALL_BASE.midcentury!, "#a39484", 0.24 * sx, 0.075 * sy * 1.6, 0.16);
    speckle(m, W, H, r, 900, 2, ["#4a261c", "#a07060"], 0.25);
    for (let f = 0; f < floors; f++) {
      const y0 = cellY(f);
      m.fillStyle = "#cfc8bc";
      proud(m, 0, y0 + PH - 0.32 * sy, W, 0.32 * sy); // slab edge
      m.fillStyle = "rgba(0,0,0,0.28)";
      m.fillRect(0, y0 + PH - 0.32 * sy - 2, W, 2);
      for (let b = 0; b < bays; b++) {
        const ww = 1.9 * sx, wh = 1.35 * sy, sill = 0.9 * sy;
        const x = b * PW + (PW - ww) / 2, y = y0 + PH - sill - wh;
        // spandrel under the window (porcelain-enamel panel)
        m.fillStyle = "#4f5a5e";
        recess(m, x, y + wh, ww, sill - 0.55 * sy);
        m.fillStyle = "rgba(255,255,255,0.08)";
        m.fillRect(x, y + wh, ww, 3);
        sash(m, e, x, y, ww, wh, r, "#b9bdbf", 2, 1, 3, [66, 82, 92], 0.38);
        m.fillStyle = "#b9bdbf";
        m.fillRect(x, y + wh * 0.62, ww, 2); // hopper rail
      }
    }
  } else if (kind === "buff") {
    // Tan brick tower: continuous ribbon windows with aluminum mullions between buff brick bands.
    bricks(m, 0, 0, W, H, r, WALL_BASE.buff!, "#b4ab9c", 0.24 * sx, 0.075 * sy * 1.6, 0.1);
    speckle(m, W, H, r, 800, 2, ["#94826a", "#ddd0b8"], 0.25);
    for (let f = 0; f < floors; f++) {
      const y0 = cellY(f);
      const wh = 1.4 * sy, y = y0 + PH - 0.95 * sy - wh;
      m.fillStyle = "#d9d3c6";
      proud(m, 0, y0 + PH - 0.28 * sy, W, 0.28 * sy);
      for (let b = 0; b < bays; b++) {
        for (const half of [0, 1]) sash(m, e, b * PW + half * (PW / 2), y, PW / 2, wh, r, "#8f969a", 1, 1, 3, [62, 80, 92], 0.36);
      }
      m.fillStyle = "rgba(0,0,0,0.3)";
      m.fillRect(0, y + wh, W, 3);
    }
  } else if (kind === "limestone") {
    // Indiana limestone: smooth large blocks, tall windows in dark bronze frames recessed between piers, a
    // recessed spandrel panel between floors so each bay reads as one vertical strip.
    bricks(m, 0, 0, W, H, r, WALL_BASE.limestone!, "", 0, 0, 0.1);
    speckle(m, W, H, r, 2200, 1.4, ["#c6bfae", "#ece6d6", "#a8a090"], 0.3);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = 1.55 * sx, wh = 2.45 * sy, sill = 0.75 * sy;
        const x = b * PW + (PW - ww) / 2, y = cellY(f) + PH - sill - wh;
        // recessed spandrel strip (continues the window column)
        m.fillStyle = "#a59d8c";
        recess(m, x, y + wh, ww, sill + 2);
        recess(m, x, cellY(f) - 2, ww, y - cellY(f) + 2);
        m.fillStyle = "rgba(0,0,0,0.35)";
        m.fillRect(x, cellY(f) - 2, 4, PH + 4); // pier shadow
        sash(m, e, x + 4, y, ww - 4, wh, r, "#3b3631", 2, 2, 4, [64, 76, 84], 0.42);
      }
  } else {
    // 2000s+ brick (Fayette, Noyes, Tubbs Jones, the research buildings): darker iron-spot brick with big punched
    // windows in charcoal metal frames, alternating wide and narrow bays, a few with a metal panel beside.
    bricks(m, 0, 0, W, H, r, WALL_BASE.modbrick!, "#8e8478", 0.3 * sx, 0.09 * sy * 1.6, 0.22);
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
        proud(m, x - 4, y + wh, ww + 8, 5); // cast stone sill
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
    greystone: [3.8, 4.4, 6, 3],
    ...NORTH_SPEC,
  };
  const [bayW, floorH, bays, floors] = spec[kind];
  const PW = 128, PH = 128;
  const W = bays * PW, H = floors * PH;
  const [mc, m] = canvas(W, H);
  // night windows at half resolution (soft light shapes; saves three quarters of the memory)
  const [ec, e] = canvas(W / 2, H / 2);
  e.scale(0.5, 0.5);
  e.fillStyle = "#000";
  e.fillRect(0, 0, W, H);
  // spec map at half resolution, drawn in the same coordinates; the wall's own roughness first
  const [scv, sctx] = canvas(W / 2, H / 2);
  sctx.scale(0.5, 0.5);
  const wallRough: Record<FacadeKind, number> = {
    brick: 0.9, dorm: 0.9, stone: 0.86, modern: 0.55, glass: 0.4, concrete: 0.9, house: 0.7, garage: 0.95,
    gothic: 0.9, georgian: 0.9, midcentury: 0.88, buff: 0.88, limestone: 0.8, modbrick: 0.86, greystone: 0.88,
    precast: 0.86, ribbed: 0.9, punched: 0.88, warehouse: 0.86,
  };
  sctx.fillStyle = `rgb(0,${Math.round(wallRough[kind] * 255)},${SPEC_WALL_B})`;
  sctx.fillRect(0, 0, W, H);
  S = sctx;
  PANES = [];
  const r = rng(kind.length * 977 + kind.charCodeAt(0) * 13);
  // px per meter
  const sx = PW / bayW, sy = PH / floorH;
  // Canvas y is down; floor f (0 = ground) occupies rows [H - (f+1)*PH, H - f*PH].
  const cellY = (f: number) => H - (f + 1) * PH;

  if (kind === "brick" || kind === "dorm") {
    const base = WALL_BASE[kind]!;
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
          proud(m, x - 5, y - 9, ww + 10, 9);
          proud(m, x - 4, y + wh, ww + 8, 6);
          m.fillStyle = "rgba(0,0,0,0.25)";
          m.fillRect(x - 4, y + wh + 6, ww + 8, 2);
          // frame and glass
          m.fillStyle = "#ece8df";
          m.fillRect(x, y, ww, wh);
          specRect(x, y, ww, wh, SPEC_FRAME);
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
        proud(m, 0, cellY(f) + PH - 5, W, 5);
      }
  } else if (kind === "stone" || kind === "greystone") {
    // Weathered Berea sandstone ashlar (stone) or pale grey Indiana limestone (greystone, Church of the Covenant)
    // with pointed (gothic) windows; the grey church has taller, narrower lancets.
    const grey = kind === "greystone", dress = grey ? "#c4c0b6" : "#bdae92";
    bricks(m, 0, 0, W, H, r, grey ? [180, 172, 158] : [170, 156, 140], "", 0, 0, grey ? 0.16 : 0.3);
    speckle(m, W, H, r, 2500, 1.6, grey ? ["#8a867e", "#cfcbc2", "#77736c"] : ["#6f5f48", "#d8c8a8", "#5a5040"], 0.22);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < bays; b++) {
        const ww = (grey ? 1.05 : 1.25) * sx, wh = (grey ? 3.0 : 2.5) * sy, sill = (grey ? 0.75 : 0.9) * sy;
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
        m.fillStyle = dress;
        path(m, -5);
        m.fill();
        if (S) {
          path(S, -5);
          S.fillStyle = SPEC_PROUD;
          S.fill();
          path(S, 1);
          S.save();
          S.clip();
        }
        m.fillStyle = "#2d2a26";
        path(m, 0);
        m.fill();
        m.save();
        path(m, 2);
        m.clip();
        glass(m, x, y, ww, wh, r, [62, 70, 74]);
        S?.restore();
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
        m.fillStyle = grey ? dress : "#3a352e"; // stone mullion on the church
        m.fillRect(x + ww / 2 - 1.5, y + arch * 0.5, 3, wh - arch * 0.5);
        m.fillRect(x, y + wh * 0.62, ww, 3);
        specRect(x + ww / 2 - 2, y + arch * 0.5, 4, wh - arch * 0.5, SPEC_FRAME);
        specRect(x, y + wh * 0.62, ww, 3, SPEC_FRAME);
        m.fillStyle = dress;
        proud(m, x - 6, y + wh, ww + 12, 7);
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
    m.fillStyle = "#" + WALL_BASE.modern!.map((v) => v.toString(16).padStart(2, "0")).join("");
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
        specRect(x - 4, y - 4, ww + 8, wh + 8, SPEC_FRAME);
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
      recess(m, 0, y, W, h);
      // a car or two
      for (let b = 0; b < bays; b++) {
        if (r() < 0.5) {
          m.fillStyle = ["#4d2022", "#8f9194", "#2b3a55", "#17181a", "#5f6163"][(r() * 5) | 0];
          m.fillRect(b * PW + 20 + r() * 40, y + h - 0.5 * sy, 1.7 * sx, 0.5 * sy); // the roof of it, over the parapet
        }
      }
      e.fillStyle = "rgba(170,200,170,0.55)";
      e.fillRect(0, y, W, h * 0.4);
      m.fillStyle = "#aaa69c";
      for (let b = 0; b <= bays; b++) proud(m, b * PW - 0.2 * sx, y, 0.4 * sx, h);
    }
  }

  S = null;
  const panes = PANES!.map(([x, y, w, h]): [number, number, number, number] => [x / sx, (x + w) / sx, (H - y - h) / sy, (H - y) / sy]);
  PANES = null;
  const map = tex(mc);
  const emissive = tex(ec);
  const specT = tex(scv, false);
  for (const t of [map, emissive, specT]) t.repeat.set(1 / (bayW * bays), 1 / (floorH * floors));
  const f: Facade = { kind, map, emissive, spec: specT, bayW, floorH, bays, floors, panes };
  cache.set("f-" + kind, f);
  return f;
}

/** Luminance of a facade's painted wall colour (linear), or 0 for facades without one. */
export function wallLum(kind: FacadeKind): number {
  const b = WALL_BASE[kind];
  if (!b) return 0;
  const c = new THREE.Color().setRGB(b[0] / 255, b[1] / 255, b[2] / 255, THREE.SRGBColorSpace);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}
/** A vertex colour that makes a facade's bare wall come out in its own colour (hex) rather than tinting the painted
 *  masonry (a buff or grey building on the red brick facade): the colour plus 2, which the facade shader
 *  (buildings-kit.ts) reads as "recolour the wall to this, keep the brick's shading; trim and glass as painted". */
export function wallTrue(kind: FacadeKind, hex: string): THREE.Color {
  const want = new THREE.Color(hex);
  return WALL_BASE[kind] ? want.setRGB(want.r + 2, want.g + 2, want.b + 2) : want;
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
  return simple("ashlar2", 512, 4, (g, n, r) => {
    g.fillStyle = "#b4aea2";
    g.fillRect(0, 0, n, n);
    const ch = n / 8;
    for (let row = 0; row < 8; row++) {
      let x = row % 2 ? -n / 10 : 0;
      while (x < n) {
        const bw = n / 5 + (r() - 0.5) * n / 12;
        const k = 0.84 + r() * 0.2, h = (r() - 0.5) * 12; // each block its own shade, some warmer
        g.fillStyle = rgb(246 + h, 243, 237 - h, k);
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
  return simple("slate2", 256, 3, (g, n, r) => {
    g.fillStyle = "#4b4a48";
    g.fillRect(0, 0, n, n);
    const rows = 12, ch = n / rows;
    for (let row = 0; row < rows; row++) {
      const cw = n / 10;
      for (let x = row % 2 ? -cw / 2 : 0; x < n; x += cw) {
        const k = 0.8 + r() * 0.4;
        const h = r(); // mostly grey, some greenish and some brown slates
        g.fillStyle = h < 0.6 ? rgb(112, 111, 108, k) : h < 0.82 ? rgb(104, 108, 98, k) : rgb(112, 102, 94, k);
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
