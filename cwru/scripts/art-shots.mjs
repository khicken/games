// Art pass screenshots: title backdrop + several campus spots for each time/weather, plus GPU frame time.
// usage: node scripts/art-shots.mjs <outDir> [tag] [configs] [spots]   e.g. node scripts/art-shots.mjs shots/art2 before
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const [OUT = "shots/art2", TAG = "x", CFG = "noon,golden,night,overcast,snow", SPOTS = "quad,lagoon,pbl,ksl,street", BASE = "http://localhost:3203/cwru", QUAL = ""] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const CONFIGS = { noon: "t=12.5&w=clear", golden: "t=16.4&w=clear", night: "t=21&w=clear", overcast: "t=13&w=cloudy", snow: "t=11&w=snow", snownight: "t=20&w=snow", rain: "t=14&w=rain", summer: "t=12.5&w=clear&season=summer", sgolden: "t=19.3&w=clear&season=summer", fall: "t=15&w=clear&season=fall", spring: "t=11&w=clear&season=spring", snight: "t=21.5&w=clear&season=summer" };
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const hideUi = `*{visibility:hidden !important} canvas{visibility:visible !important}`;

for (const c of CFG.split(",")) {
  const q = CONFIGS[c] || c;
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.on("pageerror", (e) => console.log("pageerror", String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/WebSocket|relay|ERR_|404|favicon/.test(m.text())) console.log("console", m.text().slice(0, 1500)); });

  if (QUAL) await page.addInitScript((qq) => { try { const k = "cwru.prefs.v1"; const o = JSON.parse(localStorage.getItem(k) || "{}"); localStorage.setItem(k, JSON.stringify({ v: 1, ...o, quality: qq })); } catch {} }, QUAL);
  await page.goto(`${BASE}?${q}&offline=1`);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${OUT}/${TAG}-${c}-title.png` });
  await page.getByRole("button", { name: /play/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  // let snow cover ease in
  if (/snow/.test(q)) await page.waitForTimeout(3000);
  const style = await page.addStyleTag({ content: hideUi });
  const zones = await page.evaluate(() => window.__cwru.world.data.zones.map((z) => ({ id: z.id, name: z.name, x: z.x, z: z.z })));
  if (c === CFG.split(",")[0]) console.log(zones.map((z) => z.id + ":" + z.name).join(" | "));
  const find = (re) => zones.find((z) => re.test(z.id + " " + z.name));
  const sp = await page.evaluate(() => window.__cwru.world.data.spawn);
  const look = (id, deg, dist, pitch = 0.12) => {
    const z = zones.find((q) => q.id === id);
    if (!z) return null;
    const a = (deg * Math.PI) / 180, x = z.x + Math.sin(a) * dist, zz = z.z + Math.cos(a) * dist;
    return { x, z: zz, yaw: Math.atan2(-(z.x - x), -(z.z - zz)), pitch };
  };
  const spots = {
    quad: { x: sp.x, z: sp.z, yaw: sp.yaw, pitch: 0.18 },
    quad2: look("adelbert", 200, 45, 0.1),
    lagoon: look("wade-lagoon", 160, 45, 0.06),
    sev: look("severance", 200, 75, 0.1),
    cma: look("cma", 180, 120, 0.06),
    pbl: look("pbl", 230, 55, 0.05),
    ksl: look("ksl", 160, 60, 0.08),
    street: look("euclid", 90, 0, 0.08),
    uptown: look("uptown", 0, 30, 0.08),
  };
  for (const s of SPOTS.split(",")) {
    const p = spots[s];
    if (!p) { console.log("no spot", s); continue; }
    await page.waitForFunction(() => !!window.__cwru && !!window.__cwru.player, null, { timeout: 60000 });
    await page.evaluate((p) => {
      const g = window.__cwru;
      g.player.teleport(p.x, p.z, p.yaw);
      g.cam.snap(p.yaw, p.pitch);
    }, p);
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${OUT}/${TAG}-${c}-${s}.png` });
  }
  // perf at the quad
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 60000 });
  const perf = await page.evaluate(async (p) => {
    const g = window.__cwru;
    g.player.teleport(p.x, p.z, p.yaw);
    g.cam.snap(p.yaw, p.pitch);
    await new Promise((r) => setTimeout(r, 1000));
    const R = g.render.renderer, gl = R.getContext();
    const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const RR = g.render; const orig = RR.render.bind(RR);
    const qs = [];
    let cpu = 0, n = 0;
    RR.render = () => {
      const t0 = performance.now();
      let qq = null;
      if (ext) { qq = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, qq); }
      orig();
      if (ext) { gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(qq); }
      cpu += performance.now() - t0; n++;
    };
    let frames = 0; const t0 = performance.now();
    await new Promise((r) => { const f = () => { frames++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
    RR.render = orig;
    await new Promise((r) => setTimeout(r, 300));
    let gpu = 0, gn = 0;
    for (const qq of qs) { if (gl.getQueryParameter(qq, gl.QUERY_RESULT_AVAILABLE)) { gpu += gl.getQueryParameter(qq, gl.QUERY_RESULT) / 1e6; gn++; } gl.deleteQuery(qq); }
    const i = R.info.render;
    return { fps: Math.round(frames / 3), cpuRenderMs: +(cpu / n).toFixed(2), gpuMs: gn ? +(gpu / gn).toFixed(2) : null, calls: i.calls, tris: i.triangles };
  }, spots.quad);
  console.log(c, JSON.stringify(perf));
  void style;
  await page.close();
}
await browser.close();
