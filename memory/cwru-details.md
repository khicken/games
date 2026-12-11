# CWRU: the small things outdoors

Signs, lamps, benches, bins, poles, plates, plaques and marks on the ground, place by place.
Code: `cwru/src/game/details.ts` (runs it), `details-signs.ts`, `details-props.ts` (models + hand-placed list),
`details-auto.ts` (placed by rule from streets, walks, doors and trees), `details-lamps.ts`, `details-kit.ts`.

Coordinates are game metres (x east, z south). Certainty: **P** seen in a photo or drawing, **W** written source,
**G** guess (usual thing at that kind of spot). Status: **built**, **part**, **no**.

Sources: [SG] CWRU Exterior Sign Guidelines v2, Jan 2026 (case.edu/facilities, "Exterior Sign Guidelines Jan 2026.pdf").
[SV] Google Street View (year). [QP] Case Quad renovation site plan. [OSM] OpenStreetMap. [CB] case.edu pages.

## 1. CWRU sign family [SG]
Colours: CWRU blue #003071, silver #b9b6b2, dark silver #585654, bright blue #0c80bf, light blue #a0dbee. Neighbourhood
bands: Case Quad / south campus green #5ea53c, Mather / central violet #6a2c8f, SRV bright blue, north orange, Uptown
yellow. Type is Open Sans bold; addresses write "Rd", "Ave", "E. 115th St", number in bold. Sign stands near the main
door, at right angles to the traffic, readable from both sides.

| # | Item | Look | Where | Cert | Status |
|---|---|---|---|---|---|
| 1 | Building sign, academic | two slim silver posts, navy panel 1.03 x 1.56 m, white bold name top left, small silver "CWRU" tab on top, address bottom left | beside ~60 academic buildings, by the real main door | P look, G spot | built |
| 2 | Building sign, residence hall | same but silver panel and navy letters | ~27 halls | P/G | built |
| 3 | Donor line above the name | small capitals (TINKHAM VEALE / University Center) | Tink, White, Glennan, Gund, Dively, Mandel School, think[box] | W | built |
| 4 | Cluster sign, Agnar Pytte Center (Hovorka, Clapp, DeGrace, Millis) | taller panel with list | (92,-42) | W | built |
| 5 | Cluster sign, Health Sciences Plaza | list of four | (352,-112) | W | built |
| 6 | Pedestrian totem, tall, with map | silver pylon 0.57 x 3.1 m, navy head, coloured band, arrows, map, CWRU running up the foot | Case Quad (2,26), Binary Walkway (-62,-168), KSL oval (-84,-400), NRV (232,-842), SRV (410,320) | P look, G spot | built |
| 7 | Pedestrian totem, short | 2.2 m | (60,150), (20,-560), (186,-1066), (160,225), Uptown | P/G | built |
| 8 | Lamp post blade | navy 0.46 x 1.22, name running up, coloured foot | CASE QUAD x6, KSL OVAL x4, MATHER QUAD x4, NORTH/SOUTH VILLAGE x5 each | P/G | built |
| 9 | Gateway, Euclid + Adelbert | long bright blue panel on limestone wall, low bowed kerb with planting, floodlights on the ground | (-49,-216), Allen's corner | P (SV 2025-26) | built, no logo, on purpose |
| 10 | Gateway, Euclid + MLK (Crawford) | same, smaller | (-168,-92) | P/G | built |
| 11 | Gateway, Cornell + Circle | same | (392,-235) | W/G | built |
| 12 | Visitor lot pylon | navy, big white P, light blue VISITORS bar | Lot S-29, Lot S-46, Veale Garage | W | built |
| 13 | Permit lot sign | navy 0.56 x 2.1, P, PERMIT ONLY, Tow zone | ~32 surface lots (Lot 13, 44, 52A, 52B, 54, 79...) | W look, G spot | built |
| 14 | SRV plaque on concrete pillar in iron fence | "North/South Residential Village" | NRV E 115th edge | W | no |
| 15 | Vehicle direction sign | navy 1.27 x 3.8 | Adelbert, MLK | W | no |
| 16 | Garage direction panel (Veale / Health Sciences) | navy, big P | (165,10) | P (SV 2026) | built |
| 17 | Street number plates beside main doors | white on navy, 27 doors | P kind, G exact spots | built |
| 18 | "HOWE" wall letters | metal letters by door | (495,350) | P | no |
| 19 | Invented beige CWRU monument at Euclid and by spawn | was in the game, not real | - | - | removed |

