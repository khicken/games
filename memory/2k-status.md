# 2K (HOOPS) status

## Fixed
- Black blocks with white glare over the stands (practice, pregame intro, overtime tip-off). Cause: the crowd
  shader in `arena-bowl.ts` did `pow()` on a value that MSAA can push just below 0, giving NaN; bloom spread it.
  RTX 3060, D3D11: about 60 NaN texels in every practice frame before, 0 after (20 frames each, practice and intro).

- A check then found rare leftover blocks in match play (3 of 4662 frames): the same value could also go above 1.
  Now clamped to 0..1. 12,500 match frames after: 0 bad.
- Playtest faults (23 Dec), each proved in the running game: held shot at 0.0 released after the horn; dunk cam
  turned the movement keys; switch, stay-in-front and block drills passed hands-off; pause-menu difficulty and
  quarter length lost; wrong out-of-bounds reason; skip screens ignored several keys and pad buttons; Tab dropped
  held keys; three tutorial texts; sound in a hidden tab (checked with a simulated `visibilitychange`).
- The steal drill passed with no input (2 of 400 idle drills: a ball hit the idle player). It now counts only
  within 1.5 s of a steal press (0 of 400).
- `InputFrame.any` skips replays and free-throw waits; `skipKey` (Enter, Space, WASD, Shift) skips only the
  pregame, period break and timeout. Do not merge them: players press WASD during replays.

## Works
- 100 simulated games (3 min quarters): all ended, 8 in overtime.
- Out of bounds: no fault. All 147 calls came when the ball touched the floor outside. Balls over the line in the
  air, rebounders jumping over it and inbounders walking back are legal, so no call is right.
- Overtime on screen: tie, OT, 2OT, pause, final screen and box score are right.
- Tutorial: all 10 steps, up to the "You're ready" screen.
- Practice: shoot, pass, restart, quit to menu.
- Gamepad (a fake one in the browser): menus, tutorial start, move, shoot, pause, rumble, unplug.
- CPU slowed 4x, production build: frame median 16.7 ms, p95 33 ms, worst 83 ms, 4 long tasks in 25 s.
  Do not measure speed on the dev server: React's dev code takes about a quarter of the CPU there.

## Automatic graphics on slow computers (`auto-quality.ts`)

- `autoQuality`: `true` = never picked (set on first launch), lowered on its own. `false` = picked (settings menu, or
  the question below). No flag = a save from before: low, medium or ultra count as picked; "high" is only asked.
- The question ("Running slowly. Lower graphics?", `ui-slow-prompt.tsx`): old "high" saves, after the game has read
  slow. Shown in the main menu and the pause menu of a real game (not drills), never over play. Answered only by
  Y / N, a stick click or the mouse. Yes saves the level the rule would pick; Keep saves High.
- Slow: in live play (not the pregame intro), the median frame of two 3 s windows in a row is over 45 ms (under
  22 fps, so a 24 Hz screen is not slow). Then Medium, or Low if under 12 fps. One try at High again after 15 s at
  55 fps. Not saved, so each visit measures again.
- Software graphics, 1280x720, real match: median 950 to 233 ms, p95 983 to 267 ms. Still about 4 fps: not playable.
- The older resolution scaling (`render.ts` `dyn`) is unchanged. It can hold a fast computer at 60% resolution for
  minutes after slow start-up frames, or under a 30 Hz cap (seen the same before and after this change).

## Left
- No season mode exists ("Exhibition season" is only a label).
- Phone: there are no touch controls, so a match cannot be played. Menus and the tutorial court open.
- Not tested: a real gamepad, a real phone, a weak graphics card.

## Ideas (not done)
- Touch controls, or a screen that says a keyboard or controller is needed.
- Phone portrait: in Settings the arrows cover the labels ("Difficulty", "Graphics").
- Pause when the controller is unplugged.
- About 4.2 million triangles a frame. Worth cutting if a weak graphics card struggles.
- A ball handler more than 8 cm over the line is called even in the air. Real rules wait for the touch.
  Never happened in the simulations.
