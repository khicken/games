# CWRU: the small things outdoors, and the sports fields

Signs, lamps, benches, bins, poles, plates, marks on the ground; ball fields, courts and the track.
Code in `cwru/src/game/`: `details.ts` runs it all into four merged meshes (solid, near, signs, ground), `details-kit.ts`
(stamps, sign atlas, ground decals, what-stands-where raster), `details-signs.ts`, `-props.ts` (models, hand-placed list),
`-auto.ts` (by rule from streets, walks, doors, trees), `-mapped.ts` (OpenStreetMap spots), `-garden.ts` (planting), `-lamps.ts`,
`details-sports.ts` (paint), `details-sports-solid.ts` (goals, stands), `sports-data.ts` (field outlines, fences).

## What works
- **Paint into the merged ground decal mesh** (`Decals.paint`, `.picture`): outlines cut along the terrain's own 5 m triangles lie
  exactly on the ground, so every line and court on campus costs 0 draw calls (about 40,000 triangles). Triangle order is
  paint order: fills first, lines after, and `buildSports` before all other decals.
- **Fences as extra segments in world-street.ts's `seg` list** (`sportFences`): chain-link with colliders, no draw calls.
- Half-strength paint (0.5) over a ground-shader colour that matches: crisp edge from the paint, grain from the shader.
- The county's Fall 2026 aerial (`scripts/place-overlay.mjs`) gives field lines to about 0.2 m. One frame per field (centre + direction).
- `s.keep.push([x, z])` for a thing that belongs by a walk, otherwise `clearPavement` slides it up to 3 m or drops it without a word
  (it dropped the softball stand). `counts.droppedOnPavement` says how many (8 now).
- Official sign guidelines, campus site plans and OpenStreetMap node positions beat Street View for placing small things.

