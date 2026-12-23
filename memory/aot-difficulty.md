# AoT difficulty

Last updated: 2026-12-22

## Why
Player feedback: one thunder spear killed almost anything, the Female Titan was slow and easy, and late waves were a grind.

Cause: a spear did 52 damage, ignored hardening, homed on its target, and a chest hit could count as a nape hit. One perfect blade cut also killed an open boss. Scaling started only after wave 10.

## Kaleb's choices
- Early waves stay easy to learn. Later waves get harder, not longer.
- Controls stay simple.
- Spears need a charge.
- "Maybe remove beacons" was read as supply depots. Not confirmed by Kaleb.

## What changed
- Spears: hold 0.9 s, 2 carried, no homing, one refill per 4 s at a depot. They crack a hardened nape for 3.5 s and cannot finish a boss.
- Bosses: 2 full nape cuts (Beast 3), one more from wave 14 and again from wave 26. Each full cut closes the opening and speeds the boss up.
- Female Titan: runs at 22 m/s (was 11), leaps to close distance, links up to 3 blows, then rests for 1.3 to 1.9 s.
- Waves 1 to 4 keep their size and speed. Later waves add speed, damage, attack rate and nape guards.
- Titans per wave stop at 26 (was 40). A horde stops at 39 (was 60).
- Depots open: 5, then 3 from wave 6, then 2 from wave 11. A depot objective adds its own depot.

All scaling numbers are in `aot/src/app/titan-waves.ts`.

## Open
- No human playtest yet. Boss difficulty by feel is not confirmed.
- Phone touch, the spear charge and both orientations were tested in emulation on 2026-12-23: see `aot-status.md`. A real phone is not tested.

## Squad test, 2026-12-22
Two browser windows on a local PartyKit server, wave 7. Three faults were found and fixed:
- Guests did not see the Beast Titan rocks. The host now sends them in the snapshot.
- The titans stopped for the squad when the host paused. A paused host now continues to run them.
- The boss objective failed for each player who did not make the last cut. It now completes for all players.

Three or four players and a host that leaves in a boss fight were tested on 2026-12-23: see `aot-status.md`.
