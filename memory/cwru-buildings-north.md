# North-side buildings: what they really look like outside

For the CWRU Simulator. Everything north of Euclid Avenue, plus Allen Library. Positions are game metres (x east,
z south). Certainty: **photo** = seen in a photo or Google Earth 3D (captured fall 2023), **written** = read in a source,
**guess**. Code: `cwru/src/game/north2-*.ts`, registered in `landmarks-north2.ts`. Door positions are not here: they
live in `data/doors.ts`. Newest buildings: `cwru-newest.md`.

"3D" below means Google Earth web at the building's own position:
`https://earth.google.com/web/@LAT,LON,...` with LAT = 41.50402 - z/111063.63, LON = -81.60813 + x/83490.97.

## What works
- Google Earth 3D from four sides, then one street photo of the front. Roof shape and wall colour carry the likeness.
- Compare at eye height by day and night: `scripts/building-shots.mjs` with a SPOTS_FILE. doors-test after any lobby
  glass; trees-built, build-trees and tree-audit after a model grows past its outline.

## What failed
- Map outlines that bulge round porticos put a wall in front of the real doors (Art Museum). Leave the bulge out.
- `colBox` is hollow when turned and taller than 3.5 m: people fall through a landing made of it.
- Doors or panels drawn on blank walls: people try to walk in. Only draw a door where `doors.ts` has one.

## Built by hand

### The Den by Denny's (w108349142), 11419 Bellflower
- The old Silver Spartan Diner: chrome dining car, red neon line, sunburst panels over the windows, taller porch with bulb
  letters DEN on a white board, white double doors. Photos: universitycircle.org listing. Open in fall 2026: Mon to Wed
  4 pm to midnight, Thu to Sun 4 pm to 2 am (case.edu/dining hours sheet, 8 August 2026). Code: `north2-den.ts`.
  Guess: the back wall, the two pink posters' positions.

### Thwing Center (w108358309) and Hitchcock House
- Two older red-brick clubhouses with a glass atrium between them, not one roof. South-east part: striped red brick and
  pale stone, corner stones, steep gables. South-west wing: Hitchcock House, lower, gabled, with tall chimneys. Atrium:
  white metal grid, saw-tooth skylights, pale columned porch with the name. Source: 3D. Photo.
- The south-west wing's outline was checked on the 2026 aerial and kept (place agent).
- Guess: the porch's exact column spacing, rear windows.

### Church of the Covenant (w409566395)
- Pale cut stone, steep dark roof, buttresses, rose window over a row of small arched windows, red arched double doors at
  the top of a few steps on Euclid, square tower. Sources: 3D; commons.wikimedia.org "Another angle of Church of the
  Covenant". Photo. Guess: tower window count, interior of the rose.

### Tinkham Veale University Center (r13244243)
- 2014, Perkins+Will. Long folded planted roof that comes down to the lawn, glass wall to the field, solar panels, white
  roof edge. Sources: 3D; Wikimedia "Tinkham Veale University Center (27809762363)". Photo. 33 real doors in the data.

### Peter B. Lewis Building (w108349160)
- Frank Gehry, 2002. Brick blocks 20 to 24 m high with rows of square windows; stainless steel waves over them up to
  about 36 m and down to the ground at the street corner (surface taken from LiDAR). Sources: 3D; Wikimedia "Peter B.
  Lewis Building - oblique 1". Photo. From the tour stop (-30,-620) steel shows on both sides of the brick. The best view
  is from the Bellflower and Ford corner. Guess: how each sheet is seamed.

### Mather Quad
All from 3D; photo unless said. Order: what it is made of, then what stands out.
- Clark Hall (w108357457): red brick and pale stone, big slate gables, one huge arched window.
- Harkness Chapel (r18151387): golden sandstone, steep dark roof, copper-capped towers, low flat porch.
- Guilford House (r18151390): cream brick, four storeys, grey roof, cross gable with a round window, porch.
- Haydn Hall (w108357458): red brick with battlements, round-cornered turreted bay in the middle.
- Mather House (w108358034): red brick Tudor, tiled roof on the south-east half, flat on the north-west half.
- Mather Memorial (r18151393): dark red brick and white stone, limestone tower with eight-sided turrets.

