# CWRU Simulator: window and door glass

Code: `cwru/src/game/buildings-glass.ts` (shader, room families, lit-by-hour table, `doorGlass()`),
`buildings-glass-tex.ts` (the painted sheet of rooms). Started round 4, December 2026.

## How it works
- No extra meshes, draw calls or blending. Where a facade's spec map says glass (its R channel), the pixel traces the
  view ray into a made-up room behind the wall: back wall, side walls, floor, ceiling lights, furniture, people. The
  sky's reflection goes over it, stronger at a slant, and darker below a ragged line so windows mirror trees, not sky.
- Any new facade kind gets it by itself, as long as its spec map marks the panes in R.
- `k.g.dark` with a bluish colour (b > r) = clear lobby glass. Warm, grey or black dark = solid panel. Lobby floor =
  the sill of the nearest door of that building.
- `k.g.window` (landmark window atlas) = glass inside its frame and bars.
- `doorGlass()` = the same clear glass for a moving door leaf.
- Rooms: family per building by name (`roomFamily`): office, class, dorm, lab, library, lobby, gym, shops below and
  homes above, or none (churches with stained glass, garages). Each window's room, wall paint, lamps, blinds differ.
- Fades to flat glass at 60 to 90 m, or sooner when a pixel covers more than about 15 to 40 cm of wall.
- Quality low: the old painted glass.
- Night: share of lit rooms per kind and hour is the `LIT` table. One brightness dial: `GLASS.night` (day: `GLASS.day`,
  daylight in rooms: `GLASS.sky`). It multiplies the material's own emissive level, which the lighting owner sets.

## Traps found
- World axes far from the origin magnify noise: building a wall axis from screen derivatives made lobby glass speckle.
  Use the vertex normal for anything that multiplies a world position.
- Pictures tiled by mirroring give twin whiteboards. Tile straight and pick picture and flip by hash.

## Real glass (what photos show; confidence)
| Building | Glass | Confidence |
|---|---|---|
| Tinkham Veale | West wall is a double skin, about 1 m (3 ft) apart, outer single glass + inner insulated glass, clear enough to see in and out ([dcarchcenter](https://dcarchcenter.org/sites/default/files/hero-images/Merit%20ARCH104%20CaseWesternReserveUniversity--Perkins%20+%20Will.pdf), [SCUP](https://www.scup.org/award-winner/case-western-reserve-university-tinkham-veale-university-center/)) | written. Game: clear glass, one skin |
| ISEB | "Large expanses of glass" facing the quad and MLK Drive, as a modern open face ([case.edu](https://case.edu/news/where-problems-are-solved-get-know-new-interdisciplinary-science-and-engineering-building-case-western-reserve-university)) | written. Game: clear curtain wall, lobby on the ground floor |
| Everything else | Tint and mirror not checked against photos | guess: gothic a little grey, curtain walls a little green-blue |

## Looking out of a room (`cwru/src/game/interiors-view.ts`)
- On the way in, while the screen is black, the game's own camera takes four 120 degree pictures (one per wall of the
  room) from just outside the building into one 2048 x 1280 target. About 30 ms (80 the first time). Freed on exit.
- The `window`, `view` and front-door `panel` materials of the rooms show it, by direction you look, with a little shift
  along the wall. Right place, hour and weather; retaken about every 12 minutes of game clock. Nothing moves in it, and a change of weather shows at the next retake.
- If it fails, the panes keep their painted view.

## Still open
- Tint and mirror of real curtain walls not checked against photos.
- A room behind glass is the same made-up kind for every building of its type; it does not match that building's walk-in room.
