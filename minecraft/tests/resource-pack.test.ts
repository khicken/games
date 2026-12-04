// Run: npx tsx --test tests/resource-pack.test.ts
// Builds a tiny fake pack (solid-color PNGs, no real game files) as a zip, imports it, and checks what the game reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { activePacks, hasPackSound, installPackFiles, packTile } from "../src/game/packs";
import { blockPackPaths, itemPackPaths, soundPackEvents } from "../src/game/packs/aliases";
import { buildPack } from "../src/game/packs/import";
import { newImg, type Img } from "../src/game/packs/img";
import { concatBytes, crc32, encodePng } from "../src/game/packs/png";
import { readZip } from "../src/game/packs/zip";
import { BLOCK_TEXTURE_KEYS, blockTileSize, claudeBlockTexture, paintBlockTexture } from "../src/game/textures/index";
import { packBlockTile } from "../src/game/textures/pack-derived";
import { packItemTile } from "../src/game/textures/items";
import { pickPackClip, type PackLookup } from "../src/game/audio/pack-sounds";
import type { PackSound } from "../src/game/packs";

const enc = new TextEncoder();

function solid(w: number, h: number, rgba: number[]): Img {
  const img = newImg(w, h);
  for (let i = 0; i < w * h; i++) img.data.set(rgba, i * 4);
  return img;
}

// Vertical strip of 16x16 frames, frame n filled with colors[n].
function strip(colors: number[][]): Img {
  const img = newImg(16, 16 * colors.length);
  colors.forEach((c, f) => {
    for (let i = 0; i < 256; i++) img.data.set(c, (f * 256 + i) * 4);
  });
  return img;
}

// Stored (method 0) zip with a central directory, enough for readZip.
function zip(files: Record<string, Uint8Array>): Uint8Array {
  const locals: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const n = enc.encode(name), crc = crc32(data);
    const lh = new Uint8Array(30 + n.length), lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, n.length, true);
    lh.set(n, 30);
    const ch = new Uint8Array(46 + n.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, offset, true);
    ch.set(n, 46);
    locals.push(lh, data);
    central.push(ch);
    offset += lh.length + data.length;
  }
  const cd = concatBytes(central);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, central.length, true);
  ev.setUint16(10, central.length, true);
  ev.setUint32(12, cd.length, true);
  ev.setUint32(16, offset, true);
  return concatBytes([...locals, cd, end]);
}

const px = (img: Img, x = 0, y = 0) => [...img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4)];
const RED = [255, 0, 0, 255], GREEN = [0, 255, 0, 255], BLUE = [0, 0, 255, 255], GRAY = [128, 128, 128, 255];

async function fakePack(): Promise<Map<string, Uint8Array>> {
  const T = "Fake Pack/assets/minecraft/textures/";
  const chest = solid(64, 64, BLUE);
  for (let y = 0; y < 14; y++) for (let x = 14; x < 28; x++) chest.data.set(GREEN, (y * 64 + x) * 4);
  const bytes = zip({
    "Fake Pack/pack.mcmeta": enc.encode(JSON.stringify({ pack: { pack_format: 34, description: "§aTest §rpack" } })),
    "Fake Pack/pack.png": await encodePng(solid(16, 16, RED)),
    [`${T}block/stone.png`]: await encodePng(solid(32, 32, RED)),
    [`${T}block/grass.png`]: await encodePng(solid(16, 16, GRAY)),
    [`${T}block/oak_log_top.png`]: await encodePng(solid(16, 16, GREEN)),
    [`${T}block/sand.png`]: await encodePng(strip([BLUE, RED, GREEN])),
    [`${T}block/gravel.png`]: await encodePng(strip([BLUE, RED, GREEN])),
    [`${T}block/gravel.png.mcmeta`]: enc.encode(JSON.stringify({ animation: { frames: [2, 0, 1] } })),
    [`${T}item/iron_ingot.png`]: await encodePng(solid(16, 16, GREEN)),
    [`${T}item/scute.png`]: await encodePng(solid(16, 16, BLUE)),
    [`${T}entity/chest/normal.png`]: await encodePng(chest),
    "Fake Pack/assets/minecraft/sounds.json": enc.encode(JSON.stringify({ "block.chest.open": { sounds: ["block/chest/open1"] } })),
    "Fake Pack/assets/minecraft/sounds/block/chest/open1.ogg": new Uint8Array([79, 103, 103, 83]),
    "Fake Pack/assets/minecraft/models/block/stone.json": enc.encode("{}"),
  });
  const raw = await readZip(bytes, () => true);
  const { meta, files } = await buildPack("Fake Pack.zip", raw, false);
  assert.equal(meta.name, "Fake Pack");
  assert.equal(meta.description, "Test pack");
  assert.ok(meta.icon && meta.icon.length > 0, "pack.png kept as the icon");
  assert.ok(!files.has("models/block/stone.json"), "only textures, sounds and fonts are kept");
  return files;
}

