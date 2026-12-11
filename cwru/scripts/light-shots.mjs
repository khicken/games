// Lighting check: fixed cameras x hours x weather, with luminance statistics of every shot (no HUD).
// usage: node scripts/light-shots.mjs [baseUrl] [outDir] [tag] [spots] [times] [quality]
//   times: hour[weather letter c/o/r/s][*] e.g. 22,5,13o,22s ; spots: see SPOTS, plus in:<building id or name part>,
//   d:<building name part>[@metres] (eye height in front of its main door) and p:<x>/<z>/<compass heading>[/<look down, deg>]
// Prints, over the whole picture and over its lower part (ground, walls, people): median, 5th percentile,
// % of pixels darker than 12/255, % clipped (> 250). URL overrides ?t= and ?w= are checked once against the HUD clock.
// Targets for a clear night: lower-part median 45-75, under 10% below 12, under 1% clipped.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const [BASE = "http://localhost:4002/cwru", OUT = "shots/light", TAG = "x", ONLY = "", TIMES = "22", QUAL = "high"] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const SPOTS = {
  quad: { eye: [20, 2, 40], at: [-10, 8, -80] },
  mather: { eye: [-30, 2, -560], at: [60, 6, -540] },
  lagoon: { eye: [-235, 2, -175], at: [-290, 8, -420] },
  uptown: { eye: [290, 2, -600], at: [360, 8, -660] },
  euclid: { eye: [-60, 2, -270], at: [120, 6, -330] },
  steps: { eye: [484, 2, 323], at: [520, 6, 345] },
  srv: { eye: [452, 2, 280], at: [520, 8, 300] },
  village: { eye: [372, 2, -960], at: [402, 8, -920] },
  walk: { eye: [-25, 2.4, -20], at: [-60, 3, -110] },
  high: { eye: [60, 60, 160], at: [-10, 0, -80] },
};
const W = { c: "clear", o: "cloudy", r: "rain", s: "snow" };
const times = TIMES.split(",").map((t) => { const m = /^([\d.]+)([cors]?)$/.exec(t); return { h: +m[1], w: W[m[2] || "c"], name: t }; });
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
page.on("console", (m) => { if (m.type() === "error" && !/WebSocket|relay|ERR_|404|favicon/.test(m.text())) errs.push(m.text().slice(0, 900)); });
const season = process.env.SEASON ? `&season=${process.env.SEASON}` : "";
await page.goto(`${BASE}?room=lt${Date.now() % 100000}&t=${times[0].h}&w=${times[0].w}&offline=1&dpr=fixed${season}`, { timeout: 180000 });
await page.waitForTimeout(5000);
await page.getByRole("button", { name: /play/i }).first().click({ timeout: 60000 });
await page.waitForFunction(() => !!window.__cwru && !!window.__cwru.player, null, { timeout: 180000 });
await page.waitForTimeout(3500);
const got = await page.evaluate(() => ({ h: window.__cwru.render.hours, w: window.__cwru.render.weather }));
console.log(got.h === times[0].h && got.w === times[0].w ? "PASS url ?t= ?w=" : "FAIL url ?t= ?w= " + JSON.stringify(got));
await page.addStyleTag({ content: `*{visibility:hidden !important} canvas{visibility:visible !important}` });
await page.evaluate(() => {
  for (const c of document.querySelectorAll("canvas")) if (c.clientWidth < 400) c.style.setProperty("visibility", "hidden", "important");
  const g = window.__cwru, R = g.render, cam = R.camera, orig = R.render.bind(R);
  R.render = () => {
    const q = R.__shot;
    if (q) { cam.position.set(...q.e); cam.lookAt(...q.a); cam.updateMatrixWorld(); g.player.avatar.root.visible = !!q.me; }
    orig();
  };
});
const stats = async (buf) =>
  page.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const im = await createImageBitmap(new Blob([bin], { type: "image/png" }));
    const c = new OffscreenCanvas(im.width, im.height), g = c.getContext("2d");
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data;
    const part = (y0, y1) => {
      const h = new Uint32Array(256);
      let n = 0, sr = 0, sb = 0;
      for (let i = y0 * im.width * 4; i < y1 * im.width * 4; i += 4) { h[Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])]++; sr += d[i]; sb += d[i + 2]; n++; }
      const q = (p) => { let a = 0; for (let k = 0; k < 256; k++) if ((a += h[k]) >= n * p) return k; };
      let dk = 0, cl = 0;
      for (let k = 0; k < 12; k++) dk += h[k];
      for (let k = 251; k < 256; k++) cl += h[k];
      return { med: q(0.5), p5: q(0.05), p95: q(0.95), dark: +((100 * dk) / n).toFixed(1), clip: +((100 * cl) / n).toFixed(2), rb: +(sr / sb).toFixed(2) };
    };
    return { all: part(0, im.height), low: part(Math.floor(im.height * 0.4), im.height) };
  }, buf.toString("base64"));
