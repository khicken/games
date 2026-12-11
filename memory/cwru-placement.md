# CWRU map: placement, scale and distances

How every wall, street and sidewalk gets its place, what rule wins when two overlap, and how to check it.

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

## The audit
`node scripts/placement-test.mjs [URL] [--all]`. Without a URL: outlines against pavement, sizes and distances (seconds). With the dev server's URL it also loads the game (2 to 4 minutes) and reads everything really drawn 0.3 to 2 m above the ground against the pavement, and both ends of all outdoor stairs. Fails above 15 cm. `--learn` adds model terraces to campus-solids.json (then rebuild campus.ts); `--ref` refreshes placement-ref.json from the county file.

Passes since 2026-12-11: 0 buildings, 0 things, 0 stair ends. Named exceptions, each with its reason in the script: parking gate arms over their own drives; two drives that end at a door (Artisan, Ascent); stair ends at (401,-178) lawn, (-550,-221), (461,417) and (565,131) the house's own porch or patio, (-617,-349) and (389,-261) two flights end to end.

Other exceptions it allows: things at a real door (data/doors.ts), HealthLine stations, the Cedar-University bus shelter roof.

## Sources and confidence
- OpenStreetMap (ODbL), outlines and centre lines: outlines good to about 1 m.
- Cuyahoga County 2023 building footprints and 2017 land cover, 2026 spring and fall aerial photos, all from the county's public ArcGIS services (https://gis.cuyahogacounty.gov/server/rest/services): street widths good to about 0.5 m where the curb is not under trees.
- USGS 3DEP LiDAR 2019 for heights: about 0.5 m, not valid for anything newer (hand list in memory/cwru-newest.md).
- Quad paving and Toby's Plaza: the spring 2026 aerial shows buff concrete on both quads (we drew red brick), grey cobbles round the south Case Quad lawns, and dark bands folding round MOCA on Toby's Plaza, which is a park in OSM so we drew it as grass. Bands traced by eye (src/game/world-pavers.ts): spacing 2.75 m, good to about half a metre; the plain walk through the plaza should carry them too and does not.
- Hovorka's steps, Veale's corner box and the Susi walk (no fence left) are from the Fall 2026 aerial. The game's ground rises about 0.8 m from Adelbert Road to Hovorka's walk, so the steps get 5 risers there; the real flights look like about 10 (not counted on a photo).
- Guessed: the giant C-W-R-U letters' exact spot (news only says along the Binary Walkway / on Euclid; they are on the lawn at (-83,-183)). https://signalcleveland.org and https://case.edu/news/vision-cwru-blue-campus-signage-installations-underway
- Guessed: widths of the 2,200 ways too short or shaded to measure; Severance's stair count and column count.
