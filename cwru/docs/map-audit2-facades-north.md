# Facade audit 2: north of Euclid (Case Quad, SRV, Veale, Village at 115)

Scope: what the buildings north and east of Euclid look like. That means materials, colour, window rhythm,
entrances, lettering and distinctive pieces. Heights and roof shapes are out of scope (they belong to `massing`), and so
is the area south of Euclid (`facades-south`). This round builds on `map-audit-buildings.md` and does not repeat it.

Method:
- Real photos were viewed in a headless browser and screenshotted. Nothing was downloaded. The sources were
  Wikimedia Commons, Flickr CC and case.edu.
- Our side was rendered with `scripts/building-shots.mjs`, using one auto-placed clear-sightline spot per building
  (`shots/facades-north/mkspots.mjs`) plus hand-placed spots where the auto view was blocked.
- The screenshots are in `shots/facades-north/` (gitignored). The contact sheet is `shots/facades-north/contact.png`.

## What was wrong, and what changed (ranked by how much it hurt recognition)

| # | Building | Was | Real (evidence) | Now |
|---|---|---|---|---|
| 1 | Murray Hill / SRV halls: Howe, Staley, Tippit, Alumni, Michelson, Kusch, Glaser | Howe and Staley were tan brick towers with stone fins. The others were generic 1960s brick with punched windows. | Red brick blank stair and end sections, with long runs of horizontal ribbon windows over beige exposed-aggregate precast spandrel bands between them. Metal name letters on the brick ("HOWE", "STALEY", "TIPPIT"). Sources: https://case.edu/housing/facilities/second-year-buildings/howe-house , .../staley-house , .../tippit-house , .../alumni-house , .../kusch-house , .../michelson-house , .../glaser-house (photos credited Justin Long). | New `precast` facade: 5 bays of ribbon windows and aggregate bands, then 3 bays of blank red brick, repeating. New `letters` feature puts aluminium letters straight on the brick over the main door instead of the dark sign panel. |
| 2 | Strosacker Auditorium | Midcentury brick with rows of windows. | A windowless red-brown brick box with vertical toothed brick ribs, on a grey granite base carrying "STROSACKER AUDITORIUM" in metal letters. Source: https://commons.wikimedia.org/wiki/File:Strosacker_Auditorium,_Case_Western_Reserve_University,_Cleveland,_OH_(28593864547).jpg | New `ribbed` facade: blank brick with a stepped rib every 2.4 m. New `granite` feature: a 2.3 m granite base course plus the name in metal letters. |
| 3 | Glennan Building | Indiana limestone with tall windows, stone fins and a deep cornice. | Pale cream masonry tower with small, sparse punched windows and no fins or cornice. Tall antenna masts on the roof. Sources: https://www.flickr.com/photos/david44149/9348228786/ and https://www.flickr.com/photos/david44149/9348227580/ (CC). | New `punched` facade: cream block with one small deep-set window per bay. Fins and cornice removed. New `masts` feature: a rooftop penthouse and three lattice masts with aviation-red caps. |
| 4 | White Building | Midcentury brick with fins. | Red brick with rows of windows alternating with cream spandrel panels. Same Flickr photos as Glennan. | `precast`, fins removed. |
| 5 | Olin Building | Limestone with fins. | Cream masonry slab next to Glennan, the same family. Flickr david44149 (above) and the `fl-olin` search screenshot. | `punched` with a warm tint, fins removed. |
| 6 | Veale Center | Tan brick block. No entrance. Generic sign. | Tan brick with cast-stone bands. A square entrance pavilion with a clerestory and a green copper hip cap. "VEALE CENTER" in a stone band over a glass entry. Source: https://commons.wikimedia.org/wiki/File:VealeCenter.jpg | New `pavilion` feature on the middle of the longest wall (facing the turf field; the door `entrance()` picks faces Glennan across a narrow gap): a 10 m brick pavilion with three cast-stone bands, a dark glass clerestory, a copper hip cap, a mullioned glass entry and a "VEALE CENTER" stone band. |
| 7 | ISEB (Susi Interdisciplinary Research Building) | All glass. | Dark taupe brick volumes with tall windows at the ends of the long facades, framing the glass curtain wall. Sources: https://case.edu/news/president-kaler-shares-details-historic-investment-new-research-building (2023 rendering), https://case.edu/iseb/ and the construction-banner photo on https://observer.case.edu/cwru-community-can-expect-the-isebs-completion-for-october-2026 | `landmarks-north.ts` `isebBrick()`: taupe brick volumes (`punched` texture, taupe tint) on the outer 30% of every long facade above the glass lobby, with a dark metal coping. The glass gateway toward the quad is untouched. |
| 8 | Village at 115 (Houses 1-7) | Plain Georgian brick with sash windows. | Red brick with tall cream vertical window-bay stacks rising the full height of the walls, plus copper accents. Sources: https://case.edu/housing/facilities/upperclass-buildings/village-115-complex and https://case.edu/housing/housing-options/upperclass-housing/village-115 | New `bays` feature: a cream full-height bay stack every ~10 m along each wall longer than 12 m, with a dark window per floor. |
| 9 | Fayette and Noyes (2024) | Modern brick bars with a porch. No stair towers. | Orange-red brick with full-height glazed corner and stair towers. Source: https://case.edu/housing/facilities/second-year-buildings/fayette-house and https://case.edu/housing/facilities/second-year-buildings/noyes-house (renderings) | New `glassstair` feature: a glass stair tower at each end of the bar, with a dark metal coping. |
| 10 | think[box] (Richey Mixon Building, the former Lincoln Storage warehouse) | Red modern brick with big punched windows (`modbrick`). | Pale cream masonry warehouse: piers with tall narrow window slots running up every bay, plus a glazed stair tower. Source: the architect's rendering on https://freshwatercleveland.com/street-level/cwruthinkbox101714.aspx (2014). Case.edu thinkbox pages show interiors only. | New `warehouse` facade (cream piers, a recessed full-height window strip per bay), `glassstair` for the glazed stair. |
| 11 | A. W. Smith Building | Plain flat roof. | Red brick, horizontal steel windows, and a small observatory dome on the roof. Source: https://commons.wikimedia.org/wiki/File:A.W._Smith_Building,_Case_Western_Reserve_University,_Cleveland,_OH_(28593863747).jpg | New `obsdome` feature: a drum and a metal dome with a shutter slot. |

