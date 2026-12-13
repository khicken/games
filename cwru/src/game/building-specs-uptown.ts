// Rows for Uptown, East 115th to 117th Streets, Magnolia and Wade Park: apartments, hotels and houses round the campus.
// What the fields mean: the types at the top of building-from-spec.ts.
import type { Spec } from "./building-from-spec";

const SV = "Google Street View, May 2026";
const SV22 = "Google Street View, 2022";
const E3 = "Google Earth 3D, fall 2023";

/** Magnolia and Wade Park mansions: brick, hipped slate roof, dormers, white columned doorway. */
const mansion = (is: string, more: Partial<Spec> = {}): Spec => ({
  is, kind: "brickhouse", src: SV22, sure: "photo", wall: "brick", col: "#c08a76", floors: 2,
  win: { as: "sash6", every: 3.4 }, cornice: { col: "#efeae0", h: 0.5, out: 0.4 }, roof: { as: "hip", col: "#858488", ov: 0.7, rise: 3.8, fascia: "#efeae0" },
  dormers: { n: 3, w: 1.6, col: "#efeae0" }, chimneys: 2, porch: { as: "portico", w: 3.6, d: 1.6, h: 2.9, col: "#f1efe9" }, ...more,
});
/** Three- and four-storey brick walk-ups of the 1910s and 1920s. */
const walkup = (is: string, more: Partial<Spec> = {}): Spec => ({
  is, kind: "apartment", src: `${SV}; ${SV22}`, sure: "photo", wall: "brick", col: "#c98f7a", win: { as: "pair", every: 3.6 }, ground: { as: "pair", every: 3.6 },
  base: { h: 0.5, col: "#cfc4ae" }, cornice: { col: "#d9cdb6", h: 0.5, out: 0.3 }, cope: "#d9cdb6", trim: "#e4dac4", ...more,
});