## What failed
- **sRGB-looking numbers in a shader**: `vec3(0.62,0.27,0.20)` in world-ground.ts is linear, so the track came out pink, the turf
  mint, and both glowed at night. Turn the hex into linear first (#8a4536 is about 0.25, 0.06, 0.04).
- "Every sports area is turf": most are real grass (Van Horn, Freiberger, the outfields). Now grass unless SPORT_GROUND paints it.
- Mapped "buildings" that are not: DiSanto's bleachers, the dugouts and the batting cage were brick boxes with doors (SPORT_STANDS drops them).
- Colours read straight off the aerial render bluer and stronger in the game's grade; warm them a little and check by day and at 21:00.
- A pale blue sliver in test shots from head height is most likely the player's own hat by the camera (it moves with the shot).

## Sources
[SG] CWRU Exterior Sign Guidelines v2, Jan 2026 (case.edu/facilities). [SV] Street View, year given. [QP] Case Quad renovation site plan.
[OSM] OpenStreetMap, Dec 2026. [CA] county aerial, Fall 2026. Certainty: **P** photo or drawing, **W** written, **G** guess.

## Sports surfaces (all [CA])
| Place | Centre | What it is |
|---|---|---|
| DiSanto Field, Bill Sudek Track | (378,-1046) | Turf. Eight-lane brick-red oval with red D's. Football white, soccer yellow, helmet at midfield facing east (our own drawing, not the logo). Arc centres 42.2 m from the middle, inner radius 36.5. Aluminium stands and a black press box against the garage, scoreboard (370,-1138) |
| Van Horn Field, by Veale | (165,245) | Real grass, faint white lines: two flag football fields and a softball foul line |
| Freiberger Field | (-104,-447) | Real grass, football lines 5 yd apart |
| Nobby's Ballpark | home (325.5,-1203.9) | Turf infield, brown dirt, tan warning track, grass outfield, blue outfield wall |
| Mather Park softball | home (130.6,-1200) | All-dirt infield, orange warning track, cages at (175,-1182) |
| Basketball | (161,-902), (598,355) | Worn red with grey-green keys; plain asphalt |
| Tennis | Carlton Rd (775,245), Rockefeller (-680,-920) | Blue on green; the second is cut by the map edge |
| Sand volleyball | (105,-1010), (622,339) | The second is half grass |
| Throwing field | (0,-890) | Grass, black javelin strip, concrete pad |
| Bocce, Little Italy | (1023,-496) | Two stone-dust courts and a painted Italian flag |
Guesses: scoreboard wording, bleacher doors, chain-link heights, the exact floodlight lamp heads, all net and hoop models.

## Sign family [SG]
CWRU blue #003071, silver #b9b6b2, dark silver #585654, bright blue #0c80bf, light blue #a0dbee. Neighbourhood bands: Case Quad and
south green #5ea53c, Mather violet #6a2c8f, SRV bright blue, north orange, Uptown yellow. Addresses: "Rd", "Ave", "E. 115th St",
number bold. Building sign: two silver posts, navy panel 1.03 x 1.56 m (silver for halls), at right angles to traffic by the main door.
| Item | Where | Cert |
|---|---|---|
| Cluster signs | Agnar Pytte Center (92,-42); Health Sciences Plaza (352,-112) | W |
| Tall totems with map | Case Quad (2,26), Binary Walkway (-62,-168), KSL oval (-84,-400), NRV (232,-842), SRV (410,320) | P look, G spot |
| Short totems | (60,150), (20,-560), (186,-1066), (160,225) | G |
| Gateway walls | Euclid + Adelbert (-49,-216), Euclid + MLK (-168,-92), Cornell + Circle (392,-235) | P |
| Visitor lot pylons | S-29, S-46 (430,-1040), Veale Garage, S-63 (-135,-131) | W |
| Garage panel | (165,10) | P (SV 2026) |
Never redraw the official logo: gateway and totem signs once carried a tile too close to it.

Lots the map names: 52A (165,-848), 79 (136,-816), 44 (376,243), 57 (650,207), 33 (23,-479), 56E (112,-1161), 04 (10,-1106),
43B (18,-1005), 52B (91,-769), 06 (155,-729), 56D (10,-889), 54 (126,-547), 13 (75,-57).

## Lamps and poles
| Item | Where | Cert |
|---|---|---|
| Acorn lamp (green fluted post) | Mather Quad, Wade Oval, villages, old paths | P (SV 2017-22) |
| Twin-arm flat LED discs | Case Quad, Binary Walkway, greenway | P (SV 2022, QP) |
| Cobra street light | Euclid, Adelbert, MLK, other city streets | P |
| Wooden poles with wires and transformer cans | Bellflower, Ford, Juniper, Murray Hill, E 115th-123rd, Cornell | P (SV 2026) |
| CWRU banners | about 95 lamp posts along campus roads | P |
| Yield-to-pedestrians paddle | Adelbert crosswalk (170,30) | P (2026) |
| Double parking meters | East Blvd | P (2026) |
| Bus shelters, bronze with a white barrel roof | Adelbert (-33,-160), loop stops (57,-76), (151,15), (422,344), others | OSM |
| HealthLine stations, at the KERB east of Stokes (Wikipedia, NACTO) | Adelbert (1,-281), (13,-327); Cornell (150,-439), (124,-444); (347,-679), (410,-713), (517,-857), (582,-894) | W place, G look |

## Ground
Photo-backed: storm grates, tar lines (Euclid, Bellflower), red-brick warning pads at 270 kerbs (Adelbert), mulch rings, tree grates
(Uptown), fallen leaves by season, grey cobble edging on Case Quad, Toby's Plaza stripes. Guesses: manhole lids every 40 m, valve caps,
oil stains, gum, salt and salt buckets, chalk, door mats, worn corner cuts (284).

## Place by place
| Item | Spot | Cert |
|---|---|---|
| 22 slat benches, 12 round seats, 4 hoop racks, 7 donor plaques | Case Quad lawns | P (QP) |
| Chess-pawn bollards | (3.4,12.6), (-0.8,5.1) | P |
| Black picnic tables | Spitball (46..58,139..152), (-20,-45), Tink | P, W |
| Spitball, back since Oct 2024 | (52.2,145.1) | W |
| CWRU letters | (-80.5,-191) | P |
| Adirondack chairs | (-75,-353), (-87,-420), (18,-532), (296..302,-1010), (198,-1040), (480,300) | G |
| Stone pedestal sundial | (18.3,-539.7) | P |
| Blue-light phones: bright blue column, dome camera on an arm | (53.8,-686.8) and about 55 more | P (2026) |
| Bright blue barrel bins | Euclid pavements x 150..460 | P |
| Wire loungers | Toby's Plaza | P |
| Dumpsters | 13 spots behind halls | P at Howe, G |
| Planting along about 80 buildings | yews, hydrangeas, junipers | P kind, G spots |
| Parking gate arms | 17 drives, e.g. (84,366), (30,-90), (9,-151), (67,-56), (224,-601), (313,-774) | OSM, G look |
| Plate-reader cameras | 25 street corners | OSM |
| Notice boards, slanted maps, repair stands, grills, libraries, lockers | `details-mapped.ts` | OSM, G look |
| Blue "CWRU" welcome boxes | (78,339), (-70,-152) | OSM, G look |
At doors (from data/doors.ts, so they move with it): card readers, push buttons (accessible doors), cameras, key boxes, bins, posters: G.

## Not built
SRV plaque on its pillar (NRV, E 115th edge); vehicle direction signs on Adelbert and MLK; "HOWE" wall letters (495,350); slim white
ring-head poles (-10,-170); US-322 wording on Euclid; Allen's iron fence and hydrangeas; birch islands on Toby's Plaza; Howe's
retaining walls; "University Circle" sign (11,-348); May 2026 fence wrap by Crawford (may be gone). Garage w108283627 behind DiSanto
has a brick tower at z -1046..-1055 that the aerial does not show.
