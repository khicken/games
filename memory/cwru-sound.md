# CWRU Simulator: the sound of the place

Ambience and world sounds from real recordings, how the game mixes them, and what is still missing. December 2026.

## What works

- One pipeline, `cwru/scripts/sfx-build.mjs`: the pick table (Freesound id, author, licence) and what each becomes
  (seamless bed, onset sprite, loudest / steadiest window). `--fetch` downloads each HQ preview (no login) into its own
  new temp folder; `--raw` re-cuts; `--fake` writes noise stand-ins for tests (never commit those); `--reloop [names]`
  re-cuts loops from the shipped files (no download, one more Opus generation). It writes
  `public/sfx/*.ogg` (Opus), `manifest.json` (files, loops, sprite takes, CC BY lines) and `CREDITS.md`.
- Beds are cut to 29-77 s, the seam crossfaded offline (equal power, last sample runs into the first), and all brought
  to -26 dBFS RMS, so the mixer only rides gains. Loops are stored padded ([last 0.1 s | loop | first 0.1 s], manifest
  `pad`) and played between loopStart = pad and loopEnd = pad + dur. One-shot sets are cut at their onsets into one sprite file.
- `audio-samples.ts` is the one sample module (manifest, lazy fetch + decode, `SampleBed`, `playSample`).
  `audio-amb-rec.ts` mixes twice a second: campus day / night by hour, spring or winter birds by month (dawn
  boost), wind (stronger under cloud), traffic everywhere and close within ~150 m of Euclid, a bus pass every
  35-85 s near Euclid, rain, snow hush, the fair crowd within ~75 m of the booths, lagoon lapping (off when iced,
  ENV.snow), Doan Brook within ~40 m, and indoors room tone or Veale's pool hall. Outdoor beds go through one bus that
  is low-passed to 500 Hz and turned to 0.3 inside.
- Steps (grass and snow, pavement, indoor floors), swim splashes, car door, horn, idle loop (pitched by speed and
  throttle) and a rev on a hard start are recordings. Car knocks are low noise; no oscillators in play.
- The recordings are in (a38691b, 2026-12-13: the coordinator ran `--fetch` with the owner's approval, 22 files,
  5.4 MB; licences checked on each Freesound page). After the re-cut below: 4.7 MB.
- Mix (audio-test, AnalyserNode on the summed output, dBFS): output peak -19 to -24 and RMS -36 to -42 at spawn,
  Euclid, lagoon, KSL and Veale, so nothing near clipping; a UI click peaks at -24, 12-18 dB over the beds' RMS
  (a bus pass or chirp can peak near it). The recordings go through a 0.5 trim on the ambience bus; UI bus 0.85
  (was 0.5). Beds vary 3-4 dB from run to run (random loop starts, wind walk).
