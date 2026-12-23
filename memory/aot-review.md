# AoT review: faults and rule breaks (2026-12-23)

Sources: three code reviews against GAME-DESIGN.md (movement, combat, multiplayer, audio, graphics, performance, controls, saves) and one blind playtest (desktop, phone, squad). Repeats are merged. Paths are under `aot/src/app`. Line numbers move as the code changes.

Notice = how much a player notices. Status: fixed, needs Kaleb (changes difficulty, feel, look, design, or adds a feature), open (clear, small, not done yet).
| Rule or fault | Evidence | Notice | Smallest fix | Status |
|---|---|---|---|---|
| Grabbed, nothing says how to get free | player.ts:106 | high | Show the escape prompt while held | fixed |
| Squad Esc says "Paused" while the fight goes on | game.ts:286, page.tsx:464 | high | Say the truth on the screen | fixed |
| Phone title: panels open off-screen, footer crosses PLAY | page.tsx:414-512 | high on phone | Layout fix | fixed |
| Camera faces the sky after a respawn | camera.ts:114-120 | medium | Level the view on respawn | fixed |
| Pause keeps a charged strike or spear; resume fires it | game.ts:105 | low | Disarm on pause | fixed |
| Wind plays through pause; audio runs in a hidden tab | game.ts:328, audio.ts | medium | Speed 0 when not playing; suspend | fixed |
| Prompt box covers the locked nape | ui-hud.tsx:442 | medium | Move the prompt | fixed on wide desktop windows (from 1000, 1300 or 1700 px by height) (ring covered 50 px before, 0 to 15 px after); open on phone and narrow windows |
| M mute not saved; Settings disagrees | game.ts:132 | low | Save through the page | fixed |
| Blade icons sit under "Spears" | ui-hud.tsx:760 | medium | Move the Spears row | fixed |
| Titans never attack or grab squad guests; rocks cannot hurt them | game.ts:285, titans.ts:1916 | high | Host runs titan hit checks for every scout | needs Kaleb |
| You respawn among the titans that killed you and are grabbed again | player.ts:521 (nearest standing depot) | high | Pick a depot with no titan near, or a short grace time | needs Kaleb |
| "Kill 8 titans" counts only your own kills in a squad; the wave moves on with it unfilled | run.ts:50, run.ts:280, titans.ts:1919 | medium | Count squad kills toward the objective | needs Kaleb |
| Phone upgrade cards cover the fight until tapped; banners print over them | ui-run.tsx:67, ui-hud.tsx:848 | high on phone | Move cards to the edge, or close them after some seconds | needs Kaleb |
| Flying out of the district with E. Every strike sets your speed to a lunge of at least 14 m/s where you look (`startSlash`), with no gas cost, cooldown or air limit. Measured: 12 presses looking up climbed 190 m, gas 100% | player.ts:479-482 | low unless sought | Limit air lunges, or make them cost gas | needs Kaleb |
| A squad host who pauses while held is let go by the titan | titans.ts:1707-1711 | low | Keep the grab while paused | needs Kaleb |
| Wall boss depot is not marked; all depot flames look alike | ui-hud.tsx:165, run.ts:61 | medium | Color the target depot's compass flame | needs Kaleb |
| Locked titan is not highlighted on the compass; four distances show | ui-hud.tsx:165-243 | low | Highlight the locked blip | needs Kaleb |
| Lore lines on the death and wave screens | ui-hud.tsx:868, titans.ts:316, border.ts:12 | low | "You died"; cut the flavor | needs Kaleb |
| "Squad" means both the AI soldiers and the online room | page.tsx:335 | low | Rename one | needs Kaleb |
| Same fact shown twice (banner plus score pop, toast plus objective) | ui-hud.tsx:848, titans.ts:1490 | low | Drop the repeat | needs Kaleb |
| Q changes part on release, not press | player.ts:1017-1023 | low | Cycle on press | needs Kaleb |
| F does two jobs (team attack, or attack/regroup) with one label | game.ts:273 | medium | Label shows what F will do | needs Kaleb |
| No gamepad, no rumble | input.ts:4 | low | Add them (feature) | needs Kaleb |
| Cut stops you in one frame; knockbacks stack | player.ts:434, titans.ts `hurt` | medium | Ease the cut exit | needs Kaleb |
| Air camera turns with velocity with no cap | camera.ts:124 | medium | Cap the turn rate | needs Kaleb |
| Camera passes through titans; nothing fades what blocks the view | camera.ts:61 | medium | Ray titans too, or fade | needs Kaleb |
| Lock-on can pick a titan behind you or behind buildings | player.ts:353 | medium | Require it to be in front and visible | needs Kaleb |
| Hitstop freezes the whole world, also for ally cuts | game.ts:87 | medium | Freeze only the two bodies | needs Kaleb |
| No wind-up glow; boss weak points also told in text | titans.ts:660 | medium | Add a glow | needs Kaleb |
| Gear tiers are hidden small percentages | progression.ts:69 | low | Give a felt unlock | needs Kaleb |
| Ally tendon and arm cuts do not count toward objectives | allies.ts:151, run.ts:280 | medium | Count them | needs Kaleb |
| Leaderboard key has no version | api/leaderboard/route.ts:6 | low | New key (empties the board) | needs Kaleb |
| Movement shares the reliable channel; no rejoin after reload | net.ts:44, party/server.ts:4 | medium on bad links | WebRTC, rejoin token | needs Kaleb |
| Phone low preset has no anti-aliasing; leaves get ink outlines; no glow sprites | render.ts:9, world.ts `noInk` | medium | Change the look | needs Kaleb |
| Stingers duck the music more than the rule allows | audio-engine.ts:23-30, 146 | low | Change the mix | needs Kaleb |
| Quality never goes back up after a drop | game.ts:162 | low | Step up after a long good stretch | needs Kaleb |
| No recovery message after a lost WebGL context | render.ts:149 | medium when it happens | Pause, bank the run, say reload | needs Kaleb |
| Sliding off the phone spear button still fires | ui-touch.tsx:147 | low | Add a cancel | needs Kaleb |
| Dash, spear and drill keys are not taught in play | run.ts:20-25, ui-hud.tsx:748 | medium | Key caps on drill lines and spear count | open |
| Prompts run 3 to 7 words and repeat until used 3 times | player.ts:105-121 | low | Shorten | open |
| One-time tips come back every run | titans.ts:203 | low | Save the seen list | open |
| Refused dash is silent | player.ts:708 | low | Play the `ui` sound | open |
| No "Click to look around" when the mouse is not captured | game.ts:186-192 | medium | Show the line | open |
| The click that captures the mouse also fires a hook | input.ts:83 | low | Skip that press | open |
| Mac: keys stick after Cmd | input.ts:138 | low | Clear on Meta keyup | open |
| Depot arrow label is Japanese only; death text faint; HUD text has no backing | ui-hud.tsx:154, 868 | medium on phone | Add "Depot", add backing | open |
| Words: neck/nape, hook/anchor, "Armored Titan is down" means kneeling, "Tap Lock" when the button reads NAPE | run.ts:21-24, titans.ts:1490, player.ts:117 | low | One name per thing | open |
| Wall flip and slingshot are named nowhere | ui-controls.tsx:15 | low | One line each | open |
| Desktop title menu jumps when a panel opens | page.tsx:429-447 | low | Keep the menu still | open |
| Scout sinks into a wall | world-collide.ts:194 | low | Find the case first | open |
| Squad: both named SCOUT, no "you" mark; no notice to a guest in the lobby when the host starts; no room code in pause | ui-net.tsx, page.tsx:307 | low | Small text | open |
| Room code cannot be selected | ui-net.tsx:85 | low | `select-all` | open |
| Female Titan hardened fists not sent to guests; guests hear no attack sounds | titans.ts:1894, 1916 | medium | Add to the snapshot | open |
| Host trusts a guest's hit with no reach check | titans.ts:1919-1933 | low (cheating) | Check reach on the host | open |
| No tests, no level-check script, no pool asserts | aot/package.json | none | Add them | open |
| Same sound take can play twice in a row | audio-bank.ts:87 | low | Remember the last take | open |
| Late music beats can play in a clump after a stall | audio-engine.ts:257 | low | Skip past beats | open |
| Settings text promises bloom; there is none; no "strong GPU" note | game.ts:23 | low | Fix the line | open |
| Player moves once a frame (about 3 m at 30 fps) | player.ts:736 | low | Substep collide | open |
| HUD object pushed every 0.1 s even when unchanged; per-frame allocations; far titans pose every frame | game.ts:341, allies.ts, titans.ts | low | Only if a profile shows it | open |
| Saves have no version; loose checks on load | progression.ts:20, page.tsx:80 | low | Add `v`, check values | open |
| Sun shadow map is not freed on dispose | render.ts:377 | none | `sun.shadow.dispose()` | open |

Already fixed earlier (not listed above): auto quality on slow machines, guest motion stutter, "Retreat" after the host left.