Checked and left alone, because they are close enough:
- Rockefeller: red brick, dark hip roof, cream trim. Sources: Commons `Rockefeller_Building,...(28593867227).jpg` and the aerial on https://case.edu/news/tracking-our-progress
- Sears Library building: limestone piers and recessed windows. Source: Commons `Sears_Building,...(28593865167).jpg`
- Crawford Hall: cream precast grid, which our `buff` with fins reads as. Source: Commons `Crawford_Hall,...(28593889947).jpg`
- Eldred: Commons `Eldred_Hall,...(28593869817).jpg`
- Morley, Adelbert Gym, Tomlinson, Nord, Wickenden, Kent Hale Smith, Millis, Clapp, DeGrace, Schmitt and Hovorka.

## Code

- `src/game/buildings-tex-north.ts` (new): the `precast`, `ribbed`, `punched` and `warehouse` facade textures, with their spec,
  solid band, tints and trim. `buildings-tex.ts` registers them and passes in its canvas helpers, so they are not
  copied.
- `src/game/buildings-features.ts`: new `northFeatures()`, called once at the end of `buildFeatures`. It adds
  `masts`, `obsdome`, `granite`, `pavilion`, `glassstair` and `bays`. `brickLetters()` handles `letters`.
  `nameSign` now hands off for `letters`, and skips `granite` and `pavilion`, because those draw their own name.
- `src/game/landmarks-north.ts` (new): `isebBrick()`. It is registered in `landmarks.ts` and runs after `iseb()`.
- Registration lines only:
  - `contracts.ts`: the `BuildingStyle` and `BuildingFeature` unions.
  - `buildings-kit.ts`: `FACADES` and `SOLID`.
  - `buildings.ts`: `TINTS`, `TRIM`, `MASONRY` and `STYLE_FACADE`.
  - `buildings-tex.ts`: the `FacadeKind` union, the spec table and one dispatch branch (`NORTH_FACADES.includes(kind)`).
- `scripts/campus-buildings.mjs`:
  - Appended to `STYLES`, `FEATURES` and `STOREY`. Each new style's storey height equals that of the family it
    replaces (precast, ribbed and warehouse 3.6, punched 4.0), so no building height changed. Before and after heights were
    diffed for every building: no difference.
  - Style, tint, trim and feature fields of the rows above.

## Tests and budget

Draw calls come from `scripts/building-shots.mjs` at 1280x720, before → after. The run-to-run noise is about ±10
(the same `quad` view measured 356 and 346 on two "before" runs).

| View | Before | After |
|---|---|---|
| Case Quad (`quad`, the busiest) | 346 / 356 | 352 / 358 / 361 |
| `quadw` | 325 | 328 / 332 |
| Uptown (`uptown`: eye 250,22,-560 → 340,8,-660) | 188 | 186 / 193 |
| SRV (`srv`) | 190 | 198 |
| Village at 115 (`v115`) | 171 | 180 |

All new pieces go into existing merged materials. The 4 new facade materials only draw where those buildings are in
view.

Checks:
- `npx tsc --noEmit`: clean.
- `stairs-test`: 12/12. `interior-test`: 33/33 (outdoor perf view 380 calls). `ground-test`: 14/14.

## What remains (ranked)

1. **think[box] stair tower.**
   - The rendering shows one red and orange glazed stair tower on a corner. Ours has two blue glass ones, one at each
     end.
2. **Village at 115 roofs.**
   - The real houses have steep front-gabled slate roofs with copper trim.
   - Ours are hip or gable on the long axis. That is a roof shape, so it is for `massing`.
3. **Glennan's stepped top.**
   - The real top steps back in tiers. That is a massing change.
4. **Bingham.**
   - Red brick with large white multi-pane steel windows. Ours is `gothic`, with Tudor stone windows.
   - Switching to georgian or midcentury would change its height (STOREY 4.2 → 3.4/3.6), so it was left for `massing`
     to decide together with the storey count.
5. **SRV ground floors.**
   - The real halls sit on buff concrete-block ground floors. Ours carry the brick and precast pattern to grade.
6. **Fayette and Noyes canopy.**
   - The pitched timber-soffit entrance canopy is not modelled; the existing dark `porch` stands in.
7. **Veale pavilion placement.**
   - It stands on the longest wall, facing the turf field. The real entrance side was not confirmed from photos.
   - The game door (`entrance()`) is still on the west wall, facing Glennan across a narrow gap.
8. **Floating white boxes with pyramid caps over the quad** (seen in `before-quad.png`).
   - Not investigated; possibly street lights or lamp props.
