// What a building's real glass looks like, read from photos and Street View.
// One entry per building id (same ids as campus.ts). Area agents fill
// data/glass-specs-{quad,north,town}.ts; buildings-glass.ts and the interiors
// read the same entry, so a building's glass looks the same from outside and inside.

export type GlassKind =
  | "curtain" // floor-to-floor glass wall on a grid of mullions (Tink, think[box], ISEB, KSL)
  | "ribbon" // long horizontal bands of glass between spandrels
  | "punched" // separate windows in a masonry wall
  | "storefront" // ground-floor shop glass in a light aluminium frame
  | "arched" // round- or pointed-arch windows
  | "leaded" // small panes in lead or wood muntins, stained or clear (chapels, Amasa Stone, Harkness)
  | "glassblock";

export interface GlassSpec {
  /** Where each entry came from: a URL or "Street View, <place>, <month year>". */
  src: string;
  kind: GlassKind;
  /** Glass colour seen from outside in daylight, hex (e.g. 0x5d7f8f blue-green low-e, 0x2f3336 dark grey). */
  tint: number;
  /** 0 = clear and see-through, 1 = mirror. Typical: clear 0.15, low-e 0.35, reflective 0.75. */
  reflect: number;
  /** How see-through it is at night when lit inside, 0..1. Frosted or fritted glass is lower. */
  clarity: number;
  /** Frame and mullion colour, hex (dark bronze 0x3b332b, silver 0xa9adb0, white 0xe8e8e4, black 0x1d1f21, wood 0x6b4a2e). */
  frame: number;
  /** Mullion width as seen, metres (thin storefront 0.05, curtain wall 0.07-0.1, wood sash 0.06). */
  mullion: number;
  /** Pane grid: width and height of one light in metres (muntin spacing). */
  pane: { w: number; h: number };
  /** For punched/arched/leaded: one window's width, sill and head height above its floor (m). */
  window?: { w: number; sill: number; head: number; spacing: number };
  /** Opaque panels between floors (curtain/ribbon), hex, if any. */
  spandrel?: number;
  /** Fritted dots, frosting, or stained-glass colouring. */
  pattern?: "frit" | "frosted" | "stained";
  /** What's usually seen behind it in daytime: blinds half down, open lobby, dark offices... */
  behind?: "lobby" | "blinds" | "offices" | "classrooms" | "dorm" | "dark" | "stair";
  /** Different glass on particular faces or parts, e.g. Tink's curved glass front vs brick back. */
  parts?: { where: string; spec: Partial<Omit<GlassSpec, "parts" | "src">> }[];
}
