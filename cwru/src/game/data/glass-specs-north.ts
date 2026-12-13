// Glass specs for the north buildings, from photos and Street View (one entry per building id, as campus.ts).
// See ../glass-spec.ts for the fields; data/glass-specs.ts merges this with the other areas and the defaults.
// Sizes are read against the storey height (about 4.2 m in Tink, 3 m in the houses) and the doors (2.1-2.4 m).
// "guess" in a src marks what the photos did not show; "3D" means Google Earth's 3D view (2023 imagery).
import type { GlassSpec } from "../glass-spec";

const C = "commons.wikimedia.org/wiki/File:";
const TH = "case.edu/studentlife/studentcenters/programming-spaces/thwing-student-center";
const SV = (place: string, date = "") => `Street View, ${place}${date ? `, ${date}` : ""}`;

// ---- shared looks -------------------------------------------------------------------------------------------------

/** The twelve first-year houses of the North Residential Village (1960s): four storeys of tan brick, each floor a band
 *  of aluminium sliders in pale frames with brick between the floors, white stacked balconies on some ends, a glass
 *  lobby at the ground floor. */
const VILLAGE: GlassSpec = {
  src: `${SV("11440 and 11331 Juniper Rd", "May 2026")}: window bands, pale frames, brick spandrels, balconies. Window height against the 3 m storey; pane width and the lobby layout are guesses`,
  kind: "ribbon",
  tint: 0x6d8590,
  reflect: 0.3,
  clarity: 0.75,
  frame: 0xc9ccc9,
  mullion: 0.06,
  pane: { w: 1.2, h: 1.3 },
  window: { w: 1.2, sill: 0.9, head: 2.2, spacing: 1.25 },
  spandrel: 0xb39773,
  behind: "dorm",
  parts: [
    { where: "entry hall glass by the front door", spec: { kind: "storefront", tint: 0x3a474d, clarity: 0.9, frame: 0x2e3133, mullion: 0.06, pane: { w: 1.5, h: 2.6 }, behind: "lobby" } },
    { where: "sliding doors onto the stacked white balconies", spec: { kind: "storefront", pane: { w: 0.9, h: 2.1 }, frame: 0xd8dad8 } },
  ],
};

/** Greek and Bellflower houses: brick or stucco houses with painted wood sash. */
const HOUSE = (src: string, frame = 0xece8de, pane = { w: 0.75, h: 0.8 }): GlassSpec => ({
  src, kind: "punched", tint: 0x4a5558, reflect: 0.2, clarity: 0.8, frame, mullion: 0.06, pane,
  window: { w: 0.9, sill: 0.8, head: 2.4, spacing: 2.6 }, behind: "dorm",
});

/** Stained glass in stone tracery (the chapel and the Covenant). */
const STAINED = (src: string, tint: number): GlassSpec => ({
  src, kind: "leaded", tint, reflect: 0.15, clarity: 0.3, frame: 0x2f2d2a, mullion: 0.03, pane: { w: 0.22, h: 0.3 },
  window: { w: 1.5, sill: 1.8, head: 6.0, spacing: 3.6 }, pattern: "stained", behind: "dark",
});

