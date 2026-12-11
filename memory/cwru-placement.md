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

## Stairs (src/game/world-stairs.ts)
The foot starts at the walk's own level. At both ends a 1 m paved landing pad eases from the tread to the walk, drawn and walkable from the same numbers. If the map or trimming leaves grass between a stair and the nearest walk (up to 7.5 m), a paved link is added. The old model also drew a 28 cm wall across the top of every flight; that is gone.

## The audit
`node scripts/placement-test.mjs [URL] [--all]`. Without a URL: outlines against pavement, sizes and distances (seconds). With the dev server's URL it also loads the game (2 to 4 minutes) and reads everything really drawn 0.3 to 2 m above the ground against the pavement, and both ends of all outdoor stairs. Fails above 15 cm. `--learn` adds model terraces to campus-solids.json (then rebuild campus.ts); `--ref` refreshes placement-ref.json from the county file.

Exceptions it allows: things at a real door (data/doors.ts), HealthLine stations, the Cedar-University bus shelter roof.

## Sources and confidence
- OpenStreetMap (ODbL), outlines and centre lines: outlines good to about 1 m.
- Cuyahoga County 2023 building footprints and 2017 land cover, 2026 spring and fall aerial photos, all from the county's public ArcGIS services (https://gis.cuyahogacounty.gov/server/rest/services): street widths good to about 0.5 m where the curb is not under trees.
- USGS 3DEP LiDAR 2019 for heights: about 0.5 m, not valid for anything newer (hand list in memory/cwru-newest.md).
- Guessed: widths of the 2,200 ways too short or shaded to measure; Severance's stair count and column count.
