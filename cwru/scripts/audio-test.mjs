// Recorded sound check: the sample manifest loads, every clip that loads on Play decodes, each bed plays where it
// should (fair, Euclid, lagoon, brook, night, rain, snow, a building, Veale's pool), steps / car door / horn / engine
// fetch their clips, the settings page shows the CC BY credits, no page errors, and no OscillatorNode starts during
// play except UI cues (every start is counted; the game counts the ones on its UI bus). The mix: at spawn, on Euclid,
// at the lagoon, in KSL and in Veale an AnalyserNode on the summed output (tapped where the game connects to the
// speakers) and one on each of the ambience and UI buses: no clipping, and a UI click / chime stands above the beds.
// Loops: Chrome's own decode of each loop file is as long as the manifest says and has no step at the seam.
// usage: node scripts/audio-test.mjs [baseUrl]   (default http://localhost:4002/cwru)   Screenshots: shots/audio/.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:4002/cwru";
const OUT = "shots/audio";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = "") => {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  " + info : ""}`);
};

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--autoplay-policy=no-user-gesture-required", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => {
  localStorage.setItem("cwru.prefs.v1", JSON.stringify({ v: 1, name: "Audio", quality: "low", volume: 0.8 }));
  // count every oscillator and buffer start, whoever makes them
  const C = (window.__audioCount = { osc: 0, buf: 0, oscAt: [] });
  const os = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) {
    C.osc++;
    if (C.oscAt.length < 40) C.oscAt.push(String(new Error().stack).split("\n").slice(2, 9).map((s) => s.trim().split(" ")[1]).join("<"));
    return os.apply(this, a);
  };
  // tap the summed output: whatever the game connects to the speakers also feeds an analyser
  const cn = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (d, ...r) {
    if (d instanceof AudioDestinationNode && !window.__outTap) {
      const an = this.context.createAnalyser();
      an.fftSize = 2048;
      cn.call(this, an);
      window.__outTap = an;
    }
    return cn.call(this, d, ...r);
  };
  const bs = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) {
    C.buf++;
    return bs.apply(this, a);
  };
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/WebSocket|relay|ERR_|404|favicon/.test(m.text()) && errors.push(m.text().slice(0, 300)));
const W = (f, arg) => page.evaluate(f, arg);
const key = async (k, ms = 80) => {
  await page.keyboard.down(k);
  await sleep(ms);
  await page.keyboard.up(k);
};
const beds = () => W(() => window.__cwruAudio.beds());
const tp = (x, z, yaw = 0) => W(([x, z, yaw]) => window.__cwru.player.teleport(x, z, yaw), [x, z, yaw]);
const settle = () => sleep(2600); // two ambience ticks and the gain ramps
const dB = (v) => +(20 * Math.log10(Math.max(v, 1e-6))).toFixed(1);
const mixes = [];
/** Peak and RMS (dBFS) of the output and the ambience bus with only the beds, then of the UI bus and output while a
 *  click and an xp chime play. */
async function mix(label) {
  const r = await W(async () => {
    const A = window.__cwruAudio, c = A.core(), ctx = c.ctx, buf = new Float32Array(2048);
    const mk = (n) => {
      const a = ctx.createAnalyser();
      a.fftSize = 2048;
      n.connect(a);
      return a;
    };
    const an = { out: window.__outTap, amb: mk(c.amb), ui: mk(c.ui) };
    const meas = async (ms) => {
      const m = {};
      for (const k in an) m[k] = { pk: 0, ss: 0, n: 0 };
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        for (const k in an) {
          an[k].getFloatTimeDomainData(buf);
          let s = 0, p = 0;
          for (let i = 0; i < buf.length; i++) (s += buf[i] * buf[i]), (p = Math.max(p, Math.abs(buf[i])));
          m[k].pk = Math.max(m[k].pk, p);
          m[k].ss += s / buf.length;
          m[k].n++;
        }
        await new Promise((r) => setTimeout(r, 35));
      }
      for (const k in m) m[k] = { pk: m[k].pk, rms: Math.sqrt(m[k].ss / Math.max(1, m[k].n)) };
      return m;
    };
    const beds = await meas(3000);
    const cue = meas(1600);
    A.ui("click");
    setTimeout(() => A.ui("xp"), 700);
    const withCue = await cue;
    an.amb.disconnect();
    an.ui.disconnect();
    return { beds, withCue };
  });
  const m = { at: label, outPk: dB(Math.max(r.beds.out.pk, r.withCue.out.pk)), outRms: dB(r.beds.out.rms), ambPk: dB(r.beds.amb.pk), ambRms: dB(r.beds.amb.rms), uiPk: dB(r.withCue.ui.pk) };
  mixes.push(m);
  console.log("      mix " + JSON.stringify(m));
  return m;
}

