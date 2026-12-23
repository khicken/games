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

## Automatic quality (slow computers)
Code: render-auto.ts. Only while driving, and only until the player presses a preset. Settings are not written.
- Step 1 (under 48 fps for two 3 s spells): no soft particle pass, AO, reflections, blur, bloom or lens effects.
- Step 2 (still slow, main thread under 70% busy): 75% of the pixels in each direction.
- It steps down only on a screen seen to go faster than 52 fps: nothing is drawn for a moment while a map loads,
  and those frames' refresh times are counted. A 30 or 40 Hz screen is never touched.
- It never steps back up, so it cannot swing. A reload restores full quality. One exception: if both steps gain
  nothing with an idle main thread (a frame limiter), the quality comes back once, after about 16 s.
  Once a lowered measurement has gained 1.5 fps or more, it stays lowered.
- Last check, CPU 4x: solo 26 -> 43 fps, guest 18 -> 33. Unthrottled stayed untouched.
- Switched at run time: nothing is rebuilt. Changing the preset mid-race froze the picture for 0.9 s, so it does not.
- A saved quality that differs from the detected one counts as picked. An old save equal to the detected one
  does not (it cannot be told apart).

Monaco, 10 computer cars, CPU 4x slower, before then after (two rounds each, same match):
| | Host | Guest |
|---|---|---|
| fps | 22 -> 33, 24 -> 31 | 29 -> 31, 24 -> 34 |
| Main thread ms per frame | 32 -> 20, 29 -> 22 | 25 -> 20, 29 -> 18 |
| p95 frame ms | 83 -> 67, 67 -> 50 | 67 -> 67, 67 -> 50 |

The median stays at 33 ms (vsync). Unthrottled 80 s: 60 fps, no step. Picked High at 4x, 30 s: no step.
4x for 180 s, then fast 60 s, then 4x again: steps at 8 s and 25 s, nothing else. Software GPU (preset Low,
4 fps): steps at 8 s and 17 s, 5.7 fps after, with one 1.1 s gap at the second step (none seen on the real GPU).

## Keys and finish line
- Shift down is Q or Z. Ctrl did shift down, and Ctrl+W closed the tab. Checked in free drive with auto gears off.
- Stelvio has a checkered line and a FINISH banner at the finish gate. The race ended at s 14046.5, gate 14046.3.
  The car was hopped to 450 m before it, then drove over the line. Screenshots checked. Banner and hotels sit close
  together, so it is small beyond 200 m.

## Left
- A hidden guest's own car stops for the others.
- Single hitches of 100-200 ms seen on Nordschleife and Tokyo, no new shader. Not traced.
- In relay-only mode, best lap times differed by about 0.1 s between the two screens.
- Not tested: real Mac, real phone, real gamepad, more than two players, Ultra quality, long sessions.
  Time trial on the long road (Stelvio) finished, but its results screen was not checked.
- Automatic quality: not tried on a real weak PC, laptop, phone or 30 Hz screen.

## Ideas
- On Mac, a key let go while Cmd is down may stay pressed (no keyup is sent). Not reproducible on Windows.
- Each frame calls getProgram about 50 times (car glass is double sided and transparent; one material is used
  both instanced and not). About a tenth of the CPU time at 4x. Not fixed.
- In tilt mode held upright, the speedometer covers the brake pedal.

## Review faults fixed on `factory/cars` (2026-12-23, seen in the dev server, not yet pushed)

| Fault | Before | After |
|---|---|---|
| Held brake reverses in pause and results | results: -6.5 m/s, gear R | 0 m/s, gear 1 (online pause too) |
| Solo did-not-finish has no warning | DNF at 130 s, no words | "Finish in 0:30" at 100 s, 0:10, 0:05..0:01 |
| Computer cars shake your camera, show "Back on track" | camera moved 0.08 m a frame; toast | 0 m; no toast; your own car still does both |
| Held rewind freezes other cars at results | AI speed 0 | AI keeps driving (25-43 m/s) |
| A frame error freezes the picture | 0 draw calls a second, 149 errors | about 1450 draw calls a second, one log line |
| Failed map load leaves the loading screen | stuck at 0% | map menu with a message; reload fixes the map |
| Lost WebGL context stays black | black screen, 678 errors | page reloads once (the race is lost) |
| Camera goes through tunnel roofs | camera 5.3 m up, far view 7.3 m | 4.2 m in both |
| Late player: READY with no reason | READY shown, no words | "Race running. You join the next." |
| Stelvio treated as a loop | laps 1/1, free drive ends, second map line | no laps, free drive goes on, one line |
| Rain falls in tunnels | rain strength 1, streaks seen | 0 inside, 1 outside |
| No wrong-way words | icon only | "Wrong way" |
| Reset, look back, horn not on Controls | no rows | keys Backspace, B, H; pad LB |
| Online phone shows Rewind | 3 small buttons | 2, and no icon in the start hint |
| "Time", "Menu", room tip | "Time", "Menu", tip in solo | "Time of day", "Lobby" online, tip online only |
| HUD best ignores the saved lap | "-:--.---" with a 1:01.500 ghost | "1:01.500" |
| Same impact sample twice | 8 repeats in 16 hits | 0 in 16 |
| Bad saved ghost time or name | "+NaN", name "[object Object]" | no gap, a "Driver NN" name |

Not tested: the "Room full" message (needs 9 players), failed map load and the solo warning's twin online,
snow in tunnels, real phone, real gamepad, real Mac.
