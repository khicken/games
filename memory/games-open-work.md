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
Shipped 2026-12-23 (`aot-status.md`): smooth titans for squad guests, automatic quality that works on slow computers, "Room closed" when the host leaves. The phone emulation test and the four-player test passed.
Left:
1. A first-time player test on desktop and phone, then the small faults it and the design review find.
2. Not tested: a real phone, two real machines, a small graphics chip.
Waiting for Kaleb: titans never attack squad guests, the design suggestions, the names from the anime.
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
Done: Mac Cmd shortcuts, computer cars keep moving when the host hides the tab, no first-tunnel freeze, one host
again after a stall, no ghost gap on the grid. A full race, time trial, free drive and a two-player online race
were seen to work (`cars-status.md`).
Left:
1. Lower graphics on slow computers only, move shift down off Ctrl, mark Stelvio's finish line.
2. The faults from the design review.
3. Seen in the check: after a 20 s host stall, guests see computer cars jump back 200-310 m, and the host can
   count a guest a lap down. A direct link that goes silent moves to the relay only when WebRTC closes it.
4. Not tested: a real Mac, phone, gamepad or network, or more than two players.

## Spider-Man
Done: the first view now shows the whole hero, and a timed-out race shows "RACE FAILED". Missions, pause and a
5-minute session were seen to work with the hero moved by script (`spiderman-status.md`).
Left:
1. A blind playtest with real inputs, boss fights first. Photos, pigeons, requests, challenges and a gamepad are not tested.
2. The safe fixes from the design review and the Spider-Man changes the coordinator chose, listed in `spiderman-status.md`.
3. Phones have no touch controls.
4. A redesign prototype on branch `factory/spiderman-wow`. Do not merge it before Kaleb says yes.

## 2K (HOOPS)
**On `main`, not live.** The 2K Vercel project (behind `2k-two.vercel.app`) does not deploy from GitHub; Zelda is the same. Kaleb must set Root Directory to `2k`, connect `khicken/games` (branch `main`) and deploy that same project. Do not deploy another way. Then check that kalebkim.com/2k serves the new code (`clamp(vHand` in the crowd shader).
Done (23 Dec): the black blocks over the stands, the playtest faults and automatic lower graphics on slow computers. Details in `2k-status.md`, design review in `2k-review.md`.
Left:
1. Coordinator's decision on saved settings: save whether the player picked the quality, and lower automatically whenever he did not. For an old save on `high`, never lower silently: after a while of slow play, ask once at a calm moment ("Running slowly. Lower graphics?" Yes / Keep) and remember the answer. An old save on `low` or `medium` counts as picked. In the same batch: the pregame intro counts as live play, one long first frame skips the 4 s settle, and a 24 Hz screen would fall to Low.
2. A flying-dunk prototype on branch `factory/2k-wow`. It stays off `main` until Kaleb has played it and said yes.
3. Waiting for Kaleb: touch controls. A phone cannot play a match.
4. Not tested: a real gamepad, a real phone, a weak graphics chip. About 4 fps on software graphics is accepted.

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
The small client fixes from the review shipped on 2026-12-23. One limit: a bird that closes a job, walks and stops by the station within 20 s shows the hammer again, and a player who left can still look votable; both need a room server change and its deploy.
Left: the blind playtest faults; the three extras the coordinator chose (arrow to the next job, mute and volume, each bird’s own coo with startle and flap). Larger ideas wait for Kaleb.
Not tested: real phones, Safari, Firefox, internet distance.
The old branch `stool-pigeon` belongs to a different session. Do not touch it.
