# South campus buildings: what they really look like, and what the game has (as of Dec 2026)

Sources: Google Street View (2026 watermark), Google Earth 3D (flown fall 2023), county 2025/2026 aerials. Nothing seen in person.
Code: `cwru/src/game/landmarks-south2.ts`. `SKINS` maps a building id to a builder; `buildings.ts` calls `buildSouth2` before `buildGeneric`.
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
- **Greek houses on Carlton and Murray Hill** (`greek`): three-storey red brick boxes, flat pale oversailing eave, strip windows under it, gold Greek letters.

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
- Murray Hill Road there is red brick. Mayfield shops get a glass front, awning and name board (`shop`); tints are invented. Houses are generic.

## Still generic or wrong
Carlton Commons, Overlook, parking garages, rapid stations, Hearing and Speech, MacDonald, Emergency Medicine, UH skybridges.
