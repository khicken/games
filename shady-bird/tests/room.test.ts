import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COLORS, FLAG, JOB_KINDS, MAX_PLAYERS, TIMES, decodeSnap, encodePos,
  type ClientMsg, type GameEvent, type MapDef, type MapId, type PrivateState, type PublicState, type ServerMsg, type Pose, type Vec,
} from "../src/shared/contracts";
import { Room } from "../src/shared/room";

// ---------- a small map: four rooms around a square, with one tall wall ----------
const ring = Array.from({ length: 10 }, (_, i) => ({ x: Math.sin((i / 10) * Math.PI * 2) * 2.6, z: Math.cos((i / 10) * Math.PI * 2) * 2.6 }));
const names = ["Square", "Bakery", "Docks", "Clock Tower", "Garden", "Post Office"];
const zoneBox = [[-6, -6, 6, 6], [-20, -15, -6, -3], [6, -15, 20, -3], [-20, 3, -6, 15], [6, 3, 20, 15], [-6, 6, 6, 15]];
const zones = zoneBox.map(([x0, z0, x1, z1], i) => ({ id: `z${i}`, name: names[i], x0, z0, x1, z1, indoor: false }));
const stations = Array.from({ length: 18 }, (_, i) => {
  const [x0, z0, x1, z1] = zoneBox[1 + (i % 5)];
  const k = Math.floor(i / 5);
  return { id: `s${i}`, kind: JOB_KINDS[i % JOB_KINDS.length], label: "Do it", zone: `z${1 + (i % 5)}`, x: x0 + 2 + k * ((x1 - x0 - 4) / 3), z: k % 2 ? z1 - 2 : z0 + 2 };
});
const hatch = (id: string, x: number, z: number, links: string[]) => ({ id, x, z, links });
const panel = (id: string, x: number, z: number) => ({ id, label: id, x, z });
export const testMap: MapDef = {
  id: "sf", name: "Test", tagline: "", bounds: { x0: -20, z0: -15, x1: 20, z1: 15 }, zones,
  boxes: [{ x0: -10, z0: -1, x1: -9, z1: 8, h: 2.6 }, { x0: 9, z0: -8, x1: 10, z1: 1, h: 2.6 }, { x0: -3, z0: -8, x1: 3, z1: -7, h: 1 }],
  spawns: ring, bell: { x: 0, z: 0 }, stations,
  hatches: [hatch("h1", -13, -9, ["h2"]), hatch("h2", 13, 9, ["h1"]), hatch("h3", 13, -9, ["h4"]), hatch("h4", -13, 9, ["h3"])],
  troubles: {
    dim: { name: "Dim", alert: "Fix the lights", panels: [panel("d", 0, 12)] },
    crisis: { name: "Crisis", alert: "Fix both", panels: [panel("c1", -17, 0), panel("c2", 17, 0)] },
  },
};
export const maps: Record<MapId, MapDef> = { sf: testMap, ny: { ...testMap, id: "ny", spawns: ring.map((p) => ({ x: p.x, z: p.z + 9 })) }, sr: { ...testMap, id: "sr" } };

export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Client {
  log: ServerMsg[] = [];
  snaps: Pose[][] = [];
  closed = false;
  constructor(public id: string) {}
  last<T extends ServerMsg["t"]>(t: T) {
    return [...this.log].reverse().find((m) => m.t === t) as Extract<ServerMsg, { t: T }> | undefined;
  }
  get slot() { return this.last("welcome")!.you; }
  get token() { return this.last("welcome")!.token; }
  get state(): PublicState { return [...this.log].reverse().flatMap((m) => (m.t === "state" || m.t === "welcome" ? [m.state] : []))[0]; }
  get me(): PrivateState { return this.last("me")!.me; }
  get bye() { return this.last("bye")?.why; }
  evs<T extends GameEvent["e"]>(e: T) {
    return this.log.flatMap((m) => (m.t === "ev" && m.ev.e === e ? [m.ev as Extract<GameEvent, { e: T }>] : []));
  }
  get pos(): Vec { const p = this.evs("place").at(-1)!; return this.at ?? p; }
  at: Vec | null = null;
  get snap(): Pose[] { return this.snaps.at(-1) ?? []; }
  clear() { this.log = this.log.filter((m) => m.t === "welcome"); this.snaps = []; }
}

