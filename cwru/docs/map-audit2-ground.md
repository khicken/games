# Map audit 2: the ground plane (roads, walks, lots, quads)

This audit covers the ground plane: everything between the buildings. That means street paint, lane layout,
crossings, parking lots, quad walks and plazas. Terrain heights, ground textures, props and buildings belong to
other agents and were not touched.

The previous round's `map-audit-ground.md` covered rail, bridges, underpasses and retaining walls. That work stands
and is not repeated here.

The before / after / reference contact sheet is `cwru/shots/ground/contact-sheet.png`. It is gitignored and is
rebuilt with `node shots/ground/sheet.mjs shots/ground/rows.json out.png`.

## Sources

- **OSM** via the cached Overpass extract `scripts/.cache/op-d278e345f0945f5e.json`. Way ids are cited below;
  look any of them up at `https://www.openstreetmap.org/way/<id>`.
- **USGS NAIP 2023** aerial, `scripts/.cache/naip-rgb-2299x2288.png`, from the USGS NAIPPlus ImageServer
  (https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer). It is public domain. Crops were
  made with `shots/ground/overlay.mjs`; that script also draws the game's paths and areas over the aerial so
  mismatches show up.
- **Wikimedia Commons** photos of the Case Quad:
  - https://commons.wikimedia.org/wiki/File:Adelbert_Hall_with_American_flag.jpg
  - https://commons.wikimedia.org/wiki/File:Bench_(Ignacio_Ocasio)_-_panoramio.jpg
- **MUTCD 2009** Part 3:
  - 3B.01: yellow centre lines; a two-way left-turn lane gets solid yellow outside dashed yellow.
  - 3B.04 / 3B.06: a one-way roadway's left edge line is yellow.
  - 3B.16: stop lines go 4 ft (1.2 m) or more before the crosswalk.
  - 3B.20: arrows and word markings.
  - 9C: bike lane symbols and sharrows.
  - https://mutcd.fhwa.dot.gov/htm/2009/part3/part3b.htm
- **Lane widths:**
  - NACTO Urban Street Design Guide, lane widths: https://nacto.org/publication/urban-street-design-guide/street-design-elements/lane-width/
  - ODOT Location & Design Manual Vol. 1, section 301 (3.3 m urban arterial lanes, 2.4 m parking lanes).
  - NACTO bike lane width of 1.5–1.8 m.
- **Mapillary** (CC BY-SA) was used to look at Euclid and Adelbert at street level. Google Street View was viewed
  only, and nothing was copied from it.

## What was wrong (ranked by how visible it was)

| # | Problem | Evidence |
| --- | --- | --- |
| 1 | **Every road had the same paint.** It was a centre double yellow (or white for one-way roads) and white edges, whatever the road. Euclid had no lane lines, no bike lanes and no stop bars. Adelbert had no centre turn lane. | OSM carries full lane data: `lanes`, `turn:lanes`, `cycleway:*`, `bus:lanes`, `lane_markings`. Examples: Euclid 98561400 (`bus:lanes=designated\|yes`, `cycleway:right=lane`) and 49685547 (`turn:lanes=through\|through;right`, sharrow pictograms). Bellflower 11809224 is `lane_markings=no`. NAIP shows the dashed lane lines and bike lanes on Euclid. |
| 2 | **Parking lots were bare asphalt with no stalls.** | There are 164 `amenity=parking` areas and 123 `service=parking_aisle` ways. NAIP shows striped stalls in every surface lot, for example the lot north of Euclid at Adelbert (contact sheet, "Parking lot"). |
| 3 | **Case Quad walks were all forced to brick (red).** A rule in `world-paths.ts` turned every footway on the quad into brick. | NAIP (`ref-quad.png`) shows light concrete walks. Both Commons photos show broom-finished concrete walks on the Case Quad. OSM leaves those walks untagged (1311 footways have no `surface`), so the brick came from our own rule, not from the data. Brick stays where OSM tags it (154 ways, e.g. the Uptown and KSL sidewalks). |
| 4 | **Closed-loop ways were deleted.** Simplifying an open ring collapses it, so 18 footways and 17 service ways vanished. They included the **Wade Oval ring walk** (way 108179596), the Wade Park circle drive and the Fine Arts Garden rings. | `shots/ground/ov-wade.png` (before) next to `ov-wade2.png` (after): NAIP clearly shows the ring walk around the Wade Oval lawn. |
| 5 | **Lane widths were fixed per class**, so roads were too narrow or too wide. | The widths ignored `lanes`, the bike and parking lanes, and the turn lane. Adelbert (3 lanes plus a turn lane) drew no wider than a 2-lane residential street. |
| 6 | **`oneway=-1` ways were drawn the wrong way.** | One-way paint and arrows would point against traffic. |
| 7 | **Parking aisles were 5.5 m.** | Two-way 90° aisles are about 6.6–7.3 m (ITE/ULI parking design); 6.5 m matches NAIP. |

