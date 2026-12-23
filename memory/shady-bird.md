# Shady Bird: summary

Last updated: 2026-12-22

A 3D social-deduction game for 4 to 10 players in a browser. City pigeons do night jobs. One or two birds are cuckoos and put pigeons in bags. The app is in `shady-bird/`. The rules and the art direction are in `shady-bird/DESIGN.md`. The network research is in [shady-bird-netcode.md](shady-bird-netcode.md).

## Decisions. Do not undo these without a question to Kaleb.

- **Name: Shady Bird.** Kaleb decided this on 2026-12-21. Before that it was "Stool Pigeon", then "Among Us: Shady Bird". The git branch is still `stool-pigeon`. A subagent found no game with the name Shady Bird (not a trademark check). The main address is `/shady-bird`, and `/among-us` redirects to it. The birds, maps, mini-games, text and sounds are our own.
- **Player text is normal spoken English.** Kaleb decided this on 2026-12-21. Explain a game word before you use it: people did not know what "found feathers" means. Do not add a "fan game" line.
- **Bird style:** flat colors, one thick ink line, large half-shut eyes and a hooked beak. `portrait.ts` (2D) and `bird.ts` (3D, with an ink outline) must match. Kaleb said that the earlier soft portrait looked strange.
- **Three maps.** San Francisco is the main map and has the Bluejay office. The others are New York and San Ramon.
- **The browser makes the room code** and shows the lobby before the socket opens. This is why Create room has no delay.
- **One `Room` class** (`src/shared/room.ts`) runs in the Cloudflare Durable Object, in the local Node server and in the browser for practice. It has no timers of its own.
- **Players get no secrets.** The server does not send roles, far positions or hidden deaths. A disguised cuckoo has an alias slot, so the data does not show it.
- **A player who joins during a game waits** for the next game and sees only public data.
- **Voice is WebRTC between browsers** with STUN only. There is no TURN server.
- **Bots:** with 8 bots and 1 cuckoo, the cuckoo wins about 47% on each map (200 games a map). `tests/bots.test.ts` guards this with 40 games. A map change can move it.

## Results on localhost, production build, 2026-12-21

- Create room to lobby and 3D city: 36 to 41 ms on a quiet computer, 60 to 69 ms on a busy one. Joined: 80 to 163 ms.
- 60 fps with 5 browsers on one computer.
- Full matches with 5 browsers pass on all maps. The endings were votes, jobs and a crisis.
- Voice in the game passes. Sound arrived 328 to 409 ms after the key.
- `npm test` passes (67 tests, about 45 s).
- `findPath` used `Float32Array` for costs, which queued cells again and again. `Float64Array` cut the worst search from 389 ms to 1.5 ms.

## Role badge, 2026-12-22

- Each player always sees their own role: top left in play (`src/ui/badge.tsx`), a small chip on the map, job menus, meeting, result, bagged card and end screen. Another player's role is never shown. A second cuckoo is named on the badge (the server already sends this to cuckoos only).
- Checked by screenshot on desktop, a short desktop window (1280x480), portrait and sideways phones (844x390, 667x375, 568x320). On 568x320 the Sabotage button overlaps a corner of the emergency alert.
- On screens up to 500 px tall the tip chip is at the top, so it stays off the action buttons.
- In a job window the alert now sits on the right. On a phone held sideways the use button has no label then.

## Speed of the room maker and a joined player, 2026-12-22

RTX 3060, i7-12700F, production build, local room server, one headless Chrome. All three maps, 2 people and 3 bots, and 5 people, play and meeting.

- No difference was found. Both roles: median 16.7 ms and p95 16.8 ms a frame, about 2 ms of script a frame, at most 20 messages and 0.7 kB a second.
- CPU 4 times slower: both roles still p95 16.8 ms. Script is 5 to 8 ms a frame.
- 80 to 160 ms of added delay on the joined player (San Francisco): other birds move as evenly as without it.
- Software graphics (`--use-angle=d3d11-warp`, much slower than a weak graphics chip, San Francisco only): both roles fall to adaptive level 4 and still take 18 ms (median) and 38 to 50 ms (p95) a frame alone. No code was changed for this.
- So a slow joined computer is most likely just a slower computer. To learn more we need its graphics chip, browser and ping.
- Ideas: an on-screen fps and ping readout for bug reports; a fifth quality level (no shadows, lower pixel ratio) if a real weak laptop still stutters; on a phone held sideways the hint covers part of the cuckoo buttons.

