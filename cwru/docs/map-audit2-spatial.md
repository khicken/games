# Spatial audit, round 2 (placement, footprints, terrain)

Question: are things in the wrong place, at the wrong size or at the wrong angle relative to the real campus? Every
claim below is measured by `scripts/spatial-check.mjs` against public references, not judged by eye.

## References (all public, cached in `scripts/.cache`, fetched by `scripts/spatial-ref.mjs`)

| Reference | Use | URL |
|---|---|---|
| Cuyahoga County 2025 spring (leaf-off) orthophoto, exported at 0.5 m over the build BOX in EPSG:4326 | placement of paths and buildings, per-object checks | https://gis.cuyahogacounty.gov/server/rest/services/IMAGERY/2025SpringAerial/MapServer |
| Cuyahoga County 2023 building footprints (photogrammetric, `height` field in US feet) | footprint size, shape, missing buildings | https://gis.cuyahogacounty.gov/server/rest/services/Hosted/2023_Building_Footprints/FeatureServer/0 |
| USGS 3DEP 1 m bare-earth DEM (lidar) | terrain, water levels, profiles | https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer |

Tools (all write into the gitignored `shots/spatial/<tag>/`):
- `node scripts/spatial-ref.mjs`: fetch the three references.
- `node scripts/spatial-check.mjs <tag>`: projection check, placement registration at 16 control points, terrain vs lidar (error map, hillshade, profiles, water levels), footprints vs county (IoU, offsets, misses, heights). Writes `report.md` and images.
- `node scripts/spatial-shots.mjs <url> <tag>`: top-down orthographic renders of the running game beside the ortho of the same 180 m square, plus draw calls at the Case Quad and Uptown street views.

## What was checked and found correct (no change needed)

- **Projection.** The equirectangular projection about (41.50402, -81.60813) with m/deg lon 83,490.97 and lat 111,063.63 agrees with Vincenty ellipsoidal distances and bearings to 0.21 m at the worst map corner. No scale, rotation or datum error.
- **Placement.** The map's ground-level paths were registered against the ortho by gradient cross-correlation at 16 control points (Case Quad, Mather Quad, KSL, Uptown, Wade Lagoon, Museum of Art, Wade Oval, Natural History, NRV, NRV north, SRV, Glennan, Euclid/MLK, Murray Hill, Ambler Park, Rockefeller Park). Over the 15 confident points: mean shift (0.08 E, 0.16 N) m, RMS 1.09 m, median about 0.4 m. A similarity fit gives scale 0.52 m/km and rotation -24 arcsec: both negligible. Uptown's 6.1 m peak is a false match on a low-texture square; the overlay (`top-uptown.png`) shows it aligned.
- **Footprint size.** 1034 one-to-one OSM/county matches: area ratio median 0.98, IoU median 0.77, centroid offset median (0.65, 0.83) m (lean in the county photogrammetry plus tracing). Footprints are not shrunk or simplified in a systematic way.

## What was wrong, and what changed

