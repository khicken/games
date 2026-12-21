# CWRU Simulator: start here

Index to what we know about the real campus and how the game builds it. Read the note for your area before you edit.
Positions are game metres: x east, z south, origin near Case Quad.

| To change | Read |
|---|---|
| Where a building, street, sidewalk or stair sits | [cwru-placement.md](cwru-placement.md) |
| Street widths, lanes and paint, kerbs, junctions, road grades | [cwru-streets.md](cwru-streets.md) |
| Which buildings are new, renamed or gone | [cwru-newest.md](cwru-newest.md) |
| How any building is made, or a new one | [cwru-buildings-system.md](cwru-buildings-system.md) |
| Case Quad buildings | [cwru-buildings-quad.md](cwru-buildings-quad.md) |
| Buildings north of Euclid, and the museums | [cwru-buildings-north.md](cwru-buildings-north.md) |
| Dorms, hospital, Little Italy, Greek houses | [cwru-buildings-south.md](cwru-buildings-south.md) |
| Doors, entrances, exits | [cwru-doors.md](cwru-doors.md) |
| Rooms inside | [cwru-interiors.md](cwru-interiors.md) |
| Windows and glass | [cwru-glass.md](cwru-glass.md) |
| Signs, lamps, benches, small things, sports fields | [cwru-details.md](cwru-details.md) |
| Trees and seasons | [cwru-trees.md](cwru-trees.md) |
| Brick, stone, grass, road and roof colours | [cwru-materials.md](cwru-materials.md) |
| Day and night light | [cwru-lighting.md](cwru-lighting.md) |
| Ambient sound, recorded clips and credits | [cwru-sound.md](cwru-sound.md) |
| Students, the E key, jab | [cwru-people.md](cwru-people.md) |
| Bikes, scooters, racks; wheels or feet that sink into the ground | [cwru-bikes.md](cwru-bikes.md) |
| Cars you can drive | [cwru-vehicles.md](cwru-vehicles.md) |
| Pause menu and quests | [cwru-menu.md](cwru-menu.md) |
| Bugs that came back, and why | [cwru-bugs.md](cwru-bugs.md) |

## Rules learned the hard way

- Generated data: never hand-edit `src/game/data/campus.ts`, `doors.ts` or `trees.ts`. Edit their builders in
  `scripts/` (`build-campus.mjs`, `campus-doors.mjs`, `build-trees.mjs`) and rebuild. After `campus.ts` changes, rebuild doors and trees.
- Nothing may stand on a street or sidewalk. Ask `src/game/pavement.ts` before placing an object.
- E is the only interact key.
- Photos age. Prefer the 2025 and 2026 county aerials and 2026 Street View; Google Earth 3D here is from fall 2023.
- A view must stay under 400 draw calls. Severance and the lagoon are the worst spots.
- Agents: check free memory before a dev server or Chrome; under 4 GB, wait. Too many test runs at once make tests fail at random.
- Where players arrive (`world.data.spawn`) must stay open ground. A moved bike rack once landed on it and broke 20 checks.

## How to write these notes

- Update the note for your area in the same push as the code. A new note gets a row in the table above.
- Start with **What works** and **What failed** (about 10 lines in all): the method, check or number, and why. Then sources
  (link and date), then facts with positions, then what is still a guess.
- Correct or delete an old line instead of adding a newer one below it. Keep a note under 150 lines.
- Skip what the code or git log already says. A lesson for every area goes in the rules above; one for every game goes in `AGENTS.md`.

## Tests (from `cwru/`, with a dev server running)

`node scripts/<name>-test.mjs http://localhost:PORT/cwru`: `ground`, `stairs`, `interior`, `act`, `car`, `wheels`, `menu`, `doors`, and
`placement` (add `--all`), `street` (lanes, paint, kerbs, grades). `doors-test` ends in FAIL over buildings that truly have no door; read the count of failing doors instead.
`node scripts/building-audit.mjs` checks every building in 4 seconds with no server.
A check that fails once may be load: rerun before you dig.
