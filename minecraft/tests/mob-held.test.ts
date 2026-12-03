// Run: npx tsx --test tests/mob-held.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { Entity, GameCtx } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { mobDef } from "../src/game/entities/registry";
import { drownedThrow } from "../src/game/entities/hostile/zombie";

class FakeCanvas {
  constructor(public width: number, public height: number) {}
  getContext() {
    const w = this.width, h = this.height;
    const image = (iw = w, ih = h) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) });
    return new Proxy({ canvas: this }, {
      get: (t, k) => {
        if (k in t) return (t as Record<string | symbol, unknown>)[k];
        if (k === "getImageData" || k === "createImageData") return (_a?: number, _b?: number, cw?: number, ch?: number) => image(cw ?? (typeof _a === "number" ? _a : w), ch ?? (typeof _b === "number" ? _b : h));
        if (k === "measureText") return () => ({ width: 0 });
        return () => undefined;
      },
      set: () => true,
    });
  }
}
(globalThis as Record<string, unknown>).OffscreenCanvas ??= FakeCanvas;

let nextId = 1;
function mob(type: string, data: Record<string, unknown> = {}): Entity {
  const d = mobDef(type)!;
  return {
    id: nextId++, type, yaw: 0, pitch: 0, headYaw: 0, health: d.maxHealth, maxHealth: d.maxHealth, age: 100, dead: false, hurtTicks: 0, effects: [], data,
    body: {
      pos: new THREE.Vector3(0, 64, 0), vel: new THREE.Vector3(), width: d.width, height: d.height,
      onGround: true, inWater: false, inLava: false, onClimbable: false, horizontalCollision: false, fallDistance: 0, stepHeight: 0.6,
    },
  } as unknown as Entity;
}

function ctx(difficulty: string): GameCtx {
  const world = { dim: "overworld", getBlock: () => 0, getSkyLight: () => 0, getBlockLight: () => 0, isLoaded: () => true, raycast: () => null };
  return {
    world, player: { body: { pos: new THREE.Vector3(50, 64, 50), width: 0.6, height: 1.8 }, eye() { return this.body.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); }, dead: false, gameMode: "survival", effects: [] }, inventory: { slots: [], add: () => null },
    rules: { difficulty }, random: Math.random, emit: () => {}, time: { tick: 0, rain: 0, dayTime: 13000 }, behaviors: {}, entities: { spawn: () => null, dropItem: () => null, list: () => [] },
  } as unknown as GameCtx;
}

// Rolls the held item the way a spawn does: one tick of the mob's own AI.
function rolled(type: string, difficulty = "normal", data: Record<string, unknown> = {}): Entity {
  const e = mob(type, { ...data });
  try {
    mobDef(type)!.tick(e, ctx(difficulty));
  } catch {
    /* only the spawn roll matters */
  }
  return e;
}

function shownItems(e: Entity): number {
  const m = mobDef(e.type)!.createModel();
  m.animate(e, 0.5, 0, 0);
  let n = 0;
  m.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.matrixAutoUpdate === false && o.visible && o.parent?.name === "right_arm") n++;
  });
  return n;
}

const N = 4000;
const rate = (type: string, difficulty: string, pick: (e: Entity) => boolean, data: Record<string, unknown> = {}) => {
  let c = 0;
  for (let i = 0; i < N; i++) if (pick(rolled(type, difficulty, data))) c++;
  return c / N;
};

test("drowned: 15% trident, 3.75% fishing rod, 3% nautilus shell off hand", () => {
  const tri = rate("drowned", "normal", (e) => e.data.held === "trident");
  assert.ok(tri > 0.12 && tri < 0.18, `trident rate ${tri}`);
  const rod = rate("drowned", "normal", (e) => e.data.held === "fishing_rod");
  assert.ok(rod > 0.02 && rod < 0.055, `rod rate ${rod}`);
  const shell = rate("drowned", "normal", (e) => e.data.offhand === "nautilus_shell");
  assert.ok(shell > 0.02 && shell < 0.042, `shell rate ${shell}`);
  assert.equal(rate("drowned", "normal", (e) => e.data.held === "iron_sword" || e.data.held === "iron_shovel"), 0);
});

test("converted drowned never get a trident", () => {
  assert.equal(rate("drowned", "normal", (e) => e.data.held === "trident", { converted: true }), 0);
});

test("zombie and husk: iron sword or shovel at 1% (easy/normal) and 5% (hard), else empty", () => {
  for (const type of ["zombie", "husk"]) {
    const easy = rate(type, "easy", (e) => e.data.held === "iron_sword" || e.data.held === "iron_shovel");
    assert.ok(easy > 0.003 && easy < 0.02, `${type} easy ${easy}`);
    const hard = rate(type, "hard", (e) => e.data.held === "iron_sword" || e.data.held === "iron_shovel");
    assert.ok(hard > 0.035 && hard < 0.07, `${type} hard ${hard}`);
    assert.equal(rate(type, "hard", (e) => e.data.held === "trident"), 0);
    for (let i = 0; i < 200; i++) {
      const e = rolled(type, "normal");
      assert.equal(shownItems(e) > 0, !!e.data.held);
    }
  }
});

test("fixed loadouts", () => {
  const want: Record<string, string[]> = {
    skeleton: ["bow"], stray: ["bow"], bogged: ["bow"], wither_skeleton: ["stone_sword"], pillager: ["crossbow"], vindicator: ["iron_axe"],
    piglin: ["golden_sword", "crossbow"],
  };
  for (const [type, items] of Object.entries(want)) {
    for (let i = 0; i < 100; i++) {
      const e = rolled(type);
      const got = (e.data.held as string | undefined) ?? items[0];
      assert.ok(items.includes(got), `${type} holds ${got}`);
      assert.equal(shownItems(e), 1, `${type} shows its item`);
    }
  }
});

test("mobs with no held item render none", () => {
  for (const type of ["creeper", "spider", "cow", "enderman", "witch", "husk", "zombie", "drowned", "evoker", "ravager", "villager"]) {
    if (!mobDef(type)) continue;
    const e = mob(type, { held: "" });
    assert.equal(shownItems(e), 0, `${type} draws nothing`);
  }
});

test("a drowned throws a trident only while holding one", () => {
  for (const [held, thrown] of [["trident", true], ["", false], ["fishing_rod", false], ["iron_sword", false], [undefined, false]] as const) {
    const spawned: string[] = [];
    const c = ctx("normal");
    (c.entities as unknown as { spawn: (t: string) => null }).spawn = (t: string) => (spawned.push(t), null);
    const e = mob("drowned", { held });
    const target = { pos: new THREE.Vector3(6, 64, 0), vel: new THREE.Vector3(), height: 1.8, width: 0.6 };
    assert.equal(drownedThrow(e, c, target), thrown, `held=${held}`);
    assert.equal(spawned.includes("trident"), thrown, `held=${held}`);
  }
});

test("a drowned shows a nautilus shell in its left hand only when it holds one", () => {
  for (const [offhand, shown] of [["nautilus_shell", 1], ["", 0]] as const) {
    const m = mobDef("drowned")!.createModel();
    m.animate(mob("drowned", { held: "", offhand }), 0.5, 0, 0);
    let n = 0;
    m.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.matrixAutoUpdate === false && o.visible && o.parent?.name === "left_arm") n++;
    });
    assert.equal(n, shown);
  }
});
