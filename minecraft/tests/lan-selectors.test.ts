// Run: npx tsx --test tests/lan-selectors.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { GameCtx, PlayerApi } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { completeCommand, runCommand, setPlayerName } from "../src/game/ui/commands";

// A player stand-in: records teleports, effects and damage the way the host's proxy for a remote player does.
function fakePlayer(x: number, y: number, z: number) {
  const log = { tp: [] as number[][], fx: [] as string[] };
  const p = {
    body: { pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), width: 0.6, height: 1.8 },
    yaw: 0, pitch: 0, health: 20, maxHealth: 20, food: 20, saturation: 5, xpLevel: 0, gameMode: "survival", effects: [], dead: false,
    teleport(a: number, b: number, c: number) {
      p.body.pos.set(a, b, c);
      log.tp.push([a, b, c]);
    },
    addEffect(id: string) {
      log.fx.push(id);
    },
    damage() {
      p.health = 0;
      p.dead = true;
    },
    heal() {},
  };
  return { p: p as unknown as PlayerApi, log };
}

function world(me: PlayerApi, others: { name: string; player: PlayerApi }[], mob?: { x: number }) {
  const entities = mob ? [{ id: 9, type: "zombie", dead: false, data: {}, health: 20, maxHealth: 20, effects: [], body: { pos: new THREE.Vector3(mob.x, 64, 0), vel: new THREE.Vector3(), width: 0.6, height: 1.9 }, yaw: 0, pitch: 0 }] : [];
  const ctx = {
    player: me,
    rules: { cheats: true },
    random: Math.random,
    entities: { all: () => entities, get: () => undefined, damage: () => {} },
    netPlayers: () => [{ name: "Host", player: me }, ...others],
    netNames: () => others.map((o) => o.name),
  } as unknown as GameCtx;
  return { ctx, entities };
}

test("a name and @a reach a remote player, and /tp moves that player through its teleport (which the host sends as a tp message)", () => {
  setPlayerName("Host");
  const host = fakePlayer(0, 64, 0);
  const guest = fakePlayer(10, 64, 10);
  const { ctx } = world(host.p, [{ name: "Alex", player: guest.p }]);

  assert.deepEqual(runCommand(ctx, "/tp Alex 1 70 2"), ["Teleported Alex to 1.500000, 70.000000, 2.500000"]);
  assert.deepEqual(guest.log.tp, [[1.5, 70, 2.5]]);
  assert.deepEqual(host.log.tp, [], "the sender stays put");

  runCommand(ctx, "/tp @a 5 64 5");
  assert.equal(guest.log.tp.length, 2, "@a includes the remote player");
  assert.equal(host.log.tp.length, 1);

  guest.p.body.pos.set(40, 64, 0);
  runCommand(ctx, "/tp @a[distance=30..] 0 64 0");
  assert.equal(guest.log.tp.length, 3, "a moved remote player is found at its new position");

  guest.p.body.pos.set(3, 64, 3);
  runCommand(ctx, "/tp @s Alex");
  assert.deepEqual(host.log.tp.at(-1), [3, 64, 3], "tp to a remote player goes to where it is now");
});

test("/effect, /kill and unknown names behave on remote players", () => {
  setPlayerName("Host");
  const host = fakePlayer(0, 64, 0);
  const guest = fakePlayer(4, 64, 0);
  const { ctx } = world(host.p, [{ name: "Alex", player: guest.p }]);
  assert.match(runCommand(ctx, "/effect give Alex speed 10")[0], /Applied effect Speed to Alex/);
  assert.deepEqual(guest.log.fx, ["speed"]);
  assert.deepEqual(host.log.fx, []);
  assert.match(runCommand(ctx, "/kill @p[name=Alex]")[0], /Killed Alex/);
  assert.equal(guest.p.dead, true);
  assert.equal(host.p.dead, false);
  assert.match(runCommand(ctx, "/tp Bob 0 0 0")[0], /No entity was found/);
  assert.match(runCommand(ctx, "/give Bob stone")[0], /No player was found/);
});

test("@e finds remote players and mobs together, and suggestions list current players", () => {
  setPlayerName("Host");
  const host = fakePlayer(0, 64, 0);
  const guest = fakePlayer(4, 64, 0);
  const { ctx, entities } = world(host.p, [{ name: "Alex", player: guest.p }], { x: 8 });
  runCommand(ctx, "/tp @e[type=zombie] 1 65 1");
  assert.equal(entities[0].body.pos.x, 1.5);
  runCommand(ctx, "/tp @e[type=player,distance=1..] 0 80 0");
  assert.equal(guest.log.tp.length, 1);
  assert.ok(completeCommand(ctx, "/tp Al").includes("/tp Alex"));
});