export class World {
  time = 1_000_000;
  clients = new Map<string, Client>();
  room: Room;
  sent = 0;
  constructor(seed = 1) {
    this.room = new Room(
      {
        send: (c, m) => {
          const k = this.clients.get(c)!;
          this.sent++;
          if (m instanceof ArrayBuffer) k.snaps.push(decodeSnap(m)!.poses);
          else {
            k.log.push(m);
            if (m.t === "ev" && m.ev.e === "place") k.at = null;
          }
        },
        close: (c) => { this.clients.get(c)!.closed = true; },
        now: () => this.time,
        random: seeded(seed),
      },
      "ABCD",
      maps,
    );
  }
  join(id: string, create = false, extra: { token?: string; name?: string; color?: number } = {}): Client {
    const c = new Client(id);
    this.clients.set(id, c);
    this.room.join(id, { name: extra.name ?? id, look: { color: extra.color ?? 0, hat: "cap" }, create, token: extra.token });
    return c;
  }
  run(seconds: number) {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      this.time += 50;
      this.room.tick();
    }
  }
  send(c: Client, m: ClientMsg) {
    this.time += 1;
    this.room.message(c.id, m);
  }
  // Test shortcut: put a bird somewhere without walking.
  put(c: Client, at: Vec) {
    const p = (this.room as any).players[c.slot];
    p.x = at.x;
    p.z = at.z;
    c.at = { x: at.x, z: at.z };
  }
  step(c: Client, x: number, z: number) {
    this.room.message(c.id, encodePos(x, z, 0, 1));
  }
  // n humans in the lobby; then optionally start and run past the reveal.
  static game(n = 5, settings: Record<string, unknown> = {}, seed = 1) {
    const w = new World(seed);
    const cs = Array.from({ length: n }, (_, i) => w.join(`p${i}`, i === 0));
    w.send(cs[0], { t: "settings", settings: { jobs: 2, discuss: 0, ...settings } });
    w.send(cs[0], { t: "start" });
    w.run(TIMES.reveal + 0.2);
    const cuckoos = cs.filter((c) => c.me.role === "cuckoo");
    const flock = cs.filter((c) => c.me.role === "flock");
    return { w, cs, cuckoo: cuckoos[0], cuckoos, flock };
  }
  // Put the cuckoo next to a victim, far from the others, and bag.
  bag(cuckoo: Client, victim: Client, at: Vec = { x: -15, z: 0 }) {
    this.put(cuckoo, at);
    this.put(victim, { x: at.x + 1, z: at.z });
    this.time = Math.max(this.time, cuckoo.me.bagAt);
    this.send(cuckoo, { t: "bag", slot: victim.slot });
    this.run(0.1);
  }
  meetByBell(c: Client) {
    this.put(c, { x: 0.5, z: 0 });
    this.time = Math.max(this.time, c.me.bellAt);
    this.send(c, { t: "bell" });
    this.run(0.1);
  }
  job(c: Client, station: string, wait: number = TIMES.jobMin + 0.1) {
    this.put(c, testMap.stations.find((s) => s.id === station)!);
    this.send(c, { t: "jobStart", station });
    this.time += wait * 1000;
    this.send(c, { t: "jobDone", station });
    this.run(0.1);
  }
  vote(cs: Client[], who: number | "skip") {
    for (const c of cs) this.send(c, { t: "vote", slot: who });
    this.run(0.1);
  }
}

test("create, join, codes and full room", () => {
  const w = new World();
  assert.equal(w.join("early").bye, "No room with that code");
  const a = w.join("a", true);
  assert.equal(a.state.host, a.slot);
  assert.equal(w.join("b", true).bye, "Code in use");
  for (let i = 1; i < MAX_PLAYERS; i++) assert.equal(w.join(`c${i}`).bye, undefined);
  const full = w.join("late");
  assert.equal(full.bye, "Room is full");
  assert.ok(full.closed);
  w.run(0.1);
  assert.equal(new Set(a.state.players.map((p) => p.look.color)).size, MAX_PLAYERS);
});

test("names and colors are cleaned", () => {
  const w = new World();
  const a = w.join("a", true, { name: "  Bad\u0000\u202eName that is long  ", color: 3 });
  const b = w.join("b", false, { name: "\n\t", color: 3 });
  const c = w.join("c", false, { color: 999 });
  w.run(0.1);
  const [pa, pb, pc] = a.state.players;
  assert.equal(pa.name, "BadName that");
  assert.equal(pb.name, "Pigeon 2");
  assert.equal(pb.look.color, 4);
  assert.ok(pc.look.color >= 0 && pc.look.color < COLORS.length);
  w.send(b, { t: "look", name: "New", look: { color: 3, hat: "crown" as never } });
  w.run(0.1);
  assert.deepEqual(a.state.players[1].look, { color: 4, hat: "none" });
  assert.ok(c);
});

test("settings: host only, clamped and whitelisted; bots fill; map re-places birds", () => {
  const w = new World();
  const a = w.join("a", true), b = w.join("b");
  w.send(b, { t: "settings", settings: { speed: 7 } });
  assert.equal(b.evs("refused").length, 1);
  w.send(a, { t: "settings", settings: { speed: 99, jobs: -4, cuckoos: 9 as never, map: "moon" as never, bots: 50, vote: NaN, bagCooldown: 1 } });
  w.run(0.1);
  const s = a.state.settings;
  assert.deepEqual([s.speed, s.jobs, s.cuckoos, s.map, s.bots, s.vote, s.bagCooldown], [7, 1, 1, "sf", 9, 40, 10]);
  assert.equal(a.state.players.length, MAX_PLAYERS);
  w.join("c");
  w.run(0.1);
  assert.equal(a.state.settings.bots, 7, "a human takes the place of a bot");
  w.send(a, { t: "settings", settings: { map: "ny", bots: 1 } });
  assert.equal(a.evs("place").at(-1)!.z, testMap.spawns[0].z + 9);
  w.run(0.1);
  assert.equal(a.state.players.length, 4);
});

test("lobby birds walk", () => {
  const w = new World();
  const a = w.join("a", true), b = w.join("b");
  w.run(1);
  const from = a.pos;
  w.step(a, from.x, from.z + 0.2);
  w.run(0.1);
  assert.ok(Math.abs(b.snap.find((p) => p.slot === a.slot)!.z - from.z - 0.2) < 0.02);
});

test("start needs 4 players; 2 cuckoos need 7", () => {
  const w = new World();
  const a = w.join("a", true), b = w.join("b");
  w.send(a, { t: "start" });
  assert.match(a.evs("refused")[0].why, /4 players/);
  w.send(b, { t: "start" });
  assert.equal(b.evs("refused")[0].why, "Only the host can do that.");
  w.send(a, { t: "settings", settings: { bots: 4, cuckoos: 2 } });
  w.send(a, { t: "start" });
  assert.match(a.evs("refused").at(-1)!.why, /7 or more/);
  w.send(a, { t: "settings", settings: { bots: 5 } });
  w.send(a, { t: "start" });
  w.run(0.1);
  assert.equal(a.state.phase, "reveal");
});