## What changed

### `scripts/build-campus.mjs` (paths section only)

- **New `laneSection(tags, kind)`.** It reads `lanes`, `lanes:forward/backward`, `turn:lanes*`, `bus:lanes*`,
  `cycleway*`, `parking:*` and `lane_markings`. It returns:
  - the real carriageway width: 3.3 m per lane on major roads and 3.1 m on minor ones (or `lanes:width`), a 3.3 m
    centre turn lane, 1.6 m bike lanes, 2.4 m parking lanes, and 0.6 m of gutter;
  - a compact left-to-right lane spec, e.g. `b f f:r | r r b`.
- **Residential and unclassified streets** with no lane data get an unmarked spec, as in reality (Bellflower,
  Juniper).
- **`oneway=-1`** ways are reversed.
- **Parking aisles** get flag 128 and are 6.5 m wide.
- **Closed rings** are simplified as rings and then re-closed instead of being dropped. There are now 3065 paths,
  up from 3038.
- **Packing:** the lane spec is packed as `m` and decoded into `CAMPUS_EXTRA.lanes`.

### `src/game/world-markings.ts` (new)

- **Lane paint, from the spec:**
  - double yellow centre line;
  - two-way left-turn lane (solid yellow outside dashed yellow);
  - dashed white lane lines (3 m on, 9 m off);
  - solid white bus-lane and bike-lane lines;
  - parking lane lines;
  - yellow left edge line on one-way roads.
- **Symbol decals** from one 1024x512 canvas atlas, in a single merged mesh (one draw call):
  - turn arrows from `turn:lanes`, at 9 m and 36 m before the stop line;
  - BUS / ONLY on bus lanes;
  - a bike symbol plus arrow in bike lanes;
  - sharrows.
- **Stop bars.** A 0.45 m bar sits 1.2 m before every crosswalk, on the approach lanes only.
- **Parking stalls.** 2.7 x 5.4 m stalls go along both sides of every aisle. A stall is kept only if it:
  - lies inside a parking polygon;
  - is outside buildings, holes and landscaped islands;
  - is off all paths;
  - lies on a straight stretch of aisle;
  - does not overlap a stall already laid.

### `src/game/world-paths.ts`

- Uses the lane specs when present and falls back to the old generic paint otherwise.
- Adds the stop bars, stalls and the symbol mesh.
- Removed the "on the Case Quad means brick" rule.

### `src/game/world.ts`

- One line: passes `CAMPUS_EXTRA.lanes` to `createPaths`.

## Performance

Draw calls and fps come from `scripts/building-shots.mjs`, using the same camera spots (`shots/ground/spots.json`)
before and after:

| View | Before | After |
| --- | --- | --- |
| Case Quad, ground (g_quad) | 351 | 349 |
| Case Quad, top (g_top_quad, busiest) | 340 | 342 |
| Uptown (g_uptown) | 179 | 181 |
| Euclid (g_euclid) | 212 | 203 |
| Parking lot (g_lot) | 195 | 195 |

- fps is 60–61 in every view.
- All paint goes into the existing white and yellow ribbon meshes. The symbols add one draw call.
- The busiest view is 342 calls, under the 400 budget.

## Tests

- `npx tsc --noEmit`: clean.
- `node scripts/ground-test.mjs http://localhost:3607/cwru`: 14/14 passed.
- The stairs and interior tests were not run, because nothing they cover was touched.

## What remains (ranked)

1. **Lots with no mapped aisle get no stalls.** 84 of the 133 lots inside the map have no `parking_aisle` way, so they
   stay bare. Most are small lots behind houses and along Mayfield. A fallback could stripe along the polygon's long axis.
2. **HealthLine centre busway.** OSM's centre bus lanes (ways 932551571/932551572) only run west of about E 105th
   (x < -400), which is mostly outside the play area. East of there OSM has curb bus lanes with bike lanes, and
   that is what is drawn. The red "BUS ONLY" colouring of the real HealthLine lanes would need a red ground
   material, which belongs to graphics.
3. **Plazas.** The Tinkham Veale plaza, KSL front and the Uptown sidewalk plazas are OSM `area:highway` / plaza
   polygons drawn as flat fill. Their real paving patterns (pavers with concrete bands at Tinkham Veale) need ground
   textures, which belong to graphics. Their outlines match NAIP to within about 2 m.
4. **Mather Quad.** The diagonals match NAIP. OSM tags them concrete/asphalt, so no change was needed.
5. **Curbs and gutters.** The 0.6 m gutter is included in road width, but there is no curb face. That needs a
   terrain or road-mesh change with `spatial`.
6. **Wade Lagoon shoreline and Doan Brook edges.** These follow the OSM water polygons, and NAIP agrees to within a
   few metres. The stone lagoon coping is a prop or texture item.
7. **Intersection turn pockets.** Arrows appear only where OSM has `turn:lanes`. Several Cedar and MLK approaches
   are untagged in OSM.
