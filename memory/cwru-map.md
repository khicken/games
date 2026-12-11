# CWRU Simulator: start here

Index to what we know about the real campus and how the game builds it. Read the note for your area before you edit.
Positions are game metres: x east, z south, origin near Case Quad.

| To change | Read |
|---|---|
| Where a building, street, sidewalk or stair sits | [cwru-placement.md](cwru-placement.md) |
| Which buildings are new, renamed or gone | [cwru-newest.md](cwru-newest.md) |
| Case Quad buildings | [cwru-buildings-quad.md](cwru-buildings-quad.md) |
| Buildings north of Euclid, and the museums | [cwru-buildings-north.md](cwru-buildings-north.md) |
| Dorms, hospital, Little Italy, Greek houses | [cwru-buildings-south.md](cwru-buildings-south.md) |
| Doors, entrances, exits | [cwru-doors.md](cwru-doors.md) |
| Rooms inside | [cwru-interiors.md](cwru-interiors.md) |
| Windows and glass | [cwru-glass.md](cwru-glass.md) |
| Signs, lamps, benches, small things | [cwru-details.md](cwru-details.md) |
| Trees and seasons | [cwru-trees.md](cwru-trees.md) |
| Day and night light | [cwru-lighting.md](cwru-lighting.md) |
| Students, the E key, jab | [cwru-people.md](cwru-people.md) |
| Pause menu and quests | [cwru-menu.md](cwru-menu.md) |
| Bugs that came back, and why | [cwru-bugs.md](cwru-bugs.md) |

## Rules learned the hard way

- Generated data: never hand-edit `src/game/data/campus.ts`, `doors.ts` or `trees.ts`. Edit their builders in
  `scripts/` (`build-campus.mjs`, `campus-doors.mjs`, `build-trees.mjs`) and rebuild. After `campus.ts` changes, rebuild doors and trees.
- Nothing may stand on a street or sidewalk. Ask `src/game/pavement.ts` before placing an object.
- E is the only interact key.
- Photos age. Prefer the 2025 and 2026 county aerials and 2026 Street View; Google Earth 3D here is from fall 2023.
- A view must stay under 400 draw calls. Severance and the lagoon are the worst spots.
- Run at most 3 agents or test runs at once on this machine. More makes tests fail at random.

## Tests (from `cwru/`, with a dev server running)

`node scripts/<name>-test.mjs http://localhost:PORT/cwru`: `ground`, `stairs`, `interior`, `act`, `menu`, `doors`, and
`placement` (add `--all`). `doors-test` ends in FAIL over buildings that truly have no door; read the count of failing doors instead.
A check that fails once may be load: rerun before you dig.
