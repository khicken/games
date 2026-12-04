# Minecraft resource packs

Last updated: 2026-12-03

## How it works
- Importer and stack live in `minecraft/src/game/packs/` (own zip reader in `zip.ts`, PNG decode in `png.ts`, IndexedDB in `store.ts`). No zip library needed, so fflate was not added.
- UI: Options > Resource Packs... (`ui/packs-screen.tsx`). Java-style Available/Selected lists, "Load Pack (.zip)...", "Load Pack Folder..." (webkitdirectory), drag and drop, per-pack remove (red x on hover). Done applies live, no page reload.
- Game texture keys and sound ids already use vanilla Java names, so mapping is by name: `block/<key>.png`, `item/<key>.png`, sounds.json event = game sound id.
- `packs/aliases.ts` holds the renamed vanilla names (grass -> short_grass, grass_path -> dirt_path, chain/iron_chain, scute/turtle_scute, stone_slab_top -> smooth_stone, pre-1.9 `random.*` sounds) and the chest entity sheets (normal, trapped, ender, 4 copper chests).
- Animated strips: first frame (or the first index in .mcmeta frames) for sprites; the block atlas plays the whole strip for animated keys. Atlas tile size follows the largest pack tile up to 64; sprites are downscaled to 16 with nearest neighbor.
- Tinted textures: the mesh tints grass, foliage, water, etc. per biome for both procedural and pack art; `colormap/grass.png` and `foliage.png` from a pack replace biome colors.
- Pack sounds play before samples and synth. First play of an event decodes it async, so that one play uses the fallback.

## Deliberate choices
- Hard rule: never ship, fetch or link Mojang assets. Only files the player picks locally. Pack data stays in IndexedDB and is never sent over LAN.
- Newly loaded packs go straight to Selected (top). A full vanilla copy goes to the bottom so it does not hide smaller packs.

## Not covered
- Entity-sheet art for skulls/heads, end portal/gateway, decorated pot, copper golem statue block faces (fall back to procedural).
- Bed and banner items (vanilla draws them from entity sheets), pre-1.13 file names.
- Remove x sits at the right edge of each row; on narrow windows (GUI under ~430px wide) the lists overflow and it can be off screen.

## Tests
- `minecraft/tests/resource-pack.test.ts`: fake zip of solid-color PNGs built in the test; checks name mapping, aliases, chest sheet, first-frame, downscale, fallback, sound alias.
