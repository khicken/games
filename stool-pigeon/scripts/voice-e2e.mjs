// Voice mesh and sound check in a real Chrome, on the lab page of the running dev server.
// node scripts/voice-e2e.mjs
import { takeLock, freeLock } from "./shot.mjs";
import { chromium } from "playwright-core";

const URL = "http://localhost:3400/stool-pigeon/lab/audio";
let failures = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

await takeLock();
let browser;
// the lock is stale after 2 min, so this run must end before that
const guard = setTimeout(() => { console.log("FAIL timeout"); freeLock(); process.exit(1); }, 110000);
try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const context = await browser.newContext({ permissions: ["microphone"] });
  const pages = [];
  for (let i = 0; i < 3; i++) {
    const p = await context.newPage();
    p.on("pageerror", (e) => { console.log("[pageerror]", e.message); failures++; });
    p.on("response", (r) => r.status() >= 400 && console.log(`[${i} ${r.status()}]`, r.url()));
    p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(`[${i} ${m.type()}]`, m.text().slice(0, 300)));
    await p.goto(`${URL}?slot=${i}`, { waitUntil: "load" });
    await p.waitForFunction(() => window.lab);
    if (i === 0) console.log(`     all sound buffers ready ${await p.evaluate(() => window.lab.sound.ready.then(() => performance.now().toFixed(0)))} ms after page start`);
    pages.push(p);
  }
  const [a, b, c] = pages;

  // ---------- sounds ----------
  const rows = await a.evaluate(() => window.lab.analyse());
  console.table(rows.filter((r) => !/^coo\.(?!0|1$|18|19)/.test(r.name)));
  check(rows.every((r) => r.nan === 0), `no NaN in ${rows.length} buffers`);
  check(rows.every((r) => r.peakDb <= -2.9), `peaks at or below -3 dBFS (max ${Math.max(...rows.map((r) => r.peakDb))})`);
  check(rows.every((r) => r.rmsDb > -60), "no silent buffer");
  check(rows.every((r) => r.tail < 0.02), "no click at the end");
  const off = rows.filter((r) => r.target !== null && Math.abs(r.rmsDb - r.target) > 3);
  check(off.length === 0, `loudness within 3 dB of target ${off.map((r) => `${r.name} ${r.rmsDb}/${r.target}`).join(", ")}`);

  await a.mouse.click(5, 5);
  const cost = await a.evaluate(async () => {
    const s = window.lab.sound;
    s.unlock();
    await new Promise((r) => setTimeout(r, 200));
    s.setAmbience("sr");
    s.setTension(0.5);
    s.setListener(0, 0);
    const names = ["step", "coo", "bell", "click", "win", "report"];
    const times = [];
    for (let i = 0; i < 300; i++) {
      const t = performance.now();
      s.play(names[i % names.length], { x: 3, z: 1, slot: i % 10 });
      times.push(performance.now() - t);
      if (i % 6 === 5) await new Promise((r) => setTimeout(r, 10));
    }
    s.setAmbience("sf");
    s.setTension(0);
    s.setAmbience(null);
    times.sort((x, y) => x - y);
    return { median: times[150], p99: times[297], max: times[299] };
  });
  console.log("     play() ms", cost);
  check(cost.p99 < 1, "play() under 1 ms (p99)");

  // ---------- voice ----------
  // page c has no microphone: it must still hear
  await a.evaluate(() => window.lab.voice.enable());
  await b.evaluate(() => window.lab.voice.enable());

  const inbound = (p, slot) => p.evaluate(async (slot) => {
    const pc = window.lab.voice.connections().get(slot);
    if (!pc) return { pc: false, state: "none", packets: 0, energy: 0, delay: 0, emitted: 0 };
    let packets = 0, energy = 0, delay = 0, emitted = 0, target = 0, codec = "", fmtp = "", sent = 0;
    const stats = await pc.getStats();
    stats.forEach((s) => {
      if (s.type === "inbound-rtp" && s.kind === "audio") {
        packets = s.packetsReceived; energy = s.totalAudioEnergy ?? 0; delay = s.jitterBufferDelay ?? 0; emitted = s.jitterBufferEmittedCount ?? 0; target = s.jitterBufferTargetDelay ?? 0;
        const c = stats.get(s.codecId);
        codec = c?.mimeType ?? ""; fmtp = c?.sdpFmtpLine ?? "";
      }
      if (s.type === "outbound-rtp" && s.kind === "audio") sent = s.bytesSent;
    });
    return { pc: true, state: pc.connectionState, packets, energy, delay, emitted, target, codec, fmtp, sent };
  }, slot);
  const flowing = async (p, slot, ms = 1000) => {
    const x = await inbound(p, slot);
    await wait(ms);
    const y = await inbound(p, slot);
    return { packets: y.packets - x.packets, energy: y.energy - x.energy, sent: (y.sent ?? 0) - (x.sent ?? 0), jitterMs: y.emitted > x.emitted ? ((y.delay - x.delay) / (y.emitted - x.emitted)) * 1000 : null, targetMs: y.emitted > x.emitted ? ((y.target - x.target) / (y.emitted - x.emitted)) * 1000 : null, state: y.state, codec: y.codec, fmtp: y.fmtp };
  };
  const setPeers = (p, list) => p.evaluate((l) => window.lab.voice.setPeers(l), list);
  const connected = async (p, slots) => {
    const start = Date.now();
    await p.waitForFunction((s) => s.every((x) => window.lab.voice.connections().get(x)?.connectionState === "connected"), slots, { timeout: 15000, polling: 20 });
    return Date.now() - start;
  };
  const all = () => Promise.all([setPeers(a, [1, 2]), setPeers(b, [0, 2]), setPeers(c, [0, 1])]);

  const start = Date.now();
  await all();
  await Promise.all([connected(a, [1, 2]), connected(b, [0, 2]), connected(c, [0, 1])]);
  console.log(`     full mesh connected in ${Date.now() - start} ms`);
  // checked at once: noise suppression soon removes the beep of the fake microphone
  const speaking = await c.evaluate(async () => {
    for (let i = 0; i < 40; i++) {
      if (document.body.innerText.includes("Speaking: 0") || document.body.innerText.includes("Speaking: 1")) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  });
  check(speaking, "onSpeaking fires for a remote bird");

  await wait(3000);
  for (const [name, p, from] of [["b hears a", b, 0], ["a hears b", a, 1], ["c (no mic) hears a", c, 0], ["c (no mic) hears b", c, 1]]) {
    const f = await flowing(p, from);
    check(f.packets > 5 && f.energy > 0, `${name}: ${f.packets} packets/s, energy ${f.energy.toExponential(1)}, jitter buffer ${f.jitterMs?.toFixed(0)} ms (target ${f.targetMs?.toFixed(0)} ms)`);
  }
  const enc = await a.evaluate(async () => {
    const pc = window.lab.voice.connections().get(1);
    const read = async () => {
      const stats = await pc.getStats();
      let out;
      stats.forEach((s) => { if (s.type === "outbound-rtp" && s.kind === "audio") out = { bytes: s.bytesSent, header: s.headerBytesSent, packets: s.packetsSent, fmtp: stats.get(s.codecId)?.sdpFmtpLine, t: s.timestamp }; });
      return out;
    };
    const x = await read();
    await new Promise((r) => setTimeout(r, 2000));
    const y = await read();
    return { fmtp: y.fmtp, kbps: ((y.bytes - x.bytes) * 8) / (y.t - x.t), headerKbps: ((y.header - x.header) * 8) / (y.t - x.t), packetsPerSecond: ((y.packets - x.packets) * 1000) / (y.t - x.t) };
  });
  console.log("     encoder", enc);
  check(/usedtx=1/.test(enc.fmtp) && /maxaveragebitrate=24000/.test(enc.fmtp) && enc.kbps < 32, "encoder has DTX and 24 kbps");
  // cut: only b changes (a has not heard yet). Audio must stop in both directions.
  const before = await inbound(a, 1);
  const cutMs = await b.evaluate(() => {
    const t = performance.now();
    window.lab.voice.setPeers([2]);
    return performance.now() - t;
  });
  await wait(600);
  const oneSide = await flowing(a, 1);
  check(oneSide.packets === 0, `b cuts a (${cutMs.toFixed(1)} ms): a gets ${oneSide.packets} packets from b (had ${before.packets})`);
  check(oneSide.state === "connected", `a cannot tell from the connection (state ${oneSide.state})`);
  // a still sends, but b plays nothing from a: no speaking light, nothing to the speaker
  const heard = await b.evaluate(async () => {
    for (let i = 0; i < 20; i++) {
      if (/Speaking: .*0/.test(document.body.innerText)) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  });
  check(!heard, "b has no speaking signal from a");
  await setPeers(a, [2]);
  await wait(600);
  const back = await flowing(b, 0);
  check(back.packets === 0, `after a cuts too, b gets ${back.packets} packets from a`);
  await setPeers(c, []);
  await wait(600);
  const rest = await flowing(a, 2);
  check(rest.packets === 0, `a gets ${rest.packets} packets from c after c removed everyone`);
  const parkedRe = Date.now();
  await all();
  await a.waitForFunction(async () => {
    let n = 0;
    (await window.lab.voice.connections().get(1).getStats()).forEach((s) => { if (s.type === "inbound-rtp") n = s.packetsReceived; });
    window.first ??= n;
    return n > window.first;
  }, null, { polling: 20, timeout: 5000 });
  console.log(`     audio back ${Date.now() - parkedRe} ms after re-add`);
  await wait(1000);
  for (const [name, p, from] of [["b hears a", b, 0], ["a hears b", a, 1], ["c hears a", c, 0]]) {
    const f = await flowing(p, from);
    check(f.packets > 5 && f.energy > 0, `after re-add, ${name}: ${f.packets} packets/s`);
  }

  // one side adds first: the other ignores it until its own setPeers
  await Promise.all(pages.map(async (p) => { await p.reload(); await p.waitForFunction(() => window.lab); }));
  await a.evaluate(() => window.lab.voice.enable());
  await b.evaluate(() => window.lab.voice.enable());
  await setPeers(c, [0, 1]);
  await wait(500);
  await setPeers(a, [1, 2]);
  await wait(300);
  const early = await inbound(b, 0);
  check(!early.pc, "b stays closed to a until b adds a");
  const re = Date.now();
  await setPeers(b, [0, 2]);
  await Promise.all([connected(a, [1, 2]), connected(b, [0, 2]), connected(c, [0, 1])]);
  console.log(`     late joiner mesh connected in ${Date.now() - re} ms`);
  await wait(1000);
  const late = await flowing(b, 0);
  check(late.packets > 5, `late add, b hears a: ${late.packets} packets/s`);

  // one side reloads (rejoin): the other rebuilds its connection
  await b.reload();
  await b.waitForFunction(() => window.lab);
  await b.evaluate(() => window.lab.voice.enable());
  await setPeers(b, [0, 2]);
  await Promise.all([connected(a, [1, 2]), connected(b, [0, 2]), connected(c, [0, 1])]);
  await wait(1500);
  for (const [name, p, from] of [["rejoined b hears a", b, 0], ["a hears rejoined b", a, 1]]) {
    const f = await flowing(p, from);
    check(f.packets > 5, `${name}: ${f.packets} packets/s`);
  }

  // fast toggles, as at the end of a meeting
  for (let i = 0; i < 5; i++) {
    await a.evaluate(() => { window.lab.voice.setPeers([]); window.lab.voice.setPeers([1, 2]); });
    await b.evaluate(() => { window.lab.voice.setPeers([2]); window.lab.voice.setPeers([0, 2]); });
    await wait(i * 30);
  }
  await Promise.all([connected(a, [1, 2]), connected(b, [0, 2]), connected(c, [0, 1])]);
  await wait(1500);
  const after = await flowing(b, 0);
  check(after.packets > 5, `after 5 fast toggles b hears a: ${after.packets} packets/s`);
  for (const [i, p] of pages.entries()) {
    const s = await p.evaluate(() => ({ ...window.lab.stats, failed: window.lab.voice.failed() }));
    console.log(`     page ${i} signaling: ${s.messages} messages, ${s.bytes} bytes, largest ${s.largest} B, failed peers [${s.failed}]`);
  }
  // cost of one clean connection
  await Promise.all(pages.map(async (p) => { await p.reload(); await p.waitForFunction(() => window.lab); }));
  const one = Date.now();
  await Promise.all([setPeers(a, [1]), setPeers(b, [0])]);
  await Promise.all([connected(a, [1]), connected(b, [0])]);
  const oneMs = Date.now() - one;
  await wait(1500);
  const totals = await Promise.all([a, b].map((p) => p.evaluate(() => window.lab.stats)));
  console.log(`     one pair: connected in ${oneMs} ms, ${totals[0].messages + totals[1].messages} messages, ${totals[0].bytes + totals[1].bytes} bytes`);
} catch (e) {
  console.log("FAIL", e.message);
  failures++;
} finally {
  clearTimeout(guard);
  await browser?.close();
  freeLock();
}
console.log(failures ? `${failures} failures` : "all passed");
process.exit(failures ? 1 : 0);
