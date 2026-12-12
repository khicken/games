// Shared prop library: chairs, tables, plants, bookcases, monitors and vending machines, modelled once here and
// used by every interior through the Builder. Each prop is a handful of boxes and cards written into the room's
// per-material buffers, so a hundred chairs cost no extra draw calls (merging beats InstancedMesh here: one
// mesh per material per room, already lit by the vertex bake, and no per-instance matrices to upload).
import type { V3 } from "../buildings-geo";
import { artUV } from "../interiors-tex";
import type { Builder, Dir } from "./kit";

/** Local frame of a prop facing `face`: u runs to the viewer's right, v toward the front. */
function frame(x: number, z: number, face: Dir) {
  const fx = face === 2 ? 1 : face === 3 ? -1 : 0, fz = face === 0 ? 1 : face === 1 ? -1 : 0;
  const rx = fz, rz = -fx; // the right hand of someone standing in front, looking back at it
  const P = (u: number, v: number): [number, number] => [x + rx * u + fx * v, z + rz * u + fz * v];
  /** box sized along u (w) and v (d) */
  const dims = (w: number, d: number): [number, number] => (fz ? [w, d] : [d, w]);
  return { fx, fz, P, dims, along: fz !== 0 };
}

/** Classroom/cafe chair: four tube legs, a seat with some thickness, two back posts and a backrest that leans. */
export function chair(b: Builder, x: number, z: number, face: Dir, col: string, y: number, leg: string) {
  const { P, dims } = frame(x, z, face);
  const L = b.m("metal", leg);
  for (const [u, v] of [[-0.19, 0.18], [0.19, 0.18], [-0.19, -0.18], [0.19, -0.18]]) {
    const [px, pz] = P(u, v);
    L.box(px, y, pz, 0.026, 0.44, 0.026);
  }
  const [sx, sz] = P(0, 0.01), [sw, sd] = dims(0.45, 0.43);
  b.m("fabric", col).box(sx, y + 0.44, sz, sw, 0.045, sd);
  b.m("fabric", col, 0.7).box(sx, y + 0.425, sz, sw - 0.04, 0.015, sd - 0.04);
  for (const u of [-0.19, 0.19]) {
    const [ax, az] = P(u, -0.19), [bx, bz] = P(u, -0.25);
    b.beam("metal", leg, [ax, y + 0.44, az], [bx, y + 0.86, bz], 0.024, 0.024);
  }
  const [cx, cz] = P(0, -0.215), [dx, dz] = P(0, -0.25);
  b.beam("fabric", col, [cx, y + 0.56, cz], [dx, y + 0.85, dz], 0.43, 0.03);
}

/** Four-leg table with an apron under the top; the top has a thin edge band. */
export function table(b: Builder, x: number, z: number, w: number, d: number, h: number, col: string, k: Parameters<Builder["m"]>[0]) {
  const t = w * d > 3 ? 0.05 : 0.035;
  b.m(k, col).box(x, h - t, z, w, t, d);
  b.m(k, col, 0.75).box(x, h - t - 0.004, z, w + 0.008, 0.012, d + 0.008);
  const lx = w / 2 - 0.07, lz = d / 2 - 0.07, a = 0.07;
  const M = b.m("metal", "#4f545b");
  for (const [p, q] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) M.box(x + p, 0, z + q, 0.045, h - t, 0.045);
  if (h > 0.6) {
    M.box(x, h - t - a, z - lz, w - 0.16, a, 0.02);
    M.box(x, h - t - a, z + lz, w - 0.16, a, 0.02);
    M.box(x - lx, h - t - a, z, 0.02, a, d - 0.16);
    M.box(x + lx, h - t - a, z, 0.02, a, d - 0.16);
  }
}

