# Minecraft LAN: movement checks and teleports

Last updated: 2026-12-02

## Bug
"Random glitches jump my position back to a previous state" on LAN.

## Causes found
- The host rejected a client move with a 16 block window per axis (`host-rules.ts` `moveOk`) and sent an unnumbered `tp` for every rejected move. Every move already in flight was rejected too, so the client got one `tp` per move in flight and snapped back again after each.
- After a portal the host put the player at the chunk centre at the old height, so the first move in the Nether or End (often 20+ blocks lower or higher) failed and pulled the player back.
- End gateways teleport the client locally, far past the window, so the host pulled it back to the gateway.
- Host-side teleports (/tp, ender pearl, bed) raced with moves in flight.

## Decided
- `net/host-move.ts`: teleport ids like Java's awaitingPositionFromClient. The host ignores moves until one acks the latest id, resends after 20 ticks with the same id, and the client applies each id once and only in its dimension.
- Limit is Java's: 100 blocks squared per tick (3x in creative/spectator), with one spare tick.
- A dimension change the host accepted frees the next move. A move from next to an end gateway is excused.
- A correction sends position only. Nothing from the network sets the local player's yaw or pitch.
- PROTOCOL is 2: `move` carries `tp` (ack), `tp` carries `id` and `dim`.

## Open
- Boat riding turns the camera with the mirrored boat yaw (`player/riding.ts` frame). A jumpy boat snapshot would turn the camera.
- Pointer lock can report spurious large `movementX` in Chrome; `player/input.ts` does not filter spikes.
