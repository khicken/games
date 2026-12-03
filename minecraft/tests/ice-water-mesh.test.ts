// Run: npx tsx --test tests/ice-water-mesh.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { meshSection } from "../src/game/mesh/mesher";
import { blockId } from "../src/game/blocks/registry";
import { layerOf } from "../src/game/mesh/tables";
import "../src/game/textures/index";

const PAD = 18;
const at = (x: number, y: number, z: number) => ((y + 1) * PAD + z + 1) * PAD + x + 1;

// Translucent quad count per atlas layer name.
function quads(cells: Array<[number, number, number, string]>) {
  const blocks = new Uint16Array(PAD ** 3);
  for (const [x, y, z, n] of cells) blocks[at(x, y, z)] = blockId(n);
  const light = new Uint8Array(PAD ** 3).fill(0xf0);
  const out = meshSection({ cx: 0, sy: 4, cz: 0, blocks, light, biomes: new Uint8Array(PAD * PAD) });
  const lay = out.translucent?.attributes.aLayer.array ?? new Float32Array(0);
  const count = new Map<number, number>();
  for (let i = 0; i < lay.length; i += 8) count.set(lay[i], (count.get(lay[i]) ?? 0) + 1);
  return (name: string) => count.get(layerOf(name)) ?? 0;
}
const water = (f: (n: string) => number) => f("water_still") + f("water_flow");

test("water draws no face against ice, ice still draws its face against water", () => {
  const next = quads([[5, 5, 5, "ice"], [6, 5, 5, "water"]]);
  const alone = quads([[6, 5, 5, "water"]]);
  assert.equal(next("ice"), 6);
  assert.equal(water(alone) - water(next), 1);
});

test("water under ice has no top surface", () => {
  const under = quads([[5, 6, 5, "ice"], [5, 5, 5, "water"]]);
  const alone = quads([[5, 5, 5, "water"]]);
  assert.equal(water(alone) - water(under), 2);
  assert.equal(under("ice"), 6);
});

test("ice next to ice is culled", () => {
  assert.equal(quads([[5, 5, 5, "ice"], [6, 5, 5, "ice"]])("ice"), 6);
});
