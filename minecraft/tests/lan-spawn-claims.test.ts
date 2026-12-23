// Run: npx tsx --test tests/lan-spawn-claims.test.ts
// What a guest may ask the host to spawn. The legitimate cases are the calls the guest client really makes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hostRig, invOf, STONE } from "./host-rig";

type Rig = Awaited<ReturnType<typeof hostRig>>;
const at = { x: 1.5, y: 65, z: 0.5 };
const spawn = (r: Rig, type: string, data: Record<string, unknown> = {}, pos = at) => r.send({ t: "spawn", type, ...pos, vel: [0, 0, 0], yaw: 0, pitch: 0, data });

async function rig(o: Parameters<typeof hostRig>[0] = {}, run: (r: Rig) => void) {
  const r = await hostRig(o);
  try {
    run(r);
  } finally {
    r.link.dispose();
  }
}

test("a guest cannot create items, XP or other things no player action spawns", () =>
  rig({}, (r) => {
    spawn(r, "item", { stack: { item: "netherite_block", count: 64 }, pickupDelay: 0 });
    spawn(r, "xp_orb", { value: 100000 });
    spawn(r, "falling_block", { state: STONE });
    spawn(r, "lightning_bolt");
    spawn(r, "fireball", { power: 50 });
    spawn(r, "area_effect_cloud", { potion: "harming" });
    for (const t of ["item", "xp_orb", "falling_block", "lightning_bolt", "fireball", "area_effect_cloud"]) assert.equal(r.entities(t).length, 0, t);
  }));

test("a guest cannot prime TNT out of nothing", () =>
  rig({}, (r) => {
    spawn(r, "tnt", { fuse: 1 });
    assert.equal(r.entities("tnt").length, 0);
  }));

test("lighting a TNT block primes it once, with the normal fuse", () =>
  rig({ inventory: invOf(["flint_and_steel", 1]) }, (r) => {
    r.blocks.set("1,65,0", r.block("tnt"));
    // What the client sends for flint and steel on TNT: the block goes, then the primed TNT.
    r.send({ t: "set", dim: "overworld", x: 1, y: 65, z: 0, s: 0, f: 3 });
    spawn(r, "tnt", { fuse: 80 });
    spawn(r, "tnt", { fuse: 80 });
    assert.equal(r.entities("tnt").length, 1);
    assert.equal(r.entities("tnt")[0].data.fuse, 80);
    // Past the small budget for cheap items, only the broken block itself could pay for this drop.
    r.send({ t: "drop", stack: { item: "dirt", count: 4 }, ...at });
    r.send({ t: "drop", stack: { item: "tnt", count: 1 }, ...at });
    assert.deepEqual(r.entities("item").map((e) => (e.data.stack as { item: string }).item), ["dirt"], "the lit block is not also an item");
  }));

test("thrown things need the item, and each throw uses one", () =>
  rig({ inventory: invOf(["ender_pearl", 1], ["splash_potion", 1], { item: "lingering_potion", count: 1, data: { potion: "poison" } }) }, (r) => {
    spawn(r, "experience_bottle", { owner: "player", item: { item: "experience_bottle", count: 1 } });
    spawn(r, "potion", { owner: "player", item: { item: "splash_potion", count: 1, data: { potion: "harming" } }, potion: "harming" });
    assert.equal(r.entities("experience_bottle").length, 0);
    assert.equal(r.entities("potion").length, 0, "a water bottle does not become harming");

    spawn(r, "ender_pearl", { owner: "player", item: { item: "ender_pearl", count: 1 } });
    spawn(r, "potion", { owner: "player", item: { item: "splash_potion", count: 1 } });
    spawn(r, "potion", { owner: "player", item: { item: "lingering_potion", count: 1, data: { potion: "poison" } }, potion: "poison", lingering: true });
    assert.equal(r.entities("ender_pearl").length, 1);
    assert.deepEqual(r.entities("potion").map((e) => [e.data.potion, e.data.lingering]), [[undefined, undefined], ["poison", true]]);
  }));

test("cheap throwables the host has not heard of yet still work, a few at a time", () =>
  rig({}, (r) => {
    // Crafted in the 2x2 grid and thrown before the next inventory sync.
    spawn(r, "eye_of_ender", { owner: "player" });
    spawn(r, "snowball", { owner: "player", item: { item: "snowball", count: 1 } });
    assert.equal(r.entities("eye_of_ender").length, 1);
    assert.equal(r.entities("snowball").length, 1);
    for (let i = 0; i < 8; i++) spawn(r, "egg", { owner: "player" });
    assert.ok(r.entities("egg").length <= 3, "the budget runs out");
  }));

