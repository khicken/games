# Zelda (HOLLOWMERE): status

## What works (checked in the running game, 1280x720 and an emulated 844x390 phone)
- Start to first climb, by real keys and mouse: gate brazier, stepping stones, rock at -45,292, Thread ride to the glade. -81,290 is not the first rock (it is by the bramble thicket).
- Thornring and Drowned trials start. Windward says it needs a bow. Cliffwatch starts, and jumping in the air opens the glider.
- Death screen and Continue (desktop). Phone shows the death screen.
- Warden: wakes, real sword hits take health (600 to 550), dying resets it to 600.
- Ending: both choices, last page, Explore freely, Continue after reload.
- A save made before these changes still loads.
- Phone: title, New Journey, stick, camera drag, attack, jump, pause.
- Frame time, desktop: median 16.7 ms, p95 16.8, 105-130 draw calls, heap under 130 MB.
- CPU 4x slower: median 16.7 ms, p95 up to 33 ms, worst 100 ms, at most one long task in 12 s.

## Fixed (branch factory/zelda)
- Phone held upright: the game ran on behind the rotate screen and enemies killed the player (12 hp to 0 in about 12 s). Now it pauses.
- Phone and gamepad were told "Press G", "Press R", "Right mouse or K", "Hold F", "Press M", "Press E", or to tap a Glide button that is hidden.

## Fix batch 1 (branch factory/zelda-fix, not yet checked in the game)
Items 1-17 of the FIX NOW table in `zelda-review.md`, the "rings" counter, and a climb freeze.
- Seen on the unfixed build in a browser, then fixed: 3, 4, 5, 6, 10, 12, 13, 14, 15, 16, 17. Item 7: 500 m from Cliffwatch the trial stays on.
- Shown by scripts before and after: 2, 8, 9, 11, and the climb. Item 1: six of the seven flesh-hit files are silent.
- The climb froze on terrain too flat to climb and too steep to stand on. A climber now holds on there.
- On an old save, two secrets that gave glimmers now give shards and show as not yet found.
- `level-check.mjs` fails "hit": -19 LUFS, target -17 +-2. It measured the same before the fix.
- Silent files stay on disk. Only one flesh-hit take is left: listen to it.
- Checker steps: ask the session that made the batch.
- Not fixed, not tested: trial music may stay after quitting in a trial.
- Do not copy level-check.mjs with a hook that starts the runner again: it forked without end once.

## Fix batch 2 (branch factory/zelda-fix2, not seen in a browser)
- Credits stay until they have run; the two endings differ; Cliffwatch knot rides go up and a fall into the sea returns to the ledge; Windward range is clear of trees and rocks; beam needs a normal jump; checkpoint at the Spire; no standing inside the Warden; trial counters; bonus rule card expires.
- New headless checks: `scripts/check/ending-check.ts`, `cliff-ride-check.ts`, `spire-gate-check.ts`, and `windward-range-check.ts` (needs `--experimental-transform-types`).
- Watch in the game: whether a player can catch the Cliffwatch line easily and climb on from the top of the ride.

## Cliffwatch fixes after the check (23 Dec, seen in headless Chrome, real keys)
- A swim in the glide lesson returns to the ledge; walking off then gliding now passes it. 11 of 11 sea tries came back.
- Knot line: 16 of 16 ways caught (was 0 of 12). It reaches 12 m in the air, once per fall. Hint: walk off.
- Camera swings out to sea on a cliff ride. Sky ending: blue sea, dark lamp.
- Full trial lit the beacon twice, health untouched.
- Left: the ride is short (about 4 m). Glide pressed right at the lip is ignored (under 2.5 m). The 90 s hint restart at each fall is fixed (batch 3).

## Fix batch 3 (branch factory/zelda, seen in headless Chrome)
- A held move key waits for release after a fall respawn; falls keep the Cliffwatch hint clock.
- zelda-review.md FIX NOW 18 to 31 are fixed. Pointer lock was faked in the page (headless has none).

## Not tested
- No trial was played to the end by hand. No beacon was lit by hand.
- The Warden was finished with injected hits, not fought through phases 2 and 3.
- To reach trials, the Warden and the ending: dev handle teleports and an edited save.
- A real phone. Touch was emulated, with pointer lock removed (phones do not have it).
- Gamepad. Sound.

## Ideas (not done)
- Touchscreen laptop, not confirmed: in emulated Chrome, if a touch tap locks the mouse pointer, the stick stops working. Try on real hardware.
- Controls text in toasts could be picked per device, like the glider toast.

## Repeat the checks (in zelda/)
- `npx tsc --noEmit` and `npm run build`
- `node --experimental-strip-types --import ./scripts/trials/register.mjs scripts/trials/<name>-sim.ts` (also `scripts/check/save-check.ts`, `scripts/world/world-check.ts`)
- `node --experimental-strip-types --expose-gc scripts/sim/<name>-sim.ts`
- `node scripts/onboard/first-10.mjs` and `node scripts/copy/copy-audit.mjs`
