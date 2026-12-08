# Map audit 2: building appearance south and west of Euclid Ave (facades-south)

Scope: what buildings look like (materials, colours, window rhythm, entrances, signage, trim, distinctive
details) on Mather Quad, Uptown, the North Residential Village, the Bellflower / Village area, the Law and Mandel
schools, the Church of the Covenant, Wade Park / Wade Oval and Severance Hall. Heights and roof shapes belong to
the `massing` agent and are only noted here.

Evidence: 70 reference photos (Wikimedia Commons, plus a few CC BY-NC-ND Flickr shots from one University
Circle photographer, used only as visual reference and not committed), kept in `cwru/shots/facades-south/refs/`
with their URLs in `refs/sources.json` and `refs/flickr-sources.txt`. Game shots come from
`scripts/building-shots.mjs` with `shots/facades-south/spots.json` (36 viewpoints), before in `before/` and after
in `after/`. Contact sheets: `shots/facades-south/contact-*.png` (reference | before | after per row).

## What was wrong, and what changed (biggest first)

1. **Cleveland Museum of Art was a blank white box, its portico buried.** The model sized itself from the lowest
   ground under the footprint (`lo`, about -12.4 m at the wing corners) while the 1916 front stands on ground at
   about -3.5 m, so the "portico" floor sat 6 m underground and only an 9 m sliver of plain white wall showed from
   the lagoon. The whole museum was one marble colour: no Breuer granite bands, no Vinoly wings, and the atrium
   was a dome where the real one is a flat glass grid.
   Evidence: [south front](https://commons.wikimedia.org/wiki/File:Cleveland_Museum_of_Art_-_Cleveland,_OH.jpg),
   [aerial](https://commons.wikimedia.org/wiki/File:Cleveland_Museum_of_Art_aerial.jpg),
   [Breuer entrance](https://commons.wikimedia.org/wiki/File:Cleveland_Museum_of_Art_Breuer_Entrance.jpg),
   [north entrance](https://commons.wikimedia.org/wiki/File:Cleveland_Museum_of_Art_north_entrance.jpg),
   [west wing](https://commons.wikimedia.org/wiki/File:West_Wing_-_Cleveland_Museum_of_Art_(28432028946).jpg),
   [atrium](https://commons.wikimedia.org/wiki/File:Cleveland_Museum_of_Art_atrium_expansion_2012.jpg).
   Changed (`landmarks-south.ts`, `cmaSouth`): the museum is sized from the ground at the south portico. The 1916
   walls are white marble with a plinth, cornice, attic and shallow pilasters. In front of them stands a pedimented
   Ionic portico in antis: six columns, antae, entablature with "THE CLEVELAND MUSEUM OF ART", a shaded back wall
   with three bronze doors, steps down toward the lagoon, and the museum's two hanging banners. The OSM bulge at
   the portico is cut so the facade runs straight. All other walls are light grey with dark granite bands (Breuer
   and the Vinoly wings), plus tall glass slots on the Vinoly wings. A flat gridded glass atrium roof sits on a
   glass clerestory, and Breuer's cantilevered concrete canopy covers the north entrance.

2. **MOCA Cleveland was an 11 m red-brick box.** The real building is a black mirror-steel faceted prism, about
   19 m tall, rising from a hexagonal base to a rectangular roof.
   Evidence: [MOCA 2014](https://commons.wikimedia.org/wiki/File:MOCA_Cleveland_2014.jpg),
   [MOCA from Uptown](https://commons.wikimedia.org/wiki/File:MOCA_Cleveland,_Uptown.jpg).
   Changed (`landmarks-south.ts`, `moca`; new landmark id `moca`): the footprint is lofted to a rectangle at 19 m
   with triangle facets in near-black steel that keeps a faint sky reflection. It has a dark glass lobby, a
   "moCa CLEVELAND" sign and a registered door.

3. **Uptown read as generic glass and brick slabs with no shops.** The real buildings have light grey fibre-cement
   panels with punched windows over a full glass shopfront ground floor on Euclid.
   Evidence: [Euclid at E 115th](https://commons.wikimedia.org/wiki/File:Uptown_Cleveland_Apartments_Euclid_Ave_II.jpg),
   [Uptown apartments](https://commons.wikimedia.org/wiki/File:Cleveland_Uptown_Apartments_University_Circle.jpg),
   [Uptown development](https://commons.wikimedia.org/wiki/File:Uptown_Development,_University_Circle,_Cleveland,_OH_(27833543527).jpg).
   Changed: facts rows for the North, East and South buildings (`concrete` style, near-white panels, dark trim).
   A new `storefront` feature in `buildings-features.ts` adds night-lit glass, mullions, a canopy and tenant signs
   on every wall that faces a named street within about 30 m. Tenants are handed out once each: Barnes & Noble,
   Constantino's Market, Chipotle, The Corner Alley and so on. "Uptown" was added to `NOT_DORM` so the
   "Apartments" buildings keep their own style and do not become dorms.

4. **The Cleveland Museum of Natural History was a generic red-brick slab.** The real museum is low tan brick
   with ribbon windows, plus the tilted dark bronze drum of the Shafran Planetarium and a long glass front with a wavy
   cream roof.
   Evidence: [entry](https://commons.wikimedia.org/wiki/File:Cleveland_Museum_of_Natural_History_-_entry.jpg),
   [exterior, spring 2025](https://commons.wikimedia.org/wiki/File:Exterior_of_the_Cleveland_Museum_of_Natural_History_-_Spring_2025.png).
   Changed (`landmarks-south.ts`, `cmnh`; new id `cmnh`): tan `buff` walls with a granite base, the tilted bronze
   drum on the footprint's round bump, a glass pavilion along the long east diagonal under a wavy cream canopy on
   slim columns, and a name sign.

5. **The Cleveland Botanical Garden was a generic red-brick slab.** The real garden has a tan stone visitor
   building and the faceted glass Eleanor Armstrong Smith Glasshouse.
   Evidence: [garden](https://commons.wikimedia.org/wiki/File:Cleveland_Botanical_Gardens.jpg),
   [east facade](https://commons.wikimedia.org/wiki/File:Cleveland_Botanical_Garden_-_east_facade.jpg).
   Changed (`landmarks-south.ts`, `cbg`; new id `cbg`): the north part is tan stone with arched windows, a
   cornice and the sign "Cleveland Botanical Garden" (the real, singular name). The southern lobe is a glass
   glasshouse with a faceted two-peak roof.

6. **Severance Hall was cream.** The real stone is grey-white Indiana limestone over a pinkish granite base.
   Evidence: [Severance Hall](https://commons.wikimedia.org/wiki/File:Severance_Hall.jpg),
   [front](https://commons.wikimedia.org/wiki/File:Severance_Hall_front,_Cleveland,_Ohio.jpg).
   Changed: `severanceSouth` in `landmarks-south.ts` is the same model in limestone grey-white, with a granite
   base course and a matching sign. `landmarks.ts` now routes to it.

7. **The Cleveland Institute of Music was tan brick.** The real building is white board-formed concrete and
   glass (the 1961 building and Mixon Hall).
   Evidence: [CIM](https://commons.wikimedia.org/wiki/File:Cleveland_Institute_of_Music.JPG),
   [Mixon Hall](https://commons.wikimedia.org/wiki/File:Cleveland_Institute_of_Music_-_Mixon_Hall_exterior.jpg).
   Changed: facts row style `concrete`, white tint, pale trim, granite base.

8. **Haydn Hall had no tower.** Its main feature is a tall central brick entrance tower with a pinnacled stone
   top. Evidence: [Haydn Hall](https://commons.wikimedia.org/wiki/File:Haydn_Hall.jpg).
   Changed: `midtower` added to its facts row.

9. **Dively was a mid-century slab.** It is red-brick Georgian revival with white trim.
   Evidence: [Flickr 40366485903](https://www.flickr.com/photos/97578613@N08/40366485903).
   Changed: style `georgian`, with chimneys.

10. **The Church of the Covenant was bright yellow sandstone.** The real church is pale grey-beige limestone.
    Evidence: [Church at Case](https://commons.wikimedia.org/wiki/File:Church_at_case.jpg),
    [another angle](https://commons.wikimedia.org/wiki/File:Another_angle_of_Church_of_the_Covenant_(Euclid_Avenue_Presbyterian_Church).jpg).
    Changed: a cooler tint and lighter trim on the `stone` family. The `limestone` family was tried and rejected
    because its office-style windows lost the pointed Gothic openings.

Checked and left as they are: KSL, Tinkham Veale, Thwing, Mather House, Mather Dance Center, Harkness Chapel,
Clark, Guilford, Mather Memorial, Linsalata, Bellflower, Glidden, Mandel and the NRV houses. Last round's facts
rows already match the photos closely enough at game scale: Gothic red brick with limestone dressings, sandstone,
Georgian brick and mid-century NRV brick.

## Shared files edited

- `scripts/build-campus.mjs`: three entries appended to the `LANDMARKS` list (`moca`, `cmnh`, `cbg`) and the same
  three ids appended to the end of `LM_IDS`, so existing indices do not move.
- `scripts/campus-buildings.mjs`: rows for Haydn, Covenant, Dively and CIM; new rows for the three Uptown
  buildings; `storefront` appended to `FEATURES`; `Uptown` added to `NOT_DORM`.
- `src/game/contracts.ts`: `LandmarkId` gains `moca`, `cmnh` and `cbg`; `BuildingFeature` gains `storefront`.
- `src/game/landmarks.ts`: registration only. There is an import, `HERO` gains three ids, and the switch cases
  for `severance` and `cma` now point to the new builders. The old `severance()` and `cma()` stay in the file
  but are no longer called; delete them once this branch is merged.
- `src/game/buildings-features.ts`: one new function, `storefronts`, plus its one-line call.
- New file: `src/game/landmarks-south.ts`. `src/game/data/campus.ts` was regenerated.

Side effects for `massing`: a facts row sets the storey height by style, so new or changed styles move heights
slightly (CIM about 11.4 to 13.2 m, Uptown North and East about 12 to 13.2 m, Uptown South 23 to 25.2 m, Dively
about 11.2 to 10.6 m). The CMA is now sized from the portico ground, not the lowest corner. MOCA is modelled at
19 m, not OSM's 11 m.

## What remains (ranked)

1. **Church of the Covenant colour.** The `stone` texture's base colour is yellow (196, 176, 140), so a tint can
   only push it to tan. A grey Gothic stone variant (a new texture in a new file, plus a material key) would
   finish it, along with the west-front rose window. That needs `graphics` to accept a new facade kind.
2. **Uptown ground floor.** The real buildings have a recessed arcade on round columns along Euclid, and curved
   corners at E 115th. Our storefronts sit flush. Short edges on curved walls (under 8 m) get no storefront.
3. **CMA details.** There is no lagoon terrace balustrade, the banner text is small, and the roof is dark grey
   where the real one is light. The Vinoly wings' long glass walls on the north and west are only suggested by
   glass slots.
4. **Botanical glasshouse shape.** The real glasshouse is an asymmetric cluster of crystalline prisms (Madagascar
   and Costa Rica biomes), and ours is one two-peak tent. The visitor building is also too tall: 15 m where the
   real one is two storeys. That belongs to `massing`.
5. **CMNH.** The 2024 pavilion's roof is only approximated. The real planetarium drum is a darker, glossier
   metal and leans more.
6. **Gund Hall (Law).** The real building has orange-red brick and green copper pitched roofs. Ours is a
   mid-century slab with fins. The roof shape belongs to `massing`.
7. **Linsalata Alumni Center.** It needs a white-columned portico, which would be a new `portico` feature.
8. **Uptown tenants.** The real tenant order along the block is not verified. The names are real Uptown
   businesses, but their placement is approximate.
9. **NRV, Clarke Tower, Thwing, Guilford, Clark and Mather Memorial.** No usable CC exterior photos were found;
   the case.edu housing photos are interiors. These were left as last round set them.
