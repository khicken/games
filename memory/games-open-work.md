# Open work for all games

Last updated: 2026-12-23

The work moved to a different PC on this date. Six agents (one for each game except Minecraft) were stopped before they finished. This file tells you what they did and what is left.

## Rules for this work
- Fix only faults that you can reproduce. Use the smallest fix, and prove it in the running game.
- Do not add features, redesign, change the feel, or refactor. Write ideas in the notes instead.
- Ask Kaleb before you download a file. Tell him the name, the source and the size.
- Player text says exactly what happened, in plain words.
- Use only a local PartyKit server for multiplayer tests. Do not use production.
- When a game is done, write `memory/<game>-status.md`, or update its note.

## AoT
Done: the two-player squad test and three squad fixes (`aot-difficulty.md`).
Left:
1. Phone test in emulation: touch controls, the 0.9 s spear charge, portrait and landscape.
2. Squad with three or four players, and a host that leaves during a boss fight.
Do not tune the difficulty. Kaleb must play it first.

## CWRU
Done: zebra bars now reach the kerb. The street and placement data tests pass.
Left, in this order:
1. The ashlar wall w1045544470 at -487,-757 stands on a footway. Also the two terrain steps in `cwru-streets.md`.
2. Walks do not follow a street that the build bends in by more than 8 m.
3. Camera spot cm1 (CMA) has rare frames with 400 to 416 draw calls. The usual count is 271 to 275.
4. Make sure that stairs block the car, and add this to `scripts/car-test.mjs`.
5. 709 room walls go past the building footprint. Check them with a script.
Leave out: downloads, guesses that need Street View or a measurement, a passenger seat, new floors, synthesized sounds.
Some test scripts have a fixed Windows path to Chrome. On a Mac, they fail until you change the path.

## Cars
Seen to work: the menus, a race start, pause, resume and resize. Memory stayed level over 7 races (71 geometries, 34 MB).
Left:
1. Fault, not fixed: the game blocks browser shortcuts on a Mac. `onDown` in `cars/src/app/input.ts` calls `preventDefault()` when Cmd is down. A script showed that Cmd+R, Cmd+C and others are blocked. Ignore keys with Cmd. Ctrl is the shift-down key, so do not ignore Ctrl.
2. Not tested: a full race to the finish, time trial, free drive, online with two windows, a phone, a gamepad.

## Spider-Man
Done: the first view now shows the whole hero, and a timed-out race shows "RACE FAILED". Missions, pause and a
5-minute session were seen to work with the hero moved by script (`spiderman-status.md`).
Left:
1. A blind playtest with real inputs, boss fights first. Photos, pigeons, requests, challenges and a gamepad are not tested.
2. The safe fixes from the design review and the Spider-Man changes the coordinator chose, listed in `spiderman-status.md`.
3. Phones have no touch controls.
4. A redesign prototype on branch `factory/spiderman-wow`. Do not merge it before Kaleb says yes.

## 2K (HOOPS)
Done (23 Dec): the black blocks and white glare over the stands are fixed. Overtime, the tutorial, practice, out of bounds and a fake gamepad showed no fault. Details in `2k-status.md`.
Left:
1. A blind playtest of a full match, then small fixes from the design review (buzzer shot, dunk camera, tutorial drills, lower graphics on slow computers only).
2. A flying-dunk prototype on branch `factory/2k-wow`. It stays off `main` until Kaleb has played it and said yes.
3. Waiting for Kaleb: touch controls. A phone cannot play a match.
4. Not tested: a real gamepad, a real phone, a weak graphics chip.

## Zelda (HOLLOWMERE)
Pushed on 2026-12-23, **not live**: the Vercel project is not connected to GitHub. Only Kaleb can connect it (Root Directory `zelda`, branch `main`). After that, check that kalebkim.com/zelda serves the new code.
Done: the game pauses behind the turn-your-phone screen, and hints name the key, pad button or touch button in use (`zelda-status.md`).
Left:
1. Finish each beacon, the Warden and both endings with real inputs. Nobody has shown this yet.
2. Find out if pointer lock breaks the stick on a touchscreen laptop.
3. Fix the clear breaks that the design review found, and add the two missing heart shards. After a big hit, let the player move at 0.9 s.
4. Build the moon prototype (first moment only) on `factory/zelda-wow`. Do not merge it until Kaleb says yes.
5. Not tested: a real phone, a real gamepad, sound.
6. `zelda/v2` contains only documents. Do not delete it. Old saves must continue to load.

## Minecraft
The open lists are in `minecraft-sounds.md`, `minecraft-lan-audit.md`, `minecraft-lan-movement.md` and `minecraft-memory-leaks.md`. Kaleb has not yet said if the new gravel sounds are good.

## Shady Bird
Live on main. The role badge and the sideways-phone layout fixes shipped on 2026-12-23.
Left: the blind playtest and the small fixes from the review; the three extras the coordinator chose (arrow to the next job, mute and volume, each bird’s own coo with startle and flap). Larger ideas wait for Kaleb.
Not tested: real phones, Safari, Firefox, internet distance.
The old branch `stool-pigeon` belongs to a different session. Do not touch it.
