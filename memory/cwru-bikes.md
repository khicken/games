# CWRU Simulator: bikes, scooters, boards and their racks

Code: `cwru/src/game/life-wheels.ts` (how a ride stands), `life-racks.ts` + `life-rack-sites.ts` (racks), `life-bike.ts`,
`life-vehicles.ts` (models), `player.ts` (riding).

## What works
- **Test what is drawn, not `heightAt`.** `scripts/drawn-surface.mjs` renders terrain, pavement, stairs and rack pads from
  above into a float target. `scripts/wheels-test.mjs` holds both wheels of every docked, ridden and remote ride, and of
  2.2 million spots all over the map, to at most 2 cm in and 4 cm over it. Add new ground meshes to its `ground()` list.
- **Ground layers** (`ground-layers.ts`): the terrain is pushed back in the depth buffer and each layer on it a little
  less. Never pull a layer forward (negative polygonOffset): seen from low down, pavement then covers the bottom 3 to
  6 pixels of every wheel and shoe. That was the owner's "bikes clip into the ground", and no height test can see it.
- **A wheel is a circle.** Its rim meets a kerb 20 cm before its middle does. `wheelStance` rests 13 points of each rim
  on the ground, and again with the pitch when it is steep.
- **Ease, then clamp.** Height and pitch are smoothed, but `settle()` lets a wheel lag only 1 cm in or 3 cm over.
- Rack spots: the flattest place near the real one (1 cm of slope = 25 cm of walking), way in facing the nearest walk.
  `fits()` keeps off walks, 2.4 m from door fronts, 14 m from the spawn and from the middle of Case Quad, clear of other racks.

## What failed first
- Measuring against `heightAt`: everything passed while the wheels looked sunk (depth offset, 1.2 cm of tire below the
  model's ground line, paint up to 5 cm above the asphalt over crests, pavers missing from `paving`).
- Lifting docked rides onto a plate's plane: up to 6 cm in the air. Each slot now takes its own ground; pads are draped.
- Letting the whole skateboard lean: its wheels went 2 cm in. Only the deck leans.
- Docks with charging posts, lime plates and lit cubes on poles: no such thing in Cleveland.
- After the LiDAR refit the map check failed (0.22 %): street paint laid by the new drape (`RibbonBuilder.quad` on the
  ground) never reached `laid`, so `heightAt` missed it (5 cm). Anything a builder draws must also go to `laid`. The
  test prints its worst 20 m cells; read them before blaming the terrain (9 m "in the ground" = a wheel under a bridge).
- Stair cheek walls (stairs-body, not in `heightAt`) were most of what was left: (-240,-120), (-620,-400); place gave them colliders (1ace544).
- The HUD pill said "Bike rack" with scooters beside it: it now counts both ("Bike rack · 16 m · 6 bikes · 2 scooters").

## Sources (read 2026-12-11)
- https://www.clevelandohio.gov/transportation-mobility/shared-mobility : two operators only, **Bird** (silver, blue or
  black scooters, blue e-bikes) and **Veo** (black with blue). No bike share with docks. Scooters 3 am to midnight. Park
  between white lines or at the blue racks, 6 ft of walk left free.
- https://www.clevelandohio.gov/transportation-mobility/shared-mobility-hubs and
  https://cuyahogacounty.gov/sustainability/initiatives/bike-and-scooter-share : 90+ hubs since 2025, blue inverted-U
  racks and a sign with the rules. Positions: the county's ArcGIS layer "Cleveland and Cuyahoga County Shared Mobility Hubs".
- https://case.edu/sustainability/campus/transportation (and .../e-scooters-e-bikes): over 150 racks, "adjacent to almost
  every building"; e-scooters park at a bike rack, never indoors. Case Quad is walk-only (2023), Mather Quad since 2025.
- https://case.edu/sustainability/sites/default/files/2024-01/Quad%20Map%20Bike%20Racks.pdf : 14 racks on the Quad.
- OpenStreetMap `amenity=bicycle_parking`, about 105 nodes, in `scripts/.cache/op-*.json`; the tag gives the shape.

## What is in the game
- 36 racks with rides in them (`RACK_SITES`; the order is shared over the net, at most 8 places each). 18 bike racks are
  at mapped spots; OSM `stands`/`safe_loops` = galvanised inverted-U hoops, two bikes a hoop; `rack`/`wall_loops` = the old
  rail rack (the owner said it was OK); `wave` = one bent tube (by Kent Hale Smith, (101,36)).
- Scooters on campus stand by bike racks, on a pad with white lines and a small blue sign. City hubs with blue hoops and
  a rules sign: CLE206 (392,-695), CLE208 (-283,29), CLE211 (-617,-816), CLE214 (301,-1328). Black scooters with blue, no logo.
- The other mapped racks are plain hoops without bikes (`bikerack` props, world-props.ts).

## Guesses
- Galvanised steel, the concrete pads and the small signs on campus: no source says. The blue of the hub racks is by eye.
- Veale Center and think[box] racks (not mapped). The ride bikes are CWRU blue: there is no such bike share.
- Where a real spot has no room in the game the rack moves: Eldred 12 m (Quad middle kept open), KSL 11 m, PBL scooters 18 m.
- A rider who stops keeps both feet on the pedals.