// ---- before Play: no audio, credits on the title settings ----
await page.goto(`${BASE}?room=au${Date.now() % 100000}&t=12&w=clear&offline=1`, { timeout: 180000 });
await sleep(5000);
const pre = await W(() => ({ osc: window.__audioCount.osc, buf: window.__audioCount.buf }));
check("no audio before Play", pre.osc === 0 && pre.buf === 0, JSON.stringify(pre));
const man = await W(() => fetch("/cwru/sfx/manifest.json").then((r) => (r.ok ? r.json() : null)).catch(() => null));
check("sfx manifest is served", !!man, man ? `${Object.keys(man.files).length} files${man.fake ? " (FAKE stand-ins)" : ""}` : "");
if (!man) {
  await browser.close();
  process.exit(1);
}

await page.getByRole("button", { name: /play/i }).first().click({ timeout: 60000 });
await page.waitForFunction(() => !!window.__cwru && !!window.__cwru.player && !!window.__cwruAudio, null, { timeout: 180000 });
await sleep(1500);
check("recorded ambience is in charge (not the synth fallback)", (await W(() => window.__cwruAudio.mode())) === "recorded");
const eager = Object.entries(man.files).filter(([, f]) => !f.lazy).map(([n]) => n);
let got = [];
for (let i = 0; i < 40; i++) {
  got = await W(() => window.__cwruAudio.samples());
  if (eager.every((n) => got.includes(n))) break;
  await sleep(500);
}
check("every clip that loads on Play decodes", eager.every((n) => got.includes(n)), `missing ${eager.filter((n) => !got.includes(n)).join(",") || "none"}`);
const lazyEarly = Object.entries(man.files).filter(([n, f]) => f.lazy && got.includes(n)).map(([n]) => n);
check("lazy clips wait until they are needed", lazyEarly.length <= 1, lazyEarly.join(","));
await sleep(1500);
await mix("spawn");

const places = await W(() => window.__cwruAudio.places());
const R = (h, w) => W(([h, w]) => (window.__cwru.render.setTime(h), window.__cwru.render.setWeather(w)), [h, w]);

// ---- the fair at noon ----
await R(12, "clear");
await tp(places.fair[0], places.fair[1] + 14);
await settle();
let b = await beds();
check("fair at noon: crowd, campus day, winter birds, wind, distant traffic", b.crowd > 0.3 && b.day > 0.2 && b.winter > 0.05 && b.wind > 0.05 && b.traffic > 0.1 && b.night === 0, JSON.stringify(b));

// ---- Euclid: the street and a bus ----
const e = places.euclid;
const ei = 2 * Math.floor(e.length / 4);
await tp(e[ei] + 6, e[ei + 1] + 6);
await settle();
b = await beds();
const busLoaded = (await W(() => window.__cwruAudio.samples())).includes("bus");
check("on Euclid: traffic up close, the bus clip loaded", b.traffic > 0.5 && busLoaded && b.crowd < 0.2, JSON.stringify({ traffic: b.traffic, crowd: b.crowd, busLoaded }));
await mix("Euclid");

