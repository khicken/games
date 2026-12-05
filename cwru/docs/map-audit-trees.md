# Map audit: trees

How the campus trees were checked against real imagery and rebuilt (December 2026).

## What was wrong

The old map had 7,582 trees: 3,760 OSM tree nodes, 3,206 trees scattered by a random jitter over woods, parks and
lawns, and 578 street trees spaced along roads. Compared with the 2023 NAIP aerial and the county canopy map:

- **Trees where there are none.** The scatter filled open lawns at random. The middle of Wade Oval (an open lawn used
  for WOW and events) had trees in it, and so did the big fields and parts of the quads. The street trees were spaced
  evenly along every road, including stretches with no trees.
- **Missing trees.** Real canopy without OSM nodes was mostly empty: the edges of the Case Quad, the wooded slopes
  around the South Residential Village and Cedar Hill, the strips beside parking lots, and the Doan Brook valley.
- **Sizes not tied to reality.** Every tree drew its height from a random range, and crown width came from height.
  A young street tree and a 100-year-old oak looked the same.
- **Too many conifers.** 14% of trees were random spruces. The fall and spring county orthos show the campus is mostly
  deciduous, with evergreens in small groups (around NRV, the Village, some yards).
- **No species.** Fall color was a random palette per tree, so maples, oaks and honeylocusts all turned the same way.

## Sources

| Source | What it gave | License / use |
|---|---|---|
| OpenStreetMap `natural=tree`, `tree_row`, `natural=wood` | 3,760 tree positions, 5 tree rows, 38 wood areas. Almost no species tags (131 `leaf_type=broadleaved`, 1 needleleaved). | ODbL, already used by the map |
| Cuyahoga County Planning Commission Urban Tree Canopy (2017 land cover from LiDAR and imagery, made by the UVM Spatial Analysis Lab), `gis.cuyahogacounty.gov/server/rest/services/CCPC/Tree_Canopy_Change/MapServer` | Canopy mask at about 1 m. Primary input for where crowns are. | The service says the county "provides this geographic data ... as a free public service on an 'as is' basis". Only the derived mask (tree points) is stored, not the raster. |
| USGS NAIP 2023-05-26, 0.3 m, 4-band (`imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer`) | NDVI + brightness test that adds crowns missing from the 2017 data and sizes OSM trees. Visual checks of placement (overlay images). | Public domain (USDA FSA) |
| Cuyahoga County orthos `IMAGERY/2025_Fall_Aerial`, `2026_Spring_Aerial`, `2023_Spring_CIR_Aerial` | Visual check only: fall color mix, evergreen share, leaf-off structure. | Viewed only, nothing derived or stored |
| CWRU news on Tree Campus USA (CWRU has the designation since 2017) | No public tree inventory or species map was found. | Background |
| Davey Resource Group "Community ReLeaf" story map for Cleveland | Street tree inventories cover only Buckeye-Shaker and Cudell, not University Circle. | Background |
| Cleveland Tree Plan species notes | Street mix in Cleveland: Norway, red and silver maple, honeylocust, London plane, linden, callery pear, ginkgo, elm. | Background for the species weights |

No tree-level species data exists for campus, so species are assigned by context with weights that follow the NE Ohio
and Cleveland street-tree mix (see below). Street View could not be used: its terms forbid deriving data from it.

## How the trees are built now (`scripts/build-campus.mjs`, Trees section)

1. **Canopy mask.** CCPC 2017 canopy, plus a strict NAIP 2023 test (5x5 mean NDVI > 0.5, 7x7 mean brightness < 200,
   NIR > 150) for newer crowns, eroded by one cell. ArcGIS widens a 4326 export to square pixels in degrees, so the
   request size is 2299 x 2288 (matching the degree aspect) and the distance transform is anisotropic (0.75 m x 1 m).
   The NAIP classifier alone was not usable: dark lawns (Wade Oval) pass a loose NDVI test, so the loose mask is only
   used to size OSM trees whose trunks are already known.
2. **OSM trees keep their positions.** Crown radius comes from the canopy blob around the trunk; a trunk with no
   canopy in the mask is a young planting (r 1.6-2.8 m, 4.5-7 m tall). Crowns are capped at 0.75 x the distance to the
   nearest other tree.
