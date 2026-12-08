// Watches the squirrels frame by frame and reports glitches: teleports, jitter, floating or sunk bodies, squirrels
// inside buildings, on roads, or spinning. Screenshots go to shots/squirrels/.
// usage: node scripts/squirrel-probe.mjs [baseUrl]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3700/cwru";
const OUT = "shots/squirrels";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${BASE}?t=13&w=clear`);
await page.waitForTimeout(2500);
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!window.__cwru, null, { timeout: 120000 });
await page.waitForTimeout(3000);

// Record squirrel transforms every animation frame for `secs`, then analyse in the page.
async function watch(label, secs, setup) {
  await page.evaluate(setup ?? (() => {}));
  const r = await page.evaluate(async (secs) => {
    const c = window.__cwru;
    let body = null;
    c.life.group.traverse((o) => {
      if (!body && o.isInstancedMesh && o.count === 34) body = o;
    });
    if (!body) return { err: "no squirrel mesh" };
    const N = body.count;
    const frames = [];
    const m = new (c.player.state.constructor === Object ? Object : Object)();
    const t0 = performance.now();
    await new Promise((done) => {
      const tick = () => {
        const a = body.instanceMatrix.array;
        const f = { t: performance.now() - t0, p: [] };
        for (let i = 0; i < N; i++) {
          const o = i * 16;
          // forward (-z of the instance) yaw from the matrix, and translation
          f.p.push([a[o + 12], a[o + 13], a[o + 14], Math.atan2(-a[o + 8], -a[o + 10])]);
        }
        frames.push(f);
        if (performance.now() - t0 < secs * 1000) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    const w = c.world;
    const P = c.player.state;
    const issues = { teleport: 0, fastSpin: 0, floating: 0, sunk: 0, onRoad: 0, inBuilding: 0, jitter: 0 };
    const examples = {};
    const note = (k, s) => {
      issues[k]++;
      (examples[k] ??= []).length < 4 && examples[k].push(s);
    };
    const surf = {};
    for (let i = 0; i < N; i++) {
      let flips = 0, lastDx = 0, lastDz = 0;
      for (let f = 1; f < frames.length; f++) {
        const [x0, y0, z0, a0] = frames[f - 1].p[i];
        const [x, y, z, a] = frames[f].p[i];
        const dt = Math.max(1, frames[f].t - frames[f - 1].t) / 1000;
        const d = Math.hypot(x - x0, z - z0);
        if (d > 1.5) note("teleport", `#${i} ${d.toFixed(1)}m in one frame at (${x.toFixed(0)},${z.toFixed(0)})`);
        let da = Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0)));
        if (da / dt > 25) note("fastSpin", `#${i} ${(da / dt).toFixed(0)} rad/s`);
        const dx = x - x0, dz = z - z0;
        if (d > 0.002 && lastDx * dx + lastDz * dz < 0) flips++;
        if (d > 0.002) { lastDx = dx; lastDz = dz; }
      }
      if (flips > frames.length * 0.25) note("jitter", `#${i} reversed direction ${flips}x in ${frames.length} frames`);
      const [x, y, z] = frames[frames.length - 1].p[i];
      const g = w.heightAt(x, z);
      const s = w.surfaceAt(x, z);
      surf[s] = (surf[s] || 0) + 1;
      if (y - g > 0.25 && y - g < 1.2) note("floating", `#${i} ${(y - g).toFixed(2)}m above ground on ${s}`);
      if (y - g < -0.05) note("sunk", `#${i} ${(g - y).toFixed(2)}m below ground`);
      if (s === "road" || s === "asphalt") note("onRoad", `#${i} on ${s} at (${x.toFixed(0)},${z.toFixed(0)})`);
      const hit = w.collide ? null : null;
      if (w.buildingAt && w.buildingAt(x, z)) note("inBuilding", `#${i} at (${x.toFixed(0)},${z.toFixed(0)})`);
    }
    return { frames: frames.length, fps: frames.length / secs, player: [P.x.toFixed(0), P.z.toFixed(0)], issues, examples, surf, worldKeys: Object.keys(w).join(",") };
  }, secs);
  console.log(`\n== ${label}`);
  console.log(JSON.stringify(r, null, 1));
  return r;
}

const tp = (x, z, yaw) => page.evaluate(([x, z, yaw]) => { window.__cwru.player.teleport(x, z, yaw); window.__cwru.cam.snap(yaw, 0.25); }, [x, z, yaw]);

await tp(0, -10, 0);
await sleep(2500);
await watch("Case Quad, standing still", 8);
await page.screenshot({ path: `${OUT}/quad-still.png` });

// close-up of the nearest squirrel
await page.evaluate(() => {
  const c = window.__cwru;
  let body = null;
  c.life.group.traverse((o) => { if (!body && o.isInstancedMesh && o.count === 34) body = o; });
  const a = body.instanceMatrix.array, P = c.player.state;
  let best = 0, bd = 1e9;
  for (let i = 0; i < 34; i++) { const d = Math.hypot(a[i * 16 + 12] - P.x, a[i * 16 + 14] - P.z); if (d < bd) { bd = d; best = i; } }
  const x = a[best * 16 + 12], z = a[best * 16 + 14];
  c.player.teleport(x + 2.2, z + 2.2, Math.atan2(2.2, 2.2));
  c.cam.snap(Math.atan2(2.2, 2.2), 0.1);
});
await sleep(400);
await page.screenshot({ path: `${OUT}/closeup-1.png` });
await sleep(1200);
await page.screenshot({ path: `${OUT}/closeup-2.png` });

// run through the quad
await page.keyboard.down("Shift");
await page.keyboard.down("w");
const runP = watch("Case Quad, running", 5);
await runP;
await page.keyboard.up("w");
await page.keyboard.up("Shift");
await page.screenshot({ path: `${OUT}/after-run.png` });

await tp(34, -534, 0);
await sleep(2500);
await watch("Mather Quad after teleport", 8);
await page.screenshot({ path: `${OUT}/mather.png` });

await tp(-249, -232, 0);
await sleep(2500);
await watch("Wade Lagoon", 6);
await page.screenshot({ path: `${OUT}/lagoon.png` });

console.log("\npage errors:", errors);
await browser.close();
