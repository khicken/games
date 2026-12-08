# Graphics audit 2: rendering quality vs. photos

What we checked: fixed cameras on the Case Quad, Mather Quad, Uptown, Wade Lagoon, Euclid, NRV, SRV and a lawn
close-up. Each was shot at noon, golden hour, overcast, rain and night, on 21 June, at the high preset, with
`node scripts/gfx-shots.mjs <base> <out> <tag> [spots] [lights] [quality]`. We put the shots beside Wikimedia
Commons photos of the same places. Pixel colours were sampled from the PNGs to compare like for like.

Shots (gitignored) are in `shots/graphics/`:
- `before0/jun-*.png`: the original code.
- `after/after-*.png`: this branch.
- `refs/*.jpg`: the reference photos.
- `compare-sheet.jpg`: three columns per row, before, after and reference.
- `after-grid-sheet.jpg` and `after-night-sheet.jpg`.

No usable Commons photos of NRV or SRV were found. For those areas we compared material colour against the
Mather and Uptown brick photos instead.

## Reference photos (Wikimedia Commons)

| Place | URL |
|---|---|
| Case Quad, Strosacker | https://commons.wikimedia.org/wiki/File:Strosacker_Auditorium,_Case_Western_Reserve_University,_Cleveland,_OH_(28593864547).jpg |
| Case Quad, Crawford | https://commons.wikimedia.org/wiki/File:Crawford_Hall,_Case_Western_Reserve_University,_Cleveland,_OH_(28593889947).jpg |
| Case Quad, Michelson-Morley lawn | https://commons.wikimedia.org/wiki/File:Monument_to_Michelson_%26_Morley,_Case_Western.jpg |
| Case Quad, sky | https://commons.wikimedia.org/wiki/File:Case_Western_University_sky.jpg |
| Mather Quad, Haydn | https://commons.wikimedia.org/wiki/File:Haydn_Hall.jpg |
| Mather Quad, Mather House | https://commons.wikimedia.org/wiki/File:Mather_House,_CWRU.jpg |
| Wade Lagoon, CMA south lawn | https://commons.wikimedia.org/wiki/File:Cleveland_Museum_of_Art_-_south_lawn_with_lagoon.jpg |
| Wade Lagoon | https://commons.wikimedia.org/wiki/File:Wade_Lagoon_(22547778882).jpg |
| Wade Lagoon from the CMA steps | https://commons.wikimedia.org/wiki/File:Wade_Park_Lagoon_from_the_steps_of_the_CMA_(28050855875).jpg |
| Wade Lagoon from Euclid | https://commons.wikimedia.org/wiki/File:Wade_Lagoon_from_Euclid.jpg |
| Euclid Avenue | https://commons.wikimedia.org/wiki/File:Euclid_Avenue,_University_Circle,_Cleveland,_OH_(27833544707).jpg |
| Euclid, HealthLine in rain | https://commons.wikimedia.org/wiki/File:HealthLine_1.jpg |
| Uptown | https://commons.wikimedia.org/wiki/File:Uptown_Cleveland_(14943241326).jpg |
| Uptown apartments | https://commons.wikimedia.org/wiki/File:Uptown_Cleveland_Apartments_Euclid_Ave_II.jpg , https://commons.wikimedia.org/wiki/File:Cleveland_Uptown_Apartments_University_Circle.jpg |
| Amasa Stone Chapel from Wade Park | https://commons.wikimedia.org/wiki/File:Amasa_Stone_Chapel_from_Wade_Park.jpg |

## What was wrong, and what changed

Problems are ranked by how much each made the game look fake.

1. **Roads were black or navy.**
   - Evidence: the original asphalt rendered at RGB (38,46,70) in December and (81,86,105) in June, which reads as blue-black. In the Euclid and Uptown photos, dry asphalt is a light warm grey, about (125-140, 125-135, 120-130).
   - Fix: a new `asphaltTexture` in `textures.ts`. It has a lighter, neutral base, bleached wear, aggregate speckle and tar cracks.
   - The cycleway tint in `world-paths.ts` changed from `0xb08a80` to `0xd2bcb2`. It multiplied the asphalt map down to near-black.
   - Result: sunlit roads now render at about (115-138, 113-134, 117-135).

2. **Lawns were neon.**
   - Evidence: sunlit lawn rendered at (115,167,66). Lawns in the Quad and Mather photos sit at about (85-110, 88-130, 52-60): more olive, less saturated.
   - Fix: a new `grassTexture` with an olive base, dry and lush patches, clover and straw speckle. The summer season tint in `world-ground.ts` was neutralised.
   - Result: sunlit lawn is now about (100-116, 134-145, 61-70).
   - Shaded grass under trees was very dark and teal, at (14,47,29). `shadeGr` was lightened, and the hemisphere fill now leans more to the horizon colour (`render-sky.ts`). The sky term is also a little stronger at high sun.

