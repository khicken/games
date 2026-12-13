# South campus and the neighbourhoods off campus: what they really look like, and what the game has (Dec 2026)

## What works
- Unnamed houses anywhere on the map are rows: `houseRow` in building-specs-town.ts picks cottage / two-family double / foursquare / frame house / big Heights house from footprint size, height and a well-mixed hash of the id; `homes()` (landmarks-south3.ts) draws it with `buildFromSpec` + printed facade (`print`), so a house costs about 145 + 60 (porch) triangles.
- Porch `fill: true` (building-from-spec.ts): the whole front wall, on a skirt, solid knee wall upstairs, room left for the steps. The print path now passes the porch floor to doors.ts (`buildGeneric(..., { landing })`); doors.ts `mainDoor()` finds a guessed door before it is built.
- Near detail (LOD): `nearKit(k, x, z)` (buildings-kit.ts) draws into the geometry of a 200 m square, shown only within 170 m of the camera (buildings.ts update). Houses: walls, roof and colliders always (`buildGeneric` opt `near` sends only the door there); door, steps, porch and yard near. 3 meshes a square (steel and slate drawn as plain). building-audit counts the worst camera spot, not all squares.
- Yards (town-yards.ts, from houseRow houses; Street View May 2026 of E 120th, Coltman, E 103rd, Wade Park, Murray Hill): a walk to the sidewalk (round from a side door to whichever face looks onto a sidewalk when the door faces the neighbours or nothing straight out reaches a sidewalk: 368 of 611 houses), hedge or picket / chain-link / iron fence along the front with gaps for walk and drive, a chain-link, hedge or board fence down one side lot line, shrubs, chairs on whole porches. Drives: every detached garage has one (`garageRoute`: straight out of its door to the first paving, or a pad, a jog and a lane past the house), and 3 in 4 other houses a lane down the clearer side to the back yard; past the sidewalk an apron over the grass strip and a ramp over the 13 cm kerb, trash carts out on the grass strip or at the end of the drive. Fences, hedges, carts and shrubs wait for `yardsFlush` (buildings.ts, after every building): it keeps them 0.45 m off every yard walk and out of a 3 m x 2 m way in front of every door, neighbours' too; no front fence where no walk reaches the sidewalk; a cart needs 3.1 m between houses. doors-test 1599/1599 after. All near kit only; hedges in blocks of up to 4 m on their own ground with addHedge; fence rails post to post following the ground. building-audit near worst spot 68k -> 82k triangles.
- Wooden utility poles with wires: a street joins `WOOD_STREETS` in details-lamps.ts (only where Street View shows them).
- Overhead lines the map has no poles for (town-poles.ts, called once from buildings.ts after the buildings): Mayfield through Little Italy, 9 poles on the strip between kerb and north sidewalk, or just behind the sidewalk east of 900 where there is no strip. Lamp props of WOOD_STREETS never got there: build-campus puts them at width/2 + 1.2, on the sidewalk, and drops them.
- Holy Rosary entrance (Street View 2024): stone landing at plinth height, iron rail on its front, a flight down each side along the wall, oak doors in the arches. The mapped door is kept (buildGeneric `door: { look: false, steps: false }`) and raised to the landing.
- Little Italy shops (landmarks-south2.ts `shop`): `bays` puts box bay windows on the wooden houses over the shops (Maxi's, La Barberia and next door, Street View May 2026); `name: ""` drops the OSM name board where details already hangs the real shop sign (The Mayfield flats over Corbo's Bakery). La Collina has shop windows on Mayfield.
- Detached garages (landmarks-south3.ts `garage`: unnamed kind garage under 95 m2 and 5.5 m): siding or brick under a low gable (flat with a thin eave where the map says flat), a panelled overhead door on the side with pavement nearest in front. They were little parking decks (facade "garage").
- Real doors for buildings the game guessed wrong (scripts/campus-doors.mjs HAND, then `node scripts/build-doors.mjs`, which rebuilds doors.ts the same apart from the new rows): Mayfield Station's lobby (692.4,-522.1), the Paul Ave flats w984702801 (783.7,-330.3) and w984702798 (749.7,-352.2), the Hessler Rd Tudor row w981460175 (220.6,-700.6, porch side). placement-test section 4 is down to place's ashlar at -487,-757.
- Street View pairs: sv.mjs at the game spot, then the same spot with building-shots.mjs; 59 spots, one per street.
- Window layouts fixed from the compare sheets (Dec 13): Robbins, the Horvitz-side glass foot, the Methodist front, the Service Building, Taussig's glass half, the Pentecostal gable, Corbo's green shopfronts (details below). Spec rows can draw anything extra with `extra` after blanking one wall with `sides: [{ on: [x, z], blank: true }]` (a point picks the nearest wall); `wallNear` and `broadSteps` in building-specs-town.ts.

