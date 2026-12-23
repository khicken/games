# Cars status (2026-12-23)

Tested on a shared RTX 3060 PC, Chrome, dev server. Phone and gamepad were stand-ins, not real devices.

## Online
No PartyKit. It uses trystero (WebRTC, found over public nostr relays) with public MQTT brokers as the backup.
Tests used a local stand-in for both, so no public service was contacted. Real NAT, real brokers and real
network delay are not tested.

## Works
- Race to the finish (Monaco, results, restart), time trial with ghost (restart too), free drive (reverse,
  rewind, reset, cameras, pause, quit). All six maps start and drive 30 s with no console errors.
- Online, two players, direct and relay-only (`?relay=1`): lobby, race, same finish order, back to lobby,
  guest becomes host when the host leaves.
- Emulated phone: tap menus, gas, brake, tilt steering, camera, rewind, pause.
- Stand-in gamepad: menus, triggers, stick, Start, B, Quit.

## Fixed
- Cmd shortcuts were blocked on Mac. All seven tested combos were blocked, now none. Game keys still work.
- Online host hides the tab: computer cars stopped for guests (0 m in 3 s, now 90-144 m). The host's Menu
  did not freeze them.
- First tunnel froze the game 7.8 s (headlight shaders built mid-race). Now built while loading; no gap over
  300 ms after GO.
- A 7 s stall on either side left both players as host for good. Now one host again 4 s later.
- Time trial showed a gap like -93.024 on the grid. Now no gap until the car crosses the line.

## Host against guest (10 computer cars, Monaco)
| Frame ms, median / p95 | Host | Guest |
|---|---|---|
| Normal, grid and traffic | 16.7 / 16.8 | 16.7 / 16.8 |
| CPU 4x slower, 256 MB GPU flag, grid | 50 / 100 | 33 / 67 |
| Same, traffic | 50 / 83 | 33 / 67 |

The guest is not slower than the host. Snapshot handling is under 13 ms per second even at 4x.

## Left
- A weak computer gets about 20-30 fps and nothing lowers the quality during a race. Cars has no adaptive
  quality; adding it is a feature.
- A hidden guest's own car stops for the others.
- Single hitches of 100-200 ms seen on Nordschleife and Tokyo, no new shader. Not traced.
- In relay-only mode, best lap times differed by about 0.1 s between the two screens.
- Not tested: real Mac, real phone, real gamepad, more than two players, Ultra quality, long sessions.
  Time trial on the long road (Stelvio) finished, but its results screen was not checked.

## Ideas
- On Mac, a key let go while Cmd is down may stay pressed (no keyup is sent). Not reproducible on Windows.
- Adaptive quality: lower render scale first, then shadows.
- In tilt mode held upright, the speedometer covers the brake pedal.
