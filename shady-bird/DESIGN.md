# Shady Bird

Last updated: 2026-12-21. Path: `kalebkim.com/shady-bird`.

## Originality rule (hard)
This is an original game in the social deduction genre. Do not copy names, characters, art, sounds, maps, mini-games, screen layouts or text from any other game. No bean-shaped astronauts, visors, backpacks, spaceships, wire-matching or card-swipe jobs. No real logos except a plain text sign "Bluejay".

## Pitch
The city pigeons keep the city in order at night: they pour the coffee, set the clocks and sort the post. One bird is a **cuckoo** in disguise. The look is a hand-made model city on a table at dusk: painted card, wood and felt, warm window light, toy scale, soft shadows. Birds are chunky, round, funny, about 0.9 m tall in game units.

## One name for each thing (UI text uses only these)
| Name | Meaning |
| --- | --- |
| pigeon / flock | a good player / the good team |
| cuckoo | the hidden bad player |
| job | a short mini-game at a station |
| bag | the cuckoo takes a pigeon out. A pile of feathers stays |
| feathers | what a player reports |
| bell | the town bell that calls a roost |
| roost | the meeting: talk, then vote |
| voted out | the vote result. The bird leaves town in a crate under a balloon |
| hatch | roof hatches that only the cuckoo can use |
| mimic | the cuckoo looks like another bird for 12 s |
| trouble | sabotage. Each map has a "dim" trouble and a "crisis" trouble |
| spirit | a player who is out. Spirits finish jobs, chat with spirits and see everything |

Flock wins: all jobs done, or all cuckoos voted out. Cuckoo wins: cuckoos >= other living birds, or the crisis timer ends.

Text says plainly what happened and what to do next. 10 words or fewer. No lore. No poetic lines.

## Controls
- Move: WASD or arrows, or left touch stick. Use/report/fix: E or Space. Bag: Q. Disguise: F (`mimic` in code). Sabotage: R (`trouble` in code, menu with 2 items). Hatch: E when near. Map: M. Mic: V. Esc closes.
- Touch: one big context button, plus cuckoo buttons. Every visible action shows its key.
- One context button always shows the best action: report > fix > use job > bell > hatch.

## World rules
- Units are meters. +x is east, +z is south (toward the camera). y is up.
- Fixed-direction camera from the south, pitch about 52 deg, about 15 m away. It never rotates. So keep the south side of each walkable area low: walls that a player can be behind are drawn at 1.2 m high at most (cutaway) although their Box.h can say 2.6 for sight. Tall landmarks stand where nobody walks directly north of them, or north of the zone.
- Buildings are open-top rooms. No ceilings.
- Doors are gaps of 2.0 m or more. Corridors and streets are 3 m or more.
- Map size about 64 x 46 m. 9 to 12 zones. Many loops, few dead ends. 10 players cross it in about 14 s.
- `src/maps/<id>.ts` is pure data. `src/maps/<id>-scene.ts` draws it. Every box that blocks must be visible, and every solid prop must have a box.

## Latency budget
- Page load to a joinable lobby: the lobby shows in the same frame as the click. The browser makes the room code. The socket opens behind it.
- Own movement: predicted in the browser, 0 ms wait. The server checks speed and walls and sends `place` only on a violation.
- Actions show feedback on the press.
- Remote birds: drawn INTERP_MS (100 ms) in the past.
- Positions: 7-byte packets at 20 Hz. No JSON in the position path.
- JS for the first screen: small. three.js loads right after the menu shows. No asset downloads.

## Secrets
The server never sends another player's role, a hidden death, or a far position to a living player. Snapshots leave out birds farther than the vision radius + cullMargin.

## Files and owners
`src/shared` engine, `server` sockets, `src/net` client link, `src/game` 3D, `src/maps` maps, `src/ui` React, `src/jobs` mini-games, `src/audio` sound and voice.
