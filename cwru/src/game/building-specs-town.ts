// Rows for the streets round the campus: Little Italy and Murray Hill, Cedar and Carnegie, Stokes and Euclid, Wade Park.
// What the fields mean: the types at the top of building-from-spec.ts.
import type { Spec } from "./building-from-spec";
import type { Building } from "./contracts";
import type { XZ } from "./contracts";
import type { Frame } from "./buildings-geo";
import type { Kit } from "./buildings-kit";
import { obb, signedArea } from "./buildings-shape";
import { face, letters, slab, win } from "./building-kit";
import { colBox, steps } from "./landmarks-kit";
import { pavementOf } from "./pavement";

const SV = "Google Street View, May 2026";
const SVold = "Google Street View, 2019 to 2024";

/** 1900s to 1920s brick apartment houses and schools. */
const old = (is: string, more: Partial<Spec> = {}): Spec => ({
  is, kind: "apartment", src: SV, sure: "photo", wall: "brick", col: "#c98f7a", win: { as: "pair", every: 3.6 }, base: { h: 0.6, col: "#cfc4ae" },
  cornice: { col: "#d9cdb6", h: 0.5, out: 0.3 }, cope: "#d9cdb6", trim: "#e4dac4", ...more,
});
/** 2010s and 2020s apartment blocks: brick below, light panels above, balconies. */
const newApts = (is: string, more: Partial<Spec> = {}): Spec => ({
  is, kind: "modern", src: SV, sure: "photo", wall: "modbrick", col: "#d99a82", fh: 3.1, gh: 4.2, upper: { from: 2, wall: "plain", col: "#d9dcdc" },
  win: { as: "slider", every: 3.8, w: 1.7, h: 1.7, sill: 0.6, o: { frame: "#3a3f44", cols: 2 } }, ground: { as: "big", every: 4.2 }, cope: "#6a7075", roof: { as: "flat", col: "#e6e4de" }, ...more,
});
/** Cleveland Clinic and hospital research buildings: glass bands and white metal. */
const clinic = (is: string, more: Partial<Spec> = {}): Spec => ({
  is, kind: "office", src: SVold, sure: "photo", wall: "plain", col: "#e3e6e8", fh: 4.2, gh: 5, win: { as: "ribbon", h: 2.1, sill: 0.8, o: { frame: "#8a939a" } },
  ground: "curtain", cope: "#eef0f1", units: 6, ...more,
});
/** Cupola and spire of the old Christian Science church (now Nottingham Spirk), white over a brick octagon. */
const cupola: NonNullable<Spec["extra"]> = ({ k, ring, top }) => {
  let x = 0, z = 0;
  for (const p of ring) { x += p[0] / ring.length; z += p[1] / ring.length; }
  const w = k.g.plain.setCol("#f1efe9");
  k.g.brick.setCol("#d99a82").box(x, top, z, 11, 5, 11, Math.PI / 8);
  w.box(x, top + 5, z, 12, 0.7, 12, Math.PI / 8);
  w.box(x, top + 5.7, z, 7, 5.5, 7, Math.PI / 8);
  w.box(x, top + 11.2, z, 7.8, 0.6, 7.8, Math.PI / 8);
  w.box(x, top + 11.8, z, 4.4, 4.5, 4.4, Math.PI / 8);
  k.g.seam.setCol("#7f9a8c").box(x, top + 16.3, z, 3, 1.6, 3, Math.PI / 8);
  w.box(x, top + 17.9, z, 0.6, 6, 0.6);
};

/** The wall of a spec building nearest a point: its frame (local x along, -z outward), length, and where the point is along it. */
const wallNear = (walls: Parameters<NonNullable<Spec["extra"]>>[0]["walls"], p: XZ) => {
  let best = walls[0], bd = Infinity, bt = 0;
  for (const w of walls) {
    const a = w.F.p(0, 0, 0), q = w.F.p(w.L, 0, 0), dx = (q[0] - a[0]) / w.L, dz = (q[2] - a[2]) / w.L;
    const t = Math.max(0, Math.min(w.L, (p[0] - a[0]) * dx + (p[1] - a[2]) * dz)), d = Math.hypot(a[0] + dx * t - p[0], a[2] + dz * t - p[1]);
    if (d < bd) (bd = d), (best = w), (bt = t);
  }
  return { F: best.F, L: best.L, t: bt, w: best };
};
/** Broad stone steps from a wall down to the first pavement, in two flights with a landing between, a top landing at the door. */
function broadSteps(k: Kit, F: Frame, c: number, wTop: number, wLow: number, yT: number, col: string) {
  const P = pavementOf(k.world.data);
  let D = 1;
  while (D < 14 && [-wLow / 2, 0, wLow / 2].every((x) => { const p = F.p(c + x, 0, -D - 0.1); return P.depth(p[0], p[2]) <= 0.08; })) D += 0.1;
  const bot = F.p(c, 0, -D), y0 = k.world.heightAt(bot[0], bot[2]), n = Math.round((yT - y0) / 0.165);
  if (n < 1 || D < 2.5) return;
  const g = k.g.ashlar.setCol(col), nU = Math.ceil(n / 2), nL = n - nU, rise = (yT - y0) / n, tread = Math.min(0.34, (D - 2.2) / n), yM = y0 + rise * nL;
  const zU = -1.6 - nU * tread, zL = -D + nL * tread;
  F.box(g, c, y0 - 0.3, -0.8, wTop, yT - y0 + 0.3, 1.6); // top landing
  colBox(k, F, c, -0.8, wTop, 1.6, y0 - 0.3, yT);
  steps(k, F, c, wTop, zU, -1.6, yM, yT, col);
  if (zL < zU - 0.05) {
    F.box(g, c, y0 - 0.3, (zU + zL) / 2, wLow, yM - y0 + 0.3, zU - zL);
    colBox(k, F, c, (zU + zL) / 2, wLow, zU - zL, y0 - 0.3, yM);
  }
  if (nL) steps(k, F, c, wLow, -D, zL, y0, yM, col);
}

/** University Circle United Methodist (Street View May 2026 from E 107th St): the west front is a tall stone tower face,
 *  a great traceried window over a pointed-arch doorway with twin lancets either side, and broad steps to the street. */
