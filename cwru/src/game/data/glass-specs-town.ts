// Glass specs for the south campus, Uptown and off-campus buildings, from photos and Street View (one entry per building id, as campus.ts).
// See ../glass-spec.ts for the fields; data/glass-specs.ts merges this with the other areas and the defaults.
// Sizes are measured against storey height (about 3 m in flats, 3.6-4 m in offices and labs) or doors (2.1 m) in
// the Street View frames; an entry or field that was not seen says "guess" in its src. Sources: Google Street View
// through Google Earth web, the latest pano at each spot (2024 to 2026 captures), viewed December 2026.
import type { GlassSpec } from "../glass-spec";

const SV = (where: string) => `Street View, ${where}, latest pano (viewed Dec 2026)`;

// ---- Common glass, the values each entry starts from
/** Black or dark bronze aluminium shop front, clear glass (Little Italy, Medley, Uptown ground floors). */
const SHOP: Omit<GlassSpec, "src" | "parts"> = {
  kind: "storefront", tint: 0x4a565c, reflect: 0.3, clarity: 0.9, frame: 0x1d1f21, mullion: 0.06,
  pane: { w: 1.5, h: 2.4 }, window: { w: 1.5, sill: 0.45, head: 3.0, spacing: 1.56 }, behind: "lobby",
};
/** White vinyl double-hung, one over one: flats and houses of the 1910s-20s, replaced windows. */
const VINYL: Omit<GlassSpec, "src" | "parts"> = {
  kind: "punched", tint: 0x46525a, reflect: 0.25, clarity: 0.8, frame: 0xeeeeea, mullion: 0.07,
  pane: { w: 0.78, h: 0.7 }, window: { w: 0.9, sill: 0.8, head: 2.25, spacing: 2.2 }, behind: "dorm",
};
/** Black-framed apartment windows of the 2015-2024 blocks: tall fixed light over an awning or casement. */
const NEWFLAT: Omit<GlassSpec, "src" | "parts"> = {
  kind: "punched", tint: 0x4d5b62, reflect: 0.35, clarity: 0.8, frame: 0x1d1f21, mullion: 0.07,
  pane: { w: 0.9, h: 1.3 }, window: { w: 1.0, sill: 0.45, head: 2.45, spacing: 3.0 }, behind: "dorm",
};
/** Tan-brick hospital and lab blocks: aluminium windows in rows, blue-grey tint, blinds. */
const HOSP: Omit<GlassSpec, "src" | "parts"> = {
  kind: "punched", tint: 0x51646c, reflect: 0.4, clarity: 0.7, frame: 0xa9adb0, mullion: 0.07,
  pane: { w: 0.75, h: 1.6 }, window: { w: 1.5, sill: 0.8, head: 2.5, spacing: 3.0 }, behind: "blinds",
};

// ---- Houses: the glass for unnamed houses, by style (houseRow in building-specs-town.ts draws the houses).
// Street View May 2026 of East 120th, Coltman, Murray Hill, Wade Park Avenue, East 103rd and the Heights streets:
// most houses near campus have white vinyl one-over-one replacements (about two in three on the doubles of East
// 120th, Coltman and Little Italy); the bigger Heights and Wade Park houses keep painted wood sash, often with
// muntins in the upper sash, and many of those have aluminium storm windows over them. Shares are by eye.
export const HOUSE_STYLES: Record<"vinyl" | "woodSash" | "storm" | "casement", GlassSpec> = {
  vinyl: {
    ...VINYL, src: SV("East 120th St and Coltman Rd doubles; Mayfield Rd houses over the shops") + "; window 0.85-0.9 m wide, head at door height",
  },
  // painted wood double-hung, three or six lights over one (Craftsman and foursquare), cream or white trim
  woodSash: {
    kind: "punched", tint: 0x44515a, reflect: 0.2, clarity: 0.8, frame: 0xe8e4da, mullion: 0.06, pane: { w: 0.3, h: 0.7 },
    window: { w: 0.95, sill: 0.75, head: 2.3, spacing: 2.4 }, behind: "dorm",
    parts: [{ where: "lower sash (one light)", spec: { pane: { w: 0.85, h: 0.72 } } }],
    src: SV("Wade Park Ave, Harcourt Dr, Chestnut Hills Dr") + "; muntin count by eye (3 or 6 over 1)",
  },
  // aluminium triple-track storm window over an old wood sash: silver frame, two layers of glass, more reflection
  storm: {
    kind: "punched", tint: 0x56626a, reflect: 0.4, clarity: 0.65, frame: 0xa9adb0, mullion: 0.05, pane: { w: 0.85, h: 0.72 },
    window: { w: 0.95, sill: 0.75, head: 2.3, spacing: 2.4 }, behind: "blinds",
    src: SV("Wade Park Ave, East 103rd St, Ambleside Dr") + "; which houses have them: guess",
  },
  // brick Tudor cottages (Coltman, Hessler): small dark casements in groups, some leaded diamonds
  casement: {
    kind: "leaded", tint: 0x434e54, reflect: 0.25, clarity: 0.7, frame: 0x3a3430, mullion: 0.05, pane: { w: 0.22, h: 0.3 },
    window: { w: 1.4, sill: 0.9, head: 2.2, spacing: 2.6 }, behind: "dorm",
    src: SV("Coltman Rd brick Tudor, Hessler Rd row") + "; leaded lights are a guess from the size of the frames",
  },
};

