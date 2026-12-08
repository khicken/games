// Top-down orthographic renders of the running game at the spatial-check control points, side by side with the
// Cuyahoga County 2025 spring orthophoto of the same square (north up, same scale), plus draw calls at the Case Quad
// and Uptown street views. Run spatial-ref.mjs first.
// usage: node scripts/spatial-shots.mjs [baseUrl] [tag]   -> shots/spatial/<tag>/top-*.png (gitignored)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { metersPerDeg } from "./campus-geo.mjs";
import { BOX, ORTHO } from "./spatial-ref.mjs";

const BASE = process.argv[2] || "http://localhost:3601/cwru", TAG = process.argv[3] || "game", OUT = `shots/spatial/${TAG}`;
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PX = 900, R = 90; // 180 m squares at 0.2 m per pixel
const SPOTS = [
  ["case-quad", 0, -10], ["mather-quad", 20, -470], ["uptown", 320, -640], ["wade-lagoon", -244, -226], ["museum-of-art", -300, -560],
  ["nrv", 210, -1040], ["srv", 600, 370], ["euclid-mlk", -224, -46], ["elephant-steps", 270, 540], ["ksl", -110, -400],
];

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: false, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"] });
const page = await (await browser.newContext({ viewport: { width: PX, height: PX } })).newPage();
await page.goto(`${BASE}?room=spatial-${Math.random().toString(36).slice(2, 7)}&t=12&w=clear`);
await page.waitForTimeout(2500);
await page.locator("input").first().fill("Spatial").catch(() => {});
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!window.__cwru, null, { timeout: 120000 });
await sleep(3000);

// draw calls at two street views
const perf = {};
for (const [name, x, z, yaw] of [["case-quad", 0, 30, 0], ["uptown", 300, -600, Math.atan2(-60, 60)]]) {
  await page.evaluate(([x, z, yaw]) => { window.__cwru.player.teleport(x, z, yaw); window.__cwru.cam.snap(yaw, 0.15); }, [x, z, yaw]);
  await sleep(2500);
  perf[name] = await page.evaluate(async () => {
    const r = window.__cwru.render.renderer.info.render, t0 = performance.now();
    let n = 0;
    await new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1), calls: r.calls, tris: r.triangles };
  });
  await page.screenshot({ path: `${OUT}/street-${name}.png` });
}
console.log("draw calls", JSON.stringify(perf));

const img = await sharp(ORTHO).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const OW = img.info.width, OH = img.info.height;
for (const [name, cx, cz] of SPOTS) {
  await page.evaluate(([x, z]) => { window.__cwru.player.teleport(x, z, 0); }, [cx, cz]);
  await sleep(2500);
  const url = await page.evaluate(([cx, cz, R]) => {
    const { render } = window.__cwru, { renderer, scene, camera } = render;
    const cam = camera.clone();
    cam.position.set(cx, 800, cz);
    cam.rotation.set(-Math.PI / 2, 0, 0);
    cam.updateMatrixWorld(true);
    cam.projectionMatrix.makeOrthographic(-R, R, R, -R, 1, 2000);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const fog = scene.fog;
    scene.fog = null;
    const hidden = [];
    scene.traverse((o) => { if (o.isPoints || (o.isMesh && o.material && o.material.side === 1 && o.geometry?.type === "SphereGeometry")) { if (o.visible) { hidden.push(o); o.visible = false; } } });
    renderer.render(scene, cam);
    const d = renderer.domElement.toDataURL("image/png");
    scene.fog = fog;
    for (const o of hidden) o.visible = true;
    return d;
  }, [cx, cz, R]);
  const game = await sharp(Buffer.from(url.split(",")[1], "base64")).resize(PX, PX).removeAlpha().png().toBuffer();
  // the photo of the same square
  const O = { lat: 41.50402, lon: -81.60813 }, { lon: MX, lat: MZ } = metersPerDeg(O.lat), res = (2 * R) / PX, buf = Buffer.alloc(PX * PX * 3);
  for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) {
    const x = cx - R + (i + 0.5) * res, z = cz - R + (j + 0.5) * res, la = O.lat - z / MZ, lo = O.lon + x / MX;
    const a = Math.floor(((lo - BOX.w) / (BOX.e - BOX.w)) * OW), b = Math.floor(((BOX.n - la) / (BOX.n - BOX.s)) * OH);
    if (a < 0 || b < 0 || a >= OW || b >= OH) continue;
    const o = (b * OW + a) * 3;
    buf[(j * PX + i) * 3] = img.data[o]; buf[(j * PX + i) * 3 + 1] = img.data[o + 1]; buf[(j * PX + i) * 3 + 2] = img.data[o + 2];
  }
  const photo = await sharp(buf, { raw: { width: PX, height: PX, channels: 3 } }).png().toBuffer();
  const label = (t) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="30"><rect width="${PX}" height="30" fill="#000b"/><text x="10" y="21" font-family="Arial" font-size="17" fill="#fff">${t}</text></svg>`);
  await sharp({ create: { width: PX * 2 + 8, height: PX, channels: 3, background: "#222" } })
    .composite([{ input: photo, left: 0, top: 0 }, { input: game, left: PX + 8, top: 0 }, { input: label(`${name}: Cuyahoga County 2025 ortho (180 m, north up)`), left: 0, top: 0 }, { input: label(`${name}: game, top-down orthographic (${TAG})`), left: PX + 8, top: 0 }])
    .png().toFile(`${OUT}/top-${name}.png`);
  console.log("top", name);
}
await browser.close();
