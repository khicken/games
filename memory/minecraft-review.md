# Minecraft design review

Merged from three code rule checks, one browser playtest and one designer review (22 and 23 Dec 2026).
Paths are under `minecraft/src/`. Line numbers come from those reviews and may have moved since.
"Seen" means the playtest saw it in the browser. All other rows come from reading code.
GD = `GAME-DESIGN.md` section. Rows marked (yes) need Kaleb's yes before the fix.

## Breaks, worst for the player first

| # | Rule | Evidence | Notice | Smallest fix | Status |
|---|---|---|---|---|---|
| 1 | All input types work (GD 4) | Phone: an open inventory cannot be closed, only a reload gets out. `game/ui/container-screen.tsx:109-114`, `game/ui/creative-screen.tsx:121-124`, `game/player/touch.ts:179-193`. Seen (inventory only) | High | X button on touch | fixed |
| 2 | No Ctrl or browser keys (GD 4) | Sprint is Left Ctrl, so Ctrl+W closes the tab. `game/ui/settings.ts:57-65`, `game/player/input.ts:171`. Missing leave warning seen; tab close not run | High | `beforeunload` confirm while in a world | fixed: the browser asks first |
| 3 | Saves (GD 11) | A reload loses up to 30 s of play, also from the pause menu. The save on `pagehide` does not finish. `game/game.ts:~930`. Seen 3 of 3 | High | Save on pause and on container close, plus the confirm in row 2 | open: a reload during play can still lose up to 30 s. Saving on pause or container close was tried and removed, because chunks commit before player data and a quick reload then lost moved items. It needs chunks and player saved in one write |
| 4 | First win in 2 minutes (GD 1) | 2 of 13 new worlds spawned in a stone slot on a mountain; one led to a fall death. Respawn returns there. `game/game.ts:~385` (`safeSpot`). Seen | High, when it happens | Skip spots where the next columns are 3 or more blocks higher or lower | fixed |
| 5 | Handle full storage (GD 11) | A failed chunk save is never retried, and "Save and Quit" quits as if it worked. `game/world/index.ts:153-165`, `game/game.ts:886-888, 987-991` | High, rare | Keep the chunk dirty, retry, show "World not saved" | fixed (a dimension change can still lose that dimension's mobs and drops if saving fails) |
| 6 | No speed change in one frame (GD 5) | LAN guest is pushed back through a raised shield and during invulnerability, with no hop. `game/entities/combat.ts:133-138`, `game/net/host.ts:189-299` | High for guests | Give the guest's stand-in `invulnerable` and `onGround` | fixed (guests still get no upward hop from mobs) |
| 7 | Validate peer data (GD 12) | A survival guest can create any item, XP or block. `game/net/host.ts:916-929` | High | Allow list of types and data fields | fixed (a changed client can still spawn some mobs such as the wither, rate-limited) |
| 8 | Validate peer data (GD 12) | A "respawn" message heals a living guest. `game/net/host.ts:1111-1116` | High | Act only if the host has the guest as dead | fixed |
| 9 | Validate peer data (GD 12) | A guest can explode any point within 16 blocks with no bed or anchor. `game/net/host.ts:1005-1007` | High | Require the bed or anchor just used | fixed |
| 10 | Teach each control once (GD 1, 4) | No hints or tutorial. On phone, hold to mine and tap to use are never explained. `game/player/touch.ts:106-112, 141-145`. Seen | Medium, high on phone | Java's tutorial toasts, shown once (yes) | open |
| 11 | Small obstacles do not stop you (GD 5) | Phone: walking stops at every one-block step; Auto-Jump is greyed out. `game/ui/options-screen.tsx:174`. Seen | Medium | Auto-jump on touch (yes) | open |
| 12 | Text and controls fit a phone (GD 3) | Hotbar slots about 20 px, text 8 px at 844x390. `game/ui/gui.tsx:8-12`. Seen | Medium | Scale 2 for HUD and containers on touch (yes) | open |
| 13 | Every action reachable (GD 4) | Phone has no chat, commands, offhand swap, camera view or shift-click. `game/player/touch.ts:11-19`. Chat seen | Medium | Chat button and long-press on slots (yes) | open |
| 14 | All input types work (GD 4) | World list, options and key binds scroll by wheel only. `game/ui/options-screen.tsx:243`, `game/ui/world-screens.tsx:113` | Medium | Touch drag scroll | open |
| 15 | State resets on every exit (GD 6) | An open screen stays after death; a held stack survives; a chest can be used from spawn. `game/player/survival.ts:218-255`, `game/game.ts:265-270` | Medium | Close the inventory in `die()`, also for guests | fixed |
| 16 | Capture click does not attack (GD 4) | After one refused pointer lock, every later capture click also breaks or hits. `game/player/input.ts:252-258, 277-281` | Medium | Reset `lockFailed` when the lock works | fixed |
| 17 | Text matches the real state (GD 3) | Generate Structures, Bonus Chest, Simulation Distance, Smooth Lighting and Clouds Fancy/Fast change nothing. `game/ui/world-screens.tsx:317-318`, `app/page.tsx:283-286`, `game/ui/options-screen.tsx:124-139`, `game/entities/index.ts:436` | Medium | Grey them out; Simulation Distance can simply be read (default 12) | open |
| 18 | Phones default to low (GD 10) | Cloud sync copies desktop render distance and graphics to a phone, and back. `game/cloud/profile-sync.ts:36-40, 70-72`, `game/game.ts:316-318` | Medium | Keep graphics settings per device (yes) | fixed |
| 19 | Every attack has a tell (GD 6) | Guests see ghast, skeleton, breeze and guardian tells up to 0.5 s late or never. `game/net/host-sync.ts:6, 123, 138-146` | Medium | Send these flags on the tick they change | open |
| 20 | Validate peer data (GD 12) | Host trusts "I am blocking" with no shield. `game/net/host.ts:1107` | Medium | Require a shield in either hand | fixed |
| 21 | Validate peer data (GD 12) | Host trusts "I am dead": mobs and PvP ignore a guest who still acts. `game/net/host.ts:262, 781, 943` | Medium | Use the host's own dead flag, check it on "hit" | fixed |
| 22 | Real recordings for ambience (GD 8) | Rain is a short synth loop; underwater, cave and nether are synth too. `game/audio/synth/sfx-world.ts:209-216`, `game/audio/index.ts:148-153` | Medium | CC0 rain loop (yes) | open |
| 23 | The frame always renders (GD 10) | One `try` covers update and render, so a repeating error freezes the picture. `game/game.ts:624-688`. No known trigger | Medium, rare | Separate `try` for update; always render | fixed |
| 24 | Ally actions count (GD 7) | Guests cannot start a raid or get Hero of the Village. `game/systems/villagers/raid.ts:153-158, 195-199` | Medium, rare | Check and reward all players (yes) | open |
| 25 | All input types work (GD 4) | No gamepad support (no `getGamepads`; input is `game/player/input.ts`, `touch.ts`) | Medium for pad users | Add gamepad input (yes) | open |
| 26 | State resets on every exit (GD 6) | Damage does not wake a sleeper. `game/player/survival.ts:149-205, 505-514` | Low | Wake on a fresh hit | fixed |
| 27 | Available action shows its key (GD 2) | No "to Dismount" hint. `game/entities/riding.ts:29-36` | Low | Action bar line with the key or button | open |
| 28 | Text matches the real state (GD 3) | "Scanning your network" scans nothing, full signal bars, "Add Server" and "Refresh" are hollow, globe and accessibility buttons do nothing. `game/ui/multiplayer.tsx:80-94`, `game/ui/title-screen.tsx:157-211`. Title buttons seen | Low | Fix the line; grey out dead buttons | open |
| 29 | Prompts name the real button (GD 3) | Phone drop button says "Q" and overlaps the stick in portrait. `game/player/touch.ts:19`. Seen | Low | Arrow icon or "drop", moved up in portrait (yes for the look) | open |
| 30 | Toasts do not get in the way (GD 3) | Recipe toast covers the phone pause button. `game/ui/toasts.tsx:23-45`. Seen; tap not tested | Low | Put toasts below the button on touch | open |
| 31 | State resets on every exit (GD 6) | Item cooldowns (shield, goat horn) survive respawn. `game/player/survival.ts:482-502` | Low | Clear them on respawn | fixed |
| 32 | Fog, particles and underwater agree (GD 9) | Mobs fog less than ground at screen edges; rain ignores fog. `game/mesh/materials.ts:65-66, 157`, `game/render/weather.ts` | Low | Radial fog for all; fog fade on rain | open |
| 33 | No harsh synth tones (GD 8) | Records use raw square and saw waves. `game/audio/records.ts:24-42, 94-106` | Low | One low-pass per disc (yes) | open |
| 34 | No take twice in a row (GD 8) | Takes are picked at pure random. `game/audio/samples.ts:101-104`, `game/audio/index.ts:250` | Low | Skip the last take | open |
| 35 | One source per sound (AGENTS.md audio) | Hurt, eat, drink, chest and animal takes mix sources. `minecraft/public/sounds/LICENSES.md` | Low | Recut each from one source (yes) | open |
| 36 | Menu not louder than play (GD 8) | Menu -22.5 LUFS, idle day -24.2. `game/audio/index.ts:209`. One sample each, random music | Low | Measure again, then lower menu music (yes) | open |
| 37 | Offline level script (GD 8) | None in `minecraft/scripts` or `minecraft/tests` | Low | Add one | open |
| 38 | Validate on load (GD 11) | Settings, stats and item counts are not clamped; a chunk that fails to load is regenerated and can overwrite the save. `game/ui/settings.ts:108-116`, `game/player/index.ts:660-686`, `game/world/index.ts:224-233` | Low | Clamp; never save a regenerated chunk | open |
| 39 | Version and migration (GD 11) | World `version` is written and never read. `game/world/save.ts:20, 131` | Low | Small `migrateMeta` in `loadMeta` | open |
| 40 | Push HUD only on change (GD 10) | React HUD re-renders 10 times a second. `game/game.ts:667-675`, `app/page.tsx:195` | Low | Skip equal states | open |
| 41 | `dispose()` frees the GPU (AGENTS.md) | 8 portal trips: textures +1033/-988, programs +85/-70, framebuffers +24/-0. `game/game.ts:1005-1032`, `game/entities/rig.ts:109`, `game/ui/player-doll.tsx:111` (likely places) | Low | Find and dispose what stays | open |
| 42 | Share geometry and materials (AGENTS.md) | Each mob builds its own skin and geometry. `game/entities/model.ts:52-79`, `game/entities/rig.ts:42-43` | Low | Cache per part and skin | open |
| 43 | One frame loop (AGENTS.md) | Doll, horse screen and enchant book run their own loops. `game/ui/player-doll.tsx:162`, `horse-screen.tsx:56`, `enchant-book.tsx:76` | Low | Leave as an exception for now | open |
| 44 | No allocation per frame (AGENTS.md) | `game/player/index.ts:575`, `game/entities/visuals.ts:309`, `game/ui/player-doll.tsx:80` | Low, not visible | Reuse objects | open |

Count: 9 high, 16 medium, 19 low.

Status: rows marked fixed shipped on 23 Dec 2026. Each was proved with a failing test first, except the tab warning, which was checked in the game.

Left out because the code already has a fix: no automatic quality drop (`399cb60`), guest moves on the reliable channel and host timing of guest poses (`f07f448`).

## Unsettled or untested

- Boss and group fights (GD "learn the pattern"): needs a skilled player.
- Sound: layer levels not soloed; nobody has listened by ear.
- Loudness is a Target, so not counted: play was -23 to -24 LUFS. TNT clipping (+0.2 dBFS) is fixed.
- How often Chrome refuses the pointer lock (row 16).
- No real phone and no real tab close. Playtest was short (desktop about 8 min, phone about 4).
- Not played: LAN, combat, sleeping, the End, death or crafting on phone. No LAN row is reproduced.
- Chest, furnace and creative on phone likely share row 1; only the inventory was run.
- Seen once, not counted: a blank page after swipes on the stuck inventory; the "Lowered graphics" message on a first load while the machine was busy.

## Needs Kaleb's yes

From the table:

- Another default sprint key (the leave warning in row 2 does not need this).
- Tutorial toasts (row 10).
- Auto-jump on touch (row 11).
- Bigger HUD and containers on phone (row 12).
- Phone chat button and long-press on slots (row 13).
- Keep graphics settings per device; the README promises options sync (row 18).
- Raids for guests (row 24).
- Gamepad support (row 25).
- Making the dead settings, LAN scan or language menu really work (rows 17, 28).
- New or changed sound: rain recording, record filter, recut takes, menu level (rows 22, 33, 35, 36).
- Softer limiter so TNT does not clip.
- New touch button icons (row 29).

Designer ideas, best first. The one-line pitch: Minecraft you can hand to a friend as a link, on whatever they are holding.

1. Invite link: "Copy invite link", and opening `?code=` asks only for a name, then Join. Today the page ignores the address.
2. Two thumbs are enough on phone: auto-jump, tap a mob to hit, act where the finger is, bigger GUI, pixel icons.
3. First-day hints: Java's toast chain up to planks, then stop.
4. Find each other: locator dots on the XP bar in LAN worlds; sneaking hides you.
5. Dangers you can hear: Kaleb listens first, then replace only the rejected mob, cave and XP sounds (ask before any download).