// A host handle like the real one: records what would be sent to that player's machine.
function fakeHandle(p: PlayerApi) {
  const slots: ({ item: string; count: number } | null)[] = [{ item: "stone", count: 10 }, { item: "dirt", count: 3 }, ...Array(38).fill(null)];
  const sent: string[] = [];
  const handle = {
    inv: () => ({ slots, setSlot: (i: number, s: { item: string; count: number } | null) => void (slots[i] = s) }),
    commit: () => void sent.push("inv"),
    stats: () => void sent.push("stats"),
    mode: (m: string) => {
      (p as unknown as { gameMode: string }).gameMode = m;
      sent.push(`gm:${m}`);
    },
    adv: (give: boolean, ids: string[]) => {
      sent.push(`adv:${give}:${ids.length}`);
      return ids.slice(0, 2);
    },
  };
  return { handle, slots, sent };
}

function netWorld(me: PlayerApi, others: { name: string; player: PlayerApi; h: ReturnType<typeof fakeHandle> }[]) {
  const { ctx } = world(me, others);
  const c = ctx as unknown as Record<string, unknown>;
  c.inventory = { slots: [{ item: "stone", count: 1 }], setSlot() {} };
  c.netPlayer = (p: PlayerApi) => others.find((o) => o.player === p)?.h.handle ?? null;
  return ctx;
}

test("/gamemode with a target changes that player through the host and reports it by name", () => {
  setPlayerName("Host");
  const host = fakePlayer(0, 64, 0);
  const a = fakePlayer(1, 64, 0), b = fakePlayer(2, 64, 0);
  const ha = fakeHandle(a.p), hb = fakeHandle(b.p);
  const ctx = netWorld(host.p, [{ name: "Alex", player: a.p, h: ha }, { name: "Bo", player: b.p, h: hb }]);
  assert.deepEqual(runCommand(ctx, "/gamemode creative Alex"), ["Set Alex's game mode to Creative Mode"]);
  assert.deepEqual(ha.sent, ["gm:creative"]);
  assert.equal(host.p.gameMode, "survival", "the sender is untouched");
  assert.deepEqual(runCommand(ctx, "/gamemode creative @a"), ["Set own game mode to Creative Mode", "Set Bo's game mode to Creative Mode"]);
  assert.deepEqual(hb.sent, ["gm:creative"]);
  assert.deepEqual(ha.sent, ["gm:creative"], "Alex already had it");
});

test("/xp with a target changes each target, and the host sends the result", () => {
  setPlayerName("Host");
  const host = fakePlayer(0, 64, 0);
  const a = fakePlayer(1, 64, 0), b = fakePlayer(2, 64, 0);
  const ha = fakeHandle(a.p), hb = fakeHandle(b.p);
  const ctx = netWorld(host.p, [{ name: "Alex", player: a.p, h: ha }, { name: "Bo", player: b.p, h: hb }]);
  assert.deepEqual(runCommand(ctx, "/xp add Alex 5 levels"), ["Gave 5 experience levels to Alex"]);
  assert.equal(a.p.xpLevel, 5);
  assert.equal(host.p.xpLevel, 0);
  assert.deepEqual(ha.sent, ["stats"]);
  assert.deepEqual(runCommand(ctx, "/xp set @a[name=!Host] 3 levels"), ["Set 3 experience levels on 2 players"]);
  assert.deepEqual([a.p.xpLevel, b.p.xpLevel], [3, 3]);
  assert.deepEqual(runCommand(ctx, "/xp query Bo levels"), ["Bo has 3 experience levels"]);
});

test("/clear with a target takes items from that player and sends the inventory", () => {
  setPlayerName("Host");
  const host = fakePlayer(0, 64, 0);
  const a = fakePlayer(1, 64, 0);
  const ha = fakeHandle(a.p);
  const ctx = netWorld(host.p, [{ name: "Alex", player: a.p, h: ha }]);
  assert.deepEqual(runCommand(ctx, "/clear Alex stone 4"), ["Removed 4 item(s) from player Alex"]);
  assert.equal(ha.slots[0]?.count, 6);
  assert.deepEqual(ha.sent, ["inv"]);
  assert.deepEqual(runCommand(ctx, "/clear Alex dirt 0"), ["Found 3 matching item(s) on player Alex"]);
  assert.deepEqual(ha.sent, ["inv"], "a count-only query changes nothing");
  assert.deepEqual(runCommand(ctx, "/clear Alex"), ["Removed 9 item(s) from player Alex"]);
});

test("/advancement with a target goes to that player's machine", () => {
  setPlayerName("Host");
  const host = fakePlayer(0, 64, 0);
  const a = fakePlayer(1, 64, 0);
  const ha = fakeHandle(a.p);
  const ctx = netWorld(host.p, [{ name: "Alex", player: a.p, h: ha }]);
  const out = runCommand(ctx, "/advancement grant Alex only story/root");
  assert.equal(ha.sent.length, 1);
  assert.match(out[0], /to Alex$/);
});
