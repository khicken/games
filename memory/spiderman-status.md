# Spider-Man status (22 Dec 2026, PC with Chrome, medium quality, 1280x720)

## Fixed
1. First spawn: the start yaw put the camera above and against a rooftop stair hut (drawn, no collider), so the hero was
   hidden or cut off. The camera now starts behind the hero, facing the open side.
2. A timed-out race never showed "RACE FAILED": the cache signal, crime or getaway banner replaced it in the same moment.
   All three now wait 3 s.

## Tried and dropped
Camera-only boxes for the stair huts (`city.camBoxes`). Beside a hut the hero was off screen in 22-39% of camera angles
(about 1% without them), and easing the pull-in took three rounds. Do not bring this back as it was.

## Coordinator decisions, next batch (Kaleb can overrule)
- A player's very first game starts in late-afternoon light, whatever the clock says. Later games follow the clock; add a
  soft rim or fill light only if a check shows the hero is lost against the roofs at night.
- The title camera never enters a stair hut, however long someone waits.
- The feel changes in `.factory/DECISIONS.md`.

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
- The title orbit reaches the stair hut after about 65 to 80 s of waiting. Play then starts with the hero cut off.
- Turning the camera so a stair hut is behind the hero can still hide him, as before.
- Touch controls, or block Play on phones with a clear message.
- Other drawn roof parts with no collider (office plant boxes, AC units) may hide the hero or be walked through. Not reproduced.
- Any new banner replaces the one before it (for example NEW BOSS after RACE COMPLETE). A short queue would fix this.
- Holding R during a race goes to the spawn roof and the race timer keeps running.
