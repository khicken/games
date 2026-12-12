// Street paint from the OSM lane tags: lane lines per real cross-section (double yellow, lane dashes, bike / bus lane
// lines, yellow left edge on one-way roadways), turn arrows from turn:lanes, bike-lane symbols and sharrows, "BUS ONLY"
// text, stop bars behind crosswalks, and parking stall striping along parking aisles. Lines go into the shared white /
// yellow ribbons of world-paths.ts; symbols are one merged decal mesh over a canvas atlas (one draw call).
// Cross-section tokens come from laneSection() in scripts/build-campus.mjs.

import * as THREE from "three";
import type { Area, Building, Path, XZ } from "./contracts";

/** Anything paint can be draped on (terrain or a bridge deck). */
export interface Ground {
  at(x: number, z: number): number;
}

/** What world-paths.ts hands in: quads into its white and yellow line ribbons, draped on the current ground. */
export interface LinePaint {
  white(a: XZ, b: XZ, c: XZ, d: XZ, lift: number): void;
  yellow(a: XZ, b: XZ, c: XZ, d: XZ, lift: number): void;
}

// ---------------------------------------------------------------------------------------------
// Polyline helpers

/** Resampled polyline with cumulative length, for points and tangents at any distance along it. */
class Line {
  s: number[] = [0];
  constructor(public pts: XZ[]) {
    for (let i = 1; i < pts.length; i++) this.s.push(this.s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  get length() {
    return this.s[this.s.length - 1];
  }
  /** point at distance d, offset o to the right; tangent (tx, tz) */
  at(d: number, o = 0): { x: number; z: number; tx: number; tz: number } {
    const S = this.s, P = this.pts;
    let i = 1;
    while (i < S.length - 1 && S[i] < d) i++;
    const a = P[i - 1], b = P[i], L = S[i] - S[i - 1] || 1, k = Math.min(1, Math.max(0, (d - S[i - 1]) / L));
    const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
    return { x: a[0] + (b[0] - a[0]) * k - tz * o, z: a[1] + (b[1] - a[1]) * k + tx * o, tx, tz };
  }
}

/** Polyline offset to the right by off (mitred by averaged tangents, as world-paths' ribbons). */
function offsetLine(pts: XZ[], off: number): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < pts.length; i++) {
    // mitred as the ribbons are (lay): the bisector of the two pieces, pushed out 1/cos of the half angle (at most 2x);
    // a chord normal alone pulls the line in along both pieces at a bend (Wade Park's kerb 0.5 m into the lane)
    const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
    const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(c[0] - p[0], c[1] - p[1]);
    const d1x = l1 > 1e-4 ? (p[0] - a[0]) / l1 : 0, d1z = l1 > 1e-4 ? (p[1] - a[1]) / l1 : 0, d2x = l2 > 1e-4 ? (c[0] - p[0]) / l2 : 0, d2z = l2 > 1e-4 ? (c[1] - p[1]) / l2 : 0;
    let tx = d1x + d2x, tz = d1z + d2z;
    const l = Math.hypot(tx, tz);
    if (l < 1e-3) (tx = d1x || d2x), (tz = d1z || d2z);
    else (tx /= l), (tz /= l);
    const sc = l1 > 1e-4 && l2 > 1e-4 ? 1 / Math.max(0.5, tx * d1x + tz * d1z) : 1;
    out.push([p[0] - tz * off * sc, p[1] + tx * off * sc]);
  }
  return out;
}

/** Stripe (solid when gap = 0) of width w along pts, as quads. */
function stripe(put: LinePaint["white"], pts: XZ[], w: number, dash: number, gap: number, lift: number, phase = 0) {
  const L = new Line(pts), len = L.length, step = gap > 0 ? dash + gap : 3;
  for (let s = gap > 0 ? phase % step : 0; s < len - 0.05; s += step) {
    const e = Math.min(len, s + (gap > 0 ? dash : step));
    if (e - s < 0.2) continue;
    const a = L.at(s), b = L.at(e), h = w / 2;
    put([a.x + a.tz * h, a.z - a.tx * h], [b.x + b.tz * h, b.z - b.tx * h], [b.x - b.tz * h, b.z + b.tx * h], [a.x - a.tz * h, a.z + a.tx * h], lift);
  }
}

// ---------------------------------------------------------------------------------------------
// Symbol atlas: 8 x 2 cells of 128 x 256 px, each glyph drawn pointing "up" = the direction of travel.

const CELL = { up: 0, left: 1, right: 2, upLeft: 3, upRight: 4, leftRight: 5, bike: 6, sharrow: 7, bus: 8, only: 9 } as const;
type Glyph = keyof typeof CELL;

function atlasTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 512;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#fff";
  g.strokeStyle = "#fff";
  const cell = (k: number, draw: () => void, mirror = false) => {
    g.save();
    g.translate((k % 8) * 128, Math.floor(k / 8) * 256);
    if (mirror) {
      g.translate(128, 0);
      g.scale(-1, 1);
    }
    draw();
    g.restore();
  };
  const tri = (a: number[], b: number[], c: number[]) => {
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.lineTo(c[0], c[1]);
    g.closePath();
    g.fill();
  };
  const shaft = (x: number, y0: number, y1: number) => g.fillRect(x - 11, y0, 22, y1 - y0);
  const ahead = (x: number) => tri([x - 34, 92], [x, 6], [x + 34, 92]);
  // arm curving off to the left of a shaft at x, from height y, ending in a head pointing left
  const leftArm = (x: number, y: number) => {
    g.lineWidth = 22;
    g.beginPath();
    g.moveTo(x, y + 40);
    g.quadraticCurveTo(x, y - 10, 46, y - 18);
    g.stroke();
    tri([46, y - 52], [4, y - 18], [46, y + 16]);
  };
  cell(CELL.up, () => {
    shaft(64, 90, 252);
    ahead(64);
  });
  cell(CELL.left, () => {
    shaft(84, 150, 252);
    leftArm(84, 120);
  });
  cell(CELL.right, () => {
    shaft(84, 150, 252);
    leftArm(84, 120);
  }, true);
  cell(CELL.upLeft, () => {
    shaft(82, 90, 252);
    ahead(82);
    leftArm(82, 170);
  });
  cell(CELL.upRight, () => {
    shaft(82, 90, 252);
    ahead(82);
    leftArm(82, 170);
  }, true);
  cell(CELL.leftRight, () => {
    shaft(64, 150, 252);
    g.lineWidth = 22;
    for (const m of [1, -1]) {
      g.save();
      if (m < 0) {
        g.translate(128, 0);
        g.scale(-1, 1);
      }
      g.beginPath();
      g.moveTo(64, 160);
      g.quadraticCurveTo(64, 112, 34, 104);
      g.stroke();
      tri([34, 72], [2, 104], [34, 136]);
      g.restore();
    }
  });
  // bicycle seen from above-side, front wheel up (MUTCD 9C-3 bike symbol, simplified), rider as a head + body bar
  const bike = (oy: number, sc: number) => {
    g.save();
    g.translate(64, oy);
    g.scale(sc, sc);
    g.lineWidth = 9;
    g.beginPath();
    g.arc(0, -62, 34, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(0, 62, 34, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(0, -62);
    g.lineTo(-22, 0);
    g.lineTo(0, 62);
    g.moveTo(-22, 0);
    g.lineTo(18, -30);
    g.lineTo(0, -62);
    g.moveTo(-34, -44);
    g.lineTo(26, -44);
    g.stroke();
    g.beginPath();
    g.arc(22, -6, 14, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  cell(CELL.bike, () => bike(128, 1));
  cell(CELL.sharrow, () => {
    bike(170, 0.62);
    g.lineWidth = 16;
    for (const y of [18, 62]) {
      g.beginPath();
      g.moveTo(14, y + 44);
      g.lineTo(64, y);
      g.lineTo(114, y + 44);
      g.stroke();
    }
  });
  const word = (k: number, txt: string) =>
    cell(k, () => {
      g.save();
      g.translate(64, 128);
      g.scale(1, 2.6);
      g.font = `bold ${txt.length > 3 ? 40 : 52}px Arial, Helvetica, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(txt, 0, 0);
      g.restore();
    });
  word(CELL.bus, "BUS");
  word(CELL.only, "ONLY");
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Merged, draped quads with atlas UVs. */
export class DecalBuilder {
  pos: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  /** Where symbols may go (paintClip), or null for anywhere. */
  clip: ((x: number, z: number) => boolean) | null = null;
  constructor(public ground: Ground) {}
  /** glyph centred at (x, z), travel direction (tx, tz), size w across x l along, in metres */
  add(g: Glyph, x: number, z: number, tx: number, tz: number, w: number, l: number, lift: number) {
    if (this.clip && !(this.clip(x - tx * l * 0.5, z - tz * l * 0.5) && this.clip(x + tx * l * 0.5, z + tz * l * 0.5))) return;
    const k = CELL[g], u0 = (k % 8) / 8, u1 = u0 + 1 / 8, vT = 1 - Math.floor(k / 8) * 0.5, vB = vT - 0.5;
    const nx = -tz, nz = tx; // right of travel
    const hw = w / 2, hl = l / 2, base = this.pos.length / 3;
    // back-left, back-right, front-right, front-left
    const c: [number, number, number, number][] = [
      [x - tx * hl - nx * hw, z - tz * hl - nz * hw, u0, vB],
      [x - tx * hl + nx * hw, z - tz * hl + nz * hw, u1, vB],
      [x + tx * hl + nx * hw, z + tz * hl + nz * hw, u1, vT],
      [x + tx * hl - nx * hw, z + tz * hl - nz * hw, u0, vT],
    ];
    // a lone quad is not draped between its corners: lift it by the ground's bulge over its centre
    const mid = this.ground.at(x, z), avg = c.reduce((s, p) => s + this.ground.at(p[0], p[1]), 0) / 4;
    const extra = Math.max(0, mid - avg);
    for (const [px, pz, u, v] of c) {
      this.pos.push(px, this.ground.at(px, pz) + lift + extra, pz);
      this.uv.push(u, v);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); // counter-clockwise seen from above
  }
  build(): THREE.BufferGeometry | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const n = g.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    g.computeBoundingSphere();
    return g;
  }
}

export function decalMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.6, map: atlasTexture(), alphaTest: 0.45 });
}

// ---------------------------------------------------------------------------------------------
// Cross-section

interface Tok {
  t: string; // f r y c b p h
  turn: string;
  bus: boolean;
  sharrow: boolean;
  x0: number; // left edge offset from the path centre (m, + = right)
  x1: number;
  w?: number; // a strip of its own width (the room left over beside capped lanes)
}

const TOK_W: Record<string, number> = { p: 2.4, b: 1.6, c: 3.3, y: 0, h: 1.0 };

/** Streets whose centre is a painted median, yellow hatched between two yellow lines, not a double yellow line ("h"
 * for "y" in the lane plan; OSM has no tag for it). Ford Drive: the fall 2026 aerial shows it from Euclid's side
 * (25,-727) to Mayfield (185,-576), stopping at the crosswalks. */
export const HATCHED = /^Ford Drive$/;

/** Parses a cross-section spec against the drawn half-width (lane widths scale so the paint fills the carriageway). */
export function parseSection(spec: string, hw: number): Tok[] | null {
  if (!spec || spec === "|") return null;
  const raw = spec.split(" ").map((s) => {
    const m = s.match(/^([frybcph])(?::([a-z]+))?(B)?(S)?$/);
    return m ? { t: m[1], turn: m[2] || "", bus: !!m[3], sharrow: !!m[4], x0: 0, x1: 0 } : null;
  });
  if (raw.some((r) => !r)) return null;
  const toks = raw as Tok[];
  const fixed = toks.reduce((s, k) => s + (TOK_W[k.t] ?? 0), 0), nl = toks.filter((k) => k.t === "f" || k.t === "r").length;
  const inner = 2 * hw - 0.6;
  // lane width: what is left after the fixed-width strips; never below 2.6 m (then everything shrinks together)
  let lw = nl ? (inner - fixed) / nl : 0, sc = 1;
  if (nl && lw < 2.6) {
    sc = inner / (fixed + 2.6 * nl);
    lw = 2.6 * sc;
  }
  // lanes wider than 3.6 m: OSM left out the parking or shoulder beside them (the county land cover gives the kerb
  // line, the lane count gives the lanes). Lanes stay 3.5 m; the rest is a strip behind a solid line at the kerb, on
  // both sides of a two-way street, on the right of a one-way carriageway.
  if (nl && lw > 3.6) {
    const extra = (lw - 3.5) * nl, oneway = !toks.some((k) => k.t === "r" || k.t === "y" || k.t === "c" || k.t === "h");
    const strip = (at: number, w: number) => {
      const end = toks[at < 0 ? 0 : toks.length - 1];
      if (end.t === "p") end.w = (end.w ?? TOK_W.p) + w;
      else toks.splice(at < 0 ? 0 : toks.length, 0, { t: "p", turn: "", bus: false, sharrow: false, x0: 0, x1: 0, w });
    };
    if (oneway) strip(1, extra);
    else {
      strip(-1, extra / 2);
      strip(1, extra / 2);
    }
    lw = 3.5;
  }
  let x = -hw + 0.3;
  for (const k of toks) {
    k.x0 = x;
    x += k.t === "f" || k.t === "r" ? lw : (k.w ?? TOK_W[k.t] ?? 0) * sc;
    k.x1 = x;
  }
  return toks;
}

const isLane = (k: Tok) => k.t === "f" || k.t === "r";
const GLYPH: Record<string, Glyph> = { l: "left", r: "right", t: "up", tl: "upLeft", tr: "upRight", lr: "leftRight" };

/** Lane lines, arrows, bike / bus symbols for one carriageway. */
export function paintSection(toks: Tok[], pts: XZ[], lift: number, paint: LinePaint, decals: DecalBuilder) {
  const L = new Line(pts), len = L.length;
  if (len < 4) return;
  const ln = lift + 0.012, dl = lift + 0.016;
  const W = paint.white.bind(paint), Y = paint.yellow.bind(paint);
  const oneway = !toks.some((k) => k.t === "r" || k.t === "y" || k.t === "c" || k.t === "h");
  // lines at each boundary between neighbouring strips
  for (let i = 0; i + 1 < toks.length; i++) {
    const a = toks[i], b = toks[i + 1], x = a.x1;
    if (a.t === "y" || b.t === "y" || a.t === "c" || b.t === "c" || a.t === "h" || b.t === "h") continue; // centre lines: drawn per token below
    if (isLane(a) && isLane(b)) {
      if (a.t !== b.t) {
        // opposing lanes with no centre token: double yellow
        stripe(Y, offsetLine(pts, x - 0.12), 0.1, 0, 0, ln);
        stripe(Y, offsetLine(pts, x + 0.12), 0.1, 0, 0, ln);
      } else if (a.bus || b.bus) stripe(W, offsetLine(pts, x), 0.2, 0, 0, ln);
      else stripe(W, offsetLine(pts, x), 0.12, 3, 9, ln, 2);
    } else if ((isLane(a) && b.t === "b") || (a.t === "b" && isLane(b))) stripe(W, offsetLine(pts, x), 0.15, 0, 0, ln);
    else if ((isLane(a) || a.t === "b") && b.t === "p") stripe(W, offsetLine(pts, x), 0.1, 0, 0, ln);
    else if (a.t === "p" && (isLane(b) || b.t === "b")) stripe(W, offsetLine(pts, x), 0.1, 0, 0, ln);
  }
  for (const k of toks) {
    if (k.t === "y") {
      stripe(Y, offsetLine(pts, k.x0 - 0.12), 0.1, 0, 0, ln);
      stripe(Y, offsetLine(pts, k.x0 + 0.12), 0.1, 0, 0, ln);
    } else if (k.t === "h") {
      // painted median: a solid yellow line each side, 60 cm yellow blocks across it every 6 m (aerial)
      stripe(Y, offsetLine(pts, k.x0 + 0.06), 0.1, 0, 0, ln);
      stripe(Y, offsetLine(pts, k.x1 - 0.06), 0.1, 0, 0, ln);
      for (let s = 2; s + 0.6 < len - 2; s += 6) {
        const A = L.at(s, k.x0 + 0.12), B = L.at(s + 0.6, k.x0 + 0.12), C = L.at(s + 0.6, k.x1 - 0.12), D = L.at(s, k.x1 - 0.12);
        Y([A.x, A.z], [B.x, B.z], [C.x, C.z], [D.x, D.z], ln);
      }
    } else if (k.t === "c") {
      // two-way left turn lane: solid outside, broken inside, on both edges
      stripe(Y, offsetLine(pts, k.x0 + 0.1), 0.1, 0, 0, ln);
      stripe(Y, offsetLine(pts, k.x0 + 0.34), 0.1, 3, 9, ln);
      stripe(Y, offsetLine(pts, k.x1 - 0.1), 0.1, 0, 0, ln);
      stripe(Y, offsetLine(pts, k.x1 - 0.34), 0.1, 3, 9, ln);
    }
  }
  // one-way roadway: yellow left edge line (MUTCD 3B.06), where a travel lane is the leftmost strip
  if (oneway && isLane(toks[0])) stripe(Y, offsetLine(pts, toks[0].x0 + 0.15), 0.1, 0, 0, ln);

  // symbols
  for (const k of toks) {
    const fwd = k.t === "f" || ((k.t === "b" || k.t === "p") && (oneway || k.x0 > 0));
    const put = (g: Glyph, s: number, o: number, w: number, l: number) => {
      if (s < 2 || s > len - 2) return;
      const p = L.at(s, o), sg = fwd ? 1 : -1;
      decals.add(g, p.x, p.z, p.tx * sg, p.tz * sg, w, l, dl);
    };
    const mid = (k.x0 + k.x1) / 2, lw = k.x1 - k.x0;
    // distance from the far end of the carriageway, as seen by a driver in this strip
    const fromEnd = (d: number) => (fwd ? len - d : d);
    if (isLane(k) && k.turn && len > 22) {
      put(GLYPH[k.turn] || "up", fromEnd(9), mid, Math.min(1.2, lw * 0.42), 2.6);
      if (len > 50) put(GLYPH[k.turn] || "up", fromEnd(36), mid, Math.min(1.2, lw * 0.42), 2.6);
    }
    if (isLane(k) && k.bus) {
      for (let s = 25; s < len - 20; s += 70) {
        const d = fromEnd(s);
        put("bus", d, mid, Math.min(2.4, lw * 0.75), 2.4);
        put("only", d + (fwd ? -3.6 : 3.6), mid, Math.min(2.4, lw * 0.75), 2.4);
      }
    }
    if (k.t === "b" && len > 25) {
      for (let s = 15; s < len - 8; s += 55) {
        put("bike", fromEnd(s), mid, Math.min(1.1, lw * 0.75), 1.9);
        put("up", fromEnd(s - 4), mid, Math.min(0.7, lw * 0.45), 1.7);
      }
    }
    if (isLane(k) && k.sharrow && len > 25) {
      // sharrow in the right part of the lane, as the driver sees it
      const o = mid + (fwd ? 1 : -1) * lw * 0.18;
      for (let s = 18; s < len - 8; s += 60) put("sharrow", fromEnd(s), o, 1.0, 2.8);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Stop bars behind crosswalks

/** Offsets [left, right] covering the lanes of one direction plus the bike lane on their outer side, or null. */
function approach(toks: Tok[], d: "f" | "r"): [number, number] | null {
  const ix = toks.map((q, i) => (q.t === d ? i : -1)).filter((i) => i >= 0);
  if (!ix.length) return null;
  let a = ix[0], b = ix[ix.length - 1];
  if (d === "f" && toks[b + 1]?.t === "b") b++;
  if (d === "r" && toks[a - 1]?.t === "b") a--;
  if (d === "f" && !toks.some((q) => q.t === "r") && toks[a - 1]?.t === "b") a--;
  return [toks[a].x0, toks[b].x1];
}

/** For each crosswalk crossing a marked street, a 0.45 m stop bar 1.2 m before it on each approach. */
export function stopBars(paths: Path[], flags: Uint8Array, sections: (Tok[] | null)[], paint: LinePaint, isDeck: (i: number) => boolean) {
  const roads: { i: number; ax: number; az: number; bx: number; bz: number }[] = [];
  paths.forEach((p, i) => {
    if (!sections[i] || isDeck(i)) return;
    for (let k = 1; k < p.pts.length; k++) roads.push({ i, ax: p.pts[k - 1][0], az: p.pts[k - 1][1], bx: p.pts[k][0], bz: p.pts[k][1] });
  });
  const cell = 32, grid = new Map<number, number[]>();
  const key = (x: number, z: number) => Math.floor(x / cell) * 73856 + Math.floor(z / cell);
  roads.forEach((r, n) => {
    const x0 = Math.floor(Math.min(r.ax, r.bx) / cell), x1 = Math.floor(Math.max(r.ax, r.bx) / cell), z0 = Math.floor(Math.min(r.az, r.bz) / cell), z1 = Math.floor(Math.max(r.az, r.bz) / cell);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const k = x * 73856 + z;
      (grid.get(k) || grid.set(k, []).get(k)!).push(n);
    }
  });
  let count = 0;
  paths.forEach((p, ci) => {
    if (p.kind !== "footway" || !((flags[ci] || 0) & 2)) return;
    const chw = p.width / 2;
    for (let k = 1; k < p.pts.length; k++) {
      const [cx0, cz0] = p.pts[k - 1], [cx1, cz1] = p.pts[k];
      const seen = new Set<number>();
      for (const [sx, sz] of [[cx0, cz0], [cx1, cz1], [(cx0 + cx1) / 2, (cz0 + cz1) / 2]]) {
        for (const n of grid.get(key(sx, sz)) || []) {
          if (seen.has(n)) continue;
          seen.add(n);
          const r = roads[n];
          const rx = r.bx - r.ax, rz = r.bz - r.az, sx2 = cx1 - cx0, sz2 = cz1 - cz0, den = rx * sz2 - rz * sx2;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((cx0 - r.ax) * sz2 - (cz0 - r.az) * sx2) / den, u = ((cx0 - r.ax) * rz - (cz0 - r.az) * rx) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const rl = Math.hypot(rx, rz), tx = rx / rl, tz = rz / rl, nx = -tz, nz = tx;
          const sl = Math.hypot(sx2, sz2), sin = Math.abs((tx * sz2 - tz * sx2) / sl);
          if (sin < 0.5) continue; // crossing nearly along the street: not a crosswalk over it
          const px = r.ax + rx * t, pz = r.az + rz * t, d = chw / sin + 1.2;
          const toks = sections[r.i]!;
          // forward lanes (and bike lanes beside them) stop before the walk, backward lanes after it
          for (const dir of [1, -1]) {
            const span = approach(toks, dir > 0 ? "f" : "r");
            if (!span) continue;
            const o0 = span[0] + (dir > 0 && toks.some((q) => q.t === "r") ? 0.25 : 0), o1 = span[1] - (dir < 0 ? 0.25 : 0);
            const bx = px - tx * d * dir, bz = pz - tz * d * dir, h = 0.225;
            const c = (o: number, a: number): XZ => [bx + nx * o + tx * a, bz + nz * o + tz * a];
            paint.white(c(o0, -h), c(o0, h), c(o1, h), c(o1, -h), 0.052);
            count++;
          }
        }
      }
    }
  });
  return count;
}

// ---------------------------------------------------------------------------------------------
// Parking stalls

/** 90-degree stalls (2.7 x 5.4 m) both sides of every parking aisle, where the whole stall lies in a mapped car park,
 * clear of buildings and other paths. */
export function* parkingStalls(paths: Path[], flags: Uint8Array, areas: Area[], buildings: Building[], paint: LinePaint): Generator<void, number, void> {
  const lots = areas.filter((a) => a.kind === "parking").map((a) => ({ a, bb: bbox(a.poly) }));
  // planted islands and lawns inside a car park: no stalls painted over them
  const islands = areas.filter((a) => a.kind === "garden" || a.kind === "grass" || a.kind === "plaza").map((a) => ({ a, bb: bbox(a.poly) })).filter(({ bb }) => (bb[2] - bb[0]) * (bb[3] - bb[1]) < 20000);
  // everything below asks "which polygons are near this point": bucket them so each query tests a handful, not all
  const near = <T extends { bb: [number, number, number, number] }>(list: T[]) => {
    const C = 32, cells = new Map<number, T[]>();
    for (const it of list) {
      const [x0, z0, x1, z1] = it.bb;
      for (let i = Math.floor((x0 - 1) / C); i <= Math.floor((x1 + 1) / C); i++)
        for (let j = Math.floor((z0 - 1) / C); j <= Math.floor((z1 + 1) / C); j++) {
          const k = i * 73856 + j, l = cells.get(k);
          if (l) l.push(it);
          else cells.set(k, [it]);
        }
    }
    const none: T[] = [];
    return (x: number, z: number) => cells.get(Math.floor(x / C) * 73856 + Math.floor(z / C)) ?? none;
  };
  const islandsNear = near(islands);
  const inIsland = (x: number, z: number) => islandsNear(x, z).some(({ a, bb }) => x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && pip(x, z, a.poly));
  const blds = buildings.map((b) => ({ p: b.poly, bb: bbox(b.poly) }));
  const segs: { i: number; ax: number; az: number; bx: number; bz: number; hw: number }[] = [];
  paths.forEach((p, i) => {
    if (p.kind === "rail") return;
    for (let k = 1; k < p.pts.length; k++) segs.push({ i, ax: p.pts[k - 1][0], az: p.pts[k - 1][1], bx: p.pts[k][0], bz: p.pts[k][1], hw: p.width / 2 });
  });
  const cell = 24, grid = new Map<number, number[]>();
  segs.forEach((s, n) => {
    const x0 = Math.floor((Math.min(s.ax, s.bx) - s.hw) / cell), x1 = Math.floor((Math.max(s.ax, s.bx) + s.hw) / cell);
    const z0 = Math.floor((Math.min(s.az, s.bz) - s.hw) / cell), z1 = Math.floor((Math.max(s.az, s.bz) + s.hw) / cell);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) (grid.get(x * 73856 + z) || grid.set(x * 73856 + z, []).get(x * 73856 + z)!).push(n);
  });
  const onPath = (x: number, z: number) => {
    for (const n of grid.get(Math.floor(x / cell) * 73856 + Math.floor(z / cell)) || []) {
      const s = segs[n];
      // the aisle itself counts too: a stall on one leg of an L-shaped aisle must not run into the other leg
      if (segDist(x, z, s.ax, s.az, s.bx, s.bz) < s.hw + 0.3) return true;
    }
    return false;
  };
  // a stall line stops at the lot's edge and at any other street's kerb, drive or walk it reaches (not at its own aisle)
  const clear = (aisle: number) => (x: number, z: number) => {
    for (const n of grid.get(Math.floor(x / cell) * 73856 + Math.floor(z / cell)) || []) {
      const s = segs[n], k = paths[s.i].kind;
      if (s.i !== aisle && segDist(x, z, s.ax, s.az, s.bx, s.bz) < s.hw + (k === "footway" || k === "cycleway" || k === "steps" ? 0.05 : 0.35)) return false;
    }
    return true;
  };
  const lotsNear = near(lots), bldsNear = near(blds);
  const inLot = (x: number, z: number) => lotsNear(x, z).some(({ a, bb }) => x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && pip(x, z, a.poly) && !a.holes?.some((h) => pip(x, z, h)));
  const inBld = (x: number, z: number) => bldsNear(x, z).some(({ p, bb }) => x >= bb[0] - 0.5 && x <= bb[2] + 0.5 && z >= bb[1] - 0.5 && z <= bb[3] + 0.5 && pip(x, z, p));
  const SW = 2.7, SD = 5.4;
  let count = 0;
  // stalls already laid (centre, along-aisle and depth unit vectors): where an aisle turns a corner, the stalls of
  // one leg would run into the other's
  let laid: { x: number; z: number; ux: number; uz: number; vx: number; vz: number }[];
  const laidAt = new Map<number, typeof laid>(), LC = 4; // stalls by 4 m cell (a stall reaches 3.1 m from its centre)
  const lay = (q: (typeof laid)[number]) => {
    const k = Math.floor(q.x / LC) * 73856 + Math.floor(q.z / LC), l = laidAt.get(k);
    if (l) l.push(q);
    else laidAt.set(k, [q]);
  };
  const inLaid = (x: number, z: number) => {
    const i = Math.floor(x / LC), j = Math.floor(z / LC);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const q of laidAt.get((i + a) * 73856 + j + b) ?? []) {
          const dx = x - q.x, dz = z - q.z;
          if (Math.abs(dx * q.ux + dz * q.uz) < SW / 2 && Math.abs(dx * q.vx + dz * q.vz) < SD / 2) return true;
        }
    return false;
  };
  for (let i = 0; i < paths.length; i++) {
    const p = paths[i];
    if (!((flags[i] || 0) & 128)) continue;
    yield;
    const L = new Line(p.pts), len = L.length, hw = p.width / 2, clr = clear(i), keep = (x: number, z: number) => clr(x, z) && inLot(x, z);
    for (const side of [1, -1]) {
      let prev = false; // the stall before this line was valid: close it with this line
      for (let s = 1.2; s <= len - 1.2; s += SW) {
        const a = L.at(s), b = L.at(Math.min(len, s + SW));
        // stalls only along straight runs
        const straight = a.tx * b.tx + a.tz * b.tz > 0.985;
        const nx = -a.tz * side, nz = a.tx * side;
        const ok = (q: number) => {
          const x = a.x + a.tx * q * SW, z = a.z + a.tz * q * SW;
          for (const d of [0.4, SD / 2, SD - 0.05]) { // (the far end too: a stall line ends at SD)
            const px = x + nx * (hw + d), pz = z + nz * (hw + d);
            if (!inLot(px, pz) || inBld(px, pz) || onPath(px, pz) || inIsland(px, pz)) return false;
          }
          return true;
        };
        let here = straight && ok(0.5) && ok(0.06) && ok(0.94) && s + SW <= len - 1.2; // (both side lines on the lot too)
        if (here) {
          const cx = a.x + a.tx * SW * 0.5 + nx * (hw + SD / 2), cz = a.z + a.tz * SW * 0.5 + nz * (hw + SD / 2);
          const probe = [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]];
          if (probe.some(([u, v]) => inLaid(cx + a.tx * u * SW + nx * v * SD, cz + a.tz * u * SW + nz * v * SD))) here = false;
          else lay({ x: cx, z: cz, ux: a.tx, uz: a.tz, vx: nx, vz: nz });
        }
        const line = (q: number) => {
          const x = a.x + a.tx * q, z = a.z + a.tz * q, h = 0.05;
          const e0: XZ = [x + nx * hw, z + nz * hw], e1: XZ = [x + nx * (hw + SD), z + nz * (hw + SD)];
          clipQuad([e0[0] - a.tx * h, e0[1] - a.tz * h], [e1[0] - a.tx * h, e1[1] - a.tz * h], [e1[0] + a.tx * h, e1[1] + a.tz * h], [e0[0] + a.tx * h, e0[1] + a.tz * h], 0.05, keep, paint.white);
          count++;
        };
        if (here || prev) line(0);
        prev = here;
      }
    }
  }
  return count;
}

function bbox(r: XZ[]): [number, number, number, number] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, z] of r) {
    a = Math.min(a, x);
    b = Math.min(b, z);
    c = Math.max(c, x);
    d = Math.max(d, z);
  }
  return [a, b, c, d];
}
function pip(x: number, z: number, r: XZ[]) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
// ---------------------------------------------------------------------------------------------
// Where a street's paint may go

interface ClipSeg {
  i: number;
  ax: number;
  az: number;
  tx: number;
  tz: number;
  L: number;
  l0: number;
  r0: number;
  l1: number;
  r1: number;
}

/** For street i, a test for each point of its paint: on its own carriageway as drawn (p.sides, so a kerb pulled in
 * beside a wall takes the paint with it), and not in the box of a junction. Lane lines stop where a crossing street's
 * carriageway begins; they run on past a side street that ends at this one (a T) and past a minor street crossing a
 * major one. A side-by-side street that is not this one's own continuation keeps its own paint. */
export function paintClip(paths: Path[], flags: Uint8Array): ((i: number) => (x: number, z: number) => boolean) & { any: (x: number, z: number) => boolean } {
  const street = (p: Path) => p.kind === "major" || p.kind === "road";
  const half = (p: Path, k: number, sg: number) => (p.sides ? p.sides[k * 2 + (sg > 0 ? 1 : 0)] : p.width / 2);
  const C = 12, grid = new Map<number, ClipSeg[]>();
  const cell = (x: number, z: number) => Math.floor(x / C) * 8192 + Math.floor(z / C);
  paths.forEach((p, i) => {
    if (!street(p) || (flags[i] || 0) & 64) return;
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const s: ClipSeg = { i, ax, az, tx: (bx - ax) / L, tz: (bz - az) / L, L, l0: half(p, k - 1, -1), r0: half(p, k - 1, 1), l1: half(p, k, -1), r1: half(p, k, 1) };
      const pad = Math.max(s.l0, s.r0, s.l1, s.r1) + 0.5;
      for (let a = Math.floor((Math.min(ax, bx) - pad) / C); a <= Math.floor((Math.max(ax, bx) + pad) / C); a++)
        for (let b = Math.floor((Math.min(az, bz) - pad) / C); b <= Math.floor((Math.max(az, bz) + pad) / C); b++) {
          const key = a * 8192 + b, l = grid.get(key);
          if (l) l.push(s);
          else grid.set(key, [s]);
        }
    }
  });
  // street ends: continuations (pieces of one carriageway, in line) and stems (a street ending on another)
  const nk = (q: XZ) => q[0].toFixed(2) + "," + q[1].toFixed(2);
  const ends = new Map<string, [number, number, number][]>(), nodes = new Map<string, Set<number>>();
  paths.forEach((p, i) => {
    if (!street(p) || (flags[i] || 0) & 64) return;
    for (const q of p.pts) {
      const k = nk(q);
      (nodes.get(k) || nodes.set(k, new Set()).get(k)!).add(i);
    }
    for (const j of [0, p.pts.length - 1]) {
      const a = p.pts[j], b = p.pts[j ? j - 1 : 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = nk(a);
      (ends.get(k) || ends.set(k, []).get(k)!).push([i, (b[0] - a[0]) / L, (b[1] - a[1]) / L]);
    }
  });
  const cont = new Set<number>(), stem = new Set<number>(); // stem: i * 65536 + j = i ends on j and goes no further
  for (const [k, e] of ends) {
    for (const [i, ux, uz] of e) for (const [j, vx, vz] of e) if (i !== j && ux * vx + uz * vz < -0.5) cont.add(i * 65536 + j);
    for (const [i] of e) {
      if (e.some(([j]) => j !== i && cont.has(i * 65536 + j))) continue; // it carries on as another piece
      for (const j of nodes.get(k)!) if (j !== i) stem.add(i * 65536 + j);
    }
  }
  const room = (s: ClipSeg, x: number, z: number) => {
    const t = ((x - s.ax) * s.tx + (z - s.az) * s.tz) / s.L, o = -(x - s.ax) * s.tz + (z - s.az) * s.tx, u = Math.max(0, Math.min(1, t));
    return { t, r: o >= 0 ? s.r0 + (s.r1 - s.r0) * u - o : s.l0 + (s.l1 - s.l0) * u + o };
  };
  // the busway counts as a main road: bus lane lines stop at its crossings like any avenue's
  const major = (i: number) => paths[i].kind === "major" || !!((flags[i] || 0) & 8);
  // junction boxes: nodes where three or more street arms meet; lane lines stop a kerb's width short of the node
  // (the widest arm's half-width), except a main road's through a side street's mouth
  const arms = new Map<string, { x: number; z: number; n: number; r: number; ways: Set<number> }>();
  paths.forEach((p, i) => {
    if (!street(p) || (flags[i] || 0) & 64) return;
    p.pts.forEach((q, k) => {
      const key = nk(q), a = arms.get(key) || arms.set(key, { x: q[0], z: q[1], n: 0, r: 0, ways: new Set() }).get(key)!;
      a.n += k === 0 || k === p.pts.length - 1 ? 1 : 2;
      a.r = Math.max(a.r, half(p, k, -1), half(p, k, 1));
      a.ways.add(i);
    });
  });
  const boxes = new Map<number, { x: number; z: number; r: number; ways: Set<number> }[]>();
  for (const a of arms.values()) {
    if (a.n < 3 || a.ways.size < 2) continue;
    const r = Math.min(14, a.r + 1);
    for (let u = Math.floor((a.x - r) / C); u <= Math.floor((a.x + r) / C); u++)
      for (let v = Math.floor((a.z - r) / C); v <= Math.floor((a.z + r) / C); v++) {
        const key = u * 8192 + v, l = boxes.get(key), b = { x: a.x, z: a.z, r, ways: a.ways };
        if (l) l.push(b);
        else boxes.set(key, [b]);
      }
  }
  // on some street's carriageway, a little in from its kerb, or in the round of a bend (stop bars: they cross the
  // whole road, and at a flared corner would run past the kerb)
  const joints = new Map<number, [number, number, number][]>();
  paths.forEach((p, i) => {
    if (!street(p) || (flags[i] || 0) & 64) return;
    p.pts.forEach((q, k) => {
      if (k && k < p.pts.length - 1) (joints.get(cell(q[0], q[1])) || joints.set(cell(q[0], q[1]), []).get(cell(q[0], q[1]))!).push([q[0], q[1], Math.min(half(p, k, -1), half(p, k, 1))]);
    });
  });
  const any = (x: number, z: number) => {
    for (const s of grid.get(cell(x, z)) || []) {
      const q = room(s, x, z);
      if (q.t >= 0 && q.t <= 1 && q.r >= 0.04) return true;
    }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [jx, jz, h] of joints.get(cell(x, z) + a * 8192 + b) || []) if (Math.hypot(x - jx, z - jz) < h - 0.04) return true;
    return false;
  };
  const per = (i: number) => {
    return (x: number, z: number) => {
      const list = grid.get(cell(x, z)) || [];
      let mine: ClipSeg | null = null, best = -Infinity;
      for (const s of list)
        if (s.i === i) {
          const q = room(s, x, z);
          if (q.t >= -0.02 && q.t <= 1.02 && q.r > best) (best = q.r), (mine = s);
        }
      if (!mine || best < 0.04) return false;
      for (const b of boxes.get(cell(x, z)) || [])
        if (b.ways.has(i) && (x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r && !(major(i) && ![...b.ways].some((j) => j !== i && !cont.has(i * 65536 + j) && major(j)))) return false;
      for (const s of list) {
        if (s.i === i) continue;
        const q = room(s, x, z);
        if (q.t < 0 || q.t > 1 || q.r < 0.15) continue;
        if (Math.abs(mine.tx * s.tx + mine.tz * s.tz) > 0.87) {
          if (!cont.has(i * 65536 + s.i)) return false; // a side-by-side carriageway
        } else if (!stem.has(s.i * 65536 + i) && !(major(i) && !major(s.i))) return false; // a junction box
      }
      return true;
    };
  };
  return Object.assign(per, { any });
}

/** Quad a-b-c-d (a-b and d-c the long sides, or a-d and b-c) cut to the parts whose middle passes keep(), merged runs. */
export function clipQuad(a: XZ, b: XZ, c: XZ, d: XZ, lift: number, keep: (x: number, z: number) => boolean, put: (a: XZ, b: XZ, c: XZ, d: XZ, lift: number) => void) {
  const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), ad = Math.hypot(d[0] - a[0], d[1] - a[1]);
  // p0-p1 and q0-q1: the two long sides, split together
  const [p0, p1, q0, q1] = ab >= ad ? [a, b, d, c] : [a, d, b, c];
  const n = Math.max(1, Math.ceil(Math.max(ab, ad) / 0.75));
  const P = (s: XZ, e: XZ, t: number): XZ => [s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t];
  let run = -1;
  const mid = (t: number) => { const m0 = P(p0, p1, t), m1 = P(q0, q1, t); return keep((m0[0] + m1[0]) / 2, (m0[1] + m1[1]) / 2); };
  // where a run starts or stops between a slice's edge and its middle, find the edge of what keep() allows
  const edge = (out: number, inn: number) => {
    if (mid(out)) return out;
    for (let j = 0; j < 6; j++) { const m = (out + inn) / 2; if (mid(m)) inn = m; else out = m; }
    return inn;
  };
  const flush = (k: number) => {
    if (run < 0) return;
    const t0 = edge(run / n, (run + 0.5) / n), t1 = edge(k / n, (k - 0.5) / n);
    if (ab >= ad) put(P(p0, p1, t0), P(p0, p1, t1), P(q0, q1, t1), P(q0, q1, t0), lift);
    else put(P(p0, p1, t0), P(q0, q1, t0), P(q0, q1, t1), P(p0, p1, t1), lift);
    run = -1;
  };
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, m0 = P(p0, p1, t), m1 = P(q0, q1, t);
    if (keep((m0[0] + m1[0]) / 2, (m0[1] + m1[1]) / 2)) {
      if (run < 0) run = k;
    } else flush(k);
  }
  flush(n);
}
