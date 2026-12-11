# Trees and seasons (CWRU game)

Last updated 2026-12-11.

## What works
- Measured trees (laser survey for heights and crowns, map trunks for positions). Anything placed by rule looked out of place.
- A trunk as one circle at chest height, at its drawn size. Running past with a shoulder on the bark keeps 4.4 of 5 m/s (3.2 before, and some full stops).
- Greenery that slows you but never blocks: a run drops from 5.0 to 4.1 m/s under low boughs and 3.4 through a hedge; a walk from 1.8 to 1.6.
- Bending twigs in the vertex shader from five bodies. Drawing every other frame with and without the bend, the difference was 0.2 ms or less, with no extra draw calls. Compare inside one page: two separate runs differed by 3 ms from other programs on the machine.
- `node scripts/brush-test.mjs http://localhost:PORT/cwru` plays it with real keys (6 minutes).

## What failed first
- Square trunk boxes at least 0.6 m wide, even round a sapling: corners stopped you dead, and bike riders stuck.
- Hedges as boxes: nobody got through any of five.
- A leaning trunk as two joined pieces: the notch between them traps the player. One circle does not.
- The camera pulling in at every trunk: it jumps. Now only a trunk wide enough to hide you moves it, and wood close to the lens fades.
- Giving hedges their own mesh to bend would cost draw calls: they share one with walls and benches, so their vertices carry a negative red that the shader turns back.

## Where the game's trees come from now
- Before: 12,774 trees packed in campus.ts. About 3,760 were trees mapped in OpenStreetMap; roughly 9,000 were filled into a 2017 canopy picture or spaced along streets by rule, with random species. Those are the ones that looked out of place.
- Now: 14,230 trees in `cwru/src/game/data/trees.ts`. 3,321 are mapped trunks with a measured crown, 10,550 are crowns measured from the air, 359 are young trees mapped after the survey. Every height and crown width is measured (young ones are given 4-5 m).
- world.ts puts `TREES` in place of campus.ts's list. campus.ts may stop packing trees.

## Sources
- USGS 3DEP LiDAR, Ohio statewide, flown November 2019 (public): heights and crowns. Very sure, but seven years old.
- Cuyahoga County aerial photos 2023-2026 (gis.cuyahogacounty.gov, IMAGERY): used to drop trees that are gone (807) and to read leaf colour by season. Sure about removals on bare ground; less sure under other crowns.
- OpenStreetMap tree nodes: 87% sit on a LiDAR crown. Trustworthy trunks.
- iNaturalist research records within 10 m (173): species for those trees.
- Wade Lagoon cherries: https://www.clevelandart.org/articles/find-art-among-cherry-blossoms
- Planting and removals: https://case.edu/news/campus-planning-and-facilities-management-begin-tree-planting-across-campus (June 2026, 27 trees), https://case.edu/news/invasive-trees-be-removed-campus (2025), https://case.edu/nordgreenway/about-greenway (275 new, 150 kept).
- Tree Day list of historic trees: https://cwru-ksl-scalar.s3.amazonaws.com/archives/media/22WT_List_of_Trees.pdf
- No public species inventory was found for campus or the city.

## Species: how sure
Known for about 180 trees. Evergreen or not is read from winter photos (good). The rest are inferred from crown shape and the colour in October, November and April photos: the family is often right, the exact species is a guess.

## Rules
A trunk is never on a building, road, walk, steps, court, water, rail, doorway strip (3.5 m out from each of 453 doors) or car park (unless mapped there), no two trunks within 1.5 m, and no crown goes more than 0.5 m past a wall. Built walls beyond the map outline (porticos, wings) and roofs overhead count too.

Re-run after campus.ts or doors.ts changes (seconds):
`node scripts/build-trees.mjs && node scripts/tree-audit.mjs` (audit exits 1 on any fault, or if the map reads as empty).
If building models grew, first `node scripts/trees-built.mjs http://localhost:PORT/cwru` (1-2 min, one Chrome).
Screenshots: `node scripts/tree-shots.mjs BASE OUTDIR spots dates`.

## Season by date
`src/game/season.ts` is the only source. `seasonAt()` gives lawn, grass blades, hedge, shrub, ivy and flower-bed colours; `foliage(species, j)` gives a tree's leaves, colours and litter; `currentSeason()` is the old four-way name. `?date=2026-10-20` overrides today.
Timing (Cleveland, from general phenology; about a week either way): cherries and pears mid/late April, crabapple and redbud late April to mid May, oaks last out in mid May; honeylocust yellow late September, maples mid/late October, ginkgo gold and down at once in early November, oaks russet to late November. By Dec 10 about 60% of oaks are bare and the rest keep a thin scatter.

## Branches and hedges (`world-brush.ts`)
Solid: trunks, and limbs at least 15 cm thick between shin and head. Everything else gives. Low quality: same collision, no bend. Remote players bend twigs too (the nearest four within 30 m). Leaves drop from autumn trees, snow puffs off when it lies. The rustle is synthesized and very quiet; the game has no recorded clips.

## Still wrong or guessed
- Street hedges are plain green blocks; they tilt away from you rather than part. The shadow of a bent bough does not bend.
- Greenway and June 2026 plantings are only in if OSM has them.
- Places now under new buildings were cleared by footprint; trees felled since fall 2026 would still show.
- The white pine tops seen near Severance in clear weather could not be reproduced. Likely cause: boughs kept melting snow after the lawn had lost it; they now clear together.