/** Potted plant: a tapered pot with a rim and soil, and crossed cards of leaves (cut out by alpha test). */
export function potted(b: Builder, x: number, z: number, s: number, pot: string, y = 0) {
  const r = b.rc, kind = Math.floor(r() * 4);
  b.cyl("plaster", pot, x, y, z, 0.2 * s, 0.42 * s, 0.25 * s, 12);
  b.cyl("plaster", pot, x, y + 0.42 * s, z, 0.27 * s, 0.05 * s, 0.27 * s, 12, false);
  b.cyl("concrete", "#3a2c20", x, y + 0.44 * s, z, 0.245 * s, 0.012, 0.245 * s, 12, false);
  // card size by kind: tall broad leaves, a wide palm, short upright swords, a low mound
  const [W, Hh] = [[0.95, 1.25], [1.35, 1.2], [0.6, 0.85], [0.8, 0.6]][kind];
  const c = kind % 2, rr = Math.floor(kind / 2);
  const uv = [c / 2 + 0.004, 1 - (rr + 1) / 2 + 0.004, (c + 1) / 2 - 0.004, 1 - rr / 2 - 0.004];
  const q = [uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]];
  const y0 = y + 0.4 * s, g = b.m("leaf", "#ffffff");
  const a0 = r() * Math.PI, n = 3;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i * Math.PI) / n, ca = Math.cos(a) * (W / 2) * s, sa = Math.sin(a) * (W / 2) * s;
    const lean = 0.06 * s;
    const A: V3 = [x - ca, y0, z - sa], B: V3 = [x + ca, y0, z + sa];
    g.quad(A, B, [x + ca + Math.cos(a + 1.57) * lean, y0 + Hh * s, z + sa + Math.sin(a + 1.57) * lean], [x - ca + Math.cos(a + 1.57) * lean, y0 + Hh * s, z - sa + Math.sin(a + 1.57) * lean], q);
  }
  // a tipped card on top so the plant still reads from above the rim
  if (kind < 2) {
    const a = a0 + 0.8, ca = Math.cos(a) * 0.4 * s, sa = Math.sin(a) * 0.4 * s;
    g.quad([x - ca, y0 + 0.55 * Hh * s, z - sa], [x + ca, y0 + 0.55 * Hh * s, z + sa], [x + ca * 0.4 - sa, y0 + Hh * s * 0.9, z + sa * 0.4 + ca], [x - ca * 0.4 - sa, y0 + Hh * s * 0.9, z - sa * 0.4 + ca], q);
  }
}

/** Bookcase bays: a carcass with sides, plinth, top and fixed shelves, books set back from the shelf edges.
 *  `faces` lists which side(s) hold books: +1 the +z (or +x) side, -1 the other. */
export function bookcase(b: Builder, x: number, z: number, len: number, h: number, alongX: boolean, faces: (1 | -1)[], depth = 0.6) {
  const wood = "#6b4a32", dark = "#4e3524";
  const B = (a: number, y: number, c: number, la: number, hh: number, dc: number, col = wood) => {
    if (alongX) b.m("furn", col).box(x + a, y, z + c, la, hh, dc);
    else b.m("furn", col).box(x + c, y, z + a, dc, hh, la);
  };
  const hd = depth / 2;
  b.collide(alongX ? x - len / 2 : x - hd, alongX ? x + len / 2 : x + hd, 0, h, alongX ? z - hd : z - len / 2, alongX ? z + hd : z + len / 2);
  B(0, 0, 0, len, 0.09, depth - 0.04, dark); // plinth
  B(0, h - 0.04, 0, len + 0.03, 0.04, depth + 0.02); // top
  B(0, 0.09, 0, len - 0.04, h - 0.13, 0.02, dark); // back or middle panel
  const bays = Math.max(1, Math.round(len / 0.9));
  for (let i = 0; i <= bays; i++) B(-len / 2 + (i * len) / bays, 0, 0, i === 0 || i === bays ? 0.03 : 0.022, h - 0.04, depth);
  const yb = 0.09, hb = h - 0.13;
  for (const f of faces) {
    const dir: Dir = alongX ? (f > 0 ? 0 : 1) : f > 0 ? 2 : 3;
    // books stand back 4 cm from the shelf edge; a random start along the texture so no two cases match
    const u0 = Math.floor(b.rc() * 9) + (b.rc() < 0.5 ? 0.5 : 0);
    b.rectV("books", "#ffffff", alongX ? x : z, yb, (alongX ? z : x) + f * (hd - 0.04), len - 0.04, hb, dir, [u0, 0, u0 + len, 1]);
    for (let k = 0; k <= 5; k++) B(0, yb + (hb * k) / 5 - (k === 5 ? 0.02 : 0.005), f * (hd / 2 - 0.005), len - 0.02, 0.022, hd - 0.01);
  }
}

