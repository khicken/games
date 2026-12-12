# CWRU building interiors: what they really look like, and what the game has

## What works

- **Walk every room with no player.** `node scripts/interior-audit.mjs http://localhost:PORT/cwru [name]` flood-fills all 1,333 rooms on their real colliders in about 60 s, from the main door and then each side door, and lists corridors that end in a bare wall, doors that do nothing, side doors into a closed-off room, drops, floor you see but can't reach, and gaps in the model. interior-test runs it. First run: 1,317 rooms with a fault; now 0. Its stair walks need a time that covers the whole flight at 1.8 m/s: PBL had 5 s for a 5.7 s walk and failed at 3.89 m whenever sampling ran fast (now 7 s).
- **Side doors check they are reachable** (`otherExits` flood-fills the ground floor first): 21 houses had put their back door in a 12 m² closet.
- **Fix the builder, not the building.** `woodDoor` and `lift` add a card reader and a "Locked" note by themselves. `corridorEnd()` puts a window and a bench where a corridor stops, unless a real door is there. `classHall` at 22 m or deeper ends in a commons across the back.
- **Draw last what a side door may need** (`Builder.late`): side doors are placed after the plan, so a window drawn early can land on one.
- A floor only meant to be looked at (a stage box, a flower bed) gets `offLimits()`, so the list stays at zero.
- **Small realism from one decal atlas** (`decal` material, 4x4 cells in tex-more.ts, +1 draw call a room): a soft shadow under every collider box, a dark strip where walls meet the floor, diffusers, grilles, sprinklers and smoke detectors on drop ceilings, extinguisher cabinets, pull stations, flyers, switches beside doors (`dressWall`), daylight pools under windows. Desks get cups, papers, laptops from a second random stream (`rc`), so dressing never moves furniture. Corridors get worn floor (`wearPath`, also past every entrance mat) and fire doors held open on magnets with an EXIT sign facing back down the corridor (`fireDoors`). Floor and ceiling decals wait for `finish` and land only on a drawn floor or ceiling face. Generic academic rooms each get their own kit by kind (clock, projector, teacher desk, cork board; fume hood and tile in labs; vending machine in lounges; diplomas and a lamp in offices). Checked by eye at 1.7 m in Bingham, Taft, Village House 2, Thwing and PBL, then the audit (0 faults).
- **Right use: OSM tags first, then the name** (`themeFor`, tags packed in generated `interiors/uses.ts` from the Overpass cache). Before, 536 buildings tagged only building=yes and 192 tagged apartments got classrooms, and 319 houses got dorm corridors. Now (1,332 rooms): home 858, dorm 142, garage 110, office 71, academic 50, shop 36, clinic 23, chapel 11, gallery 7, gym 5, music 4. Names win over tags ("Wade Oval Information Center" is tagged shop). New kinds: `places.ts` house, shop (bank, cafe, bar, barber, laundry, retail, restaurant by name) and garage or plant; `academic()` modes office (front desk, meeting rooms), clinic (exam rooms, tile) and music (rehearsal hall, practice rooms with pianos). Kitchens in houses are 4 m deep: at 3.4 m the audit called 515 of them corridors.
- **Light baked in vertex colour, no extra calls** (`finish`): occlusion from every collider box within 0.55 m of a face (2 m cells, so about 1 s more for all 1,332 rooms), a dark line along the floor and ceiling on walls, cool daylight from each window (floors and the walls facing it), warm, neutral or cool lamps by building (`Builder.tone`, set in `buildInterior`).
- **Props in one library** (`interiors/props.ts`, merged into the room's per-material buffers, so 0 extra calls; InstancedMesh would add a call per prop type and skip the bake): chair with four legs, leaning back posts and backrest; tables with an apron; bookcases with plinth, bays, shelf lips and books set back, a random start along the spine texture so no two match; monitors with a bezel, stand and keyboard; a snack machine with lit glass, packets on coils, keypad and bin. Plants are three crossed cards cut from a 2x2 leaf canvas (`leaf`, alpha test, +1 call where there are plants). Materials: 50 cm quarter-turn carpet tiles, 30 cm VCT with chips and scuffs, terrazzo with divider strips and uneven polish, fissured 60 cm ceiling tiles, painted block (`block`, `Builder.wallK`) in dorms and teaching/clinic corridors, veneer grain on wood doors. Rooms stayed at 34 to 47 calls.

## What failed

- Testing rays against every step of a coarse 1 m walk: rays slipped past walls and 1,965 false "voids" came back. Step 0.3 m and test both cells at a corner.
- A column 1 m wide at the end of a corridor counted as a wall; now 80 % of the width must be wall.
- Counting furniture as corridor walls, or calling 4.4 m a corridor: whole small rooms were listed. Only walls 2.4 m high count, 3.6 m apart at most.
- A 1.6 m wide "room" beside a corridor (buildings whose door is near one end): its doorway opened on nothing. Under 4 m, the corridor takes the space.
- Single-sided signs 6 cm apart show their backs from below; they need a solid board between.
- A contact shadow that fades from the centre of its cell was invisible: the dark middle sat under the object. The cell now has a flat middle and a 30 % rim. To tell a texture fault from a render fault, swap in a 64 px canvas of rgba(0,0,0,0.6) first.
- A "blue pole" in Strosacker screenshots was the parked player avatar under the free camera, not the room. Look at the same spot from a second angle before hunting geometry.
- An NPC or plant in a plan with no y stands at 0: the ISEB barista floated over the café pit. Anything below the entrance floor needs its y.
- Ceiling decals put at a light grid height, and shadows of boxes on wall tops, floated in mid-air in Tink, Hovorka, Allen, Strosacker and Adelbert. The audit's "seen from behind" check found them; ceiling decals now go only under a drawn ceiling face.

Written December 2026. "Photo" means seen in a photo or panorama, "written" means a page says so, "guess" means
nobody checked. Coming in through the main door, **right is -x and left is +x** in the code.

## Where the facts come from

- Official virtual tour (panoramas, 2026): https://www.youvisit.com/tour/case, linked from https://case.edu/admission/visit/virtual-tour. The list of stops is at https://api.youvisit.com/v1.2/institutions/60771/locations/139582/stops?expand=all
- Library floor maps: https://case.stackmap.com/map/?floor=5 (first), 6 (second), 7 (third), 9 (lower), from https://case.edu/library/spaces/interactive-map
- Thwing and Tink room photos: https://case.edu/studentlife/studentcenters/programming-spaces/rooms
- Classroom photos, one page per room: https://case.edu/utech/departments/client-experience/mediavision/technology-enhanced-classroom-tec/list-classrooms/ then strosacker-auditorium, schmitt-auditorium, rockefeller-301, nord-211, nord-400, bingham-304, clark-309, sears-541, guilford-301, white-411, thwing-101
- Amasa Stone Chapel history: https://scalar.case.edu/archives/stone-chapel
- Severance, CMA and Peter B. Lewis photos: Wikimedia Commons categories of the same names

Photos were looked at only. None are in the repo.

## How it is built

- `src/game/interiors/kit.ts`: the builder (walls, stairs, railings, arches, chairs, glass doors, daylight, plaques).
- `src/game/interiors/plans.ts`: which building gets which room. To give a building its own room, add it here.
- `ksl.ts` library; `union.ts` Tink, Thwing, Peter B. Lewis; `halls.ts` concert hall, auditoriums, chapels; `life.ts` dining halls, gyms, think[box], house rooms; `class.ts` classroom buildings, Clark, Hovorka, Adelbert, CMA.
- Give real colours in a plan: `trueColor` takes the texture's own colour back out.
- Ramped colliders (`LBox.ramp`) make stairs walkable. `Builder.stairs` adds one by itself.
- Every other real entrance from `data/doors.ts` gets its own glass doors and EXIT sign (`Builder.otherExits`), on the wall it faces, where 2.2 m of floor is clear.

## Building by building

### Kelvin Smith Library (opened 1996, 11055 Euclid) – built, two floors
Photo and floor map. Entrance is on the southeast, in a concave glass front. Round stairs about 26 m ahead, a bit right. Service Center 21 m in, 9 m left, with pickup shelf and self checkout. Laptop kiosk and the Lot 29 garage elevator just inside, left. Cramelot Cafe 5 m in, 20 m right; leisure reading and the art gallery past it; Kulas Music Collection far right at the back. Elevators, restrooms and Collaboration Rooms M01–M03 behind the stairs. Freedman Center far left. Second floor: staff offices on the curved front, Classroom 215, Administration, Hatch Reading Room, Special Collections, Dampeer Room. Charcoal and tan plank carpet, white round columns with orange and grey banners, three-storey atrium with curved white balconies, pale stone ring path, grey help desk, orange-maple desks with grey partitions. Emergency-only doors at N, E and SW are not entrances.
Wrong or missing: third floor and lower level are not built; the stair is straight-sided, not round.

### Tinkham Veale University Center (2014) – built, two floors
Photo. Glass walls to Freiberger Field, cobalt terrazzo along the glass, cream terrazzo with dark diagonal bands, white columns, sculpted white ceiling. Mezzanine lettered "Kent H. & Thelma G. Smith Commons" with the food under it. Blond forum steps. Zigzag mural "Cavern" by Natalie Lanese. "Bud & Katie Koch Lobby": video wall on grey stone, blue carpet oval, curved grey sofa, lime chairs, white stair.
Food (written, https://case.edu/dining/where-to-eat/on-campus-locations): Dunkin', Choolaah, Med23 and PK@CWRU. Guess: their order along the wall.

### Thwing Center (student center since 1980) – built, one floor
Photo. An atrium between two old brick houses: cream steel and glass roof, brick pavers with a black and white checkerboard, brick planters, navy modular sofas, white tables, navy lamp posts with globes. Excelsior Ballroom on the right from the south door (white coved ceiling, arched windows, black-curtained stage, blue carpet and wood floor). Spartan Room (navy wall, orange-oak fireplace), Hart Crane Reading Room (yellow, white trim), Bellflower Lounge, Cleveland Room (oval table, red rug), Room 101 (lime panels).
Missing: upstairs rooms (201, 301, 302), Bellflower, Cleveland Room, 101. Guess: the sconces, portraits, lectern, buffet line, rugs, lamps and reading-room books added in Dec 2026 (not checked against photos).

### Peter B. Lewis Building (Gehry, 2002) – built, with an upper walkway
Photo. Polished concrete, white curving plaster, flared "mushrooms" with cherry undersides, leaning cherry columns, curved white reception with a glow under it, row of flags round the opening to the lower level, plank-clad drum with the stair, skylight, navy and lime egg chairs, orange tables, stock ticker. Yellow tables and red chairs by the door.
Guess: what is left and right of the door; the study tables, bench, event screen and plants on the open floor right of the doors.

### Sears think[box] (Richey Mixon Building, seven floors) – built as one tall floor
Photo. 1 Community, 2 Collaboration, 3 Prototyping, 4 Fabrication, 5 Project Space, 6 Entrepreneurship, 7 Incubation (written). Concrete floor, white mushroom columns, tan ceilings with white pipes, orange knotty-pine panels, navy hanging signs, blue snorkels, black benches on white legs, green shear and ironworker, black mills, blue tool cabinets, floor tape.
Guess: all the floors are squeezed onto one, so where things sit is invented.

### Leutner Commons – built
Photo. Low white barrel vaults with uplights, brown plank floor, round island with "Local · Organic · Seasonal" and an orange and yellow drum, curved strand-board partitions, red and wood counters, white tables, red booths, a wall of windows.
Guess: island in the middle, windows on the left.

### Fribley Commons – built
Photo. Arched wood-slat ceiling on blue steel arches, dark plank floor, white counter with blue tile and menu screens, navy/gold/white triangle art, blue booth niches with orange seats, maple tables, maroon banquettes, tall arched windows.
Guess: which side is which.

### Veale Center – built
Photo. White ribbed curved roof, navy steel arches, blue 200 m track round grey courts, nets with navy skirts.
Built (Dec 2026): a terrazzo lobby box inside the door with block walls, front desk, three turnstiles, a lit Spartan Hall of Fame case, vending and portraits, then the fieldhouse. Guess: the lobby layout. Horsburgh Gymnasium and the pool are only signs.

### Wyant Athletic and Wellness Center – built
Photo. Blue carpet, treadmills and ellipticals facing windows, white ceiling with ducts. Guess: racks on the left.

### First-year house (Smith House photo) – built for every house
Photo. Honey-oak floor, cream walls, four-door maple wardrobe beside the door, oak bed on the left, lofted bed on the right over a black fridge and a desk, white five-drawer dresser, white blinds. Guess: the lounge and corridor. Suites and apartments (Village Houses, upperclass) use the same double and should not. Each double now differs (rug, posters, string lights, lamp, bin, laundry). A double gets a window only where the building's glass has one (glass-openings.ts): Village House 2 has none on any wall and Taft and Smith none at the back, so their doubles are windowless until the glass list has them.

### Strosacker Auditorium – built
Photo. Mahogany-orange wood walls, blue-grey seats, balcony at the rear with a blond parapet, pendant cans, two screens over a green chalkboard, blond stage.

### Schmitt Auditorium – built
Photo. Pale brown brick, orange slat panels, dark teal seats, green sliding boards and a big screen, brown carpet, raked. Doors with EXIT either side of the stage.

### Rockefeller 301 – built
Photo. Steep grey seats, dark wood portal round the boards, oak demonstration benches, dark-framed tall windows. Guess: you come in by a passage between the seats.

### Nord – built
Photo of the rooms only. 400: tiered U-shaped white desks, brown chairs. 211: navy tablet chairs, cream walls, grey carpet. The café is Einstein Bros. Bagels (written, case.edu/dining). Guess: the lobby.

### Roger E. Susi Interdisciplinary Research Building (ISEB, HGA, opened 22 Oct 2026) – built in susi.ts
Written: five floors, 189,000 sq ft; MLK floor Caribou Coffee; quad floor the Forum, Advanced Materials & Manufacturing, Galm Electrochemical; 2 Precision Diagnostics & Molecular Therapeutics; 3 (Nord Family Floor) NeuroTechnology, NeuroRobotics, Humanities Hub; 64 fume hoods, 19 meeting rooms. Renderings: white atrium, skylight, blond-wood stairs and slat ceiling, glass-fronted labs on walkways.
Sources: https://case.edu/facilities/projects/roger-e-susi-interdisciplinary-research-building , https://case.edu/news/built-impact , https://case.edu/news/designed-innovation , https://observer.case.edu/roger-e-susi-interdisciplinary-research-building-grand-opening/
Built (Dec 2026): all five floors (each stair lands on a wood landing, the next one starts on the other side) and the MLK café in a pit a floor down: `Builder.below` / `Interior.below` lowers the out-of-bounds floor in interiors.ts, `Builder.holes` keeps side doors off the pit, plants and NPCs take a y. The pit's back wall is slats: the glass model only glazes above grade. Guess: the labs on floors 4 and 5 (Biomanufacturing, Cell Culture, Energy Materials, Imaging Core, Computation, Prosthetics, offices) are invented; which lab is on which side; stair and lift positions; skylight is plain light-blue panels.

### Other classroom buildings – built from a shared plan (lobby, corridor, four rooms, and a commons across the back at 22 m or deeper)
Photo: Bingham 304 (cream floor, navy tablet chairs, green chalkboard, dark window trim), Sears 541, White 411, Guilford 301 (big wood table, leaded glass, blackboard), Sears circuits lab (benches with scopes, red-orange chairs), the "#webelonghere" blue wall in Sears.
Guess: every corridor plan, which room is next to which, and most other room numbers.
Also here: Olin, Glennan, Wickenden, A. W. Smith, Kent Hale Smith, Morley, Clapp, DeGrace, Millis, Crawford, Tomlinson, Mather House, Mather Memorial, Haydn, Gund, Mandel, Wolstein, Dively, Eldred. Big unnamed academic buildings use the same plan in one of five colour sets and six room sets.

### Clark Hall 309 – built
Photo. Dark hammerbeam roof, big tracery window, wood tablet chairs, wainscot, fireplace. Guess: it is upstairs in real life; here it is straight ahead.

### Hovorka Atrium – built
Photo. Terracotta tile with dark tiles, glass barrel roof, yellow columns, Morley's rock-faced sandstone wall, cream mezzanine bridge and stairs, "HOVORKA ATRIUM" on brick, café tables. Guess: left and right. The bridge is curved in real life.

### Severance Music Center (1931) – built
Photo. Oval Grand Foyer with red-brown marble columns, gold capitals and ceiling, two bowl chandeliers; hall with silver-leaf lace ceiling, gold and cream balconies and box tier, dark seats, gold grilles, organ pipes between dark posts. Guess: the painted lunettes are plain.

### Amasa Stone Chapel (Henry Vaughan, 1911) – built
Written and photo. English Gothic, limestone inside, 145 by 52 ft, nave, aisles and choir, 545 seats. Harkness Chapel and the Church of the Covenant use the same builder: guess.

### Cleveland Museum of Art, Ames Family Atrium (Viñoly, 2012) – built
Photo. Curved glass roof, grey granite, dark wood slat walls, bamboo and yellow flower beds, the 1916 marble front at the end. The galleries are not built.

### Adelbert Hall (1882, rebuilt after a 1991 fire) – built
Guess throughout: no photo found. A white-columned hall with a stair and gallery.

### Denison Hall – the music building, built as "music"
Written: Denison is the Department of Music's rehearsal building next to Wade Commons (Spartan, Wade and Denison rehearsal halls, a classroom, a percussion studio, practice modules), not a dorm or classrooms. https://case.edu/artsci/music/about/facilities/buildings-access/denison-hall (Dec 2026). OSM: building=college. Guess: the plan and every room size.

## Not built, but documented

- Maltz Performing Arts Center (photo): Silver Hall is a domed octagon with Guastavino arches and maroon seats; the Roe Green Theater has grey seats, blond wood and orange panels.
- Health Education Campus, Samson Pavilion (photo): grey stone floor, white triangulated skylight roof, trees in wood planters.
- The Western Reserve history museum: not researched; it uses the general rooms.

### Allen Memorial Medical Library (Walker and Weeks, 1926; in museums.ts) – built

Written (https://case.edu/chslibrary/about-us/history-allen-memorial-medical-library): bronze doors, marble lobby and grand staircase, four large Asklepios murals by Cora Millet Holden over it, Cushing Reading Room on the second floor, Ford Auditorium (450 seats), the Dittrick museum in the building. Guess: all positions and colours, and the museum (shown upstairs on the right; from general knowledge it is on the third floor). The murals are stand-ins, not copies. Missing: the stencilled Powell Room, the third floor, the auditorium inside.

## Museums on the edge of campus (museums.ts) – built

From general knowledge, not checked against photos, so every position is a guess. Natural history: visitor hall with Happy (Haplocanthosaurus), Dunk (Dunkleosteus) and Balto, reopened 2024. Botanical Garden: glasshouse with a Costa Rican cloud forest and a Madagascar spiny desert. MOCA (Farshid Moussavi, 2012): deep blue inside walls, white stair, concrete floor.

## Speed

A room takes about 25 ms to build. The freeze people felt going in was the avatars; they now appear one a frame.
