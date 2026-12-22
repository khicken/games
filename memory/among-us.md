# Among Us: Shady Bird, summary

Last updated: 2026-12-21

A 3D social-deduction game for 4 to 10 players in a browser. City pigeons do night jobs. One or two birds are cuckoos and put pigeons in bags. The app is in `among-us/`. The rules and the art direction are in `among-us/DESIGN.md`. The network research is in [among-us-netcode.md](among-us-netcode.md).

## Decisions. Do not undo these without a question to Kaleb.

- **Two names: Among Us and Shady Bird.** Kaleb decided this on 2026-12-21 and wants to keep the birds. A subagent chose Shady Bird and found no game with that name (not a trademark check). The main address is `/among-us`, and `/shady-bird` redirects to it. It was "Stool Pigeon" before, and the git branch still has that name. Only the name Among Us is shared with the known game: the birds, maps, mini-games, text and sounds are our own. The menu says that it is a fan game. Among Us is a trademark of Innersloth, so they can ask for a change.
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

## How to test

- `npm test`, then `npm run dev` and `npx tsx server/node.ts` for the local rooms.
- `npx tsx scripts/match.mjs --map sf|ny|sr --end vote|bag|jobs|crisis --shots` plays a full match.
- `npx tsx scripts/rules.mjs` checks the disguise, a late join and practice.
- `node scripts/click.mjs` measures the click. `scripts/voice-game.mjs` checks voice.
- The browser scripts share one lock in `/private/tmp`, so they wait for each other.

## Playtest

A first-time playtest found no crash. Fixed: practice had no bots, hints showed for actions that were not ready, alerts did not name the place, and a bot could bag a new player in the first 30 seconds. A bot now waits 40 more seconds before it bags a person.

## Open

- Draft website change: khicken/website pull request 40. Merge it only when the game is live.
- From the playtest, not changed: the map is small on phones, name labels can overlap, and bots say little in meetings.

- Deploy: `npx wrangler login`, `npm run deploy:server`, then set `NEXT_PUBLIC_ROOM_HOST` in Vercel, then add the website rewrite.
- The Cloudflare free plan covers about 2.8 full room-hours a day. The paid plan starts at $5 a month.
- Without TURN, some pairs of players cannot hear each other. Voice also shows a player's IP address to the others in the room.
- If a player leaves, the job total changes, and this can show the role of that player.
- Not tested: Safari, Firefox, a real phone, a gamepad, a real Durable Object with real distance.
- Rust and Mustard look alike to some color-blind players. Birds are small on portrait phones.
- `allowedOrigin` accepts each `among-us*.vercel.app` host, also from other people.
