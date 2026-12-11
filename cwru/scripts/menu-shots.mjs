// Screenshots of the pause menu's pages: desktop, phone on its side, phone upright.
// node scripts/menu-shots.mjs <outDir> [base] [desktop|land|port|all] [page,page]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = process.argv[2];
const base = process.argv[3] || "http://localhost:4008/cwru";
const which = process.argv[4] || "all";
const pages = (process.argv[5] || "Severance,People,Settings").split(",");
mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"],
});
const VIEWS = {
  desktop: { viewport: { width: 1440, height: 810 } },
  land: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  port: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
};
for (const [v, o] of Object.entries(VIEWS)) {
  if (which !== "all" && which !== v) continue;
  const c = await b.newContext(o);
  const p = await c.newPage();
  p.on("pageerror", (e) => console.log(v, "pageerror", e.message));
  // a returning student: some places found, a couple of quests done
  await p.addInitScript(() => {
    if (!localStorage.getItem("cwru-progress"))
      localStorage.setItem("cwru-progress", JSON.stringify({ v: 1, xp: 60, level: 2, coins: 20, unlocked: ["hat-cap", "print-case"], done: ["welcome", "squirrel", "club:Film Society", "tour:case-quad", "tour:strosacker"], stats: {} }));
  });
  await p.goto(`${base}?t=11&w=clear&room=uishots&offline=1`, { waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => window.__ui, null, { timeout: 90000 });
  await p.evaluate(() => window.__ui.play());
  await p.waitForFunction(() => window.__cwru, null, { timeout: 120000 });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: join(out, `${v}-hud.png`) });
  await p.evaluate(() => window.__ui.open("pause"));
  await p.waitForTimeout(900);
  await p.screenshot({ path: join(out, `${v}-pause.png`) });
  for (const n of pages) {
    const t = p.locator("[data-menu]").getByRole("button", { name: new RegExp(n, "i") }).first();
    if (!(await t.count())) continue;
    await t.click();
    await p.waitForTimeout(500);
    await p.screenshot({ path: join(out, `${v}-${n.toLowerCase().replace(/\W/g, "")}.png`) });
  }
  // anything wider or taller than its box?
  const over = await p.evaluate(() => [...document.querySelectorAll("[data-menu] *")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible" && e.clientWidth).map((e) => e.className.toString().slice(0, 60) + " | " + e.textContent.slice(0, 40)).slice(0, 8));
  if (over.length) console.log(v, "cut off:", over);
  await c.close();
}
await b.close();
