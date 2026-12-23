# HOOPS rule review, part 1 (code reading only, at cba9fd5; nothing reproduced yet)

Paths under `2k/src/app/`. S = clear small fix. K = changes feel/look/design or adds a feature (ask Kaleb).
S and K below are from the review; the playtest results are at the end.

## High
- S  Shot still in hands at 0.0 is released after the horn and can score; period can end twice. `sim-rules.ts:933-946` (compare `:252-256`), `sim-play.ts:654-657`, `sim-shot.ts:509-524`.
- K  No touch controls: a phone cannot move, shoot or pause. `input.ts:297`, `ui-hud.tsx:697`.
- S  Dunk cuts to baseline camera in live play and stick directions turn 90 deg. `camera.ts:1141-1151, 543`, `game.ts:118-132`.
- S  Tutorial "Block and contest" passes with no button press and says "Your contest forced a miss". `tutorial-steps.ts:239-240`.
- S/K "Stay in front" drill passes hands-off. `tutorial-steps.ts:192-196`, `ai-defense.ts:412-415`.
- S(look) `detectQuality()` never called; weak laptops start on High. `render.ts:31-49`, `page.tsx:135-136`.

## Medium
- S  Pause-menu difficulty/quarter length lost at Restart/Rematch/next game. `page.tsx:560-625`.
- S  Arena keeps sounding in a hidden tab. No `visibilitychange` suspend.
- K  Crowd and announcer carry on behind pause (code comment says intended). `audio.ts:526-528`.
- K  Quality only lowers resolution, never the preset. `render.ts:126-162`.
- S  Pass out of bounds says "The ball carrier stepped out." `tutorial-prompts.ts:101`, `sim-rules.ts:464-467`.
- S  "Press any button" ignores pad X, Y, LT, RT, View; "any button to skip" ignores Enter, Space, WASD, Shift. `ui-menu.tsx:31`, `input.ts`.
- S  Tutorial card says "[Esc] Skip"; Esc opens pause. `ui-tutorial.tsx:130`.
- S  "Hold Tab" has no preventDefault. `ui-coach.tsx:69`, `tutorial-input.ts:19,113`.
- K  Presses during recovery are lost; 0.12 s buffer never read. `input.ts:425`, `sim-play.ts:94,112-115`.
- K  Coach chips are long, repeat every game, not remembered. `tutorial-prompts.ts:30-62`.
- K  After three games action bar and free-throw prompt vanish. `tutorial-store.ts:48`.
- K  Pass can go opposite to the stick; no target ring (`passTarget = -1`). `sim-pass.ts:20-43`, `game.ts:204`.
- K  CPU reach/block/charge has no sound tell. `sim-play.ts:108-138`.
- K  Boo, "aww", rim and horn have one take each (needs recordings). `audio-samples.ts`.

## Low
- S: steal mid-gather leaves meter filling (`sim-play.ts:283-298`); animation flips at single thresholds; no try around frame update (`game.ts:277-358`); menu music can burst after stall (`audio-music.ts:508-535`); HUD pushed when unchanged (`game.ts:344-348`); foul-out said twice; refused timeout plays no error sound; stamina/energy and button hints named differently; loading tip says "face button" on keyboard; saved settings not validated (`page.tsx:136,168`); Mac Cmd leaves keys stuck (`input.ts:191`); wide coach chip cut at screen edge.
- K: hitstop slows everything; camera follow speed uncapped on player cam; block/charge change speed in one frame; difficulty changes hidden make chance (`contracts.ts:249-255`); no occluder fade; 18 actions; unlabeled HUD icons; long tutorial text; chevrons mid-screen; AI auto-sprints the user's stamina; context-loss recovery; merge hoop meshes; no glow on Low.

## Outside the rules
- "Replay tutorial" in pause discards the game with no confirm (`ui-pause.tsx:103`).
- Camera picked with C is undone by a settings change (`game.ts:286,436`).
- Blowout commentary plays once per page session (`audio-voice.ts:383,432`).
- `2k/tsconfig.json` has an uncommitted dev-server change; restore before commit.

## Playtest, 23 Dec (first-time player, then targeted checks)

- Reproduced: buzzer shot after the horn; dunk camera turns the controls (only with Instant replays off); both defence drills pass without input; pause settings lost on Restart and Rematch; pass toward empty floor goes behind; "ball carrier stepped out" on a bad pass; skip screens ignore Enter and Space; Tab drops held keys.
- New: "Hold the Icon button" names no key; "Go get the rebound" while holding the ball; the player is often off screen; K is switch on defence and pass on offence; portrait phone clips and stacks the HUD.
- Not finished: no full match was played blind (stopped in Q4).
