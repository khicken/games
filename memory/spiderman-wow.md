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
   In the dark the city stands in moonlight, the hero's lamp warms nearby walls, and the great lamp keeps a
   faint shaft of light to aim for.
3. A release on a gold line throws light up the street. It stays lit. The lamp needs at least 4 of these,
   and it usually takes 6 to 10 to get there. A player who arrives with fewer is sent back down the street.
4. The lamp wakes, the city lights, the title shows, and the camera comes down to the hero on the crane.
   After that the player swings freely. "Again" (or R) restarts.

With good timing the lamp wakes about 33 to 36 s in, and free swinging starts at about 45 s.

Holding the button swings and changes lines by itself, after the gold window, and throws no light.

## In and left out

- In: the old swing, city, facades, sound synth and camera. New code is in `spiderman/src/app/blackout/`.
  Shared files have opt-in hooks only (`player.ts`, `hero.ts`, `render.ts`, `city.ts`, `city-textures.ts`).
- Removed here: snow, steam, the river sign, all Marvel and Spider-Man words and marks. The hero is a plain
  placeholder with a glass lamp and a scarf. The line is light, not a web.
- Left out: moths, enemies, punching, bosses, missions, menu, saving, settings.

## Frame times

Whole minute, dev server, Chrome, RTX 3060. Milliseconds. CPU throttling does not slow the GPU.

| Run | Average | p95 | p99 | Worst | Frames over 34 ms |
|---|---|---|---|---|---|
| 1280x720, vsync | 16.7 | 16.8 | 16.8 | 50 | 1 of 2893 |
| 1280x720, CPU 4x slower | 16.7 | 16.8 | 16.8 | 150 | 1 of 3174 |
| 1280x720, frame cap off | 2.2 to 2.4 | 4.5 to 5.8 | 10.6 to 14.3 | 251 | about 20 of 22000 |
| 390x844 phone emulation, CPU 4x slower | 16.7 | 16.8 | 16.8 | 133 | 1 of 2901 |

The moonlit dark costs about 0.4 ms a frame with the cap off (average 1.9 before, 2.2 to 2.4 after, two runs
each, turn about). At 60 fps the numbers did not change.

## Checks

- Timed releases by script, with real mouse and real touch events, at 1280x720, 390x844 and 844x390: the
  whole minute, the drag to look, and "Again" work.
- Holding only: no light in 70 s.
- Tapping without looking, 40 s each: every 0.5 s gives 1 good release of 60, every 0.9 s gives 3 of 38.
- Portrait, blackout and dark, holding only: the hero stays within 0.27 of the screen's half width from the
  middle (0.45 before).
- Sound: peak 0.90 of full scale.

## Known faults

- Tapping blind about every 1.6 s can finish (8 good releases of 22).
- A player who only holds never finishes. They circle the great lamp in the dark with the hint on screen.
- In the dark the camera can pass close to walls, and a near wall can fill a third of the screen.
- The first press can give one long frame (50 to 150 ms).
- Not tested: a real phone, iOS Safari, a weak GPU, and a person's own timing (the script reads the game
  state to know when the line is gold).
- Nobody has listened to the sound. Only its level was measured.
