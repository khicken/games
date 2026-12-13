// Glass specs for the quad buildings, from photos and Street View (one entry per building id, as campus.ts).
// See ../glass-spec.ts for the fields; data/glass-specs.ts merges this with the other areas and the defaults.
// Sizes are measured against storey height or doors in the photos, and match the hand-built windows in
// landmarks-quad-*.ts. "SV" is Google Street View: quad walks November 2017 (unchanged since, except Susi), Adelbert
// Road and MLK Drive May 2026. Anything not seen in a photo says "guess" in its src.
// Not here: Thwing Center and Tinkham Veale are in north's note (memory/cwru-buildings-north.md). Severance's glass is here (place owns its shape).
import type { GlassSpec } from "../glass-spec";

export const GLASS_QUAD: Record<string, GlassSpec> = {
  // Strosacker Auditorium: a nearly windowless brick box, strip windows in its wing, a stainless vestibule on the quad
  w108526427: {
    src: "clerestoration.com project photos; Commons 28593864547 (2016); SV 41.50317,-81.60767 (2017). Vestibule 6.2 x 2.5 m against its doors",
    kind: "ribbon", tint: 0x4c5c62, reflect: 0.3, clarity: 0.85, frame: 0xc8cdc9, mullion: 0.06,
    pane: { w: 1.25, h: 1.6 }, behind: "classrooms",
    parts: [
      // the main block is blank brick; its strip windows are in the three-storey wing toward Rockefeller
      { where: "ground floor: glass and stainless vestibule on the quad", spec: { kind: "storefront", reflect: 0.25, clarity: 0.9, frame: 0xb9bdbf, mullion: 0.05, pane: { w: 0.9, h: 2.5 }, behind: "lobby" } },
    ],
  },
  // Nord Hall: square dark windows in red brick, maroon frames in the buff ground storey
  w108445963: {
    src: "SV 41.50249,-81.60749 (quad, 2017) and 41.50229,-81.60853 (MLK, May 2026); upper windows 1.45 x 1.8 m every 2.58 m against the storey; court side toward Sears guess",
    kind: "punched", tint: 0x3a4448, reflect: 0.3, clarity: 0.7, frame: 0x2c3335, mullion: 0.07,
    pane: { w: 1.45, h: 1.8 }, window: { w: 1.45, sill: 0.9, head: 2.7, spacing: 2.58 }, behind: "classrooms",
    parts: [
      { where: "buff ground storey (quad and Olin side)", spec: { frame: 0x7d2b27, mullion: 0.12, pane: { w: 1.25, h: 1.9 }, window: { w: 5, sill: 0.95, head: 2.85, spacing: 7 } } },
      { where: "quad gabled vestibule and the MLK stair-tower door: lettered glass", spec: { kind: "storefront", tint: 0x4c5c62, reflect: 0.25, clarity: 0.9, frame: 0xeceeea, mullion: 0.08, pane: { w: 0.74, h: 2.3 }, behind: "lobby" } },
      { where: "third-floor ribbon wrapping the Olin corner", spec: { kind: "ribbon", frame: 0xd9d6cb, pane: { w: 0.62, h: 2.35 } } },
      { where: "tall curved atrium window on the balcony (Einstein Bros.)", spec: { kind: "curtain", tint: 0x4c5c62, reflect: 0.3, clarity: 0.9, frame: 0xeceeea, pane: { w: 1.2, h: 2.4 }, behind: "lobby" } },
      { where: "MLK stair lantern with glass pyramid roof", spec: { kind: "curtain", frame: 0xc9ccc9, pane: { w: 0.8, h: 1.0 }, behind: "stair" } },
    ],
  },
  // Susi building (opened October 2026): bronze-framed blue-grey glass boxes with tapering fins
  w1563671790: {
    src: "news5cleveland.com opening photo; case.edu/susi-building photo and architect's elevations and rendering (fins champagne bronze, frames dark bronze); SV MLK May 2026. Bays 1.6 m from the fin rhythm against the 4 m storeys",
    kind: "curtain", tint: 0x5a6e78, reflect: 0.4, clarity: 0.85, frame: 0x3b332b, mullion: 0.1,
    pane: { w: 1.6, h: 4 }, spandrel: 0x3b332b, behind: "offices",
    parts: [
      { where: "glass ground floor under the pale band, and the two bronze door pairs", spec: { kind: "storefront", reflect: 0.3, clarity: 0.9, pane: { w: 1.6, h: 3.2 }, behind: "lobby" } },
      { where: "tall pale block at the Wickenden end: one wide bronze window box", spec: { kind: "punched", window: { w: 6, sill: 0.6, head: 3.4, spacing: 8 } } },
      { where: "terrace balustrade over the entrance", spec: { kind: "storefront", tint: 0x8fa3a8, reflect: 0.2, clarity: 0.95, frame: 0x3b332b, pane: { w: 1.5, h: 1.1 } } },
    ],
  },
  // Adelbert Hall: Victorian sash in sandstone
  r16162840: {
    src: "photos cph/ad1-4 (Commons and case.edu), SV quad 2017; one-over-one sash, size against the 4.2 m storeys; the Adelbert Road back is less sure",
    kind: "punched", tint: 0x45525a, reflect: 0.2, clarity: 0.75, frame: 0xe6e2d8, mullion: 0.07,
    pane: { w: 1.1, h: 1.2 }, window: { w: 1.1, sill: 0.9, head: 3.3, spacing: 2.6 }, behind: "offices",
    parts: [{ where: "tall three-light windows over the porch and in the tower", spec: { pane: { w: 0.7, h: 1.5 }, window: { w: 2.4, sill: 0.8, head: 3.8, spacing: 3 } } }],
  },
  // Amasa Stone Chapel: stained glass in pointed tracery
  w108445644: {
    src: "photos cph/am1-3 (Commons, case.edu), SV quad 2017; big front window against the tower door; window sizes rough",
    kind: "leaded", tint: 0x5a4a62, reflect: 0.15, clarity: 0.3, frame: 0x2f2d2a, mullion: 0.03,
    pane: { w: 0.2, h: 0.3 }, window: { w: 1.6, sill: 2.2, head: 6.5, spacing: 4.2 }, pattern: "stained", behind: "dark",
    parts: [{ where: "big pointed window over the front", spec: { window: { w: 4.5, sill: 3, head: 11, spacing: 4.5 } } }],
  },
  // A. W. Smith: wide ribbon windows over a pale stone base
  w108526428: {
    src: "SV quad 2017 (aws); windows 4.5 x 1.65 m every 5.2 m against the 3.7 m storey, three lights over two",
    kind: "ribbon", tint: 0x4f5c63, reflect: 0.3, clarity: 0.75, frame: 0xdfdcd3, mullion: 0.06,
    pane: { w: 1.5, h: 0.82 }, window: { w: 4.5, sill: 1.2, head: 2.85, spacing: 5.2 }, behind: "blinds",
    parts: [{ where: "two thin slot windows over the quad door", spec: { kind: "punched", window: { w: 0.5, sill: 0.3, head: 3.4, spacing: 2 } } }],
  },
  // Wickenden: ribbon windows in orange-brown brick, a glass entrance under a flat canopy
  w108445968: {
    src: "SV quad 2017 (wic); windows 2.5 x 1.7 m every 3.1 m against the 4.2 m storey",
    kind: "ribbon", tint: 0x4f5c63, reflect: 0.3, clarity: 0.75, frame: 0xd4d0c6, mullion: 0.06,
    pane: { w: 1.25, h: 1.7 }, window: { w: 2.5, sill: 1.3, head: 3, spacing: 3.1 }, behind: "classrooms",
    parts: [{ where: "entrance glass, about 10 m wide under the canopy", spec: { kind: "storefront", tint: 0x4c5c62, reflect: 0.25, clarity: 0.9, frame: 0xa9adb0, mullion: 0.05, pane: { w: 1.1, h: 3 }, behind: "lobby" } }],
  },
  // Sears Library Building: narrow bays between pale piers, glass lobby in a square stone portal
  w108445966: {
    src: "SV quad 2017 (sea); pairs 2.6 x 1.75 m every 4.2 m against the 4.15 m storey",
    kind: "punched", tint: 0x3a4348, reflect: 0.2, clarity: 0.75, frame: 0xe6e4de, mullion: 0.06,
    pane: { w: 1.3, h: 1.75 }, window: { w: 2.6, sill: 1.7, head: 3.45, spacing: 4.2 }, spandrel: 0xcdc5b4, behind: "offices",
    parts: [{ where: "glass lobby in the stone portal, up five steps", spec: { kind: "storefront", tint: 0x4c5c62, reflect: 0.25, clarity: 0.9, frame: 0xb9b5aa, mullion: 0.05, pane: { w: 1.7, h: 3.5 }, behind: "lobby" } }],
  },
  // White Building: dark-framed windows in pale strips between brick piers
  w108481337: {
    src: "SV quad 2017 (whi); windows 1.35 x 1.7 m every 2.95 m against the 4.05 m storey",
    kind: "punched", tint: 0x3f4a50, reflect: 0.3, clarity: 0.7, frame: 0x4a443f, mullion: 0.06,
    pane: { w: 1.35, h: 1.7 }, window: { w: 1.35, sill: 1.2, head: 2.9, spacing: 2.95 }, spandrel: 0xd6cab6, behind: "classrooms",
  },
  // Clapp Hall: tall pale-framed pairs in tan brick
  w108535177: {
    src: "SV Adelbert Rd May 2026 (cla); pairs 2.1 x 2.4 m every 3.9 m against the 4.2 m storey",
    kind: "punched", tint: 0x4a575e, reflect: 0.3, clarity: 0.75, frame: 0xc8d0d2, mullion: 0.06,
    pane: { w: 1.05, h: 1.2 }, window: { w: 2.1, sill: 1.4, head: 3.8, spacing: 3.9 }, behind: "classrooms",
    parts: [{ where: "old sandstone bay next to Hovorka: four-light wood windows", spec: { frame: 0x6a5a44, pane: { w: 0.5, h: 0.9 } } }],
  },
  // Schmitt Auditorium: blank tan brick; only the door glass
  w108535175: {
    src: "SV quad 2017 (sch): no windows on the seen walls; door glass size guess",
    kind: "storefront", tint: 0x3f4a50, reflect: 0.25, clarity: 0.8, frame: 0xa9adb0, mullion: 0.05,
    pane: { w: 0.9, h: 2.2 }, window: { w: 1.8, sill: 0, head: 2.2, spacing: 12 }, behind: "lobby",
  },
  // Millis Science Center: groups of three in pale grey stone
  r13260119: {
    src: "SV quad 2017 (mil); threes 4 x 1.9 m every 5.6 m against the 4.2 m storey",
    kind: "ribbon", tint: 0x4a575e, reflect: 0.3, clarity: 0.75, frame: 0x7f868a, mullion: 0.06,
    pane: { w: 1.33, h: 0.95 }, window: { w: 4, sill: 1.5, head: 3.4, spacing: 5.6 }, behind: "classrooms",
  },
  // Morley Chemical Laboratory: white sash in limestone surrounds, dark brick
  w108526424: {
    src: "SV quad 2017 (mor); pairs 1.9 x 2.3 m every 3.4 m against the 4.3 m storey; layout on the hidden sides guess",
    kind: "punched", tint: 0x45525a, reflect: 0.2, clarity: 0.75, frame: 0xe9e3d3, mullion: 0.06,
    pane: { w: 0.95, h: 1.15 }, window: { w: 1.9, sill: 1.6, head: 3.9, spacing: 3.4 }, behind: "classrooms",
  },
  // Crawford Hall: the white precast tower, dark glass in threes between broad piers
  w108445643: {
    src: "SV quad 2017 (cra, g4/cr); threes 3.9 x 1.9 m every 6.1 m against the 3.35 m storey",
    kind: "punched", tint: 0x3a4246, reflect: 0.4, clarity: 0.7, frame: 0xf1efe9, mullion: 0.07,
    pane: { w: 1.3, h: 1.9 }, window: { w: 3.9, sill: 1.15, head: 3.05, spacing: 6.1 }, behind: "offices",
    parts: [{ where: "dark glass ground floor and entrance", spec: { kind: "storefront", tint: 0x2f3336, reflect: 0.45, frame: 0x4b4f52, mullion: 0.05, pane: { w: 1.5, h: 2.9 }, behind: "lobby" } }],
  },
  // Eldred Hall: sandstone theatre, dark glass lobby under a steep red roof
  w108526422: {
    src: "SV quad 2017 (eld, g4/el): lobby glass against its doors; the sandstone block's windows: casements, frame colour guess",
    kind: "punched", tint: 0x45525a, reflect: 0.2, clarity: 0.65, frame: 0xe6e2d8, mullion: 0.06,
    pane: { w: 0.5, h: 0.7 }, window: { w: 1.2, sill: 0.9, head: 2.9, spacing: 2.8 }, behind: "classrooms",
    parts: [{ where: "theatre lobby along the quad walk, and the gable triangles", spec: { kind: "storefront", tint: 0x2a2d30, reflect: 0.5, clarity: 0.45, frame: 0x2f2b2c, mullion: 0.08, pane: { w: 1.2, h: 2.3 }, behind: "lobby" } }],
  },
  // Kent Hale Smith: blue-green glass corners in dark banded granite
  r20976252: {
    src: "SV lane 2017 (khs); pairs 3 x 1.9 m every 4.4 m against the 4.1 m storey; layout on the far sides guess",
    kind: "punched", tint: 0x3f6f6c, reflect: 0.45, clarity: 0.6, frame: 0x3f7d78, mullion: 0.07,
    pane: { w: 1.5, h: 1.9 }, window: { w: 3, sill: 1.5, head: 3.4, spacing: 4.4 }, behind: "blinds",
    parts: [{ where: "glass corners, full height", spec: { kind: "curtain", pane: { w: 1.2, h: 4.1 }, spandrel: 0x4f6f6c } }],
  },
  // Rockefeller: white sash in red brick, arched balcony window over the stone door
  w108526425: {
    src: "SV quad 2017 (roc, g4/ro); two-over-two white sash about 1.2 x 2.2 m against the door",
    kind: "punched", tint: 0x45525a, reflect: 0.2, clarity: 0.75, frame: 0xece7da, mullion: 0.06,
    pane: { w: 0.6, h: 1.1 }, window: { w: 1.2, sill: 0.9, head: 3.1, spacing: 2.6 }, behind: "offices",
    parts: [{ where: "arched balcony window over the stone door", spec: { kind: "arched", window: { w: 2.2, sill: 0.3, head: 3.8, spacing: 2.2 } } }],
  },
  // Tomlinson Hall: stone, tall many-paned centre window over bronze doors
  w108445645: {
    src: "SV quad 2017 (tom): tall centre window 4 x 5 panes against the doors; side windows guess",
    kind: "punched", tint: 0x45525a, reflect: 0.25, clarity: 0.7, frame: 0xcfc7b4, mullion: 0.05,
    pane: { w: 0.6, h: 0.8 }, window: { w: 1.4, sill: 0.9, head: 2.9, spacing: 3 }, behind: "lobby",
    parts: [{ where: "tall centre window over the doors", spec: { window: { w: 2.6, sill: 3.6, head: 8, spacing: 2.6 } } }],
  },
  // Adelbert Gym (DiSanto Arena works): brick, a big arched window in each gable
  r20976251: {
    src: "SV Adelbert Rd May 2026 (gym); arched gable window size guess; new entry tower under construction (no glass yet)",
    kind: "arched", tint: 0x45525a, reflect: 0.2, clarity: 0.6, frame: 0xe6e2d8, mullion: 0.05,
    pane: { w: 0.5, h: 0.6 }, window: { w: 4, sill: 3, head: 7.5, spacing: 12 }, behind: "dark",
  },
  // DeGrace Hall: rough sandstone with battlements; amber leaded glass inside (door)
  w108535173: {
    src: "SV indoor photo sphere May 2014 (amber leaded glass in an arched wood door); outside windows guess",
    kind: "leaded", tint: 0x4d5a5c, reflect: 0.2, clarity: 0.65, frame: 0x6b4a2e, mullion: 0.04,
    pane: { w: 0.25, h: 0.3 }, window: { w: 1.1, sill: 0.9, head: 2.9, spacing: 2.6 }, behind: "classrooms",
  },
  // Glennan and Olin: tan and grey precast towers with small deep windows
  w108481331: {
    src: "guess: SV quad 2017 shows only part through trees (small square dark windows in tan precast)",
    kind: "punched", tint: 0x3a4246, reflect: 0.3, clarity: 0.7, frame: 0x55595b, mullion: 0.07,
    pane: { w: 1.1, h: 1.4 }, window: { w: 1.1, sill: 1, head: 2.4, spacing: 2.4 }, behind: "offices",
  },
  r20976248: {
    src: "SV quad 2017 (g4/ol2), partial: small square windows in grey precast and a tall dark glass strip; sizes guess",
    kind: "punched", tint: 0x3a4246, reflect: 0.3, clarity: 0.7, frame: 0x55595b, mullion: 0.07,
    pane: { w: 1.1, h: 1.4 }, window: { w: 1.1, sill: 1, head: 2.4, spacing: 2.4 }, behind: "offices",
    parts: [{ where: "tall stair strip window", spec: { kind: "ribbon", tint: 0x3b4044, reflect: 0.4, pane: { w: 1.2, h: 1.5 }, behind: "stair" } }],
  },
  // Bingham: big white many-paned industrial sash
  w108526423: {
    src: "SV quad 2017 (bi1-3); 4 x 4 lights, 2.9 x 2.8 m every 4 m against the 4.5 m storey",
    kind: "punched", tint: 0x45525a, reflect: 0.2, clarity: 0.75, frame: 0xefeee9, mullion: 0.05,
    pane: { w: 0.72, h: 0.7 }, window: { w: 2.9, sill: 1.7, head: 4.5, spacing: 4 }, behind: "classrooms",
  },
  // Hovorka Atrium: clear glass in a white steel grid, floor to roof
  w108535176: {
    src: "SV Adelbert Rd May 2026 (ho1, ho2) and indoor 2014; grid about 1.5 x 1.7 m against the doors",
    kind: "curtain", tint: 0x6a8a92, reflect: 0.3, clarity: 0.9, frame: 0xe9ece9, mullion: 0.09,
    pane: { w: 1.5, h: 1.7 }, behind: "lobby",
  },
  // Veale Center: white-framed 3x3 grid windows in brick; MLK side concrete with blue-green clerestory
  w108481330: {
    src: "Commons photo of the Veale entrance (cph/ve); SV MLK May 2026 (ml, ml2-4); court windows 3.4 m wide every 4.4 m; arena side windows guess",
    kind: "punched", tint: 0x4c5c62, reflect: 0.25, clarity: 0.85, frame: 0xf2f2ee, mullion: 0.07,
    pane: { w: 1.13, h: 0.93 }, window: { w: 3.4, sill: 1.2, head: 4, spacing: 4.4 }, behind: "lobby",
    parts: [
      { where: "west face (MLK): concrete wall, high blue-green clerestory and ribbon windows", spec: { kind: "ribbon", tint: 0x5d8f8a, reflect: 0.4, clarity: 0.6, frame: 0x8fb7b4, pane: { w: 1.3, h: 1.05 }, behind: "dark" } },
      { where: "white glass corner box on MLK", spec: { kind: "curtain", frame: 0xf2f2ee, pane: { w: 1.5, h: 2 } } },
      { where: "arena high windows (guess)", spec: { kind: "ribbon", pane: { w: 1, h: 1.2 }, behind: "dark" } },
    ],
  },
  // Veale Natatorium: the pool wing; blank brick to MLK
  w1389656150: {
    src: "SV MLK May 2026 (ml): blank brick pool wall; any high windows are a guess",
    kind: "ribbon", tint: 0x5d8f8a, reflect: 0.4, clarity: 0.6, frame: 0xf2f2ee, mullion: 0.07,
    pane: { w: 1.3, h: 1.2 }, window: { w: 2.6, sill: 5, head: 6.2, spacing: 8 }, behind: "dark",
  },
  // Kelvin Smith Library: clear glass in dark grids behind the curved colonnade
  w108400840: {
    src: "SV photo sphere May 2014 (ksl, ks2); two-storey grid windows between the columns, about 3 x 6 m against the doors; upper row 2.4 x 1.6 m",
    kind: "curtain", tint: 0x4a5a62, reflect: 0.35, clarity: 0.85, frame: 0x3d4650, mullion: 0.07,
    pane: { w: 0.75, h: 1 }, window: { w: 3, sill: 0.3, head: 6.3, spacing: 4.4 }, spandrel: 0x3d4650, behind: "classrooms",
    parts: [{ where: "top floor over the cornice: punched windows", spec: { kind: "punched", pane: { w: 0.8, h: 1.6 }, window: { w: 2.4, sill: 0.9, head: 2.5, spacing: 4.4 } } }],
  },
  // Sears think[box] (Richey Mixon building): converted warehouse, tall dark glass strips between pale piers
  r13212834: {
    src: "north, from the outside photo at case.edu/thinkbox/about (BOARD 2026-12-13): strips about 1.1 m wide, sill 0.3, head 4.2 on a 4.5 m storey, 4.6 m bays, dark blue-grey glass; pane height and frame colour guess",
    kind: "punched", tint: 0x3a4650, reflect: 0.35, clarity: 0.7, frame: 0x3b3d3e, mullion: 0.06,
    pane: { w: 1.1, h: 1.3 }, window: { w: 1.1, sill: 0.3, head: 4.2, spacing: 4.6 }, behind: "classrooms",
    parts: [
      { where: "ground floor: small square windows (case.edu/thinkbox/about via north; size guess)", spec: { pane: { w: 0.9, h: 0.9 }, window: { w: 0.9, sill: 1.2, head: 2.1, spacing: 4.6 } } },
      { where: "stair addition: deep blue reflective glass on diagonal silver mullions (case.edu/thinkbox/about via north; the diagonals are not in GlassSpec)", spec: { kind: "curtain", tint: 0x2f5a86, reflect: 0.6, clarity: 0.6, frame: 0xa9adb0, mullion: 0.08, pane: { w: 1.5, h: 1.5 }, behind: "stair" } },
    ],
  },
  // Severance Music Center (place owns the building; glass is ours): tall many-paned windows in limestone
  w108400841: {
    src: "SV Euclid May 2026 and East Blvd Nov 2017 (gs/sev, g4/sv2): tall dark-framed small-pane windows, multi-pane doors on the terrace; sizes against the doors, rotunda and back guess",
    kind: "punched", tint: 0x3f494e, reflect: 0.25, clarity: 0.6, frame: 0x3a3d38, mullion: 0.05,
    pane: { w: 0.45, h: 0.6 }, window: { w: 1.8, sill: 1, head: 5.5, spacing: 4.5 }, behind: "lobby",
    parts: [{ where: "ground floor (terrace level): multi-pane doors and windows", spec: { pane: { w: 0.4, h: 0.5 }, window: { w: 1.6, sill: 0, head: 2.8, spacing: 2.4 } } }],
  },
  // Veale Center Parking Garage: brick walls to Adelbert Road, open decks; glass only at the stairs
  w108481333: {
    src: "SV Adelbert Rd May 2026 (g4/vg): brick walls, no glazing seen; stair glass guess",
    kind: "punched", tint: 0x3c4448, reflect: 0.3, clarity: 0.6, frame: 0x6d7173, mullion: 0.06,
    pane: { w: 1.2, h: 1.5 }, window: { w: 1.2, sill: 0.9, head: 2.4, spacing: 6 }, behind: "stair",
  },
  // One to One Fitness Center: red brick, white-framed grid windows below, a row of small windows above
  w108535061: {
    src: "SV quad walk Nov 2017 (g4/oo, oo2): grid windows about 3 x 2.2 m against the doors; upper windows 1.6 x 0.9 m",
    kind: "punched", tint: 0x45525a, reflect: 0.25, clarity: 0.75, frame: 0xe8e8e4, mullion: 0.06,
    pane: { w: 0.75, h: 0.73 }, window: { w: 3, sill: 0.8, head: 3, spacing: 3.6 }, behind: "lobby",
    parts: [{ where: "row of small windows high on the upper storey", spec: { pane: { w: 0.8, h: 0.9 }, window: { w: 1.6, sill: 1.6, head: 2.5, spacing: 2.4 } } }],
  },
};