export const GLASS_TOWN: Record<string, GlassSpec> = {
  // ================================================================ South Residential Village
  // Noyes and Fayette (2024): tan-red brick with black-framed windows in deep reveals, a tall fixed light beside a
  // narrow vent sash (1.0 x 1.8 m); the plaza bays and stair slots are blue-tinted curtain wall in black frames;
  // the ground floor is dark stone with black storefront at the lounges.
  w1287485113: {
    ...NEWFLAT, src: SV("Murray Hill Rd and the village plaza, 2024-2026") + "; window 1.0 x 1.8 m against the 3 m storey",
    pane: { w: 0.5, h: 1.8 }, window: { w: 1.0, sill: 0.6, head: 2.4, spacing: 2.6 },
    parts: [
      { where: "plaza glass box and the glass slots", spec: { kind: "curtain", tint: 0x4f6f94, reflect: 0.5, pane: { w: 1.2, h: 1.5 }, behind: "lobby" } },
      { where: "ground floor (lounges)", spec: { ...SHOP, pane: { w: 1.5, h: 2.8 }, window: { w: 1.5, sill: 0.3, head: 3.2, spacing: 1.55 } } },
    ],
  },
  w1287485114: {
    ...NEWFLAT, src: SV("the village plaza from Murray Hill Rd, 2024-2026") + "; same windows as Noyes",
    pane: { w: 0.5, h: 1.8 }, window: { w: 1.0, sill: 0.6, head: 2.4, spacing: 2.6 },
    parts: [
      { where: "four-storey blue glass bay on the plaza", spec: { kind: "curtain", tint: 0x4f6f94, reflect: 0.5, pane: { w: 1.2, h: 1.5 }, behind: "lobby" } },
      { where: "ground floor", spec: { ...SHOP, pane: { w: 1.5, h: 2.8 }, window: { w: 1.5, sill: 0.3, head: 3.2, spacing: 1.55 } } },
    ],
  },
  // Fribley Commons (2024): the dining hall's north and west walls are full-height glass between deep dark bronze
  // fins 1.5 m apart, a transom at 3 m, timber soffit over; red-brown brick elsewhere with few windows.
  w979435563: {
    src: SV("Murray Hill Rd at the plaza steps, 2024-2026") + "; fin spacing against the 2.1 m doors; the glass faces Murray Hill Rd (west) and the plaza (north)",
    kind: "punched", tint: 0x3f4d55, reflect: 0.4, clarity: 0.8, frame: 0x2e2a26, mullion: 0.08, pane: { w: 1.0, h: 1.4 },
    window: { w: 1.0, sill: 1.0, head: 2.4, spacing: 6 }, behind: "dark",
    parts: [
      { where: "west face (dining hall glass)", spec: { kind: "curtain", clarity: 0.9, mullion: 0.1, pane: { w: 1.5, h: 3.0 }, behind: "lobby" } },
      { where: "north face (plaza glass)", spec: { kind: "curtain", clarity: 0.9, mullion: 0.1, pane: { w: 1.5, h: 3.0 }, behind: "lobby" } },
    ],
  },
  // The 1960s towers and blocks (Tippit, Alumni, Howe, Staley, Kusch, Glaser, Michelson): red brick ends and
  // faces of continuous windows, six white-framed lights across a bay (sliders, 1.0 x 1.1 m each), between bands of
  // pebbled buff precast; curtains and blinds behind.
  w108626615: {
    src: SV("Murray Hill Rd") + "; light 1.0 x 1.1 m against the 2.8 m storey",
    kind: "ribbon", tint: 0x4f5f68, reflect: 0.35, clarity: 0.7, frame: 0xdcdcd6, mullion: 0.06, pane: { w: 1.0, h: 1.1 },
    window: { w: 6.0, sill: 0.9, head: 2.0, spacing: 7.2 }, spandrel: 0xc9bc9e, behind: "dorm",
    parts: [{ where: "ground floor of buff panels", spec: { pane: { w: 1.0, h: 1.3 } } }],
  },
  w108626619: {
    src: SV("Murray Hill Rd") + "; same as Tippit",
    kind: "ribbon", tint: 0x4f5f68, reflect: 0.35, clarity: 0.7, frame: 0xdcdcd6, mullion: 0.06, pane: { w: 1.0, h: 1.1 },
    window: { w: 6.0, sill: 0.9, head: 2.0, spacing: 7.2 }, spandrel: 0xc9bc9e, behind: "dorm",
    parts: [{ where: "ground floor of buff panels", spec: { pane: { w: 1.0, h: 1.3 } } }],
  },
  w108626616: {
    src: SV("the Fribley drive off Murray Hill Rd") + "; light 1.0 x 1.1 m against the 2.8 m storey",
    kind: "ribbon", tint: 0x4f5f68, reflect: 0.35, clarity: 0.7, frame: 0xdcdcd6, mullion: 0.06, pane: { w: 1.0, h: 1.1 },
    window: { w: 6.0, sill: 0.9, head: 2.0, spacing: 7.2 }, spandrel: 0xc9bc9e, behind: "dorm",
    parts: [{ where: "brick wings (single windows)", spec: { kind: "punched", window: { w: 1.0, sill: 0.9, head: 2.1, spacing: 3.0 } } }],
  },
  w108626617: {
    src: SV("Murray Hill Rd, looking up the cross") + "; same as Howe",
    kind: "ribbon", tint: 0x4f5f68, reflect: 0.35, clarity: 0.7, frame: 0xdcdcd6, mullion: 0.06, pane: { w: 1.0, h: 1.1 },
    window: { w: 6.0, sill: 0.9, head: 2.0, spacing: 7.2 }, spandrel: 0xc9bc9e, behind: "dorm",
  },
  w108629799: {
    src: SV("Carlton Rd at the Kusch entrance") + "; silver frames, stacked strips",
    kind: "ribbon", tint: 0x4f5f68, reflect: 0.35, clarity: 0.7, frame: 0xa9adb0, mullion: 0.06, pane: { w: 1.0, h: 1.1 },
    window: { w: 5.0, sill: 0.9, head: 2.0, spacing: 7.2 }, spandrel: 0xb8ab90, behind: "dorm",
  },
  r13185170: {
    src: SV("Cedar Ave (a retaining wall hides it)") + "; assumed the same as Kusch: guess",
    kind: "ribbon", tint: 0x4f5f68, reflect: 0.35, clarity: 0.7, frame: 0xa9adb0, mullion: 0.06, pane: { w: 1.0, h: 1.1 },
    window: { w: 5.0, sill: 0.9, head: 2.0, spacing: 7.2 }, spandrel: 0xb8ab90, behind: "dorm",
  },
  w108629794: {
    src: SV("Cedar Ave (trees hide it)") + "; assumed the same as Kusch: guess",
    kind: "ribbon", tint: 0x4f5f68, reflect: 0.35, clarity: 0.7, frame: 0xa9adb0, mullion: 0.06, pane: { w: 1.0, h: 1.1 },
    window: { w: 5.0, sill: 0.9, head: 2.0, spacing: 7.2 }, spandrel: 0xb8ab90, behind: "dorm",
  },
  // The Greek houses on Carlton and Murray Hill (1960s): red brick; dark bronze aluminium windows, a continuous
  // band of four-light strips under the oversailing top eave, two-light windows 1.4 x 1.2 m below, wide windows in
  // the one-storey wings; glass entry doors in dark frames.
  ...Object.fromEntries(["w110310888", "w109766618", "w109766616", "w110258966", "w110258969", "w110258967", "w110258965"].map((id) => [id, {
    src: SV("Carlton Rd and Murray Hill Rd") + "; window 1.4 x 1.2 m against the 2.8 m storey; houses behind trees assumed the same",
    kind: "punched", tint: 0x434e54, reflect: 0.35, clarity: 0.7, frame: 0x3b332b, mullion: 0.07, pane: { w: 0.7, h: 1.2 },
    window: { w: 1.4, sill: 0.9, head: 2.1, spacing: 3.0 }, behind: "dorm",
    parts: [
      { where: "top-floor band under the eave", spec: { kind: "ribbon", pane: { w: 0.8, h: 0.9 }, window: { w: 3.4, sill: 1.2, head: 2.1, spacing: 3.6 }, spandrel: 0x3b332b } },
      { where: "one-storey wing", spec: { pane: { w: 0.9, h: 1.3 }, window: { w: 3.6, sill: 0.8, head: 2.1, spacing: 4.5 }, behind: "lobby" } },
    ],
  } satisfies GlassSpec])),
  // Phi Delta Theta: the same brick, but punched dark-framed windows only (no band under the eave).
  w110258968: {
    src: SV("Murray Hill Rd (brick paving)") + "; window 1.0 x 1.4 m against the 2.8 m storey",
    kind: "punched", tint: 0x434e54, reflect: 0.35, clarity: 0.7, frame: 0x3b332b, mullion: 0.07, pane: { w: 1.0, h: 0.7 },
    window: { w: 1.0, sill: 0.8, head: 2.2, spacing: 3.0 }, behind: "dorm",
  },
  // CWRU Art Studio: low brown brick, a round window in the gable end, small dark-framed windows.
  w109767280: {
    src: SV("Adelbert Rd at Murray Hill Rd") + "; round window about 1.6 m across",
    kind: "punched", tint: 0x434e54, reflect: 0.3, clarity: 0.6, frame: 0x3b332b, mullion: 0.06, pane: { w: 0.4, h: 0.4 },
    window: { w: 1.2, sill: 1.0, head: 2.4, spacing: 4 }, behind: "classrooms",
    parts: [{ where: "round gable window", spec: { kind: "arched", window: { w: 1.6, sill: 1.2, head: 2.8, spacing: 10 } } }],
  },
  // Case EMS: grey frame house with a porch, white one-over-one.
  w981092611: { ...VINYL, src: SV("Murray Hill Rd") + "; house windows 0.85 x 1.5 m" },
  // Lockwood/Thompson (Phi Sigma Rho): an old red brick house with a steep gable, white sash; seen far across a lawn.
  w179733732: { ...HOUSE_STYLES.woodSash, src: SV("Carlton Rd, across the lawn") + "; far: muntins a guess", frame: 0xeeeeea },
  // Carlton Commons: cream concrete under a white overhanging roof with a clerestory of dark fins (Google Earth 3D);
  // Street View sees only its retaining wall.
  w108629787: {
    src: "Google Earth 3D (2023); Street View on Cedar Ave sees only the retaining wall: glass is a guess",
    kind: "curtain", tint: 0x3f4d55, reflect: 0.4, clarity: 0.85, frame: 0x2e3133, mullion: 0.09, pane: { w: 1.5, h: 2.6 }, behind: "lobby",
  },
  // ================================================================ Houses and flats east of the village (Overlook, Harcourt, Cedar Hill)
  // Barry House: cream stucco Tudor with a half-timbered gable; dark-framed casement groups.
  w981090400: { ...HOUSE_STYLES.casement, src: SV("Carlton Rd") + "; across the lawn: leaded lights a guess", frame: 0x3a3430 },
  // Harcourt House: red brick Georgian mansion, white six-over-six sash, white columned doorway.
  w547132972: {
    ...HOUSE_STYLES.woodSash, src: SV("Harcourt Dr") + "; six over six by eye, window 1.0 x 1.8 m",
    frame: 0xf1efe9, pane: { w: 0.33, h: 0.45 }, window: { w: 1.0, sill: 0.8, head: 2.6, spacing: 2.6 }, parts: undefined,
  },
  // Harcourt Manor: stone Tudor flats behind a wall and trees; casement groups assumed.
  w547132971: { ...HOUSE_STYLES.casement, src: SV("Harcourt Dr") + "; behind trees: casements are a guess" },
  // 2310 (a small block off Murray Hill by the car park): not visible from the street.
  w1463192298: { ...VINYL, src: SV("Murray Hill Rd at Adelbert Rd") + "; the building is hidden: a guess" },
  // Overlook Park Apartments: 1920s red brick walk-up round a court, white one-over-one sash in pairs.
  w984707559: { ...VINYL, src: SV("Overlook Rd") + "; window 0.9 x 1.5 m against the 3 m storey", window: { w: 0.9, sill: 0.8, head: 2.3, spacing: 1.4 } },
  // Overlook House: hidden by trees from Herrick Mews; one storey under shingled mansards (Google Earth 3D).
  r16196639: { ...VINYL, src: "Google Earth 3D (2023); Street View on Herrick Mews sees only trees: windows a guess", frame: 0x3b332b, window: { w: 1.2, sill: 0.9, head: 2.2, spacing: 3 } },
  // The Ascent (Top of the Hill, 2023): a tower of white and grey brick with black-framed windows 1.4 x 1.8 m and
  // recessed balconies; black storefront with awnings on the ground floor.
  w1197734092: {
    ...NEWFLAT, src: SV("Euclid Heights Blvd") + "; window 1.4 x 1.8 m against the 3 m storey",
    pane: { w: 0.7, h: 1.8 }, window: { w: 1.4, sill: 0.5, head: 2.3, spacing: 3.0 },
    parts: [{ where: "ground floor (shops, lobby)", spec: { ...SHOP, pane: { w: 1.5, h: 3.0 }, window: { w: 1.5, sill: 0.3, head: 3.6, spacing: 1.55 } } }],
  },
  // The Ascent's low wing (the shop and garage podium): black storefront.
  w1197734091: { ...SHOP, src: SV("Cedar Rd") + "; shop window 1.5 x 3.0 m" },

  // ================================================================ Overlook Rd, Cedar Hill, the Little Italy edge, E 107th and Chester
  // Nottingham Spirk (the 1931 Christian Science church): tall round-arched windows of clear glass, white frames,
  // three lights across and five up; trees hide it from the street this year.
  w174830196: {
    src: "building-specs-town.ts (Street View May 2026, arches 2.2 x 5 m, 3 x 5 lights); our Overlook Rd pano 2026 sees only trees",
    kind: "arched", tint: 0x56646b, reflect: 0.4, clarity: 0.6, frame: 0xf1efe9, mullion: 0.06, pane: { w: 0.7, h: 1.0 },
    window: { w: 2.2, sill: 1.6, head: 6.6, spacing: 5 }, behind: "lobby",
  },
  // Waldorf Towers: 1960s brick slab, aluminium sliders in pairs; seen through trees.
  w716708030: {
    src: SV("Overlook Rd, through trees") + "; sliders 1.6 x 1.2 m against the 2.7 m storey, frames read silver",
    kind: "punched", tint: 0x4f5f68, reflect: 0.35, clarity: 0.75, frame: 0xa9adb0, mullion: 0.05, pane: { w: 0.8, h: 1.2 },
    window: { w: 1.6, sill: 0.9, head: 2.1, spacing: 3.6 }, behind: "dorm",
  },
  // College Club: brick Tudor mansion across a lawn; dark leaded casements by the look of it.
  w241983669: { ...HOUSE_STYLES.casement, src: SV("Overlook Rd, across the lawn") + "; far: leaded casements a guess" },
  // The Piscopo (Little Italy edge): 1920s brick flats, white one-over-one in threes, red-painted porch rails;
  // shopfronts below.
  w904908486: {
    ...VINYL, src: SV("Murray Hill Rd") + "; triple windows 2.4 x 1.5 m against the 3 m storey",
    pane: { w: 0.8, h: 0.75 }, window: { w: 2.4, sill: 0.8, head: 2.3, spacing: 4.5 },
    parts: [{ where: "ground-floor shops", spec: { ...SHOP, frame: 0x3b2a22 } }],
  },
  // Michaelangelo's: a cream brick two-family, white sash, porches.
  w984697957: { ...VINYL, src: SV("Cornell Rd") + "; window 0.9 x 1.5 m", frame: 0xeeeeea },
  // Wolf Pack Chorus hall: low beige stucco with three square black-framed windows, 1.6 m.
  w984699714: {
    src: SV("Random Rd") + "; window 1.6 x 1.6 m against the 2.1 m door",
    kind: "punched", tint: 0x434e54, reflect: 0.3, clarity: 0.7, frame: 0x1d1f21, mullion: 0.06, pane: { w: 0.8, h: 1.6 },
    window: { w: 1.6, sill: 0.9, head: 2.5, spacing: 4 }, behind: "lobby",
  },
  // Park Lane Villa and Judson Manor: 1920s buff brick over a cream terracotta base; white sash six over one above;
  // the base has tall round arches (Park Lane) or a long run of big white-framed gridded windows (Judson).
  w627286965: {
    ...HOUSE_STYLES.woodSash, src: SV("Park Lane") + "; sash 1.0 x 1.6 m against the 3 m storey",
    frame: 0xeeeeea, window: { w: 1.0, sill: 0.8, head: 2.4, spacing: 2.4 },
    parts: [{ where: "arched terracotta ground floor", spec: { kind: "arched", pane: { w: 0.5, h: 0.6 }, window: { w: 2.0, sill: 0.6, head: 3.4, spacing: 4 }, behind: "lobby" } }],
  },
  w627286966: {
    ...HOUSE_STYLES.woodSash, src: SV("E 107th St") + "; base windows 2.4 x 2.4 m, 4 x 4 lights",
    frame: 0xeeeeea, window: { w: 1.0, sill: 0.8, head: 2.4, spacing: 2.4 },
    parts: [{ where: "stone ground floor", spec: { pane: { w: 0.4, h: 0.5 }, window: { w: 2.4, sill: 0.6, head: 3.2, spacing: 2.6 }, behind: "lobby" } }],
  },
  // University Circle United Methodist: grey stone Gothic; the great traceried window over the door reads dark blue
  // leaded glass from the street, lancets in the wings the same.
  w420179626: {
    src: SV("E 107th St (the steps)") + "; great window about 4.6 x 6.7 m against the 2.4 m doors (the model's, fitted to the photo)",
    kind: "leaded", tint: 0x3c4f66, reflect: 0.45, clarity: 0.3, frame: 0x8e877a, mullion: 0.15, pane: { w: 0.45, h: 0.6 },
    window: { w: 1.4, sill: 1.8, head: 5.0, spacing: 4 }, pattern: "stained", behind: "dark",
    parts: [{ where: "great west window (the front on E 107th)", spec: { window: { w: 4.6, sill: 6.5, head: 13.2, spacing: 20 } } }],
  },
  // Pentecostal Church of Christ: buff brick Romanesque; a big round-arched traceried window flanked by two round-arched
  // ones, all stained (blue, amber, red) in brown frames, plus a carved stone rose (no glass) up in the gable.
  w218396278: {
    src: SV("Chester Ave") + "; centre window about 4.2 x 7.2 m against the 4 m side arches (the model's, fitted to the photo)",
    kind: "arched", tint: 0x4a5a78, reflect: 0.3, clarity: 0.3, frame: 0x6e5240, mullion: 0.1, pane: { w: 0.4, h: 0.6 },
    window: { w: 1.4, sill: 2.0, head: 5.8, spacing: 4.5 }, pattern: "stained", behind: "dark",
    parts: [{ where: "south face (the front on Chester): centre traceried window", spec: { kind: "leaded", window: { w: 4.2, sill: 3.2, head: 10.4, spacing: 10 } } }],
  },
  // ================================================================ Stokes, Deering, E 105th and Carnegie
  // One University Circle (2019): above a red brick and striped silver metal garage base with narrow slot windows,
  // a tower of blue-tinted window wall between white slab edges and glass balcony rails.
  w460216987: {
    src: SV("Deering Ave (garage base) and Stokes Blvd (the tower over PNC)") + "; storey 3 m, panes 1.5 x 2.6 m",
    kind: "curtain", tint: 0x4f7bb0, reflect: 0.6, clarity: 0.75, frame: 0xd8dadb, mullion: 0.07, pane: { w: 1.5, h: 2.6 },
    spandrel: 0xeeeeea, behind: "dorm",
    parts: [{ where: "garage base", spec: { kind: "punched", tint: 0x3f4a50, frame: 0x2e3133, pane: { w: 0.4, h: 2.2 }, window: { w: 0.4, sill: 0.6, head: 2.8, spacing: 4.5 }, behind: "dark" } }],
  },
  // PNC Bank: red brick and white render; dark green-tinted storefront in black frames.
  w460216988: {
    ...SHOP, src: SV("Stokes Blvd") + "; storefront 2.4 m high against the 2.1 m door",
    tint: 0x3c5a50, reflect: 0.45, clarity: 0.6, pane: { w: 1.5, h: 2.4 }, window: { w: 3.0, sill: 0.5, head: 2.9, spacing: 3.6 },
  },
  // W. O. Walker Center: brown brick with one continuous dark blue ribbon high in the wall and a glass slot at the
  // entrance.
  r3313936: {
    src: SV("E 105th St") + "; band 1.6 m high against the 4.5 m storey",
    kind: "ribbon", tint: 0x2f4466, reflect: 0.55, clarity: 0.5, frame: 0x2e3133, mullion: 0.06, pane: { w: 1.5, h: 1.6 },
    window: { w: 1.5, sill: 2.4, head: 4.0, spacing: 1.5 }, spandrel: 0x8a6a5c, behind: "offices",
    parts: [{ where: "entrance slot", spec: { kind: "curtain", pane: { w: 1.2, h: 2.0 }, behind: "lobby" } }],
  },
  // Park View Dwellings: dark red brick walk-up, white one-over-one sash in pairs.
  w979441198: { ...VINYL, src: SV("Stearns Rd") + "; paired sash 1.8 x 1.5 m", pane: { w: 0.85, h: 0.75 }, window: { w: 1.8, sill: 0.8, head: 2.3, spacing: 3.4 } },
  // Davidian Brothers: a brick warehouse with a white roller door and almost no windows.
  w533593933: {
    src: SV("Carnegie Ave, across the lot") + "; no windows on the visible face besides a high strip: a guess",
    kind: "punched", tint: 0x434e54, reflect: 0.3, clarity: 0.4, frame: 0x2e3133, mullion: 0.06, pane: { w: 0.8, h: 0.6 },
    window: { w: 1.6, sill: 2.4, head: 3.0, spacing: 6 }, behind: "dark",
  },
  // Skyline on Stokes (2023): grey corrugated metal bays, each with two dark-framed windows of three lights
  // (2.1 x 1.5 m, the middle light dark) over grey spandrels; tan brick between with Juliet balconies; black
  // storefront on the ground floor.
  w1359186935: {
    ...NEWFLAT, src: SV("Stokes Blvd") + "; window 2.1 x 1.5 m against the 3 m storey",
    pane: { w: 0.7, h: 1.5 }, window: { w: 2.1, sill: 0.9, head: 2.4, spacing: 2.6 },
    parts: [{ where: "ground floor", spec: { ...SHOP, pane: { w: 1.2, h: 2.8 } } }],
  },
  // Cedar Glen Parkway condominiums: 1920s red brick round a car court; white multi-pane windows in threes, a
  // stone tower of stacked glazed porches in the middle.
  w857852821: {
    ...HOUSE_STYLES.woodSash, src: SV("Cedar Glen Pkwy (the court)") + "; triple windows 2.6 x 1.6 m",
    frame: 0xeeeeea, pane: { w: 0.29, h: 0.5 }, window: { w: 2.6, sill: 0.8, head: 2.4, spacing: 4 },
    parts: [{ where: "stacked porch tower", spec: { pane: { w: 0.4, h: 0.6 }, window: { w: 4.4, sill: 0.8, head: 2.8, spacing: 5 } } }],
  },
  // The former IBM building on E 105th: white panels with one continuous blue glass band per floor and a blue
  // curtain-wall stair tower at the corner.
  w649600375: {
    src: SV("E 105th St") + "; band 1.4 m in the 4 m storey",
    kind: "ribbon", tint: 0x4f7bb0, reflect: 0.6, clarity: 0.6, frame: 0xa9adb0, mullion: 0.06, pane: { w: 1.5, h: 1.4 },
    window: { w: 1.5, sill: 1.0, head: 2.4, spacing: 1.5 }, spandrel: 0xdcdcd8, behind: "offices",
    parts: [{ where: "corner stair tower", spec: { kind: "curtain", tint: 0x7fa8c8, pane: { w: 1.5, h: 2.0 }, behind: "stair" } }],
  },
  // Judson Assisted Living (Ambleside): brown brick, dark-framed punched windows, a glass lift and stair tower of
  // grey-blue glass in dark frames.
  w533593935: {
    src: SV("Ambleside Dr") + "; window 1.2 x 1.5 m against the 3 m storey",
    kind: "punched", tint: 0x4a5a64, reflect: 0.35, clarity: 0.75, frame: 0x3b332b, mullion: 0.07, pane: { w: 0.6, h: 1.5 },
    window: { w: 1.2, sill: 0.8, head: 2.3, spacing: 3.2 }, behind: "dorm",
    parts: [{ where: "glass lift and stair tower", spec: { kind: "curtain", tint: 0x5d7684, reflect: 0.5, pane: { w: 1.2, h: 1.5 }, behind: "stair" } }],
  },
  // Cedar Avenue Service Center: yellow metal shed over painted block; no glass on the faces the street sees.
  w945069966: {
    src: SV("E 108th St") + "; no windows on the street faces; this is a token high strip, a guess",
    kind: "punched", tint: 0x434e54, reflect: 0.3, clarity: 0.3, frame: 0x8a8a80, mullion: 0.06, pane: { w: 1.0, h: 0.6 },
    window: { w: 2.0, sill: 4.0, head: 4.6, spacing: 20 }, behind: "dark",
  },
  // Aura at Innovation Square (2024): red brick and white and grey panel blocks; black-framed windows of two
  // lights over two (1.6 x 1.5 m); black storefront with orange fins on the ground floor.
  w1240507982: {
    ...NEWFLAT, src: SV("E 105th St (Oct 2026 pano)") + "; window 1.6 x 1.5 m against the 3 m storey",
    pane: { w: 0.8, h: 0.75 }, window: { w: 1.6, sill: 0.8, head: 2.3, spacing: 3.4 },
    parts: [{ where: "ground floor (lobby, shops)", spec: { ...SHOP, pane: { w: 1.5, h: 2.8 } } }],
  },
  // Tudor Arms: brown brick Tudor-Gothic; white-framed casements in twos and threes with transoms; round-arched
  // leaded windows on the ground floor.
  w636148875: {
    src: SV("Wilbur Ave") + "; triple window 2.2 x 1.7 m against the 3.3 m storey",
    kind: "punched", tint: 0x4f5f68, reflect: 0.35, clarity: 0.7, frame: 0xefe9dc, mullion: 0.08, pane: { w: 0.7, h: 1.1 },
    window: { w: 2.2, sill: 0.9, head: 2.6, spacing: 4 }, behind: "dorm",
    parts: [{ where: "ground-floor arches", spec: { kind: "leaded", tint: 0x56646b, clarity: 0.5, frame: 0x3a3430, pane: { w: 0.3, h: 0.4 }, window: { w: 1.6, sill: 0.8, head: 3.4, spacing: 3 }, behind: "lobby" } }],
  },
  // 11000 Cedar: a concrete frame of deep square bays, each with a dark recessed window wall.
  w945069967: {
    src: SV("Martin Luther King Jr Blvd at Cedar Ave") + "; bays 2.6 m wide, 3.6 m storey",
    kind: "ribbon", tint: 0x3f4a50, reflect: 0.35, clarity: 0.5, frame: 0x2e3133, mullion: 0.06, pane: { w: 1.25, h: 1.8 },
    window: { w: 2.5, sill: 0.9, head: 2.7, spacing: 2.9 }, spandrel: 0xc9c0ad, behind: "offices",
  },
  // Club Togo: a small rusticated block building, one barred window with a blind and an arched awning door.
  w981468414: {
    src: SV("Cedar Ave") + "; window 1.4 x 1.0 m against the 2.1 m door",
    kind: "punched", tint: 0x3f4a50, reflect: 0.25, clarity: 0.3, frame: 0x6a6258, mullion: 0.06, pane: { w: 0.7, h: 1.0 },
    window: { w: 1.4, sill: 1.1, head: 2.1, spacing: 6 }, behind: "blinds",
  },
  // The Artisan (2023): a blue reflective glass tower with white slab edges and glass balconies on the corners,
  // over a garage podium of grey and white perforated metal panels; glass lobby at the foot.
  r18786186: {
    src: SV("Chester Ave (May and Oct 2026 panos)") + "; panes 1.5 x 3.0 m against the 3.2 m storey",
    kind: "curtain", tint: 0x6a93c4, reflect: 0.8, clarity: 0.6, frame: 0xa9adb0, mullion: 0.06, pane: { w: 1.5, h: 3.0 },
    spandrel: 0xe8e8e4, behind: "dorm",
    parts: [
      { where: "garage decks over the shops (perforated metal screens, no glass)", spec: { kind: "punched", tint: 0x3f4a50, clarity: 0.2, window: { w: 1.0, sill: 1.0, head: 2.0, spacing: 30 }, behind: "dark" } },
      { where: "lobby", spec: { ...SHOP, pane: { w: 1.5, h: 3.6 }, window: { w: 1.5, sill: 0.1, head: 4.0, spacing: 1.55 } } },
    ],
  },
  // The Artisan's garage: a fence and trees hide it on Reserve Ct; assumed open-sided with the podium's panels.
  w1364855444: {
    src: SV("Reserve Ct") + "; the building is hidden: a guess from the tower's podium",
    kind: "punched", tint: 0x3f4a50, reflect: 0.2, clarity: 0.2, frame: 0x8e9296, mullion: 0.05, pane: { w: 1.0, h: 1.0 },
    window: { w: 1.0, sill: 1.0, head: 2.0, spacing: 30 }, behind: "dark",
  },
  // ================================================================ Magnolia, Wade Park, E 115th-123rd and the garages
  // Hawken and Mastery School on Magnolia: brick mansions; white six-over-six sash (Georgian) or dark leaded
  // casements under stone (Tudor).
  w981894949: { ...HOUSE_STYLES.woodSash, src: SV("Magnolia Dr") + "; brick and stone manor, white multi-pane sash", frame: 0xf1efe9, pane: { w: 0.3, h: 0.45 } },
  w981894495: { ...HOUSE_STYLES.woodSash, src: SV("Magnolia Dr") + "; Georgian, six over six, window 1.0 x 1.7 m", frame: 0xf1efe9, pane: { w: 0.33, h: 0.42 } },
  w983735008: { ...HOUSE_STYLES.woodSash, src: SV("Magnolia Dr") + "; Georgian, white multi-pane sash, through trees", frame: 0xf1efe9, pane: { w: 0.33, h: 0.42 } },
  w716002693: { ...HOUSE_STYLES.casement, src: SV("Magnolia Dr") + "; brick Tudor with stone trim; leaded lights by the look, a guess" },
  w981894948: { ...HOUSE_STYLES.woodSash, src: SV("Magnolia Dr") + "; the house is behind trees: a guess from its neighbours", frame: 0xf1efe9 },
  w983735009: { ...HOUSE_STYLES.woodSash, src: SV("Magnolia Dr") + "; white house with columns, white sash", frame: 0xf1efe9 },
  // Wade Park Community Center: red brick foursquare with new black-framed windows.
  w463523485: { ...VINYL, src: SV("Wade Park Ave") + "; window 1.0 x 1.6 m", frame: 0x1d1f21, pane: { w: 1.0, h: 0.8 } },
  // Bon Appetit offices: small red brick house, white one-over-one.
  w981454862: { ...VINYL, src: SV("E 115th St") + "; window 0.9 x 1.4 m" },
  // Jolly's (the old carriage house): our Juniper Rd pano caught the house in front; small sash assumed.
  w978129528: { ...HOUSE_STYLES.woodSash, src: SV("Juniper Rd") + "; the carriage house is behind the main house: a guess", frame: 0x2f3b34 },
  // J & L Market: brick under a dark shingle roof with three gabled dormers; shop windows under a canopy.
  w981900465: { ...SHOP, src: SV("Euclid Ave at the Stokes light") + "; shop windows under the canopy, dormers 1.0 x 1.0 m", frame: 0x2a2420 },
  // The Sculpture Center: low red brick workshop with tall windows painted over dark green, stone sills and heads.
  w981901776: {
    src: SV("E 123rd St") + "; window 1.2 x 2.0 m against the 5.4 m wall; the glass is covered (green panels)",
    kind: "punched", tint: 0x2f4a34, reflect: 0.15, clarity: 0.05, frame: 0x2f4a34, mullion: 0.06, pane: { w: 0.6, h: 1.0 },
    window: { w: 1.2, sill: 1.0, head: 3.0, spacing: 5 }, behind: "dark",
  },
  // UC Police and the Artists Archive: buff and red brick with a big green garage door; no windows on E 123rd.
  w981901772: {
    src: SV("E 123rd St") + "; no street windows, only the garage door; a token high window, a guess",
    kind: "punched", tint: 0x3f4a50, reflect: 0.25, clarity: 0.3, frame: 0x2e3133, mullion: 0.06, pane: { w: 0.6, h: 0.6 },
    window: { w: 1.2, sill: 3.4, head: 4.0, spacing: 10 }, behind: "dark",
  },
  w981901775: {
    src: SV("E 123rd St") + "; same pano as UC Police; tall workshop windows assumed like the Sculpture Center: a guess",
    kind: "punched", tint: 0x46525a, reflect: 0.25, clarity: 0.5, frame: 0x2f4a34, mullion: 0.06, pane: { w: 0.6, h: 1.1 },
    window: { w: 1.2, sill: 1.0, head: 3.2, spacing: 5 }, behind: "dark",
  },
  // Lake View Cemetery's main office: small grey stone by the Euclid gate, seen far off; small arched windows.
  w414452241: {
    src: SV("Office Rd at the Euclid gate") + "; far off (2015 pano): arched windows 1.0 x 1.8 m are a guess",
    kind: "arched", tint: 0x46525a, reflect: 0.3, clarity: 0.5, frame: 0x3a3430, mullion: 0.06, pane: { w: 0.5, h: 0.6 },
    window: { w: 1.0, sill: 1.0, head: 2.8, spacing: 3.4 }, behind: "offices",
  },
  // Mount Zion Congregational Church: brick behind trees on E 108th; lancets with coloured glass assumed.
  w637381409: {
    src: SV("E 108th St") + "; trees hide the church: lancets and stained glass are a guess",
    kind: "arched", tint: 0x4a5a78, reflect: 0.4, clarity: 0.3, frame: 0x6e5240, mullion: 0.08, pane: { w: 0.4, h: 0.6 },
    window: { w: 1.2, sill: 1.6, head: 5.0, spacing: 4 }, pattern: "stained", behind: "dark",
  },
  // Garages: open decks, no glass except the stair towers.
  w108283627: {
    src: SV("E 118th St") + "; red brick piers with dark green screens between, a blue glass stair tower",
    kind: "punched", tint: 0x2f3a33, reflect: 0.1, clarity: 0.1, frame: 0x2f4a34, mullion: 0.05, pane: { w: 3.0, h: 2.0 },
    window: { w: 6.0, sill: 0.9, head: 2.6, spacing: 7.5 }, behind: "dark",
    parts: [{ where: "stair tower", spec: { kind: "curtain", tint: 0x4f7bb0, reflect: 0.5, clarity: 0.6, frame: 0xa9adb0, pane: { w: 1.2, h: 1.5 }, behind: "stair" } }],
  },
  w97510612: {
    src: SV("Magnolia Dr") + "; concrete decks with a silver metal screen on top, no glass",
    kind: "punched", tint: 0x8e9296, reflect: 0.3, clarity: 0.1, frame: 0xa9adb0, mullion: 0.05, pane: { w: 3.0, h: 1.2 },
    window: { w: 6.0, sill: 1.0, head: 2.2, spacing: 6.2 }, behind: "dark",
  },
  w605945240: {
    src: SV("East Blvd") + "; open concrete decks behind evergreens, no glass",
    kind: "punched", tint: 0x8e9296, reflect: 0.1, clarity: 0.1, frame: 0xc9c4ba, mullion: 0.05, pane: { w: 3.0, h: 1.4 },
    window: { w: 7.0, sill: 1.0, head: 2.4, spacing: 7.4 }, behind: "dark",
  },
  w202861542: {
    src: SV("Jeptha Dr") + "; mostly under a lawn, its wall behind a fence and trees: a guess",
    kind: "punched", tint: 0x8e9296, reflect: 0.1, clarity: 0.1, frame: 0xc9c4ba, mullion: 0.05, pane: { w: 3.0, h: 1.4 },
    window: { w: 7.0, sill: 1.0, head: 2.4, spacing: 7.4 }, behind: "dark",
  },
  w981080948: {
    src: SV("Stokes Blvd") + "; a low brick wall behind trees, open deck over: a guess beyond that",
    kind: "punched", tint: 0x8e9296, reflect: 0.1, clarity: 0.1, frame: 0xa86a5e, mullion: 0.05, pane: { w: 3.0, h: 1.2 },
    window: { w: 7.0, sill: 1.1, head: 2.3, spacing: 7.4 }, behind: "dark",
  },
  // ================================================================ Little Italy and Mayfield Road
  // Holy Rosary (1909): round-arched windows in stone surrounds; the stained glass sits behind clear protective
  // glazing, so in daylight it reads blue-grey and reflective with the figures faint behind it. Nave windows about
  // 1.0 x 3.4 m, the small ones in the front 0.7 x 1.5 m, measured against the 3.2 m door arches.
  w531468207: {
    src: SV("Mayfield Rd at Coltman Rd and Coltman Rd side") + "; colours of the glass inside: guess",
    kind: "arched", tint: 0x56687a, reflect: 0.3, clarity: 0.3, frame: 0x3b332b, mullion: 0.03, pane: { w: 0.25, h: 0.3 },
    window: { w: 1.0, sill: 1.5, head: 4.9, spacing: 3.4 }, pattern: "stained", behind: "dark",
    parts: [
      { where: "south face (the front on Mayfield): lower windows beside the doors", spec: { window: { w: 0.7, sill: 1.4, head: 2.9, spacing: 2.4 } } },
      { where: "front lunette over the centre bay", spec: { window: { w: 1.9, sill: 4.4, head: 5.4, spacing: 4 } } },
      { where: "doors (oak, small arched lights)", spec: { kind: "arched", clarity: 0.2, window: { w: 1.5, sill: 2.2, head: 3.2, spacing: 1.9 } } },
    ],
  },
  // Mayfield Station Apartments (2021): white vinyl-look casements and fixed lights in white frames over the white
  // brick, rust panel end bay; frameless glass balcony rails. Ground floor set back behind dark columns: two glass
  // overhead garage doors and the lobby door with a sidelight, black aluminium.
  w737611228: {
    src: SV("Mayfield Rd east of the rail bridge") + "; window 1.5 x 1.9 m against the 3 m storey",
    kind: "punched", tint: 0x4b5a62, reflect: 0.35, clarity: 0.8, frame: 0xeeeeea, mullion: 0.07, pane: { w: 0.75, h: 1.9 },
    window: { w: 1.5, sill: 0.5, head: 2.4, spacing: 3.2 }, behind: "dorm",
    parts: [
      { where: "ground floor on Mayfield (garage doors and lobby)", spec: { kind: "storefront", frame: 0x1d1f21, tint: 0x3a4246, pane: { w: 0.6, h: 0.55 }, window: { w: 2.8, sill: 0, head: 2.6, spacing: 3.2 }, behind: "dark" } },
      { where: "balcony doors", spec: { window: { w: 0.9, sill: 0, head: 2.4, spacing: 3.2 }, pane: { w: 0.9, h: 2.4 } } },
    ],
  },
  // Presti's Bakery: dark-framed shop windows wrapping the Mayfield and Coltman corner under the PRESTI'S BAKERY
  // letters, café tables behind; the grey clapboard house above has small white one-over-one windows and a bay.
  w202864696: {
    ...SHOP, src: SV("Mayfield Rd at Coltman Rd, Coltman Rd side wall") + "; shop window 1.6 x 2.6 m against the door",
    frame: 0x2a2622, pane: { w: 1.6, h: 2.2 }, window: { w: 1.6, sill: 0.5, head: 2.9, spacing: 1.7 },
    parts: [{ where: "upper floors (clapboard house)", spec: { ...VINYL, window: { w: 0.8, sill: 0.85, head: 2.1, spacing: 2.6 } } }],
  },
  // Maxi's: shop front under the black awning, open in summer; two grey box bays upstairs with white one-over-one sash.
  w531468201: {
    ...SHOP, src: SV("Mayfield Rd at 12113") + "; bay windows 0.9 x 1.5 m",
    parts: [{ where: "upper floors (bays and gable)", spec: { ...VINYL, frame: 0xe8e8e4, window: { w: 0.9, sill: 0.8, head: 2.3, spacing: 1.3 } } }],
  },
  // La Barberia (Tavern of Little Italy): dark-framed shop window and door on Mayfield, grey siding with white sash above.
  w531468202: {
    ...SHOP, src: SV("Mayfield Rd at Murray Hill Rd") + "; upstairs windows: one each side, by eye",
    parts: [{ where: "upper floor", spec: { ...VINYL, frame: 0x2b2b2b, window: { w: 0.8, sill: 0.85, head: 2.2, spacing: 2.4 } } }],
  },
  // Mayfield Smoke Shop: small shop window under the black awning, cigars on shelves behind; white bay sash above.
  w531468185: {
    ...SHOP, src: SV("Mayfield Rd, 12300 block") + "; shop glass 2.6 m wide, two lights",
    pane: { w: 1.3, h: 1.8 }, window: { w: 2.6, sill: 0.7, head: 2.6, spacing: 3 },
    parts: [{ where: "upper floor bay", spec: { ...VINYL, window: { w: 0.85, sill: 0.8, head: 2.2, spacing: 1.2 } } }],
  },
  // Guarino's (1918): buff brick with dark shutters and white one-over-one sash upstairs; ground floor under a
  // string of lights and a dark canopy, small-paned windows.
  w531468184: {
    ...VINYL, src: SV("Mayfield Rd at East 123rd St") + "; ground-floor windows hidden behind a parked van: guess",
    window: { w: 0.9, sill: 0.85, head: 2.3, spacing: 2.6 }, behind: "blinds",
    parts: [{ where: "ground floor (restaurant)", spec: { kind: "punched", frame: 0x2a2622, pane: { w: 0.4, h: 0.5 }, window: { w: 1.4, sill: 0.8, head: 2.6, spacing: 2.4 }, behind: "lobby", clarity: 0.6 } }],
  },
  // Cleveland Montessori: three storeys of 1920s school windows, wide groups of white-framed lights (four across,
  // the bottom two of each a hopper), small square windows at the stair; storey 3.9 m.
  w531468206: {
    src: SV("East 120th St, 2025-2026") + "; window group 3.6 x 1.9 m against the 3.9 m storey",
    kind: "punched", tint: 0x4a5860, reflect: 0.3, clarity: 0.75, frame: 0xe8e8e4, mullion: 0.07, pane: { w: 0.9, h: 0.95 },
    window: { w: 3.6, sill: 0.9, head: 2.8, spacing: 4.7 }, behind: "classrooms",
    parts: [{ where: "stair bays (small square windows)", spec: { window: { w: 0.8, sill: 1.4, head: 2.2, spacing: 4.7 }, pane: { w: 0.8, h: 0.8 }, behind: "stair" } }],
  },
  // Trattoria on the Hill: low stucco with a red tile roof, set back behind its car park; small white-framed windows
  // and a glass door.
  w531468198: {
    ...VINYL, src: SV("Mayfield Rd at East 123rd St, from the car park") + "; window sizes by eye, far",
    window: { w: 1.2, sill: 0.9, head: 2.1, spacing: 3.2 }, pane: { w: 1.1, h: 1.1 }, behind: "lobby",
  },
  // Mama Santa's block on East 123rd: three storeys of red brick, white one-over-one sash with window air
  // conditioners, barred basement-level windows on the ground floor.
  w531468186: {
    ...VINYL, src: SV("East 123rd St at Mayfield Rd") + "; window 0.9 x 1.6 m against the 3.1 m storey",
    window: { w: 0.9, sill: 0.85, head: 2.4, spacing: 2.0 },
    parts: [{ where: "ground floor (barred)", spec: { window: { w: 0.8, sill: 1.5, head: 2.3, spacing: 2.0 }, behind: "dark", clarity: 0.4 } }],
  },
  // La Collina (2018): brick and grey panel, black-framed windows, Juliet balconies; dark storefront below.
  w837952912: {
    ...NEWFLAT, src: SV("Mayfield Rd at East 123rd St") + "; window 1.5 x 1.9 m against the 3 m storey",
    pane: { w: 0.75, h: 1.9 }, window: { w: 1.5, sill: 0.5, head: 2.4, spacing: 3.0 },
    parts: [
      { where: "ground floor on Mayfield (shops)", spec: { ...SHOP, window: { w: 2.6, sill: 0.4, head: 3.2, spacing: 3.0 } } },
      { where: "Juliet balcony doors in the grey panel bays", spec: { pane: { w: 0.8, h: 2.3 }, window: { w: 1.6, sill: 0, head: 2.4, spacing: 3.0 } } },
    ],
  },
  // The Mayfield (flats over Corbo's): buff brick, white one-over-one sash upstairs; the ground floor is Corbo's
  // green-painted wood shop front with small transom lights and an arched green door.
  w531468189: {
    ...VINYL, src: SV("Mayfield Rd, 12200 block") + "; window 0.9 x 1.6 m against the 3.2 m storey",
    window: { w: 0.9, sill: 0.85, head: 2.45, spacing: 1.9 },
    parts: [{ where: "ground floor (Corbo's and the shop beside)", spec: { ...SHOP, frame: 0x1f5a3a, pane: { w: 1.2, h: 2.0 }, window: { w: 1.2, sill: 0.5, head: 2.6, spacing: 1.3 } } }],
  },
  // Angelo's: one storey of brick with a flat parapet; its front was behind a bus in the pano.
  w531468194: { ...SHOP, src: SV("Mayfield Rd near Random Rd") + "; front hidden by a bus: shop window is a guess" },
  // Alta House (1900): round-arched windows in white wood, a fanlight over two-over-two sash, 1.2 x 2.7 m against
  // the 4.2 m storey; low basement windows; glass door at grade.
  w962742755: {
    src: SV("East 125th St at Mayfield Rd") + "; muntins of the fanlight by eye",
    kind: "arched", tint: 0x46525a, reflect: 0.25, clarity: 0.75, frame: 0xeeeeea, mullion: 0.06, pane: { w: 0.55, h: 0.8 },
    window: { w: 1.2, sill: 0.9, head: 3.6, spacing: 3.2 }, behind: "classrooms",
    parts: [{ where: "cellar windows", spec: { kind: "punched", window: { w: 0.9, sill: 0.2, head: 1.0, spacing: 1.6 }, pane: { w: 0.45, h: 0.8 } } }],
  },
  // Speed Wash (12300 Murray Hill): brick two-storey with white box bays upstairs, white one-over-one; ground floor
  // white-framed shop windows with a gridded transom, glass door between.
  w531468193: {
    ...SHOP, src: SV("Murray Hill Rd at Mayfield Rd") + "; shop window 2.0 x 1.6 m, transom 0.6 m",
    frame: 0xeeeeea, pane: { w: 1.0, h: 1.6 }, window: { w: 2.0, sill: 0.8, head: 3.0, spacing: 3.2 },
    parts: [{ where: "upper floor bays", spec: { ...VINYL, window: { w: 0.85, sill: 0.85, head: 2.3, spacing: 1.0 } } }],
  },
  // Murray Hill Galleries (the old Murray Hill School): red brick; ground floor of tall round-arched windows in
  // dark frames, gallery shops behind; upper floor of wide white multi-pane windows in threes.
  w984701488: {
    src: SV("Murray Hill Rd, May 2026") + "; arch 1.6 x 3.0 m against the 4.5 m storey",
    kind: "arched", tint: 0x4b575e, reflect: 0.3, clarity: 0.8, frame: 0x3b332b, mullion: 0.06, pane: { w: 0.8, h: 1.2 },
    window: { w: 1.6, sill: 0.6, head: 3.6, spacing: 2.6 }, behind: "lobby",
    parts: [{ where: "upper floor", spec: { kind: "punched", frame: 0xe8e4da, pane: { w: 0.45, h: 0.6 }, window: { w: 2.2, sill: 0.9, head: 3.0, spacing: 2.6 }, behind: "offices" } }],
  },
  // Murray Hill Condominiums (the 1910 Murray Hill School): tall school windows in groups of four, cream-white
  // double-hung with a multi-pane upper sash, 1.2 x 2.6 m against the 4.2 m storey; arcaded brick cornice.
  w984700816: {
    src: SV("Paul Ave and Murray Hill Rd") + "; upper sash six lights, by eye",
    kind: "punched", tint: 0x47535a, reflect: 0.25, clarity: 0.8, frame: 0xe8e4da, mullion: 0.06, pane: { w: 0.4, h: 0.55 },
    window: { w: 1.2, sill: 0.9, head: 3.5, spacing: 1.6 }, behind: "dorm",
    parts: [{ where: "lower sash", spec: { pane: { w: 1.1, h: 1.2 } } }],
  },
  // Urban Orchid (Paul Ave): one-storey brick hall with segmental-arched windows, dark two-over-two sash.
  w984701487: {
    src: SV("Paul Ave") + "; seen through trees, sash colour by eye",
    kind: "arched", tint: 0x434e54, reflect: 0.25, clarity: 0.6, frame: 0x3b332b, mullion: 0.06, pane: { w: 0.45, h: 0.8 },
    window: { w: 1.0, sill: 1.2, head: 3.2, spacing: 2.6 }, behind: "dark",
  },
  // Random Road Lofts: brick with a blue-green clapboard stair bay of narrow windows; glass entry with a dark frame.
  w984702806: {
    ...VINYL, src: SV("Random Rd") + "; mostly behind trees: the brick wings' windows are a guess",
    window: { w: 1.1, sill: 0.8, head: 2.4, spacing: 3.0 },
    parts: [
      { where: "stair bay", spec: { pane: { w: 0.7, h: 1.4 }, window: { w: 0.7, sill: 0.9, head: 2.5, spacing: 1.0 }, behind: "stair" } },
      { where: "entry", spec: { ...SHOP, frame: 0x3b332b, window: { w: 1.8, sill: 0, head: 2.6, spacing: 2 } } },
    ],
  },
  // Fayne Building (1920s flats on East 115th): brown brick with stone trim; white double-hung in pairs and threes,
  // the upper sash of six or nine lights; stone-mullioned groups under the gables; a red-painted wood oriel.
  w981903520: {
    src: SV("East 115th St at Euclid Ave") + "; window 0.9 x 1.6 m against the 3 m storey",
    kind: "punched", tint: 0x46525a, reflect: 0.25, clarity: 0.75, frame: 0xeeeeea, mullion: 0.06, pane: { w: 0.3, h: 0.4 },
    window: { w: 1.9, sill: 0.85, head: 2.45, spacing: 3.2 }, behind: "dorm",
    parts: [
      { where: "lower sash", spec: { pane: { w: 0.85, h: 0.8 } } },
      { where: "oriel bay", spec: { frame: 0xb0262c, window: { w: 1.0, sill: 0.8, head: 2.4, spacing: 1.1 } } },
    ],
  },
  // ================================================================ Uptown (Euclid Avenue, 2012-2014)
  // The three Uptown blocks share one skin: white and silver aluminium panels with long horizontal strip windows
  // (about 4 x 1.1 m) and tall vertical slots (0.9 x 2.6 m) scattered across it; light silver frames, blue-green
  // reflective glass, blinds behind. Ground floor: shops in black-framed full-height glass.
  w174828096: {
    src: SV("Euclid Ave at the HealthLine Uptown stop") + "; strip 4 x 1.1 m and slot 0.9 x 2.6 m against the 3.1 m storey",
    kind: "punched", tint: 0x5a7d8a, reflect: 0.5, clarity: 0.75, frame: 0xd8dadb, mullion: 0.06, pane: { w: 1.3, h: 1.1 },
    window: { w: 4.0, sill: 1.0, head: 2.1, spacing: 5.5 }, behind: "blinds",
    parts: [
      { where: "vertical slot windows", spec: { pane: { w: 0.9, h: 2.6 }, window: { w: 0.9, sill: 0.2, head: 2.8, spacing: 3.0 } } },
      { where: "ground floor (shops, leasing)", spec: { ...SHOP, pane: { w: 1.5, h: 3.4 }, window: { w: 1.5, sill: 0.2, head: 3.9, spacing: 1.55 } } },
    ],
  },
  w174828095: {
    src: SV("Euclid Ave, Panera and Chipotle fronts") + "; same skin as Uptown North",
    kind: "punched", tint: 0x5a7d8a, reflect: 0.5, clarity: 0.75, frame: 0xd8dadb, mullion: 0.06, pane: { w: 1.3, h: 1.1 },
    window: { w: 4.0, sill: 1.0, head: 2.1, spacing: 5.5 }, behind: "blinds",
    parts: [
      { where: "vertical slot windows", spec: { pane: { w: 0.9, h: 2.6 }, window: { w: 0.9, sill: 0.2, head: 2.8, spacing: 3.0 } } },
      { where: "ground floor (Panera, Chipotle and the other shops)", spec: { ...SHOP, pane: { w: 1.5, h: 3.4 }, window: { w: 1.5, sill: 0.2, head: 3.9, spacing: 1.55 } } },
      { where: "the glass corner box over the arcade to Triangle Place", spec: { kind: "curtain", frame: 0x1d1f21, pane: { w: 1.5, h: 3.1 }, tint: 0x3f4d55, behind: "offices" } },
    ],
  },
  // Uptown South (the CWRU bookstore block): the same panels, plus a four-storey dark curtain wall at the corner
  // by MOCA with the bookstore stairs behind.
  w208907499: {
    src: SV("Euclid Ave at Mayfield Rd, May 2026") + "; same skin as Uptown North",
    kind: "punched", tint: 0x5a7d8a, reflect: 0.5, clarity: 0.75, frame: 0xd8dadb, mullion: 0.06, pane: { w: 1.3, h: 1.1 },
    window: { w: 4.0, sill: 1.0, head: 2.1, spacing: 5.5 }, behind: "blinds",
    parts: [
      { where: "vertical slot windows", spec: { pane: { w: 0.9, h: 2.6 }, window: { w: 0.9, sill: 0.2, head: 2.8, spacing: 3.0 } } },
      { where: "ground floor (bookstore, shops)", spec: { ...SHOP, pane: { w: 1.5, h: 3.4 }, window: { w: 1.5, sill: 0.2, head: 3.9, spacing: 1.55 } } },
      { where: "corner curtain wall by MOCA", spec: { kind: "curtain", frame: 0x1d1f21, tint: 0x3a474f, reflect: 0.45, pane: { w: 1.6, h: 3.1 }, behind: "stair" } },
    ],
  },
  // Centric (2018): orange brick and terracotta panel over a dark standing-seam second floor; white-framed
  // windows 1.4 x 1.7 m with a low hopper, two lights across; the ground floor is white-framed storefront with a
  // transom, film decals on the leasing office glass.
  w452112876: {
    src: SV("Circle Dr at Mayfield Rd") + "; window 1.4 x 1.7 m against the 3 m storey",
    kind: "punched", tint: 0x4f6068, reflect: 0.35, clarity: 0.8, frame: 0xe8e8e4, mullion: 0.07, pane: { w: 0.7, h: 1.2 },
    window: { w: 1.4, sill: 0.6, head: 2.3, spacing: 3.0 }, behind: "dorm",
    parts: [{ where: "ground floor (leasing, amenity rooms)", spec: { ...SHOP, frame: 0xd8dadb, pane: { w: 1.3, h: 2.4 }, window: { w: 1.3, sill: 0.45, head: 3.3, spacing: 1.35 } } }],
  },
  // Abington Arms (1970s): orange-red brick slab, wide dark bronze sliders (1.8 x 1.2 m) with air conditioners,
  // recessed balconies with sliding doors; glass entry under a green canopy.
  w208907500: {
    src: SV("Circle Dr") + "; window 1.8 x 1.2 m against the 2.7 m storey",
    kind: "punched", tint: 0x434d52, reflect: 0.35, clarity: 0.7, frame: 0x3b332b, mullion: 0.06, pane: { w: 0.9, h: 1.2 },
    window: { w: 1.8, sill: 0.8, head: 2.0, spacing: 3.4 }, behind: "blinds",
    parts: [{ where: "balcony doors", spec: { pane: { w: 0.9, h: 2.0 }, window: { w: 1.8, sill: 0, head: 2.0, spacing: 3.4 } } }],
  },
  // MOCA (2012): no windows in the black mirror-steel walls; the only glass is the clear lobby wall at the foot of
  // the Euclid/Mayfield face, thin dark mullions, the café and stair behind.
  w190818686: {
    src: SV("Euclid Ave at Mayfield Rd") + "; lobby glass height 4.5 m from 3D photos: guess",
    kind: "storefront", tint: 0x3d474d, reflect: 0.3, clarity: 0.9, frame: 0x1d1f21, mullion: 0.05, pane: { w: 1.8, h: 4.5 },
    window: { w: 1.8, sill: 0, head: 4.5, spacing: 1.85 }, behind: "lobby",
  },
  // Uptown West garage: Uptown's white panel skin over the deck, strip windows only in the panels, black shop
  // fronts on Euclid (Potbelly, Verizon) and a dark glass stair corner.
  w480777714: {
    src: SV("Euclid Ave at East 115th St") + "; same skin as Uptown North",
    kind: "punched", tint: 0x5a7d8a, reflect: 0.5, clarity: 0.6, frame: 0xd8dadb, mullion: 0.06, pane: { w: 1.3, h: 1.1 },
    window: { w: 4.0, sill: 1.0, head: 2.1, spacing: 5.5 }, behind: "dark",
    parts: [
      { where: "ground floor on Euclid (shops)", spec: { ...SHOP, pane: { w: 1.5, h: 3.4 }, window: { w: 1.5, sill: 0.2, head: 3.9, spacing: 1.55 } } },
      { where: "stair corner", spec: { kind: "curtain", frame: 0x1d1f21, tint: 0x3a474f, pane: { w: 1.5, h: 3.1 }, behind: "stair" } },
    ],
  },
  // One Triangle Place: brown-red brick, white-framed horizontal sliders, stacks of glass balcony bays; the First
  // National Bank branch in black storefront at the foot on Mayfield.
  w294967476: {
    src: SV("Mayfield Rd at Circle Dr") + "; window 1.8 x 1.35 m against the 2.8 m storey",
    kind: "punched", tint: 0x4b5960, reflect: 0.35, clarity: 0.75, frame: 0xe0e0dc, mullion: 0.06, pane: { w: 0.9, h: 1.35 },
    window: { w: 1.8, sill: 0.85, head: 2.2, spacing: 3.8 }, behind: "blinds",
    parts: [
      { where: "glass balcony bays", spec: { pane: { w: 1.0, h: 2.2 }, window: { w: 3.0, sill: 0, head: 2.3, spacing: 11 } } },
      { where: "ground floor (bank)", spec: { ...SHOP } },
    ],
  },
  // Uptown Garage (East 116th): open deck behind silver metal bands, brick stair towers with no glass to speak of.
  w543917928: {
    src: SV("East 116th St") + "; stair windows not seen: a guess",
    kind: "punched", tint: 0x3c4448, reflect: 0.3, clarity: 0.5, frame: 0x6d7173, mullion: 0.06, pane: { w: 0.6, h: 1.2 },
    window: { w: 0.6, sill: 1.0, head: 2.2, spacing: 6 }, behind: "stair",
  },
  // Commodore Apartments (1925): brown brick over two floors of cream terra cotta; white one-over-one sash in pairs,
  // 0.9 x 1.6 m against the 3 m storey; round-headed windows on the third floor; dark shop fronts on Euclid.
  w349306190: {
    ...VINYL, src: SV("Euclid Ave at Ford Dr") + "; window 0.9 x 1.6 m, pairs 2.7 m apart",
    window: { w: 0.9, sill: 0.8, head: 2.4, spacing: 1.35 }, behind: "blinds",
    parts: [
      { where: "third floor (terra cotta, round heads)", spec: { kind: "arched", window: { w: 1.0, sill: 0.8, head: 2.7, spacing: 2.7 } } },
      { where: "ground floor on Euclid (shops, lobby)", spec: { ...SHOP, frame: 0x2a2622 } },
    ],
  },
  // Courtyard Marriott (2015): orange and dark grey brick; silver-framed hotel windows 1.8 x 1.6 m, two lights;
  // a blue-green glass corner bay on the west; lobby in clear storefront under a dark canopy on Cornell.
  w349306191: {
    src: SV("Cornell Rd") + "; window 1.8 x 1.6 m against the 3 m storey",
    kind: "punched", tint: 0x51646c, reflect: 0.4, clarity: 0.7, frame: 0xa9adb0, mullion: 0.07, pane: { w: 0.9, h: 1.6 },
    window: { w: 1.8, sill: 0.6, head: 2.2, spacing: 3.6 }, behind: "blinds",
    parts: [
      { where: "ground floor (lobby, breakfast room)", spec: { ...SHOP, frame: 0xa9adb0, pane: { w: 1.5, h: 2.6 }, window: { w: 1.5, sill: 0.4, head: 3.4, spacing: 1.55 } } },
      { where: "glass corner bay", spec: { kind: "curtain", tint: 0x6a8f9c, reflect: 0.5, frame: 0xa9adb0, pane: { w: 1.5, h: 3.0 }, spandrel: 0x6a8f9c } },
    ],
  },
  // Hope Lodge (East 115th): two storeys of red brick with stone bands and chequered gables; cream-framed casement
  // pairs 1.2 x 1.5 m with stone sills, curtains behind.
  w979418663: {
    src: SV("East 115th St") + "; window 1.2 x 1.5 m against the 3.2 m storey",
    kind: "punched", tint: 0x46535a, reflect: 0.3, clarity: 0.75, frame: 0xe8e4da, mullion: 0.07, pane: { w: 0.6, h: 1.5 },
    window: { w: 1.2, sill: 0.8, head: 2.3, spacing: 4.2 }, behind: "dorm",
  },
  // Cozad-Bates House (1853, Italianate): tall round-headed windows, dark-painted two-over-two sash, 0.8 x 2.2 m.
  w981467975: {
    src: SV("East 115th St") + "; sash colour seen through trees",
    kind: "arched", tint: 0x434e54, reflect: 0.25, clarity: 0.6, frame: 0x2f3430, mullion: 0.06, pane: { w: 0.38, h: 0.55 },
    window: { w: 0.8, sill: 0.7, head: 2.9, spacing: 2.2 }, behind: "dark",
  },
  // Transplant House: a grey frame house with a deep porch, white one-over-one; and a four-storey red brick walk-up
  // with dark one-over-one sash and iron balconies.
  w985635293: { ...VINYL, src: SV("East 115th St") + "; window 0.9 x 1.5 m, by the porch door" },
  w985635294: {
    ...VINYL, src: SV("East 115th St") + "; window 0.9 x 1.6 m against the 3 m storey",
    frame: 0x2a2f2c, window: { w: 0.9, sill: 0.8, head: 2.4, spacing: 2.4 },
  },
  // Euclid 116 (2014): red brick and wood-look siding bays; white vinyl windows of four lights (a pair, split
  // across), 1.3 x 1.3 m.
  w436966884: {
    ...VINYL, src: SV("East 116th Pl") + "; window 1.3 x 1.3 m against the 3 m storey",
    pane: { w: 0.62, h: 0.62 }, window: { w: 1.3, sill: 0.9, head: 2.2, spacing: 3.0 },
  },
  // Euclid 3 (2016): red brick lower floors, grey and white metal panels above; white vinyl windows 1.0 x 1.5 m in
  // two lights, scattered; white-framed glass at the entries.
  w460216992: {
    ...VINYL, src: SV("East 115th St at Euclid Ave") + "; window 1.0 x 1.5 m against the 3 m storey",
    pane: { w: 0.5, h: 1.5 }, window: { w: 1.0, sill: 0.8, head: 2.3, spacing: 2.8 },
  },
  // CIA Residence Hall (2014): grey standing-seam panel with orange inserts; tall white-framed windows 1.0 x 1.8 m,
  // two lights stacked, in vertical stripes; a glass stair corner on the west.
  w839914460: {
    src: SV("East 117th St, from the car park") + "; window 1.0 x 1.8 m against the 3 m storey",
    kind: "punched", tint: 0x4d5d64, reflect: 0.35, clarity: 0.8, frame: 0xe8e8e4, mullion: 0.07, pane: { w: 1.0, h: 0.9 },
    window: { w: 1.0, sill: 0.6, head: 2.4, spacing: 3.0 }, behind: "dorm",
    parts: [{ where: "glass stair corner", spec: { kind: "curtain", frame: 0xa9adb0, tint: 0x5a7d8a, pane: { w: 1.5, h: 3.0 }, behind: "stair" } }],
  },
  // 1716 Apartments: 1920s brown brick walk-up with stone trim; white one-over-one sash, an arched stone entry.
  w981052860: { ...VINYL, src: SV("East 115th St at Ford Dr") + "; half behind trees, window size by eye", window: { w: 0.9, sill: 0.85, head: 2.4, spacing: 2.6 } },
  // ================================================================ University Hospitals and the medical school
  // University Hospitals main campus (one outline for all the wings). The body is the old hospital round the
  // Abington lawn and on Adelbert: tan brick with white- or dark-framed sash 1.0 x 1.5 m in rows, some boarded.
  // Parts for the wings that differ.
  r1544595: {
    ...HOSP, src: SV("Abington Rd lawn, Adelbert Rd, Euclid Ave at the Seidman end, the Horvitz service court, Rainbow drop-off") + "; window 1.0 x 1.5 m against the 3.6 m storey; Lerner's bays from Google Earth 3D (2023), their tint a guess",
    frame: 0xe8e8e4, pane: { w: 0.5, h: 0.75 }, window: { w: 1.0, sill: 0.9, head: 2.4, spacing: 2.2 },
    parts: [
      { where: "Seidman Cancer Center (Euclid end)", spec: { kind: "ribbon", tint: 0x4f7bb0, reflect: 0.65, clarity: 0.65, frame: 0xa9adb0, pane: { w: 1.5, h: 1.8 }, window: { w: 1.5, sill: 0.9, head: 2.7, spacing: 1.5 }, spandrel: 0xc9ccd0, pattern: "frit", behind: "offices" } },
      { where: "Horvitz Tower and its wing", spec: { frame: 0x2e3f52, tint: 0x4b6470, pane: { w: 0.6, h: 1.0 }, window: { w: 1.2, sill: 0.9, head: 2.5, spacing: 2.4 } } },
      { where: "Horvitz glass stair stack and its foot", spec: { kind: "curtain", tint: 0x3f6f6c, reflect: 0.45, frame: 0x2f4a45, pane: { w: 1.2, h: 1.6 }, behind: "lobby" } },
      { where: "Rainbow Babies round glass bays", spec: { kind: "curtain", tint: 0x8fb5b8, reflect: 0.4, clarity: 0.8, frame: 0xe8e8e4, pane: { w: 1.2, h: 1.2 }, spandrel: 0xe8e8e4, behind: "dorm" } },
      { where: "MacDonald women's hospital", spec: { pane: { w: 0.55, h: 0.9 }, window: { w: 1.2, sill: 0.8, head: 2.6, spacing: 2.6 }, spandrel: 0x3d64b0 } },
      { where: "Adelbert Rd wing past Lerner", spec: { pane: { w: 0.8, h: 0.8 }, window: { w: 2.4, sill: 0.8, head: 3.2, spacing: 3.0 }, frame: 0xeeeeea, behind: "offices" } },
      { where: "Lerner Tower round bays on Adelbert", spec: { kind: "curtain", tint: 0x8fb5b8, reflect: 0.4, frame: 0xdfe3e0, pane: { w: 1.2, h: 3.0 }, behind: "dorm" } },
    ],
  },
  // The School of Medicine's old core behind Robbins (seen from the Service Building's court, 324,16, looking north,
  // and from the drive east of it). The Service Building wears its sign; the others are named by position.
  // Service Building: buff brick with stone sills; big dark bronze steel windows of 3 x 3 lights with hopper vents,
  // and single sash 1.0 x 1.6 m.
  w108756517: {
    src: SV("the Service Building court off Adelbert (its sign in shot) and the drive to its east") + "; big windows 2.4 x 2.4 m against the 3.6 m storey",
    kind: "punched", tint: 0x4a565c, reflect: 0.35, clarity: 0.6, frame: 0x3b3a38, mullion: 0.06, pane: { w: 0.8, h: 0.8 },
    window: { w: 2.4, sill: 0.9, head: 3.3, spacing: 4.5 }, behind: "offices",
  },
  // Sears Tower: tan brick block with deep-set dark windows in pairs between brick piers (by position: a guess).
  w108756515: {
    src: SV("the Service Building court, looking north") + "; that this block is Sears Tower is by position: a guess",
    kind: "punched", tint: 0x2f3a40, reflect: 0.3, clarity: 0.5, frame: 0x2e2a26, mullion: 0.06, pane: { w: 0.9, h: 1.6 },
    window: { w: 1.8, sill: 0.8, head: 2.6, spacing: 4.0 }, behind: "offices",
  },
  // Harland Goff Wood: cream stone between tall pilasters, each bay one tall dark window strip with small panes,
  // floors marked by dark spandrels; a red brick clock tower with a green copper roof at the Adelbert end (by
  // position: a guess).
  w108756521: {
    src: SV("the Service Building court, looking north-west") + "; strip 1.5 m wide over three storeys; which building is Wood is by position: a guess",
    kind: "ribbon", tint: 0x3f4a50, reflect: 0.35, clarity: 0.55, frame: 0x2e2a26, mullion: 0.05, pane: { w: 0.5, h: 0.6 },
    window: { w: 1.5, sill: 0.9, head: 3.0, spacing: 3.0 }, spandrel: 0x3b3a38, behind: "offices",
  },
  // Research Tower: pale panels over dark lab ribbons (Google Earth 3D); a blue glass curtain wall with diagonal
  // bracing faces the Service Building court.
  w108756520: {
    src: "Google Earth 3D (2023) for the ribbons; " + SV("the Service Building court") + " for the blue east wall (by position: a guess)",
    kind: "ribbon", tint: 0x3f4a50, reflect: 0.4, clarity: 0.55, frame: 0x565c62, mullion: 0.06, pane: { w: 1.5, h: 1.5 },
    window: { w: 1.5, sill: 0.9, head: 2.4, spacing: 1.5 }, spandrel: 0xe6e4dc, behind: "offices",
    parts: [{ where: "east face (blue glass with diagonal bracing)", spec: { kind: "curtain", tint: 0x4f7bb0, reflect: 0.65, frame: 0x8e9296, pane: { w: 1.5, h: 1.4 }, spandrel: undefined, behind: "stair" } }],
  },
  // Triangle Place (1988): nine storeys of dark brown-red brick with stacked balconies; pale aluminium sliders in
  // pairs. Three panos (Euclid, E 115th) caught Uptown instead, so this is building-specs-uptown's photo reading.
  w246698390: {
    src: "building-specs-uptown.ts (Street View and Google Earth 3D: sliders, frame #cfd0cc, two lights); our own panos missed it, so sizes are a guess",
    kind: "punched", tint: 0x4f5f68, reflect: 0.35, clarity: 0.75, frame: 0xcfd0cc, mullion: 0.06, pane: { w: 0.8, h: 1.3 },
    window: { w: 1.6, sill: 0.8, head: 2.1, spacing: 3.8 }, behind: "dorm",
    parts: [{ where: "balcony doors", spec: { pane: { w: 0.9, h: 2.1 }, window: { w: 1.8, sill: 0, head: 2.2, spacing: 10 } } }],
  },
  // The MCCo satellite chilled-water plant on Mayfield: a dark green metal panel box behind the mural wall, no glass.
  w1195020431: {
    src: SV("Mayfield Rd") + "; dark green panels and louvres, no glass seen; a token louvre band",
    kind: "punched", tint: 0x2f3a33, reflect: 0.15, clarity: 0.05, frame: 0x2f4a3c, mullion: 0.05, pane: { w: 1.0, h: 1.0 },
    window: { w: 3.0, sill: 6.0, head: 8.0, spacing: 9 }, behind: "dark",
  },
  // University Health and Counseling (2145 Adelbert): rock-faced sandstone, one-over-one sash in dark green-grey
  // frames, 1.0 x 1.8 m against the 4.2 m storey; glass doors between two stone columns.
  w108756522: {
    src: SV("Adelbert Rd") + "; window 1.0 x 1.8 m against the 4.2 m storey",
    kind: "punched", tint: 0x46525a, reflect: 0.3, clarity: 0.7, frame: 0x33453c, mullion: 0.07, pane: { w: 0.9, h: 0.85 },
    window: { w: 1.0, sill: 0.9, head: 2.9, spacing: 3.5 }, behind: "offices",
    parts: [{ where: "cellar windows", spec: { window: { w: 0.8, sill: 0.1, head: 0.6, spacing: 3.5 }, pane: { w: 0.8, h: 0.5 }, behind: "dark" } }],
  },
  // Public Safety's counter, the small annex behind Health Services: not visible from Adelbert; sash like its
  // neighbour assumed.
  w108756518: {
    src: SV("Adelbert Rd") + "; the annex is behind Health Services: a guess from its neighbour",
    kind: "punched", tint: 0x46525a, reflect: 0.3, clarity: 0.7, frame: 0x33453c, mullion: 0.07, pane: { w: 0.9, h: 0.8 },
    window: { w: 1.0, sill: 0.9, head: 2.5, spacing: 5 }, behind: "offices",
  },
  // School of Dental Medicine: behind a wall and trees on Cornell; close rows of tall windows in pale frames
  // (Google Earth 3D).
  w108821911: {
    src: "Google Earth 3D (2023): windows 1.5 x 2.2 m every 2.5 m, pale frames; " + SV("Cornell Rd") + " sees a little over the wall",
    kind: "punched", tint: 0x46525a, reflect: 0.35, clarity: 0.6, frame: 0xd9d6cd, mullion: 0.07, pane: { w: 1.5, h: 1.1 },
    window: { w: 1.5, sill: 0.7, head: 2.9, spacing: 2.5 }, behind: "classrooms",
  },
  // Emergency Medicine (2007): white metal panel, hardly a window; under the ambulance canopy clear sliding doors in
  // silver storefront and a band of white translucent glass up the wall.
  w945069965: {
    ...SHOP, src: SV("ambulance bay off Adelbert Rd") + "; translucent band from the bay only",
    frame: 0xa9adb0, pane: { w: 1.5, h: 2.6 }, window: { w: 3.0, sill: 0, head: 2.6, spacing: 8 },
    parts: [{ where: "translucent band beside the bay", spec: { pattern: "frosted", clarity: 0.3, tint: 0xd8dde0, reflect: 0.2, pane: { w: 1.2, h: 0.9 } } }],
  },
  // CWRU Nursing Research: buff precast over a concrete podium; grey glass in pale frames, three lights a bay.
  w108821913: {
    ...HOSP, src: SV("Abington Rd") + "; behind trees, size by eye against the 3.8 m storey",
    kind: "ribbon", frame: 0xcfd0cc, pane: { w: 0.9, h: 1.5 }, window: { w: 2.8, sill: 0.9, head: 2.4, spacing: 3.2 }, spandrel: 0xd8cfbd,
  },
  // Celeste Biomedical Research Building: red brick on a stone base; white-framed windows of six lights (two by
  // three), 1.2 x 1.8 m, in rows; a round teal glass stair shaft near its north corner.
  w108821912: {
    src: SV("Abington Rd, the tall red brick block beyond Nursing Research") + "; which block it is: by height (guess); the glass shaft from 3D photos",
    kind: "punched", tint: 0x4b5a62, reflect: 0.35, clarity: 0.7, frame: 0xe8e8e4, mullion: 0.07, pane: { w: 0.6, h: 0.6 },
    window: { w: 1.2, sill: 0.9, head: 2.7, spacing: 2.4 }, behind: "offices",
    parts: [{ where: "round stair shaft", spec: { kind: "curtain", tint: 0x3f7a78, reflect: 0.45, frame: 0x9da2a5, pane: { w: 1.2, h: 3.6 }, behind: "stair" } }],
  },
  // Atrium Café block: tan brick hospital wing, dark bronze one-light windows 1.0 x 1.4 m, a row of smaller ones
  // over the ground floor; the café's glass roof between the wings was not seen.
  w985631886: {
    ...HOSP, src: SV("Abington Rd service drive") + "; window 1.0 x 1.4 m against the 3.6 m storey",
    frame: 0x3b332b, pane: { w: 1.0, h: 1.4 }, window: { w: 1.0, sill: 0.9, head: 2.3, spacing: 2.2 },
  },
  // Robbins Building (1971): pink-tan precast with deep fins; tall continuous strips of navy glass between them,
  // four lights wide in pale frames, and a top band of small square windows; recessed glass at the foot.
  w108756516: {
    src: SV("Circle Dr") + "; strip 1.2 m wide, lights 0.9 m tall, by eye",
    kind: "ribbon", tint: 0x2f3e5c, reflect: 0.45, clarity: 0.6, frame: 0xcfd0cc, mullion: 0.05, pane: { w: 0.3, h: 0.9 },
    window: { w: 1.2, sill: 0, head: 3.8, spacing: 3.6 }, spandrel: 0x2f3e5c, behind: "offices",
    parts: [{ where: "top band", spec: { kind: "punched", tint: 0x4a565c, pane: { w: 0.5, h: 0.9 }, window: { w: 0.5, sill: 1.0, head: 1.9, spacing: 1.1 } } }],
  },
  // Institute of Pathology (1929): buff brick and stone, tall dark steel windows of many small lights in groups,
  // red tile panels under the ground-floor windows.
  w979435085: {
    src: SV("Adelbert Rd") + "; through trees; steel sash and size by eye",
    kind: "punched", tint: 0x434e54, reflect: 0.25, clarity: 0.65, frame: 0x2b2d2e, mullion: 0.04, pane: { w: 0.4, h: 0.5 },
    window: { w: 1.4, sill: 0.9, head: 3.2, spacing: 2.2 }, behind: "offices",
  },
  // Medical Center Company power plant: tan brick, blank above a row of white steel industrial windows (two rows
  // of six lights) along the ground floor on the car park.
  w108756514: {
    src: SV("Circle Dr car park") + "; window 3.4 x 1.6 m against the 2.1 m door",
    kind: "punched", tint: 0x3f494e, reflect: 0.3, clarity: 0.55, frame: 0xe0e0dc, mullion: 0.05, pane: { w: 0.55, h: 0.75 },
    window: { w: 3.4, sill: 1.5, head: 3.1, spacing: 3.6 }, behind: "dark",
  },
  // UH visitor garage: white precast deck; a tan brick block with white two-light windows 1.0 x 1.3 m and a blue
  // band under each; a curved stair tower of clear blue-green glass, silver frames, a light per 1.2 m and per floor.
  w108756519: {
    src: SV("Adelbert Rd") + "; tower glass 1.2 m by the 3 m deck",
    kind: "punched", tint: 0x4b5a62, reflect: 0.35, clarity: 0.7, frame: 0xe8e8e4, mullion: 0.06, pane: { w: 0.5, h: 1.3 },
    window: { w: 1.0, sill: 0.9, head: 2.2, spacing: 1.8 }, behind: "stair",
    parts: [{ where: "curved stair tower", spec: { kind: "curtain", tint: 0x8fb5b0, reflect: 0.4, clarity: 0.9, frame: 0xa9adb0, pane: { w: 1.2, h: 3.0 }, behind: "stair" } }],
  },
  // UH employee garage on Cornell: tan brick spandrels round an open deck; a corner tower of dark blue-grey glass in
  // a dark curtain-wall grid.
  w95234103: {
    src: SV("Cornell Rd at the garage entrance") + "; tower lights 1.5 x 1.5 m, by eye",
    kind: "curtain", tint: 0x3d4f5c, reflect: 0.55, clarity: 0.75, frame: 0x2e3133, mullion: 0.08, pane: { w: 1.5, h: 1.5 }, behind: "stair",
  },
  // Cornell Medical Building: red brick; its front was behind a shuttle bus. Default hospital glass, white frames.
  w349306192: { ...HOSP, src: SV("Cornell Rd") + "; front hidden by a bus: frame colour and sizes are a guess", frame: 0xe8e8e4, window: { w: 1.2, sill: 0.9, head: 2.4, spacing: 3.0 } },
  // UH Building 2: one storey of cream stucco, small white-framed windows 0.9 x 1.1 m.
  w985637879: {
    ...VINYL, src: SV("Cornell Rd") + "; window 0.9 x 1.1 m against the door",
    pane: { w: 0.85, h: 1.1 }, window: { w: 0.9, sill: 1.1, head: 2.2, spacing: 3.6 }, behind: "blinds",
  },
  // Foley Medical Building: 1920s brown brick over a limestone ground floor, dark one-over-one sash; ivy.
  w986832173: {
    ...VINYL, src: SV("Cornell Rd at Euclid Ave") + "; mostly behind trees and ivy, window size by eye",
    frame: 0x2a2f2c, window: { w: 1.0, sill: 0.85, head: 2.5, spacing: 2.6 }, behind: "blinds",
  },
  // Wolstein Research Building (2005): white stone and metal; long ribbons of light green-grey glass in silver
  // frames, 1.5 m lights split by a transom, with a sunshade blade across each; angled bays; the stair slots are
  // narrow punched windows in the stone.
  w190818685: {
    src: SV("Circle Dr at Cornell Rd") + "; ribbon 2.4 m tall in the 4.2 m storey",
    kind: "ribbon", tint: 0x8fa7ad, reflect: 0.6, clarity: 0.8, frame: 0xc9ccce, mullion: 0.07, pane: { w: 1.5, h: 1.2 },
    window: { w: 1.5, sill: 0.8, head: 3.2, spacing: 1.5 }, spandrel: 0xe0ddd4, behind: "offices",
    parts: [{ where: "stone stair and core walls", spec: { kind: "punched", pane: { w: 1.4, h: 1.0 }, window: { w: 1.4, sill: 1.0, head: 2.0, spacing: 4.2 }, behind: "stair" } }],
  },
  // ================================================================ Cleveland Clinic (Carnegie, East 105th, Cedar)
  // Taussig Cancer Center (2011): a box of uniform blue reflective curtain wall, thin silver mullions every 1.5 m
  // and joints every 1.4 m; a grey fritted band near the top hides the plant floor; clear lobby glass at the foot.
  r13238583: {
    src: SV("Carnegie Ave at East 102nd St") + "; grid against the 4.5 m storey",
    kind: "curtain", tint: 0x5f86ad, reflect: 0.7, clarity: 0.6, frame: 0xa9adb0, mullion: 0.05, pane: { w: 1.5, h: 1.4 }, behind: "offices",
    parts: [
      { where: "plant band near the top", spec: { pattern: "frit", clarity: 0.1, tint: 0x8a9196, reflect: 0.4, spandrel: 0x8a9196 } },
      { where: "ground floor (lobby)", spec: { reflect: 0.3, clarity: 0.9, tint: 0x56707e, pane: { w: 1.5, h: 4.5 }, behind: "lobby" } },
    ],
  },
  // Tomsich Pathology Laboratory (2018): long ribbons of blue reflective glass with a white sunshade blade at each
  // floor; clear storefront at the foot between steel columns, white canopy.
  w217377312: {
    src: SV("Wilbur Ave car park, May 2026") + "; ribbon 2.6 m tall in the 4.6 m storey",
    kind: "ribbon", tint: 0x4f7bb0, reflect: 0.65, clarity: 0.65, frame: 0xa9adb0, mullion: 0.06, pane: { w: 1.5, h: 2.6 },
    window: { w: 1.5, sill: 0.6, head: 3.2, spacing: 1.5 }, spandrel: 0x8fa6bc, behind: "offices",
    parts: [{ where: "ground floor", spec: { kind: "storefront", tint: 0x56707e, reflect: 0.35, clarity: 0.9, pane: { w: 1.8, h: 3.6 }, window: { w: 1.8, sill: 0, head: 3.8, spacing: 1.85 }, behind: "lobby" } }],
  },
  // Skywalk over East 105th: clear bridge glass in silver frames; its glass stair tower by the garage is pale green
  // glass with white fritted vertical stripes, lights 1.2 x 1.5 m.
  w996101531: {
    src: SV("East 105th St under the bridge, May 2026") + "; lights by eye",
    kind: "curtain", tint: 0x9cbcb4, reflect: 0.4, clarity: 0.75, frame: 0xa9adb0, mullion: 0.06, pane: { w: 1.2, h: 1.5 }, pattern: "frit", behind: "stair",
    parts: [{ where: "bridge span", spec: { pattern: undefined, clarity: 0.9, tint: 0x8fb0aa, pane: { w: 1.5, h: 2.4 }, behind: "lobby" } }],
  },
  // Construction offices (East 105th): one storey of tan block with a few small windows.
  w1257562391: { ...VINYL, src: SV("East 105th St") + "; windows few and small, size by eye", window: { w: 0.9, sill: 1.1, head: 2.1, spacing: 6 }, behind: "blinds" },
  // Cleveland Clinic DD office building (Carnegie): grey concrete grid with continuous strip windows, light blue
  // glass in silver frames, blinds; dark ground floor.
  w521792238: {
    ...HOSP, src: SV("Carnegie Ave, May 2026") + "; strip 1.7 m tall in the 3.6 m storey",
    kind: "ribbon", tint: 0x6f8ea6, pane: { w: 1.2, h: 1.7 }, window: { w: 1.2, sill: 0.8, head: 2.5, spacing: 1.2 }, spandrel: 0xb8b4aa,
  },
  // University Circle Research Center: a long box of dark blue glass and panel raised over the car park on columns.
  w521792240: {
    src: SV("Carnegie Ave, May 2026") + "; far; grid by eye",
    kind: "curtain", tint: 0x223a63, reflect: 0.6, clarity: 0.5, frame: 0x2e3133, mullion: 0.07, pane: { w: 1.5, h: 1.8 }, spandrel: 0x223a63, behind: "offices",
  },
  // Center for Dialysis Care (Stokes Blvd): a dark blue glass band over tan brick, seen through trees.
  w981092612: {
    src: SV("Stokes Blvd") + "; through trees: a guess beyond the colours",
    kind: "ribbon", tint: 0x2f4466, reflect: 0.55, clarity: 0.6, frame: 0x2e3133, mullion: 0.07, pane: { w: 1.5, h: 1.6 },
    window: { w: 1.5, sill: 0.8, head: 2.4, spacing: 1.5 }, spandrel: 0x2f4466, behind: "blinds",
  },
  // ================================================================ Wade Park VA Medical Center
  // Cares Tower (2017): dark brown brick upper floors with white-framed windows of three lights (1.8 x 1.4 m) in
  // pairs; a continuous glass band at the third floor; white panel lower wings with wide strip windows.
  w426378870: {
    src: SV("East 105th St, May 2026") + "; window 1.8 x 1.4 m against the 4 m storey",
    kind: "punched", tint: 0x4e6670, reflect: 0.4, clarity: 0.75, frame: 0xe8e8e4, mullion: 0.07, pane: { w: 0.6, h: 1.4 },
    window: { w: 1.8, sill: 0.9, head: 2.3, spacing: 2.2 }, behind: "blinds",
    parts: [
      { where: "third-floor band", spec: { kind: "ribbon", pane: { w: 1.5, h: 2.4 }, window: { w: 1.5, sill: 0.5, head: 2.9, spacing: 1.5 } } },
      { where: "white lower wings", spec: { kind: "ribbon", pane: { w: 1.2, h: 1.8 }, window: { w: 4.8, sill: 0.8, head: 2.6, spacing: 6 } } },
    ],
  },
  // VA administration building: buff precast with silver-framed punched windows in pairs and a blue-green glass
  // curtain wall at the corner and the entrance link.
  w426378869: {
    ...HOSP, src: SV("Magnolia Dr at East 105th St") + "; window 1.4 x 1.6 m against the 3.8 m storey",
    pane: { w: 0.7, h: 1.6 }, window: { w: 1.4, sill: 0.8, head: 2.4, spacing: 2.4 },
    parts: [{ where: "corner and entrance curtain wall", spec: { kind: "curtain", tint: 0x5a8a93, reflect: 0.45, pane: { w: 1.5, h: 1.9 }, behind: "lobby" } }],
  },
  // VA main building: only the dark brick entrance pavilion on Magnolia was seen (a glass slot and a glass door in
  // a dark frame); the ward blocks behind are the hospital default, a guess.
  w242837834: {
    ...HOSP, src: SV("Magnolia Dr at the VA entrance") + "; ward blocks not seen: hospital ribbons are a guess",
    kind: "ribbon", frame: 0x9da2a5, spandrel: 0xa8988a,
    parts: [{ where: "entrance pavilion", spec: { kind: "storefront", frame: 0x2e3133, pane: { w: 1.2, h: 2.6 }, window: { w: 1.2, sill: 0, head: 5.5, spacing: 4 }, behind: "lobby" } }],
  },
  // Mt. Sinai Skills and Simulation Center: red brick with white-framed windows of four lights (1.2 x 2.2 m), a
  // narrow dark glass stair slot, and a white wing with a teal glass band.
  w945317944: {
    src: SV("East 105th St") + "; window 1.2 x 2.2 m against the 4 m storey",
    kind: "punched", tint: 0x4b5a62, reflect: 0.35, clarity: 0.75, frame: 0xe8e8e4, mullion: 0.07, pane: { w: 0.6, h: 1.1 },
    window: { w: 1.2, sill: 0.8, head: 3.0, spacing: 2.4 }, behind: "classrooms",
    parts: [
      { where: "stair slot", spec: { kind: "curtain", frame: 0x2e3133, tint: 0x3f4d55, pane: { w: 0.8, h: 1.4 }, behind: "stair" } },
      { where: "white wing band", spec: { kind: "ribbon", tint: 0x2f7a7a, reflect: 0.45, pane: { w: 1.4, h: 0.9 }, window: { w: 1.4, sill: 0.6, head: 2.6, spacing: 1.4 } } },
    ],
  },
  // Mt. Sinai Foundation (Reserve Court): low red brick with dark-framed window groups and a flat entrance canopy.
  w979365281: {
    ...HOSP, src: SV("Reserve Ct car park") + "; window 1.5 x 1.6 m against the door",
    frame: 0x2e3133, pane: { w: 0.75, h: 1.6 }, window: { w: 1.5, sill: 0.8, head: 2.4, spacing: 2.2 },
  },
  // Ronald McDonald House: red brick Tudor-style house, white multi-pane casements; seen through trees.
  w218396280: {
    ...HOUSE_STYLES.woodSash, src: SV("Euclid Ave") + "; behind trees and a fence: muntins by eye",
    frame: 0xeeeeea, window: { w: 1.4, sill: 0.8, head: 2.3, spacing: 3.0 },
  },
  // Fenway Manor (1920s hotel): red brick over a limestone base; white one-over-one sash in pairs, 0.9 x 1.5 m;
  // round-arched ground-floor windows with white fanlights.
  w500465277: {
    ...VINYL, src: SV("Stokes Blvd at Euclid Ave") + "; window 0.9 x 1.5 m against the 2.9 m storey",
    window: { w: 0.9, sill: 0.8, head: 2.3, spacing: 1.3 }, behind: "blinds",
    parts: [{ where: "ground floor (arched)", spec: { kind: "arched", pane: { w: 0.4, h: 0.55 }, window: { w: 1.5, sill: 0.9, head: 3.6, spacing: 3.2 }, behind: "lobby" } }],
  },
  // Library Lofts (2021, over the Martin Luther King Jr. library): white panel with white-framed flat windows; a
  // continuous blue glass band over the library; the library's ground floor is tall folded clear glass between
  // white fins.
  w1345173966: {
    ...NEWFLAT, src: SV("Euclid Ave at Stokes Blvd") + "; window 1.6 x 1.6 m against the 3 m storey",
    frame: 0xeeeeea, pane: { w: 0.8, h: 1.6 }, window: { w: 1.6, sill: 0.7, head: 2.3, spacing: 3.2 },
    parts: [
      { where: "blue band over the library", spec: { kind: "ribbon", tint: 0x2f5f9a, reflect: 0.55, frame: 0xa9adb0, pane: { w: 1.5, h: 1.4 }, window: { w: 1.5, sill: 0.4, head: 1.8, spacing: 1.5 } } },
      { where: "library ground floor (folded glass)", spec: { kind: "storefront", frame: 0xe8e8e4, tint: 0x55666c, pane: { w: 1.3, h: 5.0 }, window: { w: 1.3, sill: 0, head: 5.0, spacing: 1.35 }, behind: "lobby" } },
    ],
  },
  // ================================================================ Cedar Avenue and East 105th
  // Medley (2022): six storeys of tall narrow black-framed windows, mostly paired with a dark grey panel, over a
  // grey-brick ground floor of black storefront 4.5 m high with a transom at 3.5 m; Fairfax Market wraps the
  // East 105th corner in full-height glass, shelves and produce behind; printed produce graphics cover many of its
  // panes (frosted here).
  w1240504165: {
    ...NEWFLAT, src: SV("Cedar Ave and East 105th St, May 2026") + "; window 1.0 x 2.0 m against the 3 m storey",
    pane: { w: 1.0, h: 1.4 }, window: { w: 1.0, sill: 0.45, head: 2.45, spacing: 2.9 },
    parts: [
      { where: "ground floor (shops, Fairfax Market, leasing office)", spec: { ...SHOP, pane: { w: 1.5, h: 3.4 }, window: { w: 1.5, sill: 0.3, head: 4.4, spacing: 1.55 } } },
      { where: "the market corner at E 105th", spec: { kind: "storefront", pattern: "frosted", clarity: 0.5, pane: { w: 1.5, h: 4.4 }, window: { w: 1.5, sill: 0.3, head: 4.7, spacing: 1.55 } } },
    ],
  },
};
