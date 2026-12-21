# How buildings are made, and how to add one

## What works
- **A row of data, not a file.** `building-specs.ts` holds one row per real building, keyed by footprint id; `building-from-spec.ts`
  turns any row into geometry. A correct building is 5 to 10 lines. Start from a preset (`kind`) and say only what differs.
- **Look from above first** (Google Earth 3D at the building's own spot) for shape and roof, then one street photo for the
  front. Wall colour, window rhythm and roof shape are what people recognise; window counts are not.
- **`node scripts/building-audit.mjs`** builds all 1,642 footprints in node in 4 seconds, no browser: broken numbers, floating
  or buried walls, windows off a wall, pieces hanging in the air (a group of touching pieces that never reaches the
  ground and is over half a metre from anything that does), footprints that drew nothing, triangle and mesh budgets. `--list` shows what is
  still generic, `--heavy` the triangle hogs. Run it before every push.
- **Rows live by area**: `building-specs-campus.ts` (Village, Greek houses, Public Safety, Health Services, Stone Commons,
  Music Settlement...), `building-specs-uptown.ts` (Uptown, Triangle, Centric, Courtyard, Commodore, East 115th to 117th,
  Magnolia), `building-specs-town.ts` (Little Italy, Murray Hill, Cedar, Stokes, Euclid, Wade Park, garages). Add a file for a new area and spread it into `SPECS` in `building-specs.ts`. Each row's `src` and `sure`
  say where it was seen; that is the fact record.
- **Helpers in a row file**: a small function that returns a row (`village(n)`, `mansion(is)`, `walkup(is)`) makes a
  group of look-alikes one line each.
- **Colours are what you see.** Give roof colours as the colour in the photo: the builder converts them for the dark
  blue slate texture. Wall `col` tints the brick texture, so pick it a bit lighter and less red than the photo.
- High-up windows draw the frame only over 13 m and only the glass over 24 m, and balcony rails above 10 m have fewer bars: nobody sees the
  difference and a tower costs half the triangles.
- **Where the triangles go (December 2026, 1,234k of the 1.5M cap; was 1,490k).** Count them by call site with a
  profiler around `Geo`'s methods (first stack frame outside buildings-geo.ts, split into always-drawn and near-only
  meshes by build order). Always drawn, of 1,407k before the cut: window frames and glazing bars in `win()` 205k,
  window sills 103k, quad-hall `recessedWin` mullion boxes 100k, doors 90k, glass 70k, generic walls and parapets
  about 120k, lintels, jambs and stone mullions about 100k. `--heavy` lists it by building (Bingham 28k, Tubbs Jones
  25k, Park Lane Villa 21k; 148k belongs to no building).
- **Small detail goes in the near kit** (`nearKit(k, x, z)`): drawn only within LOD_NEAR (170 m) of its 200 m square,
  and the audit counts only the worst view. `win()` frames and glazing bars live there now: 206k out of the
  always-drawn meshes for +24k at the worst spot (650,-500), net -182k. A 9 cm frame is half a pixel at 170 m (60
  degree view, 1080p). Only a 4x zoom of a 250 m view shows the change (a faint lattice on windows goes); the 6
  before/after spots (quad, Tink, Uptown, UH, Little Italy, KSL) differ only in swaying trees and people.
- **Don't draw buried faces.** `recessedWin` mullions and rails used `Frame.box` (10 triangles); `boxIn` draws the
  front, plus a side or top only where it is not in the glass, a jamb or the head: -74k, nothing visible changes.
- **Merged meshes.** Push into `k.g.<material>` and a building costs no draw call. `k.extra` costs one each: avoid it.
- **Nothing at head height over a walk** (placement-test section 4). `room()` in `building-from-spec.ts` measures how far
  the ground in front of a wall stays off streets and walks (pavement.ts). Porches, porticos, canopies and porch floors stop
  there, and a porch with under 1 m left becomes a hood. A bay becomes an oriel a floor up, and low sills and hoods are dropped.
  Awnings rise until their hem is 2.15 m up, and doors on such a wall sit back in their opening. Fix rows this way,
  never with campus-solids.json.

## What failed
- "Dashes floating in the sky" in a screenshot were window sills and coping seen from a camera standing inside a
  building (walls are one-sided, so from inside only the box-shaped trim shows). Check the camera is outside every
  footprint before hunting for broken geometry; the audit's hanging-pieces check tells the two apart.
- 70 more rows took the whole map past the audit's 1.5 million triangles (every building is in a few merged meshes,
  so all of them are drawn). Far, big buildings take `print` (windows printed on the wall, as the general model does).
