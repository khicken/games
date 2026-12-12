# CWRU Simulator: lighting, sky and weather

Plain facts about the light on campus, how the game does it, and what is still a guess. Checked December 2026.

## What works

- Shoot the same 30 eye-height spots at noon, golden hour (16.3), dusk (17.25), night (21), overcast and snow, and
  judge them side by side as a sheet (`light-shots.mjs` + a contact sheet). One spot at one hour hides most gaps.
- Sunset colour only on the sun's side (`GLOW` in render-sky.ts): an orange band low toward the sun, fading round to
  a blue-grey far side. One peach or mauve colour all round the dome read as a painted backdrop in every dusk shot.
- Night by contrast, not by brightness: moon 0.28, sky fill 0.66, no black lift, contrast up. Lamp pools, lit
  windows and floodlit fronts now carry the picture, as in the Harkness night photo. Night lower-part medians went
  from 60-120 to 20-80 (open lawns 20-30, floodlit fronts 60-80).
- Wet paving (`WET_ROUGH`, `WET_EMIT` in render-env.ts, used by every world-paths surface): darker, gloss 0.22, puddles
  at 0.03 from noise, and lamp reflections read from the lamp light map at eye + (pixel - eye) x (e + h) / e for 7
  heights h, so each lamp leaves a short glint toward the eye. No extra pass or light.
- Snow on the ground and wet roads come from live data (Open-Meteo `snow_depth`, last hour's `precipitation`) through
  `render.setGroundCover(snow, wet)`, so December snow stays after it stops falling. `?w=` turns that off (tests).
- Winter steam (`world-steam.ts`): soft puffs over the biggest flat roofs (14 m and up, over 1400 m2), rising and
  leaning east with the wind, all winter and fading out by April. One draw call; `QUALITY.steam` vents (low 0,
  medium 12, high 26). Visible in the high and Euclid views; grey and fainter at night.

## What failed

- Judging night by the median alone (round 4 aimed at 45-75 everywhere): walls far from any lamp came out as bright
  as an overcast day. Check that unlit walls are dark and lamp pools stand out, not only the number.
- Lamp reflections from one or two heights: round blobs in the wrong places. Sharpening with e^4 and many heights
  at 1.5x apart: a glare sheet of separate blobs. Heights 1.25x apart, mostly in puddles, at gain 7 looks right.
- Shooting clear after snow at the same spot: snow cover takes seconds to melt, so the clear shot shows frost. Shoot
  in the order `12s,12o,12,...` or wait.

## What campus looks like at night

| Place | What it looks like | How sure | Source |
|---|---|---|---|
| Harkness Chapel and Mather walk | Globe lamps on posts about 3-4 m tall beside the walk and at the door. Light is amber (an older photo, before any LED change). It lights the path and the stone around the door to about the second floor; the rest is near black. | Seen in photo | https://commons.wikimedia.org/wiki/File:CWRU_Harkness_Chapel_at_night.JPG |
| University Hospitals (Euclid) | Many neutral-white lit windows, a white lit name wall, a lit logo high on the tower, a lit lobby, white street lights. | Seen in photo | https://www.flickr.com/photos/126480209@N04/20099392053 |
| Mather courtyards at dusk | A warm wall lantern by the door; sky a dusty grey-blue, not purple. | Seen in photo | Flickr photo 30319071815 (Studio-A-Rama) |
| Street lights on Euclid | Cleveland changed about 67,000 street lights to LED. The colour is not stated; the game uses a soft white (about 3000-4000 K). | Written; colour is a guess | ledinside.com |
| Floodlit fronts (Severance, art museum, Amasa Stone, Adelbert) | Looked for a written source and found none. Strengths in the game are guesses. | Guess | none |
| Night sky | A city sky: grey-brown low, dark grey-blue above, only the brightest stars. | General (Bortle 8 city), not a campus photo | none |
| Campus in snow | White ground and branches, grey haze, low contrast, buildings fade at 150-200 m. | Seen in photo | https://commons.wikimedia.org/wiki/File:Snowstorm_Cleveland_Ohio.jpg |

## How the game does it

- **Lamps light the world.** `render-lamps.ts` adds every lamp, lit door and floodlit front into one campus-wide light map at load. Ground, walls, trees, people and cars read it, so there are no real point lights and no extra draw calls. To light something new, add to `kit.lights` (doors and canopies) or call `addLampLight` before buildings finish building. Materials that are not MeshStandard/MeshPhysical do not get it.
- **Light follows the lamp shape** (`lampSpec` in `details-lamps.ts`, from the head positions): acorn lanterns are amber and reach 18 m; the rebuilt quad's disc lamps are white, 18 m; street lights hang over the road at 8.5 m, whiter, 28 m.
- **Sky** (`render-sky.ts`): KEYS by sun altitude give zenith, horizon (all round, also the fog), sun colour and strength, sky fill. GLOW gives the sunward band. Night: moonlight plus city glow (warmer and stronger to the west, downtown).
- **Sun and moon** each fade to nothing before the other starts, so shadows do not jump at sunset.
- **Overcast** gets dark sooner than clear weather; the moon does not show through cloud. **Snow nights** are brighter than clear ones but still night.
- **Indoors** (player near POCKET_Y) light is the same at every hour: no sun, no fog, no night colours.
- **Quest and race columns** (`softBeam` in `render-env.ts`) are soft-edged and much dimmer at night.

## Checking it

`node scripts/light-shots.mjs [url] [outDir] [tag] [spots] [times] [quality]`, e.g. times `12s,12o,12,16.3,17.25,21`
(o overcast, r rain, s snow); spots can be `d:<building>` (in front of its main door), `p:x/z/heading` and
`in:<building>`. It prints brightness numbers per shot.

## Still wrong or unsure

- The `quad` spot in light-shots stands inside a glass structure now; use `p:` spots there.
- Allen's front stays bright at night (a lamp beside it reaches the whole wall); not checked against a photo.
- A faint straight line shows at the horizon from the air at night.
- On Low quality there is no colour grade, so grass under lamps is greener than it should be.
- Lamp positions come from the props data, about every 24-32 m; not checked lamp by lamp.
- Steam vents are placed by rule (biggest flat roofs), not from photos of real vents and stacks.
- Ambient sound is still synthesized (audio-amb.ts); real recordings need the owner's go-ahead to download.
- Wet glints come only from lamps in the lamp light map, not from lit windows, signs or car lights.
