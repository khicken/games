# Spider-Man status (22 Dec 2026, PC with Chrome, medium quality, 1280x720)

## Fixed
1. First spawn: the start yaw put the camera above and against a rooftop stair hut (drawn, no collider), so the hero was
   hidden or cut off. The camera now starts behind the hero, facing the open side.
2. A timed-out race never showed "RACE FAILED": the cache signal, crime or getaway banner replaced it in the same moment.
   All three now wait 3 s.

## Small fixes, 23 Dec (branch factory/spiderman-fixes)
From the playtest and three code reviews. The full list with what is still open: `memory/spiderman-review.md`.
- Fixed: Holiday Lights fuse in a building; gamepad in menu panels, pad names on tutorial and tips, hold d-pad left
  to skip; tutorial door marker under an objective; photos through buildings; title at 844x390; "Car escaped" for an
  unjoined chase; boss bar, objective and banner order at defeat; hold R ends a challenge or race; Shocker blast
  warning; takedown prompt and shots after going down; swing ring and spider-sense every frame; frame loop guard;
  audio in a hidden tab; refused mouse lock; texts, double XP and double cheer.
- One thrown error did not freeze the game (the next frame was already requested). A module that threw every frame
  did: 0 renders in 500 ms before, 31 after.
- Reach check (fuses, givers, cats, pizza, balloons, birds, drones, rings, caches, photo points, backpacks, races):
  only the one fuse was inside a building.
- Not proved: real gamepad, phone, browser pointer lock, sound by ear. HUD prompts still show keys on a gamepad.

## Coordinator batch, 23 Dec (headless Chrome, 960x540)
- Camera no longer turns while A, D or a sideways stick is held (3 s of D: 314 degrees before, 0 after). Forward movement
  and leftover momentum still turn it. Pitch still settles.
- Kingpin and Shocker recover ring: spider-sense and its sound 0.5 s ahead (damage 61-103 ms after before, 546-602 after).
- Tutorial step 4: compass, waypoint and Next up point at the nearest shop door.
- Rhino grab: one LMB press while the cursor is in the green (1.7-2.4 s of 3.2 s). Presses in the first 0.35 s are ignored.
- Auto graphics: only if no quality was ever picked. Median frame over 1/55 s for 3 s: low preset, then pixel ratio 0.6.
  Never saved. If neither step makes frames faster (a 30 or 50 Hz screen, a battery saver), both are put back and it
  stops watching: such a screen sees about 13 s of lower graphics once a visit. Checked with a capped
  requestAnimationFrame (canvas 1280, then 960, 768, back to 1280) and a simulated slow computer (stays at 768).
- First game (no save): late-afternoon start, then runs on. A visit without Play now leaves no save.
- Night rim light on the hero suit (`hero-suit.ts`); zero in daylight.
- Title orbit turns back before a rooftop stair hut (`city.huts`, title view only). The pause view still orbits fully.

## Tried and dropped
Camera-only boxes for the stair huts (`city.camBoxes`). Beside a hut the hero was off screen in 22-39% of camera angles
(about 1% without them), and easing the pull-in took three rounds. Do not bring this back as it was.

## Coordinator decisions, next batch (Kaleb can overrule)
- A player's very first game starts in late-afternoon light, whatever the clock says. Later games follow the clock; add a
  soft rim or fill light only if a check shows the hero is lost against the roofs at night.
- The title camera never enters a stair hut, however long someone waits.
- The feel changes in `.factory/DECISIONS.md`.

## Decided changes, 23 Dec
- Phones: touch-only devices get the controller screen (see Phone).
- Camera with the back to a building: tried and dropped. The view tilted toward the hero and the crosshair followed,
  but the crosshair left the screen at about half of walls, the view turned by itself (up to 5.6 degrees a frame), and
  the checker found the hero no better than live on flat walls, corners and alleys (only stair huts: 36% to 8%).
  Do not bring it back as it was.
- The giant rink tree fades while it is between the camera and the hero.
- Going down in a boss fight: the boss returns to the health it had at the start of its phase. Rooftop AC units and plant
  rooms still have no collider; they are listed in `city.clutter` so the respawn avoids them.

## Seen to work (test script moved the hero; it did not swing to the targets)
- Backpack, race (start, rings, medal XP, time out), getaway car (stopped with F), crime, hideout start, abandon and clear
  (enemies cleared by the debug call), boss start and leave, going down and getting up.
- Pause: race and boss state did not change over 3 s. Quit to title, Continue. Progress kept after a reload.
- 5 minute session: median 16.7 ms, p95 16.8 ms, heap 486-492 MB (level), geometries 184 to 201, textures 116.
- CPU throttle 4x: first 20 s median 33 ms, p95 67 ms. Next 45 s median 16.7 ms, p95 33 ms. No console errors.

## Not tested
A real person's swing through a race, boss fights to the end, activities (photos, pigeons, requests, challenges), gamepad.

## Phone
Desktop only (README). A touch-only device with no gamepad gets a "keyboard and mouse or a gamepad" screen before Play;
it goes away on a pad button, a key or a mouse move. Not tried on a real phone, pad or touch laptop.

## Ideas (not done)
- Standing with the back to a building can still push the hero off screen.
- Turning the camera so a stair hut is behind the hero can still hide them.
- Going down more than 60 m from where a boss fight began leaves the boss as it was.
- Touch controls.
- After going down in a boss fight the camera does not turn toward the boss.
- Other drawn roof parts with no collider (office plant boxes, AC units) may hide the hero or be walked through. Not reproduced.
- Any new banner replaces the one before it (for example NEW BOSS after RACE COMPLETE). A short queue would fix this.
