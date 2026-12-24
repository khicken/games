# HOLLOWMERE review: open breaks and fix list (23 Dec 2026)

**Status, same day:** all FIX NOW items (1 to 31) are fixed and pushed, checked in the game (`zelda-status.md`). The owner questions are still open.

From reviews A, B, C and a first play. Paths are under `zelda/src/app/`. Notice: H / M / L.
Proof: **Run** = seen or measured. **Code** = read in the code only: a hypothesis until reproduced in the game.
FIX NOW lines were checked against commit 9906d99. OWNER lines were not re-checked: line numbers are the reviews'.
To reach bosses, trials and the ending: dev handle (`game.ts:881-911`) or an edited save.

Dropped as already fixed: game running behind the rotate screen; keyboard names in phone and pad toasts, trial cards
and hints; the 16-word Cliffwatch rule.

## 1. FIX NOW (worst first)

| # | Rule: finding | Evidence | N | Smallest fix | Reproduce | Proof |
|---|---|---|---|---|---|---|
| 1 | 8 (real takes): 6 of 7 flesh hit clips are silent (-52 to -62 dB peak), the 7th is driven far over full scale. Hurt and death are mostly silent too | `public/sfx/hit-flesh-*.mp3`; `audio-sfx.ts:35`, `:237`, `:265`, `:272` | H | Drop or re-cut the silent takes, lower `LEVEL.hit` to about 1, give the rock thud (`:238`) its own level. Make `level-check.mjs` fail a silent take. Owner listens | Hit enemies 10 times; get hurt. Or `ffmpeg -af volumedetect` per file | Run (files) |
| 2 | State reset: boss music stays after death or quit | `audio.ts:105-106`, `:177` | H | Clear `bossFlag` on `died` and in `menuMusic(true)` (`:285`) | Wake the Warden, die, respawn and listen | Run (offline engine) |
| 3 | 3.7: all 4 journal trial rules are wrong ("6 rings in 75 s", "3 waves", "Push 3 blocks", "8 targets in 60 s"). Cliffwatch counter says "rings" for steps | `ui-store.ts:60-66` | H | Rewrite from the real trials (2 knots; parry lesson and 2 waves; pull blocks onto 3 plates; targets, no timer). "steps" for Cliffwatch; check the bonus rings | Open the journal before lighting each beacon; compare with the trial card | Code |
| 4 | Approved: after a big hit, move again when protection ends (0.9 s). Now 1.15 s | `player.ts:986`; `contracts.ts:364` | H | `1.15` to `PLAYER.hurtIFrames` | Take a Warden hit; time `action === "hurt"` | Code |
| 5 | 1.8: after New Journey the control chips never show again | `ui-hud.tsx:51-57`; `ui-app.tsx:196-201`; `ui-store.ts:136` | H | Remove `hollowmere.chipsSeen` when starting a new journey | Play until chips show, quit, New Journey | Code |
| 6 | 4.14: Controls page has no Thread or recall; lists middle mouse for Bow (it is Lock); Dodge lacks C; names a "Glide" and a "Hand" button that are not shown | `ui-pages.tsx:404-418`; `input.ts:31`; `input-touch.ts:53`, `:56` | H | Correct `ROWS` | Pause, Controls, on desktop and phone | Run (no Thread row) |
| 7 | 11.5: no way to leave the Cliffwatch trial except death. Panel, rule card, music stay; autosave off; fast travel does not end it | `landmark-trial-cliff.ts` (no leave radius); `game.ts:635`, `:789-795` | H | Leave radius in teach and test that emits `trialFail`, wide enough for the route. Also end a trial on travel | Start it, walk or travel away | Code |
| 8 | State reset: ending music never stops, also in a New Journey | `audio-music.ts:171`, `:782` | M | Set `state.ending = false` when the menu starts | Finish, quit to title, New Journey | Code |
| 9 | Approved: add the 2 missing heart pieces (22 exist, 24 promised) | `contracts.ts:361`; `landmark-paths.ts:23-51` | M | Change 2 `glimmer` secrets to `shard`. Old saves can still claim them (new ids) | Count shard sources; collect the 2 new ones on an old save | Code (10 secrets + 7 sites + glade + 4 beacons) |
| 10 | 11.5: walking out of the Thornring lesson ring leaves the trial on (panel, no autosave) | `landmark-trial-wood.ts:171-176`, `:202` | M | Emit `trialFail` in `quitTeach`; update `scripts/trials/wood-sim.ts:101` | Start Thornring, leave the ring during the parry lesson | Code |
| 11 | 1.8 / 4.12: phone chip says "Tap enemy"; tapping does nothing | `guide.ts:28`; `camera.ts:245` | M | "Tap Lock" | Phone, get near an enemy | Code |
| 12 | 2.1 / 3.8: chips without a key ("Glide", "Jump to ride", "Shield on glint"); "R Link to next knot" is over 3 words | `player.ts:1216`; `guide.ts:21`, `:24`, `:139` | M | Glide: use the device chip text in the HUD. "Space to ride", "Right mouse on glint", "R Next knot" (same for pad) | New browser profile; high drop with glider; first ride; first parry | Code |
| 13 | 6.5: Q locks an enemy behind the camera and swings round | `camera-lock.ts:38` | M | Skip when `ang > 1.2` | Only enemy behind you, press Q | Code |
| 14 | 6.13: after dying mid-attack the Warden retry skips the roar shake and flare | `enemy-warden.ts:270-292`, `:402-403` | M | `this.step = 0; this.hitN = 0` in `wake()` | Die during a Warden swing, walk back in | Code |
| 15 | 1.14: "Turn back" shows once ever | `ui-hud.tsx:418-427`; `game.ts:597-605` | M | HUD: never mark `edge` seen or check it | Walk to the world edge twice | Code |
| 16 | 2.5: leaving a trial arena says only "Trial failed" | `ui-hud.tsx:325-327`; `landmark-trial-bluff.ts:195`, lake `:328`, wood `:202` | M | Also say "You left the arena." on the leave paths | Start a trial and walk out | Code |
| 17 | 3.8: lore panel Close shows "E", but E does nothing | `ui-screens.tsx:276`; `ui-app.tsx:131-137`; `input.ts:27-30` | M | Close the panel on KeyE | Read a lore stone, press E | Code |
| 18 | 4.9: nothing says to click to capture the mouse | `input.ts:133-149`, `:323` | M | Chip "Click to look around" when on keys and not locked | Esc, then Resume at once; or first click of a session | Code |
| 19 | 8 (mute on pause): the charge hum goes on while paused | `audio.ts:129`; `audio-sfx.ts:529` | L | Silence the charge loop on pause. Do not mute the whole effects bus: death also pauses and its sound would be cut | Hold a charge, press Esc | Run (offline engine) |
| 20 | 5.7: bow with 0 arrows does nothing on press | `player.ts:819` | L | Toast "No arrows" or the existing `error` cue | Fire all arrows, press F | Code |
| 21 | 3.5: a refused trial start plays the normal chime | `landmarks.ts:199-200`; `audio-sfx.ts:469` | L | Play the existing `error` cue for this toast | Start Windward without the bow | Code |
| 22 | 3.2: "Hand" (button says "Use"), "Sword" (button says "Attack") | `ui-hud.tsx:115`, `:689`; `guide.ts:17` | L | "Use", "Attack" | Phone: fail a trial; parry an enemy | Code |
| 23 | 3.4: two lines of 11 words | `ui-screens.tsx:46`; `landmark-trial-bluff.ts:13` | L | "Start over? Your journey will be erased." / "You need a bow. Look in Mirebrook mill." | Title, New Journey with a save; Windward without bow | Code |
| 24 | 6.11: riposte glyph time does not match the window (1.4 s) | `game.ts:326`; `ui-hud.tsx:400` | L | Use `SWORD.parryStun` in both | Parry, watch glyph against the stun | Code |
| 25 | Respawn keeps a vault or pending fall damage (drag to death spot, or hurt after respawn) | `player.ts:1616-1648` | L (bad) | Reset `vaultT`, `landPendQ`, `atkBuf`, `dodgeBuf`, `skidT` in `place()` | Die during a vault, or with fall damage pending | Code, rare |
| 26 | Warden shockwaves and bolts go on after it dies and can kill Wren | `enemy-warden.ts:373-376`, `:808-826` | L | Clear waves and bolts in `die()` | Kill it with a shockwave in the air | Code, rare |
| 27 | Touch laptop or tablet with mouse: a finger tap locks the pointer | `input.ts:133-134`, `:205` | L | Refuse the lock when the last pointer was touch; release on touch | Coarse pointer, tap New Journey | Half run: lock seen, stuck stick not. Needs hardware |
| 28 | 10: lost graphics context does not save | `render.ts:449-452` | L | Save on `webglcontextlost` | `WEBGL_lose_context`, reload | Code |
| 29 | 10: `route()` is unguarded, a throw skips the frame's render | `game.ts:373-376` | L | `run("route", route)` | Inject a throw in a reducer | Code |
| 30 | 10: top quality not labeled | `ui-pages.tsx:339-345` | L | One line: needs a strong desktop GPU | Settings, Quality | Code |
| 31 | No player effect: silent capacity drops; allocations in the frame loop | `audio-space.ts:91`, `combat-props.ts:126`; `game.ts` run closures | L | Dev-only warnings; hoist closures | Console; heap over 2 min | Code |

