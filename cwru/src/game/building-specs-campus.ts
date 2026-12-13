// Rows for CWRU's own and student-facing buildings. What the fields mean: the types at the top of building-from-spec.ts.
// How to add one: memory/cwru-buildings-system.md.
import { wedge, type Spec } from "./building-from-spec";
import type { V3 } from "./buildings-geo";
import type { Kit } from "./buildings-kit";

const SV = "Google Street View, May 2026";
const SV22 = "Google Street View, 2022";
const E3 = "Google Earth 3D, fall 2023";

// ---------------------------------------------------------------------------------------------- The Village at 115
// Red brick with pale stone lines, stone-coped gables, a band of dark dormers at the eaves and metal window bays.
const village = (n: string, more: Partial<Spec> = {}): Spec => ({
  is: `Village at 115, House ${n}`, kind: "dorm", year: 2005, src: `${SV22}; ${E3}`, sure: "photo",
  wall: "brick", col: "#e2bba6", floors: 4, gh: 3.3,
  base: { h: 0.5, col: "#cfc7b7" }, belts: { at: [1, 3], col: "#ddd5c6", h: 0.26, out: 0.07 },
  win: { as: "pair", w: 2, h: 1.75, every: 4.4, o: { frame: "#f2f0ea", cols: 2, rows: 2, sill: "#ddd5c6", lintel: "#ddd5c6" } },
  roof: { as: "cope", col: "#8f9092", ov: 0.35, fascia: "#54575a" }, cope: "#ddd5c6", trim: "#ddd5c6",
  dormers: { every: 4.6, on: "both", w: 3, h: 1.75, rise: 0.2, z: 0.12, col: "#4b4f53", roof: "#6b6f74", win: { w: 2.3, h: 1.2, cols: 3, frame: "#e9e7e1" } },
  bays: { on: "all", every: 15, min: 8, w: 3.3, d: 0.75, from: 1, mat: "plain", col: "#c6c8c5", win: { as: "triple", w: 2.7, h: 2.1, sill: 0.6, o: { frame: "#b9bcba", cols: 3, rows: 2 } } },
  ...more,
});

