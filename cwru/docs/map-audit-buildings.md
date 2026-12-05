# Building audit (CWRU map vs. photos)

What we checked: each named building on the Case Quad, Mather Quad, Bellflower, NRV and SRV, plus the large unnamed
footprints. We compared oblique game renders (`scripts/building-shots.mjs` with the `a-*` spots from SE) with
Wikimedia Commons photos, the CWRU Archives building pages (case.edu/its/archives/Buildings) and case.edu housing pages.
We also used the OSM tags `building:levels`, `height`, `roof:shape`, `building:part` and `construction`.

Street View could not be used. It renders black in the automation browser, and its thumbnail endpoint is refused.
Google Maps satellite only gave flat imagery.

## Systemic issues

| Issue | Fix | Where |
|---|---|---|
| Window rows did not match storeys. Each facade texture has a fixed floor height (midcentury/buff 3.05 m, modbrick 3.5 m, brick 3.9 m...). Buildings get height = storeys x STOREY[style] (3.6 / 3.4 / 3.6), so a 4-storey midcentury building showed 5 rows and an 8-storey buff tower showed 9. | `buildGeneric` now stretches the facade v by `floorH / storeyH` when the building knows its storeys (clamped 0.75-1.35). This also covers pitched gable ends. One window row per real storey. | `buildings.ts`, `buildings-kit.ts` `walls(..., vs)` |
| Feature `quoins` was listed in the facts table but never drawn. | Implemented: alternating long/short stone blocks up each real corner. | `buildings-features.ts` |
| No way to put a central entrance tower on a long facade (Mather Memorial); `tower` always went to a corner. | New feature `midtower`: centred on the door side, with corner pinnacles. | `buildings-features.ts`, `campus-buildings.mjs` |

## Hero landmarks

