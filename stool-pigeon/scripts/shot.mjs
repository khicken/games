// Screenshots with a real GPU. Only one browser runs at a time on this machine (lock folder).
// node scripts/shot.mjs <path> <out.png> [--size 1280x800] [--wait 2500] [--js "code run in the page before the shot"] [--touch]
import { chromium } from "playwright-core";
import { mkdirSync, rmdirSync, statSync } from "node:fs";
import { dirname } from "node:path";

const a = process.argv.slice(2);
const opt = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const [w, h] = opt("--size", "1280x800").split("x").map(Number);
const lock = "/private/tmp/stool-pigeon-gpu.lock";
export async function takeLock() {
  for (;;) {
    try { mkdirSync(lock); break; } catch {
      try { if (Date.now() - statSync(lock).mtimeMs > 120000) rmdirSync(lock); } catch {}
      await new Promise((r) => setTimeout(r, 300));
    }
  }
}
export const freeLock = () => { try { rmdirSync(lock); } catch {} };
export const launch = () => chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });

if (import.meta.url === `file://${process.argv[1]}`) {
  await takeLock();
  let b;
  try {
    b = await launch();
    const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: a.includes("--touch"), isMobile: a.includes("--touch") });
    p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(`[${m.type()}]`, m.text().slice(0, 300)));
    p.on("pageerror", (e) => console.log("[pageerror]", e.message));
    await p.goto(`http://localhost:3400/stool-pigeon${a[0] === "/" ? "" : a[0]}`, { waitUntil: "load" });
    await p.waitForTimeout(Number(opt("--wait", 2500)));
    const js = opt("--js", "");
    if (js) { console.log(JSON.stringify(await p.evaluate(js))); await p.waitForTimeout(400); }
    mkdirSync(dirname(a[1]), { recursive: true });
    await p.screenshot({ path: a[1] });
    console.log("saved", a[1]);
  } finally { await b?.close(); freeLock(); }
}