/** The clock tower of House 3A: brick shaft, pale open top, clock on each side. */
const clockTower: NonNullable<Spec["extra"]> = ({ k, g0, lo }) => {
  // set on the south-west corner, square to the south wall
  const ax = 18.5 / 19.1, az = -4.8 / 19.1, S = 6.4, T = g0 + 24, ox = 299.6, oz = -923.2;
  const q = (u: number, v: number): [number, number] => [ox + ax * u + az * v, oz + az * u - ax * v];
  const ring: [number, number][] = [q(0, 0), q(S, 0), q(S, S), q(0, S)];
  const b = k.g.brick.setCol("#e2bba6"), s = k.g.ashlar, d = k.g.dark;
  b.groundFn = () => 1e4;
  const c = q(S / 2, S / 2);
  const wallsOf = (g: typeof b, pad: number, y0: number, y1: number) => {
    const p = [q(-pad, -pad), q(S + pad, -pad), q(S + pad, S + pad), q(-pad, S + pad)];
    p.forEach((a, i) => {
      const e = p[(i + 1) % 4], L = Math.hypot(e[0] - a[0], e[1] - a[1]);
      g.quadOut([a[0], y0, a[1]], [e[0], y0, e[1]], [e[0], y1, e[1]], [a[0], y1, a[1]], (a[0] + e[0]) / 2 - c[0], 0, (a[1] + e[1]) / 2 - c[1], [0, y0, L, y0, L, y1, 0, y1]);
    });
    const top = p.map((a): V3 => [a[0], y1, a[1]]);
    g.quadOut(top[0], top[1], top[2], top[3], 0, 1, 0);
    const bot = p.map((a): V3 => [a[0], y0, a[1]]);
    g.quadOut(bot[0], bot[1], bot[2], bot[3], 0, -1, 0);
  };
  wallsOf(b, 0, lo - 1, T);
  b.groundFn = null;
  s.setCol("#ddd5c6");
  for (const y of [g0 + 3.1, g0 + 10, g0 + 16.6]) wallsOf(s, 0.1, y, y + 0.35);
  wallsOf(s, 0.35, T, T + 0.7);
  // open belfry: four piers and a flat roof
  for (const [u, v] of [[0.5, 0.5], [S - 0.5, 0.5], [S - 0.5, S - 0.5], [0.5, S - 0.5]]) {
    const p = q(u, v);
    k.g.plain.setCol("#e6e2d8").box(p[0], T + 0.7, p[1], 0.9, 3.4, 0.9, -0.25);
  }
  wallsOf(k.g.plain.setCol("#e6e2d8"), 0.5, T + 4.1, T + 4.7);
  wallsOf(k.g.seam.setCol("#6f7f86"), 0.1, T + 4.7, T + 5.5);
  // tall slot of glass, and a clock, on each side
  for (let i = 0; i < 4; i++) {
    const a = ring[i], e = ring[(i + 1) % 4], mx = (a[0] + e[0]) / 2, mz = (a[1] + e[1]) / 2, L = Math.hypot(mx - c[0], mz - c[1]), nx = (mx - c[0]) / L, nz = (mz - c[1]) / L;
    const P = (u: number, y: number, o: number): V3 => [mx - nz * u + nx * o, y, mz + nx * u + nz * o];
    for (const [y, h] of [[g0 + 4.2, 5.2], [g0 + 11, 5]] as const) {
      s.setCol("#ddd5c6").quadOut(P(-1.1, y - 0.2, 0.04), P(1.1, y - 0.2, 0.04), P(1.1, y + h + 0.2, 0.04), P(-1.1, y + h + 0.2, 0.04), nx, 0, nz);
      k.g.window.setCol("#ffffff").quadOut(P(-0.85, y, 0.06), P(0.85, y, 0.06), P(0.85, y + h, 0.06), P(-0.85, y + h, 0.06), nx, 0, nz, [0.26, 0.26, 0.49, 0.26, 0.49, 0.49, 0.26, 0.49]);
      for (const t of [1, 2, 3]) k.g.plain.setCol("#e9e7e1").quadOut(P(-0.85, y + (h * t) / 4 - 0.05, 0.08), P(0.85, y + (h * t) / 4 - 0.05, 0.08), P(0.85, y + (h * t) / 4 + 0.05, 0.08), P(-0.85, y + (h * t) / 4 + 0.05, 0.08), nx, 0, nz);
    }
    const cy = T - 3.6, disc = (r: number, o: number, col: string, g = k.g.plain) => {
      g.setCol(col);
      for (let j = 0; j < 24; j++) {
        const t0 = (j / 24) * Math.PI * 2, t1 = ((j + 1) / 24) * Math.PI * 2;
        g.triOut(P(0, cy, o), P(Math.cos(t0) * r, cy + Math.sin(t0) * r, o), P(Math.cos(t1) * r, cy + Math.sin(t1) * r, o), nx, 0, nz);
      }
    };
    disc(1.6, 0.05, "#cfc7b7");
    disc(1.4, 0.08, "#f4f2ea");
    d.setCol("#1d1f22");
    for (let j = 0; j < 12; j++) {
      const t = (j / 12) * Math.PI * 2, u = Math.sin(t) * 1.18, v = Math.cos(t) * 1.18;
      k.g.plain.setCol("#22252a").quadOut(P(u - 0.06, cy + v - 0.1, 0.1), P(u + 0.06, cy + v - 0.1, 0.1), P(u + 0.06, cy + v + 0.1, 0.1), P(u - 0.06, cy + v + 0.1, 0.1), nx, 0, nz);
    }
    for (const [t, r, w] of [[5.4, 0.7, 0.07], [0.6, 1.05, 0.05]] as const) {
      // seen from outside, clockwise runs toward -u
      const ux = Math.sin(t), uy = Math.cos(t);
      k.g.plain.setCol("#22252a").quadOut(P(uy * w, cy - ux * w, 0.11), P(-uy * w, cy + ux * w, 0.11), P(ux * r - uy * w, cy + uy * r + ux * w, 0.11), P(ux * r + uy * w, cy + uy * r - ux * w, 0.11), nx, 0, nz);
    }
  }
};