const ucumcFront: NonNullable<Spec["extra"]> = ({ k, walls, g0, lo }) => {
  const { F, L } = wallNear(walls, [-396, -201.5]), c = L / 2, H = g0 + 17, STONE = "#8f826f", TRIM = "#cfc3a6", LEAD = "#3b3a36";
  const st = () => k.g.ashlar.setCol(STONE), tr = () => k.g.ashlar.setCol(TRIM);
  F.box(st(), c, lo - 0.5, 6, L + 0.1, H - lo + 0.5, 12.1); // the tower, 12 m back into the church
  F.box(tr(), c, H, 6, L + 0.3, 0.45, 12.3); // coping
  for (const x of [0.35, L - 0.35]) F.box(st(), x, lo - 0.5, -0.1, 0.7, H - lo - 1.5, 0.1); // corner buttresses
  F.box(tr(), c, g0 + 5.9, -0.1, L - 1.6, 0.25, 0.1); // string course under the great window
  win(k, F, c, g0 + 6.5, 4.6, 4, { arch: "pointed", rise: 2.7, frame: LEAD, cols: 5, rows: 4, trim: TRIM, tw: 0.35, sill: TRIM, hood: true, z: -0.05 });
  // the doorway: oak doors under a pointed fanlight in a deep moulded surround
  face(k.g.plain.setCol("#6d4c30"), F, c - 1.2, c + 1.2, g0, g0 + 2.9, -0.07);
  win(k, F, c, g0 + 2.9, 2.4, 0.05, { arch: "pointed", rise: 1.4, frame: LEAD, cols: 3, trim: TRIM, tw: 0.45, hood: true, z: -0.05 });
  for (const s of [-1, 1]) {
    F.box(tr(), c + s * 1.45, g0, -0.12, 0.5, 2.95, 0.12);
    for (const d of [-0.33, 0.33]) win(k, F, c + s * 3.6 + d, g0 + 1.1, 0.42, 1.5, { arch: "pointed", frame: LEAD, trim: TRIM, tw: 0.12, sill: TRIM, z: -0.05 });
  }
  broadSteps(k, F, c, L - 1, L + 3, g0, "#c9c3b6");
};

/** Where a world point falls along a spec wall (metres from its start). */
const tOn = (F: Frame, L: number, p: XZ) => { const a = F.p(0, 0, 0), q = F.p(L, 0, 0); return ((p[0] - a[0]) * (q[0] - a[0]) + (p[1] - a[2]) * (q[2] - a[2])) / L; };
/** A disc in a wall plane (z negative = proud), facing out. */
function disc(k: Kit, col: string, F: Frame, x: number, y: number, r: number, z: number, n = 16) {
  const g = k.g.ashlar.setCol(col);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    g.triOut(F.p(x, y, z), F.p(x + r * Math.cos(a0), y + r * Math.sin(a0), z), F.p(x + r * Math.cos(a1), y + r * Math.sin(a1), z), -F.s, 0, -F.c);
  }
}
/** A round-arched opening: dark inside, a stone arch ring and jambs; y0 its floor, sp the springing. */
function archOpen(k: Kit, F: Frame, x: number, y0: number, sp: number, w: number, dark: string, trim: string, tw = 0.3) {
  const r = w / 2, n = 10, o: [number, number, number] = [-F.s, 0, -F.c];
  face(k.g.plain.setCol(dark), F, x - r, x + r, y0, sp, -0.06);
  const g = k.g.plain.setCol(dark);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI;
    g.triOut(F.p(x, sp, -0.06), F.p(x + r * Math.cos(a0), sp + r * Math.sin(a0), -0.06), F.p(x + r * Math.cos(a1), sp + r * Math.sin(a1), -0.06), ...o);
  }
  const s = k.g.ashlar.setCol(trim), R = r + tw;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    s.quadOut(F.p(x + r * c0, sp + r * s0, -0.1), F.p(x + r * c1, sp + r * s1, -0.1), F.p(x + R * c1, sp + R * s1, -0.1), F.p(x + R * c0, sp + R * s0, -0.1), ...o);
  }
  slab(s, F, x - R, x - r, y0, sp, 0.1);
  slab(s, F, x + r, x + R, y0, sp, 0.1);
}

/** Pentecostal Church of Christ (Street View May 2026 from Chester): the south front is a buff brick gable with a
 *  corbel table under its rakes and a stone rose at the top, over a great round-arched traceried window between two
 *  round-headed lights; a stone ledge runs across it two metres up. East of it a low arcaded porch with a red tile roof. */
