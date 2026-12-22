import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { allowedOrigin } from "../server/hub";
import { startServer, type ServerOpts } from "../server/node";
import { CODE_RE, cleanCode, makeCode } from "../src/net/code";
import { createInterp } from "../src/net/interp";
import { connect } from "../src/net/link";
import { decodePos, encodeSnap, FLAG, type Pose, type RoomIO, type RoomLike, type ServerMsg } from "../src/shared/contracts";

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function until(cond: () => unknown, ms = 3000) {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) assert.fail("timed out");
    await wait(5);
  }
}

// Just enough of a room to exercise the transports.
class Fake implements RoomLike {
  conns = new Map<string, { slot: number; x: number; z: number; yaw: number }>();
  joins: { name: string; token?: string; create: boolean }[] = [];
  got: unknown[] = [];
  positions = 0;
  constructor(private io: RoomIO) {}
  get empty() { return this.conns.size === 0; }
  join(conn: string, hello: Parameters<RoomLike["join"]>[1]) {
    this.joins.push(hello);
    const slot = this.conns.size;
    this.conns.set(conn, { slot, x: 0, z: 0, yaw: 0 });
    this.io.send(conn, { t: "welcome", you: slot, token: hello.token ?? `tok-${hello.name}`, now: this.io.now(), state: {} as never });
  }
  leave(conn: string) { this.conns.delete(conn); }
  message(conn: string, msg: unknown) {
    const p = this.conns.get(conn)!;
    if (msg instanceof ArrayBuffer) {
      this.positions++;
      return void Object.assign(p, decodePos(msg));
    }
    const m = msg as { t: string; c: number; text: string };
    if (m.t === "ping") return this.io.send(conn, { t: "pong", c: m.c, now: this.io.now() });
    this.got.push(msg);
    if (m.text === "kick") {
      this.io.send(conn, { t: "bye", why: "kicked" });
      this.io.close(conn);
    }
    if (m.text === "drop") this.io.close(conn);
  }
  tick() {
    const snap = encodeSnap(this.io.now(), [...this.conns.values()].map((p) => ({ ...p, flags: 0 })));
    for (const c of this.conns.keys()) this.io.send(c, snap);
  }
}

async function serve(opts: ServerOpts = {}) {
  const rooms: Fake[] = [];
  const server = await startServer({ port: 0, ...opts, makeRoom: (io) => rooms[rooms.push(new Fake(io)) - 1] });
  process.env.NEXT_PUBLIC_ROOM_HOST = `localhost:${server.port}`;
  return { server, rooms };
}

function client(name: string, code = "TEST-ROOM") {
  const msgs: ServerMsg[] = [];
  const status: string[] = [];
  let poses: Pose[] = [];
  const link = connect({ code, create: true, name, look: { color: 1, hat: "cap" } }, {
    msg: (m) => msgs.push(m),
    snap: (_, p) => (poses = p),
    status: (s) => status.push(s),
  });
  return { link, msgs, status, poses: () => poses, welcomes: () => msgs.filter((m) => m.t === "welcome").length };
}

test("codes are valid, varied and cleaned from typed text and links", () => {
  const codes = new Set(Array.from({ length: 2000 }, makeCode));
  assert.ok(codes.size > 1995);
  for (const c of codes) {
    assert.match(c, CODE_RE);
    assert.equal(cleanCode(c), c);
    assert.doesNotMatch(c, /undefined/i);
  }
  assert.equal(cleanCode("  fluffy bagel 42137 "), "FLUFFY-BAGEL-42137");
  assert.equal(cleanCode("https://kalebkim.com/shady-bird?room=fluffy-bagel-42137&x=1"), "FLUFFY-BAGEL-42137");
  assert.equal(cleanCode("a!"), "");
  assert.equal(cleanCode("x".repeat(25)), "");
});

test("origin check", () => {
  for (const o of ["https://kalebkim.com", "https://www.kalebkim.com", "https://kalebkim-shady-bird-abc.vercel.app", "http://localhost:3400", undefined])
    assert.equal(allowedOrigin(o), true, String(o));
  for (const o of ["https://evil.com", "https://kalebkim.com.evil.com", "https://other.vercel.app", "https://kalebkim-shady-bird.vercel.app.evil.com", "null"])
    assert.equal(allowedOrigin(o), false, o);
});

