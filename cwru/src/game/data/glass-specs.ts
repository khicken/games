// Every building's glass: the three area files (photos and Street View, one entry per building id) merged, and a
// default by building type for those not listed. buildings-glass.ts (outside), glass-openings.ts and the interiors
// (inside) all read glassSpecFor(), so a building's glass is the same seen from either side.
import type { Building } from "../contracts";
import type { GlassSpec } from "../glass-spec";
import { GLASS_NORTH } from "./glass-specs-north";
import { GLASS_QUAD } from "./glass-specs-quad";
import { GLASS_TOWN } from "./glass-specs-town";

/** The renderer's reference entries (glass agent), used until an area file lists the building. */
export const GLASS_REF: Record<string, GlassSpec> = {
  // Tinkham Veale University Center (2014): floor-to-roof clear low-e glass on slim silver-grey aluminium mullions,
  // one transom, the open hall behind; the west wall is a ventilated double skin with roller shades.
  r13244243: {
    src: "perkinswill.com/project/tinkham-veale-university-center; architectmagazine.com/project-gallery/tinkham-veale-university-center; archpaper.com/2014/04/tinkham-veale-university-center",
    kind: "curtain", tint: 0x6f8a8c, reflect: 0.35, clarity: 0.92, frame: 0xb4b9bb, mullion: 0.08,
    pane: { w: 1.52, h: 2.9 }, behind: "lobby",
    parts: [{ where: "west face: double skin, roller shades", spec: { tint: 0x66868a, reflect: 0.5, clarity: 0.8, behind: "blinds" } }],
  },
};

/** The listed buildings, by id. An id in two area files keeps the quad's, then north's entry; any of them beats GLASS_REF. */
export const GLASS_SPECS: Record<string, GlassSpec> = { ...GLASS_REF, ...GLASS_TOWN, ...GLASS_NORTH, ...GLASS_QUAD };

export type GlassDefault =
  | "house" | "brick" | "gothic" | "georgian" | "midcentury" | "modern" | "curtain" | "concrete" | "hospital"
  | "dorm" | "church" | "storefront" | "warehouse" | "garage";

