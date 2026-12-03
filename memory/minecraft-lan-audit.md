# Minecraft LAN audit

Last updated: 2026-12-02

## Fixed
- Host gamerules (`/gamerule`, `/difficulty`) reached clients only in `welcome`. Now a `rules` message goes to all clients when they change (no PROTOCOL bump, old clients ignore it). `host-health.ts` also honours damage rules, `naturalRegeneration`, void vs totem, and per-source exhaustion.
- Creative host hid survival clients from mobs (`host.ts` picker). Now `host-rules.ts` `nearestTargetable`.
- Container screens of a client close when the block is air, the mob died, or the player is 8+ blocks away (`containerGone`, `viewTick`). Stops the break-while-open dupe.
- A rejected block edit resends the block entity (`correction`).
- Remote chat drops section signs and control characters (`cleanChat`).
- Client horse jump pulse survives two steers between host ticks (`host-ride.ts` `spend`).

- `/gamemode`, `/xp`, `/clear`, `/advancement` apply to every selected target. `ctx.netPlayer(p)` (host.ts `remoteHandle`) gives the host copy of inventory, XP and mode sends, and a new `advcmd` host message (no PROTOCOL bump, old clients ignore it). With cheats, a stale client `inv` message can flip a remote's mode back for one round trip before the client applies `gm`.
- `showDeathMessages` false now silences the host's `died` and `player_died` broadcasts (no automated test: host.ts has no harness).

## Open (not fixed)
- Arrow and trident hits give players too little knockback (check singleplayer first).
- Piercing arrows stop at the first player; avatars lack dye, trim, glint, elytra wings and use poses.
- Host's own open container screen is not closed when a client breaks the block.
- A rejected placement does not restore the client's inventory slot until the next sync.
- `/time set day` does not wake remote sleepers (only the day rollover does).