test("placed entities need their item and cannot smuggle contents", () =>
  rig({ inventory: invOf(["oak_chest_boat", 1], ["bamboo_raft", 1], ["item_frame", 1], ["armor_stand", 1], ["chest_minecart", 1], ["end_crystal", 1]) }, (r) => {
    const loot = [{ item: "netherite_block", count: 64 }];
    spawn(r, "chest_boat", { wood: "oak", items: loot });
    spawn(r, "boat", { wood: "bamboo" });
    spawn(r, "item_frame", { face: 1, x: 1, y: 65, z: 0, item: loot[0] });
    spawn(r, "armor_stand", { face: 1, x: 1, y: 65, z: 0, armor: loot });
    spawn(r, "chest_minecart", { items: loot });
    spawn(r, "end_crystal", { face: 1, x: 1, y: 65, z: 0 });
    for (const t of ["chest_boat", "boat", "item_frame", "armor_stand", "chest_minecart", "end_crystal"]) {
      const [e] = r.entities(t);
      assert.ok(e, t);
      assert.ok(!JSON.stringify(e.data).includes("netherite"), `${t} kept client contents`);
    }
    assert.equal(r.entities("chest_boat")[0].data.wood, "oak");
    assert.equal(r.entities("item_frame")[0].data.face, 1);
    spawn(r, "end_crystal", { face: 1, x: 1, y: 65, z: 0 });
    spawn(r, "painting", { face: 1, x: 1, y: 65, z: 0 });
    assert.equal(r.entities("end_crystal").length, 1, "one crystal, one item");
  }));

test("spawn eggs, buckets, golems and infested blocks keep working without client data", () =>
  rig({ inventory: invOf(["copper_golem_spawn_egg", 1], ["cod_bucket", 1]) }, (r) => {
    spawn(r, "copper_golem");
    spawn(r, "cod");
    spawn(r, "silverfish", { held: "netherite_sword", items: [{ item: "netherite_block", count: 64 }] });
    assert.equal(r.entities("copper_golem").length, 1);
    assert.equal(r.entities("cod").length, 1);
    assert.equal(r.entities("silverfish").length, 1);
    assert.ok(!JSON.stringify(r.entities("silverfish")[0].data).includes("netherite"));
  }));

test("an axe on a copper golem statue still wakes the golem", () =>
  rig({ inventory: invOf(["iron_axe", 1]) }, (r) => {
    spawn(r, "copper_golem", { oxidation: 0, waxed: false, persistent: true });
    assert.equal(r.entities("copper_golem").length, 0, "no statue, no golem");
    r.blocks.set("1,65,0", r.block("copper_golem_statue"));
    r.send({ t: "set", dim: "overworld", x: 1, y: 65, z: 0, s: 0, f: 3 });
    spawn(r, "copper_golem", { oxidation: 0, waxed: false, persistent: true });
    assert.equal(r.entities("copper_golem").length, 1);
    assert.equal(r.entities("copper_golem")[0].data.persistent, true);
  }));

test("fireworks: from the hand, from a charged crossbow, and no oversized ones", () =>
  rig({ inventory: invOf(["firework_rocket", 3], { item: "crossbow", count: 1, data: { charged: true, projectile: "firework_rocket" } }) }, (r) => {
    r.send({ t: "equip", eq: { held: "crossbow", off: null, armor: [null, null, null, null] } });
    const star = { shape: "large_ball", colors: ["red"] };
    spawn(r, "firework_rocket", { flight: 1, explosions: [star] });
    spawn(r, "firework_rocket", { flight: 2, attached: "player", owner: "player" });
    spawn(r, "firework_rocket", { owner: "player", shotAtAngle: true, explosions: Array(500).fill(star), flight: 99 });
    const all = r.entities("firework_rocket");
    assert.equal(all.length, 3);
    assert.equal(all[1].data.attached, "player");
    assert.equal(all[2].data.shotAtAngle, true);
    assert.equal((all[2].data.explosions as unknown[]).length, 7);
    assert.equal(all[2].data.flight, 3);
  }));

test("a fishing cast needs a rod", async () => {
  await rig({}, (r) => {
    spawn(r, "fishing_bobber", { owner: "player", lure: 0, luck: 0 });
    assert.equal(r.entities("fishing_bobber").length, 0);
  });
  await rig({ inventory: invOf({ item: "fishing_rod", count: 1, ench: { lure: 3 } }) }, (r) => {
    spawn(r, "fishing_bobber", { owner: "player", lure: 3, luck: 0 });
    spawn(r, "fishing_bobber", { owner: "player", lure: 3, luck: 0 });
    assert.equal(r.entities("fishing_bobber").length, 2);
    assert.equal(r.entities("fishing_bobber")[0].data.lure, 3);
  });
});

test("creative and cheating guests are not limited", async () => {
  for (const o of [{ gameMode: "creative" as const }, { cheats: true }])
    await rig(o, (r) => {
      spawn(r, "tnt", { fuse: 80 });
      spawn(r, "boat", { wood: "oak" });
      assert.equal(r.entities("tnt").length, 1);
      assert.equal(r.entities("boat").length, 1);
    });
});