const pentecostalFront: NonNullable<Spec["extra"]> = ({ k, walls, g0, top }) => {
  const { F, L } = wallNear(walls, [-558.5, -178]), c = L / 2, TRIM = "#ddd2b8", LEAD = "#3b3a36", EAVE = g0 + 12, RISE = 3.3;
  const sill = Math.max(g0 + 3.2, top + 0.9); // the stone ledge is the low wings' roof line, the windows a metre over it
  win(k, F, c, sill, 4.2, 5.1, { arch: "round", frame: LEAD, cols: 4, rows: 4, trim: TRIM, tw: 0.35, sill: TRIM, hood: true });
  for (const s of [-1, 1]) win(k, F, c + s * 3.9, sill, 1.25, 3.3, { arch: "round", frame: LEAD, rows: 3, cols: 2, trim: TRIM, tw: 0.2, sill: TRIM });
  slab(k.g.ashlar.setCol(TRIM), F, 0, L, top - 0.3, top + 0.05, 0.2); // the ledge
  // the rose: a carved stone wheel in the gable
  disc(k, TRIM, F, c, EAVE + 0.4, 1.35, -0.1);
  disc(k, "#a8987c", F, c, EAVE + 0.4, 0.95, -0.12);
  disc(k, TRIM, F, c, EAVE + 0.4, 0.4, -0.14, 10);
  // corbel table under the rakes and cornices on the corner piers
  const st = k.g.ashlar.setCol(TRIM), yr = (x: number) => EAVE + RISE * (1 - Math.abs(x - c) / c);
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? 0 : L, x1 = c;
    st.quadOut(F.p(x0, EAVE - 0.45, -0.12), F.p(x1, yr(x1) - 0.45, -0.12), F.p(x1, yr(x1) - 0.25, -0.12), F.p(x0, EAVE - 0.25, -0.12), -F.s, 0, -F.c);
    for (let d = 2.2; d < c - 0.3; d += 0.75) { const x = x0 - s * d; slab(st, F, x - 0.11, x + 0.11, yr(x) - 0.95, yr(x) - 0.45, 0.12); }
    slab(st, F, Math.min(x0, x0 - s * 2), Math.max(x0, x0 - s * 2), EAVE - 0.4, EAVE + 0.05, 0.3);
  }
  // the porch: arches on its west and south faces, a hipped red tile roof over a stone cornice
  const W = wallNear(walls, [-548.5, -174]), S = wallNear(walls, [-546, -170]), ARCH = "#2f2a25";
  const gS = k.world.heightAt(-546, -169.5), gW = k.world.heightAt(-549, -174);
  archOpen(k, S.F, S.L / 2, gS, gS + 2.4, 3, ARCH, TRIM);
  const tB = tOn(W.F, W.L, [-548.5, -172.2]), tP = tOn(W.F, W.L, [-548.5, -176.4]);
  archOpen(k, W.F, tB, gW, gW + 2.4, 3, ARCH, TRIM);
  for (const d of [-0.5, 0.5]) archOpen(k, W.F, tP + d, gW + 2.2, gW + 3.3, 0.7, ARCH, TRIM, 0.12);
  const x0 = -548.5, x1 = -543.5, z0 = -180.4, z1 = -170, ov = 0.35, h = 1.5, y = top + 0.3;
  k.g.ashlar.setCol(TRIM).box((x0 + x1) / 2, top - 0.25, (z0 + z1) / 2, x1 - x0 + 0.3, 0.55, z1 - z0 + 0.3);
  const R = k.g.slate.setCol("#a0573f"), a = x0 - ov, b = x1 + ov, n = z0, sz = z1 + ov, m = (a + b) / 2, rz = sz - (b - a) / 2;
  R.quadOut([a, y, sz], [a, y, n], [m, y + h, n], [m, y + h, rz], -1, 1, 0);
  R.quadOut([b, y, sz], [b, y, n], [m, y + h, n], [m, y + h, rz], 1, 1, 0);
  R.triOut([a, y, sz], [b, y, sz], [m, y + h, rz], 0, 1, 1);
};

/** Aura (Street View May 2026 from E 105th St): the ground floor of the south part of the east front is a black
 *  storefront of big panes between panels of orange wood fins, the name in letters on a black band. */
const auraFront: NonNullable<Spec["extra"]> = ({ k, walls, g0 }) => {
  const { F, L, w } = wallNear(walls, [-605, 845]), tS = tOn(F, L, [-604.95, 863.1]), tN = tOn(F, L, [-604.95, 825]);
  const a0 = Math.min(tS, tN), a1 = Math.max(tS, tN), dir = tS < tN ? 1 : -1, y1 = g0 + 4;
  const doors = w.taken.filter((r) => r.y0 < g0 + 1 && r.x1 > a0 && r.x0 < a1);
  const clear = (x0: number, x1: number) => !doors.some((r) => r.x1 > x0 - 0.1 && r.x0 < x1 + 0.1);
  // the black frame, in pieces between the doors
  let x = a0;
  for (const r of [...doors].sort((p, q) => p.x0 - q.x0)) { if (r.x0 - 0.1 > x + 0.3) face(k.g.plain.setCol("#25272a"), F, x, r.x0 - 0.1, g0 - 0.6, y1, -0.18); x = Math.max(x, r.x1 + 0.1); }
  if (a1 > x + 0.3) face(k.g.plain.setCol("#25272a"), F, x, a1, g0 - 0.6, y1, -0.18);
  const mod = [["fins", 2], ["sign", 3.2], ["glass", 3.4], ["fins", 1.4], ["glass", 3.4], ["fins", 2.2], ["glass", 4.2], ["fins", 1.4]] as const;
  for (let t = tS + dir * 0.3, i = 0; (tN - t) * dir > 0.8; i++) {
    const [kind, wd] = mod[i % mod.length], t2 = t + dir * Math.min(wd, Math.abs(tN - t)), p = Math.min(t, t2) + 0.12, q = Math.max(t, t2) - 0.12;
    if (clear(p, q)) {
      if (kind === "fins") {
        face(k.g.plain.setCol("#c4743e"), F, p, q, g0, y1 - 0.25, -0.2);
        const sl = k.g.plain.setCol("#6e3d1f");
        for (let u = p + 0.2; u < q - 0.05; u += 0.24) face(sl, F, u - 0.03, u + 0.03, g0, y1 - 0.25, -0.21);
      } else if (kind === "sign") {
        face(k.g.glass.setCol("#46545b"), F, p, q, g0, y1 - 1.4, -0.2);
        letters(k, F, "AURA", (p + q) / 2, y1 - 1.05, -0.21, 0.55, "#d8d2c4", "plain", 0.12, 0.03);
      } else {
        face(k.g.glass.setCol("#46545b"), F, p, q, g0, y1 - 0.25, -0.2);
        const mu = k.g.plain.setCol("#1d1f22");
        face(mu, F, (p + q) / 2 - 0.04, (p + q) / 2 + 0.04, g0, y1 - 0.25, -0.21);
        face(mu, F, p, q, g0 + 2.5, g0 + 2.56, -0.21);
      }
    }
    t = t2;
  }
};

/** Taussig (Street View May 2026, from the east): the north half of the east front is one blue glass curtain wall. */
const taussigGlass: NonNullable<Spec["extra"]> = ({ k, walls, g0, top }) => {
  const { F, L } = wallNear(walls, [-629, 262]), a = F.p(0, 0, 0), q = F.p(L, 0, 0);
  const tAt = (z: number) => (L * (z - a[2])) / (q[2] - a[2]), x0 = Math.max(0.2, Math.min(tAt(234.6), tAt(253))), x1 = Math.min(L - 0.2, Math.max(tAt(234.6), tAt(253)));
  const y1 = top + 1.5, M = k.g.plain.setCol("#5b6a78");
  face(k.g.glass.setCol("#4f7fae"), F, x0, x1, g0, y1, -0.1);
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.round((x1 - x0) / 1.5)) F.box(M, x, g0, -0.14, 0.08, y1 - g0, 0.08);
  for (let y = g0 + 5; y < y1; y += 4.2) F.box(M, (x0 + x1) / 2, y, -0.14, x1 - x0, 0.1, 0.08);
  F.box(k.g.plain.setCol("#4f7fae"), (x0 + x1) / 2, top - 0.2, 2, x1 - x0, y1 - top + 0.2, 4); // its top storey, back from the face
};