/** A four-sided pyramid: half-diagonal r, turned by yaw. */
function pyramid(k: Kit, mat: "seam" | "window", col: string, x: number, y: number, z: number, r: number, h: number, yaw: number) {
  const p = [0, 1, 2, 3].map((i): V3 => [x + Math.cos(yaw + (i * Math.PI) / 2) * r, y, z + Math.sin(yaw + (i * Math.PI) / 2) * r]);
  p.forEach((a, i) => {
    const e = p[(i + 1) % 4];
    k.g[mat].setCol(col).triOut(a, e, [x, y + h, z], (a[0] + e[0]) / 2 - x, 0.5, (a[2] + e[2]) / 2 - z, mat === "window" ? [0.02, 0.02, 0.23, 0.02, 0.12, 0.23] : undefined);
  });
}

// ---------------------------------------------------------------------------------------------- rows
export const CAMPUS_SPECS: Record<string, Spec> = {
  w108283677: village("1"),
  w108283676: village("2"),
  w108283702: village("3"),
  w108283703: village("3A", { extra: clockTower }),
  w108286405: village("4"),
  w108286404: village("5"),
  w108291898: village("6"),
  w108291899: village("7"),

  // ---- services
  w152410079: {
    is: "CWRU Police and Public Safety: a white Georgian mansion, slate hip roof, three arches at the door, and a plain wing behind",
    kind: "brickhouse", src: `${SV}; ${E3}`, sure: "photo", wall: "plain", col: "#d6d4cc", floors: 2, h: 7.6, gh: 3.9, parts: [],
    win: { as: "sash", every: 3.4, w: 1.1, h: 1.9, o: { frame: "#3d4650", rows: 3, cols: 2, sill: "#f4f2ec", lintel: "#f4f2ec" } },
    base: { h: 0.2, col: "#d8d4ca" }, cornice: { col: "#f4f2ec", h: 0.6, out: 0.4 }, trim: "#23406e", roof: { as: "flat", col: "#a9a59c", ph: 0.2 }, units: 1,
    extra: ({ k, top, g0 }) => {
      // the mansion's own roof over the west end: hip with dormers and tall white chimneys
      const A: V3[] = [[316.6, top + 0.4, -909.4], [330.5, top + 0.4, -907], [334.4, top + 0.4, -886], [318.5, top + 0.4, -883.4]];
      const r0: V3 = [324.4, top + 4, -901.5], r1: V3 = [326.2, top + 4, -891.4], s = k.g.slate.setCol("#c9ccd0");
      s.quadOut(A[0], A[3], r1, r0, -1, 1, 0);
      s.quadOut(A[1], A[2], r1, r0, 1, 1, 0);
      s.triOut(A[0], A[1], r0, 0, 1, -1);
      s.triOut(A[3], A[2], r1, 0, 1, 1);
      for (const [x, z] of [[322.4, -904.6], [324.6, -888.4]]) {
        k.g.plain.setCol("#eceae3").box(x, top + 1, z, 1.3, 5.4, 1.3);
        k.g.plain.setCol("#d0ccc2").box(x, top + 6.4, z, 1.5, 0.3, 1.5);
      }
      k.lights.push({ x: 316, y: g0 + 3, z: -894, r: 3, color: "#dfe8ff" });
    },
  },
  w108756522: {
    is: "University Health & Counseling, 2145 Adelbert: rock-faced sandstone, copper cornice and pale green roof, two-column porch",
    kind: "brickhouse", src: `${SV}; ${E3}`, sure: "photo", wall: "ashlar", col: "#b59c74", floors: 2, gh: 4.2,
    base: { h: -0.3, col: "#b9a078" }, belts: { at: [1], col: "#c6ad80", h: 0.3 },
    win: { as: "sash", every: 3.5, w: 1.15, h: 2.1, sill: 0.9, o: { frame: "#33453c", rows: 2, sill: "#c9b288", lintel: "#c9b288" } },
    roof: { as: "hip", mat: "seam", col: "#a7cdb9", rise: 3.4, ov: 0.9, fascia: "#5f8f7b" }, chimneys: 0, trim: "#c9b288",
    porch: { as: "portico", w: 5, d: 2.2, h: 3.2, col: "#d2bd94", roof: "#86b39e" },
    sign: { text: "University Health Services", as: "board", y: 4.6, w: 3.6, h: 0.5, bg: "#c9b288", col: "#3a3226", serif: true },
  },
  w108756518: {
    is: "Public Safety counter: small cream annex with a copper edge", kind: "shop", src: E3, sure: "photo", wall: "plain", col: "#cdbd9c",
    floors: 2, win: { as: "sash", every: 5 }, cope: "#7fb59c", units: 1, base: { h: 0.2, col: "#b7a788" },
  },
  w108756520: {
    is: "School of Medicine Research Tower: pale panel box over dark laboratory glass", kind: "hospital", src: E3, sure: "photo",
    wall: "concrete", col: "#e6e4dc", floors: 9, win: { as: "ribbon", h: 1.5, o: { frame: "#565c62" } }, cope: "#d8d6cf", units: 3, penthouse: { h: 5, inset: 4, col: "#d7dadb" },
  },
  w108821911: {
    is: "School of Dental Medicine: four storeys of dark brown brick, close rows of tall windows, deep set-back top floor", kind: "office", year: 1969, src: E3, sure: "photo",
    wall: "midcentury", col: "#a98b78", floors: 4, win: { as: "slot", w: 1.5, h: 2.2, sill: 0.7, every: 2.5, o: { frame: "#d9d6cd", cols: 1, rows: 2 } },
    cope: "#b5aa9c", penthouse: { h: 3.8, inset: 8, col: "#6f6a66" }, ground: { as: "big", every: 5, w: 3.4 },
    sign: { text: "School of Dental Medicine", as: "letters", y: 12.6, h: 0.55, col: "#e9e6de", on: "door" },
  },
  w108535061: {
    is: "One to One Fitness, with the old Armory behind it: red brick gym under a long grey roof, glass pyramid, green pyramid over the door",
    kind: "modern", src: E3, sure: "photo", wall: "modbrick", col: "#e6b9a2", floors: 2, h: 8, win: { as: "big", every: 5.2, w: 2.6 },
    cope: "#d5cdbf", belts: { at: [1], col: "#d5cdbf" }, roof: { as: "gable", col: "#a9abac", mat: "seam", fascia: "#8b8f92" }, chimneys: 0,
    sign: { text: "One to One Fitness", as: "letters", y: 4.1, h: 0.5, col: "#f1efe9" },
    extra: ({ k, top, main }) => {
      if (main) {
        pyramid(k, "seam", "#8fc2a8", main.x - main.nx * 4, top + 0.4, main.z - main.nz * 4, 4, 3.4, Math.PI / 4);
        pyramid(k, "window", "#cfe8ee", main.x - main.nx * 17, top + 4.6, main.z - main.nz * 17, 3.2, 2.6, Math.PI / 4);
      }
    },
  },

  // ---- faith and culture
  w531448225: {
    is: "Albert and Norma Geller Hillel: brown brick with a folded zinc roof over a glass porch, skylight at the back", kind: "modern", year: 2014, src: `${E3}; ${SV}`, sure: "photo",
    wall: "modbrick", col: "#a88270", floors: 1, h: 4.6, win: { as: "big", every: 4.4 }, cope: "#6c7074", units: 2,
    extra: ({ k, g0, top }) => {
      const P: V3[] = [[138.6, g0 + 9, -514.6], [139, g0 + 8.4, -499.4], [155.2, top + 1, -500.4], [155.2, top + 1.4, -514.4]];
      wedge(k, P, top - 0.1, { mat: "seam", col: "#b9bfc5" }, { mat: "seam", col: "#8f969d" });
      // glass front under the fold, facing the lot: on the west wall (140,-506.5)-(140.2,-499); the fold roofs the walk
      // that runs past it
      {
        const X = (z: number) => 140 + (0.2 * (z + 506.5)) / 7.5 - 0.03, z0 = -506.2, z1 = -499.3;
        k.g.window.setCol("#dfe9ee").quadOut([X(z0), g0 + 0.2, z0], [X(z1), g0 + 0.2, z1], [X(z1), top + 0.6, z1], [X(z0), top + 0.6, z0], -1, 0, 0, [0.27, 0.27, 0.48, 0.27, 0.48, 0.48, 0.27, 0.48]);
        for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 4) k.g.plain.setCol("#8f969d").box(X(z) - 0.03, g0 + 0.2, z, 0.06, top + 0.4 - g0, 0.08);
      }
      // skylight
      k.g.window.setCol("#cfe0ea").quadOut([150.2, top + 2.95, -513.9], [154.6, top + 1.62, -513.9], [154.6, top + 1.5, -506.5], [150.2, top + 2.8, -506.5], 0, 1, 0, [0.27, 0.02, 0.48, 0.02, 0.48, 0.23, 0.27, 0.23]);
    },
    sign: { text: "Geller Hillel Student Center", as: "letters", on: "S", y: 3.5, h: 0.4, col: "#e8e6df" },
  },
  w409566398: {
    is: "Interfaith Center (Hallinan building): low cream walls and one folded white roof", kind: "modern", src: E3, sure: "photo",
    wall: "plain", col: "#cfc0a2", floors: 1, h: 4.1, win: { as: "big", every: 5, w: 2.6, h: 2 }, cope: "#efece4", roof: { as: "flat", col: "#9a9c9e", ph: 0.3 }, units: 2,
    extra: ({ k, top }) => wedge(k, [[76.5, top + 0.4, -527], [88.5, top + 4.6, -533], [84.5, top + 3.6, -514.5], [78, top + 1.6, -510]], top - 0.1, { mat: "seam", col: "#e3e4e2" }, { mat: "plain", col: "#d6c9ac" }),
  },
  w108358037: {
    is: "Mather Dance Center: brick hall with a long slate roof, hipped end and two chimneys", kind: "brickhouse", src: E3, sure: "photo",
    wall: "brick", col: "#d9a48c", floors: 2, win: { as: "sash", every: 3.4, w: 1.3, h: 2.0, sill: 1.0, o: { frame: "#3a302a", cols: 2, rows: 2 } }, roof: { as: "hip", col: "#9a9a9e", ov: 0.4, rise: 3.2 }, chimneys: 2,
    belts: { at: [1], col: "#d8cfbd" }, base: { h: 0.4, col: "#b5a995" }, sign: { text: "Mather Dance Center", as: "board", y: 3.2, w: 2.6, h: 0.4, bg: "#2c2a28", col: "#efe9dc", serif: true },
  },

  // ---- other residence halls
  w108349147: {
    is: "Clarke Tower: eleven storeys of buff brick, notched plan, upright strips of window", kind: "tower", year: 1968, src: SV22, sure: "photo",
    wall: "buff", col: "#efd9b8", floors: 11, gh: 3.4, cope: "#d9c9a8",
    win: { as: "slot", w: 1.7, h: 1.7, sill: 0.8, every: 3.4, o: { frame: "#4a4a46", cols: 2 } },
    strips: [{ every: 3.4, w: 1.7, col: "#5b5650", from: 1 }], ground: { as: "big", every: 3.4, w: 2 }, penthouse: { h: 3.4, inset: 5, col: "#d8c6a2" },
    sign: { text: "Clarke Tower", as: "letters", y: 3.5, h: 0.4, col: "#3a342c" },
  },
  r1538903: {
    is: "Stone Commons: low buff-brick dining hall, white roof edge, pyramid skylights", kind: "school", year: 1966, src: E3, sure: "photo",
    wall: "buff", col: "#e2c9a4", floors: 1, win: { as: "big", every: 3.8, w: 2.8, h: 2.4, sill: 0.4, o: { frame: "#e9e6de", cols: 2 } }, cope: "#eeeae0", units: 4,
    roof: { as: "flat", col: "#f0eee8", ph: 0.9 }, sign: { text: "Stone Dining Hall", as: "letters", y: 3.6, h: 0.42, col: "#3a342c" },
    extra: ({ k, top, ring }) => {
      const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cz = ring.reduce((a, p) => a + p[1], 0) / ring.length;
      for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) pyramid(k, "seam", "#e9e7e0", cx + x, top + 0.02, cz + z, 4.8, 1.9, Math.PI / 4);
    },
  },
  w179733732: {
    is: "Carlton Road house: four-storey red-brick dormitory with a low hipped roof", kind: "dorm", year: 1965, src: `${SV22}; ${E3}`, sure: "photo",
    wall: "brick", col: "#e0a487", floors: 4, win: { as: "slider", every: 3.2 }, roof: { as: "hip", col: "#8f7f72", ov: 0.6 }, chimneys: 0,
  },
  w981083310: {
    is: "1609 Hazel, the Institute of Music's hall: grey ribbed metal, black window strips and rust-red brick, five storeys (being repaired in May 2026, shown finished)",
    kind: "modern", year: 2020, src: `${SV}; neo-trans.blog/?p=67871`, sure: "photo", wall: "seam", col: "#b3b8bc", floors: 5, gh: 4,
    strips: [{ every: 11, w: 2.6, col: "#22262a", from: 1 }, { every: 22, w: 4.2, col: "#e2a68c", mat: "brick", shift: 5.5, from: 1 }],
    win: { as: "slider", every: 5.5, w: 2, h: 1.7, o: { frame: "#1f2225", cols: 2 } }, ground: { as: "curtain", o: { frame: "#2c3136" } }, base: { h: 0.2, col: "#8b8f92" },
    cope: "#8f9498", roof: { as: "flat", col: "#f1f0ec" }, units: 4, sign: { text: "1609 Hazel", as: "letters", y: 3.6, h: 0.45, col: "#f1f0ec" },
  },
  w839914460: {
    is: "CIA Residence Hall at Euclid and 117th: charcoal ribbed metal, white window strips, orange squares, four storeys", kind: "modern", year: 2014, src: SV, sure: "photo",
    wall: "seam", col: "#80848a", floors: 4, gh: 3.4, win: { as: "slider", every: 6.4, w: 2.3, h: 1.9, sill: 0.6, o: { frame: "#e9ebec", cols: 2 } },
    strips: [{ every: 6.4, w: 2.7, col: "#eceeee" }, { every: 6.4, w: 1.1, col: "#eceeee", shift: 3.2 }, { every: 6.4, w: 1, col: "#e8663a", shift: 3.2, chance: 0.45 }],
    base: { h: 0.3, col: "#6b6e72" }, cope: "#5a5e63", roof: { as: "flat", col: "#d9d6cf" }, sign: { text: "Euclid 117", as: "letters", y: 3.2, h: 0.45, col: "#ffffff" },
  },

  // ---- fraternities and sororities
  w454375782: {
    is: "Alpha Phi: red brick, two steep slate gables and a link, white windows", kind: "brickhouse", src: `${E3}; ${SV}`, sure: "photo",
    wall: "brick", col: "#e89a80", floors: 2, win: { as: "triple", w: 1.9, every: 3.8, o: { frame: "#e9ebe8", cols: 2, sill: "#d9cfbf" } }, roof: { as: "gable", col: "#777a80", rise: 4.6, fascia: "#3d4146" },
    chimneys: 1, porch: { as: "portico", w: 3.6, d: 1.8, h: 2.9, col: "#eeeae0" }, sign: { text: "ALPHA PHI", as: "letters", y: 4.4, h: 0.5, col: "#f1efe9" },
  },
  w454375777: {
    is: "Zeta Beta Tau: red brick with slate gables to Magnolia, white flat-roofed block behind", kind: "brickhouse", src: `${SV}; ${E3}`, sure: "photo",
    wall: "brick", col: "#e2a487", floors: 2, win: { as: "triple", w: 2, every: 3.8, o: { frame: "#e9ebe8", cols: 2, sill: "#d9cfbf" } }, roof: { as: "gable", col: "#7d8085", rise: 4, fascia: "#2f4a42" },
    chimneys: 0, porch: { as: "hood", col: "#eeeae0" }, sign: { text: "ZETA BETA TAU", as: "letters", y: 4.2, h: 0.45, col: "#f1efe9" },
  },
  w454375775: {
    is: "Delta Tau Delta: dark brick Tudor house, brown roofs, half-timbered gables, DTD over the porch", kind: "brickhouse", src: E3, sure: "photo",
    wall: "brick", col: "#9a6a58", floors: 2, upper: { from: 1, wall: "plain", col: "#d8cbb0" }, cope: "#4a3a30",
    win: { as: "triple", w: 2, every: 3.6, o: { frame: "#efe8d8", cols: 3, rows: 2, sill: "#4a3a30" } }, strips: [{ every: 1.8, w: 0.2, col: "#4a3a30", from: 1, shift: 0.9 }],
    roof: { as: "hip", col: "#8a5f50", rise: 4, ov: 0.6, fascia: "#4a3a30" }, dormers: { n: 2, w: 2, col: "#d8cbb0" }, chimneys: 3,
    porch: { as: "porch", w: 6, d: 2.6, col: "#4a3a30", roof: "#8a5f50" }, sign: { text: "ΔΤΔ", as: "board", y: 4.6, w: 1.8, h: 0.8, bg: "#4a3a30", col: "#e9dfc8" },
  },
  w174829486: {
    is: "Theta Chi: tan stone and stucco, tall pale roof, big end chimneys, arched porch", kind: "brickhouse", src: `${E3}; ${SV}`, sure: "photo",
    wall: "greystone", col: "#b89a78", floors: 2, h: 7, win: { as: "triple", w: 2.2, every: 4, o: { frame: "#3a332c", cols: 3, rows: 2, sill: "#cbb892" } },
    roof: { as: "gable", col: "#b3a491", rise: 5, fascia: "#4a4036" }, dormers: { n: 3, w: 1.8, col: "#cbb892" }, chimneys: 2,
    porch: { as: "portico", w: 4.4, d: 2.2, col: "#bda684", roof: "#b3a491" }, sign: { text: "ΘΧ", as: "board", y: 4.9, w: 1.5, h: 0.8, bg: "#b89a78", col: "#2c2620" },
  },
  w162320580: {
    is: "Phi Kappa Theta, 11010 Magnolia: dark brown brick, white doorway, hipped shingle roof with red-trimmed dormers", kind: "brickhouse", src: SV22, sure: "photo",
    wall: "brick", col: "#7d5c50", floors: 2, h: 7.4, win: { as: "triple", w: 2.1, every: 4, o: { frame: "#eeeae0", cols: 3, rows: 2, sill: "#b9ae9c" } },
    roof: { as: "hip", col: "#6c625c", rise: 4, ov: 0.7, fascia: "#4a3630" }, dormers: { n: 2, w: 2.2, h: 1.2, hip: true, col: "#6b3a32", win: { w: 1.5, h: 0.8, cols: 2 } }, chimneys: 1,
    porch: { as: "portico", w: 4, d: 1.6, h: 2.8, col: "#f1efe9", roof: "#6c625c" },
  },
  w978001631: {
    is: "Sigma Alpha Epsilon, 11026 Magnolia: three-storey brick Tudor, huge chimney, timbered gable ends", kind: "brickhouse", src: SV22, sure: "photo",
    wall: "brick", col: "#8a5c4e", floors: 3, h: 9, upper: { from: 2, wall: "plain", col: "#dccfb2" }, cope: "#3f3029", strips: [{ every: 1.6, w: 0.18, col: "#3f3029", from: 2, shift: 0.8 }],
    win: { as: "pair", w: 1.6, every: 3.4, o: { frame: "#e9e2d2", cols: 2, rows: 2, sill: "#c9bda6" } }, roof: { as: "gable", col: "#8d8378", rise: 4, ov: 0.6, fascia: "#3f3029" }, chimneys: 2,
    sign: { text: "ΣΑΕ", as: "board", y: 3.6, w: 1.6, h: 0.7, bg: "#3f3029", col: "#e8c65a" },
  },

  // ---- the Music Settlement
  w454053634: {
    is: "The Music Settlement: buff-brick mansion under a steep grey roof, glass link, stone house on the west", kind: "brickhouse", src: `${SV}; ${E3}`, sure: "photo",
    wall: "buff", col: "#e6cfa4", floors: 2, h: 8, win: { as: "sash6", every: 3.6 }, base: { h: 0.4, col: "#cdbb98" }, roof: { as: "hip", col: "#9aa0a6", ov: 0.7, rise: 4.6, fascia: "#efe9da" }, chimneys: 3,
    dormers: { every: 7, w: 1.7, col: "#e9e2d0" }, porch: { as: "portico", w: 4.4, d: 2.2, col: "#e3d6b8" }, sign: { text: "The Music Settlement", as: "board", y: 4.5, w: 3.4, h: 0.5, bg: "#2d2a4a", col: "#ffffff" },
  },
  w454053633: {
    is: "The Music Settlement, the Gries house (being enlarged into the Mandel Music House, opening fall 2027)", kind: "brickhouse", src: `${E3}; clevelandmagazine.com, 13 May 2026`, sure: "photo",
    wall: "brick", col: "#c98d76", floors: 2, upper: { from: 1, wall: "plain", col: "#e8e4d8" }, win: { as: "slider", every: 3.8, w: 1.4, o: { frame: "#2f3338", cols: 1 } }, cope: "#7d8388",
    roof: { as: "gable", col: "#868c93", rise: 4.2, fascia: "#e8e4d8" }, chimneys: 2,
  },
};