// ---- water: lagoon shore, then the brook ----
async function nearestLand(pts, from) {
  return W(
    ([pts, from]) => {
      const { world, player } = window.__cwru;
      const v = player.position.clone();
      let best = null;
      for (let i = 0; i < pts.length; i += 2)
        for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4], [6, 6], [-6, -6], [6, -6], [-6, 6]]) {
          const x = pts[i] + dx, z = pts[i + 1] + dz, d = Math.hypot(x - from[0], z - from[1]);
          if (best && d > best.d) continue;
          v.set(x, world.heightAt(x, z) + 0.05, z);
          if (world.collide(v, 0.3, 1.6)) continue;
          if (world.swimAt && world.swimAt(x, z, v.y, { level: 0, bed: 0 })) continue;
          best = { x, z, d };
        }
      return best;
    },
    [pts, from],
  );
}
const ps0 = await W(() => [window.__cwru.player.state.x, window.__cwru.player.state.z]);
const lag = await nearestLand(places.water, ps0);
if (lag) {
  await tp(lag.x, lag.z);
  await settle();
  b = await beds();
  check("at the lagoon edge: lapping water", b.lagoon > 0.1, JSON.stringify({ lagoon: b.lagoon, at: [Math.round(lag.x), Math.round(lag.z)] }));
  await mix("lagoon");
} else check("found a dry spot by the water", false);
const brk = places.brook.length ? await nearestLand(places.brook, [places.brook[0], places.brook[1]]) : null;
if (brk) {
  await tp(brk.x, brk.z);
  await settle();
  b = await beds();
  check("by Doan Brook: the creek", b.brook > 0.1, JSON.stringify({ brook: b.brook }));
} else check("found a dry spot by the brook", false, `${places.brook.length / 2} brook points`);

// ---- time and weather ----
await tp(places.fair[0], places.fair[1] + 14);
await R(23, "clear");
await settle();
b = await beds();
check("night: the night bed, no day bed or birds", b.night > 0.2 && b.day < 0.05 && b.winter < 0.05 && b.spring < 0.05, JSON.stringify({ night: b.night, day: b.day, winter: b.winter }));
await R(14, "rain");
await settle();
b = await beds();
check("rain: the rain bed, few birds", b.rain > 0.3 && b.winter < 0.1, JSON.stringify({ rain: b.rain, winter: b.winter }));
await R(14, "snow");
await settle();
b = await beds();
check("snow: the snow hush, no rain", b.snow > 0.3 && b.rain < 0.05, JSON.stringify({ snow: b.snow, rain: b.rain }));
await R(12, "clear");

// ---- footsteps ----
const buf0 = await W(() => window.__audioCount.buf);
await page.keyboard.down("w");
await sleep(1800);
await page.keyboard.up("w");
const buf1 = await W(() => window.__audioCount.buf);
check("walking plays recorded steps", buf1 - buf0 >= 3, `${buf1 - buf0} clips`);

// ---- a car: door, horn, engine ----
const C = await W(() => {
  const { cars, world, player } = window.__cwru;
  const v = player.position.clone(), sp = world.data.spawn;
  const list = cars.list.filter((c) => !c.driver).map((c) => ({ c, d: Math.hypot(c.x - sp.x, c.z - sp.z) })).sort((a, b) => a.d - b.d);
  for (const { c } of list) {
    const s = Math.sin(c.yaw), co = Math.cos(c.yaw), x = c.x - 1.5 * co, z = c.z + 1.5 * s;
    v.set(x, world.heightAt(x, z) + 0.05, z);
    if (!world.collide(v, 0.3, 1.6)) return { x, z, yaw: c.yaw - Math.PI / 2 };
  }
  return null;
});
if (C) {
  await tp(C.x, C.z, C.yaw);
  await sleep(800);
  await key("e");
  await sleep(900);
  await key("q");
  await page.keyboard.down("w");
  await sleep(1500);
  await page.keyboard.up("w");
  await sleep(600);
  const s = await W(() => ({ driving: window.__cwru.cars.driving, got: window.__cwruAudio.samples() }));
  await key("e");
  await sleep(800);
  check("car: door, horn and engine clips play", s.driving && ["car-door", "car-horn", "car-idle"].every((n) => s.got.includes(n)), JSON.stringify({ driving: s.driving, car: s.got.filter((n) => n.startsWith("car")) }));
} else check("found a parked car", false);

