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
