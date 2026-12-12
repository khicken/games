# CWRU map: placement, scale and distances

How every wall, street and sidewalk gets its place, what rule wins when two overlap, and how to check it.

## What works
- **One polygon per surface.** At build time `scripts/campus-walks.mjs` buffers every walk, unites all of one material with Clipper, closes slits under 0.5 m, and only then cuts out streets, buildings, terraces and stair treads. Joints, corners and T-junctions cannot gap or overlap, whatever widths meet there. Result: `data/walks.ts` (generated).
- **Exact drape.** `world-drape.ts` splits each triangle along the 5 m ground mesh, so nothing pokes through and pavement lies 3.5 to 5 cm above the grass everywhere (it needed 12 cm before).
- **A walk-network check** (`walk-network.mjs`, part 3 of placement-test): gaps under 6 m, dead ends, pinches, notches. First run: 112 gaps, 54 dead ends, 57 pinches, 44 notches in 4,902 walk ends. Now 0, with 47 named real ends compared with the Fall 2026 aerial.
- **Ends that stop short** are joined by `linkWalks` only where the county's 2017 land cover shows paving (`campus-links.json`).
## What failed
- Clipper on the whole map at once: over 3 minutes. Blocks of 128 m with an 8 m rim: 12 s.
- Plazas cut out of the walks left slivers along their edge; they are now part of the same union.
- Closing slits 0.5 m wide along a curb ate the lawn strip on Euclid; 0.25 m there.
- `campus-solids.json` (terraces that models build beyond their outline) goes stale when a model is redone: 24 of 42 entries cut walks for terraces that were gone. After model work: empty it, rebuild, run the audit with `--learn --fresh`.
- "The next walk is within 0.7 m" as the test for a joined end missed a 1.9 m gap: two ends that face each other are now checked along the line between them.
- **Polygon library verdict: taken.** clipper-lib 6.4.2 (Boost licence, Clipper by Angus Johnson, https://sourceforge.net/projects/jsclipper/), copied to `scripts/vendor/clipper.cjs` so a build needs no install and two runs give the same bytes. Build time only; the game does not load it.

## Why buildings used to stand on streets and sidewalks
1. Building outlines were never the problem. Laid over the county's 2026 spring and fall aerial photos they match the roofs everywhere; against the county's separate 2023 outlines 186 named buildings sit a median 1.2 m away with a length scale of 0.986, and the distances between known pairs agree within 3 m (Severance to Kelvin Smith Library 107 m in the game, 108 m real; Fribley to Adelbert 621 m both).
2. The pavement was wrong. OSM gives a street or walk as a centre line; we gave it one guessed width and drew it straight through whatever was there. Measured before the fix: 139 buildings overlapped pavement, 4,509 m2 in all. After: 3 or 4 buildings, 3 m2.
3. Some hand-built models stuck out past their outline. Worst was Severance: a 32 m portico with steps reaching 12 m beyond the wall line, onto the Euclid walk (about 250 m2, up to 5.9 m into Euclid). It is now a 15 m temple front on the bay that is really in the outline, with terrace, flight and fore-court traced from the 2026 aerial.

## The rules (scripts/campus-pavement.mjs, run by build-campus.mjs)
Order of trust: surveyed building outline, then measured street, then sidewalk, then path. The less certain one gives way.
- Widths: each street, drive and walk is measured on Cuyahoga County's 2017 land cover (0.3 m grid, has separate road and other-paved classes). Curb to curb width and sideways offset go into scripts/campus-pavement.json (committed, so no download). 871 of 3,067 ways could be measured; the others keep the OSM-based width. `MEASURE=1 node scripts/build-campus.mjs` measures again.
- Where one street is mapped as pieces of different width, the widths blend over 14 m.
- A walk along a street is pushed outside the curb. A walk crossing a street stops at the curb; only real crossings are drawn on the asphalt. Curbs are not drawn across the mouth of another street, drive or crossing.
- Pavement inside a building is cut. Within 0.4 m of a wall it is slid to the free side (keeping its width) or narrowed; per-point half-widths are in `Path.sides`.
- Let through: bridges, skywalks, covered walks, parts of buildings more than 2.5 m up.
- Walks also stop at terraces and porches that models really build beyond the outline (scripts/campus-solids.json, learned by the audit with `--learn`), and never run over stair treads.
- Street furniture from the map data is moved off streets, walks and stairs.
- Two runs give byte-identical campus.ts.

## Nothing stands on a walk (src/game/pavement.ts)
`pavementOf(data)` knows where every street and walk really is (fitted half-widths, rounded bends). Whatever the details code builds is checked against it last (`clearPavement` in details-kit.ts): anything a person would bump into moves to the nearest clear spot within 3 m, with its sign and collider, or is left out. Bike racks, sculptures, the library's sign and the dash pad's sign use it too. HealthLine stations look 36 m up and down Euclid for a spot where the windscreen, fare machine and pylon are all off the walk, so there is always room to pass.

## Stairs (src/game/world-stairs.ts)
Both ends are level with the walk as it is really drawn, not with the ground under it; the landing pad grows to 4 m where the drop is bigger. The foot starts at the walk's own level. At both ends a 1 m paved landing pad eases from the tread to the walk, drawn and walkable from the same numbers. If the map or trimming leaves grass between a stair and the nearest walk (up to 7.5 m), a paved link is added. The old model also drew a 28 cm wall across the top of every flight; that is gone.
Cheek walls are colliders (Stairs.colliders, world.ts adds them): boxes along the wall centre line from the ground beside it to its top, one box when the wall runs along x or z, else 0.22 m pieces so no AABB pokes more than ~5 cm onto the tread. Boxes whose centre is on any tread or pad are dropped (three flights meeting at (273,162), T-junctions at (-236,-110): a wall of one stood on the other's walk). The wall top is 0.28 m above the tread (0.12 wood), under STEP_UP, so from the tread you step onto it and over; from outside it stops you where it stands more than 0.45 m above the ground.

## The audit
`node scripts/placement-test.mjs [URL] [--all]`. Without a URL: outlines against pavement, sizes and distances (seconds). With the dev server's URL it also loads the game (2 to 4 minutes) and reads everything really drawn 0.3 to 2 m above the ground against the pavement, and both ends of all outdoor stairs. Fails above 15 cm. `--learn` adds model terraces to campus-solids.json (then rebuild campus.ts); `--ref` refreshes placement-ref.json from the county file.

Since 2026-12-11: 0 buildings, 0 stair ends, 0 walk breaks (still true after the lidar fit). Named exceptions, each with its reason in the script: parking gate arms over their own drives; two drives that end at a door (Artisan, Ascent); stair ends at (401,-178) lawn, (-550,-221), (461,417) and (565,131) the house's own porch or patio, (-617,-349) and (389,-261) two flights end to end.

Other exceptions it allows: things at a real door (data/doors.ts), HealthLine stations, the Cedar-University bus shelter roof.

## Ground height against the lidar (scripts/ground-error.mjs)
`node scripts/ground-error.mjs [--top N] [--map]`: the game's ground (createTerrain, the two triangles it draws) against the 2019 3DEP bare earth every 2 m, buildings (+1.5 m), water, stairs, rail and bridges left out; worst 20 m cells by m3 off and by error on walks; `--map` writes shots/ground-error.png (red high, blue low).
- Before (2026-12-11): rms 0.20 m, p95 0.34, p99 0.67; on walks 0.17. 5 m grid fit: rms 0.12, p95 0.19, p99 0.45, walks 0.06. Since 2026-12-12 (2.5 m grid, two-level storage): rms 0.10, p95 0.12, p99 0.31, walks 0.05. `--shade [--tiles 3x4]` draws game and lidar hillshade side by side (shots/).
### What works
- **Least-squares fit on a 2.5 m grid** (`STEP` in build-campus.mjs). `fitTerrain` (campus-geo.mjs) samples the lidar 4 x 4 per cell through the triangles the game draws, membrane lambda 0.4. The 5 m grid could not hold a bank beside a walk: every wall or kerb line became a 5 m ramp and walks crossing it got 10 to 35 cm steps.
- **Two-level storage, flat triangles drawn whole** (2026-12-12): `flattenFine` puts every in-between 2.5 m node within 15 cm of the 5 m triangles (5 cm under walks) onto them (61 % of 5 m triangles end up flat; 86k of 476k in-between nodes kept); `packTerrain` stores the 5 m nodes, then the in-between ones as offsets with zero runs, all in 5 cm steps (`TERRAIN_U`); the decoder gives a Float32Array. world-geom.ts `flatTriangles` marks them, world-ground.ts draws a flat one as one triangle (a fan where the block beside it is finer: no T cracks), world-drape.ts cuts ribbons on 5 m lines there. load-bench (3 runs, no throttle) 5 m / first 2.5 m / now: play-to-frame 12.5-13.5 / 14.4-14.9 / 12.5-12.6 s (14.0 on the first run after a rebuild), heap 140 / 155 / 142.7 MB, GL buffers 262 / 309 / 285 MB; campus.ts 1.32 / 1.85 / 1.45 MB raw, 394 / 739 / 503 KB gzipped.
- Walks count 4 times (centre line every metre, 0.6 m each side). Walk bands are then held at their fitted level (`benchNodes`, `fixed`: 234k of 635k nodes) in a second fit, so the bank sits beside the walk, not under it. Streets are smooth constraints in the same solve (`roadTerms`, `terms`): curvature along the centre and 0.5 m in from each kerb, flat across, cross fall towards the lidar clamped to 2.5 %. This replaced the street pass after the fit (campus-streets.mjs smoothStreetGrades, no longer called): with it ground-error went 0.12 -> 0.15 and section 6 10 -> 27; inside the fit street-test bumps are 64. Then `gradeLimit` eases walks steeper than 1:2.5 into ramps over the walk network and `smoothWalkSteps` moves the worst triangle node of any step over 6 cm (also 1.3 m beyond each stair end). Stair ends still count 10 times.
- No lidar under buildings or within 1 m of their walls (classifier fans across footprints).
- Rail bed (campus-ground.mjs): side slopes 1:1 (were 1:1.8, 2 to 4 m too wide), bed level the upper quartile of the ground within 30 m (was the highest point: Cornell Rd's bed sat 2.2 m high and its approaches got 1.4 m of fill), and the side slope stops at a walk or street beside the line (a wall there in the lidar; the walk under the Red Line at Euclid was 3.6 m high). Within 2.6 m of a rail bridge end the bed is 0.3 m (not 0.55) under the rail top, or the 2.5 m grid makes a 0.46 m step onto the deck (ground-test track walk). Rail-bed nodes within 2 m of a track are never moved by the walk passes.
- Water carving stays 0.1 m under the level within a cell of a walk on the bank (the lagoon edges are walls).
- Two flights meeting top to top on a landing (world-stairs.ts) take the higher landing and keep the pad level.
- A refit moves the ground a few cm and can break doors that were only just working: run doors-test after every terrain change. Two did: the Susi entrance steps were built upside down (deepest tread highest, last climb 0.46 > STEP 0.45; now the deepest is the lowest), and a guessed house door (w999727072) chose its side by 3 cm of slope and flipped onto the next house's walk (now hand-placed in campus-doors.mjs).
### What failed first
- Weighting stair ends at 12 with a 2 m disc: three new lips elsewhere. Weighting walks at 12: no better than 4.
- Shrinking the terrain: a plane per 2.5 m cell at 1-3 cm tolerance (94 % of cells deviate), delta or plane predictors on the in-between offsets (gzip does as well), 2 cm steps (45 KB more gzipped than 5 cm), 10 cm on the 5 m nodes (13 KB less, more nodes kept). Coarser ground for distant chunks not tried: without polygonOffset on the paths a coarse chunk would cut through the walks draped on the fine one.
- Keeping the whole 3.4 m rail bed away from the walk passes: steps of 24-35 cm stayed under the Mayfield and Red Line bridges. With 2 m they move to the abutment faces (named exceptions in placement-test section 6). Easing walks in one pass on the final grid without the bench: banks slid under the walks again. Extending the rail bed under bridge ends: broke the track walk.
- Since the merge of 2026-12-12 (curb cuts, real doors) placement-test passes whole: section 6 has 0 walks with a step. Fixed then: (592,-904) a walk under the Short Line bridge took the deck's lidar (now a straight line between its levels either side, `under` in build-campus.mjs, and smoothWalkSteps leaves the abutment beside it alone); (898,-32) a generated link up a 3 m wall (links over 1:2 on the lidar are left out, the walk stops at the wall's foot, a named real end); the kiosk at (-487,-757) gets no guessed door (campus-doors.mjs skip); an art piece on a slope (world-art.ts measures from the lowest ground under it).
- Worst cells by size: (250,830)/(270,850) 0.7 m low at the north edge; (730,-1290)/(710,-1250) 1.1 m high beside the rail south-east; (270,430) and (670,430) by Cedar; (670,-510) at Mayfield's rail bridge. Worst where people walk: (890,-30) 0.42 m, (670,430) 0.50 m, (290,-570) 0.14 m over 308 m2.

## Sources and confidence
- OpenStreetMap (ODbL), outlines and centre lines: outlines good to about 1 m.
- Cuyahoga County 2023 building footprints and 2017 land cover, 2026 spring and fall aerial photos, all from the county's public ArcGIS services (https://gis.cuyahogacounty.gov/server/rest/services): street widths good to about 0.5 m where the curb is not under trees.
- USGS 3DEP LiDAR 2019 for heights: about 0.5 m, not valid for anything newer (hand list in memory/cwru-newest.md).
- Quad paving and Toby's Plaza: the spring 2026 aerial shows buff concrete on both quads (we drew red brick), grey cobbles round the south Case Quad lawns, and dark bands folding round MOCA on Toby's Plaza, which is a park in OSM so we drew it as grass. Bands traced by eye (src/game/world-pavers.ts): spacing 2.75 m, good to about half a metre; the plain walk through the plaza should carry them too and does not.
- Hovorka's steps, Veale's corner box and the Susi walk (no fence left) are from the Fall 2026 aerial. Since the lidar fit the ground rises 1.2 m across the flight (lidar 0.68 to 1.86) and the steps get 8 risers of 15 cm; the real flights look like about 10 (not counted on a photo).
- Guessed: the giant C-W-R-U letters' exact spot (news only says along the Binary Walkway / on Euclid; they are on the lawn at (-83,-183)). https://signalcleveland.org and https://case.edu/news/vision-cwru-blue-campus-signage-installations-underway
- Walk surfaces: untagged plazas are poured concrete (as on the 2026 aerial), named or paving-tagged ones pavers; cycleways are concrete unless OSM says asphalt. Campus walks no longer change colour midway.
- Guessed: widths of the 2,200 ways too short or shaded to measure; Severance's stair count and column count.