3. **Fitted trees fill the rest of the canopy.** Greedy disc packing: take the deepest uncovered canopy cell (at
   least 2.6 m from the canopy edge), place a crown of that radius (up to 8.5 m), cover it, repeat. Trunks must not be
   in buildings, water, sports fields or parking, near streams, or on paths and roads.
4. **Height from crown:** 1.9 r + 3-6 m for broadleaves, 3 r + 2-5 m for conifers.
5. **Species by context:**
   - street (within 5 m of a road): honeylocust, maple, London plane, linden, ornamental, ginkgo, elm
   - wood (OSM wood or 72%+ canopy within 20 m): maple, oak, plane, linden, elm, a few spruce and pine
   - lawn: maple, oak, linden, elm, honeylocust, ornamental, a few conifers
   - small (crown under 2.8 m): ornamental, maple, honeylocust, linden, spruce, ginkgo, pine
6. Packed as 4 values per tree: x, z, height (negative for conifers), species index x 1000 + crown radius (dm).

Result: 12,684 trees (3,760 OSM, 8,886 fitted to canopy, 902 street) and 19.7% + 0.4% canopy cover inside the map box.

| Species | Trees | Shape family |
|---|---:|---|
| maple | 3,799 | round |
| oak | 2,304 | round |
| ornamental (crabapple, pear, redbud, magnolia) | 1,509 | small ornamental |
| linden | 1,173 | round |
| honeylocust | 997 | vase |
| elm | 758 | vase |
| spruce (spruce, fir, hemlock) | 698 | pyramidal conifer |
| plane | 609 | round, pale bark |
| pine | 454 | open conifer |
| ginkgo | 383 | columnar |

Conifers are now 9% of trees, mostly in the "small" and "wood" groups.

Side effect: placed lamp posts avoid tree trunks, so 23 of 2,318 lamps moved (18 new spots). No other map data
changed.

## Renderer (`src/game/world-trees.ts`)

- Six shape families: round (3 variants), vase (2), columnar (1), small ornamental (2), spruce (2) and pine (1).
- Each instance is scaled to its own crown radius and height, so one variant covers a sapling and a big oak.
- Crown vertex colors hold a neutral light ramp (cool shadow to warm sunlit). Species and season come from a
  per-instance color (`InstancedMesh.instanceColor`), and bark is tinted per instance (London plane is pale).
- Seasons:
  - summer: species greens (honeylocust and ginkgo lighter)
  - fall: maples red, orange or yellow; oaks russet and brown; honeylocust and ginkgo gold; lindens and elms yellow;
    planes tan; 10% of trees (20% of oaks) still partly green
  - winter: bare limbs, twig haze at distance, snow on branches; evergreens unchanged
  - spring: fresh greens, ornamentals in blossom (pink, white, magenta)
- Draw calls: 27 instanced tree meshes in every season (before: 27 in leaf, 21 in winter). Whole-scene draw calls at
  the six test spots stayed in the same range (about 170-300 before and after).
- Triangles: the 67% more trees cost about +0.5 M triangles in leaf (4.3-5.2 M at the test spots, before 3.6-4.3 M).
  In winter the twig haze is low-poly and the full-detail band is 20% smaller, so winter is back at the old level
  (4.5-5.3 M, before 4.2-5.5 M).

## Checks

- Screenshots of Case Quad, Mather Quad, Wade Oval, Euclid Ave, NRV and SRV in summer, fall, winter and spring were
  compared with the NAIP aerial and the county fall/spring orthos. The middle of Wade Oval is now open lawn, as in the
  aerials. Overlay images (trees drawn over the 2023 aerial with building outlines) were used to check positions at
  Case Quad and Wade Oval. Screenshots are not committed.
- `npx tsc --noEmit` passes.
- `interior-test.mjs` 33/33, `stairs-test.mjs` 12/12, `play-test.mjs` passes (61 fps, 333 calls).
- `act-test.mjs` 47/49. The two failures ("finish is announced in the other player's chat", "round ends with a
  result") also fail on the old trees on the same machine (43/49 there). The speed checks in this test are timed in
  wall-clock seconds and swing between runs when other browsers share the GPU.

## Open items

- The 2017 canopy comes from leaf-off LiDAR and undercounts some deciduous crowns in the Case Quad. The NAIP test adds
  only 0.4% because lawns and crowns overlap in color.
- Species are inferred, not mapped. If CWRU Facilities publishes its tree inventory, the species step can read it.
