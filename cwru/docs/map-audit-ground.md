# Map audit: rail, bridges, terrain, passageways

The complaints were missing train tracks and bridges, missing terrain, and missing staircases and passageways. This
file lists what was wrong, why, what was built, and where the facts came from.

## What was wrong, and why

| Problem | Cause |
| --- | --- |
| Rails dipped about 5 m into the streets under every rail bridge | The DEM (Mapzen Terrarium tiles, USGS 3DEP bare earth here) has bridge decks removed. It reads street level under the Red Line, Norfolk Southern (NS) and CSX bridges over Cedar, MLK, Mayfield and Euclid. Rails were draped on that ground. |
| Mayfield and Euclid looked level with the embankment, with no underpass | The 10 m source data smears the narrow underpasses half shut, so the streets looked level with the embankment. |
| No bridges, only flat ribbons | `bridge=yes` was kept as path flag 4, but nothing used it. Each bridge was drawn as a ribbon on the ground below. |
| Tracks were a grey 3.2 m strip with two draped lines | `world-paths.ts` drew rail as a ballast ribbon plus two thin ribbons. It had no sleepers, rail profile, overhead wire or embankment. |
| No station platforms | `railway=platform` areas were dropped. One station roof was a "Rapid Station" building box over the tracks. |
| Skywalks missing | `man_made=bridge` outlines (Wyant Gateway, two Skywalks) were not read. |
| Retaining walls missing | `barrier=retaining_wall` (27 ways) was not read. |
| Covered walkways drawn as plain sidewalks | `covered=yes` on footways was ignored. |
| Road bridges over the rail cut were at cut level | The Adelbert Rd, Cornell Rd and Stokes Blvd bridges were drawn on the ground in the cut. |

Tunnels: inside the map, `tunnel=*` is only on culverts and three short `building_passage` ways.
- The culverts are University Circle Culvert and the Doan Brook culverts. The streams pass already skips them, which is correct.
- The building passages are `409110146`, `409110147` and `454943914`. They run through buildings, so a doorway or passage cut there belongs to the building agents.

There are no road or rail tunnels in the area. The other below-grade crossings are the rail underpasses above.

## What was built

### Build pipeline

`scripts/campus-ground.mjs` is called from `build-campus.mjs` at the end of the streams/terrain section. The steps:

1. **Rail-top profile per line** (NS, CSX, RTA). Take the highest ground within 30 m along the line, apply Gaussian
   smoothing (σ 12 m), then add 0.55 m. Every rail vertex gets a baked height (`pathY`).
2. **Rail bed.** The terrain is flattened onto the bed, 3.4 m each side, with 1:1.8 side slopes for embankment or cut.
   Bridge spans are left alone.
3. **Underpasses.** Streets and walks under rail bridges are carved to real clearance: 4.5 m for roads, 2.7 m for
   walks. Each carve has a 9 m flat run and then 7% grades.
   - Mayfield and Euclid drop up to 5.7 m.
   - MLK drops 4.8 m.
   - The Little Italy station photo shows a "12'6"" (3.8 m) clearance sign on the Mayfield girder. Our deck clearance
     is about 4.9 m, because the deck is 1 m thick and the street sits about 6 m under the rail top.
4. **Bridge chains.** OSM splits most bridges into several ways, so ways that share ends are joined into one chain.
   Each chain gets a deck line between its two abutments.
   - A road over the rail is raised to 5.9 m above the rail top.
   - Walks over streets get 2.6 m clearance.
   - Approach embankments are filled at the chain ends.
   - Chains that end up at grade go back to plain paths. That is 16 of them: OSM over-tags garage ramps and culverts.
5. **Platforms** sit 0.95 m above the rail top. The "Rapid Station" box over the Cedar-University platform becomes a
   canopy 3.4 m above the platform.
6. **Skywalks:**
   - The floor (y0) sits at least 5.2 m above the lowest ground under the skywalk.
   - The roof is 3.4 m above the floor (y1).
   - Footways at least 60% inside a skywalk get flag 64 and are not drawn.
7. **Retaining walls** run along their OSM line. Each wall is 0.3 m higher than the high side and goes 0.4 m below
   the low side.

New path flags:
- 16: electrified (catenary)
- 32: covered walkway
- 64: inside a skywalk

Build log from the last run:
- 42 bridge decks; 16 chains went back to at-grade paths.
- 66 underpass carves and 15 approach fills.
- 5,517 rail-bed cells.
- 2 platforms, 1 canopy, 3 skywalks, 27 walls.
- Terrain range −23.4 to 50.6 m.

### Runtime

- **`world-rail.ts`**
  - Track: ballast bed, 26,783 instanced sleepers and two steel rails, all on the baked rail-top profile.
  - Red Line catenary: poles every ~55 m on the side away from the neighbouring track, cantilever arms, contact wire,
    and messenger wire with sag and droppers. Poles are left off bridges.
  - Both station platforms: tactile yellow edges on the track side, end stairs where the ground is within a short
    flight, glass shelters on Little Italy, and the canopy on posts at Cedar-University.