test("roles and private state are secret", () => {
  const { w, cs, cuckoos, flock } = World.game(7, { cuckoos: 2 });
  assert.equal(cuckoos.length, 2);
  assert.deepEqual(cuckoos[0].me.mates, [cuckoos[1].slot]);
  for (const c of flock) assert.deepEqual(c.me.mates, []);
  for (const c of cs) {
    assert.equal(c.log.filter((m) => m.t === "me").every((m) => m.t === "me" && m.me.role === c.me.role), true);
    const pub = JSON.stringify(c.log.filter((m) => m.t === "state" || m.t === "welcome"));
    assert.ok(!pub.includes("cuckoo\"") && !pub.includes('"role"') && !pub.includes('"jobs":['));
    assert.equal(c.me.jobs.length, 2);
  }
  assert.equal(cs[0].state.jobsTotal, 10);
  w.run(0.1);
});

test("movement is locked in reveal, speed limited and stopped by walls", () => {
  const w = new World();
  const cs = Array.from({ length: 4 }, (_, i) => w.join(`p${i}`, i === 0));
  w.send(cs[0], { t: "start" });
  w.run(1.1);
  const a = cs[0], start = a.pos, places = () => a.evs("place").length;
  let n = places();
  w.step(a, start.x, start.z + 1);
  assert.equal(places(), ++n);
  w.run(TIMES.reveal);
  // teleport
  w.step(a, 15, 10);
  assert.equal(places(), ++n);
  assert.deepEqual([a.pos.x, a.pos.z], [start.x, start.z]);
  // normal walking passes, also when packets arrive in a burst after a gap
  let z = start.z;
  w.time += 300;
  for (let i = 0; i < 5; i++) w.step(a, start.x, (z += 0.26));
  assert.equal(places(), n);
  // twice the speed does not pass for long
  for (let i = 0; i < 40; i++) {
    w.time += 50;
    w.step(a, start.x, (z += 0.52));
  }
  assert.ok(places() > n);
  // a wall
  w.put(a, { x: -10.6, z: 3 });
  w.time += 1000;
  n = places();
  w.step(a, -8.5, 3);
  assert.equal(places(), n + 1);
  w.step(a, NaN, 1e9);
  w.room.message(a.id, new ArrayBuffer(3));
});

test("bag: role, reach, cooldown, sight, target", () => {
  const { w, cuckoo, flock } = World.game(5);
  const [v, o] = flock;
  const bagged = () => !v.me.alive;
  w.put(cuckoo, { x: -15, z: 0 });
  w.put(v, { x: -14, z: 0 });
  w.send(cuckoo, { t: "bag", slot: v.slot });
  w.run(0.1);
  assert.ok(!bagged(), "cooldown");
  w.time = cuckoo.me.bagAt;
  w.put(v, { x: -12, z: 0 });
  w.send(cuckoo, { t: "bag", slot: v.slot });
  w.send(o, { t: "bag", slot: v.slot });
  for (const slot of [cuckoo.slot, -1, 99, 1.5, "0" as never]) w.send(cuckoo, { t: "bag", slot });
  w.run(0.1);
  assert.ok(!bagged(), "far, not a cuckoo, bad slot");
  w.put(cuckoo, { x: -10.4, z: 3 });
  w.put(v, { x: -8.6, z: 3 });
  w.send(cuckoo, { t: "bag", slot: v.slot });
  w.run(0.1);
  assert.ok(!bagged(), "through a wall");
  w.bag(cuckoo, v);
  assert.ok(bagged());
  const until = cuckoo.me.bagAt;
  w.put(o, { x: -15, z: 0.5 });
  w.send(cuckoo, { t: "bag", slot: o.slot });
  w.run(0.1);
  assert.ok(o.me.alive, "cooldown again");
  assert.ok(until > w.time + 20_000);
});

test("a hidden death stays hidden until a meeting; bodies only when seen, once", () => {
  const { w, cuckoo, flock } = World.game(6);
  const [v, far, finder] = flock;
  w.put(far, { x: 15, z: 10 });
  w.put(finder, { x: -8, z: 3 }); // behind the tall wall
  for (const c of [far, finder]) c.clear();
  w.bag(cuckoo, v, { x: -12, z: 3 });
  w.run(1);
  for (const c of [far, finder]) {
    assert.equal(c.state === undefined || c.state.players[v.slot].alive, true);
    assert.equal(c.evs("body").length + c.evs("bagged").length, 0);
    assert.ok(!c.snap.some((p) => p.slot === v.slot), "no snapshot of a bagged bird");
  }
  assert.equal(v.state.players[v.slot].alive, false);
  assert.ok(cuckoo.state.players[v.slot].alive, "not even the cuckoo's public list");
  assert.ok(v.snap.length === 5 && v.snap.some((p) => p.slot === far.slot), "spirits see all");
  w.put(finder, { x: -14, z: 2 });
  w.run(0.5);
  w.put(finder, { x: 15, z: 0 });
  w.run(0.2);
  w.put(finder, { x: -14, z: 2 });
  w.run(0.5);
  assert.equal(finder.evs("body").length, 1);
  assert.equal(finder.evs("body")[0].body.slot, v.slot);
  w.put(finder, { x: -12, z: 2.5 });
  w.send(finder, { t: "report" });
  w.run(0.1);
  assert.equal(far.state.phase, "meeting");
  assert.equal(far.state.meeting!.body, v.slot);
  assert.equal(far.state.players[v.slot].alive, false);
  assert.ok(far.evs("clearBodies").length >= 1);
});

