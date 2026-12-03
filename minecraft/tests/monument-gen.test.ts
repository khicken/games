import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_Y, idOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { generateChunk } from "../src/game/worldgen/index";
import { overworldGen } from "../src/game/worldgen/overworld";
import { BI, isOcean } from "../src/game/worldgen/surface";
import { STRUCT, startIn, type Start } from "../src/game/worldgen/structure-grid";

const SEED = 1;
const Y0 = 39;

function findStart(): Start {
  for (let rx = -8; rx < 8; rx++) {
    for (let rz = -8; rz < 8; rz++) {
      const s = {} as Start;
      if (startIn(SEED, STRUCT.ocean_monument, rx, rz, s)) return s;
    }
  }
  throw new Error("no monument start");
}

const s = findStart();
const chunks = new Map<string, ReturnType<typeof generateChunk>>();
function block(x: number, y: number, z: number): number {
  const cx = x >> 4, cz = z >> 4, k = `${cx},${cz}`;
  let c = chunks.get(k);
  if (!c) chunks.set(k, (c = generateChunk(SEED, "overworld", cx, cz)));
  return idOf(c.blocks[((y - MIN_Y) << 8) | ((z & 15) << 4) | (x & 15)]);
}

const AIR = blockId("air"), WATER = blockId("water");
const PRIS = new Set(["prismarine", "prismarine_bricks", "dark_prismarine", "sea_lantern", "wet_sponge", "gold_block"].map(blockId));
const solid = (id: number) => id !== AIR && id !== WATER;

test("monument starts on deep ocean, with ocean or river across the footprint", () => {
  const { ow } = overworldGen(SEED);
  const deep = new Set([BI.deepOcean, BI.deepCold, BI.deepFrozen, BI.deepLukewarm]);
  assert.ok(deep.has(ow.biomeAt(s.x, s.z)), "deep ocean at the center");
  for (let a = -29; a <= 29; a += 7) {
    for (let b = -29; b <= 29; b += 7) {
      const bi = ow.biomeAt(s.x + a, s.z + b);
      assert.ok(isOcean(bi) || bi === BI.river || bi === BI.frozenRiver, `ocean or river at ${a},${b}`);
      assert.ok(ow.surfaceY(s.x + a, s.z + b) <= 48, `floor at ${a},${b} is low enough to clear`);
    }
  }
});

test("monument is 58 wide, 23 tall, flooded, grounded and not cut at chunk borders", () => {
  let pris = 0, lanterns = 0, maxY = -999, minY = 999;
  for (let x = s.x - 28; x <= s.x + 28; x++) {
    for (let z = s.z - 28; z <= s.z + 28; z++) {
      for (let y = Y0; y <= 61; y++) {
        const id = block(x, y, z);
        assert.notEqual(id, AIR, `no air pocket at ${x - s.x},${y},${z - s.z}`);
        if (PRIS.has(id)) {
          pris++;
          maxY = Math.max(maxY, y);
          minY = Math.min(minY, y);
          if (id === blockId("sea_lantern")) lanterns++;
        }
      }
      assert.ok(PRIS.has(block(x, Y0, z)), `base layer closed at ${x - s.x},${z - s.z}`);
      assert.ok(solid(block(x, Y0 - 1, z)), `not floating: solid under ${x - s.x},${z - s.z}`);
      for (let y = 62; y <= 63; y++) assert.ok(!PRIS.has(block(x, y, z)), "nothing pokes above the roof line");
    }
  }
  assert.equal(minY, Y0);
  assert.equal(maxY, Y0 + 22);
  assert.ok(pris > 8000, `enough prismarine (${pris})`);
  assert.ok(lanterns > 20, "sea lanterns");
  // Both outer edges of the footprint are built, so no chunk border dropped a wall.
  for (const [ax, az] of [[-28, -28], [28, -28], [-28, 28], [28, 28]]) assert.ok(PRIS.has(block(s.x + ax, Y0 + 2, s.z + az)));
});
