// Weak-laptop stand-in: the game on a 4x slowed CPU, or on the software GPU (--soft, Windows WARP), with adaptive
// resolution left on. Prints frame times and the resolution step it settles on.
// usage: node scripts/perf-weak.mjs [baseUrl] [quality] [seconds] [--soft]
import { chromium } from "playwright-core";
const soft = process.argv.includes("--soft");
const [BASE = "http://localhost:3901/cwru", QUAL = "medium", SEC = "30"] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", `--use-angle=${soft ? "d3d11-warp" : "d3d11"}`, "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"],
});
const ctx = await browser.newContext({ viewport: { width: soft ? 960 : 1536, height: soft ? 540 : 864 }, deviceScaleFactor: 1 });
await ctx.addInitScript((q) => localStorage.setItem("cwru.prefs.v1", JSON.stringify({ v: 1, name: "Weak", quality: q })), QUAL);
const page = await ctx.newPage();
await page.goto(`${BASE}?room=weak${Date.now() % 100000}&t=13.5&w=clear&offline=1&season=summer`, { timeout: 180000 });
await page.waitForTimeout(6000);
await page.getByRole("button", { name: /play/i }).first().click({ timeout: 120000 });
await page.waitForFunction(() => !!window.__cwru?.player, null, { timeout: 240000 });
await page.waitForTimeout(4000);
if (!soft) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
const out = await page.evaluate(async (sec) => {
  const g = window.__cwru, R = g.render;
  g.player.teleport(20, 40, 0);
  const rows = [], t0 = performance.now();
  let last = t0, at = t0, fr = [];
  const base = R.render.bind(R);
  R.render = () => { base(); const n = performance.now(); fr.push(n - last); last = n; };
  while (performance.now() - t0 < sec * 1000) {
    await new Promise((r) => setTimeout(r, 3000));
    const b = fr.sort((a, c) => a - c); fr = [];
    rows.push({ s: Math.round((performance.now() - t0) / 1000), p50: +(b[b.length >> 1] ?? 0).toFixed(1), p95: +(b[(b.length * 0.95) | 0] ?? 0).toFixed(1), step: R.paceLevel, w: R.renderer.domElement.width, ktris: Math.round(R.renderer.info.render.triangles / 1000) });
  }
  return rows;
}, +SEC);
for (const r of out) console.log(JSON.stringify(r));
await browser.close();
