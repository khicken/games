// Run: npx tsx --test tests/net-move.test.ts
// "Random glitches jump my position back": a client moving over a jittery link while the host corrects or teleports it.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Dim } from "../src/game/contracts";
import { createMover, createTpApplier } from "../src/game/net/host-move";
import { MOVE_SQ_PER_TICK, moveOk } from "../src/game/net/host-rules";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

class V {
  constructor(public x = 0, public y = 64, public z = 0) {}
  set(x: number, y: number, z: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
}

type Tp = { t: "tp"; id: number; dim: Dim; x: number; y: number; z: number };
type Move = { x: number; y: number; z: number; tp: number; dim: Dim };

// The host before this fix: a 16 block window per move and a fresh unnumbered teleport for every rejected move.
function oldHost(pos: V) {
  let at = 0;
  return {
    teleport: (x: number, y: number, z: number, _tick: number): Tp => (pos.set(x, y, z), { t: "tp", id: 0, dim: "overworld", x, y, z }),
    move(m: Move, tick: number): Tp | null {
      const ticks = Math.max(1, tick - at);
      const limit = Math.max((ticks + 4) * 4, 16);
      if (Math.hypot(m.x - pos.x, m.z - pos.z) > limit || Math.abs(m.y - pos.y) > limit) return { t: "tp", id: 0, dim: "overworld", x: pos.x, y: pos.y, z: pos.z };
      pos.set(m.x, m.y, m.z);
      at = tick;
      return null;
    },
  };
}

function newHost(pos: V) {
  const mv = createMover(pos, 0);
  return {
    teleport: (x: number, y: number, z: number, tick: number) => mv.teleport(x, y, z, "overworld", tick),
    mover: mv,
    move(m: Move, tick: number): Tp | null {
      return mv.move(m.x, m.y, m.z, m.dim, m.tp, tick, false, () => false).send;
    },
  };
}

interface Run {
  applied: number; // teleports the client applied
  snapBacks: number; // times the client was put back somewhere it had already left
  sent: number;
  hostEnd: V;
  clientEnd: V;
}

// 20 Hz client and host, an ordered link with one-way latency 40-200 ms, and a host stall (a chunk-gen hitch) at 3 s.
// step(tick) gives the client's motion that tick. The host teleports the player at tpAt, if set.
function simulate(host: ReturnType<typeof newHost> | ReturnType<typeof oldHost>, hostPos: V, step: (tick: number, p: V) => void, opts: { tpAt?: number; tpTo?: V; seed?: number } = {}): Run {
  const r = rng(opts.seed ?? 1);
  const lat = () => 40 + r() * 160;
  const client = new V(hostPos.x, hostPos.y, hostPos.z);
  const tps = createTpApplier();
  const up: { at: number; m: Move }[] = [];
  const down: { at: number; m: Tp }[] = [];
  let upLast = 0, downLast = 0;
  const visited: V[] = [];
  let applied = 0, snapBacks = 0, sent = 0, hostTick = 0;
  const toClient = (now: number, m: Tp) => {
    sent++;
    downLast = Math.max(downLast, now + lat());
    down.push({ at: downLast, m });
  };
  for (let now = 0; now < 8000; now += 5) {
    if (now % 50 === 0) {
      if (!(now >= 3000 && now < 3600)) hostTick++;
      if (opts.tpAt !== undefined && now === opts.tpAt) toClient(now, host.teleport(opts.tpTo!.x, opts.tpTo!.y, opts.tpTo!.z, hostTick));
      const tick = now / 50;
      step(tick, client);
      if (tick % 4 === 0) visited.push(new V(client.x, client.y, client.z));
      upLast = Math.max(upLast, now + lat());
      up.push({ at: upLast, m: { x: client.x, y: client.y, z: client.z, tp: tps.ack, dim: "overworld" } });
    }
    while (up.length && up[0].at <= now) {
      const tp = host.move(up.shift()!.m, hostTick);
      if (tp) toClient(now, tp);
    }
    while (down.length && down[0].at <= now) {
      const m = down.shift()!.m;
      // The old client applied every teleport it got.
      if (m.id === 0 || tps.take(m, "overworld")) {
        const far = Math.hypot(m.x - client.x, m.z - client.z) > 2;
        if (applied > 0 && far && visited.some((v) => Math.hypot(v.x - m.x, v.z - m.z) < 1)) snapBacks++;
        applied++;
        visited.push(new V(m.x, m.y, m.z));
        client.set(m.x, m.y, m.z);
      }
    }
  }
  return { applied, snapBacks, sent, hostEnd: hostPos, clientEnd: client };
}

// Sprint-jumping east with knockback every few seconds, a long fall, a glide and a chorus fruit hop.
function rough(seed: number) {
  const r = rng(seed);
  let vy = 0;
  return (tick: number, p: V) => {
    let dx = 0.28 + (r() - 0.5) * 0.05;
    if (tick % 60 === 30) dx += 1.4; // knockback with a sprint hit
    if (tick > 40 && tick < 60) vy = Math.max(-3.92, vy - 0.08) * 0.98; // falling from a pillar
    else vy = tick % 12 === 0 ? 0.42 : Math.max(-0.5, vy - 0.08);
    if (tick > 70 && tick < 100) dx = 3.3; // elytra dive
    if (tick === 110) p.set(p.x + 8, p.y + 8, p.z + 8); // chorus fruit
    p.set(p.x + dx, Math.max(-60, p.y + vy), p.z + (r() - 0.5) * 0.2);
  };
}

test("normal movement over a jittery link with a host stall is never corrected", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const pos = new V();
    const run = simulate(newHost(pos), pos, rough(seed), { seed });
    assert.equal(run.sent, 0, `seed ${seed}: no correction`);
    assert.ok(Math.hypot(pos.x - run.clientEnd.x, pos.z - run.clientEnd.z) < 30, "the host keeps up");
  }
});

