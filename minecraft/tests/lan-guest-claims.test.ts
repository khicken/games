// Run: npx tsx --test tests/lan-guest-claims.test.ts
// Explosions a guest claims.
import { test } from "node:test";
import assert from "node:assert/strict";
import { stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { hostRig } from "./host-rig";

type Rig = Awaited<ReturnType<typeof hostRig>>;
async function rig(o: Parameters<typeof hostRig>[0], run: (r: Rig) => void) {
  const r = await hostRig(o);
  try {
    run(r);
  } finally {
    r.link.dispose();
  }
}

const boom = (r: Rig, power = 5) => r.send({ t: "explode", x: 1.5, y: 64.5, z: 0.5, power, fire: true });
const clear = (r: Rig, dim: "overworld" | "nether", x: number) => r.send({ t: "set", dim, x, y: 64, z: 0, s: 0, f: 3 });

test("a guest cannot blow up a spot with no bed or anchor", () =>
  rig({}, (r) => {
    boom(r);
    assert.equal(r.exploded.length, 0);
  }));

for (const dim of ["overworld", "nether"] as const) {
  // What the client sends when a bed or anchor is used where it explodes: the block goes, then the blast.
  const name = dim === "nether" ? "red_bed" : "respawn_anchor";
  test(`using a ${name} in the ${dim} still explodes, once`, () =>
    rig({ dim }, (r) => {
      r.blocks.set("1,64,0", stateOf(blockId(name), dim === "nether" ? 4 : 2));
      if (dim === "nether") r.blocks.set("2,64,0", stateOf(blockId(name), 0));
      clear(r, dim, 1);
      if (dim === "nether") clear(r, dim, 2);
      boom(r, 99);
      boom(r);
      assert.equal(r.exploded.length, 1);
      assert.equal(r.exploded[0].power, 5);
      // Past the small budget for cheap items, only the broken block itself could pay for this drop.
      for (const stack of [{ item: "dirt", count: 4 }, { item: name, count: 1 }]) r.send({ t: "drop", stack, x: 1.5, y: 64.5, z: 0.5 });
      assert.deepEqual(r.entities("item").map((e) => (e.data.stack as { item: string }).item), ["dirt"], "the block that blew up is not also an item");
    }));
}

test("breaking a bed in the overworld does not allow an explosion", () =>
  rig({}, (r) => {
    r.blocks.set("1,64,0", stateOf(blockId("red_bed"), 4));
    clear(r, "overworld", 1);
    boom(r);
    assert.equal(r.exploded.length, 0);
  }));

test("a cheating guest may still explode anywhere", () =>
  rig({ cheats: true }, (r) => {
    boom(r);
    assert.equal(r.exploded.length, 1);
  }));
