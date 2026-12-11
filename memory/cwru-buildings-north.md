# North-side buildings: what they really look like outside

For the CWRU Simulator. Everything north of Euclid Avenue, plus Allen Library. Positions are game metres (x east,
z south). Certainty: **photo** = seen in a photo or Google Earth 3D (captured fall 2023), **written** = read in a source,
**guess**. Code: `cwru/src/game/north2-*.ts`, registered in `landmarks-north2.ts`. Door positions are not here: they
live in `data/doors.ts`. Newest buildings: `cwru-newest.md`.

"3D" below means Google Earth web at the building's own position:
`https://earth.google.com/web/@LAT,LON,...` with LAT = 41.50402 - z/111063.63, LON = -81.60813 + x/83490.97.

## Built by hand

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
- Chick-fil-A was announced for 11435 Euclid in April 2025 (clevelandmagazine.com); not confirmed open, so not shown.
- Planet Fitness and Spartie Mart are in the buildings (uptowncleveland.com); Planet Fitness has no sign yet.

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
- Still simple: the older blocks behind (tan, flat).

### Allen Memorial Medical Library (w108445641)
- Walker & Weeks, 1926 (en.wikipedia.org/wiki/Allen_Memorial_Medical_Library). Pale limestone block, 5 by 7 bays: small
  base windows, tall hooded windows, small square ones, deep cornice, flat roof with a set-back top. Source: 3D. Photo.
  The game had grey modern strips before. Guess: door surround.

### First-year houses (Cutler, Storrs, Hitchcock, Pierce; Cutter, Smith, Taft, Taplin, Tyler, Norton, Sherman, Raymond)
- Four storeys, tan brick, ribbon windows, white roof edge, flat roofs. Source: 3D. Photo. The game had dark red brick.
  Still missing: the little stacked balconies, blank end walls.

## Seen but not built by hand yet (what to fix next)
- Leutner Commons (w108335021): cream roof, striped white wall, tall glass on the corner. Game: plain brick box.
- Wade Commons (w108334914): low, dark brown roofs. Game: plain brick box.
- Stephanie Tubbs Jones Hall (w463523417): orange brick with strip windows, first floor on columns over a glass lobby.
- Wyant (w463523483): pale curved barrel roof. Game: slate hip roof.
- CIM (w109339732): flat slab roof with a tall blank stage block and a glass colonnade. Game: plain box.
- Mandel School (w108349153): brick and glass, solar panels all over the roof.
- Western Reserve Historical Society: mansion with a green-domed car museum wing.
- Glidden House, Linsalata, Wolstein and the Bellflower houses use the general house builder.
- CIA (w408883602/3/4) and the Botanical Garden: older models, not checked closely.
- Maltz Performing Arts Center (about -980,-856) is outside the map.

## Speed
All north-side buildings share the campus's merged meshes, so they add no draw calls. The one expensive thing near
Severance was the lagoon's mirror redrawing the whole campus from up to 150 m away: now 90 m, and it leaves out small
detail (430 to about 290 draw calls at Severance; 389 at the lagoon's own edge).