test("far birds are not in snapshots", () => {
  const { w, cuckoo, flock } = World.game(5);
  const [a, b] = flock;
  w.put(a, { x: -18, z: -12 });
  w.put(b, { x: -3.5, z: -12 }); // 14.5 m: over flock 9 + 5
  w.put(cuckoo, { x: -18, z: 4 }); // 16 m: within cuckoo 12 + 5
  w.run(0.3);
  assert.deepEqual(a.snap.map((p) => p.slot).filter((s) => s === b.slot || s === cuckoo.slot), []);
  assert.ok(cuckoo.snap.some((p) => p.slot === a.slot));
});

test("snapshots run at 4 Hz when nobody moves", () => {
  const { w, flock } = World.game(4);
  w.run(1);
  flock[0].snaps = [];
  w.run(2);
  assert.ok(flock[0].snaps.length >= 6 && flock[0].snaps.length <= 9, `${flock[0].snaps.length}`);
});

test("jobs: own station, reach, not too fast; all done wins", () => {
  const { w, cuckoo, flock } = World.game(4);
  const [a] = flock;
  const mine = a.me.jobs[0].station;
  const other = testMap.stations.find((s) => !a.me.jobs.some((j) => j.station === s.id))!.id;
  w.job(a, other);
  w.job(a, mine, 0.5);
  assert.match(a.evs("refused").at(-1)!.why, /Too fast/);
  w.send(a, { t: "jobDone", station: mine });
  w.put(a, { x: 0, z: 0 });
  w.send(a, { t: "jobStart", station: mine });
  w.run(2);
  w.send(a, { t: "jobDone", station: mine });
  w.run(0.1);
  assert.equal(a.state.jobsDone, 0);
  w.job(a, mine);
  assert.equal(a.state.jobsDone, 1);
  assert.equal(a.evs("jobOk").length, 1);
  w.job(a, mine);
  assert.equal(a.state.jobsDone, 1);
  w.job(cuckoo, cuckoo.me.jobs[0].station);
  assert.equal(cuckoo.state.jobsDone, 1, "decoy");
  // a spirit finishes jobs too
  w.bag(cuckoo, a);
  for (const f of flock) for (const j of f.me.jobs) if (!j.done) w.job(f, j.station);
  assert.deepEqual([a.state.phase, a.state.over!.winner, a.state.over!.why], ["over", "flock", "jobs"]);
});

test("meetings: vote rules, tally at the result, ties and skips, early end", () => {
  const { w, cs, cuckoo, flock } = World.game(6, { discuss: 5 });
  const [a, b, c, d, e] = flock;
  w.bag(cuckoo, e);
  w.run(0.3);
  assert.deepEqual([a, e].map((p) => p.state.players[e.slot].gone), [null, "bagged"], "the living do not know yet");
  w.meetByBell(a);
  assert.equal(a.state.phase, "meeting");
  assert.equal(a.state.players[e.slot].gone, "bagged");
  assert.deepEqual([a.pos.x, a.pos.z], [testMap.spawns[a.slot].x, testMap.spawns[a.slot].z]);
  w.step(a, a.pos.x + 0.3, a.pos.z);
  assert.equal(a.pos.x, testMap.spawns[a.slot].x);
  w.vote([a], cuckoo.slot);
  assert.ok(!a.state.players[a.slot].voted, "still talking");
  w.run(5);
  w.vote([e], a.slot); // dead
  w.vote([b], e.slot); // for the dead
  assert.ok(!e.state.players[e.slot].voted && !b.state.players[b.slot].voted);
  w.vote([a, b], cuckoo.slot);
  w.vote([a], b.slot); // twice
  assert.equal(c.state.result, null);
  assert.ok(!JSON.stringify(c.state).includes("tally"));
  w.vote([c, d], "skip");
  w.vote([cuckoo], a.slot);
  assert.equal(c.state.phase, "result", "ends early");
  assert.equal(c.state.result!.out, null, "tie with skip");
  assert.deepEqual(c.state.result!.tally[cuckoo.slot].sort(), [a.slot, b.slot].sort());
  w.run(TIMES.result + 0.1);
  assert.equal(c.state.phase, "play");
  assert.ok(cuckoo.me.bagAt > w.time + 20_000, "cooldown reset");

  w.meetByBell(a);
  assert.match(a.evs("refused").at(-1)!.why, /already used/);
  w.meetByBell(b);
  w.run(5);
  w.vote([a, b], cuckoo.slot);
  w.vote([c, d], a.slot);
  w.run(41);
  assert.equal(c.state.result!.out, null, "tie");
  w.run(TIMES.result);
  w.meetByBell(c);
  w.run(5);
  w.vote([a, b, c], cuckoo.slot);
  w.run(41);
  assert.deepEqual([a.state.result!.out, a.state.result!.role], [cuckoo.slot, "cuckoo"]);
  w.run(TIMES.result + 0.1);
  for (const k of cs) assert.deepEqual([k.state.phase, k.state.over!.winner, k.state.over!.why, k.state.over!.cuckoos], ["over", "flock", "votes", [cuckoo.slot]]);
  assert.equal(a.state.players[e.slot].alive, false);
  w.send(a.state.host === a.slot ? a : cs[0], { t: "again" });
  w.run(0.1);
  assert.equal(a.state.phase, "lobby");
  assert.ok(a.state.players.every((p) => p.alive));
});