## 2. Lamps and poles
| # | Item | Look | Where | Cert | Status |
|---|---|---|---|---|---|
| 20 | Acorn lamp | dark green fluted post, flared base, ladder bar, ribbed acorn | Mather Quad, Wade Oval, villages, old paths | P (SV 2017-22) | built |
| 21 | Twin-arm disc lamp | slim dark pole, two-arm yoke, flat round LED head | Case Quad, Binary Walkway, greenway | P (SV 2022, QP) | built |
| 22 | Cobra street light | dark steel 8.6 m, curved arm over the road | Euclid, Adelbert, MLK and other city streets | P | built |
| 23 | Wooden utility pole | crossarm, insulators, street light arm, pole tag | Bellflower, Ford, Juniper, Murray Hill, E 115th-123rd, Cornell | P (SV 2026) | built |
| 24 | Overhead wires | three power lines above, two thick phone cables below, sagging | between #23 | P | built (164 spans) |
| 25 | Transformer can on some poles | grey drum | 47 utility poles | P kind | built |
| 26 | CWRU banners | navy, on lamp posts along campus roads | ~95 posts | P | built, recoloured |
| 27 | Slim white ring-head poles | silver | drive at (-10,-170) | P (2022) | no |
| 28 | Signal mast arms, heads, walk signal, yellow push button | | all signalled corners | OSM/P | built before |
| 29 | Signal controller cabinet | grey steel box on concrete | one per signalled corner (~40) | G | built |
| 30 | Street name blades on signals | green | | OSM | built before |
| 31 | Stop signs with two street blades | octagon on galvanised post | ~60 corners without signals | G | built |
| 32 | Pedestrian sign | yellow-green diamond | unsignalled crossings on Adelbert, Bellflower, Ford, E 115th... | P at PBL, G elsewhere | built |
| 33 | No parking any time / speed limit 25 | white plates | about every 120 m | G | built |
| 34 | In-street yield-to-pedestrians paddle | yellow-green | Adelbert crosswalk (170,30) | P (2026) | built |
| 35 | Double parking meters | greyish yellow heads on one post | East Blvd | P (2026) | built (~120) |
| 36 | RTA and campus loop shelters | dark bronze frame, white barrel roof, glass, bench | 13: Adelbert (-33,-160), loop stops (57,-76), (151,15), (422,344) and others [OSM] | P look | built |
| 37 | RTA stop flag ("48 50") | white and red | at #36 | P | built |
| 38 | GreenLink / CircleLink shuttle sign | | Adelbert | P | part (on #37) |
| 39 | HealthLine stations | From Stokes Blvd east the buses run at the KERB (Wikipedia, NACTO). Thin steel roof, glass screen, pylon, fare machine | 8 shelters at their OSM spots: Adelbert (1,-281) and (13,-327); Cornell (150,-439) and (124,-444); (347,-679), (410,-713), (517,-857), (582,-894) | W place, G look | built; the old 34 m median platforms are gone |

## 3. Ground
| # | Item | Where | Cert | Status |
|---|---|---|---|---|
| 40 | Manhole lids | streets, every ~40 m | G | built |
| 41 | Storm grates at both kerbs | streets | P kind | built |
| 42 | Water valve caps | by hydrants, in walks | G | built |
| 43 | Tar crack lines | streets, every ~17 m | P (Euclid, Bellflower) | built |
| 44 | Asphalt patches, oil stains | streets | G | built |
| 45 | Red-brick warning pads with bumps at crossings | 270 kerbs on campus | P (Adelbert) | built |
| 46 | Mulch rings | nearly every tree by a walk | P | built |
| 47 | Tree grates | trees in paving | P (Uptown) | built |
| 48 | Fallen leaves | under trees; fall lots, winter a few | P (SV Nov 2017) | built, follows season |
| 49 | Gum spots on walks | | G | built |
| 50 | Salt scatter at stairs | winter | G | built |
| 51 | Salt buckets at stairs | winter | G | built |
| 52 | Chalk on the Binary Walkway, quads | "Good luck on finals", "Trivia" | G | built |
| 53 | Door mats | in front of every campus door | G | built |
| 54 | Grey granite cobble edging round the new quad lawns | Case Quad | P (QP) | built (world-pavers.ts) |
| 55 | Toby's Plaza light/dark stripes | Uptown | P | built (world-pavers.ts) |
| 56 | Cut corners worn in lawns where walks meet | 284 spots | G | built |
| 57 | US-322 wording/markings on Euclid | | P | no |

## 4. Case Quad (x -60..140, z -150..215)
| # | Item | Spot | Cert | Status |
|---|---|---|---|---|
| 60-81 | 22 wood-slat benches with metal frames, in arcs round the new lawns | from [QP] | P | built |
| 82-93 | 12 round concrete seats | from [QP] | P | built |
| 94-97 | 4 racks of three black hoops | from [QP], two by Nord | P | built |
| 98-104 | 7 donor plaques, bronze on a sloped stone | from [QP] (marked 2) | P spot, G look | built |
| 105-106 | Chess-pawn concrete bollards | (3.4,12.6), (-0.8,5.1) | P | built |
| 107 | Round pebble-concrete bin with grey dome lid | (-1,-8) and round the quad | P | built |
| 108-110 | Black steel picnic tables by Spitball | (46..58,139..152) | P | built |
| 111-112 | Black picnic tables | (-20,-45) | P | built |
| 113 | Spitball (back since Oct 2024) | (52.2,145.1) | W | built before |
| 114 | Michelson-Morley rock, Hudson Relays rocks, Morning Star, Doc Oc bench | [OSM] | W | built before |
| 115 | Mulch under the ~50 new trees | | W | built |
| 116 | Bike dismount marks | 4 quad walks | W, look G | built |
| 117 | Observer news boxes | by Nord, by Adelbert | G | built |
| 118 | A-frame notice boards | two on the quad | G | built |
| 119 | CASE QUAD totems | (2,26), (60,150) | G | built |
| 120 | Low stepped stone walls, Adelbert Gym / Glennan | | P | no (place) |

## 5. Binary Walkway, Euclid, KSL oval, Freiberger
| # | Item | Spot | Cert | Status |
|---|---|---|---|---|
| 130 | CWRU letters | (-80.5,-191) | P | built before |
| 131 | Dome bins | (-64,-186), (-92,-380), (-60,-330) | G | built |
| 132-137 | Blue Adirondack chairs, two groups | (-75,-353), (-87,-420) | G | built |
| 138 | Planters by Tink and KSL | (-56,-425), (-44,-426), (-100,-360) | G | built |
| 139 | A-frames, yard signs | KSL oval | G | built |
| 140 | Observer boxes at KSL, Thwing | | G | built |
| 141 | Galvanised hoop racks by Thwing / Guilford | (-43,-406) | P | built (all racks are round-topped hoops now) |
| 142 | Tink picnic tables (now with power) | [OSM] spots | W | built, now black steel |
| 143 | Iron fence and hydrangeas, Allen drive | | P | no |
| 144 | Severance / Freiberger hedge rows | | OSM | before |

## 6. Mather Quad, Bellflower, PBL
| # | Item | Spot | Cert | Status |
|---|---|---|---|---|
| 150 | Stone pedestal sundial | (18.3,-539.7) | P | built; the game drew a post clock here |
| 151 | Black twin trash + recycling | quad paths | P | built (all map bins) |
| 152 | Blue-light tower by PBL | (53.8,-686.8) | P (2026): bright blue slim column, white EMERGENCY up the sides, dome camera on a curved arm, blue light | built, all ~55 phones |
| 153 | Adirondacks | (18,-532) | G | built |
| 154 | PBL brick planter walls, limestone caps, flower bed | front | P | no (north owns the building) |
| 155 | Planters by PBL and Dively doors | | G | built |
| 156 | Yew hedges, round evergreens, dry hydrangeas, junipers along walls, beds by main doors | about 80 buildings, 3,500 plants | P kind (Mather Memorial, SRV), G exact spots | built, season.ts colours |

## 7. Uptown, Little Italy edge
| # | Item | Spot | Cert | Status |
|---|---|---|---|---|
| 160 | Bright blue barrel bins | Euclid pavements x 150..460 | P | built |
| 161 | Wire loungers | Toby's Plaza | P | built |
| 162 | Black bins, planters | Toby's Plaza | P | part |
| 163 | Birch planting islands | Toby's Plaza | P | no (trees) |
| 164 | Ornamental grasses in the Euclid median | x 60..470 | P | part: only 12, the map has little median to plant |
| 165 | Shop signs and awnings | | OSM | before |

## 8. Villages
| # | Item | Spot | Cert | Status |
|---|---|---|---|---|
| 170 | Adirondacks, black tables | (296..302,-1010), (198,-1040), SRV (480,300), (470,306) | G | built |
| 171 | Black dumpsters behind halls and dining | 13 spots | P at Howe, G others | built |
| 172 | Concrete retaining walls at Howe | | P | no (place) |
| 173 | "No parking tow away" signs | SRV drives | P | part (#33) |
| 174 | Painted rocks | NRV | OSM | before |

## 9. At doors (from data/doors.ts, so they move with the doors)
| # | Item | Cert | Status |
|---|---|---|---|
| 180 | Card reader, black with a green light | G | built, every campus door you can enter |
| 181 | Blue push-to-open button | W (accessible entrances on the campus map) | built at accessible doors |
| 182 | Dome camera above | G | built at main doors and some others |
| 183 | Fire key box | G | built at main doors |
| 184 | Dome bin beside the main door | G | built where there is lawn |

## 10. Utility and service
| # | Item | Cert | Status |
|---|---|---|---|
| 190 | Green pad transformer with yellow posts, behind 34 buildings | G | built |
| 191 | Hydrants, red | OSM/P | before |
| 192 | Fire hose connection (23), gas meter (34) | G | built |
| 196 | Paper notices by main doors (49) | G | built |
| 197 | Parked cars: were stacked boxes; now sedan and SUV shapes with glass, mirrors, lights, plates | - | built |
| 198 | Lot S-63 visitor pylon (-135,-131) | W | built |
| 193 | Rooftop units | - | before (buildings) |
| 194 | Loading docks | - | no (building agents) |
| 195 | May 2026: blue CWRU fence wrap on MLK by Crawford, cones; orange barriers by Veale garage | P | no: may be gone by December |

## 11. Surveyed one by one on OpenStreetMap (read December 2026), built at their real spots: details-mapped.ts
| # | Item | Where | Cert | Status |
|---|---|---|---|---|
| 200-216 | Parking gate arms with a card post | 17 drives: (84,366), (30,-90), (9,-151), (13,-148), (-32,-186), (67,-56), (72,-56), (224,-601), (313,-774), (347,-472), ... | W spot, G look | built |
| 217-241 | Solar plate-reader cameras on thin black poles | 25 street corners, each looking the mapped way | W spot and heading | built |
| 242-255 | Notice boards on two posts | 14 mapped, 12 fitted: (-64,-25), (18,-478), (-51,-411), (208,-984), (486,322), ... | W spot, G look | built |
| 256-264 | Slanted area maps | 9: Wade Oval and Lagoon, (229,138), (193,-888), (153,-476) | W spot | built (blank faces) |
| 265-268 | Bike repair stands with pump | Wade Commons (210,-987), (350,-109), (340,-52), KSL (-85,-375) | W | built |
| 269-277 | Charcoal grills | 9: NRV, Village at 115, SRV | W | built |
| 278-279 | Little Free Libraries | (463,-766), (-222,-814) | W | built |
| 280-281 | Parcel lockers | (467,322), (225,-569) | W | built |
| 282-283 | Blue "CWRU" welcome boxes | (78,339) "CWRU Blue Box", (-70,-152) | W spot, G look | built |
| 284 | "University Circle" welcome sign | (11,-348) | W | no |

## Fixed on the way
- Street sculptures whose mapped point is on a road now stand behind the kerb ((11,-322) on Euclid did not).
- Gateway and totem signs carried a rayed tile too close to the university's logo: plain lettering now.
- Spartan Dash board read mirrored from behind: it has a real back now.
- Local bus stops were huge HealthLine platforms.
- The invented monuments are gone.
- "Floating white boxes with pyramid caps over the quad": not found. From low on the quad, the Rockefeller portal
  seen behind a tree looks a bit like one, and rooftop boxes seen from inside a building (walls do not draw from behind) float in the sky.

## Lots the map names
52A (165,-848), 79 (136,-816), 44 (376,243), 57 (650,207), 33 (23,-479), 56E (112,-1161), 04 (10,-1106),
43B (18,-1005), 52B (91,-769), 06 (155,-729), 56D (10,-889), 54 (126,-547), 13 (75,-57), S-63 visitors (-135,-131).