- Two kits with the same helpers under the same names (`win`, `wallAt`, `flat`) drifted apart. All helpers now live in
  `building-kit.ts`; `north2-kit.ts` and `landmarks-quad-kit.ts` only re-export it. Add new helpers there.
- Glass that stops at the floor line reads as a fake door in doors-test (dark panel, bottom within 1.4 m of the ground).
  Run shop and lobby glass about 2.8 m below ground. `shopfront` does.
- Bright chrome: a near-white colour blows out to flat white in the sun. Stay under about 75% for polished metal and
  alternate dark and light strips; that is what reads as a mirror.
- Photo-red brick (#b0503c and the like) came out as a dark saturated red under the brick texture. Tints near
  #d8917a read as the real red brick.
- A `quad` facing the wrong way is invisible. Use `quadOut`/`triOut` with the outward direction.

## Add a building
```ts
w108349147: { is: "Clarke Tower, 11-storey dorm", kind: "tower", year: 1968, src: "case.edu/housing", sure: "photo",
  wall: "midcentury", col: "#e0c0a0", floors: 11, win: "slider", sign: { text: "Clarke Tower", on: "door" } },
```
Every field is described in the `Look` and `Spec` types at the top of `building-from-spec.ts`. The ones you will want:
- `wall`/`col` material and tint, `upper` another material from a storey up, `base`, `belts`, `quoin`, `cornice`, `cope`.
- `win`, `ground`, `top`: a window preset (`sash pair triple slider big ribbon curtain slot steel arch lancet hotel`) or
  `{ as, every, w, h }`. `sides` changes one side: `{ on: "N", blank: true }`.
- `shop`, `porch`, `bays`, `balconies`, `sign`, `dormers`, `chimneys`, `roof`, `units`, `penthouse`.
- `strips`: upright coloured panels in line with the windows (metal fins, accent panels, stone piers); `chance` scatters them.
- `dormers: { every: 6 }` spaces them along long roofs; `wedge(k, pts, y0, roof, wall)` (exported) draws a folded or shed roof.
- `parts` for wings and towers (else the heights measured by LiDAR are used). `print` for huge far buildings: windows
  printed on the wall. `extra(c)` for one-off geometry.
- `on` picks walls: `"door"`, `"front"`, `"back"`, a compass side, or a point `[x, z]` (nearest wall).
It keeps windows on their wall, apart, above ground, clear of doors and not facing a neighbour by itself. Doors come from
`data/doors.ts`; never place one in a row. No row: a named or unnamed building falls back by kind, age and size.
A building too odd for a row (the Den, Gehry, museums) gets a function registered in `landmarks-north2.ts`.

## Libraries looked at (npm, December 2026): none added
Only three.js is used. Roofs and caps already go through earcut, which is inside three.

| For | Looked at | Verdict |
|---|---|---|
| Hip roofs (straight skeleton) | straight-skeleton 3.0 (2.1 MB WASM), str8 0.5 (CGAL WASM), straight-skeleton-geojson 0.1 , skeletons 0.2 (2022) | Left. Of 906 pitched roofs, 767 are one ridge, 135 split into wings, and only 4 unnamed ones need more. Not worth 2 MB |
| Polygon clipping and offset | clipper2-ts 3.0 (BSL, 1.6 MB), martinez 0.9 (MIT, 50 KB), polygon-clipping 0.15 (2023), polyclip-ts 0.16 | Left. Our `offset` and `wings` pass the audit on every footprint. If one ever fails, take martinez at build time |
| Cutting solids | three-bvh-csg 0.0 | Left. Windows are drawn on walls, so nothing needs cutting; it also breaks merged meshes |
| General geometry | @flatten-js/core 1.7 (1.4 MB) | Left. Too big for what we would use |

## What is still wrong
- 22 small named things are still the general model (booths, dugouts, the Skywalk, info kiosks, sheds).
- Rows marked `sure: "guess"` were never seen: the VA buildings, Library Lofts' wall colours, Pentecostal and Mount
  Zion churches, Michaelangelo's, Cornell Medical. Look at them first next time.
- Red brick rows still read darker and redder than the photos at noon; tints near #d49c88 would be closer.
- Next triangle headroom, not taken: sills, lintels and stone surrounds (about 230k) could go to the near kit, but at
  15 to 30 cm they are 1 to 2 pixels at 170 m and make the light pattern of a facade from afar. Doors (90k) could too.
  Trimming slab ends instead leaves open ends you see up close.
