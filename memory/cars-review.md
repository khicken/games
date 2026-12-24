# Cars design review (2026-12-22, from code only)

Lines are from before the fixes of 2026-12-23. Reproduce each fault before you change it.
All rows of the first table are fixed on branch `factory/cars` (commit in the row); proofs are in `cars-status.md`.
Notice: H high, M medium, L low. All paths are in `cars/src/app/`.

## Clear faults, small and safe to fix (worst first)

| Fault | Where | Notice | Fix |
|---|---|---|---|
| Pause online, or finish: the held brake picks reverse and the car drives back | `game.ts` pause/results inputs, `vehicle-drive.ts` reverse | H | Brake only while rolling forward, then handbrake (FIXED cc44829) |
| Solo race: did-not-finish with no warning (countdown shows online only) | `game.ts` `net.dnf`, `race.ts` | H | Show it offline too, as "Finish in 0:30" (FIXED 215c117) |
| Computer cars shake your camera and show "Back on track" | `game.ts` shake/toast, `vehicle.ts` | M | Add the car index, act on your car only (FIXED 444e6d1) |
| Held rewind at the results screen freezes the other cars | `game.ts` `rewinding` | M | Clear it when the race state ends (FIXED 75e8bea) |
| A frame error freezes the picture for good | `game.ts` `step` | H | Catch it, still draw (FIXED eb9c3c9) |
| A map that fails to load leaves the loading screen up | `page.tsx` | H | Catch, back to menu with a message (FIXED 2c6ef26) |
| A lost WebGL context cannot restore (vertex arrays are dropped) | `render-shared.ts` | H | Reload the page on restore (FIXED 486d986) |
| Camera goes through tunnel roofs | `camera.ts` | M | Clamp the height in tunnels (FIXED 3f4a581) |
| Late or ninth player: READY does nothing and nothing says why | `net.ts`, `page.tsx` | H | Say "Race running. You join the next." (FIXED 59c153d) |
| Stelvio: minimap draws finish back to start; lobby offers Laps; HUD says 1/1; free drive ends in results | `ui-hud.tsx`, `ui-lobby.tsx`, `race.ts` | M | Treat it as one run (FIXED d9c758e) |
| Rain falls in tunnels | `render-weather.ts` | M | Fade it in tunnels (FIXED a16adcc) |
| No wrong-way words; bare "0:30" | `ui-hud.tsx`, `game.ts` | M | Add the words (FIXED f8f589d) |
| Reset, look back and horn are not on the Controls screen | `ui-controls.tsx` | M | Add rows (FIXED f6f1fd6) |
| Online phone: Rewind button does nothing | `ui-touch.tsx` | L | Hide it online (FIXED ebdeaaa, 8c19479) |
| "Time" means two things; online "Menu" goes to the lobby; solo loading tip says share the room | `ui-menu.tsx`, `ui-results.tsx`, `ui-loading.tsx` | L | Rename (FIXED 1d5c57e) |
| Best time on the HUD is this session only, the ghost delta uses the saved lap | `game.ts` | M | Show the saved time (FIXED 9883d89) |
| Same impact sample twice in a row | `audio.ts` | L | Skip the last take (FIXED a014f15) |
| Saved data: no version, ghost time and name not checked | `page.tsx`, `race-ghost.ts` | L | Validate on load (FIXED 884ec7c) |

## For the owner (change the feel, look or design, or add something)
- A new player starts 8th of 8 on 3 laps (easier first race: waiting).
- A guest or host who presses Menu freezes their car on the others' screens.
- The delta chip assumes constant speed round the lap.
- No in-race hint for rewind or handbrake; no gamepad reset button.
- Low quality has no lamp glow; one tree shape per species; synthesized crowd and crashes (README allows it).
- Peer finish times are not checked against the race clock.

## Smaller, left
No net tests; car updates use an ordered channel; a reload loses your seat; one `FullScreenQuad` per blit;
a few missing `dispose` calls; skid marks take no shadow.

## Can't tell without playing
Sound after a phone call on iOS; online below 30 fps (physics runs slow);
contact between two players' cars; guest before it connects; tilt with no sensor.

## Blind playtest (2026-12-23)
Settled: a gamepad alone gets no sound (browser rule); Tokyo tunnels show no light seams.

| Found | Result |
|---|---|
| Grey slab across the Monaco hairpin | FIXED: side streets 8d80724, hairpin pavement d8d7887, terrain 220a5b0 and 7f29181 |
| Rewind seems dead against a wall | Not changed: a tap does nothing, holding R rewinds |
| Phone speedometer covers the car | FIXED 99da98b |
| Phone turned upright: clock runs, car fills the view | FIXED d086869, 04ec85f (online clock left alone) |
| First load shows a floating track | FIXED 7dfdfd0 |
| Gamepad only: no sound, no reason given | FIXED 68250d5 (a hint; the sound still needs a key or click) |

Left:
- After 10 s stopped, rewind plays its sound and moves nothing (the history holds only stillness).
- Road overlap: a Spa pit-straight structure in the grass runoff (1.8 m high, s 6807 to 39);
  slivers of Stelvio terrain (s 2735, 13358); low quality also has a dark sliver at the Tokyo mouth at s 1400.
- At the Monaco hairpin the chase camera can go behind the upper leg's fence.
- A phone held upright with tilt steering: the dial still covers a little of the car.

## Designer's five (waiting for Kaleb)
1. Name corners while you drive, with section time.
2. Your best, three target times, a "beat my time" link.
3. Last-lap music (written, never played) and a pass sting.
4. A first race you can win.
5. A finish picture of your run, coloured by speed.