const D = "default by building type (no photo)";
/** Typical glass of each kind of building in and around University Circle. */
export const GLASS_DEFAULTS: Record<GlassDefault, GlassSpec> = {
  // wood double-hung sash, two over two, white or cream trim
  house: { src: D, kind: "punched", tint: 0x4a5558, reflect: 0.2, clarity: 0.8, frame: 0xe8e4da, mullion: 0.06, pane: { w: 0.4, h: 0.7 }, window: { w: 0.9, sill: 0.8, head: 2.3, spacing: 2.4 }, behind: "dorm" },
  // early 1900s brick academic: tall painted sash in a stone surround, clear glass
  brick: { src: D, kind: "punched", tint: 0x45525a, reflect: 0.2, clarity: 0.8, frame: 0xdcd6c8, mullion: 0.06, pane: { w: 0.5, h: 0.75 }, window: { w: 1.2, sill: 0.85, head: 2.9, spacing: 2.8 }, behind: "classrooms" },
  // collegiate gothic stone: leaded casements, clear quarries, pointed or flat heads
  gothic: { src: D, kind: "leaded", tint: 0x4d5a5c, reflect: 0.25, clarity: 0.65, frame: 0x3a3a36, mullion: 0.03, pane: { w: 0.25, h: 0.35 }, window: { w: 1.1, sill: 0.9, head: 3.0, spacing: 2.6 }, behind: "classrooms" },
  // Georgian: white multi-pane sash, six over six
  georgian: { src: D, kind: "punched", tint: 0x46535a, reflect: 0.2, clarity: 0.8, frame: 0xeeeeea, mullion: 0.05, pane: { w: 0.35, h: 0.45 }, window: { w: 1.1, sill: 0.85, head: 2.7, spacing: 2.7 }, behind: "offices" },
  // 1950s-60s brick and stone: aluminium strip windows, light grey frames
  midcentury: { src: D, kind: "ribbon", tint: 0x52606a, reflect: 0.3, clarity: 0.75, frame: 0xa9adb0, mullion: 0.06, pane: { w: 1.2, h: 1.5 }, window: { w: 1.5, sill: 0.9, head: 2.4, spacing: 1.6 }, spandrel: 0x8c8c86, behind: "blinds" },
  // recent masonry or panel: low-e blue-green in dark bronze or black frames
  modern: { src: D, kind: "ribbon", tint: 0x5d7f8f, reflect: 0.35, clarity: 0.8, frame: 0x2e3133, mullion: 0.08, pane: { w: 1.5, h: 2.0 }, window: { w: 1.6, sill: 0.75, head: 2.7, spacing: 1.7 }, behind: "offices" },
  // floor-to-floor glass wall
  curtain: { src: D, kind: "curtain", tint: 0x5d7f8f, reflect: 0.4, clarity: 0.85, frame: 0x8f9599, mullion: 0.08, pane: { w: 1.5, h: 3.9 }, spandrel: 0x3f4a50, behind: "offices" },
  // poured or precast concrete: deep-set dark glass
  concrete: { src: D, kind: "punched", tint: 0x3a4246, reflect: 0.3, clarity: 0.75, frame: 0x55595b, mullion: 0.07, pane: { w: 1.2, h: 1.6 }, window: { w: 1.4, sill: 0.8, head: 2.6, spacing: 2.0 }, behind: "offices" },
  // hospital and clinic slabs: long tinted ribbons, blinds
  hospital: { src: D, kind: "ribbon", tint: 0x51646c, reflect: 0.45, clarity: 0.7, frame: 0x9da2a5, mullion: 0.07, pane: { w: 1.5, h: 1.6 }, window: { w: 1.5, sill: 0.8, head: 2.5, spacing: 1.55 }, spandrel: 0xb8b4aa, behind: "blinds" },
  // residence halls: paired aluminium sliders, curtains or blinds
  dorm: { src: D, kind: "punched", tint: 0x4a585e, reflect: 0.25, clarity: 0.75, frame: 0xb4b6b4, mullion: 0.06, pane: { w: 0.6, h: 1.4 }, window: { w: 1.2, sill: 0.9, head: 2.3, spacing: 3.6 }, behind: "dorm" },
  // churches: leaded stained glass in pointed arches
  church: { src: D, kind: "leaded", tint: 0x5a4a62, reflect: 0.15, clarity: 0.35, frame: 0x2f2d2a, mullion: 0.03, pane: { w: 0.2, h: 0.3 }, window: { w: 1.4, sill: 1.6, head: 5.5, spacing: 3.5 }, pattern: "stained", behind: "dark" },
  // shops and cafes: clear storefront in a thin silver frame
  storefront: { src: D, kind: "storefront", tint: 0x4c5c62, reflect: 0.25, clarity: 0.9, frame: 0xa9adb0, mullion: 0.05, pane: { w: 1.8, h: 2.6 }, window: { w: 1.8, sill: 0.4, head: 3.0, spacing: 1.9 }, behind: "lobby" },
  // brick warehouses and shops: big steel-framed industrial lights
  warehouse: { src: D, kind: "punched", tint: 0x4b5658, reflect: 0.2, clarity: 0.6, frame: 0x3b3d3e, mullion: 0.04, pane: { w: 0.35, h: 0.45 }, window: { w: 1.8, sill: 1.0, head: 3.4, spacing: 3.2 }, behind: "dark" },
  // parking garages: open, the few panes are stair towers
  garage: { src: D, kind: "punched", tint: 0x3c4448, reflect: 0.3, clarity: 0.6, frame: 0x6d7173, mullion: 0.06, pane: { w: 1.2, h: 1.5 }, window: { w: 1.2, sill: 0.9, head: 2.4, spacing: 4 }, behind: "stair" },
};

const HOSPITAL = /hospital|clinic|medical|health|\buh\b|cancer|rainbow|lerner|wearn|wolstein|biomedical|pavilion|research tower/i;
const SHOP = /cafe|coffee|restaurant|grill|pizza|bar\b|deli|market|store|shop|bank|salon|pharmacy|cvs|kitchen|bakery|barber/i;

/** Which default a building takes when it has no entry of its own. */
export function glassDefault(b: Building): GlassDefault {
  const n = b.name ?? "";
  if (b.kind === "church" || /church|chapel|temple|cathedral/i.test(n)) return "church";
  if (b.kind === "garage" || /garage|parking/i.test(n)) return "garage";
  if (HOSPITAL.test(n)) return "hospital";
  if (SHOP.test(n) || b.features?.includes("storefront")) return "storefront";
  switch (b.style) {
    case "gothic": case "stone": case "limestone": case "greystone": return "gothic";
    case "georgian": return "georgian";
    case "midcentury": case "buff": case "modbrick": return "midcentury";
    case "glass": return "curtain";
    case "modern": case "ribbed": return "modern";
    case "concrete": case "precast": case "punched": return "concrete";
    case "warehouse": return "warehouse";
  }
  switch (b.kind) {
    case "house": return "house";
    case "dorm": return "dorm";
    case "glass": return "curtain";
    case "modern": return "modern";
    case "stone": return "gothic";
    default: return b.roof && b.roof !== "flat" && b.height < 11 ? "house" : "brick";
  }
}

/** The building's glass: its own entry, else its type's default. */
export function glassSpecFor(b: Building): GlassSpec {
  return GLASS_SPECS[b.id] ?? GLASS_DEFAULTS[glassDefault(b)];
}
