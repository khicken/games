# Wakelight: a one-minute prototype

The city blacks out and the player lights it again by swinging. It exists to decide if a redesign of the
Spider-Man game is worth it. Branch `factory/spiderman-wow`, route `/spiderman/blackout`. The old game is
unchanged. "Wakelight" is a placeholder name.

## Play it

```bash
cd C:/Users/kaleb/Documents/GitHub/.factory/spiderman-wow/spiderman
npm ci
npm run build && npm start -- -p 3149   # or: npm run dev -- -p 3149
```

Open http://localhost:3149/spiderman/blackout.

- Desktop: hold the mouse button (or Space, or Shift) to swing, let go to release. The mouse looks. A and D
  steer if you want to. R restarts, M mutes.
- Phone: hold anywhere to swing, lift to release, drag while you hold to look.

## The minute

1. Sunset, on a crane arm over 6th Avenue. The great lamp stands at the end of the street.
2. About 11 s after the first press the lamp goes out and the dark runs down the avenue (slow motion, the
   camera lifts to show it).
3. A release on a gold line throws light up the street. It stays lit. About 6 good releases reach the lamp.
4. The lamp wakes, the city lights, the title shows, and the camera comes down to the hero on the crane.
   After that the player swings freely. "Again" (or R) restarts.

Holding the button swings and changes lines by itself, after the gold window, and throws no light.

## In and left out

- In: the old swing, city, facades, sound synth and camera. New code is in `spiderman/src/app/blackout/`.
  Shared files have opt-in hooks only (`player.ts`, `hero.ts`, `render.ts`, `city.ts`, `city-textures.ts`).
- Removed here: snow, steam, the river sign, all Marvel and Spider-Man words and marks. The hero is a plain
  placeholder with a glass lamp and a scarf. The line is light, not a web.
- Left out: moths, enemies, punching, bosses, missions, menu, saving, settings.

## Frame times

FRAME_TIMES

## Known faults

KNOWN_FAULTS
