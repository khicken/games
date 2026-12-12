# CWRU Simulator: cars you can drive

Code: `cwru/src/game/life-cars.ts` (spots, models, driving, net), `player.ts` (`seat()`: the driver sits, nothing
else moves the player), `world.ts` (`setMovers`: cars are walls for everyone else), `camera.ts` (`setMinDistance`),
`audio-ride.ts` (engine). Test: `node scripts/car-test.mjs http://localhost:PORT/cwru`, and act-test's car E check.
Bikes and scooters: [cwru-bikes.md](cwru-bikes.md).

## What works
- **Spots from the street data, not guessed:** an empty stall 2.6 m beside a parked car of `STREET.cars` (lots are
  stall rows, about two thirds full), and the "p" lanes of `CAMPUS_EXTRA.lanes` (`parseSection`, + offset = right of
  the way; a lane left of a two-way street faces the other way). One every 30 to 34 m, none within 30 m of the spawn.
- **A spot must fit the circles the car drives with** (r 0.95 along the body) and have 9 m open ahead or behind, or
  it is skipped. With smaller probes cars spawned boxed in by a tree and had to be reversed out by hand.
- **Driving:** bicycle model, steering lock 0.6 rad / (1 + (v/7)^2), 11.1 m/s (40 km/h) on "road" surfaces, 5.6 off
  them, reverse 4, brake 7.5 m/s2. Each wheel stands on `heightAt` (so on the drawn street, 1.6 cm in the test); a
  step over 24 cm, stairs or water stop the car; smaller steps bounce the body (spring on y, wheels stay down).
- **Collisions:** seven circles (three r = half width, four at the corners) through `world.collide`; the push-out
  moves the car, speed into the wall is lost, a hard hit bounces back and shakes the camera.
- **Building footprints as well as colliders:** no body corner (plus 5 cm) may enter a footprint (grid of polygons,
  minHeight ones skipped). car-test now drives at the wall whose collider sits deepest inside the drawn wall.
- **Nobody is run over:** speed is capped to what stops 1.2 m short of anyone (NPC or player) in the car's path.
- **Getting out:** kerb side first (the side that is not "road"), then the other, then behind or ahead; never into a
  collider, water, stairs or more than 0.6 m up or down. At speed E brakes first, then gets out.
- **Net:** a remote driver is a remote player in anim "sit"; `{ t: "car", i, on, x, z, yaw }` says who got in and where
  the car was left. The car is put under the interpolated seat, so it moves as smoothly as bikes (0.4 s behind).
- **Draw cost:** four InstancedMeshes (three bodies, one for wheels), `userData.noCull`, refilled with the cars within
  260 m every 12 m of walking. Draw calls at the spawn 271 to 281 (275 before cars). Paint is per instance, but
  only where the model is pure white (a line in the vertex shader), so lights, glass and trim keep their colours.

## What failed first
- Letting `render-cull.ts` adopt the car meshes: it compacts the instance buffers to what is in view and sets `count`,
  so a car updated by slot vanished as soon as it moved, and colours got shuffled. Owners that move single instances
  must opt out (`userData.noCull`) or use `userData.cullSource` (no colours).
- A test that fronts the other window to read it: the driver's window blurs, input clears held keys, and the car
  coasts. Windows stay live unfocused; read the other one with `evaluate` and keep focus on the driver.
- Tinting the whole vertex colour by the paint (as the parked cars do): headlights came out blue or black.
- Colliders alone at walls: `polyColliders` (buildings-shape.ts) cuts footprints into 0.6 m scanline strips and merges
  strips within 12 cm, so on slanted walls the collider face is up to 0.3 m inside the drawn wall (5 % of long edges
  over 0.26 m, measured with a 2 cm probe). The nose then stopped 1 to 4 cm from the UH garage wall and car-test failed
  1 of 21 on d9161ca when it ended a little further in.
- Avatar's head through the roof with the seat 20 cm up: the sit pose adds 28 cm; the seat root is now at the floor.

## Facts
- Body sizes: sedan 4.7 x 1.82 x 1.47 m (wheelbase 2.75), SUV 4.75 x 1.9 x 1.72 (2.84), hatch 4.2 x 1.78 x 1.47 (2.6).
- Colours: white, black, grey and silver are most cars in the US; then dark blue, red, green, beige. No makes, no logos.
- 96 cars (the cap) on campus; lot spots first, then parking lanes.

## Guesses / not done
- No passenger seat (the seat is one `Seat` object per player; a second would need a "car" seat slot in the net state).
- NPCs do not step aside; the car stops for them. Cars left away from their spot go home after 4 min when nobody is near.
- Stairs block the car through `world.onStairs`; not in car-test (no stair at a street end near the spawn).
