// Lab screenshot driver: node scripts/shoot-world.mjs [port] [shot specs JSON]
// Each spec: { name, view?, cam?: [px,py,pz,tx,ty,tz], hours?, weather?, q?, wait? }
import { chromium } from "playwright-core";
const port = process.argv[2] || "3101";
const specs = JSON.parse(process.argv[3] || '[{"name":"quad","view":"quad"}]');
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
const pg = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
pg.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.text().slice(0, 300)); });
pg.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
const q = specs[0].q || "high";
await pg.goto(`http://localhost:${port}/cwru/lab/world?q=${q}`, { waitUntil: "load", timeout: 180000 });
await pg.waitForFunction(() => !!window.__world, null, { timeout: 180000 });
for (const s of specs) {
  await pg.evaluate((s) => {
    const w = window.__world;
    if (s.hours !== undefined) w.render.setTime(s.hours);
    if (s.weather) w.render.setWeather(s.weather);
    if (s.snow !== undefined) w.render.setSnowCover(s.snow);
    if (s.view) w.view(s.view);
    if (s.cam) w.setCam(s.cam.slice(0, 3), s.cam.slice(3));
  }, s);
  await pg.waitForTimeout(s.wait ?? 2500);
  await pg.screenshot({ path: `shots/world/${s.name}.png` });
  console.log("shot", s.name, await pg.evaluate(() => document.getElementById("lab-info")?.textContent));
}
console.log(errs.slice(0, 15).join("\n"));
await b.close();
