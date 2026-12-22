// Voice through the real game: two microphones and one listener. node scripts/voice-game.mjs [base url]
import { takeLock, freeLock } from "./shot.mjs";
import { chromium } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:3401/stool-pigeon";
const ok = (c, m) => { console.log(c ? "ok  " : "FAIL", m); if (!c) process.exitCode = 1; };
await takeLock(); let b;
try {
  b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const pages = [];
  const open = async (url) => { const c = await b.newContext({ viewport: { width: 640, height: 480 }, permissions: ["microphone"] }); const p = await c.newPage(); p.on("pageerror", (e) => ok(false, e.message)); await p.addInitScript(() => sessionStorage.setItem("stool-pigeon-test", "1")); await p.goto(url); pages.push(p); return p; };
  const joined = (p) => p.waitForFunction(() => window.sp?.session.hud.you >= 0);
  const host = await open(base); await host.getByRole("button", { name: "Create room" }).click(); await joined(host);
  const code = await host.evaluate(() => sp.session.hud.state.code);
  for (let i = 0; i < 2; i++) { const p = await open(`${base}?room=${code}`); await p.getByRole("button", { name: `Join ${code}` }).click(); await joined(p); }
  const slots = await Promise.all(pages.map((p) => p.evaluate(() => sp.session.hud.you)));
  const got = (p, slot) => p.evaluate(async (slot) => { const pc = window.sp.voice?.connections().get(slot); let n = 0; if (pc) (await pc.getStats()).forEach((s) => { if (s.type === "inbound-rtp") n = s.packetsReceived; }); return n; }, slot);
  const flow = async (p, slot) => { const x = await got(p, slot); await p.waitForTimeout(1000); return (await got(p, slot)) - x; };
  ok((await host.evaluate(() => !window.sp.voice?.connections().size)), "no connection while all microphones are off");
  const t = Date.now(); await pages[0].keyboard.press("KeyV"); await pages[1].keyboard.press("KeyV");
  for (const [to, from] of [[1, 0], [0, 1], [2, 0], [2, 1]]) { while ((await got(pages[to], slots[from])) < 3) { if (Date.now() - t > 12000) throw new Error(`no audio ${from} -> ${to}`); await pages[to].waitForTimeout(30); } }
  console.log(`     all audio flows ${Date.now() - t} ms after the key`);
  ok((await flow(pages[2], slots[0])) > 5, "listener with no microphone hears the host");
  await pages[0].keyboard.press("KeyV"); await pages[0].waitForTimeout(700);
  ok((await flow(pages[1], slots[0])) === 0, "microphone off stops the audio");
} catch (e) { ok(false, e.message); } finally { await b?.close(); freeLock(); }
