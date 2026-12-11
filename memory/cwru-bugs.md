# CWRU Simulator: bugs that came back, and why

Read this before touching squirrels, rabbits, bikes, scooters or anything that stands on the ground.

## Checks (dev server up, from cwru/)
- `node scripts/squirrel-probe.mjs <url> 10` watches all 34 squirrels frame by frame at 4 places, fall and winter. Fails on
  hopping on the spot, twitching, spinning, jitter, sinking, floating, roads, water, walls.
- `node scripts/wheels-test.mjs <url>` measures every docked vehicle and a ridden bike / scooter / board on slopes.

## One ground
- `world.heightAt(x, z)` is the surface you SEE (terrain, drawn paving, stair treads). Paving is drawn 3 to 27 cm above
  the terrain; using bare terrain height sinks feet and wheels into paths. `world.floorAt(x, z, y, r)` adds walls, steps
  and furniture up to y + 0.45.
- If a path's drawing offset changes (world-paving.ts), its height must come from the same place. Do not copy the number.

## Squirrels ("tweak in the ground and crashloop")
- Cause of the loop: positions were Float32. A hop ended when the distance left was under a tiny number, and Float32
  rounding left it a hair over, for ever: they bounced in place (34 of 34 stuck after 25 s). Positions are Float64 and
  arrival has a 3 cm tolerance and a 12 s give-up. Never end a move on an exact distance.
- Twitching: states flipped every frame at a threshold (flee / calm). Each change now has a cooldown.
- Buried: poses tip the body about its middle, so nose-up put the back paws 4 cm under. Lift by what the pose digs.
- `vertical` (climbing) must be cleared on every way off a trunk, or the body stays tipped head-down into the lawn.
- Hops follow distance moved, not time, and the height is eased, so a body cannot bounce without going anywhere.

## Rabbits
- A creature faces (-sin yaw, -cos yaw). The hop code used (cos yaw, sin yaw): they jumped sideways.
- When no spot is free the old code went to the last one tried (road, pond, wall). Stay put instead.

## Bikes, scooters, boards
- The ridden mesh was placed before player.update, so it trailed a frame (12 cm at 7 m/s). `bikes.pose()` runs after it.
- The rest is in [cwru-bikes.md](cwru-bikes.md).

## Sign in with Case
- Removed on purpose, all of it. Do not bring back auth routes, badges or sign-in buttons.
- Local dev tests: editing src/ while a test runs hot-reloads the page and breaks the test.
