// Building screenshots from fixed cameras (eye + look-at, world meters), for comparing campus buildings to photos.
// usage: node scripts/building-shots.mjs [baseUrl] [outDir] [tag] [spots]
//   e.g. node scripts/building-shots.mjs http://localhost:3313/cwru shots/bld after nrv,srv,quad
// Also prints renderer draw calls / triangles / fps at each spot.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const [BASE = "http://localhost:3313/cwru", OUT = "shots/bld", TAG = "x", ONLY = ""] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });

// eye [x, y above ground, z], look-at [x, y above ground, z]. +x east, +z south.
const SPOTS = {
  quad: { eye: [20, 12, 40], at: [-10, 8, -80] }, // Case Quad looking north to Adelbert / Amasa
  quadw: { eye: [60, 18, 20], at: [-80, 6, 60] }, // ISEB, Rockefeller, Strosacker from the east
  quads: { eye: [-30, 14, 40], at: [60, 10, 200] }, // south end: Nord, Olin, White, Glennan
  mather: { eye: [-40, 14, -560], at: [60, 8, -540] }, // Mather Quad: Guilford, Haydn, Mather Memorial, Clark
  mather2: { eye: [125, 16, -470], at: [40, 6, -600] }, // Mather Quad from the south, Harkness, Covenant tower
  nrv: { eye: [120, 30, -900], at: [200, 6, -1060] }, // North Residential Village houses
  nrv2: { eye: [40, 14, -1000], at: [180, 10, -990] }, // NRV west row from the lawn
  v115: { eye: [260, 26, -880], at: [360, 6, -1010] }, // Village at 115
  srv: { eye: [380, 30, 200], at: [520, 8, 300] }, // SRV: Fayette, Noyes, Fribley
  srv2: { eye: [560, 26, 470], at: [480, 14, 360] }, // SRV towers: Howe, Staley, Tippit, Alumni
  bell: { eye: [40, 12, -820], at: [140, 8, -760] }, // Bellflower: Linsalata, Glidden, Mandel
  aerial: { eye: [-250, 260, 300], at: [80, 0, -300] }, // overview
  // close-ups of single buildings
  fayette: { eye: [455, 5, 300], at: [510, 9, 265] }, // Fayette + Noyes (2024)
  covenant: { eye: [105, 6, -430], at: [62, 18, -479] }, // Church of the Covenant tower
  memorial: { eye: [150, 8, -575], at: [93, 10, -616] }, // Mather Memorial
  village: { eye: [365, 7, -1005], at: [313, 8, -978] }, // Village House 4
  glidden: { eye: [70, 5, -755], at: [33, 8, -783] }, // Glidden House
  clarke: { eye: [170, 6, -1130], at: [212, 16, -1170] }, // Clarke Tower
};

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("pageerror " + String(e)));
page.on("console", (m) => { if (m.type() === "error" && !/WebSocket|relay|ERR_|404|favicon/.test(m.text())) errs.push(m.text().slice(0, 400)); });
await page.goto(`${BASE}?room=bshots${Date.now() % 100000}&t=12.5&w=clear&offline=1`);
await page.waitForTimeout(5000);
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!window.__cwru && !!window.__cwru.player, null, { timeout: 90000 });
await page.waitForTimeout(2500);
await page.addStyleTag({ content: `*{visibility:hidden !important} canvas{visibility:visible !important}` });
// the minimap is a small canvas too: hide everything but the 3D view
await page.evaluate(() => { for (const c of document.querySelectorAll("canvas")) if (c.clientWidth < 400) c.style.setProperty("visibility", "hidden", "important"); });

// extra spots from a JSON file ({ name: { eye, at } }): SPOTS_FILE=path node scripts/building-shots.mjs ...
if (process.env.SPOTS_FILE) Object.assign(SPOTS, JSON.parse(readFileSync(process.env.SPOTS_FILE, "utf8")));
for (const name of (ONLY || Object.keys(SPOTS).join(",")).split(",")) {
  const s = SPOTS[name];
  if (!s) { console.log("no spot", name); continue; }
  const res = await page.evaluate(async (s) => {
    const g = window.__cwru;
    const W = g.world, R = g.render, cam = R.camera;
    // park the player under the camera so streaming (trees, props, grass) follows it
    g.player.teleport(s.eye[0], s.eye[2], 0);
    const ey = W.heightAt(s.eye[0], s.eye[2]) + s.eye[1], ay = W.heightAt(s.at[0], s.at[2]) + s.at[1];
    if (!R.__orig) R.__orig = R.render.bind(R);
    R.__shot = { e: [s.eye[0], ey, s.eye[2]], a: [s.at[0], ay, s.at[2]] };
    R.render = () => {
      const q = R.__shot;
      if (q) { cam.position.set(q.e[0], q.e[1], q.e[2]); cam.lookAt(q.a[0], q.a[1], q.a[2]); cam.updateMatrixWorld(); }
      R.__orig();
    };
    await new Promise((r) => setTimeout(r, 2200));
    let frames = 0; const t0 = performance.now();
    await new Promise((r) => { const f = () => { frames++; if (performance.now() - t0 < 1500) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
    const i = R.renderer.info.render;
    return { fps: Math.round(frames / 1.5), calls: i.calls, tris: i.triangles };
  }, s);
  await page.screenshot({ path: `${OUT}/${TAG}-${name}.png` });
  console.log(name, JSON.stringify(res));
}
console.log(errs.slice(0, 10).join("\n"));
await browser.close();