/** Flat monitor on a stand: a dark bezel, the picture inset 1.5 cm, a keyboard in front. */
export function monitor(b: Builder, x: number, y: number, z: number, face: Dir, w = 0.56, cell = 13, keys = true) {
  const { P, dims } = frame(x, z, face);
  const hgt = w * 0.6, K = b.m("metal", "#1b1d20");
  const [bx, bz] = P(0, -0.05), [bw, bd] = dims(0.22, 0.17);
  K.box(bx, y, bz, bw, 0.012, bd);
  const [nx, nz] = P(0, -0.08), [nw, nd] = dims(0.05, 0.03);
  K.box(nx, y, nz, nw, 0.14, nd);
  const [px, pz] = P(0, -0.05), [pw, pd] = dims(w, 0.03);
  K.box(px, y + 0.1, pz, pw, hgt, pd);
  const along = face < 2, c = (along ? pz : px) + (face === 0 || face === 2 ? 0.0155 : -0.0155);
  b.rectV("art", "#ffffff", along ? px : pz, y + 0.1 + 0.015, c, w - 0.03, hgt - 0.035, face, artUV(cell));
  if (keys) {
    const [kx, kz] = P(0, 0.2), [kw, kd] = dims(0.44, 0.14);
    b.m("metal", "#2b2e33").box(kx, y, kz, kw, 0.018, kd);
    b.m("plaster", "#8a8e94").box(kx, y + 0.018, kz, kw - 0.03, 0.004, kd - 0.03);
    const [mx, mz] = P(0.32, 0.2), [mw, md] = dims(0.06, 0.1);
    b.m("metal", "#2b2e33").box(mx, y, mz, mw, 0.025, md);
  }
}

/** Snack machine: cabinet, lit glass front with rows of packets on coils, keypad, card reader, delivery bin. */
export function vending(b: Builder, x: number, z: number, face: Dir, body = "#1f2a44") {
  const { P, dims } = frame(x, z, face);
  const [w, d] = dims(0.92, 0.82);
  b.box("metal", body, x, 0, z, w, 1.83, d);
  const along = face < 2, s = face === 0 || face === 2 ? 1 : -1;
  const front = (along ? z : x) + s * 0.411;
  const at = (u: number) => {
    const [px, pz] = P(u, 0);
    return along ? px : pz;
  };
  const q = (k: Parameters<Builder["m"]>[0], col: string, u: number, y: number, ww: number, hh: number, off = 0) => b.rectV(k, col, at(u), y, front + s * off, ww, hh, face);
  // the glass: a lit back wall, 6 shelves of packets on coils
  q("light", "#e8f0f4", -0.11, 0.5, 0.6, 1.22, 0.001);
  const packs = ["#d8262f", "#f3c623", "#2b6cb0", "#3e8e41", "#f08a24", "#6b3fa0", "#c0392b", "#1e1e1e", "#e8e2d0"];
  for (let row = 0; row < 6; row++) {
    const y = 0.56 + row * 0.2;
    q("metal", "#7d838a", -0.11, y - 0.02, 0.6, 0.02, 0.004);
    for (let i = 0; i < 5; i++) {
      const col = packs[Math.floor(b.rc() * packs.length)], ph = 0.1 + b.rc() * 0.05;
      q("plaster", col, -0.11 - 0.24 + i * 0.12, y, 0.085, ph, 0.006);
      q("plaster", "#ffffff", -0.11 - 0.24 + i * 0.12, y + ph * 0.45, 0.05, 0.018, 0.007);
    }
  }
  // frame round the glass, keypad column, brand band, delivery flap
  q("metal", "#14181f", -0.11, 0.47, 0.66, 0.03, 0.002);
  q("metal", "#14181f", -0.11, 1.72, 0.66, 0.03, 0.002);
  q("metal", "#2a2e35", 0.33, 0.47, 0.2, 1.28, 0.002);
  q("light", "#7cf0a0", 0.33, 1.45, 0.14, 0.05, 0.004);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) q("plaster", "#d6d8db", 0.33 - 0.045 + c * 0.045, 1.04 + r * 0.075, 0.035, 0.05, 0.004);
  q("metal", "#111316", 0.33, 0.86, 0.12, 0.1, 0.004);
  q("light", "#d8262f", 0, 1.76, 0.88, 0.05, 0.002);
  q("metal", "#0b0c0e", -0.11, 0.12, 0.6, 0.26, 0.002);
  q("metal", "#3a3f46", -0.11, 0.3, 0.56, 0.05, 0.004);
  b.lights.push({ x: along ? at(0) : front + s * 0.7, z: along ? front + s * 0.7 : at(0), y: 1.1, r: 1.8, k: 0.12, t: [0.9, 1, 1.1] });
}