test("sending the last pigeons away or bagging them wins for the cuckoo", () => {
  const { w, cuckoo, flock } = World.game(4);
  w.bag(cuckoo, flock[0]);
  w.bag(cuckoo, flock[1]);
  assert.deepEqual([cuckoo.state.phase, cuckoo.state.over!.winner, cuckoo.state.over!.why], ["over", "cuckoo", "numbers"]);
});

test("bell: reach and early use", () => {
  const { w, flock } = World.game(4);
  w.put(flock[0], { x: 0.5, z: 0 });
  w.send(flock[0], { t: "bell" });
  assert.match(flock[0].evs("refused")[0].why, /not ready/);
  w.time = flock[0].me.bellAt;
  w.put(flock[0], { x: 8, z: 0 });
  w.send(flock[0], { t: "bell" });
  w.run(0.1);
  assert.equal(flock[0].state.phase, "play");
});

test("trouble: dim cuts flock sight and is fixed by a hold", () => {
  const { w, cuckoo, flock } = World.game(5);
  const [a, b] = flock;
  w.send(a, { t: "trouble", kind: "dim" });
  w.send(cuckoo, { t: "trouble", kind: "dim" });
  w.run(0.1);
  assert.equal(a.state.trouble, null, "not ready");
  w.time = cuckoo.me.troubleAt;
  w.send(cuckoo, { t: "trouble", kind: "flood" as never });
  w.send(cuckoo, { t: "trouble", kind: "dim" });
  w.put(a, { x: -18, z: -12 });
  w.put(b, { x: -8, z: -12 }); // 10 m: over 3.6 + 5
  w.put(cuckoo, { x: -18, z: -2 });
  w.run(0.3);
  assert.equal(a.state.trouble!.kind, "dim");
  assert.ok(!a.snap.some((p) => p.slot === b.slot));
  w.send(a, { t: "fix", panel: "d", on: true });
  w.run(3);
  assert.ok(a.state.trouble, "too far");
  w.put(a, testMap.troubles.dim.panels[0]);
  w.send(a, { t: "fix", panel: "d", on: true });
  w.run(1);
  w.send(a, { t: "fix", panel: "d", on: false });
  w.run(2);
  assert.ok(a.state.trouble, "let go");
  w.send(a, { t: "fix", panel: "d", on: true });
  w.run(TIMES.fixHold + 0.2);
  assert.equal(a.state.trouble, null);
  assert.ok(cuckoo.me.troubleAt > w.time + 25_000);
});

test("trouble: crisis needs both panels, blocks the bell, can win, stops at a meeting", () => {
  const start = () => {
    const g = World.game(5);
    g.w.time = g.cuckoo.me.troubleAt + 1;
    g.w.send(g.cuckoo, { t: "trouble", kind: "crisis" });
    g.w.run(0.1);
    return g;
  };
  let g = start();
  g.w.meetByBell(g.flock[0]);
  assert.match(g.flock[0].evs("refused").at(-1)!.why, /Fix the emergency/);
  g.w.run(TIMES.crisis);
  assert.deepEqual([g.flock[0].state.over!.winner, g.flock[0].state.over!.why], ["cuckoo", "crisis"]);

  g = start();
  const [c1, c2] = testMap.troubles.crisis.panels;
  for (const [f, p] of [[g.flock[0], c1], [g.flock[1], c2]] as const) {
    g.w.put(f, p);
    g.w.send(f, { t: "fix", panel: p.id, on: true });
  }
  g.w.run(TIMES.fixHold + 0.2);
  assert.equal(g.flock[0].state.trouble, null);
  g.w.run(TIMES.crisis);
  assert.equal(g.flock[0].state.phase, "play");

  g = start();
  g.w.bag(g.cuckoo, g.flock[0]);
  g.w.put(g.flock[1], { x: -14, z: 0 });
  g.w.send(g.flock[1], { t: "report" });
  g.w.run(0.1);
  assert.equal(g.flock[1].state.phase, "meeting");
  assert.equal(g.flock[1].state.trouble, null);
});

test("hatch: cuckoo only, linked hops, hidden from the living", () => {
  const { w, cuckoo, flock } = World.game(5);
  const [a, b] = flock;
  const [h1, h2] = testMap.hatches;
  w.put(a, h1);
  w.send(a, { t: "hatch", to: "h1" });
  w.put(cuckoo, { x: h1.x + 1, z: h1.z });
  w.put(b, { x: h2.x + 1, z: h2.z });
  w.run(0.3);
  assert.equal(a.me.hatch, null);
  w.send(cuckoo, { t: "hatch", to: "h2" });
  w.run(0.1);
  assert.equal(cuckoo.me.hatch, null, "not at h2");
  w.send(cuckoo, { t: "hatch", to: "h1" });
  w.run(0.3);
  assert.equal(cuckoo.me.hatch, "h1");
  assert.ok(!a.snap.some((p) => p.slot === cuckoo.slot));
  assert.equal(a.evs("hatch").length, 1);
  assert.equal(b.evs("hatch").length, 0);
  w.step(cuckoo, h1.x + 0.5, h1.z);
  assert.equal(cuckoo.pos.x, h1.x);
  w.run(1);
  w.send(cuckoo, { t: "hatch", to: "h3" });
  w.run(1);
  assert.equal(cuckoo.me.hatch, "h1", "not linked");
  w.send(cuckoo, { t: "hatch", to: "h2" });
  w.run(1);
  assert.equal(cuckoo.me.hatch, "h2");
  assert.equal(b.evs("hatch").length, 1);
  w.send(cuckoo, { t: "bag", slot: b.slot });
  w.send(cuckoo, { t: "hatch", to: null });
  w.run(0.3);
  assert.equal(cuckoo.me.hatch, null);
  assert.ok(b.snap.some((p) => p.slot === cuckoo.slot));
  assert.ok(b.me.alive);
});