### Uptown (w208907499 South, w174828095 East, w174828096 North)
- White metal panels with scattered tall narrow windows and pairs of flat slots; dark glass shops behind white piers.
  South: six floors, curved at the Mayfield end, a two-storey glass window under the roof, a tall glass gateway, then a
  lower four-floor end. East and North: four floors. Source: 3D. Photo.
- Shops: signs come from OpenStreetMap (`data/campus-street.ts`). Added by hand: Barnes & Noble / CWRU Bookstore in the
  North building (wall position a guess); Falafel Cafe, 11454 Uptown Ave, reopened August 2026
  (clevelandmagazine.com/articles/falafel-cafe-has-reopened-at-uptown-in-university-circle; wall position a guess).
- Not shown: Chick-fil-A (11435 Euclid, announced April 2025, not confirmed open); Planet Fitness has no sign yet.

### MOCA Cleveland (w190818686)
- Black mirror steel: six-sided at the ground, four-sided at the roof, flat slanted faces, strips of window up one side.
  Source: 3D. Photo. Guess: exact face angles.

### Gund Hall, law school (w108349143)
- Two brick halls under pale green copper hip roofs, each with a flat well in the middle (skylights, machines), joined by
  a low glass link where both doors are. Upright brick piers with dark windows between. A long strip of green roof on the
  lagoon side. Source: 3D. Photo. Guess: window heights.

### Dively Building (w108358035)
- Red brick, slate roofs: a long ridge crossed by two big gables with stone copings, a small pair between, half-moon
  windows high in the end gables, two brick chimneys. Source: 3D. Photo. The door is in the slanted west corner (doors
  data). Guess: exact window counts.

### Cleveland Museum of Art (w109114109)
- The real 1916 front is turned 7 degrees and its middle is at about (-288,-492); the game had the portico 18 m too far
  west. White marble, almost no windows, small pedimented portico with four columns over wide steps, copper-green hip
  roofs, glass vault over the atrium right behind, two pairs of pale lift towers, lower striped wings. Heights: LiDAR
  parts in campus.ts. Source: 3D. Photo. Guess: window rows in the base, portico depth.

### Cleveland Museum of Natural History (r1548581)
- Rebuilt, finished December 2024, DLR Group: white concrete ripple over tall glass on the Wade Oval side. Sources:
  architecturalrecord.com/articles/17343; dlrgroup.com news; 3D (still under construction there). Leaning plum-brown
  planetarium drum kept. Photo for the shape, written for the finish. Guess: height of the wave, where the doors are.

### Allen Memorial Medical Library (w108445641)
- Walker & Weeks, 1926 (en.wikipedia.org/wiki/Allen_Memorial_Medical_Library). Pale limestone block, 5 by 7 bays: small
  base windows, tall hooded windows, small square ones, deep cornice, flat roof with a set-back top. Source: 3D. Photo.
  The game had grey modern strips before. Guess: door surround.

### First-year houses (Cutler, Storrs, Hitchcock, Pierce; Cutter, Smith, Taft, Taplin, Tyler, Norton, Sherman, Raymond)
- Four storeys, cream-tan brick, ribbon windows, white roof edge, flat roofs. Photo. Missing: stacked balconies.

## Built by hand in the last round (Google Earth 3D, 2023 imagery; window counts are guesses unless noted)
Source for all: Google Earth's 3D view (earth.google.com) looked at from several sides, plus the 2019 LiDAR heights and
OpenStreetMap outlines. "Photo" below means seen in that 3D view. Street-level fronts under trees are mostly guesses.

- **Leutner Commons** (w108335021): pale gravel roof with a deep cream overhang, white wall with ribs, tall corner
  glass, tan brick behind. Photo. Window spacing: guess.
- **Wade Commons** (w108334914) and Denison (w108334918): low tan brick, dark brown roofs stepping up. Photo.
- **Wyant Field House** (w463523483): long hall, pale curved roof, brick and glass block at the east end. Photo.
- **Stephanie Tubbs Jones Hall** (w463523417): orange-buff brick, strip windows, glass ground floor under columns. Photo.
- **Mandel School** (w108349153): red brick, white frame, angled glass corner over the plaza, white stone wall with the
  school's name, solar panels on the roof. Photo; storefront layout guess.
