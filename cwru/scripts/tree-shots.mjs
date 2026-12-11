// Screenshots of trees and seasons: fixed cameras (from above and at eye height) x dates.
// usage: node scripts/tree-shots.mjs [baseUrl] [outDir] [spots] [dates] [hour] [quality] [weather]
//   dates: YYYY-MM-DD or MM-DD, comma separated (reloads the game for each). Prints draw calls and triangles.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const [BASE = "http://localhost:4010/cwru", OUT = "shots/trees", ONLY = "", DATES = "", HOUR = "13", QUAL = "high", WX = "clear"] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
// eye: [x, height above ground, z]; top: straight down over [x, z] from h
const SPOTS = {
  quad: { eye: [-8, 2, 75], at: [5, 5, -30] },
  quadtop: { top: [0, 0, 150] },
  lagoon: { eye: [-190, 2, -160], at: [-235, 4, -300] },
  lagoontop: { top: [-230, -230, 190] },
  mather: { eye: [-30, 2, -560], at: [60, 5, -540] },
  mathertop: { top: [34, -534, 150] },
  oval: { eye: [-240, 2, -700], at: [-330, 6, -800] },
  ovaltop: { top: [-285, -756, 200] },
  euclid: { eye: [-60, 2, -270], at: [120, 5, -330] },
  srv: { eye: [520, 2, 355], at: [640, 8, 400] },
  srvtop: { top: [637, 396, 200] },
  nrv: { eye: [120, 2, -1040], at: [180, 6, -1110] },
  nrvtop: { top: [138, -1072, 180] },
  sev2: { eye: [-10, 45, -130], at: [-85, 5, -250] },
  sev3: { top: [-85, -260, 160] },
  sevtop: { top: [-85, -245, 70] },
  sev: { eye: [-60, 2, -225], at: [-90, 6, -262] },
  q125: { eye: [-5, 2, 112], at: [12, 8, 127] },
  srvhill: { eye: [455, 3, 150], at: [530, 12, 205] },
  srvhilltop: { top: [520, 200, 220] },
  hessler: { eye: [130, 2, -745], at: [220, 5, -800] },
  ksltop: { top: [-125, -373, 150] },
  iseb: { eye: [-40, 2, 90], at: [-90, 8, 40] },
  isebtop: { top: [-79, 58, 120] },
  nordtop: { top: [17, 166, 120] },
  high: { eye: [60, 60, 160], at: [-10, 0, -80] },
  far: { eye: [-285, 45, -640], at: [-285, 20, -1400] },
};
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript((q) => localStorage.setItem("cwru.prefs.v1", JSON.stringify({ v: 1, name: "Shots", quality: q })), QUAL);
for (const date of DATES ? DATES.split(",") : [""]) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 400)));
  page.on("console", (m) => { if (m.type() === "error" && !/WebSocket|relay|ERR_|404|favicon/.test(m.text())) console.log(m.text().slice(0, 1200)); });
  const q = date ? (/^\d/.test(date) ? `&date=${date}` : `&season=${date}`) : "";
  await page.goto(`${BASE}?room=tr${Date.now() % 100000}&t=${HOUR}&w=${WX}&offline=1&dpr=fixed${q}`, { timeout: 180000 });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: /play/i }).first().click({ timeout: 90000 });
  await page.waitForFunction(() => !!window.__cwru && !!window.__cwru.player, null, { timeout: 180000 });
  await page.waitForTimeout(3500);
  await page.addStyleTag({ content: `*{visibility:hidden !important} canvas{visibility:visible !important}` });
  await page.evaluate(() => {
    for (const c of document.querySelectorAll("canvas")) if (c.clientWidth < 400) c.style.setProperty("visibility", "hidden", "important");
    const g = window.__cwru, R = g.render, cam = R.camera, orig = R.render.bind(R);
    R.render = () => {
      const s = R.__shot;
      if (s) { cam.up.set(...s.up); cam.position.set(...s.e); cam.lookAt(...s.a); cam.updateMatrixWorld(); g.player.avatar.root.visible = false; }
      orig();
    };
  });
  for (const name of (ONLY || Object.keys(SPOTS).join(",")).split(",")) {
    const s = SPOTS[name];
    if (!s) { console.log("no spot", name); continue; }
    await page.evaluate((s) => {
      const g = window.__cwru, W = g.world, h = (x, z) => W.heightAt(x, z);
      const [x, z] = s.top ? [s.top[0], s.top[1]] : [s.eye[0], s.eye[2]];
      g.player.teleport(x, z, 0);
      g.render.__shot = s.top ? { e: [x, h(x, z) + s.top[2], z], a: [x, 0, z], up: [0, 0, -1] } : { e: [x, h(x, z) + s.eye[1], z], a: [s.at[0], h(s.at[0], s.at[2]) + s.at[1], s.at[2]], up: [0, 1, 0] };
    }, s);
    await page.waitForTimeout(2200);
    const n = await page.evaluate(() => { const i = window.__cwru.render.renderer.info.render; let nt = 0; window.__cwru.world.group.traverse((o) => { if (o.name === "trees-near") nt += (o.count * (o.geometry.index?.count ?? o.geometry.attributes.position.count)) / 3; }); return [i.calls, i.triangles, nt]; }).catch(() => []);
    const f = `${OUT}/${name}${date ? "-" + date : ""}.jpg`;
    await page.screenshot({ path: f, type: "jpeg", quality: 88 });
    console.log(f, `${n[0]} calls, ${n[1]} triangles (near trees ${Math.round(n[2])})`);
  }
  await page.close();
}
await browser.close();
