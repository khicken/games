# Spider-Man status (22 Dec 2026, PC with Chrome, medium quality, 1280x720)

## Fixed
1. First spawn: a rooftop stair hut is drawn but has no collider, so the camera sat just above it and the hero was hidden.
   Huts now block the camera only (`city.camBoxes`). Yaw sweep of 24 steps at the spawn: 3 fully hidden before, 0 after.
2. A timed-out race never showed "RACE FAILED": the cache signal or crime banner replaced it in the same moment.
   Both now wait 3 s. Banner after the fix: "RACE FAILED OUT OF TIME".
3. After Play the camera sat 2.3 m from the hero, who was cut off at the bottom: the start yaw put the camera against the
   stair hut. The camera now starts behind the hero, facing the open side. 4.3 m and hero whole at 1280x720, 1366x768,
   1920x1080 and 390x844.

## Seen to work (test script moved the hero; it did not swing to the targets)
- Backpack, race (start, rings, medal XP, time out), getaway car (stopped with F), crime, hideout start, abandon and clear
  (enemies cleared by the debug call), boss start and leave, going down and getting up.
- Pause: race and boss state did not change over 3 s. Quit to title, Continue. Progress kept after a reload.
- 5 minute session: median 16.7 ms, p95 16.8 ms, heap 486-492 MB (level), geometries 184 to 201, textures 116.
- CPU throttle 4x: first 20 s median 33 ms, p95 67 ms. Next 45 s median 16.7 ms, p95 33 ms. No console errors.

## Not tested
A real person's swing through a race, boss fights to the end, activities (photos, pigeons, requests, challenges), gamepad.

## Phone
Desktop only (README). Portrait and landscape load and Play starts with no errors, but there are no touch controls,
and the hero is in view at the spawn in portrait.

## Ideas (not done)
- The title orbit reaches the stair hut after about 65 to 80 s of waiting (camera 2.1 m at 70 s). Play then shows fault 3 again.
- Touch controls, or block Play on phones with a clear message.
- Other drawn roof parts with no collider (office plant boxes, AC units) may hide the hero or be walked through. Not reproduced.
- Any new banner replaces the one before it (for example NEW BOSS after RACE COMPLETE). A short queue would fix this.
- Holding R during a race goes to the spawn roof and the race timer keeps running.