- No manifest (no recordings): the old synthesized beds and steps stand in, so nothing goes silent.
- `scripts/audio-test.mjs`: 22 checks (no audio before Play, eager clips decode, lazy ones wait, each bed where it
  should be, steps, car, KSL room tone, Veale pool, CC BY credits on Settings, no page errors, and every
  `OscillatorNode.start` in play is a UI cue: `OSC` in audio-core.ts counts UI-bus starts, jingles included; the
  mix at five spots; Chrome's decode of every loop: length as the manifest says, seam step < 3x the p99 sample step).

## Offline checks of the beds (2026-12-13, scripts in the agent scratchpad, method here)

- Loudness and peak: ffmpeg `ebur128=peak=true`. After the re-cut, integrated -21 (rain, birds-spring) to -33 LUFS
  (room); true peak -0.4 to -16 dBTP, brook +1.0 dBTP (Opus overshoot; it plays at 0.7 or less, never clips).
- Seam: |last - first sample| over the 99th-percentile sample step of the last second. Before: room 38x, car-idle
  15x, campus-night / traffic / lagoon ~2.3x (Opus garbles the first and last ms of a file). With the padding all
  loops are 0.1-1.3x, room 2.8x in Chrome (a very smooth hum; no level step).
- Speech: frames whose 250-3400 Hz band is periodic at a pitch of 80-300 Hz (autocorrelation > 0.5, and not a pure
  tone: the 0.4-2.5 ms lags must be weaker), counted as % voiced and as 50-400 ms syllable runs per minute.
  Calibrated with Windows TTS speech mixed into the beds: speech alone 40% / 160 per min, speech at 0 dB band SNR in
  rain 18% / 110, at -12 dB 0. Bird-only beds 0-2.5%, campus-night, rain, snow, wind, traffic, room 0-1%.
- Found and cut: campus-day close talk at 62-80 s of the old loop (35-55% voiced), now 3-51 s (2.3%); crowd one close
  talker at 0-45 s and 80-90 s (35-48%), now 48-79 s (13%, market murmur, plus a lowpass that falls from 6 kHz at
  the booths to 1.2 kHz at 75 m); birds-winter a voiced call at 58-66 s (79%, ~310 Hz), now 1-56 s (2.5%).
  The pool bed (Veale) has no detectable speech (1.1%).
- Music: narrowband lines 80-2000 Hz, 12 dB over their neighbours for 0.8 s+. Only campus-night has many (12/min),
  all at 117 Hz: one AC hum restarting, not music. Everything else 0-2.4 per minute.

## What failed

- Counting oscillators by stack: UI jingles run inside forEach and send a reverb copy to the verb bus. Count by the
  destination bus plus a "cue" flag set inside jingles.
- The game's own `hours` / `sky.weather` ignore render.setTime in tests; the mixer now takes render.hours / weather.
- A sample-exact offline crossfade still clicked after Opus (the 3 s idle every pass): pad the loop, set loopStart/End.
- First cut of the speech finder flagged birds (pure whistles repeat at every lag): reject frames whose short lags
  correlate as well as the pitch lag.
- The first mix had a UI click at -29 dBFS against beds at -30 to -33 RMS: trim the recordings, raise the UI bus.
  Judging cues against bed peaks failed at random (birds, buses); judge against bed RMS.

## Not done (December 2026)

- Nobody has listened. The checks above find voices and tones, not whether a bed sounds like Cleveland. Opus in Ogg
  needs Safari 17+. A fresh `--fetch` rebuild uses the new OUTS sections and pads, without the extra generation.
- No HealthLine (articulated BRT) recording on Freesound under CC0 / CC BY: an ordinary Cleveland RTA bus stands in.
- Scooter whine, bike bells, chapel bells, squirrels and the skateboard are still synthesized.

## Picks (freesound.org, checked 2026-12-13; all HQ previews under 15 MB)

| File | Id, author, licence | Notes |
|---|---|---|
| campus-day | 391480 kvgarlic CC0 | Midwest campus path, finals week, birds and wind; close talk cut out |
| campus-night | 723696 HECKFRICKER CC0 | Vancouver night, distant traffic and AC hum |
| birds-spring | 267715 kvgarlic CC0 | cardinals, robins, wrens |
| birds-winter | 454024 kyles CC0 | sparse chickadees over a distant city |
| wind | 405561 InspectorJ CC BY 4.0 | wind in trees and bushes |
| traffic | 454072 kyles CC0 | muffled city rush, already a loop |
| bus | 217611 Steph_Nii CC0 | a Cleveland RTA bus passing |
| rain | 189171 edwardewilliams CC BY 3.0 | night rain on pavement and trees |
| snow | 452441 kyles CC0 | Montreal alley, blowing snow, muffled city |
| crowd | 769034 greysound CC0 | farmers' market chatter, English; the murmur section only |
| lagoon | 326097 kvgarlic CC0 | gentle lake lapping |
| brook | 138573 kvgarlic CC0 | winter woodland creek |
| room | 474458 ecfike CC0 | concrete hallway, AC and lights hum |
| pool | 495399 tosha73 CC0 | indoor public pool; no speech found in the cut |
| swim | 422996 InsEMT CC0 | one swimmer's strokes, cut into 6 takes |
| car-door | 433585 jackthemurray CC0 | open and close |
| car-idle, car-rev | 200973 NHumphrey CC0 | start, idle, revs |
| car-horn | 717553 TRP CC0 | one North American beep |
| step-grass / -hard / -floor | 556042, 558472, 555868 Nox_Sound CC0 | same boots and mic; rock stands in for pavement |

Backups: campus-day 443925, night 330427, spring birds 683566, winter birds 264860, wind 131032 (BY 4.0), traffic
219877 (BY 4.0), bus 453777, rain 454143, snow 610317, crowd 675026, lagoon 573163, brook 148909, room 570015, pool
417517, swim 438845, door 643122 (BY 4.0), engine 433584, horn 553150, steps 397946 / 336598 (BY 4.0), 368834.
Rejected: a real Cleveland summer night (41303, CC BY 4.0) has an 18 MB preview.