- **Cleveland Institute of Art**: old Ford factory (w408883602) with red brick, white-tile arches and gable on Euclid;
  2015 Gund building (w408883603) with white panels, black slots, the big screen, solar roof; theatre (w408883604). Photo.
- **Botanical Garden** (r14277162): faceted crystal glasshouse, black-roofed hall, white-roofed hall. Photo.
- **Glidden House** (w109733156): French-style house with a steep tan-slate roof plus the flat brick hotel wing. Photo.
- **Alumni House / Linsalata** (w109733154), **Wolstein** (w108358036), **Mandel Center** (w108349158), the **Bellflower
  houses** (w109394543-47), [U]Tech (w152411126), Coffee House (w109733147), L'Albatros (w109766612): real roof shapes,
  brick or stucco colours and dormers from above (photo); porches, window counts and timbering are guesses.
  Bellflower House's flat front porch is mapped as its own building (w992585398): it is now an open porch on posts
  (guess). Open porches go in OPEN in landmarks-north2.ts so no door is invented for them.
- **Western Reserve Historical Society** (r6346803): cream stone halls, green copper dome, round glass carousel hall,
  Hay mansion with brown hip roof, brick car museum with a teal curved roof and round towers, white Hay-McKinney house,
  garden court. Photo. The mansion fronts are plainer than the real ones.
- **Cleveland Institute of Music** (w109339732): wide white slab roof, two storeys of glass between white columns, blank
  stage tower, Mixon Hall's curved white wall and glass front. Photo; the name on the roof edge is a guess.
- **think[box]** (r13212834, outside only): north stair tower in black and white upright panels, nearly blank wall on
  the railway side, two black banners on the south end ("Richey Mixon Building", "Sears think[box]"). Photo.
  The exact panel pattern is made up.

## What is still wrong
- Village, Greek, Uptown, Magnolia, E 115th-117th are rows (cwru-buildings-system.md); Heights, Little Italy generic.
- Still open in December 2026 as far as found: Music Settlement (Mandel Music House building from May 2026, opens fall
  2027), 1609 Hazel (CIM, facade repair May 2026). Wolf Pack Chorus closed February 2025; its space is drawn plain.
- East wings of the Historical Society and the CIM north wing have guessed windows.

## Glass (`data/glass-specs-north.ts`, one GlassSpec per building id, read by the glass renderer)
- Sources that worked: Commons by API (`/w/api.php?generator=search&gsrnamespace=6&prop=imageinfo&iiurlwidth=`) laid
  out as a contact sheet in one page; Street View by URL `google.com/maps/@LAT,LON,3a,75y,<heading>h,92t/data=!3m1!1e1`
  (Juniper Rd May 2026, E 115th Sep 2022); case.edu for think[box] (entry is quad's file, which wins the merge).
- Failed: Maps place photos load too slowly to batch; summer Street View on Bellflower/Juniper is mostly trees, so aim from service roads and the far side (compute LAT/LON from world x,z); some panos open indoors (Coffee House, Clarke, Leutner). Commons has nothing for Mather Quad. case.edu student-center pages carry exterior photos (Thwing). Tink: aqua upper curtain wall, dark set-back ground floor, west wall a double skin with shades. MOCA walls are steel.
- Parts attach only by a compass word (a whole face), "upper floors" or a ground word ("basement" hits "base").
- Sheets (Dec 2026): .cwru-agents/sheets-north-glass (sheet-day-NN, sheet-day-fixed-NN). Street View 90y is wider than
  the game's 60 deg; basePath is /cwru (localhost:4004/cwru); a k.g.dark colour with blue > red counts as a glass pane.
- Fixed from sheets: Wolstein and the Admission center are buff brick with dark frames (not red, not Tudor); Mather
  Dance dark casements; Tubbs Jones low wing tall glass; tan houses cream. Open: Dively hand windows show brick by day.

## Speed
North buildings share the merged meshes (no extra draw calls). The lagoon mirror redraws from 90 m, not 150 m, and
leaves out small detail (430 to about 290 draw calls at Severance).
