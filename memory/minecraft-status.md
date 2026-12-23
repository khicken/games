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