## What failed
- Guessed doors (doors.ts `guess`) on walls with the sidewalk right against them: frame, pulls and landing stood 0.3-0.4 m out on the walk (placement-test 4 only excuses real doors), and at two of four on the wrong wall (Hessler Ct end is blank; the Paul Ave door sat at the corner). Give such a building its real door instead.
- Full (non-print) house rows: 1.35k triangles each, 2.7M in all. Only printed facades fit the 1.5M budget.
- A hash of the id that only shifts: neighbours (ids one apart) all came out the same house. Mix it (two multiplies).
- The map's house height is the roof top: walls of that height plus a roof made tall boxes. Walls are now the height minus 0.6 of the rise.
- The two-storey porch rail with balusters: 300 triangles a porch. A solid knee wall instead.
- A full near model plus a cheap far shell inside it: 13 meshes a square and saved little. Walls stay in the shared meshes; only the small parts go near.
- A box drawn with a facade material (k.g.greystone, k.g.buff...) prints that facade's painted windows on it: the Methodist tower came out covered in stained lancets. Plain boxes use ashlar or plain.
- `const a = k.g.ashlar.setCol(X), b = k.g.ashlar.setCol(Y)` are the same geometry: the last colour wins for both. Call setCol at each box.
- Tint on the brick facades (brick, georgian) does not make red brick buff (Corbo's building stays red); buff draws ribbon windows.
- Hospital heights from the ring's lowest ground (lo): the drive by the Horvitz-side block is up to 6 m above it, so lo + 4 m was underground there. Use the ground along the wall.
- Wires as a building's own geometry: building-audit fails anything over 30 m from its footprint. Lines are built once, after the loop.
- Porch chairs from the row's porch depth: where the spec builder had cut the porch short they stood over the footway. Chairs only where the whole porch fits.
- Ground strips drawn with `g.quad` in the order a+n, a-n, b-n, b+n face down: the first yard walks and drives were invisible from above. `quadOut(..., 0, 1, 0)`.
- Hedges as one block per span: the block is 1.04 m per metre, so a 40 m hedge overhung its ends by 0.8 m onto the sidewalk (placement-test 4), and floated on slopes. Blocks of up to 4 m, scaled by 1/1.04.
- Drives only from the house to a garage within 30 m: 30 of 138 garages qualified and the check through the house failed them all. The garage routes its own drive now.
- Yard pieces placed house by house: a cart beside one house stood on the walk from its neighbour's side door, in a 2 m gap between the houses (doors-test w546927021 stuck 10 m out). The neighbour's walk did not exist yet when the cart went down; pieces now wait for yardsFlush.

Sources: Google Street View (2026 watermark), Google Earth 3D (flown fall 2023), county 2025/2026 aerials. Nothing seen in person.
Code: `cwru/src/game/landmarks-south2.ts` and `landmarks-south3.ts` (garages, commons, stations). `SKINS` maps a building id to a builder; `buildings.ts` calls `buildSouth2` before `buildGeneric`.
Game coordinates: x east, z south, metres (lat = 41.50402 - z/111063.63, lon = -81.60813 + x/83490.97).

## How a skin works
- `plainBody` runs `buildGeneric` with the painted windows hidden, so doors, colliders and signs still come from the shared code; then real windows, glass, canopies and roofs are hung on the footprint edges.
- `block` is for a tower that climbs out of a bigger building (stands 0.13 m proud, inside the 0.15 m wall rule).
- The flat roof parapet rises 0.9 m above the body, so lower the body under a custom roof.

## South Residential Village
- **Noyes (2024)**: three four-storey blocks along Murray Hill; dark stone ground floor, three storeys of folded tan brick, rust metal fifth storey set back. Dark full-height glass slot about (488,212); second-floor glass link with a recess about (479,225); five-storey glass box on the plaza corner (464-472, 272-281). NOYES letters on the north end.
- **Noyes commons**: two-storey glass hall; folded roof rising to a sharp SW point about (443.5,277.7), timber underneath. The OSM polygon is the roof edge; the glass is inset up to 5 m.
- **Fayette (2024)**: dark stone ground, four storeys of brick, rust sixth storey; four-storey blue glass bay on the plaza (z 299-308).
- **Fribley**: red-brown brick on pale granite, folded white metal roof with four ridges, timber soffits; north side all glass with dark fins.
- **Tippit, Alumni**: four storeys, low metal gables, blank brick ends beside narrow buff window strips. **Howe, Staley**: nine-storey crosses, buff ribbon-window ends. **Michelson, Glaser, Kusch**: X plans, blank brick ends with name letters between buff ribbon faces.
- **Greek houses on Carlton and Murray Hill** (`greek`): three-storey red brick boxes, flat pale oversailing eave, strip windows under it. Greek letters only where Street View shows them: ΚΑΘ (gold) at (676.7,257.1), ΣΧ at (646.1,303.9), ΦΔΘ in the recess at (560.1,116.4). Phi Delta Theta has no ribbon glass.

## Hospital and medical school
- **Seidman**: the tower runs to the Euclid end of the UH outline. White-fritted glass slab; the Euclid end is bent inward with a dark hourglass in the middle. (LiDAR part stops 17 m short; extended by hand.)
- **Rainbow / Horvitz**: tan, teal glass west front, taller plain tower with the UH shield at (256,-264). Teal entrance canopy at (213,-258).
- **Lerner**: about (184,-44) on Adelbert; tan blocks with round glass bays, drop-off canopy. The 36 m height is a guess from 3D photos.
- **Old hospital round the Abington lawn**: tan brick, small punched windows, limestone foot, columned entrance porch (porch not modelled).
- **BRB**: red brick, stone base, white cornice, green metal roof, round teal glass shaft near its north corner. **Robbins**: pink-tan concrete with thin fins and few windows. **Wood**: tall windows between pilasters. **Sears Tower**: nearly blank tan block. **Wolstein**: cream stone and white ribbons, curved stone name wall (wall not modelled).
- **Power plant**: two tall stacks (heights guessed: 58 and 64 m; positions from 3D photos).
- Dental Research Building is gone.

## Little Italy
- **Holy Rosary** (w531468207): brown-red brick, stone base and round arches, taller domed tower on the Coltman corner (east), shorter one west. Tower heights guessed.
- **Presti's Bakery** (w202864696): grey clapboard house above a glass shopfront.
- Murray Hill Road there is red brick. Mayfield shops get a glass front, awning and name board (`shop`); tints are invented. Pitched houses are `houseRow` rows now (above); `littleItaly` only paints the small flat brick blocks and flats.

## Garages, stations, the rest (landmarks-south3.ts)
- **Garages**: `decks()` = painted garage facade plus real spandrels and columns. Veale: grey concrete on the rail side, tan brick and white louvers on the field, glass stair tower at Adelbert (Street View). UH visitor (w108756519): white precast, round stair turret. UH employee (w95234103): tan brick spandrels, white frames, dark glass tower. Cornell pair: cream. Random Road (w984700209): old steel frame on a brick wall.
- **Carlton Commons**: white roof overhanging the south-west half, clerestory of dark fins, cream concrete (3D photo only; ground floor guessed). **Overlook House**: one storey, brown-tan brick, dark flat roofs, shingled mansards.
- **UH Emergency** (w945069965): white and grey metal panel, hardly any windows. **Rainbow entrance** at (177,-3): white mast canopy; it is inside the OSM hospital outline, so `hospital()` cuts it out. **MacDonald** is part of r1544595; its mosaic mother and child ("Mort and Iris" in OSM, (157,-7)) is in world-art.ts.
- **Little Italy station** (w753095253): concrete street lobby with the name, drum of pale glass, white RTA headhouse on the platform. Headhouse length and spot read off 3D photos. **Cedar** bus canopy (w1069390958): white, on posts.
- **Fayne Building**: gables on the street wall. **Mayfield Station Apartments** (w737611228): white, dark ground floor, rust end bay. On Mayfield the ground floor is set back under the upper floors behind dark columns: two glass overhead doors, then the lobby door and sidelight 1.5 m from the east end (Street View May 2026). The game draws it flush (guess). Cornell north garage has a dark glass stair at (471,-217).
- Skybridge over Cornell Road (world-bridges.ts): dark teal.
- **Hearing & Speech Center** left University Circle for 6001 Euclid (chsc.org); off the map, nothing to build.

## Off campus (Street View May 2026, one spot per street)
- Houses: two and a half storeys, gable to the street, most with a porch across the front (two storeys on the doubles of Coltman, East 120th, Wade Park Avenue, East 103rd, Hough); painted white, cream, grey, pale blue, yellow, green, dark shingle; some brick. Heights (Harcourt, Chestnut Hills, South Overlook): bigger brick, stucco and frame houses behind lawns. Which house is which: invented.
- Wooden poles and wires: Cedar Avenue, Coltman, Mayfield, Wade Park Avenue, Overlook, Frank, Fairview, Paul, East 103rd, East 108th, Ambleside, Wilbur, Arthur, Deering, Chestnut Hills, Harcourt. Steel street lights only: Euclid, Carnegie, East 105th south of Wade Park, Chester. The poles stand where the map has lamps (every 35 to 80 m), sparser than the real ones.

- **Medley** (w1240504165, 2022, 10300 Cedar at East 105th): the "NOW LEASING" building of Street View s06. Six storeys, light grey-tan brick with dark grey panel stripes, dark grey brick ground floor of shop windows; Fairfax Market on East 105th (Street View May 2026; apartments.com). Its steel sunshade frame over the walk is not modelled.

## Still generic or wrong
The hospital's east side, Cedar station house. Off campus: no shrubs or hedges at the houses, no fences, no parked cars (details), trees bare; the side streets' poles are too few.


## Glass (data/glass-specs-town.ts, Dec 2026)
- One GlassSpec per building id (type in glass-spec.ts), each with its Street View spot in `src`; sizes against the storey (3 m flats, 3.6-4 m labs) or a 2.1 m door. Unseen fields say "guess".
- `HOUSE_STYLES` for unnamed houses: vinyl one-over-one (most doubles near campus), painted wood sash with muntins (Wade Park, Heights), aluminium storms over old sash, leaded casements on the brick Tudors.
- Holy Rosary: stained glass behind clear protective glazing, so blue-grey and reflective by day, faint figures; round arches in stone.
- Hospital glass seen from the street: Robbins navy strips between fins; Wolstein green-grey ribbons with sunshade blades; the visitor garage's curved blue-green stair tower; Taussig (Clinic) uniform blue reflective curtain wall with a grey fritted plant band. The old medical core is seen only from the Service Building court off Adelbert (pano at 324,16, looking north): the Service Building wears its sign; Sears Tower, Wood and the Research Tower's blue east wall are named by position (guess). Triangle Place: every pano tried (Euclid, E 115th, a manual spot) caught Uptown instead.
- The renderer reads only two kinds of part: a ground part (`where` says ground, storefront, base, lobby or street) and a face part (`where` names north, south, east or west: the whole face that way). Other parts are notes. Keep those words out of a part that is not meant for the whole storey or face ("basement" matched "base"; "Adelbert wing south of Lerner" turned every south face).
- South Residential Village: the 1960s towers are ribbons of six white sliders per bay over buff pebbled panels (Kusch and its kin silver frames); Fribley is brick with glass only on its west (Murray Hill Rd) and north (plaza) faces; the Greek houses are brick with a dark bronze band under the top eave.
- Hidden from every street: Glaser and Carlton Commons (retaining walls on Cedar), Michelson and Overlook House (trees), 2310, the Artisan garage, Jolly's (behind the main house), the CMA garage. Their entries copy a neighbour and say so.
- Compare sheets (game vs Street View, 18 spots from the panos, building-shots.mjs with SPOTS_FILE): curtain and ribbon glass takes the spec (the Artisan lightened to 0x6a93c4 after); the hand-built church windows (Holy Rosary, Pentecostal) gave identical pixels when tint and reflect changed and show no stained colour by day: renderer side, told glass on the BOARD. Most other misses were the models' window layout, fixed Dec 13 (below).

## Window layouts from the compare sheets (Dec 13; before/after shots in the scratchpad, not committed)
- **Robbins** (from Cornell Rd 429,-46): bays of about 4.3 m between deep piers; dark glass ground floor under a concrete beam (lo+3.9); one navy strip of two lights per bay, 1.05 m wide, lo+5.3 to lo+11.3, pale frames (two in bays over 5.2 m); two pairs of small windows per bay at lo+12.6 and lo+15.4. The real building sits on a tall retaining wall on that street; the game ground there is a flat lawn.
- **UH block on the service drive** (main outline edge (266,-264)-(305,-305), pano 317,-284): ground storey of teal glass in dark green frames between stone piers, one top line 3.3 m over the highest ground along it, a stone band over; bays with a footway against the wall stay painted.
- **University Circle UMC** (w420179626, pano -413,-204): west front = stone tower face on the bay (-396, -195..-208), 12 m deep, 17 m over the floor; great window 4.6 m wide (sill +6.5, pointed head to +13.2), pointed oak doorway, twin lancets either side, two flights of broad steps to the E 107th sidewalk (14 risers, about 2.3 m). The map's 33 m tower part (-359..-368) is kept; which is the real tower is a guess.
- **Service Building** (w108756517, own function serviceBuilding): buff brick, big dark steel windows of 3 by 3 panes alternating with single sash, every 4.4 m, storeys 3.6 m; the dock canopy and rail are not drawn.
- **Taussig** (r13238583, pano -589,235): the north part of the east face (z 235-253) is blue curtain glass from the ground to 1.5 m over the roof; the rest white with ribbons.
- **Pentecostal** (w218396278, pano -559,-161): buff brick, great traceried window between two lancets in the south gable (z -178), a small arched light above. Its gable roof line and the arcaded porch east of it are not modelled.
- **Corbo's** (The Mayfield w531468189): green shopfront frames, kick panels and name band. Upper brick is buff in Street View, still red in the game.
- On glass's renderer (3a8ead4), sheets redone (18 spots): Skyline is grey metal bays with 2.1 x 1.5 m three-light windows every 2.6 m and tan brick bands (spec and model had tall 1.2 x 2 m windows and red bands); Aura's windows are 1.6 x 1.5 m, two over two; Wolstein's glass lighter (0x8fa7ad, reflect 0.6). The Methodist and Pentecostal great windows in the specs now have the models' sizes. Parts: the Pentecostal and Holy Rosary fronts are "south face" (both fronts look south, onto Chester and Mayfield). The other 126 unplaced parts are bays, stairs, corners, wings, top bands or lower sashes: a compass face or "upper floors" would paint the whole face or every upper storey, so they stay notes.
- Stained glass by day: the hand-built church windows (Holy Rosary, the Methodist, Pentecostal) now show the shader's fixed red / blue / amber lights; Street View shows them dark blue-grey and reflective. Reflect 0.3 -> 0.55 changed nothing: renderer side.
- Still off: Wolstein is bright white with clear ribbons (game grey), Seidman's Courtyard ground floor dark grey brick, the Artisan's garage podium of grey screens (game all glass), Skyline's grey panels.