test("health, bad code and bad origin", async () => {
  const { server, rooms } = await serve();
  const res = await fetch(`http://localhost:${server.port}/health`);
  assert.equal(await res.text(), "ok");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  const { default: WebSocket } = await import("ws");
  const refused = (path: string, origin?: string) =>
    new Promise<number>((ok) => {
      const ws = new WebSocket(`ws://localhost:${server.port}${path}`, { origin });
      ws.on("unexpected-response", (req, r) => { ok(r.statusCode!); req.destroy(); });
      ws.on("error", () => {});
    });
  assert.equal(await refused("/room/ab"), 404);
  assert.equal(await refused("/room/GOOD-CODE", "https://evil.com"), 403);
  assert.equal(rooms.length, 0);
  await server.close();
});

test("two clients join, relay positions, sync the clock, and send queued messages", async () => {
  const { server, rooms } = await serve();
  const a = client("a");
  a.link.send({ t: "chat", text: "early" });
  const b = client("b");
  await until(() => a.welcomes() && b.welcomes());
  assert.equal(rooms.length, 1);
  await until(() => rooms[0].got.length === 1);
  a.link.pos(1.23, -4.56, 1, 0);
  await until(() => b.poses().some((p) => p.x === 1.23 && p.z === -4.56));
  await until(() => a.link.rtt() > 0);
  assert.ok(Math.abs(a.link.serverNow() - Date.now()) < 50);
  a.link.close();
  b.link.close();
  await until(() => rooms[0].empty);
  await server.close();
});

test("unchanged positions are sent only as a keepalive", async () => {
  const { server, rooms } = await serve();
  const a = client("a");
  await until(() => a.welcomes());
  for (let i = 0; i < 22; i++) {
    a.link.pos(2, 2, 0, 0);
    await wait(50);
  }
  assert.ok(rooms[0].positions >= 2 && rooms[0].positions <= 4, `${rooms[0].positions} packets in 1.1 s`);
  a.link.close();
  await server.close();
});

test("reconnects with the token, and stops after bye", async () => {
  const { server, rooms } = await serve();
  const a = client("a");
  await until(() => a.welcomes());
  a.link.send({ t: "chat", text: "drop" });
  await until(() => a.welcomes() === 2);
  assert.ok(a.status.includes("retry"));
  assert.equal(rooms[0].joins[1].token, "tok-a");
  a.link.send({ t: "chat", text: "kick" });
  await until(() => a.status.at(-1) === "closed");
  await wait(300);
  assert.equal(rooms[0].joins.length, 2);
  await server.close();
});

test("an idle room is dropped and a later join gets a new one", async () => {
  const { server, rooms } = await serve({ idleMs: 100 });
  const a = client("a");
  await until(() => a.welcomes());
  a.link.close();
  await wait(400);
  const b = client("b");
  await until(() => b.welcomes());
  assert.equal(rooms.length, 2);
  b.link.close();
  await server.close();
});

test("a wrong code, a flood and an unused game do not keep a room awake", async () => {
  const { MAPS } = await import("../src/maps/index");
  const { Room } = await import("../src/shared/room");
  const { createHub } = await import("../server/hub");
  let ended = 0;
  const make = () => createHub((io) => new Room(io, "ABCD", MAPS), { idleGameMs: 150, onIdle: () => ended++ });
  const sock = () => ({ got: [] as string[], closed: false, send(d: string | ArrayBuffer) { if (typeof d === "string") this.got.push(d); }, close() { this.closed = true; } });
  const wrong = sock();
  make().open(wrong, new URLSearchParams({ create: "0", name: "x" }));
  assert.equal(ended, 1);
  assert.ok(wrong.closed && wrong.got[0].includes("No room with that code"));

  const flood = sock();
  const hub = make();
  const c = hub.open(flood, new URLSearchParams({ create: "1", name: "x" }));
  for (let i = 0; i < 250; i++) c.message("{}");
  assert.equal(flood.closed, true);
  hub.stop();

  const idle = sock();
  const d = make().open(idle, new URLSearchParams({ create: "1", name: "x" }));
  for (let i = 0; i < 8; i++) { d.message(JSON.stringify({ t: "ping", c: 1 })); await wait(40); }
  assert.equal(idle.closed, true);
  assert.match(idle.got.at(-1)!, /nobody played/);
  assert.equal(ended, 2);
});