test("pack import maps vanilla file names to game texture keys", async () => {
  const files = await fakePack();
  await installPackFiles(["fake"], [files]);
  assert.deepEqual(activePacks(), ["fake"]);

  // Same name: block/stone.png -> key "stone", kept at 32x32 for the chunk atlas.
  const stone = packBlockTile("stone");
  assert.ok(stone);
  assert.equal(stone.w, 32);
  assert.deepEqual(px(stone), RED);
  assert.equal(blockTileSize(), 32);
  // Sprite consumers get a 16x16 nearest-neighbor copy.
  const s16 = paintBlockTexture("stone");
  assert.equal(s16.length, 16 * 16 * 4);
  assert.deepEqual([...s16.subarray(0, 4)], RED);
  assert.deepEqual([...s16.subarray(s16.length - 4)], RED);

  assert.deepEqual(px(packBlockTile("oak_log_top")!), GREEN);
  // Renamed in 1.20.3: an older pack's block/grass.png reaches short_grass.
  assert.deepEqual(px(packBlockTile("short_grass")!), GRAY);
  // Chest faces come from the entity sheet: the lid top is uv 14,0.
  const lid = packBlockTile("chest_top");
  assert.ok(lid);
  assert.deepEqual(px(lid), GREEN);
  assert.equal(packBlockTile("trapped_chest_top"), null, "no trapped chest sheet in the pack");

  // Keys with no pack file keep the procedural texture.
  assert.equal(packBlockTile("dirt"), null);
  assert.deepEqual(paintBlockTexture("dirt"), claudeBlockTexture("dirt"));

  assert.deepEqual(px(packItemTile("iron_ingot")!), GREEN);
  assert.deepEqual(px(packItemTile("turtle_scute")!), BLUE, "1.20.5 rename: item/scute.png reaches turtle_scute");
  assert.equal(packItemTile("gold_ingot"), null);

  assert.ok(hasPackSound("block.chest.open"));
  assert.ok(!hasPackSound("block.chest.close"));
});

test("animated strips use their first frame, or the first frame the .mcmeta lists", async () => {
  await installPackFiles(["fake"], [await fakePack()]);
  const sand = packTile("block/sand");
  assert.ok(sand);
  assert.equal(sand.w, 16);
  assert.equal(sand.h, 16);
  assert.deepEqual(px(sand), BLUE);
  assert.deepEqual(px(sand, 15, 15), BLUE);
  assert.deepEqual(px(packTile("block/gravel")!), GREEN);
});

test("removing every pack falls back to procedural art", async () => {
  await installPackFiles([], []);
  assert.equal(packBlockTile("stone"), null);
  assert.equal(blockTileSize(), 16);
});

test("alias lists try the game key first", () => {
  for (const k of BLOCK_TEXTURE_KEYS) assert.equal(blockPackPaths(k)[0], `block/${k}`);
  assert.deepEqual(blockPackPaths("dirt_path_top"), ["block/dirt_path_top", "block/grass_path_top"]);
  assert.deepEqual(blockPackPaths("chain"), ["block/chain", "block/iron_chain"]);
  assert.deepEqual(itemPackPaths("iron_ingot"), ["item/iron_ingot"]);
  assert.deepEqual(soundPackEvents("block.stone.break"), ["block.stone.break"]);
  assert.deepEqual(soundPackEvents("random.click"), ["random.click", "ui.button.click"]);
});

test("pack sounds win by event name, with legacy names as a fallback", () => {
  const buf = { duration: 1 } as AudioBuffer;
  const entry: PackSound = { buffer: buf, volume: 0.5, pitch: 1, weight: 1, attenuation_distance: 16, stream: false };
  const look: PackLookup = (e) => (e === "ui.button.click" || e === "entity.sheep.ambient" ? [entry] : null);
  assert.equal(pickPackClip(look, "entity.sheep.ambient")?.buffer, buf);
  assert.equal(pickPackClip(look, "random.click")?.volume, 0.5);
  assert.equal(pickPackClip(look, "entity.cow.ambient"), null);
});
