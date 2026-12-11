# CWRU Simulator: pause menu and quests

What the menu is for, why each thing in it is there, and where the facts come from.
Files: `src/ui/pause.tsx` (shell, people, settings), `src/ui/pause-campus.tsx` (map, next up, tour), `src/ui/menu-nav.ts`
(arrows and controller), `src/game/life-tour.ts` (the 12 tour stops), `src/game/life-quests.ts`, `src/ui/hints.tsx`
(controls list). Screenshots: `node scripts/menu-shots.mjs <outDir> [base] [desktop|land|port|all]`.

## The idea

Two people open this menu: a first-time visitor ("where am I, what is there to see, take me there") and a student who
hangs out here ("who is on, go to them, change my look, turn the sound down"). Both close it within seconds, so Resume
is the one loud button. The old menu answered none of their questions: it opened on Level, XP, CaseCash.

## Audit of the old menu (Dec 2026)

| Thing | Who presses it, when, why, how often | Verdict |
|---|---|---|
| "Paused" heading | nobody; you can see it is paused | replaced by the place you are in |
| Resume | everyone, every time | keep; the only solid button |
| Customize | new players once, then when something unlocks | keep |
| Map | anyone lost; M does it faster | merged: a small live map on the first page opens the big one |
| Spartan Dash | players looking for something to do, now and then | moved next to the tour (same landmarks), no longer equal to Settings |
| Settings | once or twice ever | keep |
| Invite friends (page: a sentence, a link box, a button) | when somebody is missing, rare | merged into People as one button |
| Leave | end of a session | keep, quiet, at the bottom |
| Account (Case sign-in) | - | removed with sign-in |
| Level 1 / Freshman / XP bar / "0 / 100 XP" / "100 to level 2" | read by nobody; same number three ways | one thin bar that names the clothing it unlocks |
| CaseCash | can't be spent on anything | cut everywhere (still saved) |
| Current quest + detail + XP + distance | anyone stuck; could read it but not act on it | becomes "Next up" with Show me / Take me there |
| "N quests done" | - | cut; it also counted clubs as quests |
| Graphics, Volume, Look sensitivity, Invert look | keep; "Look speed" is shorter | keep |
| "Ultra needs a strong desktop GPU" | shown after choosing Ultra | keep (short) |
| Controls list: 16 rows, up to 15 words each | new players | 12 rows or fewer, 1 to 4 words, only the device in hand; now fits beside the sliders |
| Show tips again | rare | keep |
| Back link | - | cut; the tabs do it |
| People list (HUD pill only) | "who's here?" is most of why a hangout menu opens | new People page, with Go to |
| Tour | did not exist | new: 12 real places, tap one to be shown the way or taken there |

Phones: text was 8 px (rem is 11 px there), so nothing in the menu goes below 12 px now. A controller could open the
menu but not move in it or close it.

## Audit of the quests

