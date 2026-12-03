// Run: npx tsx --test tests/net-ride.test.ts
// A LAN client rides a boat: the host seats it, steers the boat from the client's input and does not correct it.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Aabb, Entity, GameCtx } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { makeBody } from "../src/game/player/physics";
import "../src/game/entities/mob-list";
import { BOAT } from "../src/game/entities/vehicles/boat";
import { dismountPlayer, rider } from "../src/game/entities/riding";
import { createMover } from "../src/game/net/host-move";
import { createRide, rideInput } from "../src/game/net/host-ride";

const STONE = blockId("stone");
const WATER = blockId("water");

function pool() {
  const getBlock = (x: number, y: number, z: number) => {
    if (y < 60) return STONE;
    if (y <= 62 && Math.abs(x) < 40 && Math.abs(z) < 40) return WATER;
    return 0;
  };
  return {
    getBlock,
    isLoaded: () => true,
    collide(box: Aabb, out: Aabb[]) {
      out.length = 0;
      for (let x = Math.floor(box.minX); x <= Math.floor(box.maxX); x++)
        for (let y = Math.floor(box.minY) - 1; y <= Math.floor(box.maxY); y++)
          for (let z = Math.floor(box.minZ); z <= Math.floor(box.maxZ); z++)
            if (getBlock(x, y, z) === STONE) out.push({ minX: x, minY: y, minZ: z, maxX: x + 1, maxY: y + 1, maxZ: z + 1 });
      return out;
    },
  };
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

function setup() {
  const host = { vehicle: null as number | null, gameMode: "survival", dead: false, sneaking: false, flying: false };
  const ctx = {
    world: pool(),
    player: host,
    rules: {},
    random: () => 0.5,
    emit: () => {},
    entities: { dropItem: () => {}, near: (_x: number, _y: number, _z: number, _r: number, out: Entity[]) => out, get: () => undefined },
  } as unknown as GameCtx;
  const body = makeBody(BOAT.width, BOAT.height, 0);
  body.pos.set(0.5, 62.5, 0.5);
  const boat = { id: 7, type: "boat", body, yaw: 0, pitch: 0, headYaw: 0, health: 4, maxHealth: 4, age: 0, dead: false, hurtTicks: 0, effects: [], data: { wood: "oak" } } as unknown as Entity;
  const proxy = { vehicle: null as number | null, gameMode: "survival", dead: false, sneaking: false, flying: false };
  return { ctx, boat, proxy, host };
}

const steer = (forward: number, strafe = 0) => rideInput({ forward, strafe, jump: false, sprint: false, yaw: 0, pitch: 0, jumpCharge: 0 });

test("client mounts, rides without correction, and dismounts", () => {
  const { ctx, boat, proxy } = setup();
  const pos = new V(0.5, 63, 3);
  const mover = createMover(pos, 0);
  const ride = createRide();
  let tick = 0;

  const real = ctx.player;
  (ctx as { player: unknown }).player = proxy;
  assert.ok(BOAT.onInteract!(boat, ctx, null as never));
  (ctx as { player: unknown }).player = real;
  assert.equal(proxy.vehicle, boat.id);
  assert.ok(ride.board(boat, 1, null));
  assert.equal(ride.id, boat.id);

  const start = boat.body.pos.z;
  for (let i = 0; i < 40; i++) {
    tick++;
    ride.steer(boat, steer(1));
    assert.ok(rider(ctx, boat), "the vehicle reads the client's steering");
    BOAT.tick!(boat, ctx);
    ride.seat(ctx, boat, pos);
    assert.equal(ride.lost(boat), false);
  }
  assert.ok(Math.abs(boat.body.pos.z - start) > 1, "the boat moved on the client's input");
  assert.ok(Math.hypot(pos.x - boat.body.pos.x, pos.z - boat.body.pos.z) < 1, "the rider stays in the seat");

  // The client's last position is far behind the boat: with the ride over, the move is taken, not answered with a teleport.
  ride.leave(boat);
  proxy.vehicle = null;
  mover.arrive(tick);
  const mv = mover.move(pos.x + 30, pos.y, pos.z + 30, "overworld", 0, tick + 1, false, () => false);
  assert.ok(mv.ok);
  assert.equal(mv.send, null);
  assert.equal(boat.data._netRider, undefined);
  assert.equal(boat.data._ctl, undefined);
  assert.equal(rider(ctx, boat), null);
});

test("an occupied vehicle refuses a second rider", () => {
  const { boat, host } = setup();
  const a = createRide(), b = createRide();
  assert.ok(a.board(boat, 1, null));
  assert.equal(b.board(boat, 2, null), false);
  a.leave(boat);
  assert.ok(b.board(boat, 2, null));
  b.leave(boat);
  host.vehicle = boat.id;
  assert.equal(a.board(boat, 1, host.vehicle), false, "the host rides it");
});

test("a vehicle that throws its rider off ends the ride", () => {
  const { ctx, boat } = setup();
  const ride = createRide();
  ride.board(boat, 1, null);
  assert.equal(ride.lost(boat), false);
  dismountPlayer(ctx, boat);
  assert.equal(ctx.player.vehicle, null);
  assert.ok(ride.lost(boat));
  assert.ok(ride.lost(undefined));
});

test("steering from the network is bounded", () => {
  const i = rideInput({ forward: 50, strafe: -9, jump: "yes", sprint: true, yaw: NaN, pitch: 99, jumpCharge: 5 });
  assert.deepEqual([i.forward, i.strafe, i.jump, i.sprint, i.yaw, i.pitch, i.jumpCharge], [0, 0, false, true, 0, 0, 0]);
  const j = rideInput({ forward: 1, strafe: -1, pitch: 1, jumpCharge: 0.5 });
  assert.deepEqual([j.forward, j.strafe, j.pitch, j.jumpCharge], [1, -1, 1, 0.5]);
});

test("a horse jump pulse survives a second steer before the host tick", () => {
  const { boat } = setup();
  const ride = createRide();
  ride.board(boat, 1, null);
  ride.steer(boat, rideInput({ forward: 1, jumpCharge: 0.8 }));
  ride.steer(boat, rideInput({ forward: 1, jumpCharge: 0 }));
  assert.equal((boat.data._ctl as { jumpCharge: number }).jumpCharge, 0.8);
  ride.spend(boat);
  assert.equal((boat.data._ctl as { jumpCharge: number }).jumpCharge, 0);
  ride.steer(boat, rideInput({ forward: 1, jumpCharge: 0 }));
  assert.equal((boat.data._ctl as { jumpCharge: number }).jumpCharge, 0, "spent pulse does not repeat");
});
