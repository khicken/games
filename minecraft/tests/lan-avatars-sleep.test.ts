// Run: npx tsx --test tests/lan-avatars-sleep.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanGear, gearOf, stackOf, useFlags, useKindOf } from "../src/game/net/avatar-gear";
import { isNightTime } from "../src/game/net/host-rules";
import { createPlacementRefunds } from "../src/game/net/predict";
import { F } from "../src/game/net/protocol";

test("dye, glint and trim reach the avatar through gearOf and stackOf", () => {
  const dyed = { item: "leather_chestplate", count: 1, data: { color: 0xff0000, trim: { pattern: "coast", material: "gold" } } };
  const sword = { item: "diamond_sword", count: 1, ench: { sharpness: 5 } };
  const x = gearOf(sword, [dyed, ...Array(35).fill(null), null, dyed, null, null, null]);
  assert.deepEqual(x[0], { g: 1 });
  assert.deepEqual(x[3], { c: 0xff0000, t: ["coast", "gold"] });
  assert.equal(x[2], null);
  const s = stackOf("leather_chestplate", x[3])!;
  assert.equal(s.data?.color, 0xff0000);
  assert.deepEqual(s.data?.trim, { pattern: "coast", material: "gold" });
  assert.ok(stackOf("diamond_sword", x[0])!.ench);
  assert.equal(stackOf(null, x[0]), null);
});

test("a client's gear claim is cut to numbers and short words", () => {
  const g = cleanGear([{ c: 1e9 }, { c: 255, g: 1 }, { t: ["coast", "<script>"] }, { t: ["a".repeat(40), "gold"] }, "x", { g: 2, c: 1.5 }])!;
  assert.equal(g.length, 6);
  assert.equal(g[0], null);
  assert.deepEqual(g[1], { c: 255, g: 1 });
  assert.equal(g[2], null);
  assert.equal(g[3], null);
  assert.equal(g[4], null);
  assert.equal(g[5], null);
  assert.equal(cleanGear("nope"), undefined);
});

test("use flags carry a bow draw, a shield and gliding, and the avatar reads them back from the item", () => {
  const f = useFlags({ hand: "main", kind: "bow" }, false);
  assert.ok(f & F.use && !(f & F.useOff) && !(f & F.glide));
  assert.deepEqual(useKindOf(f, "bow", null), { hand: "main", kind: "bow" });
  const off = useFlags({ hand: "off", kind: "shield" }, true);
  assert.ok(off & F.use && off & F.useOff && off & F.glide);
  assert.deepEqual(useKindOf(off, "bow", "shield"), { hand: "off", kind: "shield" });
  assert.equal(useFlags({ hand: "main", kind: "eat" }, false), 0, "eating has no pose");
  assert.equal(useKindOf(F.use, "apple", null), null);
  assert.equal(useKindOf(0, "bow", null), null);
});

test("night is 12542 to 23459 ticks into the day, so /time set day ends it", () => {
  assert.ok(isNightTime(13000));
  assert.ok(isNightTime(23459));
  assert.ok(!isNightTime(23460));
  assert.ok(!isNightTime(1000));
  assert.ok(isNightTime(24000 * 3 + 14000));
});

test("a rejected placement gives its item back once, an accepted one does not", () => {
  const r = createPlacementRefunds();
  r.placed(1, 64, 1, 5, "stone", 0);
  assert.equal(r.settle(1, 64, 1, 5, 100), null, "the host echoed the block");
  r.placed(1, 64, 1, 5, "stone", 1000);
  assert.equal(r.settle(1, 64, 1, 0, 1100), "stone", "the host says air");
  assert.equal(r.settle(1, 64, 1, 0, 1200), null, "paid once");
  assert.equal(r.settle(9, 64, 9, 0, 1300), null, "no placement there");
});

test("both halves of a door refund one item, and an old placement is forgotten", () => {
  const r = createPlacementRefunds();
  r.placed(0, 64, 0, 7, "oak_door", 0);
  r.placed(0, 65, 0, 8, "oak_door", 0);
  assert.equal(r.settle(0, 64, 0, 0, 100), "oak_door");
  assert.equal(r.settle(0, 65, 0, 0, 100), null);
  r.placed(2, 64, 2, 5, "stone", 0);
  assert.equal(r.settle(2, 64, 2, 0, 9000), null, "too late to tell");
});
