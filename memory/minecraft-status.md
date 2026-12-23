# Minecraft: guest performance check (2026-12)

Question: are players who are not the host slower? Answer from these tests: **no**. No code was changed.

## Setup
Dev build, headless Chrome on one PC (RTX 3060, shared with other test browsers, so frame times are noisy). Two tabs connected page to page: nostr relays stubbed in the test, MQTT closed, no ICE servers. One side draws slowly while the other is measured.

## Numbers (frame median/p95/p99/max ms; busy = main thread ms per second)
| Case | Guest | Host |
|---|---|---|
| Walking into new land (noisier run) | 35/52/54/174, busy 311 | 35/42/53/57, busy 590 |
| Standing | 17.3/18/18.3/19, busy 187 | 17.3/18/18.2/35, busy 312 |
| 60 mobs | 17.4/18/18.3/19, busy 338 | 17.4/18/18.2/53, busy 447 |
| 256 TNT | 17.4/18/35/105, busy 409 | 17.4/18/35/36, busy 467 |
| Water | 17.4/18/18/18, busy 199 | 17.3/18/18/18, busy 348 |
| CPU 4x slower, walking | 33/67/133/183 | 33/67/100/367 |
| CPU 4x, 60 mobs | 50/83/83/100 | 83/117/150/150 |
| CPU 4x, TNT | 17/233/350/433 | 67/367/550/550 |

- Join: playing after 4-6 s, all 361 chunks after 11-13 s. With CPU 4x: 13 s.
- Guest network: about 14 KB/s standing, 65 with mobs, 145 walking or water, 180 TNT. Out about 4 KB/s.
- 10 minutes flying: guest heap 31-35 MB, host 43-49 MB. No growth. No long tasks over 150 ms. In minutes 6-10 guest p95 rose to 33-50 ms while its main thread stayed about 25% busy (likely the shared GPU).
- Movement of others, as the guest sees it: 4.3 b/s walker reads median 4.3, p5-p95 4.2-4.4 (one run of 2.9-5.7). No frozen frames. With CPU 4x: 4.0-4.5.

## Left (not guest-computer faults)
- A weak computer is slow as host or guest. The game has no automatic quality drop (GAME-DESIGN.md section 10). Players can lower Render Distance and Graphics by hand. At CPU 4x, render distance 5 with fast graphics helped standing (one run 8 ms render against 12-17) but not walking, so an automatic drop was not added.
- The host sees a guest walk less evenly (2.5-6 b/s for a 4.3 walk) at full speed. This is on the host's screen. See `net/avatars.ts` and the host's `move` handling.
- Join fill is paced at about 3 chunks a tick (`CHUNK_EST` 24 KB in `net/transport.ts` against `CHUNK_BACKLOG` 48 KB in `net/host.ts`). The real chunk size was not measured; if it is much smaller, joining could be faster. Check on a slow link first.
- The music synth (`renderPiano`) runs on the main thread, both roles.

## Not tested
Two real computers, real internet or LAN, NAT, the MQTT relay fallback, a phone, a weak GPU, a production build.

# Slow computers: automatic quality drop (2026-12-23)

This replaces the first "Left" item above (no automatic drop; render distance did not help walking).

## What it does
- `render/governor.ts`: under 55 fps for about 4 s of play, one step down. Steps: view distance 8, then 6, then resolution 75%, then 50%. View distance limits both loaded and drawn chunks. Saved settings are not changed.
- Resolution steps are skipped while main thread work fills over half the frame (they gain nothing there).
- Up again after 10 s at the frame cap with main thread time to spare. A drop within 30 s of a raise makes the next raise wait 4 times longer.
- Off once the player picks Graphics, Render Distance, Clouds or Particles (`autoQuality` in settings). Settings saved earlier with a changed value of these count as picked.
- Says "Lowered graphics to keep the game smooth" once per page load.

