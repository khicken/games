# Stool Pigeon: netcode, Durable Objects, voice

Last updated: 2026-12-21

Tags: [S] sourced, [I] inferred or computed by us, [W] weak source (blog, forum, old).

## Fast browser games

- [I] No trustworthy developer write-up found for the netcode of Krunker, agar.io, slither.io, Surviv or Shell Shockers. Do not cite their internals as fact.
- [W] Agar.io: region list, matchmaker returns a WebSocket address, binary messages. From [2015-era reverse engineering](https://news.ycombinator.com/item?id=9633252).
- [W] Venge's developer says he hand-built matchmaking, latency compensation and host migration ([interview](https://browsergameshq.com/blog/meet-onrush-studio)). No transport or load numbers.
- [S] A Poki case study reached a 2.4 MB build: compressed models and textures, only essentials upfront, rest in background, no start menu, shaders warmed on the first frame ([Poki](https://poki.com/blog/how-we-made-cannon-clash-load-fast-and-boosted-conversion)).
- [S] CrazyGames caps initial download at 50 MB (20 MB for the mobile homepage) and advises immediate feedback ([requirements](https://docs.crazygames.com/requirements/technical/), [guide](https://docs.crazygames.com/resources/getting-to-the-first-frame/)).

## Netcode

- [S] Predict own movement, then on each server state replay the inputs the server has not processed yet ([Gambetta](https://gabrielgambetta.com/client-side-prediction-server-reconciliation.html)).
- [S] Draw other players slightly in the past, interpolating between real snapshots ([Gambetta](https://gabrielgambetta.com/entity-interpolation.html)).
- [S] Lag compensation matters for time-sensitive hits ([Gambetta](https://gabrielgambetta.com/lag-compensation.html)). [I] For the bag: accept it if the target was in range in recent server history, with a small cap.
- [S] A UDP buffer should cover about 3 send intervals to survive loss. TCP stalls on retransmits ([Gaffer](https://gafferongames.com/post/snapshot_interpolation/)).
- [I] WebSocket is TCP and a Durable Object offers no UDP path, so accept rare stalls. At 20 Hz, 100 ms is 2 intervals; let it grow to about 150 ms when arrivals jitter.

## Cloudflare Durable Objects

- [S] Free plan per day, reset 00:00 UTC: 100,000 requests, 13,000 GB-s. SQLite-backed objects only, 5 GB stored, 100,000 rows written. Over a limit, operations fail ([pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)).
- [S] Paid ($5/month minimum): 1M requests then $0.15/M; 400,000 GB-s then $12.50/M GB-s, rounded up to the next unit (same page).
- [S] Duration is wall-clock time at 128 MB. Incoming WebSocket messages bill 20:1 as requests; outgoing and protocol pings are free; auto-responses cost nothing (same page).
- [S] A pending `setTimeout`/`setInterval` or a non-hibernation `accept()` blocks hibernation. Otherwise it hibernates after about 10 s idle, sockets stay open, memory is lost, constructor reruns ([lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/)).
- [S] Deploys and runtime updates restart objects and close WebSockets (same page). So clients must reconnect and rooms must persist state.
- [S] About 1,000 requests/s soft limit per object ([limits](https://developers.cloudflare.com/durable-objects/platform/limits/)). [I] 10 players at 20 Hz is 200/s, fine.
- [S] Docs advise batching many small messages ([WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)).

### Cost per room-hour [I]

Assumes 10 players each sending 20 messages/s nonstop with the tick running all hour (worst case).

| Item | Amount | Paid overage | Free plan per day |
| --- | --- | --- | --- |
| Duration | 3600 s x 0.128 = 461 GB-s | $0.0058 | 28 room-hours |
| Requests | 720,000 msgs / 20 = 36,000 | $0.0054 | **2.8 room-hours** |
| Total | | about $0.011 | about 2.8 room-hours |

- Requests are the free-plan limit, not duration. Sending only when input changes, and nothing in lobby or roost, cuts this a lot.
- Paid included usage covers about 27 worst-case room-hours a month on requests (868 on duration).

### Placement and cold start

- [S] An object is created near the first `get()`. `locationHint` (wnam, enam, sam, weur, eeur, apac, apac-ne, apac-se, oc, afr, me) is best effort, only counts on the first `get()`, and objects do not move. sam, afr and me are placed elsewhere nearby ([data location](https://developers.cloudflare.com/durable-objects/reference/data-location/)).
- [I] The host's click makes the first `get()`, so the room lands near the host. That is good enough for friends in one region.
- [I] No official cold-start time found. Measure it after the first deploy.

### Wrangler login

- [S] A permanent deploy needs auth (`wrangler login` or API token). `wrangler deploy --temporary` (4.102.0+) works with no account, supports Durable Objects, and is deleted unless claimed within 60 minutes ([claim deployments](https://developers.cloudflare.com/workers/platform/claim-deployments/)).
- [I] Free plan still means a free Cloudflare account plus login. Local `wrangler dev` needs none.

## Voice: 10-person WebRTC mesh

- [S] Opus speech at 20 ms frames: wideband 16-20 kbit/s, fullband 28-40. `ptime` defaults to 20; `useinbandfec` and `usedtx` default to 0 ([RFC 7587](https://www.rfc-editor.org/rfc/rfc7587.html)).
- [I] Use mono, 24 kbit/s cap, FEC on, DTX on (the RFC prefers continuous unless bandwidth is tight; a mesh is tight).
- [I] About 44 kbit/s per stream with about 20 kbit/s of IPv4/UDP/RTP/SRTP headers. 9 streams: about 400 kbit/s each way per player while all talk. Phone CPU and battery with 9 peer connections are untested.
- [W] About 15-25% of sessions need a TURN relay ([webrtcHacks](https://webrtchacks.com/usage-stats/), old data; [bloggeek](https://bloggeek.me/webrtc-turn/)). No current official figure found.
- [I] A 10-player room has 45 pairs, so STUN-only will often leave at least one pair silent. Even if only 10% of players had a hostile network, about 65% of rooms would include one. Ship TURN.
- [S] Cloudflare TURN: first 1,000 GB/month free (shared with SFU), then $0.05/GB, billed on data sent from TURN to clients ([pricing](https://developers.cloudflare.com/realtime/pricing/)).
- [I] Worst case with all 90 directed streams relayed: about 1.8 GB ($0.09) per room-hour, so over 500 room-hours a month free.
- [S] Setup: create a TURN key in the dashboard (Realtime, TURN Server) and keep it as a Worker secret. The Worker POSTs `{"ttl": 86400}` (60 to 172800 s) to `https://rtc.live.cloudflare.com/v1/turn/keys/$TURN_KEY_ID/credentials/generate-ice-servers` with a Bearer token and returns `iceServers` to the browser. Includes STUN and TURN on 443 ([credentials](https://developers.cloudflare.com/realtime/turn/generate-credentials/)).

## Do this in Stool Pigeon

1. Keep the DESIGN.md budget: lobby in the click frame, browser-made room code, socket behind it, queue early actions.
2. Load three.js and compile shaders while the lobby shows; keep zero asset downloads.
3. Number every input; server echoes the last one processed; client replays the rest. Smooth small errors, snap on `place`.
4. Send positions only when they change, stop in lobby/roost/results. Consider 10 Hz upload if requests near the free cap (adds up to 50 ms for others).
5. One binary snapshot per client per tick, with events packed in. Drop stale snapshots when a socket backs up.
6. Run the tick interval only during play; clear it otherwise. Use the Hibernation API, `new_sqlite_classes`, and auto-response for app-level pings.
7. Save match state to SQLite on phase changes; auto-reconnect with a player token.
8. Interpolate at 100 ms, adapting to about 150 ms on jitter. Give the bag a small rewind window.
9. Voice: Opus 24 kbit/s mono, FEC and DTX, Cloudflare TURN credentials from the Worker. Game must work with voice off.
10. Measure after deploy: click-to-joined time, cold start, RTT, requests per match, share of relayed voice pairs.

## Open

- Real netcode of the named games (inspect live traffic if it matters).
- Cold-start and phone voice numbers: not measured.
