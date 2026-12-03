// Run: npx tsx --test tests/lan-targeting.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { nearestTargetable, type Candidate } from "../src/game/net/host-rules";

const at = (who: string, x: number, ok = true): Candidate<string> => ({ who, pos: new THREE.Vector3(x, 0, 0), ok });
const mob = new THREE.Vector3(0, 0, 0);

test("mobs go for the nearest player they can target", () => {
  assert.equal(nearestTargetable([at("host", 2), at("bob", 10)], mob), "host");
  assert.equal(nearestTargetable([at("host", 10), at("bob", 2)], mob), "bob");
});

test("a creative host nearby does not hide a survival client", () => {
  assert.equal(nearestTargetable([at("host", 2, false), at("bob", 10)], mob), "bob");
});

test("nobody targetable gives null", () => {
  assert.equal(nearestTargetable([at("host", 2, false), at("bob", 3, false)], mob), null);
  assert.equal(nearestTargetable([], mob), null);
});

test("a container screen closes when its block is gone, its mob dies or the player walks off", async () => {
  const { containerGone } = await import("../src/game/net/host-rules");
  assert.equal(containerGone(undefined, 54, undefined, true), false);
  assert.equal(containerGone(undefined, 61, undefined, true), false, "a furnace lighting up changes its id");
  assert.equal(containerGone(undefined, 0, undefined, true), true, "chest broken");
  assert.equal(containerGone(undefined, 54, undefined, false), true, "too far");
  assert.equal(containerGone(7, 0, { dead: false }, true), false);
  assert.equal(containerGone(7, 0, { dead: true }, true), true, "horse died");
  assert.equal(containerGone(7, 0, undefined, true), true, "mob gone");
});

test("a rejected edit sends the block entity back too", async () => {
  const { correction } = await import("../src/game/net/host-rules");
  const sign = { x: 1, y: 2, z: 3, type: "sign", data: { text: ["hi"] } };
  assert.deepEqual(correction("overworld", 1, 2, 3, 77, sign), { t: "blocks", dim: "overworld", list: [1, 2, 3, 77], be: [{ x: 1, y: 2, z: 3, be: sign }] });
  assert.equal((correction("overworld", 1, 2, 3, 0, undefined) as { be: { be: unknown }[] }).be[0].be, null);
});

test("remote chat cannot carry formatting codes or fake lines", async () => {
  const { cleanChat } = await import("../src/game/net/protocol");
  assert.equal(cleanChat("hello \u00a74red\n<Host> hi\r\u0000", 256), "hello 4red<Host> hi");
  assert.equal(cleanChat("x".repeat(500), 256).length, 256);
  assert.equal(cleanChat(undefined, 9), "undefined");
});
