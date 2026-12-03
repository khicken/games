# Minecraft LAN audit

Last updated: 2026-12-03

## Fixed
- Host gamerules (`/gamerule`, `/difficulty`) reached clients only in `welcome`. Now a `rules` message goes to all clients when they change (no PROTOCOL bump, old clients ignore it). `host-health.ts` also honours damage rules, `naturalRegeneration`, void vs totem, and per-source exhaustion.
- Creative host hid survival clients from mobs (`host.ts` picker). Now `host-rules.ts` `nearestTargetable`.
- Container screens of a client close when the block is air, the mob died, or the player is 8+ blocks away (`containerGone`, `viewTick`). Stops the break-while-open dupe.
- A rejected block edit resends the block entity (`correction`).
- Remote chat drops section signs and control characters (`cleanChat`).
- Client horse jump pulse survives two steers between host ticks (`host-ride.ts` `spend`).

- `/gamemode`, `/xp`, `/clear`, `/advancement` apply to every selected target. `ctx.netPlayer(p)` (host.ts `remoteHandle`) gives the host copy of inventory, XP and mode sends, and a new `advcmd` host message (no PROTOCOL bump, old clients ignore it). With cheats, a stale client `inv` message can flip a remote's mode back for one round trip before the client applies `gm`.
- `showDeathMessages` false now silences the host's `died` and `player_died` broadcasts (no automated test: host.ts has no harness).

- Arrow and trident hits on a remote player gave only the arrow's own 0.2 push. `net/pvp.ts` `shot` now knocks 0.4 away from the projectile (`knockBody`, armor resistance) plus 0.6 per Punch level along its flight. Singleplayer arrow-on-player (`entities/projectiles.ts`, ~0.2) is unchanged; Java gives 0.4 there too.
- Piercing arrows stopped at the first player. `projectiles.ts` `piercedPlayers` counts players toward the pierce level.
- Host's own open container screen closes when its block becomes air (`game.ts` tick, next to the entity-screen check).
- A client placement the host rejected kept the item spent. Client-side `createPlacementRefunds` (`predict.ts`): when the host's block id replaces a just-placed one, one item is added back, only for survival/adventure and only when the held item is the block's own item (so buckets, flint and fire never refund). Chosen over a host `setinv` resend: the host record lags the client by up to 2 s, so resending it would refund legitimate placements and allow a dupe loop.
- `/time set day` and a night that ends on its own now wake remote sleepers (`host.ts` `tickSleep`, `isNightTime`).
- Avatars: leather dye, armor trim, enchant glint (held, off hand, armor, elytra), elytra wings, glide tilt, bow/crossbow draw, shield block, trident and spyglass arm poses (`net/avatar-gear.ts`, `avatars.ts`). PROTOCOL stays 3: `Equip.x` and flag bits `use`/`useOff`/`glide` are additive, old peers ignore them. Host cleans `x` (`cleanGear`).

## Open (not fixed)
- Avatars: no eating/drinking pose and no full-trim texture accuracy (trim is the approximate pattern the armor layer already draws); bow draw frames are timed locally from when the flag arrives.
- A host-run player hit by a remote's arrow (`entities/projectiles.ts` player branch) still gets the 0.2 push.
- Host's own sleeping player is not woken by `/time set day` (not checked, outside the remote-sleeper lead).