3. **Grass blades were cartoon spikes.**
   - Evidence: the instanced tufts were knee-high, while the Quad and Mather lawns are mown.
   - Fix: blades in `world-grass.ts` are now mown size (7-13 cm), with gentler sway and darker roots blending to olive tips.

4. **There was no ambient occlusion.**
   - Evidence: buildings, trees and lamp posts floated on the lawn, with no contact darkening at the base.
   - Fix: a new half-resolution depth-only SSAO in `render-post.ts`. It uses a golden-angle spiral with a range check and a depth-aware blur, and is applied in HDR before tone mapping. Bright pixels are spared.
   - Gating: off on low, 8 taps on medium, 12 on high, 16 on ultra. It is weaker in rain (`QUALITY.ao`).
   - `render-post.ts` is now a small custom pipeline (scene to MSAA HDR target with a depth texture, then AO, bloom and grade) instead of EffectComposer. Bloom is composited in the grade pass, so the resolved MSAA target is never drawn into again.

5. **Windows were painted on, with no reflection.**
   - Evidence: in the Uptown and Crawford photos, glass is dark and mirror-like, with a bright sky streak at grazing angles. In the game it was the same matte as the wall.
   - Fix: `buildings-tex.ts` now draws a half-resolution spec map alongside each facade: R is the glass mask, G is roughness. Masonry is 0.86-0.95, modern panels 0.55, glass curtain wall 0.4, and panes near-mirror.
   - The facade shader in `buildings-kit.ts` reads it with the same grade-band UV fix as the colour map. It darkens glass diffuse and boosts its environment specular, so windows pick up the sky, most visibly at golden hour.

6. **Wade Lagoon reflected only the sky.**
   - Evidence: every lagoon photo shows the trees and the CMA mirrored in near-still water. Ours was a flat teal gradient.
   - Fix: `world-water.ts` adds a planar mirror. It uses an oblique-clipped reflected camera rendered at half resolution into a HalfFloat target from the water mesh's `onBeforeRender`. It replaces the sky-only IBL radiance, so the scene's Fresnel still applies. Ripples shift the lookup.
   - Gating:
     - only on high and ultra (`QUALITY.reflect` sets `ENV.reflect`);
     - only for a lake that is inside the camera frustum and within 150 m;
     - not when frozen;
     - grass and props are left out of the mirror.

7. **The grade was oversaturated, with blue shadows.**
   - Fix: saturation 1.16 to about 1.03, a neutral shadow tint instead of blue, a slightly gentler contrast, and vignette 0.2 to 0.16 (`render.ts`).

8. **Ground texture filtering.** Ground splat textures now use 8x anisotropy instead of 4x (`world-ground.ts`), the same as the other ground maps.

Night was checked after every change (`after-night-sheet.jpg`). Lamp pools and window glow are unchanged from e81ac67 and nothing blows out. Rain already had wet specular on paths, and it still reads (`after-*-rain.png`).

## Performance (high preset, 1280x720)

Draw calls are counted over the whole frame: scene, shadow, AO, mirror and post.

| View | Before | After |
|---|---|---|
| Case Quad | 367 | 362-369 |
| Uptown | 183 | 184-191 |
| Wade Lagoon (mirror on) | 206 | 306-321 |
| Lawn close-up | 262 | 273 |

The busiest view stays under 400. fps is capped at 60 by vsync, and it was noisy here because other agents shared the GPU:
- medium (quad, uptown, lagoon): 60-61 fps;
- low (noon and night): 60-61 fps, with no page errors;
- high: 59-61 on quiet runs, lagoon 39-59. The mirror doubles the triangles there (about 8.7 M).

## What remains (ranked)

1. **Trees look stylised.** Round blob canopies and hard cone conifers are the single biggest "game" tell in every view. Real Quad and Wade Park trees have broken, see-through crowns. This belongs to the trees owner: alpha-cut leaf cards or an impostor pass.
2. **Facade relief.** Brick and stone are still flat colour. Window reveals and mullions have no depth, so walls read as wallpaper at grazing angles. Next steps: a tangent-space normal map from the same facade canvas (mortar lines, reveal edges) and parallax for window recesses.
3. **The mirror's cost on high.** Possible fixes: a cheaper reflection scene (a lower tree LOD and no far horizon in the mirror), or updating it every other frame.
4. **Tiling repetition** on large lawns. A third macro-noise octave or stochastic texture sampling for grass and asphalt would help.
5. **Sky.** The zenith could be a deeper blue at noon, and clouds are sparse flat sprites. Real Cleveland summer skies have cumulus fields.
6. **Shadow softness.** The PCF shadows are sharp-edged. PCSS or VSM on ultra would read better under tree canopies.
7. **Paths in shade.** Cycleways in tree shade still read dark (about 67,60,63).
