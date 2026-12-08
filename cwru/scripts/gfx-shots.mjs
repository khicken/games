// Rendering-quality grid: fixed cameras x lighting presets, for side-by-side comparison with real photos.
// usage: node scripts/gfx-shots.mjs [baseUrl] [outDir] [tag] [spots] [lights] [quality]
//   e.g. node scripts/gfx-shots.mjs http://localhost:3605/cwru shots/graphics before quad,uptown noon,gold,over high
// lights: noon (12.5 clear), gold (golden hour clear), over (12.5 cloudy), rain (12.5 rain), night (21 clear)
// Prints renderer draw calls / triangles / fps at each shot.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const [BASE = "http://localhost:3605/cwru", OUT = "shots/graphics", TAG = "x", ONLY = "", LIGHTS = "noon,gold,over", QUAL = "high"] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });

// eye [x, y above ground, z], look-at [x, y above ground, z]. +x east, +z south.
const SPOTS = {
  quad: { eye: [20, 1.7, 40], at: [-10, 8, -80] }, // Case Quad looking north to Adelbert / Amasa
  quadhi: { eye: [20, 12, 40], at: [-10, 8, -80] },
  mather: { eye: [-30, 1.7, -560], at: [60, 6, -540] }, // Mather Quad lawn: Guilford, Haydn, Clark
  uptown: { eye: [290, 1.7, -600], at: [360, 8, -660] }, // Uptown along Euclid
  lagoon: { eye: [-235, 1.7, -175], at: [-290, 8, -420] }, // Wade Lagoon looking north to the CMA
  euclid: { eye: [-60, 1.7, -270], at: [120, 6, -330] }, // Euclid Avenue looking east
  nrv: { eye: [120, 1.7, -960], at: [200, 6, -1060] }, // NRV houses
  srv: { eye: [420, 1.7, 230], at: [520, 8, 300] }, // SRV: Fayette, Noyes
  grass: { eye: [0, 1.7, -20], at: [-20, 0, -45] }, // lawn close-up on the Case Quad
};
// DATE=dec shoots on 8 Dec (low winter sun); default is 21 June to match the (mostly summer) reference photos.
const DEC = process.env.DATE === "dec";
const LIGHT = DEC
  ? { noon: [12.5, "clear"], gold: [16.1, "clear"], over: [12.5, "cloudy"], rain: [12.5, "rain"], night: [21, "clear"] }
  : { noon: [13.5, "clear"], gold: [19.9, "clear"], over: [13.5, "cloudy"], rain: [13.5, "rain"], night: [22.5, "clear"] };

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript((q) => localStorage.setItem("cwru.prefs.v1", JSON.stringify({ v: 1, name: "Shots", quality: q })), QUAL);
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("pageerror " + String(e)));
page.on("console", (m) => { if (m.type() === "error" && !/WebSocket|relay|ERR_|404|favicon/.test(m.text())) errs.push(m.text().slice(0, 400)); });
await page.goto(`${BASE}?room=gfx${Date.now() % 100000}&t=12.5&w=clear&offline=1&season=${process.env.SEASON || "summer"}`);
await page.waitForTimeout(5000);
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!window.__cwru && !!window.__cwru.player, null, { timeout: 90000 });
await page.waitForTimeout(2500);
await page.addStyleTag({ content: `*{visibility:hidden !important} canvas{visibility:visible !important}` });
await page.evaluate(() => { for (const c of document.querySelectorAll("canvas")) if (c.clientWidth < 400) c.style.setProperty("visibility", "hidden", "important"); });

for (const lname of LIGHTS.split(",")) {
  const [h, w] = LIGHT[lname];
  await page.evaluate(([h, w, dec]) => { const R = window.__cwru.render; R.setDate(dec ? new Date(2026, 11, 8) : new Date(2026, 5, 21)); R.setTime(h); R.setWeather(w); }, [h, w, DEC]);
  for (const name of (ONLY || Object.keys(SPOTS).join(",")).split(",")) {
    const s = SPOTS[name];
    if (!s) { console.log("no spot", name); continue; }
    const res = await page.evaluate(async (s) => {
      const g = window.__cwru;
      const W = g.world, R = g.render, cam = R.camera;
      g.player.teleport(s.eye[0], s.eye[2], 0);
      const wl = W.waterAt ? W.waterAt(s.eye[0], s.eye[2]) : NaN;
      const ey = Math.max(W.heightAt(s.eye[0], s.eye[2]), Number.isNaN(wl) ? -1e9 : wl) + s.eye[1], ay = W.heightAt(s.at[0], s.at[2]) + s.at[1];
      if (!R.__orig) R.__orig = R.render.bind(R);
      R.__shot = { e: [s.eye[0], ey, s.eye[2]], a: [s.at[0], ay, s.at[2]] };
      R.render = () => {
        const q = R.__shot;
        if (q) { cam.position.set(q.e[0], q.e[1], q.e[2]); cam.lookAt(q.a[0], q.a[1], q.a[2]); cam.updateMatrixWorld(); g.player.avatar.root.visible = false; }
        R.__orig();
      };
      await new Promise((r) => setTimeout(r, 2600));
      let frames = 0; const t0 = performance.now();
      await new Promise((r) => { const f = () => { frames++; if (performance.now() - t0 < 1500) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      const i = R.renderer.info.render;
      return { fps: Math.round(frames / 1.5), calls: i.calls, tris: i.triangles };
    }, s);
    await page.screenshot({ path: `${OUT}/${TAG}-${name}-${lname}.png` });
    console.log(name, lname, JSON.stringify(res));
  }
}
console.log(errs.slice(0, 10).join("\n"));
await browser.close();