| Building | Issue | Fix | Image source |
|---|---|---|---|
| Kelvin Smith Library | Modelled as red brick with a glass entrance pavilion. The real building is cream Indiana limestone with 3 storeys plus an attic (Hartman-Cox, 1996). Its concave front has a two-storey colonnade with the name in the frieze. | Rewritten: limestone body (4 window rows) with cornice and string course. Ten-post colonnade on an arc in front of the concave SE curve of the OSM footprint: piers at the ends, frieze sign, recessed dark glazing, steps. | https://commons.wikimedia.org/wiki/File:Kelvin_Smith_Library_Case_Western_Reserve_University.jpg , https://commons.wikimedia.org/wiki/File:Kelvin_Smith_Library.jpg |
| Adelbert Hall | Was red-brown, 14 m (reads as 2-3 storeys), with a short tower (24 m + 10 m spire). Real: buff sandstone with red sandstone belt courses, 4 storeys, a steep slate hip roof with gabled dormers, and a tall central tower with a pyramid roof. | Buff walls at 17 m (4 rows), red belt courses at each floor line, gabled dormers on both slopes, chimneys. Central tower: 7.2 m square, 27 m walls plus a 9 m pyramid, red belts, paired belfry openings. | https://commons.wikimedia.org/wiki/File:Adelbert_Hall_-_Case_Western_Reserve_University.jpg , https://commons.wikimedia.org/wiki/File:Adelbert_College,_Case_Western_Reserve_University,_Cleveland,_OH_(28593887387).jpg |
| Tinkham Veale University Center | The roof swept up to about 16 m and read as a huge green slab. Real: two storeys of glass, a thin white fascia, and a low, nearly flat green roof (about 10 m). | Roof is now 7.6 m at its low end rising to about 10 m, with a gentle camber and no wave. | https://commons.wikimedia.org/wiki/File:Tinkham_Veale_University_Center_(27809762363).jpg , https://commons.wikimedia.org/wiki/File:Tinkham_Veale_University_Center_-_UH_Seidman_Medical_Center_-_Church_of_the_Covenant_(27491913275)_(cropped).jpg |
| Amasa Stone Chapel | Stone was too dark and yellow (#cfc0a0). The tower was 30 m; the real tower is 121 ft (about 37 m) to the pinnacles, 25 ft square. | Pale limestone #e9dfc8. Tower walls raised to 32 m (about 37 m to the pinnacle tips); belfry, string course and buttresses moved up to match. | https://commons.wikimedia.org/wiki/File:Amasa_Stone_Chapel,_Case_Western_Reserve_University,_Cleveland,_OH_(28593892137).jpg |
| Severance Hall | The pediment was oversized (5.2 m) and the portico sat almost at grade. Real: a shallow pediment over six columns on a podium of steps. | Pediment 3.6 m, platform 2.2 m, columns 12.8 m. | https://commons.wikimedia.org/wiki/File:Severance_Hall,_University_Circle,_Cleveland,_OH.jpg |
| Peter B. Lewis | Brick base 14 m against a lowest steel roof point of 43 ft (13 m). Close enough. | No change. | https://commons.wikimedia.org/wiki/File:Peter_B._Lewis_Building_-_oblique_1.jpg |

## Facts table corrections (`scripts/campus-buildings.mjs`)

| Building | Issue | Fix | Image / source |
|---|---|---|---|
| Eldred Hall | Shown as a 2-storey georgian red brick building. Real: rough tan sandstone ashlar with Romanesque arched windows, 3 storeys plus basement. | stone, 3 storeys, tan tint, chimneys | https://commons.wikimedia.org/wiki/File:Eldred_Hall,_Case_Western_Reserve_University,_Cleveland,_OH_(28593869817).jpg , case.edu/its/archives/Buildings/eldhal.htm |
| A. W. Smith Building | Was georgian (white sash, keystones). Real: plain red brick, 4 storeys, flat roof, 1960s. | midcentury | https://commons.wikimedia.org/wiki/File:A.W._Smith_Building,_Case_Western_Reserve_University,_Cleveland,_OH_(28593863747).jpg |
| George Gund Hall (Law) | Was white concrete. Real: red-brown brick modernist. | midcentury brick with fins and cornice | https://commons.wikimedia.org/wiki/File:Case_law_south.jpg |
| Mandel School (MSASS) | Was a georgian red brick building with a hip roof. Real: white stone panels, a glass corner, flat roof. | limestone, flat, base | https://commons.wikimedia.org/wiki/File:Mandel_School_of_Applied_Social_Sciences_building.jpg |
| Veale Center | Was red modbrick. Real: tan/buff brick with glass corner towers. | buff, tan tint, base | https://commons.wikimedia.org/wiki/File:VealeCenter.jpg |
| Crawford Hall | Pinkish tint. Real: cream/off-white precast. | cream tint, base | https://commons.wikimedia.org/wiki/File:Crawford_Hall,_Case_Western_Reserve_University,_Cleveland,_OH_(28593889947).jpg |
| Sears Library Building | 7 storeys; photo shows about 6 rows of beige limestone. | 6 storeys, beige tint | https://commons.wikimedia.org/wiki/File:Sears_Building,_Case_Western_Reserve_University,_Cleveland,_OH_(28593865167).jpg |
| Tomlinson Hall | Was georgian brick with a gable and cupola. Archives: Indiana limestone, 3 storeys, flat roof. | limestone, flat, cornice, base | case.edu/its/archives/Buildings/tomhal.htm |
| Mather Memorial Building | Gable roof with a corner tower. Archives: Tudor Gothic, brick and stone, central pinnacled tower, flat built-up roof. | flat, midtower, crenels, quoins (OSM levels = 4 still win) | case.edu/its/archives/Buildings/matmem.htm |
| Guilford House | Red brick, 3 storeys. Archives: 4 storeys, yellow brick veneer. | stone family with yellow tint, 4 storeys | case.edu/its/archives/Buildings/guihou.htm |
| Mather House | Crenels on a pitched roof (never drawn). Photo: steep slate roof with dormers. | dormers and chimneys | https://commons.wikimedia.org/wiki/File:Mather_House,_CWRU.jpg |
| Rockefeller Building | Plain white tint. Real: brown shale brick and stone, 3 storeys plus attic. | brown tint, dormers | https://commons.wikimedia.org/wiki/File:Rockefeller_Building,_Case_Western_Reserve_University,_Cleveland,_OH_(28593867227).jpg , case.edu/its/archives/Buildings/rocphy.htm |
| Bingham Building | Was midcentury. Archives: shale brick with sandstone trim, 3 storeys plus basement. | gothic (brick and stone trim), cornice | case.edu/its/archives/Buildings/binmec.htm |

## Checked, no change needed

| Building | Note | Source |
|---|---|---|
| Harkness Chapel | Ohio sandstone. Eaves 28 ft and apex 54 ft. Ours: 2 x 4.4 m walls plus a 7 m roof. Close. | case.edu/its/archives/Buildings/harcha.htm |
| Clark Hall | 3 storeys, sandstone. Matches. | case.edu/its/archives/Buildings/clahal.htm |
| Morley Chemical Laboratory | 3 storeys, Collegiate Gothic. Matches. | case.edu/its/archives/Buildings/morche.htm |
| Allen Memorial Medical Library | Limestone, Classical Revival. Matches. | https://commons.wikimedia.org/wiki/File:Allen_Memorial_Medical_Library_Exterior.jpg |
| Clarke Tower, Staley, Tubbs Jones, Noyes, Fayette, NRV houses | Storeys match case.edu housing (11, 9, 5, 4-5, 6-7, 4). | case.edu/housing |
| Church of the Covenant | Bell tower already placed at its real spot (TOWER_AT). | https://commons.wikimedia.org/wiki/File:Another_angle_of_Church_of_the_Covenant_(Euclid_Avenue_Presbyterian_Church).jpg |

## Missing buildings

No major CWRU building is missing inside the map bounds.

- ISEB (Susi building) is handled through COMPLETED.
- The Maltz Center and the Samson Pavilion (HEC) are outside the bounds.
- Mayfield Station Apartments are present.
- The Wade Park community building is present as w463523485.
- `building:part` ways are skipped on purpose. They are parts of the CMA, Horsburgh Gym (part of Veale), the VA and the Covenant tower, and the parent footprints already cover them.

## Open items

- **Howe House:** OSM says 10 levels; case.edu says 9 plus a basement. OSM levels win; left as is.
- **Glennan and Olin:** OSM says 10 levels. Unverified.
- **Adelbert tower:** it faces the Case Quad, toward the SW long side of the footprint. Which side the real entrance tower faces was not confirmed from a photo with a known viewpoint.
- **Not compared yet:** Thwing, Strosacker, Nord, Glennan and the SRV towers lack good Commons photos.
