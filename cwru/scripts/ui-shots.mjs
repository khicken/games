// UI screenshots: every screen on desktop, then the main ones on a phone.
// usage: node scripts/ui-shots.mjs <outDir> [base] [desktop|phone|both]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const [OUT = "shots/ui", BASE = "http://localhost:3203/cwru", WHICH = "both"] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"],
});
for (const kind of WHICH === "both" ? ["desktop", "phone"] : [WHICH]) {
  const ctx = await browser.newContext(kind === "desktop" ? { viewport: { width: 1440, height: 810 } } : { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("pageerror", String(e)));
  const shot = (n) => p.screenshot({ path: `${OUT}/${kind}-${n}.png` });
  const key = async (k, ms = 900) => (await p.keyboard.press(k), p.waitForTimeout(ms));
  await p.goto(`${BASE}?t=11&w=clear&room=uishots&offline=1`, { waitUntil: "load" });
  await p.waitForTimeout(9000);
  await shot("title");
  await p.getByRole("button", { name: "Explore campus" }).click();
  await p.waitForTimeout(1500);
  await shot("explore");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(900);
  await p.evaluate(() => window.__ui.play());
  await p.waitForTimeout(500);
  await shot("loading");
  await p.waitForFunction(() => !!window.__cwru, null, { timeout: 90000 });
  await p.waitForTimeout(6000);
  await shot("game");
  const ev = (d) => p.evaluate((d) => window.dispatchEvent(new CustomEvent("cwru:event", { detail: d })), d);
  await ev({ t: "quest", done: true, title: "Feed three squirrels", xp: 60 });
  await ev({ t: "toast", text: "Picked up a coffee", icon: "coin" });
  await p.waitForTimeout(900);
  await shot("toast");
  await p.waitForTimeout(4000);
  await ev({ t: "level", level: 12, title: "Quad Regular" });
  await p.waitForTimeout(1500);
  await shot("level");
  await p.waitForTimeout(3500);
  for (const [o, n] of [["pause", "pause"], ["map", "map"], ["wardrobe", "wardrobe"], ["controls", "controls"]]) {
    await p.evaluate((o) => window.__ui.open(o), o);
    await p.waitForTimeout(1200);
    await shot(n);
    if (o === "pause") {
      await p.getByRole("button", { name: "Settings" }).click();
      await p.waitForTimeout(500);
      await shot("settings");
    }
  }
  await p.evaluate(() => window.__ui.open(null));
  await p.waitForTimeout(500);
  if (kind === "desktop") {
    await key("Enter");
    await shot("chat");
    await key("Escape");
    await p.evaluate(() => window.__cwru.game.act({ t: "bike" }));
    await p.waitForTimeout(2500);
    await shot("bike");
  }
  await ctx.close();
}
await browser.close();
