// Run: npx tsx --test tests/glass-ao.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockId } from "../src/game/blocks/registry";
import { meshSection } from "../src/game/mesh/mesher";
import "../src/game/textures/index";

const PAD = 18;
const at = (x: number, y: number, z: number) => ((y + 1) * PAD + z + 1) * PAD + x + 1;

function floorAlphaNear(mid: string): number {
  const blocks = new Uint16Array(PAD ** 3);
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) blocks[at(x, 4, z)] = blockId("stone");
  blocks[at(5, 5, 5)] = blockId(mid);
  const light = new Uint8Array(PAD ** 3).fill(0xf0);
  const out = meshSection({ cx: 0, sy: 4, cz: 0, blocks, light, biomes: new Uint8Array(PAD * PAD) });
  const o = out.opaque!;
  const P = (o.attributes.aPos ?? o.attributes.position).array;
  const C = (o.attributes.aColor ?? o.attributes.color).array;
  let min = 255;
  for (let i = 0; i < P.length / 3; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (y === 5 && x >= 4 && x <= 7 && z >= 4 && z <= 7) min = Math.min(min, C[i * 4 + 3]);
  }
  return min;
}

test("glass casts no ambient occlusion onto neighbouring faces, stone and leaves do", () => {
  const stone = floorAlphaNear("stone");
  assert.ok(stone < 150, `stone should darken the floor, got ${stone}`);
  assert.ok(floorAlphaNear("oak_leaves") < 255);
  for (const g of ["glass", "tinted_glass", "white_stained_glass", "copper_grate"]) {
    assert.equal(floorAlphaNear(g), 255, g);
  }
});