No action: 5.1 for dodge and knockback, 5.4 (substeps make jumps frame-rate safe), one-source thunder (AGENTS.md:73).

## 2. OWNER DECIDES (yes / no)

| # | Question | Finding and evidence | N |
|---|---|---|---|
| 1 | Give enemies a ground shadow at every quality level? | Medium and up: enemies cast nothing. `render.ts:526` | H |
| 2 | Also make landmarks and rocks cast shadows on the ground (look change)? | 9: only tree shade. `render-look.ts:213-215` | H |
| 3 | Show an edge arrow when the target is behind you? | First play: no marker for 25 s (seen once). `ui-hud.tsx` world marker | H |
| 4 | Show what to do in the first block puzzle, and why a thread missed? | First play: not solved | H |
| 5 | Keep the camera out of the hedge and boulder by the first climb? | First play: screen filled with leaves. `camera-collide.ts`, `contracts.ts:1276` | H |
| 6 | Make phone text bigger? | 7.7 to 9.9 px at 844x390 (measured) | H |
| 7 | Add more to meet between places? | First play: 60 s of empty walk; beacons 450 m apart | M |
| 8 | Put a light beam over unlit beacons? | 1.4: only a glint. `landmark-beacon.ts:323` | M |
| 9 | Explain "Wick", "knot", and that the Glade is not one of the four? | First play: unclear words | M |
| 10 | Remove doubled messages (toast plus Tallow) and "Trial started", dawn, dusk banners? | 3.5, 3.6. `companion.ts:30-56`, `ui-hud.tsx:319-372` | M |
| 11 | Also stop ending music on "Explore freely"? | FIX 8 only clears it at the menu | M |
| 12 | Aim phones at 60 fps and lower the preset when slow? | 10: scale only; phones target 30. `render.ts:239-275`, `state.ts:202` | M |
| 13 | Test memory on your iPhone, then load sounds only when needed? | About 226 MB decoded audio (estimate). `audio-samples.ts:130` | M |
| 14 | Fade particles near the camera and cap new ones per frame? | 9. `render-fx.ts` | M |
| 15 | Add more tree, rock and bush shapes? | 9: 1-3 per kind. `nature-trees.ts:138`, `nature-props.ts:243` | M |
| 16 | Make Warden hooks and riposte land 0.1 s later, with the blade (a bit easier)? | 6.4. `enemy-warden.ts:547-573`, `player.ts:856-868` | M |
| 17 | Add combat feedback: enemy health pips, trail, squash, camera nudge, next-target mark, charge glow, stagger look? | Old audit 2.1, 2.3, 2.7, 4.6. `audio-sfx.ts:200-208` | M |
| 18 | Add tap-an-enemy to lock on phones? | 4.12. `input-touch.ts` | M |
| 19 | Let a dodge cut a big hit short after 0.5 s? | Unused `hurtBigCancel`, `contracts.ts:352` | L |
| 20 | Keep sprint speed into attacks, and smooth the skid restart? | 5.1, 5.3. `player.ts:1064-1088` | L |
| 21 | Add a walk key, softer start, cheaper climb-jump? | Old audit 1.1, 1.7. `contracts.ts:331`, `:358` | L |
| 22 | Allow charging from standing still, and show that air attacks cannot be blocked? | Old audit 2.3, 2.4. `player.ts:849` | L |
| 23 | Add rumble on dodge, land and glide? | Old audit 1.5, 6. `game.ts:324-350` | L |
| 24 | Add small cues: stamina cost preview and wheeze, Climb and Grab prompts, shard pose, speed lines, walk dust, crouch slide? | Old audits. `ui-hud.tsx:210-225`, `player.ts:1741` | L |
| 25 | Label hearts and stamina, and show the ring while the rain message is up? | 2.4. `ui-hud.tsx:368`, `:596`, `:704` | L |
| 26 | Re-record Tallow's "line" as "Thread"? | 3.2. `companion.ts:23-24` | L |
| 27 | Make arrow keys turn the camera instead of moving? | Old playtest. `input.ts:26` | L |
| 28 | Polish art: dome, brambling, eye glow, village smoke and windows, banners, puddles, glow on Wren, clickable-looking map names? | Old graphics audit; first play 9, 10. `landmark-spire.ts:240`, `enemy-models.ts:16` | L |
| 29 | Polish sound: left and right steps, muffled indoors, waterfall sound, spirit speech, more bells, a second roar (download)? | Old audio audit 1.2, 1.5, 4, 5; 8 (roar has 1 take) | L |
| 30 | Spend time to shorten the load stall (build the world off the main thread)? | 10. No worker; not measured | L |

Already decided, no question: glimmer shop and Ember Seeds wait for the design direction (`.factory/DECISIONS.md`).

## Not tested

Level-check script (rules 121-123), a real phone, gamepad, sound by ear, combat and bosses by hand.