test("a guest waits for the host after a server restart", async () => {
  const { server, rooms } = await serve();
  const a = client("a");
  await until(() => a.welcomes());
  const join = Fake.prototype.join;
  let refused = 0;
  Fake.prototype.join = function (conn, hello) {
    if (refused++ < 2) {
      (this as any).io.send(conn, { t: "bye", why: "No room with that code" });
      return (this as any).io.close(conn);
    }
    join.call(this, conn, hello);
  };
  a.link.send({ t: "chat", text: "drop" });
  await until(() => a.welcomes() === 2);
  Fake.prototype.join = join;
  assert.ok(rooms.length >= 1 && !a.msgs.some((m) => m.t === "bye"));
  a.link.close();
  await server.close();
});

test("simulated lag delays messages and keeps their order", async () => {
  const { server, rooms } = await serve({ lagMs: 40, jitterMs: 40 });
  const started = performance.now();
  const a = client("a");
  await until(() => a.welcomes());
  assert.ok(performance.now() - started >= 75);
  for (let i = 0; i < 30; i++) {
    a.link.send({ t: "chat", text: String(i) });
    await wait(3);
  }
  await until(() => rooms[0].got.length === 30);
  assert.deepEqual(rooms[0].got.map((m) => (m as { text: string }).text), Array.from({ length: 30 }, (_, i) => String(i)));
  a.link.close();
  await server.close();
});

const bird = (x: number, yaw = 0, slot = 1, flags: number = FLAG.moving): Pose => ({ slot, x, z: 0, yaw, flags });

// Each snapshot arrives the moment it is made, so local time and server time are the same.
function rig(t: TestContext) {
  let local = 0;
  t.mock.method(performance, "now", () => local);
  const it = createInterp();
  return {
    it,
    push(now: number, poses: Pose[]) {
      local = now;
      it.push(now, poses);
    },
    at(renderTime: number) {
      local = renderTime + it.delay;
      return it.sample();
    },
  };
}

test("interp: blends, turns the short way, and extrapolates for at most 120 ms", (t) => {
  const r = rig(t);
  r.push(1000, [bird(0, 6.2)]);
  r.push(1050, [bird(1, 0.1)]);
  const [p] = r.at(1025);
  assert.equal(p.x, 0.5);
  assert.ok(Math.abs(p.yaw - 6.2) < 0.2, `yaw ${p.yaw}`);
  assert.equal(r.at(1100)[0].x, 2);
  assert.ok(Math.abs(r.at(5000)[0].x - (1 + 120 / 50)) < 1e-9);
  assert.equal(r.at(1025)[0], p); // same object every time
});

test("interp: a still bird is not extrapolated and does not creep over a quiet gap", (t) => {
  const r = rig(t);
  r.push(950, [bird(0)]);
  r.push(1000, [bird(1, 0, 1, 0)]);
  assert.equal(r.at(1100)[0].x, 1);
  r.push(1250, [bird(1, 0, 1, 0)]);
  r.push(1500, [bird(2)]);
  assert.equal(r.at(1400)[0].x, 1);
  assert.equal(r.at(1475)[0].x, 1.5);
});

test("interp: snaps on a teleport", (t) => {
  const r = rig(t);
  r.push(1000, [bird(0)]);
  r.push(1050, [bird(10)]);
  assert.equal(r.at(1040)[0].x, 0);
  assert.equal(r.at(1050)[0].x, 10);
  assert.equal(r.at(1090)[0].x, 10);
});

test("interp: a bird that left the view goes after 150 ms and does not slide back", (t) => {
  const r = rig(t);
  r.push(1000, [bird(0), bird(5, 0, 2)]);
  r.push(1050, [bird(0.2), bird(5, 0, 2)]);
  r.push(1100, [bird(5, 0, 2)]);
  assert.equal(r.at(1150).length, 2);
  assert.equal(r.at(1150)[0].x, 0.2);
  assert.deepEqual(r.at(1250).map((p) => p.slot), [2]);
  for (let now = 1150; now <= 1300; now += 50) r.push(now, [bird(5, 0, 2)]);
  r.push(1350, [bird(2), bird(5, 0, 2)]);
  assert.equal(r.at(1330)[0].x, 2);
});

test("interp: the delay follows jitter within 60 to 180 ms", (t) => {
  let local = 0;
  t.mock.method(performance, "now", () => local);
  const run = (jitter: number) => {
    const it = createInterp();
    for (let i = 0; i < 200; i++) {
      local = i * 50 + 30 + (i % 4 === 0 ? jitter : 0);
      it.push(i * 50, [bird(0)]);
    }
    return it.delay;
  };
  assert.equal(run(0), 60);
  assert.equal(run(60), 120);
  assert.equal(run(500), 180);
});
