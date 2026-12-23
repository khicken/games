// Run: npx tsx --test tests/lan-death-screen.test.ts
// A guest who dies with a container open: the host closes it and drops the held stack.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hostRig, invOf } from "./host-rig";

test("a dead guest's container closes, drops the held stack and takes no more clicks", async () => {
  const r = await hostRig({ inventory: invOf(["dirt", 7]) });
  const lastView = () => r.got("view").at(-1)!;
  const dirt = () => r.entities("item").length;
  try {
    r.blocks.set("1,64,0", r.block("crafting_table"));
    r.send({ t: "open", kind: "crafting_table", at: { x: 1, y: 64, z: 0 } });
    const slot = lastView().view!.groups.flatMap((g) => g.slots).find((s) => s.stack)!.index;
    r.send({ t: "click", i: slot, c: "left" });
    assert.equal(lastView().view!.cursor?.count, 7);
    r.send({ t: "dmg", amount: 1000, source: "void" });
    // The guest's own screen asks to close as it dies; it has dropped its inventory, so no copy may come back.
    r.send({ t: "close" });
    assert.equal(lastView().view, null);
    assert.equal(lastView().inv, undefined);
    assert.equal(dirt(), 1, "the held stack is on the ground");
    r.send({ t: "respawn", ask: true });
    const sent = r.got("view").length;
    r.send({ t: "click", i: slot, c: "left" });
    assert.equal(r.got("view").at(-1)!.view, null);
    assert.ok(r.got("view").length <= sent + 1);
    assert.equal(dirt(), 1);
  } finally {
    r.link.dispose();
  }
});