## What costs time when walking into new land
No single hot function. The cost grows with the loaded radius: section culling, chunk lighting and meshing, draws. Same build, CPU 4x, walking: radius 12 is 35.7/64.9 ms (median/p95), radius 8 is 16.1/35.3, radius 6 is 16.9/30.6. Half resolution did not help there.

## Numbers (production build, frame ms median/p95, last 10 s; "before" = autoQuality off)
| Case | Before | After | Settled |
|---|---|---|---|
| Host, CPU 4x, standing | 22.7/46 | 15.8/28.7 | level 1 |
| Host, CPU 4x, walking | 34/63.4 | 17.1/35.4 | level 2, 1280x720 |
| Guest, CPU 4x, standing | 16.7/24 | 16.6/20.3 | level 1 |
| Guest, CPU 4x, walking | 17.2/31.2 | 17.4/34.7 | level 1, no gain |
| Host, software graphics, standing | 363/447 | 129/187 | level 4, 640x360 |
| Host, RTX 3060, standing and walking | 16.3/20-22 | 16.2-17/21-23 | level 0, same picture and draw calls |

A guest already loads only 8 chunks, so level 1 only brings its fog nearer. Software graphics is still not playable.

In the running game: message shown, steps down while slow, back to level 0 in about 60 s at full speed, and picking Graphics turns it off (still level 0 after 25 s slow). On the RTX 3060, joining a new world never lowered it. One run, flying at 11 blocks/s while other test jobs used 70% of the CPU, held 45-54 fps for 4 s, dropped one level and came back 10 s after full speed.

## Not tested
A real slow computer, a phone, two computers, Firefox or Safari. CPU throttle does not slow the workers or the GPU.

## Known risk
The screen refresh is read from the first 12 frames, so a slow screen, a battery saver or the Max Framerate cap does not count as slow. A battery saver that starts in the middle of play is not re-read: the quality drops after about 4 s. Picking any graphics setting turns this off.

## Ideas
- Upload the section draw-order textures only when they change (about 1 ms a frame at CPU 4x).

# Host sees a guest walk evenly (2026-12-23)

Fixes the second "Left" item of the guest performance check.

## Cause
- A snapshot was timed by the host's tick, but a guest's position in it is as old as its last `move`. The two tick clocks drift, so one tick holds 0, 1 or 2 new moves.
- `move` went on the reliable ordered channel, so one lost packet held back every move after it.

## Fix (additive, PROTOCOL still 3)
- `move` has `at` (the guest's tick time). The host turns it into its own clock (`host-move.ts` `stamp`) and puts it on the guest's pose as `PlayerSnap.at`. Older guest: arrival time is used. Older host or viewer: ignores both.
- `move` goes on the unordered channel (`sendFast`).
- Movement checks and teleports are unchanged.

## Numbers (dev build, two headless pages on one PC, guest holds W on a flat stone path, speed over 100 ms in blocks/s p5-p95; frozen = frames with no movement)
| Case | Before | Time stamp only | Both |
|---|---|---|---|
| No added delay | 3.0-5.6, 9 of 219 frozen | 3.9-4.6, 0 frozen | 4.25-4.37, 0 frozen |
| 40 ms + 0-40 ms jitter, 5% loss | 1.3-7.1, 56 of 280 frozen | 2.3-6.2, 32 of 354 | 4.1-4.5, 0 of 261 |

The guest sees the host as before (4.2-4.45). Loss was simulated in the test (ordered channel: 200 ms late and holds back the rest; unordered: dropped). One run of each; frame time 16-25 ms (the PC was shared). Unit test: `tests/lan-move-clock.test.ts`.

## Not tested
Two real computers, a real network, the relay fallback (moves can now be dropped there), a third player, riding, an older peer against a newer one, the production build in a browser.

## Known risk
An action (place, use, hit) still goes on the ordered channel. After a lost packet it can arrive behind newer moves, so the host could rarely refuse one made at the edge of reach while moving away.