## How to test

- `npm test`, then `npm run dev` and `npx tsx server/node.ts` for the local rooms.
- `npx tsx scripts/match.mjs --map sf|ny|sr --end vote|bag|jobs|crisis --shots` plays a full match.
- `npx tsx scripts/rules.mjs` checks the disguise, a late join and practice.
- `node scripts/click.mjs` measures the click. `scripts/voice-game.mjs` checks voice.
- The browser scripts share one lock, `shady-bird-gpu.lock` in the temp folder, so they wait for each other. They run on Windows (D3D11) and on a Mac (Metal).

## Small faults fixed, 2026-12-23

Seventeen faults from a code review, fixed in the browser code only. Each was reproduced in practice mode and checked after the fix, except the frame loop `try` (checked with a forced throw). Details are in the commits `Shady Bird: ...`.

- A test can reach the live players in practice mode: hook `Map.prototype.set` and keep the values that have `sentDisguise`. `player.brain.io.send(...)` then acts as that bot.
- Closing a job now sends the moving flag near that station for up to 20 s, because the room has no message to end a job. A room change would be cleaner.
- Still open, because the room server must change: a player who leaves during a meeting still shows as a bird to vote for.
- Still open: the disguise and sabotage cooldown rings start part empty in a new game.

## Phone and feel fixes after the blind playtest, 2026-12-23 (client only)

- Narrow phones: the cuckoo buttons sit in two right-hand columns, so the left thumb can walk. Tips, toasts and hatch buttons are above them.
- `src/game/walk.ts` steps a bird around posts and cones. It must never lead into a gap narrower than the bird: the room pulls the bird back.
- The edge arrow also points to the next job in the list. A button sets the game's sound (on, low, off).
- Each coo uses the voice of the look that is shown. Startle and flap follow the emergency, for all birds alike.
- Turbopack bug: `a += IMPORTED / 2` keeps the bare name in the built code and the browser throws. `tsc` and tests pass. Copy the import to a local first.
- Still open: `move()` in `src/shared/physics.ts` can squeeze a bird into a gap under 0.7 m (crate and map edge), and the room then pulls it back.

## Playtest

A first-time playtest found no crash. Fixed: practice had no bots, hints showed for actions that were not ready, alerts did not name the place, and a bot could bag a new player in the first 30 seconds. A bot now waits 40 more seconds before it bags a person.

## Open

- Website addresses: khicken/website pull request 40 adds `/shady-bird` and the `/among-us` redirect.
- From the playtest, not changed: the map is small on phones, name labels can overlap, and bots say little in meetings.

- **Deployed on 2026-12-22.** The page is the Vercel project `kalebkim-shady-bird`, and each merge to main deploys it. The room server is the Worker `shady-bird-rooms` on Cloudflare. A merge does not deploy it: run `npm run deploy` in `shady-bird/`. If its address changes, change `NEXT_PUBLIC_ROOM_HOST` in the Vercel project.
- Measured from this computer over the internet: 72 ms ping, and 97 ms until one player sees the other move (median, 5 clients). A join takes about 1 s.
- Run only one five-browser match at a time. Two together overload the computer and fail with timeouts.
- The Cloudflare free plan covers about 2.8 full room-hours a day. The paid plan starts at $5 a month.
- Without TURN, some pairs of players cannot hear each other. Voice also shows a player's IP address to the others in the room.
- If a player leaves, the job total changes, and this can show the role of that player.
- Not tested: Safari, Firefox, a real phone, a gamepad, and players far from each other.
- Rust and Mustard look alike to some color-blind players. Birds are small on portrait phones.
- `allowedOrigin` accepts each `shady-bird*.vercel.app` host, also from other people.