| Quest (id) | Teaches | Fun / clear / works? | Verdict |
|---|---|---|---|
| welcome | talking to people | clear, but "orientation leader" had no name on screen | keep: "Say hi to Priya" |
| squirrel | standing still, E | fun | keep |
| class | Strosacker; running | good; the bell fires on arrival, which is fun | keep, moved 3rd (it is 90 m away) |
| coffee | KSL | was 2nd: a 400 m walk before you can ride | keep, after the ride quest |
| spartie | the mascot | fun | keep |
| lagoon | Wade Lagoon | plain walk, pretty | keep |
| leutner | north campus food | fine | keep, late (it is 1 km away) |
| thinkbox | think[box] | fine | keep |
| srv "Climb Cedar Hill to SRV" | south side | dull: ended at a random path in the zone | same id, now: climb the Elephant Stairs, ends at the top |
| d-cma "Take a photo at the CMA" | art museum | daily nobody reached; nothing to photograph | now in the main line (thinker): photograph The Thinker |
| d-spartie | - | the same as spartie | cut |
| d-deliver, d-catch, d-snow, d-feed, d-watch, d-clubs | the toys on the quad | fine | keep |
| NEW fountain | the 1887 experiment | - | 2nd stop, 60 m from spawn |
| NEW wheels | bikes and scooters | nobody knew they existed (owner's own note) | any bike, scooter or board counts |
| NEW relays | Hudson Relays rocks behind Adelbert | the model already had them; nothing pointed there | - |
| NEW gehry | Peter B. Lewis Building | - | - |
| NEW d-dash, d-place | the Dash; the tour | after the main line there was no reason to see new places | - |

Saved progress: old ids are unchanged, so nobody repeats anything. A returning player who had finished gets the five
new ones. CaseCash stays in the save but is neither shown nor earned.

## Rules I followed

- One target at a time. Picking a tour stop shows it instead of the quest until you get there or press Stop.
- "Show me" closes the menu and turns the camera to the gold beam. "Take me there" travels. Under 40 m, or with a timer
  running, only Show me: nobody needs a teleport for a 10-second walk, and it would spoil the race.
- Travel lands on the nearest path facing the place. (It used to drop you at the building's center, inside the walls.)
- Same panel size on every page, so nothing jumps.

## Facts and sources

- Michelson-Morley, 1887, experiment by a Case physicist and a Reserve chemist; the fountain marks it. Wikipedia (CWRU).
- Hudson Relays since 1910; winning classes are carved on the rocks behind Adelbert Hall. Wikipedia; case.edu/news/cwru-history-hudson-relays.
- Amasa Stone Chapel tower: angels on three sides, a gargoyle on the west. case.edu "Myths, mysteries and curiosities".
- Elephant Stairs: Murray Hill Road up to Carlton Road, 1968, deep treads. Same page.
- Film Society shows movies on weekend evenings in the school year. Wikipedia.
- think[box]: seven floors, open to the public. case.edu/thinkbox.
- Art museum: general admission is free; The Thinker was bombed in 1970 and left that way. Wikipedia (CMA).
- Peter B. Lewis Building: Frank Gehry, dedicated October 2002. case.edu/weatherhead.
- Tinkham Veale center opened in 2014. case.edu student centers history.
- Not verified, so not used: "oldest building" for Adelbert Hall (archives disagree on dates).

## Rounds (screenshot, critique, fix)

1. First build, seen on desktop, phone sideways, phone upright. Wrong: on a sideways phone the level bar ran into the
   tour heading and "Elephant Stairs" was cut off; phone buttons were 29 px tall. Fixed: distance moved up beside "Next
   up" (one line fewer), 38-40 px touch targets, a `short:` CSS variant for phones on their side.
2. The map showed only you and the target. Now it also has a dot for each tour place (white: not yet, green: been).
   "Spartan Dash" alone said nothing to a newcomer: "Spartan Dash race".
3. Took "Take me there" to all 12 places. Eight of them landed nose to a wall (nearest path to the building's center). Each
   now has a `view` spot in life-tour.ts with the whole front in sight, camera level. "Go and see it" quests end there too.
   If a building's front moves, move its `view`. The place card was hidden behind the LEVEL UP banner: toasts drop below it.

## Controls wording

E: doors, people, bikes. Hold E: call a bike or skateboard. B and K are gone. The list shows only the device in hand.

## Keys in the menu (menu-nav.ts)

Arrows or D-pad/stick move to the nearest button that way, Enter or A presses, Esc resumes, pad B goes back to Campus and
then out. Pad presses act on release so the same press never reaches the game.

## Tests

`node scripts/menu-test.mjs [base] [menu,travel,quests,people]`: old save, keys, controller, Show me, guide and Stop, all 13
places, all 14 quests in order, Go to another player. `node scripts/menu-shots.mjs <dir>`: the pages on three screens.

Last run (2026-12-10): menu-test all pass; act-test 54/58 (E by door vs bike at Village House 2; three jab checks whose test
spot is now blocked: 1.85 m walking and sprinting alike); ground 13/14 (Adelbert Rd bridge); interior 32/33 (exit lands
12.9 m from the door); stairs 12/12. Those failures are in others' areas and were not traced.

## 2026-12-11: the tour starts at the Welcome Center; every view rechecked

- **Admission Welcome Center** is now stop 1 of 13. CWRU's directions page (case.edu/admission/visit/person-visit/directions-and-parking,
  read 2026-12-11) sends visitors to the Undergraduate Admission Welcome Center, 11402 Bellflower Road, and also calls
  the building the Jack, Joseph and Morton Mandel Community Studies Center. The game's "Mandel Center for Nonprofit Organizations"
  (w108349158) is that building: same address on its sign, same main door (219,-799). It is renamed in campus-buildings.mjs
  (that table holds the names, not campus-doors.mjs), then build-campus.mjs and build-doors.mjs were rerun: only that name changed.
  Sign: "UNDERGRADUATE ADMISSION / Welcome Center / 11402 Bellflower Rd". Not found: when Admission moved in.
- The tour's line "Visiting CWRU? Check in here first" comes from that page (visitors check in there).
- 13 places do not fit 6 across: 7 across, 5 on an upright phone. "Elephant Stairs" became "Elephant" under its stairs icon.
- Views moved: Severance (now square on the portico at -127,-202), Peter B. Lewis (Bellflower and Ford corner, 77,-690: both
  steel waves), the lagoon (-212,-224), Tink (closer, -82,-450). Still right: Adelbert, Strosacker, the chapel, Art Museum, KSL,
  think[box], Elephant Stairs, the fountain.
- A new stop needs an icon in pause-campus.tsx `GLYPHS`; without one the menu crashed, so now it falls back to a flag.
- Last run (merged with cwru4-int f69a6af): menu-test ALL PASS, 52 checks.
