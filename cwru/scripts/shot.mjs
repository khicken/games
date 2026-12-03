// Quick screenshot of the game at a given query string. usage: node scripts/shot.mjs "t=13&w=clear" out.png
import { chromium } from "playwright-core";
const [q = "", out = "shots/play/shot.png", base = "http://localhost:3200/cwru"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: false, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.goto(`${base}?${q}`);
await page.waitForTimeout(2500);
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!document.querySelector(".cl-layer"), null, { timeout: 60000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: out });
await browser.close();