test("a host teleport is applied once and moves in flight do not drag the player back", () => {
  const before = new V();
  const glide = (_: number, p: V) => p.set(p.x + 3.3, p.y, p.z);
  const old = simulate(oldHost(before), before, glide, { tpAt: 2000, tpTo: new V(0, 64, 60), seed: 9 });
  assert.ok(old.sent > 1, `old host: corrections for every move in flight (${old.sent})`);
  assert.ok(old.snapBacks > 0, `old host: the client was snapped back ${old.snapBacks} times`);

  for (const seed of [9, 10, 11]) {
    const pos = new V();
    const run = simulate(newHost(pos), pos, glide, { tpAt: 2000, tpTo: new V(0, 64, 60), seed });
    assert.equal(run.sent, 1, "one teleport");
    assert.equal(run.applied, 1);
    assert.equal(run.snapBacks, 0);
    assert.equal(run.clientEnd.z, 60);
    assert.ok(Math.abs(pos.x - run.clientEnd.x) < 15, `host and client agree (${pos.x} vs ${run.clientEnd.x})`);
  }
});

test("a real violation is corrected once; later moves wait for the ack", () => {
  const pos = new V();
  const run = simulate(newHost(pos), pos, (tick, p) => p.set(p.x + (tick === 40 ? 50 : 0.28), p.y, p.z), { seed: 3 });
  assert.equal(run.sent, 1, "one correction, not one per move in flight");
  assert.equal(run.applied, 1);
  assert.ok(run.clientEnd.x < 160 * 0.28, "the client went back to where the host had it");
  assert.ok(Math.abs(pos.x - run.clientEnd.x) < 5);
});

test("the move limit is Java's 100 blocks squared per tick", () => {
  assert.equal(MOVE_SQ_PER_TICK, 100);
  assert.equal(moveOk(15, 0, 0, 1, false), true, "a knockback-boosted sprint-jump and more");
  assert.equal(moveOk(0, -3.92 * 20, 0, 20, false), true, "terminal velocity for a second");
  assert.equal(moveOk(8, 8, 8, 1, false), true, "chorus fruit");
  assert.equal(moveOk(50, 0, 0, 1, false), false);
  assert.equal(moveOk(0, 500, 0, 1, false), false);
});

test("a dimension change frees the next move and drops a teleport meant for the old dimension", () => {
  const pos = new V(8, 70, 8);
  const mv = createMover(pos, 0);
  const tp = mv.teleport(8, 70, 8, "overworld", 1);
  mv.arrive(2);
  const r = mv.move(100, 30, 100, "nether", 0, 3, false, () => false);
  assert.equal(r.ok, true, "portal arrival at another height is accepted");
  assert.equal(r.send, null);
  assert.equal(mv.waiting, 0);
  const c = createTpApplier();
  assert.equal(c.take(tp, "nether"), false, "an overworld teleport is not applied in the Nether");
  assert.equal(c.ack, tp.id, "but it is acked");
});

test("the client applies each teleport once, in order, and a teleport carries no rotation", () => {
  const c = createTpApplier();
  const a: Tp = { t: "tp", id: 1, dim: "overworld", x: 1, y: 2, z: 3 };
  const b: Tp = { t: "tp", id: 2, dim: "overworld", x: 4, y: 5, z: 6 };
  assert.equal(c.take(a, "overworld"), true);
  assert.equal(c.take(a, "overworld"), false, "a resent teleport is not applied again");
  assert.equal(c.take(b, "overworld"), true);
  assert.equal(c.take(a, "overworld"), false, "a stale one is ignored");
  assert.deepEqual(Object.keys(createMover(new V(), 0).teleport(0, 0, 0, "overworld", 0)).sort(), ["dim", "id", "t", "x", "y", "z"]);
});

test("an unacked teleport is resent with the same id", () => {
  const pos = new V();
  const mv = createMover(pos, 0);
  const tp = mv.teleport(10, 64, 0, "overworld", 0);
  assert.equal(mv.move(0.3, 64, 0, "overworld", 0, 5, false, () => false).send, null);
  const again = mv.move(0.3, 64, 0, "overworld", 0, 25, false, () => false).send;
  assert.equal(again?.id, tp.id);
  assert.equal(mv.move(10.2, 64, 0, "overworld", tp.id, 26, false, () => false).ok, true);
  assert.equal(pos.x, 10.2);
});