export const UPTOWN_SPECS: Record<string, Spec> = {
  // ---- Uptown
  w294967476: {
    is: "One Triangle Place, twelve storeys of dark brown-red brick; balcony stacks ending in glass bays", kind: "tower", year: 1988, src: `${SV}; ${E3}`, sure: "photo",
    wall: "modbrick", col: "#a87866", floors: 12, gh: 4, win: { as: "slider", every: 3.8, o: { frame: "#cfd0cc", cols: 2, sill: "#d8d2c6" } }, ground: { as: "big", every: 4.5, w: 2.8 },
    balconies: { on: "all", every: 11, w: 3, d: 1.1, col: "#8d8f90", rail: "#6a6d70" }, cope: "#8a6a5c", units: 4, penthouse: { h: 4, inset: 6, col: "#a87866", mat: "modbrick" },
    porch: { as: "canopy", w: 7, d: 4, h: 3, col: "#c9b48f", posts: 2 }, sign: { text: "One Triangle Place", as: "letters", y: 3.9, h: 0.4, col: "#efe9dc" },
  },
  w246698390: {
    is: "Triangle Place, the nine-storey long slab, dark brown-red brick with stacked balconies", kind: "tower", year: 1988, src: `${SV}; ${E3}`, sure: "photo",
    wall: "modbrick", col: "#a87866", floors: 9, gh: 3.6, win: { as: "slider", every: 3.8, o: { frame: "#cfd0cc", cols: 2, sill: "#d8d2c6" } },
    balconies: { on: "all", every: 10, w: 3, d: 1.1, col: "#8d8f90", rail: "#6a6d70" }, cope: "#8a6a5c", penthouse: { h: 3.4, inset: 6, col: "#a87866", mat: "modbrick" },
  },
  w452112876: {
    is: "Centric: curved apartment house, orange-red brick with grey metal strips, dark metal second floor, glassy ground floor", kind: "modern", year: 2018, src: `${SV}; ${E3}`, sure: "photo",
    wall: "modbrick", col: "#f3b192", floors: 7, gh: 4.2, win: { as: "slider", every: 4.4, w: 2, h: 1.8, sill: 0.6, o: { frame: "#e8e9e8", cols: 2 } },
    strips: [{ every: 17.6, w: 3.4, col: "#5c6267", mat: "seam", from: 1 }], belts: { at: [1], col: "#d4cdbf", h: 0.4 }, shop: { on: "all", frame: "#e8e9e8", h: 3.2 }, ground: null,
    cope: "#8e9296", roof: { as: "flat", col: "#f3f2ee" }, units: 14, sign: { text: "Centric", as: "letters", y: 4.6, h: 0.6, col: "#f3f2ee" },
  },
  w349306191: {
    is: "Courtyard by Marriott: eight storeys of orange-red brick over two storeys of dark grey brick and glass (Street View May 2026, Cornell Rd and Euclid)", kind: "hotel", year: 2013, src: `${SV}; ${E3}`, sure: "photo",
    wall: "modbrick", col: "#56585b", upper: { from: 2, wall: "modbrick", col: "#bf6649" }, trueCol: true, floors: 8, gh: 4.4, win: { as: "hotel", every: 4.2, w: 2, o: { frame: "#e2e2de", cols: 2, sill: "#9a5f48" } }, strips: [{ every: 4.2, w: 2.2, col: "#8b5a49", chance: 0.18, from: 2 }],
    belts: { at: [2], col: "#8d8378", h: 0.3 }, ground: null, shop: { on: "all", frame: "#4a4d50", kick: "#57504c", h: 3.4 }, base: { h: 0.6, col: "#5b5552" }, cope: "#efeeea", roof: { as: "flat", col: "#f3f2ee" }, units: 5,
    porch: { as: "canopy", w: 9, d: 3, h: 3.2, col: "#5d6165" }, sign: [{ text: "Courtyard", as: "letters", y: 23.4, h: 1.1, col: "#3f7f4f", on: "door" }, { text: "Courtyard", as: "letters", y: 4.4, h: 0.5, col: "#f1efe9" }],
  },
  w349306190: {
    is: "Commodore Place: 1920s apartment hotel, twelve storeys of dark brown brick on a buff terracotta base, shops at the corners, marquee", kind: "apartment", year: 1924, src: SV, sure: "photo",
    wall: "brick", col: "#9d6c5c", floors: 12, gh: 4.2, h: 38, win: { as: "pair", every: 3.7, w: 1.7, h: 1.5, o: { frame: "#e6e1d5", cols: 2, sill: "#cbbd9f" } }, belts: { at: [1, 3, 11], col: "#cbbd9f", h: 0.5, out: 0.2 },
    strips: [{ every: 22, w: 4.4, col: "#cbbd9f", to: 3 }, { every: 22, w: 4.4, col: "#cbbd9f", from: 11 }], cornice: { col: "#cbbd9f", h: 0.9, out: 0.4 }, ground: null, shop: { on: ["front", "N", "W"], frame: "#2b2d2f", band: "#cbbd9f", h: 3 },
    porch: { as: "canopy", w: 6, d: 2.6, h: 3, col: "#2b2d2f" }, sign: { text: "Commodore Place", as: "letters", y: 3.9, h: 0.5, col: "#f1e6c8" }, units: 4, penthouse: { h: 4, inset: 7, col: "#8d6353", mat: "brick" },
  },
  w543917928: { is: "Uptown parking garage: open concrete decks between dark brick corner blocks", kind: "garage", src: E3, sure: "photo", wall: "garage", cope: "#c9c4ba" },
  w480777714: { is: "Uptown West garage", kind: "garage", src: E3, sure: "photo", wall: "garage", cope: "#c9c4ba" },
  w208907500: {
    is: "Abington Arms: 1960s senior tower in orange-brown brick, recessed balconies, green canopy on brick piers", kind: "tower", year: 1968, src: SV, sure: "photo",
    wall: "modbrick", col: "#dfa283", fh: 2.9, win: { as: "slider", every: 4.2, o: { frame: "#3c3f42", cols: 2, sill: "#b98e78" } }, balconies: { on: "all", every: 12.6, w: 3.4, d: 1, col: "#4a4540", rail: "#2f2c2a" },
    cope: "#a87c68", porch: { as: "canopy", w: 7, d: 5, h: 3, col: "#6f9a84", posts: 2 }, sign: { text: "Abington Arms", as: "letters", y: 3.9, h: 0.5, col: "#f1efe9" },
  },
  w460216992: {
    is: "Euclid 115 student apartments: red brick to the third floor, pale grey metal above, lime-green panes, metal awnings", kind: "modern", year: 2015, src: SV, sure: "photo",
    wall: "modbrick", col: "#e9a489", fh: 3.1, gh: 4, upper: { from: 3, wall: "seam", col: "#c9cdd0" }, cope: "#b7bbbe", win: { as: "slider", every: 4, w: 1.9, h: 1.9, sill: 0.5, o: { frame: "#eceded", cols: 2 } },
    strips: [{ every: 4, w: 0.7, col: "#cfe08c", shift: 1.35, chance: 0.4 }], ground: { as: "big", w: 2.6, h: 2.6, sill: 0.3, every: 5, o: { frame: "#eceded", cols: 3, rows: 2 } }, porch: { as: "awning", col: "#7d8286" }, roof: { as: "flat", col: "#e6e4de" },
    sides: [{ on: "S", shop: { frame: "#4a4d50", h: 3.2 }, ground: null }],
  },
  w436966884: {
    is: "Euclid 116 apartments: red brick with white window heads, honey wood-sided bays", kind: "modern", year: 2012, src: SV22, sure: "photo",
    wall: "modbrick", col: "#ecab90", fh: 3.1, win: { as: "sash", every: 3.4, w: 1.3, h: 2, o: { frame: "#f1efe9", rows: 2, sill: "#f1efe9", lintel: "#f1efe9" } }, bays: { on: "all", every: 14, w: 3.6, d: 0.6, from: 0, mat: "plain", col: "#b98b58", win: "pair" },
    strips: [{ every: 7, w: 3, col: "#eceae4", from: 3 }], ground: null, shop: { on: "front", frame: "#4a4038", awning: "#6b3a2c" }, cope: "#e4dfd2", belts: { at: [1], col: "#eceae4" },
  },
  w981887878: {
    is: "Cotman Vistas townhouses: white and grey siding boxes with red panels over a tan base", kind: "modern", year: 2017, src: SV, sure: "photo",
    wall: "house", col: "#b9bfc6", floors: 4, gh: 3, upper: { from: 1, wall: "house", col: "#c3c9d0" }, win: { as: "slider", every: 4.2, w: 1.7, h: 1.5, o: { frame: "#f3f3f1", cols: 2 } }, strips: [{ every: 8.4, w: 4.6, col: "#f1f1ee", from: 1 }, { every: 8.4, w: 2.2, col: "#b5544a", from: 3 }],
    base: { h: 2.6, col: "#a08d74", mat: "plain", out: 0.05 }, ground: "pair", cope: "#8e9296",
  },
  w844874694: {
    is: "Cleveland Hearing & Speech Center, shared with CWRU: white metal panels, long window bands, concrete base, glass stair tower at the door", kind: "office", year: 2005, src: SV, sure: "photo",
    wall: "plain", col: "#d3d6d8", win: { as: "ribbon", h: 1.3, every: 1.3, o: { frame: "#7d848a" } }, base: { h: 2.2, col: "#8f9294", mat: "plain" }, sides: [{ on: "door", win: "curtain" }], cope: "#e8e9ea", units: 3,
    sign: [{ text: "Cleveland Hearing & Speech Center", as: "letters", y: 4.3, h: 0.45, col: "#2c3a4a" }, { text: "CWRU", as: "blade", y: 3.2, h: 2.2, x: 0.9, bg: "#0a304e" }],
  },

  // ---- East 115th and 116th Streets: CWRU's apartment houses and their neighbours
  w981454861: {
    is: "Twin Gables: tan brick, four storeys, two half-timbered gables, carved stone doorway", kind: "apartment", year: 1915, src: SV, sure: "photo",
    wall: "buff", col: "#ecc88f", floors: 4, win: { as: "triple", every: 5, w: 2.3, o: { frame: "#f1efe9", cols: 3, rows: 2, sill: "#e6dcc4", lintel: "#e6dcc4" } }, base: { h: 0.6, col: "#e0d5bb" }, cope: "#b98f5c", trim: "#e6dcc4",
    bays: { on: "door", n: 2, w: 3.6, d: 0.7, from: 3, mat: "plain", col: "#e9dfc6", win: { as: "triple", w: 2.4, h: 1.5 } }, sign: { text: "TWIN GABLES", as: "board", y: 3.6, w: 2.6, h: 0.4, bg: "#e6dcc4", col: "#4a4030", serif: true },
    extra: ({ k, doorWall: w, top }) => {
      if (!w) return;
      for (const t of [0.25, 0.75]) {
        const x = w.L * t, F = w.F, g = k.g.plain.setCol("#e9dfc6");
        g.triOut(F.p(x - 2, top - 0.3, -0.72), F.p(x + 2, top - 0.3, -0.72), F.p(x, top + 2.2, -0.72), w.nx, 0, w.nz);
        for (const q of [-1, 1]) {
          k.g.slate.setCol("#8d8378").quadOut(F.p(x + q * 2.4, top - 0.75, -1.1), F.p(x + q * 2.4, top - 0.75, 3.5), F.p(x, top + 2.3, 3.5), F.p(x, top + 2.3, -1.1), F.c * q, 1, -F.s * q);
          g.setCol("#4a3a2c").quadOut(F.p(x + q * 2.4, top - 1, -1.1), F.p(x + q * 2.4, top - 0.7, -1.1), F.p(x, top + 2.35, -1.1), F.p(x, top + 2.05, -1.1), w.nx, 0, w.nz);
        }
        for (const u of [-1, 0, 1]) g.setCol("#4a3a2c").quadOut(F.p(x + u - 0.07, top - 0.3, -0.75), F.p(x + u + 0.07, top - 0.3, -0.75), F.p(x + u + 0.07, top + (u ? 0.9 : 2.1), -0.75), F.p(x + u - 0.07, top + (u ? 0.9 : 2.1), -0.75), w.nx, 0, w.nz);
      }
    },
  },
  w981454857: walkup("1680 East 117th: red brick, four storeys, white pedimented doorway with a blue door", { col: "#d8917a", floors: 4, trim: "#f1efe9", win: { as: "sash", every: 2.7, w: 1.15, o: { frame: "#e9ecee", rows: 2, sill: "#d9cdb6", lintel: "#d9cdb6" } }, porch: { as: "portico", w: 2.8, d: 0.9, h: 2.9, col: "#f1efe9" }, cornice: undefined }),
  w981454858: walkup("1727 East 116th: red brick with stacked porches on stone arches and a gabled centre", { col: "#b5786a", base: { h: 1.2, col: "#b5a98f" }, porch: { as: "porch", w: 5, d: 2.2, floors: 3, col: "#cdbf9f" }, belts: { at: [1, 2], col: "#cdbf9f" } }),
  w981454859: walkup("1719 East 116th: red brick walk-up, stacked porches", { col: "#b5786a", sure: "guess", porch: { as: "porch", w: 5, d: 2.2, floors: 3, col: "#cdbf9f" } }),
  w981454860: walkup("Noble Apartments: dark red brick, three storeys, iron balconies", { col: "#a86a5e", base: { h: 1.1, col: "#b5a48c" }, balconies: { on: "front", every: 8, w: 3, d: 1, col: "#26282a", rail: "#26282a" } }),
  w981052860: walkup("1716 East 115th: tan-brown brick walk-up with a carved stone entrance", { wall: "buff", col: "#cf9f78", trim: "#e6dcc8", cornice: undefined, win: { as: "pair", every: 4, w: 1.8, o: { frame: "#e9e6de", cols: 2, rows: 2, sill: "#e0d5bb" } } }),

  // ---- round Mayfield Road
  w979418663: {
    is: "Hope Lodge: brown-red brick guest house with cream checkerwork and low grey gables", kind: "apartment", year: 1995, src: SV, sure: "photo", wall: "modbrick", col: "#b98672", floors: 2,
    win: { as: "pair", every: 4.4, o: { frame: "#4a5550", cols: 2, sill: "#e3dbc9", lintel: "#e3dbc9" } }, base: { h: 0.5, col: "#d6ccb8" }, belts: { at: [1], col: "#8a5f50" }, roof: { as: "flat", ph: 0.5 }, cornice: { col: "#4a5054", h: 0.5, out: 0.5 },
    sign: { text: "Hope Lodge", as: "board", y: 3.3, w: 2.2, h: 0.45, bg: "#c8352d" },
  },
  w985635294: walkup("Transplant House of Cleveland: red brick, three storeys, iron balconies on a stone base", { col: "#b06a58", balconies: { on: "front", every: 7, w: 3, d: 1, col: "#26282a", rail: "#26282a" }, cornice: undefined }),
  w985635293: walkup("Transplant House of Cleveland: red brick, three storeys", { col: "#b06a58", cornice: undefined }),
  w981467975: {
    is: "Cozad-Bates House, 1853: orange-red Italianate brick, arched windows, wide bracketed eaves", kind: "brickhouse", year: 1853, src: SV, sure: "photo", wall: "brick", col: "#e09a7c", floors: 2,
    win: { as: "arch", every: 3, w: 1, h: 1.7, sill: 0.7, o: { arch: "seg", frame: "#e9e2d2", rows: 2, trim: "#e6dcc8", sill: "#e6dcc8" } }, roof: { as: "hip", col: "#8d8a86", rise: 1.6, ov: 1, fascia: "#efe9da" }, cornice: { col: "#efe9da", h: 0.8, out: 0.6 }, chimneys: 2,
    porch: { as: "porch", w: 4, d: 2, col: "#efe9da" }, sign: { text: "Cozad-Bates House", as: "board", y: 3.3, w: 2.6, h: 0.4, bg: "#4a3a2c", col: "#f1e6c8", serif: true },
  },
  w1195020431: { is: "Medical Center Company chilled-water plant: tan brick, metal louvres, cooling towers on the roof", kind: "industrial", src: E3, sure: "guess", wall: "buff", col: "#d9c4a4", floors: 2, win: null, strips: [{ every: 7, w: 3.6, col: "#8f9498", mat: "seam", from: 1 }], cope: "#b9b0a2", units: 4 },

  // ---- Magnolia, Wade Park, Hazel
  w983735007: mansion("Magnolia Clubhouse: red brick mansion, slate roof with dormers, tall chimneys", { col: "#d08d78", sign: { text: "Magnolia Clubhouse", as: "board", y: 3.3, w: 2.6, h: 0.4, bg: "#2c4a3a" } }),
  w236667609: mansion("Magnolia Clubhouse's second mansion", { col: "#c48472", dormers: { n: 2, w: 1.6, col: "#efeae0" } }),
  w981894495: mansion("Hawken School, Gries Center: Georgian red brick, white portico, slate roof", { col: "#c98a76", dormers: { n: 2, w: 1.6, col: "#efeae0" }, porch: { as: "portico", w: 3.8, d: 2, h: 4.6, col: "#f1efe9" }, sign: { text: "Hawken School", as: "board", y: 5.4, w: 2.4, h: 0.4, bg: "#8a1f2c" } }),
  w981894493: mansion("The Church in Cleveland, 11020 Magnolia: dark brick Georgian with a white arched doorway and three dormers", { col: "#8d6457", h: 7.2, roof: { as: "hip", col: "#5c524c", rise: 3.6, ov: 0.7, fascia: "#efeae0" }, strips: [{ every: 3.4, w: 1.9, col: "#2f3b34", from: 1 }] }),
  w463523573: { is: "Aasgard (Danish lodge), Wade Park Avenue: low stucco and timber house with a wide brown roof", kind: "house", src: SV, sure: "photo", wall: "plain", col: "#d8cfba", floors: 2, win: { as: "triple", every: 4.6 }, roof: { as: "gable", col: "#7d6b5c", ov: 0.8, fascia: "#4a3a2c" }, chimneys: 1, porch: { as: "porch", w: 6, d: 2.4, col: "#5c4636" } },
};
