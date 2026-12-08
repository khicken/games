# Map audit, round 2: missing objects and recognizable campus assets

Agent: `assets`. Branch: `cwru-assets`.

The new code lives in these files:
- `scripts/campus-street.mjs`, which is run from a section at the end of `build-campus.mjs`;
- `src/game/data/campus-street.ts`, its generated output;
- `src/game/world-art.ts`;
- `src/game/world-street.ts`;
- `src/game/world-props.ts`, which is the hook-up.

## Inventory (before this round)

The items are ranked by how quickly a student would notice them.

| Item | State before | Evidence |
|---|---|---|
| Public art | **Wrong.** All of the roughly 100 OSM `tourism=artwork` nodes rendered as the same small generic seated "Thinker" statue on a plinth. Steggie, Judy's Hand, the Michelson-Morley sculpture, the painted rock and the CMA Thinker were all identical. | Before shots `before-steggie.png`, `before-mm.png`, `before-rock.png` and `before-thinker.png`. OSM nodes: Thinker 4106350897, Steggie 7973678337, Michelson-Morley 9113862573, Painted Rock 9101914887 / 9078224524, memorial rock 9078224527, Judy's Hand 8403724377. |
| CWRU 3D letters at Euclid and Adelbert | **Missing.** | The letters were installed in January 2025. They are blue and gray, steel with aluminium plating, and sit on a 38 ft base: https://signalcleveland.org (CWRU letters story). Also covered by case.edu "Vision" signage news (the gateway at Euclid/Adelbert, and 8 ft letters on the Binary Walkway). The position was checked on the NAIP 2023 aerial (`ref-letters.png`). |
| Traffic signals and mast arms | **Missing.** There were no signals anywhere, even at Euclid/MLK, Euclid/Adelbert or Mayfield/Euclid. | OSM `highway=traffic_signals` has 48 nodes in the box. |
| Blue-light emergency phones | **Missing.** | CWRU lists 300+ call boxes and 40+ pedestal towers: https://case.edu/publicsafety/ (Blue Light Emergency Phones). OSM `emergency=phone` has 101 nodes, of which 61 are freestanding outdoors once wall boxes are dropped. |
| Parked cars in surface lots | **Missing.** Every lot was empty asphalt. | OSM `amenity=parking` areas; NAIP shows the lots full on a weekday (`ref-lot.png`). |
| Fences, walls, hedges, bollard rows | **Missing.** | OSM `barrier=*` ways: fence, wall, hedge, retaining_wall and bollard rows. |
| Light-pole banners | **Missing.** | case.edu "Vision" signage: blue CWRU banners on light posts along the campus streets. |
| Uptown storefront signs and awnings | **Missing.** The buildings had no shop identity. | OSM `shop=*` and `amenity=restaurant/cafe/fast_food` nodes, e.g. Chipotle and D.P. Dough. |
| Picnic tables and café seating | **Missing.** | OSM `leisure=picnic_table` and `amenity=*` with `outdoor_seating`. |
| Hydrants, post boxes, flagpoles, clocks, single bollards | **Missing.** | OSM point nodes. Hydrants are sparsely tagged in OSM, so some are synthesized. |
| HealthLine stations | Present (`landmarks-street.ts`). | Not changed. |
| Crosswalks | Present (ground agent, path flag 2). | Not changed. |
| Scooter docks, benches, lamps, bins | Present. | Not changed. |
| Veale and Severance garages | Buildings, which belong to the buildings agent. | Out of scope. |
| Fountain of Eternal Life, Peace statue, Free Stamp | Outside the map box (downtown). | Skipped. |
| Parking meters / street parking | Only 3 to 6 `parking:lane` ways are tagged in OSM. | Skipped (not reliable). |

## What changed

### Public art (`world-art.ts`)

All art is merged into one mesh (`art-pieces`, 1 draw call). `artKind()` in `campus-street.mjs` classifies each OSM artwork by name and type into a specific model:

- **The Thinker** (Rodin cast, CMA south steps). It is bronze-dark, seated with its chin on its hand, on a tall marble plinth, and faces south toward the lagoon.
- **Steggie.** The green CWRU stegosaurus with back plates, at about ×1.4 the earlier size.
- **Judy's Hand.** A silver hand about 25 ft tall, palm down, with the heel 7.5 ft off the ground, resting on four fingertips.
  - Source: case.edu "Judy's Hand" article.
- **Michelson-Morley.** A stone stele with a bronze plaque.
- **The painted rock.** Coarse, multi-coloured paint patches.
- **Memorial and boulder rocks.**
- **Other kinds:**
  - the *Acrobats*, Smith, sundial and lions;
  - the zodiac medallions;
  - carvings;
  - abstract steel pieces, which are varied by hash, for the rest.
