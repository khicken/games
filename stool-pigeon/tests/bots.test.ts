import assert from "node:assert/strict";
import { test } from "node:test";
import { JOB_KINDS, type MapDef, type MapId } from "../src/shared/contracts";
import { Bot } from "../src/shared/bots";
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
const testMap: MapDef = {
  id: "sf", name: "Test", tagline: "", bounds: { x0: -20, z0: -15, x1: 20, z1: 15 }, zones,
  boxes: [{ x0: -10, z0: -1, x1: -9, z1: 8, h: 2.6 }, { x0: 9, z0: -8, x1: 10, z1: 1, h: 2.6 }, { x0: -3, z0: -8, x1: 3, z1: -7, h: 1 }],
  spawns: ring, bell: { x: 0, z: 0 }, stations,
  hatches: [hatch("h1", -13, -9, ["h2"]), hatch("h2", 13, 9, ["h1"]), hatch("h3", 13, -9, ["h4"]), hatch("h4", -13, 9, ["h3"])],
  troubles: {
    dim: { name: "Dim", alert: "Fix the lights", panels: [panel("d", 0, 12)] },
    crisis: { name: "Crisis", alert: "Fix both", panels: [panel("c1", -17, 0), panel("c2", 17, 0)] },
  },
};
const maps: Record<MapId, MapDef> = { sf: testMap, ny: { ...testMap, id: "ny", spawns: ring.map((p) => ({ x: p.x, z: p.z + 9 })) }, sr: { ...testMap, id: "sr" } };

function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The balance is measured at the size of a real map, so the small map is stretched.
const stretch = <T,>(v: T): T =>
  JSON.parse(JSON.stringify(v), (k, n) => (["x", "z", "x0", "z0", "x1", "z1"].includes(k) ? n * 1.5 : n));
const big: MapDef = { ...testMap, bounds: stretch(testMap.bounds), zones: stretch(testMap.zones), boxes: stretch(testMap.boxes), stations: stretch(testMap.stations), hatches: stretch(testMap.hatches), troubles: stretch(testMap.troubles) };
maps.sf = big;

// Bots need no transport, only a clock and seeded random.
class World {
  time = 1_000_000;
  room: Room;
  constructor(seed: number) {
    this.room = new Room({ send: () => {}, close: () => {}, now: () => this.time, random: seeded(seed) }, "ABCD", maps);
  }
}

// A room with bots only. The room normally needs a human, so the test turns that rule off.
function botGame(seed: number, players = 8, cuckoos = 1, map?: MapDef) {
  const w = new World(seed);
  const room = w.room as any;
  if (map) room.maps = { ...maps, sf: map };
  room.expire = () => {};
  for (let i = 0; i < players; i++) room.addBot();
  room.settings.bots = players;
  room.settings.cuckoos = cuckoos;
  w.room.message("bot:0", { t: "start" });
  return { w, room };
}

function play(seed: number, players = 8, cuckoos = 1, map?: MapDef) {
  const { w, room } = botGame(seed, players, cuckoos, map);
  let places = 0, meetings = 0, phase = "";
  for (const p of room.players) {
    if (!p) continue;
    const receive = p.brain.receive.bind(p.brain);
    p.brain.receive = (m: any) => {
      if (m.t === "ev" && m.ev.e === "place" && room.phase === "play" && p.hatch === null) places++;
      receive(m);
    };
  }
  for (let i = 0; i < 20 * 900 && room.phase !== "over"; i++) {
    w.time += 50;
    w.room.tick();
    if (room.phase === "meeting" && phase !== "meeting") meetings++;
    phase = room.phase;
  }
  return { over: room.over, places, meetings, seconds: (w.time - 1_000_000) / 1000 };
}

test("40 bot games all end, and both sides win", () => {
  const split: Record<string, number> = {};
  let cuckoo = 0, meetings = 0, seconds = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const g = play(seed);
    assert.ok(g.over, `game ${seed} ends`);
    const k = `${g.over.winner} ${g.over.why}`;
    split[k] = (split[k] ?? 0) + 1;
    if (g.over.winner === "cuckoo") cuckoo++;
    meetings += g.meetings;
    seconds += g.seconds;
    assert.ok(g.places < 20, `bots walk legally (${g.places} corrections in game ${seed})`);
  }
  console.log(`cuckoo wins ${cuckoo}/40`, split, `meetings ${(meetings / 40).toFixed(1)}, ${(seconds / 40).toFixed(0)} s a game`);
  assert.ok(cuckoo >= 14 && cuckoo <= 24, `cuckoo wins ${cuckoo} of 40`);
});

test("games with 4 bots and with 10 bots and 2 cuckoos end", () => {
  for (let seed = 1; seed <= 4; seed++) {
    assert.ok(play(seed, 4).over);
    assert.ok(play(seed, 10, 2).over);
  }
});

test("bots search at most one path each tick", () => {
  const { w, room } = botGame(3, 10);
  let calls = 0, most = 0;
  const path = room.path.bind(room);
  room.path = (a: any, b: any) => {
    const before = room.pathBudget;
    const r = path(a, b);
    calls += before - room.pathBudget;
    return r;
  };
  for (let i = 0; i < 1200; i++) {
    calls = 0;
    w.time += 50;
    w.room.tick();
    most = Math.max(most, calls);
  }
  assert.equal(most, 1);
});

test("a bot uses only what it was told", () => {
  const sent: any[] = [];
  let now = 0;
  const bot = new Bot({ now: () => now, random: () => 0.01, send: (m) => sent.push(m), pos: () => {}, path: () => [], see: () => [] }, 0, maps);
  const players = [0, 1, 2, 3].map((slot) => ({ slot, name: `B${slot}`, look: { color: slot, hat: "none" as const }, bot: true, online: true, alive: true, voted: false, voice: false }));
  const state: any = { phase: "reveal", players, settings: { map: "sf", speed: 5 }, trouble: null, meeting: null };
  bot.receive({ t: "welcome", you: 0, token: "", now, state });
  bot.receive({ t: "me", me: { role: "flock", alive: true, mates: [], jobs: [], bagAt: 0, mimicAt: 0, troubleAt: 0, bellLeft: 1, bellAt: 0, hatch: null } });
  bot.receive({ t: "state", state: { ...state, phase: "play" } });
  bot.receive({ t: "ev", ev: { e: "bagged", by: 2, slot: 1, x: 0, z: 0 } });
  bot.receive({ t: "state", state: { ...state, phase: "meeting", meeting: { by: 0, body: 1, voteAt: 1000, endAt: 9000 } } });
  for (; now < 10_000; now += 200) bot.think(now);
  assert.ok(sent.some((m) => m.t === "chat" && m.text === "I saw B2 bag B1!"));
  assert.deepEqual(sent.filter((m) => m.t === "vote"), [{ t: "vote", slot: 2 }]);
});