test("mimic: told only to birds in range, ends after 12 s, hides the bagger", () => {
  const { w, cuckoo, flock } = World.game(5);
  const [a, far, v, other] = flock;
  w.time = cuckoo.me.mimicAt;
  w.put(cuckoo, { x: -15, z: 0 });
  w.put(a, { x: -15, z: 2 });
  w.put(far, { x: 18, z: 12 });
  w.send(a, { t: "mimic", slot: other.slot });
  w.send(cuckoo, { t: "mimic", slot: cuckoo.slot });
  w.send(cuckoo, { t: "mimic", slot: other.slot });
  w.run(0.2);
  assert.deepEqual(a.evs("disguise"), [{ e: "disguise", slot: MAX_PLAYERS, as: other.slot }]);
  assert.ok(!JSON.stringify(a.snap).includes(`"slot":${cuckoo.slot},`), "the real slot is not in the data");
  assert.ok(a.snap.some((p) => p.slot === MAX_PLAYERS));
  assert.equal(far.evs("disguise").length, 0);
  w.bag(cuckoo, v);
  assert.equal(a.evs("bagged")[0].by, MAX_PLAYERS);
  assert.equal(v.evs("bagged")[0].by, cuckoo.slot);
  w.run(TIMES.mimic);
  assert.equal(a.evs("disguise").at(-1)!.as, null);
});

test("chat: who hears whom", () => {
  const { w, cs, cuckoo, flock } = World.game(5);
  const [dead, a] = flock;
  const got = (c: (typeof cs)[number]) => c.log.filter((m) => m.t === "chat").map((m) => (m.t === "chat" ? m.text : ""));
  w.send(a, { t: "chat", text: "psst" });
  w.bag(cuckoo, dead);
  w.send(dead, { t: "chat", text: "boo" });
  assert.deepEqual(got(a), []);
  assert.deepEqual(got(dead), ["boo"]);
  w.meetByBell(a);
  w.send(a, { t: "chat", text: "x".repeat(500) });
  w.send(dead, { t: "chat", text: "it was them" });
  assert.deepEqual(got(cuckoo), ["x".repeat(120)]);
  assert.equal(got(dead).length, 3);
});

test("signal: online humans of the room, size limit, spirits apart in play", () => {
  const { w, cuckoo, flock } = World.game(5);
  const [dead, a, b] = flock;
  const got = (c: typeof a) => c.log.filter((m) => m.t === "signal").length;
  w.send(a, { t: "signal", to: b.slot, data: { sdp: "x" } });
  w.send(a, { t: "signal", to: b.slot, data: "x".repeat(17_000) });
  w.send(a, { t: "signal", to: 9, data: 1 });
  w.send(a, { t: "signal", to: a.slot, data: 1 });
  assert.equal(got(b), 1);
  w.bag(cuckoo, dead);
  w.send(dead, { t: "signal", to: a.slot, data: 1 });
  w.send(a, { t: "signal", to: dead.slot, data: 1 });
  assert.equal(got(a) + got(dead), 2, "a dropped message would tell that the bird was bagged");
  const late = w.join("late");
  w.send(dead, { t: "signal", to: late.slot, data: 1 });
  assert.equal(got(late), 0);
});

test("reconnect takes the slot back; the token is secret; the host moves", () => {
  const { w, cs, cuckoo, flock } = World.game(5);
  const host = cs[0];
  const token = host.token;
  assert.ok(token.length >= 16 && new Set(cs.map((c) => c.token)).size === cs.length);
  for (const c of cs) if (c !== host) assert.ok(!JSON.stringify(c.log).includes(token));
  w.room.leave(host.id);
  w.run(2);
  assert.equal(cs[1].state.host, host.slot, "5 s grace");
  w.run(4);
  assert.equal(cs[1].state.host, cs[1].slot);
  assert.equal(cs[1].state.players[host.slot].online, false);
  const back = w.join("again", false, { token });
  assert.equal(back.slot, host.slot);
  assert.equal(back.me.role, host.me.role);
  assert.equal(back.state.phase, "play");
  const stranger = w.join("s", false, { token: "guess" });
  assert.notEqual(stranger.slot, host.slot);
  assert.ok(cuckoo && flock);
});

test("join mid-game: sees no secrets and plays from the next lobby", () => {
  const { w, cs, cuckoo, flock } = World.game(6);
  const s = w.join("s");
  w.run(0.3);
  assert.equal(s.me.waiting, true);
  assert.equal(s.me.jobs.length, 0);
  assert.equal(s.snap.length, 0);
  assert.ok(!flock[0].snap.some((p) => p.slot === s.slot));
  assert.equal(cs[0].state.jobsTotal, 10);
  w.time = Math.max(w.time, cuckoo.me.mimicAt);
  w.send(cuckoo, { t: "mimic", slot: flock[1].slot });
  w.bag(cuckoo, flock[0]);
  w.send(flock[0], { t: "chat", text: "boo" });
  w.send(s, { t: "chat", text: "hello" });
  w.run(0.2);
  assert.equal(s.state.players[flock[0].slot].alive, true);
  for (const e of ["disguise", "bagged", "body", "hatch"] as const) assert.equal(s.evs(e).length, 0, e);
  assert.ok(!s.log.some((m) => m.t === "chat") && !flock[0].log.some((m) => m.t === "chat" && m.text === "hello"));
  w.send(s, { t: "vote", slot: 0 });
  w.send(s, { t: "bell" });
  assert.equal(cs[0].state.phase, "play");
});

