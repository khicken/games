# Map audit 2: building massing

Scope: building height, roof shape, setbacks, wings, towers and courtyards. Facades, materials and features belong to other agents and were not changed.

## What was wrong

- **Heights came from a storey count, not a measurement.** `campus-buildings.mjs` sets height to storeys × a fixed storey height plus a parapet, and buildings outside the table used OSM `height`/`building:levels` or a default. Compared with LiDAR, the median building was off by 1.87 m. The area-weighted median error was 6.14 m, because the big buildings were the worst.
  - University Hospitals: 10.7 m median error.
  - Glennan: 41.2 m in the game. LiDAR puts its single 970 m² roof plane 32.4 m above the median grade around it.
  - One University Circle: 13 m in the game, though the tower is 72 m to the roof ([Wikipedia](https://en.wikipedia.org/wiki/One_University_Circle), [CTBUH Skyscraper Center](https://www.skyscrapercenter.com/building/one-university-circle/30285)).
  - Strosacker: 8.4 m in the game.
  - Tudor Arms: 15 m in the game.
- **Every building was one prism.** There were no towers, wings at a different height, stage houses, penthouses or courtyards.
  - Examples: Severance's hall versus its lobby, the UH towers on their podium, the One University Circle tower on its garage, Tudor Arms' tower, Morley's and Glennan's raised blocks.
- **Roof shapes came from a per-style guess.**
  - Many pitched-roof houses (Village, Mather Quad, Greek houses) were drawn flat.
  - Some flat-roofed blocks were given gables.
- **Peter B. Lewis was a random scatter of steel petals** on a 14 m box. They bore no relation to the real roof.

Evidence: the scratch script `score.py` compares the model with the LiDAR nDSM for every building. The reference images in the contact sheet are the diff images (`diag.py`): LiDAR on the left, model on the right.

## Source

- USGS 3D Elevation Program, Ohio statewide phase 1 (2019), as a public Entwine Point Tile dataset: https://s3-us-west-2.amazonaws.com/usgs-lidar-public/OH_Statewide_Phase1_1_2019/ (EPSG:3857, about 8–10 points/m²).
- I used the first returns of classes 1, 2, 6 and 17 for the surface (DSM), and the class 2 mean for the ground (DTM). Both were rasterized at 0.5 m in the game frame.
- Ohio's classification leaves trees in class 1. Planarity and region growing filter them out, so canopy over a roof does not count as roof.
- I checked One University Circle's height and completion year (2018, so it is in the 2019 flight) against the Wikipedia and CTBUH pages above. Google Street View was only used as a visual check; no data was taken from it.

## What changed

1. **`scripts/lidar-raster.py`** (new). Downloads about 3,900 EPT tiles over the build box and caches them in `scripts/.cache/`, which is gitignored. It writes the DSM and DTM rasters.
2. **`scripts/campus-lidar.mjs`** (new). For each OSM footprint it:
   - takes the ground as the 5th percentile of the DTM in a ring 1.2–4 m outside the walls;
   - finds planar roof regions in the interior, clusters them into levels, and picks the main level with a cost function;
   - detects pitched roofs (gable or hip) from the slope share, then measures the eave from the band along the walls and the ridge from the 95th percentile;
   - turns any level 2.2 m or more above the main roof into rectangle parts. It uses a greedy largest-rectangle search in the footprint's OBB frame, and clips each rectangle to the footprint;
   - turns ground-level voids of 60 m² or more that do not touch the edge into courtyards (holes).

   Buildings built after 2019 are skipped and keep their table or OSM height: Fayette, Noyes, ISEB, 1609 Hazel, Medley, Aura, The Artisan and its garage. The result is committed as `scripts/campus-lidar.json`, so builds work without the rasters.
3. **`contracts.ts`**: added `Building.parts?: BuildingPart[]` and `BuildingPart { poly, height, roof, roofHeight? }`.
4. **`build-campus.mjs`** (building/footprint section only): calls `lidarMassing()` after the buildings are assembled, packs `parts` as `pt`, and decodes them in the generated `campus.ts`.
5. **`buildings.ts`**:
   - `buildGeneric` draws each part from the main roof up, sharing the body's facade, colour, window grid and UV phase, with its own roof and colliders.
   - `createBuildings` sends PBL to the new massing landmark builder.
6. **Peter B. Lewis**:
   - `src/game/landmarks-massing.ts` (new) and `src/game/data/pbl-roof.ts` (made by `scripts/pbl-roof.mjs`).
   - The building is a 14 m brick body under a stainless-steel surface. The surface is the LiDAR first-return heightfield on a 1.5 m grid, smoothed, with skirts that fold down to the brick. It peaks at about 36 m.
   - It uses `steelColor` and the shared steel material, so it adds no draw calls.
7. **Results**:
   - 1,408 buildings measured; 414 taller parts and 520 roof shapes changed.
   - Median error per building fell from 1.87 m to 0.70 m.
   - Area-weighted error fell from 6.14 m to 1.09 m.
   - Examples: Glennan 41.2 m → 33 m main roof plus a 38 m block; One University Circle 13 m → 16 m podium plus the 70 m tower; University Hospitals gets 26 m and 42 m parts on its podium; Strosacker 8.4 m → 11.7 m plus 15.2 m.

`campus-buildings.mjs` was **not** edited. Its storey counts still set the facade window grid. LiDAR now overrides the height, roof and roofHeight after the table is applied, so the facts table can no longer contradict the measurement. This also keeps out of the way of the two agents editing the facade, material and feature fields.

Draw calls (Playwright, same camera spots, before → after):

| Spot | Before | After |
| --- | --- | --- |
| Case Quad (`quad`) | 355 | 360 |
| Case Quad (`quadw`) | 332 | 331 |
| Case Quad aerial (`caseq`) | 257 | 257 |
| Uptown | 198 | 191 |
| PBL | 192 | 191 |

The busiest spot is 360, under the 400 budget.

## What remains (ranked)

1. **Buildings changed since 2019.**
   - Natural History's new wing (2022–24) is not in the flight. The county gives 35 m for it, against 17 m measured on the old building.
   - Any later demolitions keep their 2019 shape.
   - A newer flight, or a per-building override list, would fix both.
2. **Some pitched houses still come out flat** with a taller part instead of a pitched roof. Examples: Glidden House, several Greek houses (Phi Kappa Psi / Delta Upsilon, Sigma Psi), Overlook House, Interfaith Center. These are steep, small, tree-shaded roofs where too few planar cells survive. A roof-plane fit (RANSAC over the two or four main slopes) would fix them.
3. **Parts are rectangles.** Curved or angled towers are approximated: Tudor Arms' tower, Severance's hall, the CMA atrium. A traced-contour part shape would be closer.
4. **The facts-table storey counts are now inconsistent with some heights.** For example, Celeste BRB measures 61 m but the table says 6 storeys. The window grid still uses the table. Someone who owns the facade fields should reconcile the storeys.
5. **The PBL steel uses one smooth sheet.** The real roof is separate overlapping ribbons with gaps. The brick body is a single 14 m prism, while the real brick rises higher in places.
6. **Glennan disagrees with the county:** 33 m measured, 25.5 m in the county footprint data. I kept the direct LiDAR measurement (one 970 m² planar roof at +32.4 m over median grade). It is worth a check on site.