// ---- inside: room tone, then Veale's pool hall ----
const doors = await W(() => window.__cwru.interiors.doors().map((d) => ({ bid: d.bid, name: d.name, main: d.main })));
const ksl = doors.find((d) => /kelvin smith/i.test(d.name) && d.main) ?? doors.find((d) => d.main && d.name);
const veale = doors.find((d) => /natatorium/i.test(d.name));
if (ksl) {
  await W((bid) => window.__cwru.interiors.enter(bid), ksl.bid);
  await sleep(3500);
  b = await beds();
  check(`inside ${ksl.name}: room tone, no pool`, b.room > 0.3 && b.pool === 0, JSON.stringify({ room: b.room, pool: b.pool }));
  await mix("KSL");
  await W(() => window.__cwru.interiors.exit());
  await sleep(2000);
}
if (veale) {
  await W((bid) => window.__cwru.interiors.enter(bid), veale.bid);
  await sleep(3500);
  b = await beds();
  check("inside Veale Natatorium: the pool hall", b.pool > 0.4 && b.room === 0, JSON.stringify({ pool: b.pool, room: b.room }));
  await mix("Veale");
  const s0 = await W(() => window.__audioCount.buf);
  await W(() => window.__cwru.game && 0);
  await W(() => window.__cwru.interiors.exit());
  await sleep(1500);
  void s0;
} else check("found Veale Natatorium's door", false);

// ---- oscillators: only UI cues during play ----
const osc = await W(() => ({ all: window.__audioCount.osc, ui: window.__cwruAudio.oscUi(), at: window.__audioCount.oscAt, ev: window.__cwruAudio.events(), world: window.__cwruAudio.oscWorld() }));
check("no OscillatorNode starts in play except UI cues", osc.all - osc.ui === 0, JSON.stringify(osc));

// ---- the mix ----
check("mix: no clipping on the summed output (peak under -0.5 dBFS everywhere)", mixes.length === 5 && mixes.every((m) => m.outPk < -0.5), mixes.map((m) => `${m.at} ${m.outPk}`).join(", "));
// a cue's peak 9 dB+ over the beds' RMS (the beds vary from run to run: random loop starts, wind); a bus pass or a
// chirp in a bed can still peak near a click, which is fine (shown, not judged)
check("mix: UI cues stand 9 dB+ over the beds", mixes.every((m) => m.uiPk >= m.ambRms + 9), mixes.map((m) => `${m.at} ui ${m.uiPk} / beds rms ${m.ambRms} pk ${m.ambPk}`).join(", "));

// ---- loops: Chrome's decode has the manifest's length and a smooth seam ----
const seams = await W(async (files) => {
  const out = {};
  for (const [n, f] of files) {
    const b = await fetch(`/cwru/sfx/${n}.ogg`).then((r) => r.arrayBuffer()).then((a) => new OfflineAudioContext(1, 48000, 48000).decodeAudioData(a));
    const sr = b.sampleRate, P = Math.round((f.pad ?? 0) * sr), N = f.pad ? Math.round(f.dur * sr) : b.length;
    let worst = 0;
    for (let c = 0; c < b.numberOfChannels; c++) {
      const x = b.getChannelData(c), d = [];
      for (let i = P + N - sr; i < P + N - 1; i++) d.push(Math.abs(x[i + 1] - x[i]));
      d.sort((p, q) => p - q);
      worst = Math.max(worst, Math.abs(x[P] - x[P + N - 1]) / Math.max(1e-6, d[Math.floor(d.length * 0.99)]));
    }
    out[n] = { len: b.length - Math.round((f.dur + 2 * (f.pad ?? 0)) * sr), seam: +worst.toFixed(2) };
  }
  return out;
}, Object.entries(man.files).filter(([, f]) => f.loop));
check("loops: decoded length matches, seam step under 3x the 99th-percentile sample step", Object.values(seams).every((v) => Math.abs(v.len) <= 2 && v.seam < 3), JSON.stringify(seams));

// ---- the credits on the settings page ----
await key("Escape");
await sleep(900);
const st = page.getByRole("button", { name: /settings/i }).first();
if (await st.count()) await st.click().catch(() => {});
await sleep(800);
const cr = page.locator("[data-testid=sound-credits]");
const hasCr = (await cr.count()) > 0;
if (hasCr) {
  await cr.locator("summary").click();
  await sleep(400);
  await cr.scrollIntoViewIfNeeded().catch(() => {});
}
await page.screenshot({ path: `${OUT}/credits.png` });
const crText = hasCr ? await cr.innerText() : "";
check("settings shows the CC BY sound credits", man.attribution.length === 0 || man.attribution.every((l) => crText.includes(l.slice(0, 40))), `${man.attribution.length} lines`);

check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
const bad = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - bad}/${results.length} passed`);
process.exit(bad ? 1 : 0);
