# Map audit 3: trees and walls

Goal: remove the two biggest visual giveaways, sphere-blob trees and flat walls, without spending more of the budget.

## What was wrong

- **Winter trees** (what players see in December) were five or so thick sticks with a pink haze, and conifers were mint-green stacked cones. Photos show dense fine twigs on forking limbs: [campus at dusk](https://commons.wikimedia.org/wiki/File:Case_Western_University_sky.jpg), [bare tree at the Church of the Covenant](https://commons.wikimedia.org/wiki/File:Another_angle_of_Church_of_the_Covenant_(Euclid_Avenue_Presbyterian_Church).jpg), [Kelvin Smith Library in snow](https://commons.wikimedia.org/wiki/File:Kelvin_Smith_Library.jpg).
- **Leafy crowns** were smooth spheres with no gaps. Real ones are ragged and see-through at the edge: [honeylocust at the law school](https://commons.wikimedia.org/wiki/File:Case_law_south.jpg), [Wade Lagoon](https://commons.wikimedia.org/wiki/File:Wade_Lagoon_from_Euclid.jpg).
- **Trees cost 1.9 M triangles** on the Case Quad, a third of the frame.
- **Brick** was drawn about three times too large with bright joints; **sandstone** was saturated yellow with black joints; windows were painted on with no depth. Compare [Mather House](https://commons.wikimedia.org/wiki/File:Mather_House,_CWRU.jpg).
- **Church of the Covenant** used the yellow sandstone family. It is [pale grey limestone](https://commons.wikimedia.org/wiki/File:Euclid_Avenue_Presbyterian_Church.jpg).

## What changed

- `world-trees.ts`, `world-trees-tex.ts` (new): each variant is grown by space colonization inside its species' crown (maple round, oak broad, elm vase, honeylocust umbrella, ginkgo column, low ornamentals). Limbs are tapered tubes; the ends are cards cut from one canvas atlas: bare twig sprays in winter, leaf clusters otherwise. Spruces are whorls of drooping boughs, pines are needle tufts. Normals point out from the crown; light comes through leaves; twigs seen against the sun go dark.
- Within 110 m (high) trees are real cards; past that, every tree is a 4-triangle impostor, one draw call for the campus, drawn from the same cards.
- `buildings-tex.ts`, `buildings-kit.ts`: the spec map's spare blue channel now holds depth. Near the camera the shader marches into it, so frames and glass sit back in the wall and trim stands out, with a sun shadow on the reveal. Courses come from two shared tiles at real size (21 x 6.8 cm brick, 40 cm ashlar), with per-brick colour, mortar and relief; plus rain streaks, dirt near the ground and broad tone drift.
- New `greystone` family for the Church of the Covenant.

## Numbers (high quality, same camera)

| View | Season | Draw calls | Tree triangles | Total triangles |
|---|---|---|---|---|
| Case Quad | winter | 373 -> 368 | 1,921,556 -> 308,992 | 6.10 M -> 4.49 M |
| Case Quad | summer | 374 -> 374 | 1,851,928 -> 247,560 | 6.03 M -> 4.44 M |
| Case Quad | fall | 381 -> 380 | 1,851,928 -> 247,560 | 6.04 M -> 4.45 M |
| Uptown | winter | 210 -> 189 | 1,544,560 -> 153,920 | 5.67 M -> 4.28 M |
| Wade Lagoon | winter | 334 -> 303 | 4,049,984 -> 513,342 | 10.02 M -> 6.47 M |

Calls drift by about 10 between runs with people and cars in view. Texture memory (estimated from sizes, not measured): about 13 MB added (tree atlas, impostors, two wall tiles), about 27 MB saved by halving the night-window maps. Facade pixels near the camera cost more texture reads than before; GPU time was not measured.

## What remains, worst first

1. The Church of the Covenant is the right colour but still a generic block: no rose window, buttresses or nave front.
2. Bare trees reflect in Wade Lagoon as solid shapes, because the reflection target has no multisampling.
3. Sandstone buildings share one window pattern; real ones (Clark, Guilford, Adelbert) differ.
4. Window edges can look slightly serrated at very shallow angles (the relief map is about 6 cm per texel).
5. The impostor switch is a hard swap at 110 m.
