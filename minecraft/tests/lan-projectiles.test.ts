// Run: npx tsx --test tests/lan-projectiles.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { Body, Entity, GameCtx, PlayerApi } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { blockId } from "../src/game/blocks/registry";
import { tickArrow } from "../src/game/entities/projectiles";
import { setPvpHook } from "../src/game/net/pvp-hook";

const STONE = blockId("stone");

const body = (x: number, y: number, z: number, width: number, height: number): Body => ({
  pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), width, height,
  onGround: true, inWater: false, inLava: false, onClimbable: false, horizontalCollision: false, fallDistance: 0, stepHeight: 0.6,
});

// An arrow shot by the host player at two other players in a line; shot() records every landed hit.
function rig(pierce: number) {
  const players = [body(0, 64, -5, 0.6, 1.8), body(0, 64, -8, 0.6, 1.8)].map((b) => ({ body: b, dead: false, gameMode: "survival", yaw: 0 }) as unknown as PlayerApi);
  const host = { body: body(500, 64, 500, 0.6, 1.8), dead: false, gameMode: "survival", yaw: 0, damageFrom: null } as unknown as PlayerApi;
  const hits: number[] = [];
  const ctx = {
    world: {
      dim: "overworld", getBlock: (_x: number, y: number) => (y < 60 ? STONE : 0), isLoaded: () => true, raycast: () => null,
      getSkyLight: () => 0, getBlockLight: () => 0, collide: () => [], getBiome: () => ({ precipitation: "none" }),
    },
    player: host, inventory: { slots: [], add: () => null }, rules: { difficulty: "normal" }, random: () => 0.5, emit() {}, time: { tick: 0, rain: 0 }, behaviors: {},
    entities: { near: (_x: number, _y: number, _z: number, _r: number, out: Entity[]) => out, get: () => undefined, damage() {}, knockback() {} },
  } as unknown as GameCtx;
  setPvpHook(ctx, { pick: () => null, attack() {}, targets: () => players, shot: (_c, t) => void hits.push(players.indexOf(t)) });
  const arrow = { id: 1, type: "arrow", age: 10, yaw: 0, pitch: 0, dead: false, effects: [], body: body(0, 65, 0, 0.5, 0.5), data: { damage: 2, owner: "player", pierce } } as unknown as Entity;
  arrow.body.vel.set(0, 0, -3);
  return { arrow, ctx, hits };
}

function fly(r: ReturnType<typeof rig>) {
  for (let i = 0; i < 12 && !r.arrow.data._remove; i++) tickArrow(r.arrow, r.ctx);
}

test("an arrow without piercing stops in the first player", () => {
  const r = rig(0);
  fly(r);
  assert.deepEqual(r.hits, [0]);
  assert.equal(r.arrow.data._remove, true);
});

test("a Piercing I arrow passes through one player and stops in the second", () => {
  const r = rig(1);
  fly(r);
  assert.deepEqual(r.hits, [0, 1], "each player is hit once");
  assert.equal(r.arrow.data._remove, true);
});

test("a Piercing II arrow hits both players and flies on", () => {
  const r = rig(2);
  fly(r);
  assert.deepEqual(r.hits, [0, 1]);
  assert.ok(!r.arrow.data._remove, "it still has a pierce left");
});
