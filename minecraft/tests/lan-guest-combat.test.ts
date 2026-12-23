// Run: npx tsx --test tests/lan-guest-combat.test.ts
// Mob melee against a guest, and whether the host thinks a guest is dead.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Entity, GameCtx, PlayerApi } from "../src/game/contracts";
import { meleeAttack } from "../src/game/entities/combat";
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

// A zombie one block in front of the guest (yaw 0 looks toward -z) swings at it.
function swing(r: Rig, age: number) {
  const body = makeBody(0.6, 1.95);
  body.pos.set(0.5, 64, -0.5);
  const zombie = { id: 99, type: "zombie", body, data: {}, age } as unknown as Entity;
  r.guest.body.vel.set(0, 0, 0);
  const ctx = { ...r.ctx, player: r.guest, inventory: (r.guest as PlayerApi & { inv: GameCtx["inventory"] }).inv } as GameCtx;
  assert.equal(meleeAttack(zombie, ctx, 3), true);
  return r.guest.body.vel.length();
}

test("a hit on a guest pushes it", () => rig({}, (r) => assert.ok(swing(r, 100) > 0)));

test("a second swing during the invulnerability frames does not push", () =>
  rig({}, (r) => {
    swing(r, 100);
    assert.equal(swing(r, 200), 0);
  }));

test("a swing into a raised shield does not push", () =>
  rig({ inventory: invOf(["shield", 1]) }, (r) => {
    r.send({ t: "equip", eq: { held: "shield", off: null, armor: [null, null, null, null] } });
    r.send({ t: "pst", eff: [], abs: 0, max: 20, block: true, gm: "survival" });
    assert.equal(swing(r, 100), 0);
    assert.equal(r.health(), 20);
  }));

test("a living guest cannot declare itself dead to dodge mobs", () =>
  rig({}, (r) => {
    r.send({ t: "move", x: 0.5, y: 64, z: 0.5, yaw: 0, pitch: 0, f: F.dead | F.ground, sw: 0, dim: "overworld", tp: 0 });
    assert.equal(r.guest.dead, false);
    const body = makeBody(0.6, 1.95);
    body.pos.set(0.5, 64, -3);
    const pick = (r.ctx as GameCtx & { playerFor(e: Entity): PlayerApi | null }).playerFor({ body, data: {} } as unknown as Entity);
    assert.equal(pick, r.guest);
  }));

test("a dead guest is dead to the host and its swings do nothing", () =>
  rig({}, (r) => {
    const cow = r.ctx.entities.spawn("cow", 1.5, 64, 0.5)!;
    r.guest.damage(100, "void");
    assert.equal(r.guest.dead, true);
    const health = cow.health;
    r.send({ t: "hit", id: cow.id, amount: 5, source: "player" });
    assert.equal(cow.health, health);
  }));
