// End-to-end check: two players join, see each other, walk, chat. Saves screenshots to shots/play/.
// usage: node scripts/play-test.mjs [baseUrl]   (default http://localhost:3200/cwru)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3200/cwru";
const OUT = "shots/play";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--autoplay-policy=no-user-gesture-required", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});

async function player(name, room) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/WebSocket|relay|ERR_|404/.test(m.text()) && errors.push(m.text()));
  await page.goto(`${BASE}?room=${room}`);
  await page.waitForTimeout(2500);
  const nameBox = page.locator("input").first();
  await nameBox.fill(name).catch(() => {});
  await page.getByRole("button", { name: /play/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}

const room = "test-" + Math.random().toString(36).slice(2, 7);
const a = await player("Alice", room);
const b = await player("Bob", room);

const fps = (page) =>
  page.evaluate(
    () =>
      new Promise((r) => {
        let n = 0;
        const t0 = performance.now();
        const f = () => {
          n++;
          if (performance.now() - t0 < 2000) requestAnimationFrame(f);
          else {
            const i = window.__cwru.render.renderer.info.render;
            r({ fps: Math.round(n / 2), calls: i.calls, tris: i.triangles });
          }
        };
        requestAnimationFrame(f);
      }),
  );

console.log("A perf", await fps(a.page));

// wait for peers
let seen = false;
for (let i = 0; i < 30 && !seen; i++) {
  await sleep(1000);
  seen = await a.page.evaluate(() => window.__cwru.net.players().size > 0);
}
console.log("A sees B:", seen);

// Bob walks forward 3 s, running
const st0 = await b.page.evaluate(() => ({ ...window.__cwru.player.state }));
await b.page.locator("canvas").first().focus().catch(() => {});
await b.page.keyboard.down("w");
await b.page.keyboard.down("Shift");
await sleep(3000);
await b.page.keyboard.up("Shift");
await b.page.keyboard.up("w");
const st1 = await b.page.evaluate(() => ({ ...window.__cwru.player.state }));
console.log("B moved", Math.hypot(st1.x - st0.x, st1.z - st0.z).toFixed(1), "m; anim now", st1.anim);
await sleep(800);
const view = await a.page.evaluate(() => [...window.__cwru.net.players().values()].map((p) => ({ name: p.name, x: +p.x.toFixed(1), z: +p.z.toFixed(1) })));
console.log("A's view of B", view, "B real", { x: +st1.x.toFixed(1), z: +st1.z.toFixed(1) });

// chat
await b.page.keyboard.press("Enter");
await sleep(400);
await b.page.keyboard.type("hi from the quad");
await b.page.keyboard.press("Enter");
await sleep(2000);
const got = await a.page.evaluate(() => document.body.innerText.includes("hi from the quad"));
console.log("A got chat:", got);

// feed squirrel quest etc: just screenshot
await a.page.screenshot({ path: `${OUT}/a.png` });
await b.page.screenshot({ path: `${OUT}/b.png` });

// night + snow look
await a.page.goto(`${BASE}?room=${room}&t=21&w=snow`);
await a.page.waitForTimeout(2000);
await a.page.getByRole("button", { name: /play/i }).first().click();
await a.page.waitForFunction(() => !!window.__cwru, null, { timeout: 60000 });
await sleep(4000);
await a.page.screenshot({ path: `${OUT}/a-night-snow.png` });

console.log("errors A", a.errors.slice(0, 5));
console.log("errors B", b.errors.slice(0, 5));
await browser.close();
