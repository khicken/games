// Run: npx tsx --test tests/lan-guest-claims.test.ts
// Explosions, respawns and shields a guest claims.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Entity } from "../src/game/contracts";
import { stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { makeBody } from "../src/game/player/physics";
import { F } from "../src/game/net/protocol";
import { hostRig, invOf } from "./host-rig";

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

test("respawn does nothing for a living guest", () =>
  rig({}, (r) => {
    r.guest.damage(6, "mob");
    const hurt = r.health();
    assert.ok(hurt < 20);
    for (const ask of [false, true]) r.send({ t: "respawn", ask });
    assert.equal(r.health(), hurt);
    r.send({ t: "move", x: 0.5, y: 64, z: 0.5, yaw: 0, pitch: 0, f: F.dead, sw: 0, dim: "overworld", tp: 0 });
    r.send({ t: "respawn", ask: false });
    assert.equal(r.health(), hurt, "claiming to be dead first changes nothing");
  }));

test("a dead guest respawns with full health and gets a spot when it asks", () =>
  rig({}, (r) => {
    r.guest.damage(100, "void");
    assert.equal(r.got("die").length, 1);
    r.send({ t: "respawn", ask: true });
    assert.equal(r.health(), 20);
    assert.equal(r.got("respawned").length, 1);
    r.guest.damage(3, "void");
    r.send({ t: "respawn", ask: true }); // a late retry of the same respawn
    assert.equal(r.health(), 17);
  }));

test("a guest who left dead respawns after rejoining", () =>
  rig({ player: { dead: true, health: 0 } }, (r) => {
    r.send({ t: "respawn", ask: false });
    assert.equal(r.health(), 20);
  }));

const arrowFromFront = (r: Rig) => {
  const body = makeBody(0.5, 0.5);
  body.pos.set(0.5, 65, -2);
  r.guest.damage(5, "arrow", { id: 99, type: "arrow", body, data: {} } as unknown as Entity);
};
const block = (r: Rig) => r.send({ t: "pst", eff: [], abs: 0, max: 20, block: true, gm: "survival" });
const equip = (r: Rig, held: string | null, off: string | null = null) => r.send({ t: "equip", eq: { held, off, armor: [null, null, null, null] } });

test("a guest with no shield cannot block", async () => {
  await rig({}, (r) => {
    block(r);
    arrowFromFront(r);
    assert.ok(r.health() < 20);
  });
  // Claims to hold one the host has never seen.
  await rig({}, (r) => {
    block(r);
    equip(r, "shield");
    arrowFromFront(r);
    assert.ok(r.health() < 20);
  });
});

test("a shield blocks in either hand, enchanted or not, in the order the client sends", async () => {
  const shields: [Parameters<typeof invOf>[0], "held" | "off"][] = [
    [["shield", 1], "held"],
    [{ item: "shield", count: 1, ench: { unbreaking: 3 } }, "off"],
  ];
  for (const [stack, hand] of shields)
    await rig({ inventory: invOf(stack) }, (r) => {
      // pst goes out before equip on the same tick.
      block(r);
      equip(r, hand === "held" ? "shield" : null, hand === "off" ? "shield" : null);
      arrowFromFront(r);
      assert.equal(r.health(), 20);
      equip(r, "stick");
      arrowFromFront(r);
      assert.ok(r.health() < 20, "putting the shield away ends the block");
    });
});
