# CWRU Simulator: people, E to interact, jab

Updated 2026-12-10. Code: `cwru/src/game/{interact,people-lines,person-card,life-dialogue,life-npcs,life}.ts`, wiring in `game.ts`.

## How it works now
- **E is one thing at a time.** Each system offers what E would do (door, person, ride, bench, squirrel, dash pad) with a place; `interact.ts` scores distance x how far off your view x a bias, lowest wins. The winner alone gets the key and the prompt. A ride you just got off has bias 1.8 until you step away, so it does not steal E from a door. New things for E: `ix.offer(...)` in game.ts, never read `input.interact` directly.
- **Calling a ride:** hold E (pad: hold X, touch: Ride button) outdoors with nothing in front. A two-way pick (bike / skateboard) opens after 0.3 s; left / right changes it, letting go calls it. B and K are gone. Why: nobody guessed B or K, and E with nothing in front did nothing.
- **Names only over heads.** Look at someone (crosshair, free mouse, or nearest in front on touch) and one card opens beside them: name + what they are really doing. Talk and it adds their favorite spot. A wall hides it. Plain DOM, no React.
- Walkers now pick a destination that makes sense for the hour and within about 600 m, really walk toward it, and the card says so (`goingTo` in people-lines.ts).
- Remote players: name + what they are doing; E waves.
- **Jab:** the slide was a full-body planted boxing pose over a body still moving at 55% speed. Now the legs come from walking / running / falling and only the upper body punches, at 85% speed.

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
Goose and squirrel jokes, "Strosacker is cold", which hours people go where.