test("a hidden death or hatch does not remove the bird from the data at once", () => {
  const { w, cuckoo, flock } = World.game(6);
  const [v, near] = flock;
  // The tall wall x -10..-9, z -1..8 is between them.
  w.put(near, { x: -7.5, z: 4 });
  w.put(v, { x: -12, z: 4 });
  w.put(cuckoo, { x: -13, z: 4 });
  w.run(0.2);
  const has = (c: Client) => near.snap.some((p) => p.slot === c.slot);
  assert.ok(has(v));
  w.time = Math.max(w.time, cuckoo.me.bagAt);
  w.send(cuckoo, { t: "bag", slot: v.slot });
  w.run(0.5);
  assert.equal(v.me.alive, false);
  assert.ok(has(v));
  assert.equal(near.evs("bagged").length, 0);
  w.put(near, { x: -12, z: 1 });
  w.run(0.1);
  assert.ok(!has(v));
  assert.equal(near.evs("body").length, 1);
});

test("bagged: the bagger is not named to a bird that sees only the victim", () => {
  const { w, cuckoo, flock } = World.game(6);
  const [v, a] = flock;
  w.put(cuckoo, { x: -10.4, z: -1.4 });
  w.put(v, { x: -8.7, z: -1.4 });
  w.put(a, { x: -8.7, z: 4 });
  w.time = Math.max(w.time, cuckoo.me.bagAt);
  w.send(cuckoo, { t: "bag", slot: v.slot });
  assert.equal(v.me.alive, false);
  assert.deepEqual(a.evs("bagged").map((e) => e.by), [null]);
});

test("a bird that ran out of reach a moment ago can still be bagged", () => {
  for (const [wait, hit] of [[150, true], [600, false]] as const) {
    const { w, cuckoo, flock } = World.game(5);
    const v = flock[0];
    w.put(cuckoo, { x: -15, z: 0 });
    w.put(v, { x: -13.2, z: 0 });
    w.run(1.2);
    w.step(v, -13.2, 0);
    w.time += wait;
    w.step(v, -12.3, 0);
    w.time = Math.max(w.time, w.time);
    (w.room as any).players[cuckoo.slot].bagAt = 0;
    w.send(cuckoo, { t: "bag", slot: v.slot });
    assert.equal(!v.me.alive, hit, `${wait} ms`);
  }
});

test("a stall moves the bird back one time at most", () => {
  const { w, cs } = World.game(4);
  const a = cs[0];
  w.put(a, { x: -15, z: -14 });
  w.run(1.1);
  w.step(a, -15, -14);
  let z = -14;
  const n = a.evs("place").length;
  // 0.9 s without packets, then all of them at once
  w.time += 900;
  for (let i = 0; i < 18; i++) w.step(a, -15, (z += 0.25));
  assert.equal(a.evs("place").length, n);
  // 3 s: too long, one correction, and old packets do not cause more
  w.time += 3000;
  for (let i = 0; i < 60; i++) w.step(a, -15, (z += 0.25));
  assert.equal(a.evs("place").length, n + 1);
  const at = a.evs("place").at(-1)!;
  w.time += 100;
  w.step(a, at.x, at.z + 0.2);
  w.time += 50;
  w.step(a, at.x, at.z + 0.45);
  assert.equal(a.evs("place").length, n + 1);
});

test("start removes players who are not there; leave frees the seat; a kicked player stays out", () => {
  const w = new World();
  const cs = Array.from({ length: 6 }, (_, i) => w.join(`p${i}`, i === 0));
  w.room.leave(cs[5].id);
  w.send(cs[4], { t: "leave" });
  w.run(0.1);
  assert.equal(cs[4].closed, true);
  assert.equal(cs[0].state.players.length, 5);
  w.send(cs[0], { t: "start" });
  w.run(0.1);
  assert.deepEqual(cs[0].state.players.map((p) => p.slot), [0, 1, 2, 3]);
  const token = cs[1].token;
  w.send(cs[0], { t: "kick", slot: cs[1].slot });
  assert.match(w.join("back", false, { token }).bye!, /removed/);
});

test("the result of a press arrives before the next tick, state before the move", () => {
  const { w, cs, flock } = World.game(5);
  const a = flock[0], o = cs.find((c) => c !== a)!;
  w.put(a, { x: 0.5, z: 0 });
  w.time = Math.max(w.time, a.me.bellAt);
  o.clear();
  w.send(a, { t: "bell" });
  const kinds = o.log.map((m) => (m.t === "ev" ? m.ev.e : m.t));
  assert.equal(o.state.phase, "meeting");
  assert.ok(kinds.indexOf("state") < kinds.indexOf("place"));
});

test("chat has its own limit, and voice is off after a reconnect", () => {
  const w = new World();
  const [a, b] = [w.join("a", true), w.join("b")];
  for (let i = 0; i < 12; i++) w.send(a, { t: "chat", text: `${i}` });
  assert.equal(b.log.filter((m) => m.t === "chat").length, 4);
  w.send(a, { t: "voice", on: true });
  w.run(0.1);
  assert.equal(b.state.players[0].voice, true);
  w.join("a2", false, { token: a.token });
  w.run(0.1);
  assert.equal(b.state.players[0].voice, false);
});

test("leaving a game for good: the other side can win", () => {
  const { w, cs, cuckoo, flock } = World.game(5);
  w.room.leave(cuckoo.id);
  w.run(59);
  assert.equal(flock[0].state.phase, "play");
  w.run(2);
  assert.deepEqual([flock[0].state.over!.winner, flock[0].state.over!.why], ["flock", "left"]);
  assert.ok(cs);
});