- **The CWRU letters.** Extruded C-W-R-U, with blue faces and aluminium backs, on an 11.6 m base. They read correctly from Euclid Ave. They were placed by hand at (-80.5, -191), checked on the NAIP aerial.
- **Skipped:** murals, historic districts, memorial benches and park labels. These no longer produce statues.

### Street furniture (`world-street.ts`)

The street furniture is built as a few merged meshes plus two InstancedMeshes:

| Mesh | Kind | Contents |
|---|---|---|
| `street-solid` | merged | all opaque furniture |
| `street-lenses` | merged, unlit | signal heads, blue-light beacons, clock faces |
| `street-signs` | merged, canvas atlas | street-name blades, banners, shop signs |
| `street-fences` | merged, alpha-tested | picket and chain-link fences |
| `parked-cars`, `parked-suvs` | InstancedMesh | parked vehicles, culled around the player |

- **Traffic signals.**
  - Signal nodes are clustered into 41 intersections.
  - Each approach gets a far-side mast-arm pole: arm length from the road width, 1 to 3 heads, a pedestrian head and a push button.
  - Each arm carries a **green street-name blade with the cross-street name**.
  - 148 poles in total.
- **Blue-light phones.** 61 navy pillars with a white band, a yellow call panel and a blue beacon lens that glows at night.
- **Parked cars.**
  - 2,460 stalls are laid out on a 2.6 × 5.3 m grid inside surface lots. The grid is aligned to each lot's longest edge.
  - Stalls are rejected where they hit buildings, paths or trees.
  - Occupancy is 62%, or 78% for private lots.
  - About one car in three is an SUV.
  - Cars use per-instance paint colours and are culled to a radius around the player (140 to 420 m by quality).
- **Barriers.** 4,859 two-metre pieces of iron fence, chain-link, wood fence, wall, hedge and bollard rows. Gaps are left where footpaths cross.
- **Banners.** 271 blue "CWRU" banners on campus-core lamps along named streets.
- **Storefronts.** 64 named shops and restaurants (Uptown, Euclid, Cedar-Fairmount). Each gets a coloured sign board with the name and an awning, on the building wall facing the walk.
- **Small furniture.** Picnic tables (90), café tables (90), hydrants (287), post boxes (10), flagpoles with US flags (8), street clocks (3) and bollards (11).
- **Colliders.** All furniture has AABB colliders, added through `Props.colliders`.

### Data (`build-campus.mjs` end section, plus `campus-street.mjs`)

- `campus-street.mjs` runs its own Overpass query, cached in `scripts/.cache`, and writes its own output file, `campus-street.ts`, so that `campus.ts` is unchanged.
- `build-campus.mjs` only gained an 8-line section at the end that calls it.

## Draw calls

Measured with `scripts/building-shots.mjs` at 1280×720 with high quality. The two required views:

| View | Before | After |
|---|---|---|
| Case Quad aerial (`quad`) | 350 | 363 |
| Uptown (`uptown`) | 179 | 185 |

Other views: Case Quad oblique (aerialq) 271 to 285, Mather 220 to 231, Thinker 171 to 184, Steggie 175 to 185, Michelson-Morley 313 to 319. The busiest view stays under the 400 budget at about 60 fps. The contact sheet is in shots/assets/contact-sheet.png (gitignored). Triangles rose by about 0.7M, mostly from fences and hydrants.

## What remains (ranked)

1. **Street-solid vertex count (about 900k).** The fence posts and the 287 synthetic hydrants dominate. LOD or instancing for the hydrants would cut this.
2. **Lamp style.** The game's lamps are generic black acorn lanterns. CWRU's quad lamps should be checked against photos; this was not changed.
3. **Shop signs.** The shop signs are generic boards. Real logos and colours (Barnes & Noble / CWRU Bookstore, Constantino's, Chipotle red) and the Uptown glass storefronts belong partly to the buildings agent.
4. **Circle Link / Greenie shuttle stops.** These are not in OSM. They need hand placement from the CWRU shuttle map.
5. **Street parking.** Street parking along Euclid, Bellflower and Juniper is not in OSM, so cars only appear in lots.
6. **Bike lockers and news boxes.** Not in OSM; would need hand placement from Mapillary.
7. **Adirondack chairs on the quads.** These are seasonal and not tagged in OSM.
8. **Further art pieces.** More art pieces could get bespoke models. The 48 "abstract" pieces are generic steel shapes.

## Sources

- OpenStreetMap via Overpass (ODbL). Node IDs are listed above.
- USGS NAIP 2023 aerial: `scripts/.cache/naip-rgb-2299x2288.png`.
- case.edu:
  - Judy's Hand article;
  - the "Vision" signage and wayfinding pages;
  - Spitball's return to Case Quad;
  - the Blue Light Emergency Phones page.
- signalcleveland.org: the CWRU letters installation (January 2025).
- The Observer (CWRU student paper): the memorial rock.
