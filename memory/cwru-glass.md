# CWRU Simulator: window and door glass

Code: `cwru/src/game/buildings-glass.ts` (shader, room families, lit-by-hour table, `doorGlass()`),
`buildings-glass-tex.ts` (the painted sheet of rooms), `glass-openings.ts` (where every building's windows are),
`interiors-view.ts` (looking out of a room). Started round 4, December 2026.

## What works
- One window list for every builder (`glass-openings.ts`), read off the built geometry, not asked of each builder:
  atlas windows (`k.g.window`), clear glass (`k.g.dark`, bluish), entrance glass (`quadGlass`) and the panes printed
  on facades (`buildings-tex.ts` records each `glass()` rect it paints). Landmarks, north2, spec rows and generic
  blocks all land in it with no change to them. `glazeFor()` gives a room the openings on each of its walls.
- Rooms take their windows from it (`Builder.glaze`, interiors/kit.ts): a room wall on the facade gets exactly the
  outside's windows (small: framed pane + sill; big: curtain wall); a plan's own windows, curtains and corridor-end
  windows on that wall are dropped; panels, art and signs skip the glass. A door or stained glass the plan put on the
  wall wins over the window there.
- Every room on an outer wall has a window (dorm doubles at Village House 2, Taft and Smith back rows, Denison
  classrooms were dark). The room is a box, the building is not: where the building's glass stands off the wall
  (set-back wing, notch, a house deeper than the box) glazeFor fills the wall; a wall just inside the footprint with
  the outer wall within 9 m and panes facing that way is outer.
- Fills copy that side's real windows (`columns()`, glass-openings.ts): the panes facing the wall (within 0.1 of the
  best match, else the side with most panes) projected onto it give columns with their own width, sill and head;
  each is moved whole storeys (median sill step) to sit on the room's floor, real columns first, then the gaps at
  the lower-quartile spacing. Doors and shopfront glass are not templates unless a side has nothing else.
