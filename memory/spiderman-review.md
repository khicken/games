# Spider-Man review: faults against the rules (23 Dec 2026)

Sources: PT = playtest of fc4686a (headless Chrome). D = design review, F = feel and combat review, T = tech review
(D, F and T are code reading only, so a row from them with status "Open" or "Kaleb" is not proved in the game).
Rules: G = GAME-DESIGN.md section, A = AGENTS.md. "Kaleb" = it changes design, look or feel, so he decides.

| Rule | Evidence | Impact | Smallest fix | Status |
|---|---|---|---|---|
| G1 every goal must be reachable | PT1: Midtown Holiday Lights fuse 2 inside a building | high | Hang the triangle where all 3 points are clear | Fixed (fixes branch) |
| G4 support gamepad | PT3: d-pad cannot enter Settings | high | Move focus into the panel | Fixed (fixes branch) |
| G3 name the real button for the device | D2: tips and tutorial show keys to pad players, no pad skip | high (pad) | Pad names by last input, hold to skip | Fixed (fixes branch) |
| G3, G4 prompts in play name the pad button | PT3: HUD prompts stay keys on a gamepad | med (pad) | Same name map for prompts | Open |
| G1, G2 show the tutorial target | PT4: door marker hidden while an objective shows | high | Own marker for the door | Fixed (fixes branch) |
| G1 no objective completes by accident | PT5: photos count through buildings | med | Line of sight check | Fixed (fixes branch) |
| G3 nothing cut off | PT7: title at 844x390 | med (phone) | Smaller title on short screens | Fixed (fixes branch) |
| G3 text matches the real state | PT8: "Car escaped" for a car never seen | med | Silent unless the player engaged | Fixed (fixes branch) |
| G3, G6 end every state | PT: boss bar and objective stay 6 s; "Level up" replaces "defeated" | med | Drop both at defeat; keep the boss banner | Fixed (fixes branch) |
| G6 reset on every exit | PT, D: hold R leaves challenge and race clocks running | med | End them on reset | Fixed (fixes branch) |
| G6 every attack has a tell | F3: Shocker's blast has no warning | med | `ctx.warn` at wind-up | Fixed (fixes branch) |
| G6 reset on every exit | F14: stale Takedown prompt and live shots after going down | low | Clear on respawn | Fixed (fixes branch) |
| A per-frame UI uses DOM refs | T1, F7: swing ring and spider-sense at 8 Hz | high | Write them every frame | Fixed (fixes branch) |
| G10 try/catch, always render | T3: an error in the loop skips the render | high if it happens | Guard the step, always render | Fixed (fixes branch) |
| G8 suspend in a hidden tab | T4: audio keeps playing | med | Suspend on `visibilitychange` | Fixed (fixes branch) |
| G4 say how to capture the mouse; that click must not attack | D4: refused lock is silent | med | Message, retry on canvas click | Fixed (fixes branch) |
| G3 one name per thing, say facts once | D11, D13, D15, T12: "Get back up", "Scan", double XP, unseen "Clear three waves", double cheer | low | Text and one-line fixes | Fixed (fixes branch) |
| G5 camera keeps the hero in view | PT2: back to a wall, hero off the bottom | high | Change the pull-in | Kaleb |
| G5 cap auto-follow on strafe | F1: camera turned at 108 deg/s | high | Off while strafing | Fixed before (23 Dec) |
| G10 adaptive quality | T2: none | high (weak PC) | Lower preset, then pixel ratio | Fixed before (23 Dec) |
| G4 platform: phones | PT6: Play on a phone is a dead end | high (phone) | Block Play with a message, or touch controls | Kaleb |
| G1 state the goal in the opening | D3: first screen is control lessons | med | Short opening | Kaleb |
| G1 start in daylight | D8 | med | First game in late afternoon | Fixed before (23 Dec) |
| G6 0.5 s wind-up | F2: ring as Kingpin and Shocker recover | med | Warn 0.5 s ahead | Fixed before (23 Dec) |
| G4 no mashing or hidden meters | D6: Rhino grab | med | One timed press | Fixed before (23 Dec) |
| G6 tells | F3: Vulture's feathers fire as his pause starts | med | 0.5 s delay | Kaleb |
| G6 timing ring matches the code | F7: dodge cue 0.25 s early, perfect window 0.14 s | med | Cue at `PERFECT_HI` | Open |
| G6 obvious counter | F8: no ring or button prompt | med | "LMB Counter" prompt | Open |
| G6 2-3 punish windows | F9: Kingpin and Shocker have one per phase | med | Add a window | Kaleb |
| G1 rank and keep one target | D7: "Next up" jumps | med | Keep the target unless one is clearly closer | Open |
| G5 never change speed in one frame | F4: zip and point launch | med | Ramp over 0.1 s | Kaleb |
| G5 keep momentum in attacks | F5: lunges set a fixed speed | med | Keep entry speed | Kaleb |
| G6 auto-aim stays in a cone | F6: can pick targets behind | med | Front-cone fallbacks | Kaleb |
| G4 act on press | D5: point launch and combat web strike act on release | med | Act on press | Kaleb |
| G4 buffer presses | D9: presses lost during hurt and before landing | med | Buffer 0.15 s | Kaleb |
| G5 fade or move off blockers | PT9: Christmas tree and roof hut fill the screen | med | Fade or camera change | Kaleb |
| G9 6-8 mesh variants | T7: one tree and one pine | med | More variants | Kaleb |
| G9 keep the key light strong | T8: flat night and twilight | med | Retune lights | Kaleb |
| G10 phones default to low | T5: medium, High has no GPU warning | med (phone) | Default low, label High | Open |
| A custom shaders need tonemapping and colorspace | T6: skyline and bulbs look dark on Performance | med | Add the includes | Open |
| G5 point the camera at a grabber | F11: Rhino grab | low | Ease yaw | Kaleb |
| G6 hitstop only on the two actors | F10 | low | Per-actor freeze | Kaleb |
| G6 state on bodies | F12: Rhino armour not visible | low | Show armour | Kaleb |
| G6 hysteresis | F13: left click flips at 10 m | low | 10 m in, 12 m out | Open |
| G6 rumble | F15: none | low (pad) | Add rumble | Kaleb |
| G5 projectiles with travel time | F16: zip pulls before the web lands | low | Delay 0.08 s | Kaleb |
| G6 no random hits | F17: gunners roll | low | Aim at a locked point | Kaleb |
| G1 chips of 3 words; teach Z, T, R, Tab, G | D10 | low | New chips | Kaleb |
| G2 show the key | D12: no F chip when the getaway car is in range | low | Add the prompt | Open |
| G2 name every HUD icon | D14, PT: focus bar, level, tokens unnamed | low | Labels | Kaleb |
| G3 one name; refusals make a sound; dark backing | D16: three cache names, silent heal and finisher, toast subtitles | low | Text, sound, backing | Open |
| G1 beam on targets | D17: pigeon flocks have none | low | Add a beam | Kaleb |
| G4 no Tab; clear keys after Cmd | D18 | low | Clear on Cmd up; Tab is a choice | Open |
| A save keys survive a changed city | D19: progress saved by index | none yet | Stable ids and migration | Open |
| G8 ducking levels | T11 | low | Retune, duck the returns | Kaleb |
| G8 true peak -1 dBFS | T13: ceiling -0.26 | low | Limiter 0.87 | Open |
| G10 push HUD only when needed | T14: every 125 ms | low | Skip equal states | Open |
| A no allocation in the frame loop | T15 | low | Scratch objects | Open |
| G10 1/30 s frame clamp | T16: 1/15, projectiles do not substep | low | Substep projectiles | Kaleb |
| G9 fade particles near the camera | T17: sparks and splashes | low | Fade | Open |
| G8 takes of each sound | T18: looped wind, same effects | low | More takes | Kaleb |
| G10 assert capacity limits | T19: silent drops | low | Assert | Open |
| G10 WebGL context loss | T10: no save or message | low (rare) | Save and pause | Open |
| G9 fake glow without bloom | T9: Low, and Medium by day | low | Sprites | Kaleb |
| A dispose, one particle draw, one preset table, worker build | T20 | low | Small separate jobs | Open |
| G10 README matches the game | F, D: old keys in README | low | Update README | Open |

## Not proved in any source
Boss and challenge difficulty for a person, sound levels and mix by ear, a real gamepad, phone and pointer lock,
z-fighting, shadow shimmer, GPU cost and heap on a long run.