- **`world-bridges.ts`**
  - Rail bridges: steel through-girders with a red pipe railing, matching the Little Italy and Mayfield photos.
  - Road bridges: concrete deck, girders and parapets.
  - Foot bridges: steel railings.
  - Supports: abutment walls where the deck leaves the embankment, with side skirts over the fill. Piers are at most
    about 16 m apart and kept clear of any street, walk or track below.
  - OSM bridge ways stop short of the real abutments, so free deck ends carry on level until they land on ground at
    deck height.
  - Also builds the retaining walls, the three skywalks (glazing, mullions, spandrels) and the covered-walkway canopies.
- **`world-paths.ts`** lays bridge ways on their deck heights instead of the ground, and no longer draws rail.
- **Collision.** Decks, girders, parapets, railings, piers, walls, platforms, stairs and posts are thin AABB tiles in
  the existing hash. `collide()` ignores boxes above the head, so you can walk over a bridge and also under it.
  This adds 13,570 colliders, for 57,659 in total.
- **Draw calls.** The new meshes add 8 objects: 5 rail and 3 bridge. The test reads 205 to 207 calls at the Cedar-University
  view, against a budget of 400.

### Known limits

- NPCs follow `heightAt` (terrain), not decks. One crossing Adelbert would walk down in the cut. Their routes are not
  checked against bridges yet.
- Building passages (`tunnel=building_passage`) need openings in the building shells, which belong to the building
  agents.
- Station entrances inside the station buildings are not modelled. Platforms are reached by the end stairs.

## Sources

### OpenStreetMap (Overpass, cached in `scripts/.cache`)

- **Rail lines:**
  - RTA Red Line `111694361`, `118714288`, `155154650`, `250954707`, `398376050`.
  - NS Lake Erie District (the former Nickel Plate) `91490540`, `417039232`, `91490572`.
  - CSX Cleveland Short Line `91490606`, `417393554`, `91490552`.
  - All tagged `electrified=contact_line` (Red Line only), `embankment=yes`, `gauge=1435`.
- **Rail bridges:**
  - Cedar / MLK: `111694366`, `349344748`, `398260892`, `398260895`, `88394809`, `88394816`, `88394823`,
    `88394767`, `417039194`, `417039222`.
  - Mayfield: `118714292`, `398376049`, `91490582`, `417039430`, `91490519`, `417393558`.
  - Euclid: `155154648`, `398376086`, `91490608`, `417039244`, `91490490`, `417367251`.
- **Road bridges over the rail:**
  - Adelbert Road `91490534`.
  - Cornell Road `91490595`.
  - Stokes Boulevard `88394859`.
- **Platforms:**
  - Cedar–University `521644462` (covered, shelter).
  - Little Italy–University Circle (railway=platform at x≈638, z −524 to −633).
- **Skywalks** (`man_made=bridge`): Wyant Gateway, Skywalk ×2; corridor `452112883`.
- **Retaining walls:** 27 ways, e.g. `174917283` along the Red Line north of Mayfield.
- **Covered walkways:** e.g. `460216991` at Cedar–University.

### Wikimedia Commons (geosearch, viewed at 800 px)

- `Little_Italy-University_Circle_Rapid_Station_September_2015.jpg`: steel through-girder over Mayfield with a red
  pipe railing, the platform on an embankment, and the catenary.
- `Mayfield_Road_station_(2019).jpg`: the same girder from Mayfield, with a "12'6"" clearance sign, steel columns
  under the span, and the station's stair and elevator block beside it.
- `CSX_444_(16215950006).jpg`: ballast, sleepers and the double CSX track on the embankment by University Circle.
- Two Cleveland style references, not confirmed to be in University Circle:
  - `Cleveland_(14779716967).jpg`: a rail-viaduct underpass with steel columns between the road and the sidewalk and a
    stone-block abutment. This set the pier and abutment style.
  - `20040323_64_CSX_Cleveland,_OH_(7121099889).jpg`: Red Line catenary over the shared RTA/CSX corridor, with steel
    masts, cantilevers and light ballast.

### Terrain

- USGS 3DEP bare earth, via Mapzen Terrarium z15 tiles.
- Raw DEM profiles along each bridge (`cross.mjs` in the audit scratch) showed the decks missing: the ground under
  the Mayfield bridges reads ~−1.9 m against an embankment at ~3.8 m.

## Tests

`node scripts/ground-test.mjs [baseUrl]` walks these routes and checks the meshes and the draw-call budget:
- Over the Adelbert Rd bridge, staying on the deck mid-span, 6.4 m above the cut.
- Under the Mayfield Rd rail bridge, staying on the street.
- Along the CSX track over the same bridge.
- Up the end stairs onto the Little Italy platform.
- Along the Cedar–University covered walkway.
