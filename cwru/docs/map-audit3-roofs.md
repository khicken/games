# Map audit 3: roofs and building shapes

Round 3, branch `cwru3-roofs`. Contact sheet (gitignored): `cwru/shots/roofs/contact.png`, rows of before / after / reference.

## What was wrong, and what changed

| Building | What was wrong | Evidence | What changed |
|---|---|---|---|
| Every pitched roof on an L, T, H or bent footprint (Village, Covenant, Harkness, Clark, Guilford, houses) | Drawn as a mansard: a sloped rim round a flat top | [Village photo](https://case.edu/housing/facilities/upperclass-buildings/village-115-complex); 2019 USGS LiDAR | `wings()` in `buildings-shape.ts` splits the footprint into rectangles. Each gets its own ridge at one common slope, and they run into each other. Falls back to the mansard if the rectangles cover under 78 %. |
| Village at 115 | Shallow roof, eave 2.5 m too high, white box dormers | Same photo; LiDAR profile: ridge 19-21 m, about 45 degrees | Eave 12.5 m with the gable on top (`roofFixes` in `campus-lidar.mjs`), stone coping on the gable ends, copper shed dormers |
| All gable ends | Window rows stretched into the triangle | Seen in game at Bellflower Rd | Plain masonry and one small attic window |
| Glennan | An invented penthouse in the middle hid the measured stepped top | [Flickr 9348228786](https://www.flickr.com/photos/david44149/9348228786/); LiDAR | Penthouse removed, two tall masts where LiDAR has them. The 38 m blocks along the White side were already in the data. |
| Bingham | Gothic stone bands and a deep cornice | Same Flickr photo, right edge | Red brick, wide white multi-pane windows on every bay and floor, no cornice |
| Howe, Staley, Tippit, Alumni, Michelson, Kusch, Glaser | Upper-floor facade ran down to the ground | [Howe House](https://case.edu/housing/facilities/second-year-buildings/howe-house) | Buff block ground floor between pale piers, windows set high |
| Fayette, Noyes | Flat dark porch; invented glass towers at both ends | cleveland.com photos (Litt, "Beautiful new dorms at CWRU"), [Noyes House](https://case.edu/housing/facilities/second-year-buildings/noyes-house) | Timber-lined wedge canopy at the door, glass towers removed |
| Noyes, south-west end | Five storeys of brick | Same Noyes rendering | Split off as a two-storey glass commons under a dark folded roof with a timber soffit |
| think[box] | A dark glass tower at each end | Image search "cwru sears thinkbox richey mixon building"; LiDAR (bridge top 8 m up) | One blue-green glass stair tower on the Veale side, grey metal block and roof box beside it, white truss bridge to Veale, wall piers with finials |
| Mather Memorial | Its entrance tower stood against Harkness Chapel, in front of the chapel door | Seen in game | The tower moves to the other side when a neighbour is in the way |

## The floating white boxes with pyramid caps

Not floating. They are Rockefeller's roof dormers, seen with the test camera parked inside the building. Walls and roof are one-sided, so from inside only the dormers show. That screenshot spot, (10, 30), is inside Rockefeller. The "door standing by itself" in the west-facing quad shot has the same cause. Players collide with the walls, so they do not see either.

## Checked and left alone

Glidden, Interfaith and Overlook were suspected of needing pitched roofs. The 2019 LiDAR says they are flat (Glidden apart from small pieces at its ends), so they stay flat.

## What remains, worst first

1. **Noyes commons outline is a guess.** The rendering shows the pavilion; which corner of the OSM footprint it fills is inferred. It is post-2019, so there is no LiDAR.
2. **Fayette and Noyes canopies** stand at the door the game picked, which may not be the real main door.
3. **Mather Memorial's tower side** is picked to clear Harkness, not from a photo.
4. **Thwing** has one large hip over the whole block; the real roofs are several pieces.
5. **Covenant** still has no pointed nave window, buttresses or aisle roofs.
6. **think[box]** lacks its vertical banners, "Sears think[box]" sign and two-storey plain base. Its wall texture is speckled (texture file, another owner).
7. **Bingham's top storey** stands on the parapet of the main block, so a plain band shows under its windows.
8. **Village bay stacks** are flat panels with dark rectangles; the real ones are bays of small panes at the wing corners.
9. **Severance's west wall** is nearly blank.
10. **Wing roofs are drawn on measured or default heights**; small side wings may be taller than the real ones. Bays narrower than 4.5 m get a flat cap.
