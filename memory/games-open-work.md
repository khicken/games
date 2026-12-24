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
Shipped 2026-12-23 (`aot-status.md`): smooth titans for squad guests, automatic quality that works on slow computers, "Room closed" when the host leaves. Then the small faults from the playtest and the design review (`aot-review.md`): a grab shows how to get free, squad Esc says the fight goes on, level camera after a respawn, no charged strike after a pause, saved mute, phone menu layout.
Left:
1. The rows marked open in `aot-review.md`. The locked prompt still covers the nape on phones and narrow windows. At 900x600 the longest prompt overlaps the gear panel.
2. Not tested: a real phone, two real machines, a small graphics chip, sound by ear.
Waiting for Kaleb: E pressed many times while looking up flies over the wall, titans never attack squad guests, a respawn can land among titans, the kill goal counts only your own kills, phone upgrade cards cover the fight, the design suggestions, the names from the anime.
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
again after a stall, no ghost gap on the grid. Slow computers draw less, shift down is on Q or Z, and Stelvio has
a finish line. The 18 faults from the design review and the clear faults from the blind playtest are fixed
(`cars-review.md`). A full race, time trial, free drive and a two-player online race were seen to work
(`cars-status.md`).
Left:
1. The designer's five suggestions and an easier first race wait for Kaleb (`cars-review.md`).
2. Small: road overlaps at Spa, Stelvio and Tokyo, the Monaco hairpin camera, rewind after 10 s stopped, a phone
   upright with tilt steering (`cars-review.md`, Blind playtest). The load-failure message of the first map stays up
   after another map loads.
3. Seen in the check: after a 20 s host stall, guests see computer cars jump back 200-310 m, and the host can
   count a guest a lap down. A direct link that goes silent moves to the relay only when WebRTC closes it.
4. Not tested: a real Mac, phone, gamepad, network or weak computer, Safari, Firefox, or more than two players.

## Spider-Man
Done: a blind playtest beat all four bosses with real inputs; its safe faults, the design review fixes and the decided
changes are live (`spiderman-review.md`, `spiderman-status.md`). Touch-only phones get a clear notice, the Kingpin
tree fades and going down costs the boss phase.
Left:
1. Standing with the back to a building can push the hero off screen. A camera fix was tried and dropped.
2. Not tested: a real phone, a real gamepad, real slow hardware, sound by ear.
3. A blackout prototype on branch `factory/spiderman-wow` (`memory/spiderman-wow.md` there). Do not merge it before
   Kaleb has played it and said yes.
4. Phones have no touch controls.

## 2K (HOOPS)
**On `main`, not live.** The 2K Vercel project (behind `2k-two.vercel.app`) does not deploy from GitHub; Zelda is the same. Kaleb must set Root Directory to `2k`, connect `khicken/games` (branch `main`) and deploy that same project. Do not deploy another way. Then check that kalebkim.com/2k serves the new code (`clamp(vHand` in the crowd shader).
Done (23 Dec): the black blocks over the stands, the playtest faults, automatic lower graphics on slow computers, and the question old saves on `high` get before anything is lowered (coordinator's decision on saved settings). Details in `2k-status.md`, design review in `2k-review.md`.
Left:
1. The flying-dunk prototype is on branch `factory/2k-wow` (the climb only: no rival yet), built to step 1 of the design. Kaleb has not played it. It stays off `main` until they have and said yes. To play it: check out that branch, `npm run build`, `npm start -- -p 4320` in `2k/`, open `http://localhost:4320/2k`. Not tested: sound by ear, a real gamepad, whether the 0.37 s let-go window is long enough.
2. Waiting for Kaleb: touch controls. A phone cannot play a match.
3. Not tested: a real gamepad, a real phone, a weak graphics chip. About 4 fps on software graphics is accepted.

## Zelda (HOLLOWMERE)
Pushed on 2026-12-23, **not live**: the Vercel project is not connected to GitHub. Only Kaleb can connect it (Root Directory `zelda`, branch `main`). After that, check that kalebkim.com/zelda serves the new code.
Done: the game pauses behind the turn-your-phone screen, and hints name the key, pad button or touch button in use. A playthrough with real inputs finished every beacon, the Warden and both endings. Two batches of fixes followed, each checked in the game: the first 17 items of `zelda-review.md`, the two missing heart shards, the big-hit lock, credits that closed early, two endings that now differ, the Cliffwatch trial and a Spire checkpoint (`zelda-status.md`).
A third batch fixed items 18 to 31 and two Cliffwatch snags, also checked.
Left:
1. Small roughness: after a Cliffwatch fall, all move keys must be let go; a tablet with a mouse needs a key press before a click captures it again.
2. Ask Kaleb the owner questions in `zelda-review.md`, and two more: hide "Click to look around" when Control hints are off? Shorten the 13-word Windward line in the Journal?
3. The moon prototype (drag the moon on a rope, the sea leaves a drowned village) is on branch `factory/zelda-wow`, first moment only. Kaleb has not played it. It stays off `main` until they have and said yes. To play it: check out that branch, `npm run build`, `npm start -- -p 4320` in `zelda/`, open `http://localhost:4320/zelda?moon=1`. Not tested: real players, sound by ear, a real phone or gamepad. Still flat: simple houses and people, a ghost ship with no purpose.
4. Not tested: a real phone, a real gamepad, a real touchscreen laptop, sound by ear.
5. `zelda/v2` contains only documents. Do not delete it. Old saves must continue to load.

## Minecraft
Live (23 Dec): slow computers get lower graphics automatically, the host sees guests walk evenly, and a room code keeps its word breaks (`minecraft-status.md`).
Also live: the host checks what guests claim, failed saves retry, the browser asks before the tab closes in a world, phones keep their own graphics settings, a touch close button, level and dry new-world spawns, and other playtest fixes. One push on 23 Dec failed to deploy (Vercel daily limit); the next one deployed.
Left (`minecraft-review.md`):
1. A reload during play can lose up to 30 s. Save chunks and player in one write; do not only add more save calls.
2. The other open rows, and the open lists in `minecraft-sounds.md`, `minecraft-lan-audit.md`, `minecraft-lan-movement.md` and `minecraft-memory-leaks.md`.
3. Not tested: real slow hardware, high-refresh screens, phones, two real machines. No checker could confirm the frame-time gain on the busy PC. Software graphics is still too slow to play.
Waiting for Kaleb: are the new gravel sounds good, and which new ideas to build (invite link, phone controls, first-day hints, player markers, real mob sounds).

## Shady Bird
Live on main (2026-12-23): role badge, sideways-phone layout, the small review fixes, the blind playtest faults, the arrow to the next job, the sound button, and each bird’s own coo with startle and flap.
Open breaks and larger ideas for Kaleb: `memory/shady-bird-review.md`. Some need a room server deploy, which needs Kaleb’s yes.
Not tested: real phones, Safari, Firefox, gamepad, sound by ear, internet distance.
The old branch `stool-pigeon` belongs to a different session. Do not touch it.
