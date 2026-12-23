# AoT status (2026-12-23)

All runs: one PC shared with other agents, local PartyKit server, headless Chrome with the GPU flags.
A test build (`window.__aot` switched on by hand, not committed) drove the game.

## Guest performance (medium, 1280x720, before the fixes)
- No guest-only frame cost. Solo, host and guest all ran at 55-60 fps at waves 2, 7 and 20 (2 players). With 4 players: host 57-59, guest 55-60.
- Snapshot handling on the guest: 0.5-1 ms a frame (the host spends 0.7-1.2 ms on titans). JSON parse 0.01 ms. No long tasks, flat heap.
- Snapshots: about 11 a second, 0.8-2.5 KB. Guest receives 12-28 KB/s.
- With CPU throttled 4x both roles were slow and the runs were noisy. No guest-only cause showed.
- The real guest fault was motion: titans and scouts froze, then jumped.

| Guest, wave 20, 2 players | frames still / uneven before | after |
|---|---|---|
| titans, no added delay | 5.5% / 27% | 1.4% / 10% |
| titans, 60 ms packet jitter | 21% / 59% | 1.4% / 13% |
| scout, 60 ms packet jitter | 30% / 83% | 0.2% / 10% |
| titans, guest CPU 4x | 25% / 80% | 2.8% / 25% |

## Fixed
- Squad guests: remote bodies were blended between the last two snapshots by arrival time. Each message now carries the sender's clock and plays slightly in the past from a short buffer (`createTimeline` in `net-titans.ts`). Server unchanged, so no PartyKit deploy.
- Auto quality: the frame timer stopped at 1/30 s, so a slow PC read 30 fps. Before (CPU 10x, two runs): drop to low, no gain seen, back to medium, auto quality off. After (CPU 4x): medium to low at 8 s, then 58-60 fps. No change in three unthrottled runs.
  - It now needs two slow spells in a row before it drops, and skips the first second. Without that, one stall dropped a 60 fps run to low.
  - Under 27 fps the lower step is kept even with no gain (a 30 Hz cap reads about 30 and is still undone). Before: CPU 10x and software graphics went back to medium with auto quality off. After: both end on low at 0.75 resolution (10x, two runs: 14 and 19-23 fps; software graphics: 3 to 10-11 fps). CPU 4x drops to low and runs at 60; unthrottled high stays high.
- After the host computer slept, guests saw titans stutter from then on (the sender clock fell behind and the offset rose only 2 ms a snapshot). Now an offset more than 1 s out is reset. Still titan frames after a 5 s freeze of the host clock: 80% before, 1.3% after. Real sleep not tested.
- The results card said "Retreat" when the host left. It now says "Room closed".

## Tested, no fault
- 4 players at wave 7: all see the same titans, boss health and 3 other scouts. Each guest's cut counts. All see the boss die.
- A guest leaving: the others drop to 2 other scouts and play on.
- A fifth player reads "Room is full".
- Host leaves in a boss fight: titans hold still for the 10 s grace, toast at 10 s, results card at 12.6 s.
- Phone (iPhone 13 emulation, real touch events): portrait shows the rotate screen; turning in play pauses; all buttons on screen with no overlap; stick, look, slash, gas, anchors, dash, lock work and release. Spear: 0.5 s hold does not fire, 1.3 s hold fires. Spear with stick and look at once fires.

## Not tested
- A real phone, two real machines, a real network.
- A small GPU budget (only CPU throttle).
- Team attack button by touch.

## For Kaleb to decide (not changed)
- Titans never attack squad guests. Only the host takes their hits. This changes difficulty.
- Sliding a finger off the spear button still fires on release. There is no cancel.

## Ideas
- Say "Host lost, waiting" during the 10 s grace.
- Each remote scout costs about 145 draw calls (4 players about 650, solo about 230). Merge the scout meshes.
- A host hitstop or slow motion also freezes the titans for guests.

## Playtest round (2026-12-23, later)
Fixed, each seen before and after in the running game (full list of faults and breaks: `aot-review.md`):
- A grab now shows how to get free, every time.
- A squad pause says "Not paused". The host takes no damage while there (titans ignore a paused host). Solo still says "Paused".
- Phone menu: a panel opens from its top, and the footer no longer lies over PLAY.
- The camera is level after a respawn.
- A pause drops a charged strike or spear; wind stops when paused; sound stops in a hidden tab.
- M mute is saved. Blade icons sit under "Spares".
- On wide desktop windows the prompt sits low while a target is locked, off the mid-screen nape. Phone is unchanged (open).
