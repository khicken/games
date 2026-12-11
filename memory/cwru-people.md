# CWRU Simulator: start point, club fair, people, E to interact, jab

Updated 2026-12-11. Code: `cwru/src/game/{club-list,club-fair,club-props,interact,people-lines,person-card,life-dialogue,life-npcs,life-quests,life}.ts`, wiring in `game.ts`.

## What works
- **A crowd for one draw call:** pose a real avatar, bake its skinned vertices into one mesh, and show the live avatar only within 8 m (its baked twin's indices fold to one point). 24 booths and 40 students are four meshes; views of the fair are 229 to 344 draws.
- **One merged vertex-colored mesh plus one sign sheet** for all tents, tables, props and signs. Adding a club is one line in `club-list.ts`.
- **E as one scored pick:** every system offers (what, where), distance x angle x bias, lowest wins. No system reads `input.interact`.
- **Moving the start point:** change the spawn line in `build-campus.mjs`, then everything that used `world.data.spawn` for "Case Quad" (Dash pad, racks' keep-out, Spartie, quests' order).
- **Jab:** legs from walking or running, only the upper body punches, 85% speed (act-test measures it).

## What failed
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
