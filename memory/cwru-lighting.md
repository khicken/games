# CWRU Simulator: lighting

Plain facts about the light on campus, how the game does it, and what is still a guess. Checked December 2026.

## What campus looks like at night

| Place | What it looks like | How sure | Source |
|---|---|---|---|
| Harkness Chapel and Mather walk | Globe lamps on posts about 3-4 m tall beside the walk and at the door. Light is amber (an older photo, before any LED change). It lights the path and the stone around the door to about the second floor; the rest is near black. | Seen in photo | https://commons.wikimedia.org/wiki/File:CWRU_Harkness_Chapel_at_night.JPG |
| University Hospitals (Euclid) | Many neutral-white lit windows, a white lit name wall, a lit logo high on the tower, a lit lobby, white street lights. | Seen in photo | https://www.flickr.com/photos/126480209@N04/20099392053 |
| Mather courtyards at dusk | A warm wall lantern by the door; sky a dusty grey-blue, not purple. | Seen in photo | Flickr photo 30319071815 (Studio-A-Rama) |
| Street lights on Euclid | Cleveland changed about 67,000 street lights to LED. The colour is not stated; the game uses a soft white (about 3000-4000 K). | Written; colour is a guess | ledinside.com |
| Floodlit fronts (Severance, art museum, Amasa Stone, Adelbert) | Looked for a written source and found none. Strengths in the game are guesses. | Guess | none |

## How the game does it (round 4)

- **Lamps light the world.** `render-lamps.ts` adds every lamp, lit door and floodlit front into one campus-wide light map at load. Ground, walls, trees, people and cars read it, so there are no real point lights and no extra draw calls. To light something new, add to `kit.lights` (doors and canopies) or call `addLampLight` before buildings finish building. Materials that are not MeshStandard/MeshPhysical do not get it.
- **Light follows the lamp shape** (`lampSpec` in `details-lamps.ts`, from the head positions): acorn lanterns are amber and reach 18 m; the rebuilt quad's disc lamps are white, 18 m; street lights hang over the road at 8.5 m, whiter, 28 m.
- **Night** (`render-sky.ts` KEYS): moonlight plus city glow, never black. Glow is warmer and stronger to the west (downtown).
- **Dusk**: overhead light is soft grey-blue. Before, the pink sky turned roads purple and the ground was darker at dusk than at midnight.
- **Sun and moon** each fade to nothing before the other starts, so shadows do not jump at sunset.
- **Overcast** gets dark sooner than clear weather; the moon does not show through cloud. **Snow nights** are brighter than clear ones but still night.
- **Indoors** (player near POCKET_Y) light is the same at every hour: no sun, no fog, no night colours. Painted windows still show a daytime view at night (interior textures, not lighting).
- **Quest and race columns** (`softBeam` in `render-env.ts`) are soft-edged and much dimmer at night.

## Checking it

`node scripts/light-shots.mjs [url] [outDir] [tag] [spots] [times] [quality]`, e.g. times `22,5,13o,22s` (o overcast, r rain, s snow); spots can include `in:kelvin` for a room. It prints brightness numbers. Good clear night: lower picture median 45-75 of 255, under 10% of pixels below 12, under 1% clipped.

Before round 4 at 22:00: medians 7-26, with 17-83% of the picture under 12. See the round 4 report for after.

## Still wrong or unsure

- Big dark glass walls (for example by South Residential) are still nearly black at night where no window is lit.
- A faint straight line shows at the horizon from the air at night.
- On Low quality there is no colour grade, so grass under lamps is greener than it should be.
- Lamp positions come from the props data, about every 24-32 m; not checked lamp by lamp.