export const GLASS_NORTH: Record<string, GlassSpec> = {
  // ---- Tinkham Veale University Center (Perkins+Will, 2014): the owner's reference ----------------------------------
  // Upper storey: pale blue-green low-e glass on a silver-white grid, two lights per storey (transom a bit above the
  // middle), under the white fascia. The ground floor is set back and darker, black frames, behind white columns.
  // The long west Commons wall is a double skin (3 ft cavity, roller shades that sensors lower in sun): in afternoon
  // photos it reads as tall white panels.
  r13244243: {
    src: `${C}Tinkham_Veale_University_Center_(27809762363).jpg; ${C}Tinkham_Veale_University_Center_-_UH_Seidman_Medical_Center_-_Church_of_the_Covenant_(27491913275).jpg; architectmagazine.com/project-gallery/tinkham-veale-university-center (west wall "ventilated, double-glazed"); Perkins+Will research summary (double skin, 3 ft cavity, roller shades). Panes measured against the 4.2 m storey. Guess: the pane width at the folded corners`,
    kind: "curtain",
    tint: 0x86aaa9,
    reflect: 0.35,
    clarity: 0.8,
    frame: 0xc8cccd,
    mullion: 0.08,
    pane: { w: 1.6, h: 2.1 },
    spandrel: 0xeceeee,
    behind: "lobby",
    parts: [
      { where: "ground floor (under the white band, set back behind white columns)", spec: { kind: "storefront", tint: 0x2f3b41, reflect: 0.3, clarity: 0.9, frame: 0x26292b, mullion: 0.06, pane: { w: 1.6, h: 3.2 }, behind: "lobby" } },
      { where: "west face: the Commons wall (double skin, roller shades in the cavity)", spec: { tint: 0xa9bfbf, reflect: 0.45, clarity: 0.55, frame: 0xc3c8c9, pane: { w: 1.6, h: 4.2 }, behind: "blinds" } },
      { where: "curved and folded corners at the ends of the glass walls (the white fascia wraps them)", spec: { pane: { w: 0.8, h: 2.1 } } },
    ],
  },

  // ---- Peter B. Lewis Building (Gehry, 2002) -------------------------------------------------------------------------
  w108349160: {
    src: `${C}Peter_B._Lewis_Building_-_window_detail_1.jpg; ${C}Peter_B._Lewis_Building_-_entry.jpg. Brick: big single-pane square windows, some tilted, set almost flush; entry: two storeys of clear glass on a silver grid under the steel. Sizes against the 3.6 m storey`,
    kind: "punched",
    tint: 0x55666e,
    reflect: 0.4,
    clarity: 0.85,
    frame: 0x9da3a6,
    mullion: 0.07,
    pane: { w: 1.5, h: 1.8 },
    window: { w: 1.5, sill: 0.8, head: 2.6, spacing: 2.6 },
    behind: "offices",
    parts: [
      { where: "entry glass under the steel (Bellflower and Ford corner) and the glass slots between the steel waves", spec: { kind: "curtain", tint: 0x4f5f66, reflect: 0.35, clarity: 0.9, frame: 0xb4b9bc, mullion: 0.07, pane: { w: 1.2, h: 3.0 }, behind: "lobby" } },
    ],
  },

  // ---- Museums and Wade Oval ------------------------------------------------------------------------------------------
  // MOCA: the walls are black mirror-finish steel, not glass. Glass is the black ground-floor wall with the WELCOME door
  // (its top edge jagged where the steel meets it) and the narrow pale slots up one side.
  w190818686: {
    src: `${C}Museum_of_Contemporary_Art,_University_Circle,_Cleveland,_OH_(28828551768).jpg; ${C}Photograph_of_exterior_of_Museum_of_Contemporary_Art_Cleveland_by_Stephen_Gill.jpg; Google Maps 360 photo from the plaza. Guess: whether the pale slots are frosted glass or light panels`,
    kind: "storefront",
    tint: 0x15181b,
    reflect: 0.7,
    clarity: 0.6,
    frame: 0x1d1f21,
    mullion: 0.05,
    pane: { w: 2.0, h: 3.6 },
    behind: "lobby",
    parts: [
      { where: "narrow slanted slots up the north-east faces", spec: { kind: "ribbon", tint: 0xd9dcda, reflect: 0.3, clarity: 0.4, pattern: "frosted", pane: { w: 0.6, h: 3.5 }, frame: 0x8c9194 } },
    ],
  },
  w109114109: {
    src: `${C}Cleveland_Museum_of_Art_Breuer_Entrance.jpg; ${C}Cleveland_Museum_of_Art_01.jpg; 3D. 1916 marble front: almost no windows. Atrium (Viñoly, 2013): glass vault on a light grey grid. Guess: base window size, the north entry glass grid`,
    kind: "punched",
    tint: 0x3a4246,
    reflect: 0.3,
    clarity: 0.6,
    frame: 0x3b332b,
    mullion: 0.06,
    pane: { w: 0.6, h: 0.9 },
    window: { w: 1.4, sill: 1.0, head: 3.2, spacing: 5.0 },
    behind: "dark",
    parts: [
      { where: "atrium glass vault and the glass ends of the two side wings", spec: { kind: "curtain", tint: 0x6d8a96, reflect: 0.4, clarity: 0.85, frame: 0x8f9599, mullion: 0.08, pane: { w: 1.5, h: 3.0 }, behind: "lobby" } },
      { where: "Breuer wing entrance (dark glass under the concrete canopy)", spec: { kind: "storefront", tint: 0x262b2e, reflect: 0.45, clarity: 0.85, frame: 0x2a2c2e, pane: { w: 1.8, h: 3.0 }, behind: "lobby" } },
    ],
  },
  r1548581: {
    src: `${C}Exterior_of_the_Cleveland_Museum_of_Natural_History_-_Spring_2025.png; architecturalrecord.com/articles/17343. Tall blue-green glass wall under the white concrete wave on the Wade Oval side, thin silver mullions. Guess: frit, transom height, the older tan blocks' windows`,
    kind: "curtain",
    tint: 0x4f7f86,
    reflect: 0.45,
    clarity: 0.8,
    frame: 0xb7bcbe,
    mullion: 0.07,
    pane: { w: 1.5, h: 3.2 },
    behind: "lobby",
    parts: [
      { where: "older tan brick blocks behind (1958-2002)", spec: { kind: "ribbon", tint: 0x3f4a4f, reflect: 0.3, clarity: 0.7, frame: 0x6e6a62, pane: { w: 1.2, h: 1.4 }, behind: "dark" } },
    ],
  },
  r14277162: {
    src: `${C}Cleveland_Botanical_Gardens.jpg; 3D. Glasshouse: faceted clear glass on a white-grey steel grid, pane about 1.2 by 1.8 m against the 2.4 m door. Guess: the halls' window sizes`,
    kind: "curtain",
    tint: 0x9db3b5,
    reflect: 0.3,
    clarity: 0.9,
    frame: 0xd6dadb,
    mullion: 0.06,
    pane: { w: 1.2, h: 1.8 },
    behind: "lobby",
    parts: [
      { where: "brick entrance halls (the black-roofed and white-roofed halls)", spec: { kind: "storefront", tint: 0x3a4549, reflect: 0.3, clarity: 0.85, frame: 0x3b3d3e, mullion: 0.06, pane: { w: 1.5, h: 2.7 } } },
    ],
  },
  w109339732: {
    src: `${C}Cleveland_Institute_of_Music_-_entry.jpg; ${C}Cleveland_Institute_of_Music.JPG; ${C}Cleveland_Institute_of_Music_-_courtyard.jpg. Clear glass in dark bronze frames between white concrete walls, a two-storey glass box over the entry, 1.5 m panes. Sizes against the 2.4 m doors`,
    kind: "storefront",
    tint: 0x3c4a50,
    reflect: 0.3,
    clarity: 0.9,
    frame: 0x33322f,
    mullion: 0.07,
    pane: { w: 1.5, h: 2.5 },
    behind: "lobby",
    parts: [
      { where: "upper-storey glass box and the long two-storey glass wall between the white columns", spec: { kind: "curtain", tint: 0x4d6670, reflect: 0.4, pane: { w: 1.5, h: 2.0 }, behind: "classrooms" } },
    ],
  },
  w978609426: {
    src: "guess (no photo of the glass): small visitor kiosk on Wade Oval, clear storefront glass",
    kind: "storefront", tint: 0x4c5c62, reflect: 0.25, clarity: 0.9, frame: 0x2e3133, mullion: 0.05, pane: { w: 1.5, h: 2.4 }, behind: "lobby",
  },
  r6346803: {
    src: "3D (cream stone halls, round glass carousel hall, Hay mansion). Mansion sash and the carousel glass grid are guesses",
    kind: "punched",
    tint: 0x46535a,
    reflect: 0.2,
    clarity: 0.75,
    frame: 0xe6e2d6,
    mullion: 0.05,
    pane: { w: 0.45, h: 0.6 },
    window: { w: 1.1, sill: 0.9, head: 2.8, spacing: 3.0 },
    behind: "dark",
    parts: [
      { where: "round glass carousel pavilion", spec: { kind: "curtain", tint: 0x7d969c, reflect: 0.35, clarity: 0.85, frame: 0xa9adb0, mullion: 0.08, pane: { w: 1.4, h: 3.0 }, behind: "lobby" } },
    ],
  },

  // ---- Cleveland Institute of Art ----------------------------------------------------------------------------------
  w408883602: {
    src: `${C}Cleveland_Institute_of_Art_Euclid_Ave.jpg. The old Ford assembly plant: big steel factory windows of many small panes between red-painted piers, faintly blue glass. Pane size against the 4.5 m storey; guess: the back walls`,
    kind: "punched",
    tint: 0x3a464e,
    reflect: 0.25,
    clarity: 0.75,
    frame: 0x3b3d3e,
    mullion: 0.04,
    pane: { w: 0.6, h: 0.75 },
    window: { w: 3.6, sill: 0.9, head: 3.9, spacing: 4.4 },
    behind: "classrooms",
  },
  w408883603: {
    src: `${SV("E 116th St at Euclid", "2020s")}: long dark reflective ground-floor glass with hardly visible mullions under white panels, a blue curtain-glass block on the corner, horizontal strip windows above. Guess: pane widths`,
    kind: "storefront",
    tint: 0x2c3438,
    reflect: 0.55,
    clarity: 0.75,
    frame: 0x2a2c2e,
    mullion: 0.03,
    pane: { w: 2.4, h: 3.6 },
    behind: "lobby",
    parts: [
      { where: "upper floors: horizontal strip windows in the white panels", spec: { kind: "ribbon", tint: 0x46596a, reflect: 0.4, pane: { w: 1.8, h: 1.2 }, frame: 0x3a3d40, behind: "classrooms" } },
      { where: "blue curtain-glass block at the corner", spec: { kind: "curtain", tint: 0x3d5f8a, reflect: 0.55, pane: { w: 1.5, h: 4.0 }, frame: 0x8f9599 } },
    ],
  },
  w408883604: {
    src: "guess: the CIA theatre wing, mostly blank, glass only at the lobby",
    kind: "storefront", tint: 0x2f3638, reflect: 0.4, clarity: 0.8, frame: 0x2a2c2e, mullion: 0.05, pane: { w: 1.8, h: 3.0 }, behind: "lobby",
  },

  // ---- Law, Mandel, Dively, Allen ----------------------------------------------------------------------------------------
  w108349143: {
    src: `${C}Case_law_south.jpg; 3D. Dark glass in dark bronze frames between upright brick piers; the low link with both doors is all glass. Guess: transom heights`,
    kind: "punched",
    tint: 0x3a464b,
    reflect: 0.4,
    clarity: 0.75,
    frame: 0x3b332b,
    mullion: 0.08,
    pane: { w: 1.5, h: 1.6 },
    window: { w: 1.6, sill: 0.6, head: 3.0, spacing: 2.4 },
    behind: "blinds",
    parts: [
      { where: "the low glass link between the two halls (both doors)", spec: { kind: "curtain", pane: { w: 1.5, h: 2.8 }, behind: "lobby" } },
    ],
  },
  w108349153: {
    src: `${C}Mandel_School_of_Applied_Social_Sciences_building.jpg; 3D. Brick body with punched dark windows; angled glass corner and stair tower in blue-green glass on silver frames, transoms every 1.2 m; clear entry glass under a flat canopy. Sizes against the 3.6 m storey`,
    kind: "punched",
    tint: 0x4c5c62,
    reflect: 0.3,
    clarity: 0.8,
    frame: 0xd8dad8,
    mullion: 0.07,
    pane: { w: 1.2, h: 1.6 },
    window: { w: 1.2, sill: 0.8, head: 2.6, spacing: 2.6 },
    behind: "offices",
    parts: [
      { where: "angled glass corner and stair tower over the plaza", spec: { kind: "curtain", tint: 0x6c949a, reflect: 0.4, clarity: 0.85, frame: 0xa9adb0, pane: { w: 1.5, h: 1.2 }, behind: "stair" } },
      { where: "entry under the flat canopy", spec: { kind: "storefront", tint: 0x3a474d, clarity: 0.9, frame: 0xa9adb0, pane: { w: 1.5, h: 2.6 }, behind: "lobby" } },
    ],
  },
  w108358035: {
    src: `${SV("Bellflower Rd side lot, looking south-west", "summer")}. Two-storey red brick with pale stone bands: wide window units, a square-gridded middle light between narrow side lights, white frames, dark glass; glazed double doors with sidelights in dark green frames. Sizes against the 2.4 m door. Guess: the half-moon gable windows (3D)`,
    kind: "punched", tint: 0x3f4a50, reflect: 0.25, clarity: 0.75, frame: 0xeeeeea, mullion: 0.05, pane: { w: 0.35, h: 0.35 },
    window: { w: 2.4, sill: 0.9, head: 2.6, spacing: 3.6 }, behind: "offices",
    parts: [
      { where: "entry doors with sidelights and transom", spec: { kind: "storefront", tint: 0x34403f, frame: 0x2f4a3e, mullion: 0.08, pane: { w: 0.9, h: 2.2 }, behind: "lobby" } },
      { where: "half-moon windows high in the end gables", spec: { kind: "arched", pane: { w: 0.3, h: 0.4 } } },
    ],
  },

  w108445641: {
    src: `${C}Allen_Memorial_Medical_Library_Exterior.jpg; ${C}Allen_Memorial_Medical_Library_02-2024.jpg. Tall windows in stone hoods with dark small-pane metal casements and iron balconets; square windows above. Sizes against the 2.6 m door`,
    kind: "punched",
    tint: 0x3d474b,
    reflect: 0.25,
    clarity: 0.7,
    frame: 0x2f3430,
    mullion: 0.04,
    pane: { w: 0.35, h: 0.45 },
    window: { w: 1.6, sill: 0.5, head: 4.2, spacing: 3.6 },
    behind: "dark",
    parts: [{ where: "small square top-floor windows", spec: { window: { w: 1.1, sill: 0.9, head: 2.0, spacing: 3.6 } } }],
  },

  // ---- Mather Quad -------------------------------------------------------------------------------------------------------
  w108358309: {
    src: `${TH} (photo of the south entrance); ${SV("11111 Euclid Ave", "May 2026")}. Red brick halls: white one-over-one sash in pale stone surrounds; the east hall has tall round-arched windows. Between them a three-storey atrium front of clear glass on a white grid (about 1.4 m lights, four bays), a white two-column porch at the door, white fins stepping up above; inside, cream steel trusses under a skylight roof. Sizes against the 3.6 m storey`,
    kind: "punched",
    tint: 0x46535a,
    reflect: 0.2,
    clarity: 0.8,
    frame: 0xeeece4,
    mullion: 0.05,
    pane: { w: 1.0, h: 0.9 },
    window: { w: 1.0, sill: 0.85, head: 2.7, spacing: 2.6 },
    behind: "offices",
    parts: [
      { where: "glass atrium front between the two old halls (on Euclid) and its skylight roof", spec: { kind: "curtain", tint: 0x8fb0bd, reflect: 0.45, clarity: 0.85, frame: 0xf0f0ec, mullion: 0.08, pane: { w: 1.4, h: 1.4 }, behind: "lobby" } },
      { where: "the ballroom hall's tall round-arched windows (ballroom and Room 101)", spec: { kind: "arched", frame: 0xeeece4, pane: { w: 0.6, h: 0.9 }, window: { w: 1.4, sill: 0.9, head: 4.0, spacing: 3.2 } } },
    ],
  },

  w409566395: STAINED(`${C}Church_of_the_Covenant_(Presbyterian)_-_panoramio.jpg; ${C}Another_angle_of_Church_of_the_Covenant_(Euclid_Avenue_Presbyterian_Church).jpg. Rose window over a row of arched windows; the colours seen from inside are guesses`, 0x4a4a6a),
  r18151387: STAINED(`${C}CWRU_Harkness_Chapel_at_night.JPG; 3D. Golden sandstone chapel with pointed windows; the glass colours are guesses`, 0x5a5070),
  w108357457: {
    src: `${SV("service road west of Clark Hall, looking east")}. Red brick with stepped gables and a stone stair: windows split into two or three lights by stone mullions, with a transom, pale frames, dark glass. Leading too fine to see, so leaded stays a guess. The huge arched window is from the 3D`,
    kind: "leaded", tint: 0x46535a, reflect: 0.25, clarity: 0.65, frame: 0xd6d0c2, mullion: 0.08, pane: { w: 0.45, h: 0.6 },
    window: { w: 1.6, sill: 0.9, head: 3.0, spacing: 3.0 }, behind: "classrooms",
    parts: [{ where: "the huge arched window", spec: { kind: "arched", window: { w: 4.0, sill: 1.0, head: 7.0, spacing: 0 } } }],
  },

  r18151390: {
    src: `${SV("11081 Bellflower Rd", "summer")}, through trees: cream walls, white-framed sash. Guess: one-over-one, pane sizes, the round gable window (3D)`,
    kind: "punched", tint: 0x46535a, reflect: 0.2, clarity: 0.8, frame: 0xeeeeea, mullion: 0.05, pane: { w: 0.9, h: 0.8 },
    window: { w: 1.0, sill: 0.85, head: 2.6, spacing: 2.8 }, behind: "offices",
    parts: [{ where: "round window in the cross gable", spec: { kind: "arched", pane: { w: 0.3, h: 0.3 } } }],
  },

  w108357458: {
    src: `${C}Haydn_Hall.jpg; 3D. Red brick Tudor: windows in pale stone surrounds with stone mullions, small casement lights. Guess: muntin count`,
    kind: "punched",
    tint: 0x3f4a50,
    reflect: 0.2,
    clarity: 0.7,
    frame: 0xd6d0c2,
    mullion: 0.08,
    pane: { w: 0.5, h: 0.7 },
    window: { w: 1.6, sill: 0.9, head: 2.8, spacing: 3.2 },
    behind: "offices",
  },
  w108358034: {
    src: `${C}Mather_House,_CWRU.jpg. Paired casements with a transom in pale stone surrounds, white frames, dark glass; small dormers. Sizes against the 3.2 m storey`,
    kind: "punched",
    tint: 0x3d474c,
    reflect: 0.2,
    clarity: 0.75,
    frame: 0xe6e2d8,
    mullion: 0.06,
    pane: { w: 0.5, h: 0.6 },
    window: { w: 1.3, sill: 0.9, head: 2.6, spacing: 3.0 },
    behind: "classrooms",
  },
  r18151393: {
    src: `${SV("1961 Ford Dr, looking south-west", "summer")}. Red brick with pale stone surrounds: paired lights split by a stone mullion, each with a transom, cream frames, dark glass; small basement windows. Sizes against the 4 m storey. Guess: the tower's glass`,
    kind: "punched", tint: 0x2f383d, reflect: 0.12, clarity: 0.55, frame: 0xe2ddd0, mullion: 0.08, pane: { w: 0.5, h: 0.65 },
    window: { w: 2.2, sill: 1.0, head: 3.2, spacing: 3.4 }, behind: "classrooms",
    parts: [{ where: "small windows low in the wall, under the main ones", spec: { window: { w: 1.0, sill: 0.1, head: 0.6, spacing: 3.4 }, behind: "dark" } }],
  },

  w108358037: {
    src: `${SV("service road east of the building, looking west-south-west")}. Red brick with bracketed eaves: tall two-light casements in stone surrounds, dark brown frames; round-arched stone doorway with a glazed wooden door. Sizes against that door. Guess: the studio windows on the far side`,
    kind: "punched", tint: 0x3d474c, reflect: 0.25, clarity: 0.75, frame: 0x3a302a, mullion: 0.06, pane: { w: 0.6, h: 0.9 },
    window: { w: 1.3, sill: 1.0, head: 3.0, spacing: 3.4 }, behind: "classrooms",
    parts: [{ where: "round-arched entry door", spec: { kind: "arched", frame: 0x5a2e22, pane: { w: 0.4, h: 0.5 }, window: { w: 1.6, sill: 0.0, head: 3.0, spacing: 0 }, behind: "lobby" } }],
  },


  // ---- Bellflower, Glidden, Alumni, Admission --------------------------------------------------------------------------
  w109733156: {
    src: `${C}Glidden_House,_University_Circle,_Cleveland,_OH_(28594002187).jpg. French Gothic house: stone-mullioned windows with small upper lights, white frames; the flat brick hotel wing behind has plain one-over-one (guess). Sizes against the 2.4 m door`,
    kind: "punched",
    tint: 0x3f4a50,
    reflect: 0.2,
    clarity: 0.75,
    frame: 0xe6e2d8,
    mullion: 0.06,
    pane: { w: 0.5, h: 0.7 },
    window: { w: 1.4, sill: 0.8, head: 2.8, spacing: 3.0 },
    behind: "dorm",
    parts: [{ where: "brick hotel wing", spec: { pane: { w: 0.9, h: 0.75 }, window: { w: 1.0, sill: 0.8, head: 2.4, spacing: 2.6 } } }],
  },
  w109733154: {
    src: `${C}Linsalata_Alumni_Center,_Case_Western_Reserve_University,_Cleveland,_OH_(28593965807).jpg. Red brick Georgian house with a white columned porch, white six-over-six sash, dormers`,
    kind: "punched", tint: 0x46535a, reflect: 0.2, clarity: 0.8, frame: 0xeeeeea, mullion: 0.05, pane: { w: 0.35, h: 0.45 },
    window: { w: 1.0, sill: 0.8, head: 2.6, spacing: 2.6 }, behind: "offices",
  },
  w109394543: HOUSE(`${C}Bellflower_Hall,_Case_Western_Reserve_University,_Cleveland,_OH_(28593955417).jpg. Queen Anne brick house: white one-over-one sash, gable windows`, 0xeeeeea, { w: 0.85, h: 0.8 }),
  w109394544: HOUSE(`${SV("11311 Bellflower Rd", "summer")}. Red brick Georgian house with dormers and a white columned porch: white small-pane sash`, 0xeeeeea, { w: 0.45, h: 0.55 }),
  w109394545: HOUSE(`${SV("11416 Bellflower Rd", "summer")}: the row is red brick foursquares and clapboard houses with white sash. Guess: which house is which, pane sizes`),
  w109394546: HOUSE(`${SV("11416 Bellflower Rd", "summer")}: as Steiner. Guess`),
  w109394547: HOUSE("Street View on Juniper and Bellflower is all trees. Guess: white sash"),
  w108349158: {
    src: `${SV("Hessler Ct at Bellflower, looking east", "Nov 2020")} (compare sheet 11): buff brick under a wide flat eave; a near-continuous band of tall glass in dark grey frames on the upper storey, big two-light windows below. Sizes against the 2.4 m storey band. Guess: tint`,
    kind: "ribbon", tint: 0x5a737a, reflect: 0.35, clarity: 0.8, frame: 0x4a4f54, mullion: 0.06, pane: { w: 1.1, h: 2.2 },
    window: { w: 3.3, sill: 0.3, head: 2.9, spacing: 3.6 }, behind: "offices",
    parts: [{ where: "ground floor: big two-light windows", spec: { kind: "punched", pane: { w: 1.2, h: 2.4 }, window: { w: 2.4, sill: 0.6, head: 3.0, spacing: 3.6 }, behind: "lobby" } }],
  },
  w108358036: {
    src: `${SV("Hessler Ct, looking south", "Nov 2020")} (compare sheet 12): buff brick Arts and Crafts house, hipped slate roofs, a tall chimney, bay windows; dark brown multi-light casements, dark glass. Not modern brick and not Tudor stucco. Guess: pane count`,
    kind: "punched", tint: 0x3f4a50, reflect: 0.2, clarity: 0.7, frame: 0x4a3a2e, mullion: 0.05, pane: { w: 0.35, h: 0.45 },
    window: { w: 1.2, sill: 0.9, head: 2.6, spacing: 3.0 }, behind: "offices",
  },


  w152411126: {
    src: `${SV("1712 E 115th St")} is all trees; from Bellflower the row is brick and clapboard houses. Guess: white sash`,
    kind: "punched", tint: 0x4a5558, reflect: 0.2, clarity: 0.8, frame: 0xeeeeea, mullion: 0.06, pane: { w: 0.8, h: 0.8 },
    window: { w: 0.9, sill: 0.8, head: 2.4, spacing: 2.6 }, behind: "offices",
  },

  w109733147: {
    src: "3D (Coffee House, stucco house); Street View only has the inside (wood trim, white walls). Guess: small-pane sash",
    kind: "punched", tint: 0x4a5558, reflect: 0.2, clarity: 0.85, frame: 0xeeeeea, mullion: 0.05, pane: { w: 0.45, h: 0.55 },
    window: { w: 1.0, sill: 0.8, head: 2.4, spacing: 2.6 }, behind: "lobby",
  },

  w109766612: {
    src: "3D (L'Albatros, the old carriage house). Guess: small-pane dark wood windows",
    kind: "punched", tint: 0x3f4a50, reflect: 0.2, clarity: 0.85, frame: 0x6b4a2e, mullion: 0.05, pane: { w: 0.45, h: 0.55 },
    window: { w: 1.1, sill: 0.8, head: 2.4, spacing: 2.6 }, behind: "lobby",
  },
  w108349142: {
    src: "universitycircle.org listing photos of the Den by Denny's (the old Silver Spartan diner): a row of storefront windows in chrome frames along the dining car. Sizes against the 2.1 m door",
    kind: "storefront", tint: 0x3c4a50, reflect: 0.3, clarity: 0.9, frame: 0xc8ccce, mullion: 0.06, pane: { w: 1.0, h: 1.1 },
    window: { w: 1.0, sill: 1.0, head: 2.1, spacing: 1.06 }, behind: "lobby",
  },

  // ---- North Residential Village ------------------------------------------------------------------------------------
  w108349139: VILLAGE, // Cutler
  w108349156: VILLAGE, // Storrs
  w108349150: VILLAGE, // Hitchcock
  w108335022: VILLAGE, // Pierce
  w108291897: VILLAGE, // Cutter
  w108291896: VILLAGE, // Smith
  w108291893: VILLAGE, // Taft
  w108291895: VILLAGE, // Taplin
  w108334915: VILLAGE, // Tyler
  w108334916: VILLAGE, // Norton
  w108334917: VILLAGE, // Sherman
  w108334919: VILLAGE, // Raymond
  w108349147: {
    ...VILLAGE,
    src: `${SV("1607 E 115th St, looking west")}, from about 80 m: buff brick tower, windows in pairs between brick piers, dark glass, narrow pale frames. Guess: pane sizes`,
    kind: "punched",
    tint: 0x3e4a50,
    window: { w: 2.4, sill: 0.9, head: 2.2, spacing: 3.6 },
    parts: VILLAGE.parts?.slice(0, 1),
  },

  w463523417: {
    src: "Google Maps place photo (Stephanie Tubbs Jones Residence Hall); 3D. Brick wings with stacked punched windows in dark frames; blue-green curtain-glass lounges at the wing ends; glass ground floor under the columns. Sizes against the 3 m storey",
    kind: "punched",
    tint: 0x55717c,
    reflect: 0.35,
    clarity: 0.75,
    frame: 0x3a3d40,
    mullion: 0.07,
    pane: { w: 1.2, h: 1.5 },
    window: { w: 1.2, sill: 0.8, head: 2.3, spacing: 2.4 },
    behind: "dorm",
    parts: [
      { where: "glass lounges at the wing ends and the corner stair", spec: { kind: "curtain", tint: 0x6a98a3, reflect: 0.4, clarity: 0.85, frame: 0xa9adb0, pane: { w: 1.5, h: 1.5 }, behind: "lobby" } },
      { where: "ground floor under the columns", spec: { kind: "storefront", tint: 0x3a474d, clarity: 0.9, frame: 0xa9adb0, pane: { w: 1.5, h: 3.0 }, behind: "lobby" } },
    ],
  },
  w108334914: {
    src: `${SV("1650 E 115th St", "Sep 2022")}: cream brick with tall white-framed windows in vertical strips. Guess: pane sizes, the dining-room glass`,
    kind: "punched", tint: 0x56676f, reflect: 0.3, clarity: 0.85, frame: 0xe8e8e4, mullion: 0.06, pane: { w: 1.0, h: 1.6 },
    window: { w: 1.0, sill: 0.6, head: 3.0, spacing: 2.0 }, behind: "lobby",
  },
  w108334918: {
    src: `${SV("1650 E 115th St", "Sep 2022")} (same row as Wade Commons). Guess: as Wade Commons`,
    kind: "punched", tint: 0x56676f, reflect: 0.3, clarity: 0.8, frame: 0xe8e8e4, mullion: 0.06, pane: { w: 1.0, h: 1.4 },
    window: { w: 1.0, sill: 0.8, head: 2.6, spacing: 2.4 }, behind: "dorm",
  },
  w108335021: {
    src: "3D (Leutner Commons: white ribbed wall, tall corner glass under a deep cream overhang); Street View from the service road only shows the concrete loading dock. Guess: pane sizes",
    kind: "curtain", tint: 0x5d7f8f, reflect: 0.35, clarity: 0.85, frame: 0xa9adb0, mullion: 0.08, pane: { w: 1.5, h: 2.6 }, behind: "lobby",
  },

  w981086047: {
    src: "guess: open pavilion, a few storefront panes",
    kind: "storefront", tint: 0x4c5c62, reflect: 0.25, clarity: 0.9, frame: 0xa9adb0, mullion: 0.05, pane: { w: 1.5, h: 2.4 }, behind: "lobby",
  },
  w463523483: {
    src: `${SV("Finnegan's Way, looking south", "Sep 2022")}. Red brick under a curved grey metal roof: big punched windows on a silver grid (about four lights by three), pairs above, a low strip near the ground; dark glass; a silver curtain-wall block at the corner. Sizes against the 2 m sill-to-head of the big windows. The east-end glass block is from the 3D`,
    kind: "punched", tint: 0x3e4b52, reflect: 0.35, clarity: 0.7, frame: 0xc4c8c8, mullion: 0.07, pane: { w: 0.9, h: 0.9 },
    window: { w: 3.6, sill: 1.0, head: 3.6, spacing: 6.0 }, behind: "lobby",
    parts: [
      { where: "corner curtain-wall block and the entry", spec: { kind: "curtain", tint: 0x4c5c62, clarity: 0.85, pane: { w: 1.5, h: 2.0 } } },
      { where: "east face (3D): glass block", spec: { kind: "glassblock", tint: 0xc2cdcf, reflect: 0.2, clarity: 0.35, frame: 0xd6dadb, mullion: 0.02, pane: { w: 0.2, h: 0.2 }, pattern: "frosted", behind: "dark" } },
    ],
  },

};