- `node scripts/window-audit.mjs` (no server, about 3 min): PASS. 1334 rooms, 4634 room walls on a facade, 24400
  windows shared with the outside, 0 rooms with a window outside and wall inside or the opposite, 0 panes covered,
  0 dark rooms ("dark": a room 3 m or wider, cut by full-height partitions, on a wall within 8 m of the outside
  of a building with panes facing that way, with no window, glass door or stained glass; its own geometry test, not
  glazeFor's). On the old code it flags all four reported buildings.
- See-through entrance glass checked from eye height, day and 21:30 (Dec 2026): the 10 `quadGlass` lobbies (Crawford,
  Nord, Sears, Wickenden, Veale, White, Eldred, Strosacker, A. W. Smith, Susi) and Tink, KSL, PBL, think[box], CMA,
  CMNH, MOCA: every one shows a lobby, none shows sky, void or back faces. `entrance()` vestibules got inner doors and
  a notice board on the back wall (they were bare boxes).
- No speckle in the made-up rooms at steep angles: the view ray uses the exact face normal (`vNormal`), not the
  screen-derivative one (a 0.1% error in d.z at a grazing angle moved the room's far wall by metres), and the mip
  level follows the footprint on the surface hit (1 / cos of the angle).
- Arched `win()` windows get a room each (whole-number UV offsets, as `windowQ`).
- Unlit rooms at night are dark behind printed facades (University Circle Research Center, -94,362, was pale
  slate-blue: the "night sky in the panes" glow and moonlight in rooms were too strong). Day unchanged.
- Glass and printed walls have a polygon offset (one depth step back): a trim, band or door frame drawn in their
  plane wins instead of flickering. The audit counts 237 such panes (CMNH, Botanical Garden, Fribley, ...).
- think[box]'s glass stair tower (`thinkbox-stair.ts`): clear `quadGlass` on its three outer sides, mullions,
  a transom per floor, and a switchback stair behind (two flights a storey, landings, steel rails). Landing soffits
  and the back wall are warm `k.g.dark`, so the tower glows at night with the stair in silhouette. The generic walls
  skip those edges (`walls(..., skip)`, `towerEdge`). No new draw calls (230 at the tower, 57 fps).
- Draw calls and fps unchanged (60 fps, 190 to 300 draw calls in the survey shots).
- Glass per building, not per facade kind (Dec 13): one `GlassSpec` per building id (`glass-spec.ts`), filled from
  photos by the area agents (`data/glass-specs-{quad,north,town}.ts`, 137 of 282 named), the rest on type defaults
  (`data/glass-specs.ts`: house, brick academic, hospital, ...). `glass-spec-pack.ts` packs them in one float
  data texture (`uSpec`, 6 rows a slot: tint+reflect, frame+mullion, pane w/h+clarity+pattern, spandrel+behind,
  kind+window, ground slot); face parts ("north face") get their own slot, ground parts ("ground floor",
  "storefront") one used below 4.2 m. Vertices carry the slot in `aRoom.z`, so no new materials or draw calls.
  Facade, clear-lobby and atlas glass shaders read it: tint, reflection, frame and muntin colour and width, an even
  pane grid fitted to each opening (`paneTable`: each facade's painted rects), spandrels, frit/frosted/stained
  (leaded cells), night clarity, and `behind` (lobby, blinds, dark, ...).
- All hand-built see-through glass reads it too (Dec 13): `quadGlass` (lobbies, `entrance()` vestibules, the
  think[box] stair) is one mesh with aRoom and `lobbyGlass()` (buildings-glass.ts): tint, reflectance, ground part,
  and opacity from the tint's darkness and clarity (Eldred's lobby near black, pale clear glass mostly see-through,
  more see-through at night). It had been a plain transparent material brightened to 0.45: always pale. Skywalk
  glass (world-bridges.ts) takes the nearest building's tint and clarity. window-audit `unspec` fails on a built
  glass mesh without aRoom + glass shader, or a see-through glass material in a file reading no spec (cars and the
  RTA shelter panels are allowed: no building's). The Botanical glasshouse facets are quadGlass too (Dec 13,
  north2-garden.ts): clear, with palms and beds inside (plain kit); grey k.g.dark facets read as solid wall.
- Inside uses the same entry: `roomGlass(spec, yaw)` per room wall (face part, then ground part); curtains and door
  frames take its frame, mullion and grid (`Builder.glassOf`); the look-out windows take its frame, muntin grid
  and tint (`setInteriorGlass`, interiors-view.ts). Tink's own builder (north2-tink.ts) and the think[box] stair
  read it too: Tink is light frames at 1.6 x 2.1 m above the band, dark storefront frames below, inside and out.
- window-audit checks it: every spec value in range and every id a building (`spec`), and for all 1334 rooms the
  room's curtain frames and window uniforms equal the outside's texel for that wall, tint via gTrans (`match`).
  `--specs` lists the named buildings still on defaults. Unlisted buildings do not FAIL (data still coming).
- Day look per spec (Dec 13, 2nd pass): F0 = 0.04 + 0.9 reflect^1.3 (`gF0`, also three's specularColor), so low-e
  and mirror glass reads as glass by day; the reflection is the env map plus a fake surround (trees, brick, ground by
  azimuth noise) under a ragged skyline, tinted by the spec. The interior is dimmed by daylight x reflect and comes
  back at night (`gClear`, uNight). Low glass (under 6 m) mirrors at half strength (`gLow`: canopies, recesses, the
  street across), so PBL's entry, CMNH's wave wall and Tink's ground floor read darker with the lobby showing, as
  in their photos. Dark tints mirror darkly (x0.3 at luminance 0, full from 0.12: MOCA black, Tink pale). Photo-vs-game pairs: shots/glass/twoup/ (not committed).
- Window rhythm per spec: punched/arched/leaded specs from photos (not the type defaults) with window w, sill,
  head, spacing remap the painted tile per spec bay and storey (`REMAP`, needs the cell's first pane inside it);
  glass-openings.ts makes the same windows (`rhythmOf`), so rooms and audit agree.
- Parts placed by `partPlace(where)`: compass word = face slot; "upper floors/storey" = above 4.2 m (the slot's main
  spec, base below); ground/storefront/street/lobby/base/podium/basement/cellar = below 4.2 m. window-audit prints
  the counts; `--parts` lists the rest (142 of 206 after north's rewording: named bays, stairs, wings, street sides).
- Brick showing in a hand-built window = the glass is behind the wall (win() glass sits 2.5 cm out): draw it on the
  footprint's own edges (`wallAt(O[i], O[j])`), not on lines from the roof grid. Dively's gables were 12-20 cm in.
- Hand-built windows (win(), windowQ, Amasa's lancets, churches) read the spec through `aRoom.z` even with no room
  family. Stained glass sits behind clear protective glazing: outside by day the spec's tint and reflect (gF0 no
  longer fixed at 0.05), colours at 12% (Street View: Holy Rosary, the Methodist, Pentecostal blue-grey); at night
  it glows in colour (nave lit); inside the look-out windows show it lit by day (`uWinGrid.w = 2`). Their frame and muntin pixels no longer glow.
- Landmark mullion geometry from the spec (`mullOf`): Susi/ISEB gateway, PBL's glass under the hem, KSL's glass bay.

## What failed
- Bounding boxes of triangles call an arched head "doubled": its fan slices share a corner. Only the same box twice,
  or glass of two kinds over each other, counts now.
- Growing a pane with any touching triangle merged a door run with its transom into one pane over the doors.
  A triangle only grows the last pane when it is no wider than it.
- Drawing a room's windows before the plan: a plan door later landed on one. They are drawn last (`late`).
- Speckle: a bigger mip level alone did not clear it; the noise was in the view ray (derivative normal), not the sheet.
- glazeFor threw away most panes: it compared the pane's plane offset (along the pane's normal) with the wall's (along
  the room wall's normal, a few degrees off since the room is turned to the door). At 400 to 900 m from the origin
  that is tens of metres. Measure the pane's own centre along the wall normal.
- Two openings a hair too apart to merge (0.02 m overlap) drew a window over a view (Delta Gamma): they now each stop
  short of the shared mullion.
- First fills from "nearest pane" lit 829 rooms wrong: Tippit's rooms sit 35 to 55 degrees off the building, so the
  only pane facing them was door glass; sills 2.7 m up went below the floor until whole windows moved by storeys;
  ribbon windows wider than 3.2 m have to be cut into bays or the spacing breaks.
- After the two-level terrain rebuild, 3 dark rooms: a spacing read from one gap (two columns 8 m apart) called that
  gap the outside's own, and the next window of the rhythm fell just past the room box's end and was cut away. Now
  one gap gives the default 3 m spacing, and an end left over 2.4 m bare takes a window slid in against the end.
- Noyes commons had a guessed wood house door (transom over curtain glass). doors.ts: a landmark part (id + letters)
  with a known door of its building within 2.5 m of its walls gets no guessed door (also UH part r1544595h).

## How it works
- No extra meshes, draw calls or blending. Where a facade's spec map says glass (its R channel), the pixel traces the
  view ray into a made-up room behind the wall. The sky's reflection goes over it, darker below a ragged skyline.
- `k.g.dark` with a bluish colour (b > r) = clear lobby glass. Warm, grey or black dark = solid panel.
- Rooms: family per building by name (`roomFamily`). Fades to flat glass at 60 to 90 m. Quality low: painted glass.
- Night: share of lit rooms per kind and hour is the `LIT` table. Dials: `GLASS.night`, `GLASS.day`, `GLASS.sky`
  (daylight in rooms, cut to 15% at night by `uNight`).
- A room wall's class (glazeFor): sampled every metre; outside the footprint just behind it = past (the room pokes
  out); outside just in front = facade; neither = deep. Mostly past: null, the plan keeps its own windows. No facade
  metre and no outer wall within 9 m: [] (an inner wall). Otherwise panes within -1..6 m of the wall, then fills.

## Looking out of a room (`interiors-view.ts`)
- On the way in the game's camera takes four 120 degree pictures from just outside the building; the `window`,
  `view` and front-door `panel` materials show it by direction. Retaken about every 12 minutes of game clock.

## Faults left (window-audit)
- CMA spot cm1: 271-275 draw calls, with rare 400-416 frames on release 4 (8add4e7) as well: not from this round.
- 709 room walls stand past the footprint (porches, pavilions): they keep the plan's own windows, unchecked.
- Fills are plain framed panes: arched heads are not in the window list (frame colour now comes from the spec).
- Type-default specs keep the painted bays (their window sizes are guesses). Parts naming a top storey, a street
  side, a bay or a stair are drawn with the main spec (no height or sub-mesh to hang them on).
- Stone tracery (Amasa, Harkness `win()` frames) stays stone: the spec's frame is the lead/sash in the shader.
- Photos were read by the area agents (cited in each spec's `src`); none were downloaded here.
- think[box]'s stair is seen from outside only: inside the building, rooms may overlap the tower.
- Unlit rooms look near black by day (as real windows do); a dark arched window is one of those, not a fault.

## Real glass (what photos show; confidence)
| Building | Glass | Confidence |
|---|---|---|
| Tinkham Veale | West wall is a double skin, about 1 m apart, clear enough to see in and out ([dcarchcenter](https://dcarchcenter.org/sites/default/files/hero-images/Merit%20ARCH104%20CaseWesternReserveUniversity--Perkins%20+%20Will.pdf), [SCUP](https://www.scup.org/award-winner/case-western-reserve-university-tinkham-veale-university-center/)) | written. Game: clear glass, one skin |
| ISEB | "Large expanses of glass" facing the quad and MLK Drive ([case.edu](https://case.edu/news/where-problems-are-solved-get-know-new-interdisciplinary-science-and-engineering-building-case-western-reserve-university)) | written. Game: clear curtain wall |
| Everything else | See each entry's `src` in data/glass-specs-*.ts (area agents, Street View and Commons) | per entry |

## Traps found
- World axes far from the origin magnify noise: use the vertex normal for anything that multiplies a world position.
- Pictures tiled by mirroring give twin whiteboards. Tile straight and pick picture and flip by hash.
- Player yaw: `atan2(nx, nz)` faces along (nx, nz) in shot scripts (the door's `atan2(-nx,-nz)` faces into the
  building). Rooms are big: shoot a window wall from 3 m, not from the middle.