export const TOWN_SPECS: Record<string, Spec> = {
  // ---- Little Italy and Murray Hill
  w962742755: old("Alta House: 1900 settlement house, red brick, round-arched windows, stone-trimmed entrance tower", { year: 1900, col: "#b47566", floors: 2, gh: 4, win: { as: "arch", every: 3.3, w: 1.3, h: 2.3 }, belts: { at: [1], col: "#d7c9ad" }, sign: { text: "ALTA HOUSE", as: "board", y: 3.4, w: 2.4, h: 0.45, bg: "#7d1f24", col: "#f1e6c8" }, porch: { as: "awning", col: "#7d1f24" } }),
  w984701488: old("Murray Hill Galleries: the 1909 Murray Hill School, red brick, tall arched ground-floor windows, galleries inside", { year: 1909, col: "#c58370", floors: 3, gh: 4.2, ground: { as: "arch", every: 3.6, w: 1.8, h: 2.8 }, win: { as: "triple", every: 3.6, w: 2.4, h: 2 } }),
  w984700816: old("Murray Hill Condominiums: an old brick school turned flats, tall many-paned windows", { col: "#b47a66", floors: 4, win: { as: "steel", every: 3.4, w: 2.2, h: 2.2 }, sure: "photo" }),
  w984702806: newApts("Random Road Lofts: red brick lofts with a grey-green bay tower over the entrance", { year: 2006, col: "#c9826e", upper: undefined, floors: 4, win: { as: "sash", every: 3, w: 1.3, h: 1.9 }, bays: { on: "door", n: 1, w: 3.4, d: 0.8, from: 1, mat: "seam", col: "#8a9a92", win: "pair" } }),
  w837952912: newApts("La Collina apartments over Mayfield Road, red brick below, white and grey panels above, shop windows on Mayfield (Street View May 2026)", { year: 2016, floors: 5, ground: null, shop: { on: "N", frame: "#2a2d30" }, upper: { from: 2, wall: "plain", col: "#dcdfe1" }, strips: [{ every: 7.6, w: 3.6, col: "#8f9599", from: 2 }], balconies: { on: "front", every: 7.6, w: 2.6, d: 0.9, col: "#3a3f44", rail: "#3a3f44", from: 2 } }),
  w904908486: old("The Piscopo: dark red brick, stacked red porches, shops below", { col: "#9e6656", floors: 3, ground: null, shop: { on: "front", frame: "#3a2e28", awning: "#7a1f24" }, balconies: { on: "front", every: 6.5, w: 3.4, d: 1, col: "#a8352e", rail: "#a8352e", from: 1 } }),
  w984697957: old("Michaelangelo's restaurant, 2198 Murray Hill: dark brick, awnings, sign", { col: "#9e6a5c", floors: 2, sure: "guess", ground: null, shop: { on: "front", frame: "#2a2420", awning: "#2f4a34" }, sign: { text: "Michaelangelo's", as: "board", y: 3.4, w: 3, h: 0.5, bg: "#2f4a34", col: "#f1e6c8", serif: true } }),
  w984699714: { is: "Former Wolf Pack Chorus (closed February 2025): low beige stucco with black-framed windows", kind: "shop", src: SV, sure: "photo", wall: "plain", col: "#d6ccb6", floors: 1, gh: 4, win: { as: "big", every: 4, w: 2, h: 1.8, o: { frame: "#1f2124", cols: 2 } }, cope: "#c4b9a3" },
  w531468206: old("Cleveland Montessori: three-storey red brick school, wide many-paned windows, stone trim", { kind: "school", col: "#c58370", floors: 3, gh: 4, fh: 3.9, win: { as: "steel", every: 4.2, w: 3.2, h: 2.2, o: { frame: "#f1efe9", cols: 4, rows: 3, sill: "#e0d5bb" } }, sign: { text: "Cleveland Montessori", as: "board", y: 3.6, w: 3.2, h: 0.45, bg: "#2c4a6a" } }),
  w981901776: { is: "The Sculpture Center: low red brick workshop, tall green-framed windows", kind: "industrial", src: SV, sure: "photo", wall: "brick", col: "#b5705e", floors: 1, gh: 5.4, win: { as: "sash", every: 5, w: 1.2, h: 2.4, sill: 1, o: { frame: "#2f4a34", rows: 2, sill: "#cfc4ae", lintel: "#cfc4ae" } }, cope: "#c9bfab", sign: { text: "THE SCULPTURE CENTER", as: "letters", y: 4.4, h: 0.4, col: "#efe9dc" } },
  w981901772: { is: "University Circle Police: yellow-brown brick, big green garage door, ivy", kind: "industrial", src: SV, sure: "photo", wall: "buff", col: "#c9a57c", floors: 2, win: { as: "small", every: 5 }, cope: "#a8865f", sign: { text: "UNIVERSITY CIRCLE POLICE", as: "letters", y: 5.4, h: 0.35, col: "#2a2e33" } },
  w981092611: { is: "Case EMS: grey frame house with a deep front porch", kind: "house", src: SV, sure: "photo", wall: "house", col: "#a9b2bb", floors: 2, porch: { as: "porch", w: 7, d: 2.4, col: "#f1efe9" }, sign: { text: "Case EMS", as: "board", y: 2.8, w: 1.6, h: 0.35, bg: "#0a304e" } },
  w109767280: { is: "CWRU Art Studio, Adelbert Road: low brown brick with dark shingle roofs and a round window", kind: "brickhouse", src: SV, sure: "photo", wall: "brick", col: "#a87b66", floors: 1, gh: 4, win: { as: "big", every: 4.2 }, roof: { as: "gable", col: "#5a4a40", rise: 2.6 }, chimneys: 0, sign: { text: "Art Studio", as: "board", y: 3, w: 2, h: 0.4, bg: "#0a304e" } },
  w978129528: { is: "Jolly's Pizza & Pub, in the old Barking Spider carriage house: small brick, gable roof", kind: "brickhouse", src: "Cleveland Scene 2025", sure: "written", wall: "brick", col: "#b98472", floors: 1, gh: 3.6, roof: { as: "gable", col: "#4a4542" }, porch: { as: "awning", col: "#2f3b34" }, sign: { text: "Jolly's", as: "board", y: 3, w: 1.8, h: 0.45, bg: "#a8352e" } },
  w981454862: { is: "Bon Appetit offices: small red brick house with a steep gable", kind: "brickhouse", src: SV, sure: "photo", wall: "brick", col: "#c08070", floors: 1, gh: 3.2, roof: { as: "gable", col: "#5d5550", rise: 3.6 } },
  w981900465: { is: "J & L Market: one storey of brick under a dark shingle roof with a gable over the door", kind: "shop", src: SV, sure: "photo", wall: "brick", col: "#9c6c5c", floors: 1, gh: 3.8, roof: { as: "hip", col: "#4f4038", rise: 2.6, ov: 0.8 }, ground: null, shop: { on: "front", frame: "#2a2420" }, sign: { text: "J & L MARKET", as: "board", y: 3.1, w: 2.6, h: 0.45, bg: "#f1e6c8", col: "#7a1f24" } },
  w984707559: old("Overlook Park apartments: four storeys of red brick round a garden, white columned entrance", { col: "#b5786a", floors: 4, porch: { as: "portico", w: 3.4, d: 1.4, h: 3.2, col: "#f1efe9" } }),
  w716708030: old("Waldorf Towers: 1960s red-brown brick apartment slab", { kind: "walkup", print: "midcentury", wall: "midcentury", col: "#b5786a", win: { as: "slider", every: 3.6 }, cornice: undefined, cope: "#c9bfab" }),
  w857852821: old("Cedar Glen Parkway condominiums: 1920s brick with stone trim, a stacked porch tower in the middle", { col: "#a86a5e", floors: 4, porch: { as: "porch", w: 5, d: 2, floors: 4, col: "#cdbf9f" }, belts: { at: [1], col: "#d7c9ad" } }),
  w979441198: old("Park View Dwellings: five storeys of dark red brick with a corner turret", { col: "#a86357", floors: 5, extra: undefined }),
  w986832173: old("Foley Medical building: 1920s brick, stone trim, ivy", { col: "#9e7a5c", wall: "buff", floors: 4 }),
  w349306192: old("Cornell Medical building: red brick", { col: "#c08070", sure: "guess", floors: 3, cornice: undefined }),
  w985637879: { is: "UH Building 2: one-storey cream stucco office", kind: "office", src: SV, sure: "photo", wall: "plain", col: "#e5ddca", floors: 1, gh: 3.6, win: { as: "big", every: 3.6, w: 1.6, h: 1.6, sill: 0.9 }, cope: "#d4cab4" },

  // ---- Wade Park, Magnolia, East Boulevard
  w463523485: { is: "Wade Park community centre: red brick foursquare, dark hipped roof", kind: "brickhouse", src: SV, sure: "photo", wall: "brick", col: "#b5705e", floors: 2, roof: { as: "hip", col: "#4a4542", rise: 2.8, ov: 0.6 }, porch: { as: "hood", col: "#f1efe9" } },
  w981894949: { is: "Hawken School, Magnolia: brick manor with a slate roof and tall chimneys", kind: "brickhouse", src: SV, sure: "photo", wall: "brick", col: "#c07a66", floors: 2, roof: { as: "hip", col: "#7a7470", rise: 4 }, dormers: { n: 2, w: 1.5, col: "#efeae0" }, chimneys: 2 },
  w983735008: { is: "Mastery School of Hawken: Georgian red brick, white doorway", kind: "brickhouse", src: SV, sure: "photo", wall: "brick", col: "#c07a66", floors: 3, roof: { as: "hip", col: "#7a7470", rise: 3 }, porch: { as: "portico", w: 3.2, d: 1.6, h: 3, col: "#f1efe9" } },
  w716002693: { is: "Mastery School of Hawken, second building", kind: "brickhouse", src: SV, sure: "guess", wall: "brick", col: "#c07a66", floors: 2, roof: { as: "hip", col: "#7a7470", rise: 3 } },
  w174830196: {
    is: "Nottingham Spirk Innovation Center: the 1931 Christian Science church, brick octagon with a white cupola and spire", kind: "church", year: 1931, src: "Google Street View, May 2026; Google Earth 3D", sure: "photo",
    wall: "brick", col: "#d99a82", fh: 9, win: { as: "arch", every: 5, w: 2.2, h: 5, sill: 1.6, o: { arch: "round", frame: "#f1efe9", cols: 3, rows: 5, sill: "#efeae0" } }, cornice: { col: "#f1efe9", h: 1, out: 0.5 }, roof: { as: "flat" }, cope: "#efeae0",
    porch: { as: "portico", w: 9, d: 3, h: 8, col: "#f1efe9", posts: 4 }, extra: cupola,
  },

  // ---- Euclid, Chester, Stokes, Carnegie
  w460216987: newApts("One University Circle: 2019 apartment tower, light grey and white metal over a red brick garage base", { year: 2019, upper: { from: 5, wall: "seam", col: "#c9ced2" }, win: { as: "slider", every: 3.4, w: 1.4, h: 2, sill: 0.4, o: { frame: "#3a3f44", cols: 1, sill: undefined } }, strips: [{ every: 3.4, w: 0.9, col: "#eceeef", shift: 1.6, chance: 0.5, from: 5 }], ground: { as: "big", every: 5 }, sign: { text: "ONE UNIVERSITY CIRCLE", as: "letters", y: 4.6, h: 0.5, col: "#f1efe9" } }),
  w460216988: { is: "PNC Bank branch: one storey of red brick with green glass", kind: "shop", src: SV, sure: "photo", wall: "modbrick", col: "#c9826e", floors: 1, gh: 4.4, win: { as: "big", every: 3.6, w: 2.4, h: 2.2, o: { frame: "#2f343a", tint: "#9ec2b0" } }, cope: "#d6cbb6", sign: { text: "PNC", as: "letters", y: 3.6, h: 0.7, col: "#e87722" } },
  w500465277: old("Fenway Manor: 1920s twelve-storey red brick tower on a stone base, now a hotel", { col: "#c27460", base: { h: 4, col: "#d7c9ad" }, ground: { as: "big", every: 4 }, belts: { at: [1, 10], col: "#d7c9ad" } }),
  w636148875: old("Tudor Arms: 1933 Tudor-Gothic club tower in brown brick and stone, now a hotel", { year: 1933, col: "#9c6a58", base: { h: 4.2, col: "#cfc1a2" }, win: { as: "triple", every: 4, w: 2.2, h: 1.7, o: { frame: "#efe9dc", cols: 3, rows: 2, sill: "#cfc1a2", lintel: "#cfc1a2" } }, ground: { as: "lancet", every: 4, w: 1.6, h: 2.6 }, cornice: { col: "#cfc1a2", h: 1.2, out: 0.2 }, sign: { text: "TUDOR ARMS", as: "letters", y: 4.6, h: 0.5, col: "#efe9dc", serif: true } }),
  w627286966: old("Judson Manor: the 1923 Wade Park Manor, cream stone and terracotta below, buff brick above", { year: 1923, wall: "buff", col: "#e6cfa6", base: { h: 7.5, col: "#ebe3d2" }, ground: { as: "arch", every: 4.2, w: 1.8, h: 2.6 }, cornice: { col: "#ebe3d2", h: 1.4, out: 0.6 } }),
  w627286965: old("Park Lane Villa: 1920s buff brick and cream terracotta, arched ground floor, green copper roof pavilion", { wall: "buff", col: "#e6cfa6", base: { h: 6, col: "#ebe3d2" }, ground: { as: "arch", every: 4, w: 2, h: 2.8 }, cornice: { col: "#ebe3d2", h: 1.2, out: 0.5 }, penthouse: { h: 3.5, inset: 8, col: "#7f9a8c", mat: "seam" } }),
  w218396278: { is: "Pentecostal Church of Christ: buff brick Romanesque church; the south gable has a stone rose over a great round-arched traceried window, lower wings either side and an arcaded porch at its east corner", kind: "church", src: SV, sure: "photo", wall: "buff", col: "#bfae8f", cope: "#c6b694", fh: 5.4, h: 5.5, roof: { as: "flat", ph: 0.3 }, win: { as: "lancet", every: 4, w: 1.1, h: 2.4, sill: 1.2, o: { arch: "round", frame: "#3b3a36", trim: "#ddd2b8", sill: "#ddd2b8" } }, sides: [{ on: [[-558.5, -178], [-546, -170], [-548.5, -174]], blank: true }],
    parts: [{ poly: [[-569.5, -177.9], [-548.5, -177.9], [-548.5, -219.3], [-569.5, -219.3]], h: 12, roof: { as: "gable", rise: 3.3, col: "#a0573f" } }, { poly: [[-569.5, -180.2], [-573.8, -180.3], [-576.9, -183.8], [-577.2, -187.1], [-579.5, -187.5], [-579.5, -189.1], [-583.6, -189.5], [-583.5, -206.5], [-579.5, -206.6], [-579.4, -209.1], [-577.4, -209.2], [-577.5, -211.4], [-577, -213.3], [-573.6, -216.9], [-570.7, -216.8], [-570.8, -219.3], [-569.5, -219.3]], h: 8.5, roof: { as: "hip", rise: 1.4, col: "#a0573f" }, cornice: { col: "#ddd2b8", h: 0.5, out: 0.3 } }, { poly: [[-548.5, -180.4], [-543.7, -180.4], [-541.6, -180.6], [-541.8, -193.3], [-542.5, -193.5], [-542.7, -203.6], [-541.7, -203.7], [-542.1, -217], [-547.9, -217.1], [-547.9, -219.4], [-548.5, -219.4]], h: 8.5, roof: { as: "hip", rise: 1.4, col: "#a0573f" }, cornice: { col: "#ddd2b8", h: 0.5, out: 0.3 } }],
    extra: pentecostalFront },
  w420179626: { is: "University Circle United Methodist Church: grey stone Gothic, a great traceried window over broad steps", kind: "church", year: 1927, src: SV, sure: "photo", wall: "greystone", col: "#bdb3a2", fh: 8, win: { as: "lancet", every: 4.4, w: 1.6, h: 5 }, roof: { as: "gable", col: "#5a5552", rise: 7 }, sides: [{ on: [[-396, -201.5], [-394, -195], [-394, -208]], blank: true }], extra: ucumcFront },
  r3313936: { is: "W. O. Walker Center: long brown brick block with dark window bands", kind: "office", src: "Google Street View, 2007", sure: "photo", wall: "modbrick", col: "#b27a63", win: { as: "ribbon", h: 1.6 }, cope: "#8a6a5c", units: 6 },
  r13238583: clinic("Taussig Cancer Center: white metal with window bands, the north half of its east front one blue glass curtain wall (Cleveland Clinic, 2017)", { year: 2017, src: SV, extra: taussigGlass }),
  w217377312: clinic("Tomsich Pathology Laboratories: blue glass bands and white metal (Cleveland Clinic)"),
  w649600375: clinic("Former IBM building on Cedar: grey panels with a blue window band", { col: "#c3c6c8", win: { as: "ribbon", h: 1.4 }, ground: "ribbon" }),
  w945069966: { is: "Cedar Avenue Service Center: huge pale yellow metal shed", kind: "industrial", src: SV, sure: "photo", wall: "seam", col: "#e6d9a4", win: null, cope: "#c9bd8a" },
  w1359186935: newApts("Skyline on Stokes: 2023 apartments, grey metal bays between tan brick bands", { year: 2023, wall: "plain", col: "#b5b0a5", upper: { from: 1, wall: "plain", col: "#8e9397" }, strips: [{ every: 7.6, w: 2.6, col: "#bdb29e", from: 1, balc: "#26292c" }], win: { as: "slider", every: 2.533, w: 2.1, h: 1.5, sill: 0.9, o: { frame: "#2a2d30", cols: 3 } } }),
  w1240504165: newApts("Medley (2022, 10300 Cedar Avenue at East 105th): six storeys of cream brick striped with dark grey panels over a dark grey brick ground floor of shop windows; Fairfax Market on East 105th. Street View May 2026", { year: 2022, wall: "modbrick", col: "#6a6c6e", gh: 5.2, upper: { from: 1, wall: "buff", col: "#cfc8b9" }, strips: [{ every: 5.4, w: 1.8, col: "#55595d", from: 1 }], win: { as: "slider", every: 2.7, w: 1, h: 2, sill: 0.5, o: { frame: "#2a2d30", cols: 1 } }, ground: null, shop: { on: ["E", "N"], frame: "#1f2124", band: "#55595d" }, cope: "#55595d", sign: [{ text: "Fairfax Market", as: "board", on: "E", y: 4.3, w: 5, h: 0.8, bg: "#1f2124", col: "#f2efe6" }, { text: "Medley", as: "letters", on: "N", y: 4.4, h: 0.6, col: "#f2efe6" }] }),
  w1240507982: newApts("Aura at Innovation Square: grey and white panels with red brick wings; a black storefront with orange wood fins under the south part of its east front", { year: 2022, win: { as: "slider", every: 3.4, w: 1.6, h: 1.5, sill: 0.8, o: { frame: "#26292c", cols: 2, rows: 2 } }, upper: { from: 1, wall: "plain", col: "#cdd1d4" }, strips: [{ every: 11.4, w: 5, col: "#b5705e", mat: "modbrick", from: 1 }], extra: auraFront }),
  w1197734092: newApts("The Ascent: red brick and white panels, balconies, green shop awnings", { year: 2021, upper: { from: 1, wall: "modbrick", col: "#d99a82" }, balconies: { on: "front", every: 7.6, w: 2.6, d: 1, col: "#e6e8e8", rail: "#3a3f44", from: 1 }, shop: { on: "front", frame: "#3a3f44", awning: "#2f5a3a" }, ground: null }),
  w1197734091: newApts("The Ascent: red brick and white panels, balconies", { year: 2021, upper: { from: 1, wall: "modbrick", col: "#d99a82" }, balconies: { on: "front", every: 7.6, w: 2.6, d: 1, col: "#e6e8e8", rail: "#3a3f44", from: 1 } }),
  w1345173966: newApts("Library Lofts: 2024 eleven-storey apartments over a Cleveland Public Library branch", { year: 2024, sure: "written", src: "Cleveland Magazine; neo-trans.blog", upper: { from: 2, wall: "plain", col: "#c9cdd0" }, ground: null, shop: { on: "front", frame: "#2f343a" }, sign: { text: "Cleveland Public Library", as: "letters", y: 4.6, h: 0.45, col: "#f1efe9" } }),
  w533593935: newApts("Judson Park assisted living: brown brick with glass corners", { col: "#b5806a", upper: undefined, print: "modbrick" }),
  w945317944: old("Mount Sinai skills and simulation centre: red brick with white trim, three storeys", { kind: "modern", col: "#c27460", floors: 3, cornice: { col: "#f1efe9", h: 0.5, out: 0.3 }, win: { as: "sash", every: 3, w: 1.3, h: 2 } }),
  // ---- garages: open concrete decks (the general garage model, said so on purpose)
  w97510612: { is: "Wade Park VA patient parking garage", kind: "garage", src: "Google Earth 3D", sure: "photo", cope: "#c9c4ba" },
  w108283627: { is: "Lot S-46, North Residential Village parking garage", kind: "garage", src: "Google Earth 3D", sure: "photo", cope: "#c9c4ba" },
  w202861542: { is: "Cleveland Museum of Art parking garage, mostly under a lawn", kind: "garage", src: "Google Earth 3D", sure: "photo", cope: "#c9c4ba" },
  w605945240: { is: "Natural History Museum parking garage", kind: "garage", src: "Google Earth 3D", sure: "guess", cope: "#c9c4ba" },
  w981080948: { is: "W. O. Walker Center garage", kind: "garage", src: "Google Earth 3D", sure: "guess", cope: "#c9c4ba" },
  w1364855444: { is: "The Artisan's parking garage", kind: "garage", src: "Google Earth 3D", sure: "guess", cope: "#c9c4ba" },

  // ---- the rest, mostly from a single look: plain but the right kind
  w242837834: clinic("Louis Stokes VA Medical Center, main building: pale precast panels and glass", { src: "Google Earth 3D", sure: "guess", col: "#d9d4c8", print: "modern" }),
  w426378870: clinic("VA Medical Center, Cares Tower: pale panels and glass", { src: "Google Earth 3D", sure: "guess", col: "#d9d4c8", print: "modern" }),
  w426378869: clinic("VA Medical Center, administration building", { src: "Google Earth 3D", sure: "guess", col: "#cfc7b6", wall: "buff", print: "buff" }),
  w218396280: { is: "Ronald McDonald House: red brick with steep grey gables, like a big house", kind: "brickhouse", src: "Google Earth 3D", sure: "guess", wall: "brick", print: "brick", col: "#c98a76", floors: 3, roof: { as: "gable", col: "#6f6b66", rise: 4 }, porch: { as: "porch", w: 6, d: 2.4, col: "#f1efe9" } },
  w241983669: { is: "The College Club of Cleveland: brick mansion with a slate roof", kind: "brickhouse", src: "OpenStreetMap", sure: "guess", wall: "brick", col: "#b98472", floors: 2, roof: { as: "hip", col: "#6f6b66", rise: 3.4 }, dormers: { n: 2, w: 1.5, col: "#efeae0" }, chimneys: 2 },
  w981092612: clinic("Center for Dialysis Care: low brick and glass clinic", { src: "OpenStreetMap", sure: "guess", wall: "modbrick", col: "#c9906e", floors: 2 }),
  w979365281: clinic("Mt. Sinai Health Foundation offices", { src: "OpenStreetMap", sure: "guess", wall: "modbrick", col: "#c9906e" }),
  w981894948: { is: "University Circle Inc.: brick house turned offices", kind: "brickhouse", src: "OpenStreetMap", sure: "guess", wall: "brick", col: "#c08070", floors: 2, roof: { as: "hip", col: "#6f6b66" } },
  w983735009: { is: "Center for Arts-Inspired Learning: brick house turned offices", kind: "brickhouse", src: "OpenStreetMap", sure: "guess", wall: "brick", col: "#c08070", floors: 2, roof: { as: "hip", col: "#6f6b66" } },
  w981901775: { is: "Artists Archives of the Western Reserve: low brick workshop", kind: "industrial", src: "OpenStreetMap", sure: "guess", wall: "brick", col: "#b5705e", floors: 1, gh: 4.6, win: { as: "sash", every: 5, w: 1.2, h: 2.2, sill: 1 } },
  w414452241: { is: "Lake View Cemetery main office: small grey stone building", kind: "church", src: "OpenStreetMap", sure: "guess", wall: "greystone", col: "#bdb3a2", fh: 4.5, win: { as: "arch", every: 3.4 }, roof: { as: "hip", col: "#5a5552", rise: 3 } },
  w637381409: { is: "Mount Zion Congregational Church: brick church", kind: "church", src: "OpenStreetMap", sure: "guess", wall: "brick", col: "#b5786a", fh: 7, win: { as: "lancet", every: 4 } },
  w984701487: { is: "Urban Orchid florist: small brick shop", kind: "shop", src: "OpenStreetMap", sure: "guess", ground: null, shop: { on: "front", frame: "#2a2420", awning: "#5a7a3a" }, sign: { text: "Urban Orchid", as: "board", y: 3.4, w: 2.2, h: 0.45, bg: "#5a7a3a" } },
  w531468193: { is: "Speed Wash laundromat", kind: "shop", src: "OpenStreetMap", sure: "guess", floors: 1, ground: null, shop: { on: "front", frame: "#2f343a" }, sign: { text: "Speed Wash", as: "board", y: 3.4, w: 2.2, h: 0.45, bg: "#2c4a8a" } },
  w533593933: { is: "Davidian Brothers: low brick commercial building", kind: "shop", src: "OpenStreetMap", sure: "guess", floors: 1, ground: null, shop: { on: "front", frame: "#2f343a" } },
};

