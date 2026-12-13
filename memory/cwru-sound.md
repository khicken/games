# CWRU Simulator: the sound of the place

Ambience and world sounds from real recordings, how the game mixes them, and what is still missing. December 2026.

## What works

- One pipeline, `cwru/scripts/sfx-build.mjs`: the pick table (Freesound id, author, licence) and what each becomes
  (seamless bed, onset sprite, loudest / steadiest window). `--fetch` downloads each HQ preview (no login) into its own
  new temp folder; `--raw` re-cuts; `--fake` writes noise stand-ins for tests (never commit those). It writes
  `public/sfx/*.ogg` (Opus), `manifest.json` (files, loops, sprite takes, CC BY lines) and `CREDITS.md`.
- Beds are cut to 40-90 s, the seam crossfaded offline (equal power, last sample runs into the first), and all brought
  to -26 dBFS RMS, so the mixer only rides gains. One-shot sets are cut at their onsets into one sprite file.
- `audio-samples.ts` is the one sample module (manifest, lazy fetch + decode, `SampleBed`, `playSample`).
  `audio-amb-rec.ts` mixes twice a second: campus day / night by hour, spring or winter birds by month (dawn
  boost), wind (stronger under cloud), traffic everywhere and close within ~150 m of Euclid, a bus pass every
  35-85 s near Euclid, rain, snow hush, the fair crowd within ~75 m of the booths, lagoon lapping (off when iced,
  ENV.snow), Doan Brook within ~40 m, and indoors room tone or Veale's pool hall. Outdoor beds go through one bus that
  is low-passed to 500 Hz and turned to 0.3 inside.
- Steps (grass and snow, pavement, indoor floors), swim splashes, car door, horn, idle loop (pitched by speed and
  throttle) and a rev on a hard start are recordings. Car knocks are low noise; no oscillators in play.
- No manifest (no recordings yet): the old synthesized beds and steps stand in, so nothing goes silent.
- `scripts/audio-test.mjs`: 19 checks (no audio before Play, eager clips decode, lazy ones wait, each bed where it
  should be, steps, car, KSL room tone, Veale pool, CC BY credits on Settings, no page errors, and every
  `OscillatorNode.start` in play is a UI cue: `OSC` in audio-core.ts counts UI-bus starts, jingles included).

## What failed

- Counting oscillators by stack: UI jingles run inside forEach and send a reverb copy to the verb bus. Count by the
  destination bus plus a "cue" flag set inside jingles.
- The game's own `hours` / `sky.weather` ignore render.setTime in tests; the mixer now takes render.hours / weather.

## Not done (December 2026)

- The recordings themselves are not downloaded: the agent may not accept a download approval relayed by another
  agent. Whoever has the owner's go-ahead runs `node scripts/sfx-build.mjs --fetch` in `cwru/`, listens, then commits
  `public/sfx/`. Expect ~6 MB (worst case measured on noise: 5.8 MB). Opus in Ogg needs Safari 17+.
- Nobody has listened to the picks; notes below are from the uploaders' descriptions.
- No HealthLine (articulated BRT) recording on Freesound under CC0 / CC BY: an ordinary Cleveland RTA bus stands in.
- Scooter whine, bike bells, chapel bells, squirrels and the skateboard are still synthesized.

## Picks (freesound.org, checked 2026-12-13; all HQ previews under 15 MB)

| File | Id, author, licence | Notes |
|---|---|---|
| campus-day | 391480 kvgarlic CC0 | Midwest campus path, finals week, birds and wind; some close talk |
| campus-night | 723696 HECKFRICKER CC0 | Vancouver night, distant traffic and AC hum |
| birds-spring | 267715 kvgarlic CC0 | cardinals, robins, wrens |
| birds-winter | 454024 kyles CC0 | sparse chickadees over a distant city |
| wind | 405561 InspectorJ CC BY 4.0 | wind in trees and bushes |
| traffic | 454072 kyles CC0 | muffled city rush, already a loop |
| bus | 217611 Steph_Nii CC0 | a Cleveland RTA bus passing |
| rain | 189171 edwardewilliams CC BY 3.0 | night rain on pavement and trees |
| snow | 452441 kyles CC0 | Montreal alley, blowing snow, muffled city |
| crowd | 769034 greysound CC0 | farmers' market chatter, English |
| lagoon | 326097 kvgarlic CC0 | gentle lake lapping |
| brook | 138573 kvgarlic CC0 | winter woodland creek |
| room | 474458 ecfike CC0 | concrete hallway, AC and lights hum |
| pool | 495399 tosha73 CC0 | indoor public pool; speech language unknown |
| swim | 422996 InsEMT CC0 | one swimmer's strokes, cut into 6 takes |
| car-door | 433585 jackthemurray CC0 | open and close |
| car-idle, car-rev | 200973 NHumphrey CC0 | start, idle, revs |
| car-horn | 717553 TRP CC0 | one North American beep |
| step-grass / -hard / -floor | 556042, 558472, 555868 Nox_Sound CC0 | same boots and mic; rock stands in for pavement |

Backups: campus-day 443925, night 330427, spring birds 683566, winter birds 264860, wind 131032 (BY 4.0), traffic
219877 (BY 4.0), bus 453777, rain 454143, snow 610317, crowd 675026, lagoon 573163, brook 148909, room 570015, pool
417517, swim 438845, door 643122 (BY 4.0), engine 433584, horn 553150, steps 397946 / 336598 (BY 4.0), 368834.
Rejected: a real Cleveland summer night (41303, CC BY 4.0) has an 18 MB preview.
