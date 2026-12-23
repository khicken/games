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

## Not tested
- No trial was played to the end by hand. No beacon was lit by hand.
- The Warden was finished with injected hits, not fought through phases 2 and 3.
- To reach trials, the Warden and the ending: dev handle teleports and an edited save.
- A real phone. Touch was emulated, with pointer lock removed (phones do not have it).
- Gamepad. Sound.

## Ideas (not done)
- Touchscreen laptop, not confirmed: in emulated Chrome, if a touch tap locks the mouse pointer, the stick stops working. Try on real hardware.
- The Cliffwatch glide lesson counter says "rings".
- Controls text in toasts could be picked per device, like the glider toast.

## Repeat the checks (in zelda/)
- `npx tsc --noEmit` and `npm run build`
- `node --experimental-strip-types --import ./scripts/trials/register.mjs scripts/trials/<name>-sim.ts` (also `scripts/check/save-check.ts`, `scripts/world/world-check.ts`)
- `node --experimental-strip-types --expose-gc scripts/sim/<name>-sim.ts`
- `node scripts/onboard/first-10.mjs` and `node scripts/copy/copy-audit.mjs`