test("kick, empty and a new room on the same code", () => {
  const w = new World();
  const a = w.join("a", true), b = w.join("b");
  w.send(b, { t: "kick", slot: a.slot });
  w.send(a, { t: "kick", slot: b.slot });
  w.run(0.1);
  assert.equal(b.bye, "The host removed you");
  assert.equal(a.state.players.length, 1);
  w.send(a, { t: "settings", settings: { bots: 3 } });
  assert.equal(w.room.empty, false);
  w.room.leave(a.id);
  assert.equal(w.room.empty, true);
  w.run(61);
  assert.equal(w.join("c").bye, "No room with that code");
  const d = w.join("d", true);
  assert.equal(d.state.players.length, 1);
});

test("rate limits hold back floods but not positions", () => {
  const w = new World();
  const a = w.join("a", true), b = w.join("b");
  w.run(1);
  for (let i = 0; i < 500; i++) w.room.message(a.id, { t: "chat", text: "spam" });
  assert.ok(b.log.filter((m) => m.t === "chat").length <= 31);
  const at = a.pos;
  const n = a.evs("place").length;
  w.time += 100;
  w.step(a, at.x, at.z + 0.3);
  w.run(0.1);
  assert.equal(a.evs("place").length, n);
  assert.ok(Math.abs(b.snap[0].z - at.z - 0.3) < 0.02);
});

test("5,000 hostile messages do not throw", () => {
  const rnd = seeded(7);
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const types = ["look", "settings", "start", "again", "kick", "jobStart", "jobDone", "bag", "report", "bell", "mimic", "trouble", "fix", "hatch", "vote", "chat", "voice", "signal", "ping", "nope", "__proto__"];
  const junk: any[] = [undefined, null, true, false, 0, -1, 1.5, 99, NaN, Infinity, 1e308, "", "skip", "h1", "s0", "d", "dim", "crisis", "__proto__", "constructor", "length", "x".repeat(20_000), [], {}, [1, 2], { color: "a" }, { map: "constructor" }, { speed: "9", bots: 3 }, { name: {} }, new ArrayBuffer(0), new ArrayBuffer(7), new ArrayBuffer(100)];
  const deep: any = {};
  deep.self = deep;
  junk.push(deep, BigInt(10));
  const keys = ["slot", "station", "to", "kind", "panel", "on", "text", "data", "settings", "name", "look", "c"];
  let { w, cs } = World.game(5, { discuss: 0 });
  for (let i = 0; i < 5000; i++) {
    const msg: any = rnd() < 0.1 ? pick(junk) : { t: pick(types) };
    if (msg && typeof msg === "object" && "t" in msg) for (const k of keys) if (rnd() < 0.5) msg[k] = pick(junk);
    w.room.message(pick(cs).id, msg);
    if (rnd() < 0.05) w.step(pick(cs), rnd() * 700 - 350, rnd() * 700 - 350);
    if (i % 25 === 0) w.run(0.5);
  }
  for (const hello of [null, {}, { name: 5, look: null, create: "yes" }, { token: {}, create: false }]) {
    w.clients.set("h", new Client("h"));
    w.room.join("h", hello as any);
    w.room.leave("h");
  }
  w.run(1);
});

test("nobody finds the feathers: the town calls a meeting that names the bird and the place", () => {
  const { w, cuckoo, flock: [a, b] } = World.game(6);
  w.put(a, { x: -14, z: 0 });
  w.time = cuckoo.me.bagAt + 1;
  w.bag(cuckoo, a);
  w.run(TIMES.missing - 2);
  assert.equal(b.state.phase, "play");
  w.run(2.2);
  assert.equal(b.state.phase, "meeting");
  assert.equal(b.state.meeting!.by, null);
  assert.equal(b.state.meeting!.body, a.slot);
  assert.ok(b.state.meeting!.where);
  w.run(b.state.settings.discuss + b.state.settings.vote + TIMES.result + 1);
  assert.equal(b.state.phase, "play");
  w.run(TIMES.missing + 1);
  assert.equal(b.state.phase, "play", "one meeting for one bag");
});

test("an emergency holds back the missing meeting, and the end screen gets the facts", () => {
  const { w, cuckoo, flock: [a, b] } = World.game(6);
  w.time = Math.max(cuckoo.me.bagAt, cuckoo.me.troubleAt) + 1;
  w.bag(cuckoo, a);
  w.send(cuckoo, { t: "trouble", kind: "crisis" });
  w.run(TIMES.crisis - 1);
  assert.equal(b.state.phase, "play");
  w.run(1.5);
  const over = b.state.over!;
  assert.equal(over.why, "crisis");
  assert.equal(over.unfixed.length, 2);
  assert.deepEqual(over.lost.map((l) => [l.slot, l.by]), [[a.slot, cuckoo.slot]]);
});

test("others see who works at a station, and a cuckoo that pretends looks the same", () => {
  const { w, cuckoo, flock } = World.game(4);
  const [a, b] = flock;
  const busy = (watcher: Client, who: Client) => !!((watcher.snap.find((p) => p.slot === who.slot)?.flags ?? 0) & FLAG.busy);
  for (const [worker, watcher] of [[a, b], [cuckoo, b]]) {
    const at = testMap.stations.find((s) => s.id === worker.me.jobs[0].station)!;
    w.put(worker, at);
    w.put(watcher, { x: at.x + 1, z: at.z });
    w.run(0.3);
    assert.ok(!busy(watcher, worker), "stands still");
    w.send(worker, { t: "jobStart", station: at.id });
    w.run(0.3);
    assert.ok(busy(watcher, worker), "works");
    w.run(21);
    assert.ok(!busy(watcher, worker), "stops after a time");
  }
});