// ------------------------------------------------------------------------------------------------ the houses
// Every unnamed house on the map (none of them is on campus). The map knows a footprint and a height; Street View of
// Coltman, East 120th, Wade Park Avenue, East 103rd, Murray Hill and Fairview (May 2026) shows what they are: two and
// a half storey frame houses with the gable to the street, most with a front porch across the whole front (two
// storeys on the two-family "Cleveland doubles"), a few foursquares with a hipped roof, painted white, cream, grey,
// pale blue, yellow, green or dark shingle, and some brick; on the Heights bigger brick, stucco and frame houses with
// a portico or a hood over the door. Which house is which is invented from its size and a hash of its id.
const PAINT = ["#f4f2ec", "#ece6d2", "#d6d8d6", "#bcc6cc", "#c8d2bf", "#eadba6", "#dbc9a9", "#a3aaa8", "#8d7362", "#a9bccd", "#8e9c86", "#f4f2ec", "#e2ddd2"];
const BRICK = ["#d8917a", "#d49c88", "#c98f7a", "#b98a76", "#e0b8a0"];
const STUCCO = ["#efe6d0", "#e6dccb", "#f2efe6"];
const PORCH = ["#f3f1ea", "#f3f1ea", "#f3f1ea", "#f3f1ea", "#e6e0d0", "#e6e0d0", "#7a6a5c", "#4f5a52"];
const HOUSE: Pick<Spec, "kind" | "src" | "sure"> = { kind: "house", src: "Google Street View, May 2026, of the streets around", sure: "guess" };

