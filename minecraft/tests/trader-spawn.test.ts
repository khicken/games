// Run: npx tsx --test tests/trader-spawn.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { GameCtx } from "../src/game/contracts";
import { stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { newTraderState, tickTrader } from "../src/game/systems/villagers/trader-spawn";

function ctx(tick: number, rand: () => number, spawned: unknown[], rules: Record<string, unknown> = {}): GameCtx {
  const stone = stateOf(blockId("stone"));
  return {
    random: rand,
    rules,
    time: { tick },
    world: { isLoaded: () => true, topY: () => 64, getBlock: () => stone },
    player: { dead: false, body: { pos: new THREE.Vector3(0, 65, 0) } },
    entities: { spawn: (type: string, x: number, y: number, z: number, data: unknown) => (spawned.push({ type, x, y, z, data }), {}) },
  } as unknown as GameCtx;
}

test("wandering trader spawns after a day with the vanilla chance, within 48 blocks of the player", () => {
  const st = newTraderState();
  const out: { type: string; x: number; z: number; data: { natural?: boolean } }[] = [];
  for (let t = 1200; t < 24000; t += 1200) tickTrader(ctx(t, () => 0, out), st);
  assert.equal(out.length, 0, "no attempt before the first day passes");
  tickTrader(ctx(24000, () => 0, out), st);
  assert.equal(out.length, 1);
  assert.equal(out[0].type, "wandering_trader");
  assert.equal(out[0].data.natural, true);
  assert.ok(Math.abs(out[0].x) <= 49 && Math.abs(out[0].z) <= 49);
  assert.equal(st.chance, 25);
  assert.equal(st.delay, 24000);
});

test("a failed daily roll raises the chance by 25 up to 75, and doTraderSpawning=false stops attempts", () => {
  const st = newTraderState();
  const out: unknown[] = [];
  const never = () => 0.99;
  for (const want of [50, 75, 75]) {
    st.delay = 1200;
    tickTrader(ctx(1200, never, out), st);
    assert.equal(st.chance, want);
  }
  assert.equal(out.length, 0);
  const off = newTraderState();
  off.delay = 1200;
  tickTrader(ctx(1200, () => 0, out, { doTraderSpawning: false }), off);
  assert.equal(out.length, 0);
  assert.equal(off.chance, 25);
});
