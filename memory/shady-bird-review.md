# Shady Bird: review against the game principles (2026-12-23)

Three code reviews, a blind playtest and a designer pass. No break was rated high. The clear client breaks are fixed and live.

## Still open

| Rule | Evidence | Player notices | Smallest fix |
|---|---|---|---|
| Teach the verbs | No first-run tutorial; only How to play, tip chips and bot practice | medium | Needs Kaleb: a short skippable tutorial |
| Every input method works | Gamepad cannot do jobs, vote or pick (jobs/stage.tsx) | medium, pad players only | Needs Kaleb: focus moves with the pad |
| Text matches state | A player who left can still look votable (shared/room.ts) | low | Room server change and deploy |
| Count only what can happen | The shared job total drops when a bird leaves (shared/room.ts) | low | Room server change and deploy |
| Text matches state | Walk away from a closed job and back within 20 s: the hammer shows again to others | low | Room server change and deploy |
| Collision is forgiving | `move()` can squeeze a bird into a gap under 0.7 m; the room pulls it back (shared/physics.ts) | low | Room server change and deploy |
| Hidden identity | The alias slot can give a disguise away | low to medium | Room server change and deploy |
| Menus keep control | Disguise and sabotage menus stop movement | low | Needs Kaleb: changes the feel |
| Rejoin | A closed tab loses the seat (sessionStorage, on purpose) | low | Needs Kaleb |
| Rumble, name every icon, short lines | No vibration; some icon-only buttons; a few lines over 10 words | low | Small text changes; rumble is a new feature |
| Saves have a version | Stored settings have no `v` | none yet | Add `v: 1` |
| Narrow phone | 360x640, cuckoo in a hatch during an emergency: buttons or a message can cover the brake list | low | Compact alert while in a hatch |
| Narrow phone | 568x320: Sabotage overlaps a corner of the emergency alert | low | Narrower alert |

## Larger ideas, for Kaleb

Designer, best first: sack and feather clue (changes balance), city lights lit by jobs, balloon lift-off on a vote-out, night path replay, bird reactions.

## Trap for other games

Turbopack can leave `a += IMPORTED / 2` unrewritten: type check and tests pass, and the built game throws. Test movement in the built game (`npm run build`, `npm start`).