export function houseRow(b: Building): Spec | undefined {
  if (b.name || b.style || b.minHeight || b.poly.length < 4 || (b.kind !== "house" && b.kind !== "brick")) return;
  const A = Math.abs(signedArea(b.poly)), H = b.height || 8;
  // under 5.5 m: a garage or shed behind the house
  if (A < 45 || A > 330 || H > 12.5 || H < 5.5 || (b.kind === "brick" && (!b.roof || b.roof === "flat"))) return;
  let h = 7;
  for (let i = 0; i < b.id.length; i++) h = (Math.imul(h, 31) + b.id.charCodeAt(i)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h = (h ^ (h >>> 16)) >>> 0; // neighbours have ids one apart: mix them well
  const r = (h >>> 3) % 100, pick = <T>(a: T[], s = 0) => a[((h >>> (9 + s)) >>> 0) % a.length];
  let cx = 0, cz = 0;
  for (const p of b.poly) (cx += p[0] / b.poly.length), (cz += p[1] / b.poly.length);
  const W = obb(b.poly).W, porchCol = pick(PORCH, 5), d = Math.min(2.6, Math.max(1.8, W * 0.3));
  // the map's height is the top of the roof; the walls stop a roof's height lower
  const wall = (rise: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, H - rise * 0.6));
  if ((cx > 770 && cz > 100) || A > 220) {
    // Cleveland Heights and the big houses: brick, stucco or frame, fewer porches
    const mat = r % 3, hip = r % 2 === 1, rise = W * (hip ? 0.33 : 0.45);
    const porch: Spec["porch"] = r < 30 ? { as: "portico", col: "#f3f1ea" } : r < 65 ? { as: "hood", col: "#f3f1ea" } : { as: "porch", fill: true, d, col: porchCol };
    return { ...HOUSE, is: "a big house", print: mat === 0 ? "brick" : "house", col: mat === 0 ? pick(BRICK) : mat === 1 ? pick(STUCCO) : pick(PAINT), floors: 2, h: wall(rise, 6.2, 8), roof: { as: hip ? "hip" : "gable", rise }, porch };
  }
  const brick = b.kind === "brick" && r % 2 === 0, small = A < 70, hip = !small && r >= 40 && r < 70, double = !small && r < 40;
  const rise = W * (hip ? 0.32 : small ? 0.5 : 0.55);
  const porch: Spec["porch"] = r >= 90 ? { as: "hood", col: "#f3f1ea" } : { as: "porch", fill: true, d, col: porchCol, floors: double ? 2 : 1, h: double ? 2.7 : 2.9 };
  return {
    ...HOUSE, is: small ? "a cottage" : double ? "a two-family house with a two-storey porch" : hip ? "a foursquare" : "a frame house",
    print: brick ? "brick" : "house", col: brick ? pick(BRICK) : pick(PAINT), floors: small ? 1 : 2, h: small ? wall(rise, 3.6, 4.4) : wall(rise, double ? 6.7 : 6.2, 7.4), roof: { as: hip ? "hip" : "gable", rise }, porch,
  };
}