const fmt = (s) => `med ${s.med} p5 ${s.p5} p95 ${s.p95} <12 ${s.dark}% >250 ${s.clip}% r/b ${s.rb}`;
for (const name of (ONLY || Object.keys(SPOTS).join(",")).split(",")) {
  const inn = name.startsWith("in:");
  if (name.startsWith("d:")) {
    const [n, dist = "16"] = name.slice(2).split("@");
    const d = await page.evaluate((n) => { const g = window.__cwru, all = g.interiors.doors(); const d = all.find((d) => d.name && d.name.toLowerCase().includes(n)); return d ? { x: d.x, z: d.z, nx: d.nx, nz: d.nz } : all.map((d) => d.name).filter((v, i, a) => v && a.indexOf(v) === i).join("|"); }, n.toLowerCase());
    if (typeof d === "string") { console.log("no door", n, d); continue; }
    const D = +dist, sx = -d.nz, sz = d.nx;
    SPOTS[name] = { eye: [d.x + d.nx * D + sx * D * 0.45, 1.7, d.z + d.nz * D + sz * D * 0.45], at: [d.x, 3.4, d.z] };
  } else if (name.startsWith("p:")) {
    const [x, z, h, dn = 4] = name.slice(2).split("/").map(Number), a = (h * Math.PI) / 180;
    SPOTS[name] = { eye: [x, 1.7, z], at: [x + Math.sin(a) * 10, 1.7 - 10 * Math.tan((dn * Math.PI) / 180), z - Math.cos(a) * 10] };
  }
  if (inn) {
    const ok = await page.evaluate(async (n) => {
      const g = window.__cwru;
      g.render.__shot = null;
      const d = g.interiors.doors().find((d) => d.name && d.name.toLowerCase().includes(n));
      if (!d) return g.interiors.doors().map((d) => d.name).join("|").slice(0, 400);
      g.interiors.enter(d.bid);
      return true;
    }, name.slice(3).toLowerCase());
    console.log("enter", name, ok);
    await page.waitForTimeout(2500);
  }
  for (const t of times) {
    await page.evaluate(async ({ s, h, w, inn }) => {
      const g = window.__cwru, R = g.render;
      R.setTime(h); R.setWeather(w); R.setSnowCover(null);
      if (!inn) {
        const c = window.__last !== s.eye.join();
        if (c) { g.player.teleport(s.eye[0], s.eye[2], 0); window.__last = s.eye.join(); }
        const wl = g.world.waterAt ? g.world.waterAt(s.eye[0], s.eye[2]) : NaN;
        const ey = Math.max(g.world.heightAt(s.eye[0], s.eye[2]), Number.isNaN(wl) ? -1e9 : wl) + s.eye[1];
        R.__shot = { e: [s.eye[0], ey, s.eye[2]], a: [s.at[0], (s.eye[1] === 1.7 && s.at[1] < 1.7 ? g.world.heightAt(s.eye[0], s.eye[2]) : g.world.heightAt(s.at[0], s.at[2])) + s.at[1], s.at[2]], me: s.me };
      }
      await new Promise((r) => setTimeout(r, w === "clear" ? 2600 : 5000));
    }, { s: SPOTS[name], h: t.h, w: t.w, inn });
    const f = `${OUT}/${TAG}-${name.replace(/\W/g, "_")}-${t.name}.png`;
    const buf = await page.screenshot({ path: f });
    const s = await stats(buf);
    console.log(`${name} ${t.name}`.padEnd(18), "LOW " + fmt(s.low), "| ALL " + fmt(s.all));
  }
  if (inn) { await page.evaluate(() => window.__cwru.interiors.exit()); await page.waitForTimeout(1200); }
}
console.log(errs.slice(0, 10).join("\n"));
await browser.close();
