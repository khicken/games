# CWRU Simulator: textures and colours

## What works

- Shared shader first: `buildings-kit.ts` (`FACADE_MAP`, `patchSnow`) and `world-ground.ts` change every building and lawn at once; no new textures or draw calls.
- Cap pale albedo (above 0.28, only 45% of the extra counts). Severance, Allen, Kelvin Smith and Crawford stopped reading as white plastic.
- Hold brick's green at 0.27 and blue at 0.18 of its red (linear). Tints multiplied into pure red on Thwing and Haydn.
- A 45% grey veil in the sky's reflection map, because the bare dome has no trees, walls or ground. Shaded asphalt went from red/blue 0.70 to 0.92.
- Block-to-block shade in `ashlarTex` (0.84 to 1.04) with darker joints. It did more than extra resolution.
- Grass blades keep the lawn's normal on both sides. Flipped back faces were half the dark "weeds".

## What failed

- Judging colour in sun only: the navy roads and blue roofs showed only in shade. Shoot sun, shade, overcast and night.
- First dormant lawn (red x1.4): still spring green under cloud and in shade. It took x1.7 with more blue (less saturation).
- Capping walls but not signs: carved names became bright boxes. `bld-signs` now takes the same treatment by day.

## Sources (seen December 2026)

- Kelvin Smith Library, late autumn: grey-beige stone, olive-tan lawn. https://commons.wikimedia.org/wiki/File:Kelvin_Smith_Library_Case_Western_Reserve_University.jpg
- Adelbert Hall: tan and brown stone, each block its own shade. https://commons.wikimedia.org/wiki/File:Adelbert_Hall.jpg
- Little Italy: dark red and brown brick, yellow and white clapboard. Commons, "Fairview Avenue" and "Murray Hill Road, Little Italy, Cleveland" sets.

## Where each colour lives

| Surface | Place |
|---|---|
| Lawn and grass by date | `season.ts` `seasonAt()` (`lawn`, `blade`); worn patches in `world-ground.ts` |
| Roads, sidewalks, brick streets | `textures.ts`; stains in `wetPatch` (`world-paths.ts`) |
| Brick and stone courses, mortar | `MASONRY` in `buildings-kit.ts`, `wallDetail` in `buildings-tex.ts` |
| Wall, roof and ledge dirt | `FACADE_MAP` (window walls), `BARE_WEATHER` (everything else) |
| House siding and roofs | `TINTS.house`, `HOUSE_ROOFS` in `buildings.ts` |
| Pond | `world-water.ts` |

## Checking it

`node scripts/light-shots.mjs URL shots/mat TAG SPOTS 12.5`. Spots: `d:kelvin@16` stands 16 m out from a door;
`p:x/z/heading/down` stands anywhere. "r/b" is red over blue: under 0.8 by day means shade has gone blue again.

## Still wrong or unsure

- The carved-name panels glow faintly at night (one glow for the whole sign atlas).
- Sidewalk joints follow the map grid, not the direction of the walk.
- Bingham's orange brick and the Hessler Road brick colour were not checked against a photo.
