// Texture keys and sound ids already use vanilla Java names, so a pack file maps by name: block/<key>.png, item/<key>.png,
// and sounds.json events by id. These lists cover the names vanilla changed between versions, so older and newer packs
// both reach the same key. The game's key is tried first, then each alias in order.

const BLOCK_ALIASES: Record<string, string[]> = {
  short_grass: ["grass"], // 1.20.3 renamed grass to short_grass
  dirt_path_top: ["grass_path_top"], // 1.17
  dirt_path_side: ["grass_path_side"],
  chain: ["iron_chain"], // 1.21.9 renamed chain to iron_chain
  smooth_stone: ["stone_slab_top"], // 1.14
  smooth_stone_slab_side: ["stone_slab_side"],
};

const ITEM_ALIASES: Record<string, string[]> = {
  chain: ["iron_chain"],
  scute: ["turtle_scute"], // 1.20.5 renamed scute to turtle_scute
  turtle_scute: ["scute"],
};

// Pre-1.9 event names some commands and maps still use.
const SOUND_ALIASES: Record<string, string> = {
  "random.click": "ui.button.click",
  "random.orb": "entity.experience_orb.pickup",
  "random.levelup": "entity.player.levelup",
  "random.explode": "entity.generic.explode",
  "random.burp": "entity.player.burp",
  "random.eat": "entity.generic.eat",
  "random.drink": "entity.generic.drink",
  "random.bow": "entity.arrow.shoot",
  "random.bowhit": "entity.arrow.hit",
  "random.break": "entity.item.break",
  "random.splash": "entity.generic.splash",
  "random.fizz": "block.fire.extinguish",
  "random.chestopen": "block.chest.open",
  "random.chestclosed": "block.chest.close",
  "random.door_open": "block.wooden_door.open",
  "random.door_close": "block.wooden_door.close",
  "random.anvil_use": "block.anvil.use",
  "random.anvil_land": "block.anvil.land",
  "random.hurt": "entity.player.hurt",
};

// Paths under assets/minecraft/textures/ without ".png".
export const blockPackPaths = (key: string): string[] => [key, ...(BLOCK_ALIASES[key] ?? [])].map((k) => `block/${k}`);
export const itemPackPaths = (key: string): string[] => [key, ...(ITEM_ALIASES[key] ?? [])].map((k) => `item/${k}`);

export function soundPackEvents(id: string): string[] {
  const alt = SOUND_ALIASES[id];
  return alt ? [id, alt] : [id];
}

// Block faces that vanilla draws from a 64x64 entity chest sheet: key prefix -> entity/chest/<sheet>.
export const CHEST_SHEETS: Record<string, string> = {
  chest: "normal",
  trapped_chest: "trapped",
  ender_chest: "ender",
  copper_chest: "copper",
  exposed_copper_chest: "copper_exposed",
  weathered_copper_chest: "copper_weathered",
  oxidized_copper_chest: "copper_oxidized",
};
