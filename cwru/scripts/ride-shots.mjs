// Close-up portraits of the ride poses (scooter, skateboard stance and push) -> shots/ride/close-*.png
// usage: node scripts/ride-shots.mjs [baseUrl] [all|scoot|skate]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const BASE = process.argv[2] || "http://localhost:3220/cwru";
const OUT = "shots/ride";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: false, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on("pageerror", (e) => console.log("ERR", String(e)));
await page.goto(`${BASE}?room=close-${Math.random().toString(36).slice(2, 6)}&t=13&w=clear`);
await page.waitForTimeout(2500);
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!window.__cwru, null, { timeout: 90000 });
await sleep(2000);
const W = (f, a) => page.evaluate(f, a);
for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -400); await sleep(60); }
const which = process.argv[3] || "all";
const pose = async (name, setup) => {
  await W(setup);
  await sleep(900);
  for (const [tag, d] of [["side", Math.PI / 2], ["back", 0], ["front", Math.PI], ["side2", -Math.PI / 2]]) {
    await W((d) => window.__cwru.cam.snap(window.__cwru.player.state.yaw + d, 0.1), d);
    await sleep(500);
    await page.screenshot({ path: `${OUT}/close-${name}-${tag}.png`, clip: { x: 290, y: 90, width: 700, height: 610 } });
  }
};
const sp = await W(() => window.__cwru.world.data.spawn);
const at = () => W(([x, z]) => window.__cwru.player.teleport(x, z, 0.4), [sp.x + 3, sp.z - 6]);
if (which === "all" || which === "scoot") {
  // take one from the scooter dock nearest spawn
  await W(([sx, sz]) => {
    const list = window.__cwru.bikes.racks.list.filter((r) => r.kind === "scooter");
    list.sort((a, b) => Math.hypot(a.x - sx, a.z - sz) - Math.hypot(b.x - sx, b.z - sz));
    const s = list[0].slots[1];
    window.__cwru.player.teleport(s.x + Math.sin(s.yaw) * 1.8, s.z + Math.cos(s.yaw) * 1.8, s.yaw);
  }, [sp.x, sp.z]);
  await sleep(500);
  await page.keyboard.press("e");
  await sleep(400);
  await pose("scoot", () => {});
  await page.keyboard.press("e");
  await sleep(300);
}
if (which === "all" || which === "skate") {
  await at();
  await W(() => window.__cwru.game.act({ t: "board" }));
  await sleep(300);
  await pose("skate", () => {});
  // push: hold w a moment
  await page.keyboard.down("w");
  await sleep(450);
  for (const [tag, d] of [["side", Math.PI / 2], ["back", 0]]) {
    await W((d) => window.__cwru.cam.snap(window.__cwru.player.state.yaw + d, 0.1), d);
    await sleep(80);
    await page.screenshot({ path: `${OUT}/close-push-${tag}.png`, clip: { x: 290, y: 90, width: 700, height: 610 } });
  }
  await page.keyboard.up("w");
}
await browser.close();
