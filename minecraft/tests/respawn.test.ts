// Run: npx tsx --test tests/respawn.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { AIR, MIN_Y, stateOf } from "../src/game/contracts";
import { blockDef, blockId } from "../src/game/blocks/registry";
import { OBSTRUCTED, chooseRespawn, columnSpot, type RespawnOpts, type SpawnWorld } from "../src/game/player/respawn";

const GROUND = 64;

// A flat grass world with room to edit blocks. Columns outside the box are not loaded.
function flat(box = 120) {
  const blocks = new Map<string, number>();
  const k = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const grass = stateOf(blockId("grass_block"));
  const w: SpawnWorld & { set(x: number, y: number, z: number, s: number): void } = {
    getBlock: (x, y, z) => blocks.get(k(x, y, z)) ?? (y <= GROUND && y > MIN_Y && Math.abs(x) <= box && Math.abs(z) <= box ? grass : AIR),
    topY(x, z) {
      let y = 200;
      while (y > MIN_Y && w.getBlock(x, y, z) === AIR) y--;
      return y;
    },
    ready: (x, z) => Math.abs(Math.floor(x)) <= box && Math.abs(Math.floor(z)) <= box,
    set: (x, y, z, s) => void blocks.set(k(x, y, z), s),
  };
  return w;
}

const opts = (over: Partial<RespawnOpts> = {}): RespawnOpts => ({ radius: 10, spread: true, allowSet: false, rand: Math.random, ...over });
const WS = { x: 0, z: 0 };
const at = (w: SpawnWorld) => ({ world: w }) as never;

function isSafe(w: SpawnWorld, [x, y, z]: [number, number, number]) {
  const bx = Math.floor(x), bz = Math.floor(z);
  assert.ok(blockDef(w.getBlock(bx, y - 1, bz)).solid, "solid floor");
  for (const dy of [0, 1]) assert.ok(!blockDef(w.getBlock(bx, y + dy, bz)).solid, "air above");
  const n = blockDef(w.getBlock(bx, y - 1, bz)).name;
  assert.ok(n !== "water" && n !== "lava");
  assert.ok(y > MIN_Y + 1);
}

function placeBed(w: ReturnType<typeof flat>, x: number, z: number) {
  const bed = blockId("red_bed");
  w.set(x, GROUND + 1, z, stateOf(bed, 0));
  w.set(x + 1, GROUND + 1, z, stateOf(bed, 0));
}

test("a player with its own bed respawns beside that bed, not at the world spawn", () => {
  const w = flat();
  placeBed(w, 80, 80);
  const c = chooseRespawn(at(w), { x: 80, y: GROUND + 1, z: 80, bed: true }, WS, opts());
  assert.ok(c.spot, "found a spot");
  assert.ok(Math.hypot(c.spot![0] - 80, c.spot![2] - 80) <= 3, "next to the bed");
  assert.equal(c.msg, undefined);
  assert.equal(c.spawn, undefined, "the bed stays");
  isSafe(w, c.spot!);
});

test("a missing bed sends the player to the world spawn with the obstructed message and clears the bed", () => {
  const w = flat();
  const c = chooseRespawn(at(w), { x: 80, y: GROUND + 1, z: 80, bed: true }, WS, opts());
  assert.equal(c.msg, OBSTRUCTED);
  assert.equal(OBSTRUCTED, "You have no home bed or charged respawn anchor, or it was obstructed");
  assert.equal(c.spawn, null);
  assert.ok(c.spot && Math.abs(c.spot[0]) <= 11 && Math.abs(c.spot[2]) <= 11);
  isSafe(w, c.spot!);
});

test("world spawn respawn spreads inside the radius and never lands in water, trees or air", () => {
  const w = flat();
  const water = stateOf(blockId("water"));
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) w.set(x, GROUND, z, water);
  const leaves = stateOf(blockId("oak_leaves"));
  for (let x = 5; x <= 10; x++) for (let z = -10; z <= 10; z++) w.set(x, GROUND + 2, z, leaves);
  const seen = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const c = chooseRespawn(at(w), undefined, WS, opts());
    assert.ok(c.spot);
    const [x, y, z] = c.spot!;
    assert.ok(Math.abs(x - 0.5) <= 10.5 && Math.abs(z - 0.5) <= 10.5, "within spawnRadius");
    assert.ok(!(Math.abs(Math.floor(x)) <= 4 && Math.abs(Math.floor(z)) <= 4), "not in the lake");
    assert.ok(!(Math.floor(x) >= 5 && Math.floor(x) <= 10), "not under leaves");
    assert.equal(y, GROUND + 1);
    isSafe(w, c.spot!);
    seen.add(`${Math.floor(x)},${Math.floor(z)}`);
  }
  assert.ok(seen.size > 20, "spread over many columns");
});

test("radius 0 lands on the spawn column and a flooded spawn finds the nearest dry land", () => {
  const w = flat();
  const c = chooseRespawn(at(w), undefined, { x: 7, z: 7 }, opts({ radius: 0 }));
  assert.deepEqual(c.spot, [7.5, GROUND + 1, 7.5]);
  const water = stateOf(blockId("water"));
  for (let x = 0; x <= 14; x++) for (let z = 0; z <= 14; z++) w.set(x, GROUND, z, water);
  const d = chooseRespawn(at(w), undefined, { x: 7, z: 7 }, opts({ spread: false }));
  assert.ok(d.spot);
  isSafe(w, d.spot!);
});

test("unloaded terrain makes the host wait, and an empty column is never a spot", () => {
  const w = flat(5);
  assert.equal(columnSpot(w, 50, 50), null, "unloaded column");
  const c = chooseRespawn(at(w), undefined, { x: 500, z: 500 }, opts());
  assert.equal(c.spot, null);
  assert.deepEqual(c.wait, { x: 500, z: 500 });
  const bed = chooseRespawn(at(w), { x: 90, y: 65, z: 90, bed: true }, WS, opts());
  assert.deepEqual(bed.wait, { x: 90, z: 90 }, "the bed chunk has to load before the bed is judged");
  const hole = flat();
  for (let y = MIN_Y + 1; y <= GROUND; y++) hole.set(0, y, 0, AIR);
  assert.equal(columnSpot(hole, 0, 0), null);
});

test("a /spawnpoint counts only where cheats allow it", () => {
  const w = flat();
  const sp = { x: 30, y: GROUND + 1, z: 30, set: true };
  assert.deepEqual(chooseRespawn(at(w), sp, WS, opts({ allowSet: true })).spot, [30.5, GROUND + 1, 30.5]);
  const off = chooseRespawn(at(w), sp, WS, opts());
  assert.ok(off.spot && Math.abs(off.spot[0]) <= 11, "world spawn without cheats");
});
