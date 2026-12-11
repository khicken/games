# CWRU Simulator

A multiplayer 3D walk around Case Western Reserve University's real campus, in the browser. Plays at [kalebkim.com/cwru](https://kalebkim.com/cwru) (also `/case`).

- The campus is built from OpenStreetMap: every building, path, tree and lawn in University Circle, plus hand-built landmarks (Peter B. Lewis, Severance Hall, Amasa Stone Chapel, KSL, Tink, Adelbert, the art museum).
- Real Cleveland time of day and live weather (snow when it snows). Force it with `?t=21&w=snow`.
- Online with everyone (shards of 16) or a private room (`?room=maple-otter-lagoon`). Serverless WebRTC through trystero, text chat and proximity voice chat.
- Bikes (B), bike racks and e-scooter docks at KSL, Tink, Thwing, PBL, the Quad, Severance, NRV, SRV and the HealthLine (E), and a skateboard (K).
- NPC students, Spartie, black and gray squirrels, frisbees, snowball fights, the club fair, an onboarding quest chain, dailies, XP and unlockable outfits.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look (click to capture, or drag) |
| Shift | Run |
| Space | Jump |
| C | Crouch / crawl |
| F / left click | Jab, or throw what you hold |
| G / right click | Guard |
| E | Talk, feed squirrel, buy coffee; take a bike / e-scooter from a rack, dock it back |
| B | Call your bike, get on / off |
| K | Skateboard: drop it and ride (Space to ollie), pick it up |
| Q | Bell (bike or scooter) |
| R | Grab frisbee, make snowball |
| 1-8 | Emotes |
| Enter | Chat |
| M | Map (click a place to fast travel) |
| Esc | Menu |

Gamepad and touch work too.

## Develop

```
npm install
npm run dev            # http://localhost:3000/cwru
npm run campus         # re-bake src/game/data/campus.ts from OpenStreetMap
node scripts/play-test.mjs http://localhost:3000/cwru   # two-player end-to-end check
```

Module interfaces live in `src/game/contracts.ts`; `src/game/game.ts` wires them together.

Unofficial fan project. Not affiliated with Case Western Reserve University. Map data © OpenStreetMap contributors.