| # | Problem (evidence) | Change (`scripts/build-campus.mjs`) | Result |
|---|---|---|---|
| 1 | Terrain came from 30 m-class Terrarium tiles. Against 3DEP lidar: mean -0.21 m, RMSE 0.49 m, 3.4% of open ground off by more than 1 m. Holes of 3 to 4.5 m at Doan Brook, Rockefeller Park, Ambler Park and the KSL/Severance slope (`before/terrain-error.png`). KSL to Strosacker profile worst error 4.2 m; Cedar Hill 1.3 m. | Each 5 m terrain node now takes the 3DEP 1 m lidar mean over +-2.5 m (all 159,273 nodes; build throws if the DEM box and build BOX disagree). Smoothing reduced to `sigma 1, dilate 1` (was 2/2) now that the source is clean. | Mean 0.01 m, RMSE 0.15 m, 0.2% > 1 m. KSL-Strosacker worst 0.3 m, Cedar Hill 0.5 m, Elephant Steps 0.2 m (was 0.8), Mather to Case 0.4 m. |
| 2 | Water surfaces were set from bank p15 minus 0.35 m: Wade Lagoon 198.93 m vs lidar water 199.18 m; the Rockefeller pond at (-656, -572) 197.43 vs 198.83 m. | Level = median terrain more than 3 m inside the pond, clamped to at most bank p15 - 0.1 m; falls back to the old rule with under 4 samples. | Wade Lagoon 199.23 (lidar 199.18); (-656,-572) 199.23 (198.83); Terrace Reflecting Pool 205.73 (205.78). |
| 3 | Dental Research Building (OSM w988373176) is a 12 m box in the game; the 2025 ortho shows a lawn (demolished). | `OSM_FIX.w988373176 = { building: "demolished" }` | Removed (`after/crop-dental.png`). |
| 4 | Park Lane Villa "deck" (w986920675) drawn as a 12 m building; ortho shows a surface lot. | `OSM_FIX.w986920675 = { building: undefined, parking: "surface" }` | Now a surface lot (`after/crop-parkdeck.png`). |
| 5 | 23 county buildings of 150 m2 or more (1.06 ha) had no OSM building: garages, houses and service buildings along the map edges and in the medical district. | County gap-fill after the path pass: footprints of 100 m2 or more, 2.5-120 m tall (feet converted), fully inside the map, with at most 10% OSM building cover and at most 30% parking/sports/water/plaza/road cover on a 1.5 m lattice, and width 2A/P of at least 2.6 m. A hand-checked `GONE` list of 30 county ids that the 2025 ortho shows demolished (the cleared wooded block on the south edge, Lot 54 and others) is skipped. Added buildings use the generic style path (`styleBuilding`); no styling changed. | 17 buildings added. Missing 150 m2+: 23 -> 14 (0.70 ha); map-wide IoU 0.792 -> 0.801. |

## Before / after numbers

| Measure | Before | After |
|---|---|---|
| Terrain vs 3DEP: mean / RMSE / share > 1 m | -0.21 / 0.49 m / 3.4% | 0.01 / 0.15 m / 0.2% |
| Wade Lagoon water level (lidar 199.18 m) | 198.93 m | 199.23 m |
| Footprint IoU, map-wide | 0.792 | 0.801 |
| County buildings 150 m2+ missing | 23 (1.06 ha) | 14 (0.70 ha) |
| Path placement RMS (15 points) | 1.09 m | 1.09 m (unchanged; already right) |
| Draw calls, Case Quad / Uptown street view | 360 / 186 | 375 / 185 |

Images: `shots/spatial/contact-sheet.png` (terrain error, hillshade vs lidar, footprint diff, top-down ortho vs game, per-object crops), plus `shots/spatial/{before,after}/` for every control point.

## What remains (ranked)

1. **Building heights (for the buildings agent).** County heights against matched OSM buildings: median game minus county 2.5 m, 196 of 1030 off by more than 5 m. Caveat: the county field has a default of 14.4 ft (4.4 m) on many towers (Triangle, Clarke, Commodore), so only use county heights above about 6 m. Real misses: Glennan 41.2 m game vs 25.5 m; Strosacker 8.4 vs 16 m; One University Circle 13 vs 41 m; University Hospitals 24 vs 45 m; Natural History 15 vs 35 m (its new tower); Tudor Arms 15 vs 30 m.
2. **Pond at (-465, -565)** in Rockefeller Park is still 0.7 m below the lidar water (190.93 vs 191.65 m): its interior samples sit in the stream cut. Needs a per-pond override.
3. **Footways around Glennan / Van Horn** fit the photo 2.3-2.6 m off (OSM tracing); Natural History paths 2.0 m. Fix in OSM data or with a local path offset.
4. **Remaining terrain cells** of 1-1.7 m: (254, 824) and (308, 823) by Ambler Park, (-229, -945) Rockefeller, (748, -1342) north edge, (474, -151) Murray Hill. These are retaining walls and building pads the 5 m grid cannot hold.
5. **Road widths** were not measured against the ortho (centrelines register to under 1 m; widths are the road agent's area).
6. **Small outbuildings** under 100 m2 (backyard garages) in county data are still not added; they would cost draw calls for little recognition.
