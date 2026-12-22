# Minecraft recorded sound samples

Last updated: 2026-12-21

## Why
The user said many synthesized sounds were wrong: chest open, eating, sheep and llama ("a dying horse").
He asked for royalty-free recorded sounds that sound closer to the real thing.

## Decisions
- License rule (user's choice, keep it): only CC0 / public domain. No Minecraft or Mojang files or rips, even on "free" sites.
- Sources used: Kenney Impact Sounds and RPG Audio (CC0), Freesound clips with a CC0 license (HQ MP3 previews), and one Wikimedia Commons CC0 sheep bleat.
- Every file, its source URL and its cut times are in `minecraft/public/sounds/LICENSES.md`.
- Files are mono 64 kbps MP3 (MP3 decodes in every browser, including Safari). Each is normalized like the synth: loudest 100 ms at -15 dB RMS, peak 0.89.
- Wiring: `minecraft/src/game/audio/samples.ts` maps the resolved synth key (for example `block.stone.break`) to files. Place reuses break, and hit and fall reuse step, through the registry aliases. The synth plays until a file loads, and again if a file fails to load.
- Llama uses real alpaca and llama calls (Freesound 623809, 868310, 871455). No llama-specific "hum" in CC0 was found.
- Gravel and sand (2026-12-21): the user said gravel, sand and dirt sounded "too solid", not made of particles. The Kenney footsteps had 57-90% of their energy below 400 Hz. `minecraft/scripts/ground-sounds.py` now builds these clips from generated grains over a quiet thud, matched to the stone steps by A-weighted loudness. Dirt uses the gravel group, as in Java.
- To rebuild them, give the script the original Kenney clips: `git show aabe743:minecraft/public/sounds/block/gravel_step_1.mp3` and so on.

## Covered
Blocks: stone, wood, grass, gravel, sand, snow, wool (step and break), wooden door, chest.
Player: eat, drink, burp, hurt.
Mobs: sheep, cow, mooshroom, pig, chicken, horse, llama, trader llama (ambient, hurt, death; llama spit).

## Open
- Claude cannot hear the clips. The user must judge them. Cuts were picked from spectrograms. If one sounds off, recut it and update LICENSES.md.
- Still synthesized: glass, metal, other block groups, mob steps, donkey and mule, goat, other mobs, UI.
