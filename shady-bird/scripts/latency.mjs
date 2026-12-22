// node scripts/latency.mjs <url> <clients> [seconds]
import WebSocket from "ws";

const [url = "ws://localhost:1999", clients = "4", seconds = "10"] = process.argv.slice(2);
const base = url.replace(/^http/, "ws").replace(/\/+$/, "");
const N = Number(clients);
const SECONDS = Number(seconds);
const PER_ROOM = 10;
const run = Math.random().toString(36).slice(2, 8).toUpperCase();

const welcome = [];
const rtt = [];
const relay = [];
const sentAt = new Map(); // "room:slot:seq" -> time
const all = [];
let measuring = false;

function client(i) {
  const room = Math.floor(i / PER_ROOM);
  const c = { room, slot: -1, x: 0, z: 0, placed: false, seq: 0, seen: new Map(), down: 0, up: 0 };
  const started = performance.now();
  const q = new URLSearchParams({ create: i % PER_ROOM === 0 ? "1" : "0", name: `lat${i}`, color: String(i % 10), hat: "none" });
  c.ws = new WebSocket(`${base}/room/LAT-${run}-${room}?${q}`, { perMessageDeflate: false });
  c.ws.binaryType = "arraybuffer";
  return new Promise((ok, fail) => {
    setTimeout(() => fail(new Error(`client ${i}: no welcome after 10 s`)), 10_000).unref();
    c.ws.on("error", fail);
    c.ws.on("close", () => fail(new Error(`client ${i}: closed before welcome`)));
    c.ws.on("message", (data, binary) => {
      const now = performance.now();
      if (measuring) c.down += data.byteLength;
      if (binary) {
        const d = new DataView(data);
        if (d.getUint8(0) !== 2) return;
        for (let o = 10; o < d.byteLength; o += 7) {
          const slot = d.getUint8(o);
          if (slot === c.slot) {
            if (!c.placed) {
              c.x = d.getInt16(o + 1, true);
              c.z = d.getInt16(o + 3, true);
              c.placed = true;
            }
            continue;
          }
          const seq = d.getUint8(o + 5);
          if (c.seen.get(slot) === seq) continue;
          c.seen.set(slot, seq);
          const t = sentAt.get(`${room}:${slot}:${seq}`);
          if (measuring && t !== undefined) relay.push(now - t);
        }
        return;
      }
      const m = JSON.parse(data.toString());
      if (m.t === "welcome") {
        c.slot = m.you;
        welcome.push(now - started);
        ok(c);
      } else if (m.t === "pong") {
        if (measuring) rtt.push(now - m.c);
      } else if (m.t === "ev" && m.ev.e === "place") {
        c.x = Math.round(m.ev.x * 100);
        c.z = Math.round(m.ev.z * 100);
        c.placed = true;
      } else if (m.t === "bye") fail(new Error(`client ${i}: ${m.why}`));
    });
  });
}

const send = (c, data) => {
  if (c.ws.readyState !== WebSocket.OPEN) return;
  if (measuring) c.up += data.length ?? data.byteLength;
  c.ws.send(data);
};

// The yaw byte carries a sequence number, because the server relays it unchanged and the bird can stand still.
function move(c) {
  c.seq = (c.seq + 1) & 255;
  const d = new DataView(new ArrayBuffer(7));
  d.setUint8(0, 1);
  d.setInt16(1, c.x, true);
  d.setInt16(3, c.z, true);
  d.setUint8(5, c.seq);
  sentAt.set(`${c.room}:${c.slot}:${c.seq}`, performance.now());
  send(c, d.buffer);
}

try {
  // The creator of each room goes first.
  for (let r = 0; r * PER_ROOM < N; r++) all.push(await client(r * PER_ROOM));
  const rest = [...Array(N).keys()].filter((i) => i % PER_ROOM);
  all.push(...(await Promise.all(rest.map(client))));
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

await new Promise((ok) => setTimeout(ok, 300));
// Uneven gaps (50 ms on average). A fixed timer can lock to one phase of the server tick and bias the result.
let running = true;
const every = (ms, fn) => {
  const next = () => setTimeout(() => { if (running) { fn(); next(); } }, ms * (0.6 + Math.random() * 0.8));
  next();
};
for (const c of all) {
  every(50, () => move(c));
  every(200, () => send(c, JSON.stringify({ t: "ping", c: performance.now() })));
}
await new Promise((ok) => setTimeout(ok, 500));
measuring = true;
await new Promise((ok) => setTimeout(ok, SECONDS * 1000));
measuring = false;
running = false;
for (const c of all) c.ws.close();

const pct = (a, p) => (a.length ? a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor((a.length * p) / 100))].toFixed(1) : "-");
const row = (name, a) => ({ metric: name, p50: pct(a, 50), p95: pct(a, 95), p99: pct(a, 99), samples: a.length });
console.log(`${base}  clients=${N}  seconds=${SECONDS}`);
console.table([row("connect to welcome ms", welcome), row("ping rtt ms", rtt), row("position relay ms", relay)]);
console.table(all.map((c, i) => ({ client: i, "down B/s": Math.round(c.down / SECONDS), "up B/s": Math.round(c.up / SECONDS) })));
process.exit(0);
