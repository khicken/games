# CWRU Simulator: swimming, start point, club fair, people, E to interact, jab

Updated 2026-12-12. Code: `cwru/src/game/{player-swim,world-water,club-list,club-fair,club-props,interact,people-lines,person-card,life-dialogue,life-npcs,life-quests,life}.ts`, `interiors/{pool,natatorium}.ts`, wiring in `game.ts`. Test: `scripts/swim-test.mjs` (32 checks, 2 players).

## What works
- **Swimming = one depth test:** `world.swimAt(x,z,y,out)` gives water level and the real bed (`groundAt`, not the clamped `heightAt`). Wade below 1.2 m (speed x0.45 at 1 m), swim past it, stand when under 1.05 m. swim-test: wade 0.90 m/s, swim 1.05, Shift 2.10, floats at level - 1.05 m.
- **Feet find the real lake bed:** `heightAt` holds everyone 0.3 m under the surface over water areas; `footFloor` in player.ts drops to the bed when the floor is that clamp.
- **Wake in the water shader:** 4 swimmers' rings + V wake as uniforms (uWake), nothing per frame on the CPU; low quality skips it (same mechanics). Indoor pools use the same shader (`water.poolMaterial()`: blue, see-through, no ice or mirror), one plane per `b.water` rect added in interiors.ts.
- **Hint bar in the water:** HudState.swim; swimming shows Shift Crawl (until used) and Space Climb out only while `player.swim.canClimb()`; wading hides Run and Jump.
- **Breaststroke angle:** measure hips->head bone in the page (skeleton.bones[0], [3]); HX -1.27 gives 21-28 deg. A screenshot from behind a turning swimmer looked upright and fooled me once.
- **Bike into deep water:** the ride substep stops at 0.45 m depth, throws you off forward into the water, the bike lies at the edge (swim-test: bike 0.25 m wet, 1 m back).
- **Car into deep water:** life-cars already stops wheels at water; when that stop is over 3 m/s forward and 2.5 m past the bumper is over 0.45 m deep, the driver gets out and `player.throwIn` sends them on into it (swim-test: car dry at the bank, driver wading 0.43 m).
- **Remote swimmers:** anim "swim"/"tread" appended to ANIMS is all the sync needed; wet look is local per avatar (swapped material for 30 s), so remotes get it too.
- **Indoor pool:** an interior registers `b.water` rects; interiors.ts answers `swimAt` for them. Veale has Donnell Pool in a 30 m hall behind the fieldhouse. A new pool is `pit()` + `lanes()` + `backFlags()` from pool.ts (natatorium.ts is about 130 lines).
- **Diving:** Space with deep water (over 1.8 m) 1.2 m ahead, its surface 0.25 to 6 m below the feet and nothing to stand on there: a jump x1.08 with at least 2.6 m/s forward, little air control, anim "dive" (arms up, tips head first over 0.85 s), and the entry keeps 70% of the fall speed. swim-test: off the 3 m board, peak 0.9 m over it, in 2.2 m past the tip, down to 2.4 m under the surface, back up and treading. The hint bar shows Space Dive there (`player.swim.canDive()`).
- **Room bottom:** interiors.ts sends you back to the door below local y -2; now below the deepest pool bed - 1 (the dive went 3.7 m down and got reset).
- **A building drawn by another's model must draw its own walls once it has a door.** building-audit failed the Natatorium ("11 of 12 wall spots don't reach the ground"): its builder was `() => {}` (Veale's model drew the wing), so its only triangles were the door, 5 m outside its OSM box. Fix: `vealePool()` in landmarks-quad-veale.ts draws the POOL block under the natatorium's id; its outline is the wing (build-campus.mjs `OUTLINE_FIX`), so the door is on its own wall.
- **Rebuilding campus.ts:** copy the gitignored `scripts/.cache` from a clone, not the network: a fresh Overpass or footprint download changes trees, streets and walks. With op-bd882a67c73a1d07.json (4674 elements, from r4-details), naip-rgb and the 2023 footprints from r4-place, the build matched the committed data exactly.
- **Pool floor crack:** interior-audit's void rays found a 4 mm crack where pit()'s flat floor met the slope; the flat parts now run 6 cm under the slope.
- **A crowd for one draw call:** pose a real avatar, bake its skinned vertices into one mesh, and show the live avatar only within 8 m (its baked twin's indices fold to one point). 24 booths and 40 students are four meshes; views of the fair are 229 to 344 draws.
- **One merged vertex-colored mesh plus one sign sheet** for all tents, tables, props and signs. Adding a club is one line in `club-list.ts`.
- **E as one scored pick:** every system offers (what, where), distance x angle x bias, lowest wins. No system reads `input.interact`.
- **Moving the start point:** change the spawn line in `build-campus.mjs`, then everything that used `world.data.spawn` for "Case Quad" (Dash pad, racks' keep-out, Spartie, quests' order).
- **Jab:** legs from walking or running, only the upper body punches, 85% speed (act-test measures it).

## What failed
- Only Wade Lagoon is deep enough to swim (max 1.6 m). Fine Arts Garden pool, reflecting pools, Doan Brook (0.38 m) and all 13 prop fountains are wading only; that is real.
- Fountain colliders were one solid cylinder: nobody could step in. Now 4 rim walls + floor at +0.12 m.
- Indoor pool water as tinted glass: no ripples. Replaced by the water shader.
- Five separate club tables plus five full avatars cost about 35 draws; that way 24 booths would not fit under 400.
- Fair centred at x -118: it sat on the field's floodlight at (-136,-454) and off the painted lines. The marked field's middle is (-104,-447); lay things out from that.
- Racks snap to the flattest spot: with the spawn gone from Case Quad one moved to the middle of the lawn (0,12). `life-racks.ts` now keeps 14 m off both.
- Jab as a full-body planted pose: it slid. B and K keys for riding: nobody guessed them.

## Start point and club fair
- Players arrive at (-104,-434) on **Freiberger Field**, yaw 0 (north: the fair, then Tink), spread 13 x 5 m; Priya is 5 m ahead. North side of the field at 1 PM in winter is past KSL's shadow (edge about z -437).
- CWRU really holds its fall **Student Activities Fair** on Freiberger Field, Tink as the rain plan (Aug 23, 2026): case.edu/orientation 2026 Discover Week schedule (PDF); case.edu/news/meet-individuals-behind-cwrus-student-organizations (Aug 21, 2026). The banner says so.
- Rows at z -447 (facing players), -452.6 (facing Tink), -464.8 (facing the 9 m aisle), x -121 to -87, 8 m down the middle. Room for a fourth row: none to the north (walk at about z -474); put it east or west.
- Save ids are `club:<id>`; the first six names never change. Quest order is near to far from the field; new quest `fair` ("Join a club") is second.
- The Spartan Dash still starts on Case Quad (0,12).

Clubs, all current in 2026 and none on CWRU's inactive list (case.edu/studentlife/services/campusgroups/inactive-student-groups; Boxing Club is, so it is out):
| Clubs | Source |
|---|---|
| Motorsports (Baja win), Dhamakapella (eight releases), Big Games (Humans vs. Zombies), Crew (Dad Vail bronze, 20 h a week), Club Swim, Footlighters, Players' Theatre Group, African Student Association, Undergraduate Research Society, STUDIO300 | case.edu/news article above (Aug 21, 2026) |
| Rocket Team, CWRUbotix, HackCWRU, cyberCWRU, Steel Bridge, Amateur Radio W8EDU, Society of Women Engineers | case.edu/engineering/student-life/student-groups |
| Food Recovery Network | case.edu/sustainability clubs page |
| The Observer (since 1969), Mahjong Club (Dec 4, 2026 story) | observer.case.edu |
| Film Society, Hacker Society, Salsa Club, A Cappella | in the game already, or found by search (medium) |

## How the rest works
- **Calling a ride:** hold E (pad: hold X, touch: Ride button) outdoors with nothing in front; pick bike or skateboard, let go.
- **Names only over heads.** Look at someone and one card opens: name + what they are really doing. Talk adds their favorite spot.
- Walkers pick a destination that makes sense for the hour, within about 600 m, and the card says so (`goingTo`).

## Facts used in what people say
High = official page read or returned by search; medium = one secondary source.

| Fact | Source | Confidence |
|---|---|---|
| Cramelot Cafe in KSL; Dunkin', Choolaah, Med23, PK@CWRU in Tink; Einstein Bros. Bagels in Nord; Jolly Scholar | case.edu/dining/where-to-eat/on-campus-locations | high |
| KSL open 24/7 to CWRU in fall and spring terms; quiet rooms on floor 3, reservable | case.edu/library (hours, spaces/reserve-room) | high |
| think[box]: seven floors, free, open to the public | case.edu/thinkbox, case.edu/news (community floor) | high |
| Film Society, Strosacker, sci-fi marathon every January, about 36 hours (51st: Jan 16-18, 2026) | films.case.edu/sfmarathon51 | high |
| Hudson Relays: 26 miles, since 1910, four wins = dinner with the president; winners carved on the rock by Adelbert; next Apr 17, 2027 | case.edu/studentlife/.../hudson-relays | high |
| Amasa Stone Chapel: angels on three sides of the tower, gargoyle on the west; the "insult to Case" story is a myth | case.edu/news/truth-behind-myth-why-does-gargoyle-sit-atop-amasa-stone-chapel | high |
| Elephant Stairs (Murray Hill to Carlton Rd, 1968) | case.edu/news/did-you-guess-it-elephant-stairs-actually-were-built | high |
| Michelson-Morley fountain, "lipstick"; experiment July 1887 | en.wikipedia.org/wiki/Michelson-Morley_Memorial_Fountain, case.edu/ech | high |
| Church of the Covenant carillon, 47 bells, summer Friday 12:15 concerts | case.edu/think/spring2018/campus-soundtrack.html | high |
| $15 orchestra student tickets; weekly free-ticket drawing for CWRU students | clevelandorchestra.com student tickets; case.edu/studentlife/services/orchestra-tickets | high |
| Wade Oval Wednesdays, free, summer | universitycircle.org/wow | high |
| Mather Quad sundial (site since 1906), Spitball, the Searcher on Tomlinson | case.edu myths, mysteries and curiosities page | high |
| Merging fountain, Spirit Wall, Freiberger Field, Greenie shuttle, Wade Commons packages, "crew" | case.edu/news/learn-lingo-reference-guide-cwru | high |
| Baja SAE team won overall at New York, 2026 | case.edu/news/cwru-motorsports-wins-first-place-overall-baja-sae-new-york | high |
| Susi building (was ISEB) opened October 2026 | case.edu/iseb | high |
| Corbo's cassata, Little Italy; Mitchell's at 11444 Uptown Ave | clevelandmagazine.com; universitycircle.org | medium |

## Removed because wrong or unsure
Yost Hall (torn down for ISEB), "KSL Starbucks", Melt at Tink, SAGES, "Spartan Racing" (the team is CWRU Motorsports), ballroom club, swans at Wade Lagoon, HealthLine "free with ID" (it is a fee-funded pass), "Adelbert is the oldest building".
First-years live on the north side, second-years on the south (case.edu/housing first-year buildings).

## Guesses
Goose and squirrel jokes, "Strosacker is cold", which hours people go where. Booth colors, props and what students say (the facts in them are sourced). The fair never closes; the real one is one afternoon.

## Swimming facts
- Wade Lagoon (area 0) level -12.4, box x -297..-200, z -323..-141; banks slope about 0.2 m per m (no wall), so you walk in and out anywhere. Fountain of Waters stands in the Fine Arts Garden pool (level -7.5, max 0.77 m).
- Veale Natatorium (w1389656150): the pool wing is 42.8 x 23.9 m from the gym's wall to the glass strip on the SE (Cuyahoga County 2025 spring orthophoto, checked 2026-12-12; the Veale model's LiDAR massing gives the same ring); OSM's box was 34 x 21 m inside it. Path 385 (steps) runs 1.5 m outside the NW wall, past the door. 8 lanes, 40 yards, over 7 ft deep, 1 m and 3 m Duraflex boards, 500 seats (athletics.case.edu/facilities/veale-natatorium/11, 2026-12-11). No metric length found. Patrons enter Veale's main entrance; the All-American Hallway runs between the Horsburgh Gym and natatorium entrances (athletics.case.edu facilities-admission-policies and facilities-allamerhall pages, 2026-12-11).
- Built (natatorium.ts, plan by id in plans.ts): hall 42.2 x 23.4 x 12 m, door at local (0,0); pool x -19.5..17.08 (40 yd), z 4..21.04 (8 x 7 ft lanes), 7.2 ft to x 2.1, slope to 12.5 ft at x 6.1; 3 m board at z 6.2, 1 m at z 14.4 (stands to x 20.18, stairs on +z), a 0.9 m walk by the far wall; gallery over the entry deck: 6 rows x 87 seats from 3 m up, stairs by the far wall (z 3.7..8.7); scoreboard on the x0 wall; lifeguard on the back deck. The entry deck is 4 m because doors-test walks 1.7 m in from a spawn 1.7 m inside.
- Donnell Pool in the Veale Center: 6 lanes, 25 yards, 4 ft shallow to 10 ft deep (case.edu/onetoone/about-us/one-one-veale/aquatic-center, 2026-12-11). Built as that: shallow end low x, slope 45-65% of the length (two water rects). The VEALE plan is 100 m deep; the hall is the last 30 m.
- footFloor swaps in the real bed only where the floor equals heightAt's clamp (level - 0.3), so sloped pool bottoms keep their own colliders.
- Space at a bank 0.4 m below to 0.85 m above the water climbs out (0.55 s); elsewhere it kicks up. No drowning; you only go under on a dive.
- Guess: where the slope starts and ends, the hall layout, bleachers (the real Donnell Pool may have none).
- Natatorium guesses: its door is on Veale's NW wall at (78.3,294.6) facing Glennan (no photo of a door there; the real way in is through Veale); the gallery on the door side (the real seats may be elsewhere); 7 ft lanes; one board of each height (the real number is unknown); the 12.5 ft well; stands on one side; scoreboard and flag places.
