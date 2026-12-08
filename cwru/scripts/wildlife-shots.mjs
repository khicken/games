// Screenshots of campus wildlife: a bird flock up close and taking off, geese on Wade Lagoon, birds overhead,
// a squirrel climbing a trunk, rabbits at dusk, fireflies on a summer night and leaves falling in fall.
// usage: node scripts/wildlife-shots.mjs [baseUrl]    -> shots/wildlife/*.png
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3700/cwru";
const OUT = "shots/wildlife";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const errors = [];

async function open(query) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}?${query}`);
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: /play/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 120000 });
  await page.evaluate(() => { window.__cwru.player.teleport(0, -10, 0); });
  await sleep(4000);
  return page;
}
// instance positions of a named mesh in life.group
const inst = (page, name) =>
  page.evaluate((name) => {
    let mesh = null;
    window.__cwru.life.group.traverse((o) => { if (o.name === name) mesh = o; });
    if (!mesh) return [];
    const a = mesh.instanceMatrix.array, out = [];
    for (let i = 0; i < mesh.count; i++) {
      const o = i * 16, s = Math.hypot(a[o], a[o + 1], a[o + 2]);
      if (s > 0.01) out.push({ i, x: a[o + 12], y: a[o + 13], z: a[o + 14], s });
    }
    return out;
  }, name);
const look = (page, x, z, fromDx, fromDz, pitch = 0.08) =>
  page.evaluate(([x, z, dx, dz, pitch]) => {
    const c = window.__cwru, yaw = Math.atan2(dx, dz);
    c.player.teleport(x + dx, z + dz, yaw);
    c.cam.snap(yaw, pitch);
  }, [x, z, fromDx, fromDz, pitch]);
// close-up crop around a world point
async function zoomShot(page, x, y, z, path, w = 360, h = 260) {
  const p = await page.evaluate(([x, y, z]) => {
    const v = new window.__cwru.render.camera.position.constructor(x, y, z).project(window.__cwru.render.camera);
    return { sx: (v.x * 0.5 + 0.5) * innerWidth, sy: (-v.y * 0.5 + 0.5) * innerHeight, front: v.z < 1 };
  }, [x, y, z]);
  if (!p.front) return console.log("not on screen:", path);
  await page.screenshot({ path, clip: { x: Math.max(0, Math.min(1280 - w, p.sx - w / 2)), y: Math.max(0, Math.min(720 - h, p.sy - h / 2)), width: w, height: h } });
}
const sqPos = (page) => page.evaluate(() => {
  const c = window.__cwru;
  let body = null;
  c.life.group.traverse((o) => { if (!body && o.isInstancedMesh && o.count === 34) body = o; });
  const a = body.instanceMatrix.array, o = window.__sqi * 16;
  return { x: a[o + 12], y: a[o + 13], z: a[o + 14] };
});
const nearest = (list, x, z) => list.reduce((b, p) => (!b || Math.hypot(p.x - x, p.z - z) < Math.hypot(b.x - x, b.z - z) ? p : b), null);

// ---- day: flock, takeoff, sky, lagoon ----
{
  const page = await open("t=10&w=clear&season=spring");
  const P = await page.evaluate(() => ({ x: window.__cwru.player.state.x, z: window.__cwru.player.state.z }));
  let birds = await inst(page, "wild-birds");
  console.log("birds visible:", birds.length);
  const ground = birds.filter((b) => b.s < 1.5);
  const b = nearest(ground, P.x, P.z);
  if (b) {
    await look(page, b.x, b.z, 6, 6, 0.12);
    await sleep(700);
    await page.screenshot({ path: `${OUT}/flock.png` });
    await zoomShot(page, b.x, b.y + 0.1, b.z, `${OUT}/flock-zoom.png`);
    // step right up to them
    await look(page, b.x, b.z, 2.2, 2.2, 0.02);
    await sleep(500);
    await page.screenshot({ path: `${OUT}/takeoff-1.png` });
    await sleep(600);
    await page.screenshot({ path: `${OUT}/takeoff-2.png` });
    const after = await inst(page, "wild-birds");
    const up = after.filter((p) => p.y > 1.5 && p.s < 1.5).length;
    console.log("birds in the air after walking at the flock:", up);
  }
  // squirrel climb: sprint at the nearest squirrel, then film the tree
  await page.evaluate(() => window.__cwru.player.teleport(0, -10, 0));
  await sleep(2000);
  const sq = await page.evaluate(() => {
    const c = window.__cwru;
    let body = null;
    c.life.group.traverse((o) => { if (!body && o.isInstancedMesh && o.count === 34) body = o; });
    const a = body.instanceMatrix.array, P = c.player.state;
    let best = 0, bd = 1e9;
    for (let i = 0; i < 34; i++) { const d = Math.hypot(a[i * 16 + 12] - P.x, a[i * 16 + 14] - P.z); if (d < bd) { bd = d; best = i; } }
    window.__sqi = best;
    return { x: a[best * 16 + 12], z: a[best * 16 + 14] };
  });
  await look(page, sq.x, sq.z, 0, 6, 0.1);
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  await sleep(900);
  await page.keyboard.up("w");
  await page.keyboard.up("Shift");
  const track = [];
  for (let k = 0; k < 12; k++) {
    track.push(await page.evaluate(() => {
      const c = window.__cwru;
      let body = null;
      c.life.group.traverse((o) => { if (!body && o.isInstancedMesh && o.count === 34) body = o; });
      const a = body.instanceMatrix.array, o = window.__sqi * 16;
      return +(a[o + 13] - c.world.heightAt(a[o + 12], a[o + 14])).toFixed(2);
    }));
    await sleep(250);
  }
  console.log("squirrel height above ground over 3 s:", track.join(" "));
  const climb = await page.evaluate(() => {
    const c = window.__cwru;
    let body = null;
    c.life.group.traverse((o) => { if (!body && o.isInstancedMesh && o.count === 34) body = o; });
    const a = body.instanceMatrix.array, P = c.player.state;
    let best = -1, bd = 1e9;
    for (let i = 0; i < 34; i++) {
      const o = i * 16, h = a[o + 13] - c.world.heightAt(a[o + 12], a[o + 14]);
      const d = Math.hypot(a[o + 12] - P.x, a[o + 14] - P.z);
      if (h > 0.6 && d < bd) { bd = d; best = i; }
    }
    if (best < 0) best = window.__sqi;
    window.__sqi = best;
    const o = best * 16;
    return { i: best, x: a[o + 12], y: a[o + 13], z: a[o + 14], g: c.world.heightAt(a[o + 12], a[o + 14]) };
  });
  console.log("squirrel after sprint:", JSON.stringify(climb));
  await look(page, climb.x, climb.z, 2.2, 2.2, -0.45);
  await sleep(300);
  await page.screenshot({ path: `${OUT}/squirrel-climb.png` });
  { const p = await sqPos(page); await zoomShot(page, p.x, p.y, p.z, `${OUT}/squirrel-climb-zoom.png`); }
  for (let k = 0; k < 40; k++) { const p = await sqPos(page); if (p.y < climb.y - 0.4) { await zoomShot(page, p.x, p.y, p.z, `${OUT}/squirrel-descend-zoom.png`); console.log("descending at", p.y.toFixed(2)); break; } await sleep(300); }
  await sleep(9000);
  await page.screenshot({ path: `${OUT}/squirrel-descend.png` });

  // sky: look up and wait for a pass
  await page.evaluate(() => { window.__cwru.player.teleport(0, -10, 0); window.__cwru.cam.snap(0, -0.9); });
  for (let k = 0; k < 20; k++) {
    const sky = (await inst(page, "wild-birds")).filter((p) => p.s > 1.2);
    if (sky.length) {
      const s = sky[0];
      const yaw = await page.evaluate(([x, z]) => { const P = window.__cwru.player.state; return Math.atan2(P.x - x, P.z - z); }, [s.x, s.z]);
      await page.evaluate((yaw) => window.__cwru.cam.snap(yaw, -0.6), yaw);
      await sleep(300);
      await page.screenshot({ path: `${OUT}/sky.png` });
      console.log("sky birds:", sky.length);
      break;
    }
    await sleep(1500);
  }
  // lagoon
  await page.evaluate(() => window.__cwru.player.teleport(-249, -232, 0));
  await sleep(4000);
  const g = await inst(page, "wild-geese");
  console.log("geese:", g.length, g[0]);
  if (g.length) {
    await look(page, g[0].x, g[0].z, 3.5, 3.5, 0.2);
    await sleep(600);
    await page.screenshot({ path: `${OUT}/lagoon-geese.png` });
    await zoomShot(page, g[0].x, g[0].y + 0.2, g[0].z, `${OUT}/geese-zoom.png`, 480, 300);
  }
  await page.context().close();
}

// ---- dusk rabbits ----
{
  const page = await open("t=19.6&w=clear&season=summer");
  await sleep(4000);
  const r = await inst(page, "wild-rabbits");
  console.log("rabbits:", r.length);
  const P = await page.evaluate(() => ({ x: window.__cwru.player.state.x, z: window.__cwru.player.state.z }));
  const n = nearest(r, P.x, P.z);
  if (n) {
    await look(page, n.x, n.z, 7, 0, 0.12);
    await sleep(500);
    await page.screenshot({ path: `${OUT}/rabbit.png` });
    await zoomShot(page, n.x, n.y + 0.1, n.z, `${OUT}/rabbit-zoom.png`);
  }
  await page.context().close();
}

// ---- summer night fireflies ----
{
  const page = await open("t=21.8&w=clear&season=summer");
  await page.evaluate(() => window.__cwru.cam.snap(0, 0.05));
  await sleep(1500);
  await page.screenshot({ path: `${OUT}/fireflies.png` });
  await page.context().close();
}

// ---- fall leaves ----
{
  const page = await open("t=14&w=clear&season=fall");
  await page.evaluate(() => { window.__cwru.player.teleport(0, -10, 0); window.__cwru.cam.snap(0.6, 0.05); });
  await sleep(9000);
  await page.screenshot({ path: `${OUT}/fall-leaves.png` });
  const dc = await page.evaluate(() => window.__cwru.render.renderer.info.render.calls);
  console.log("draw calls (fall, Case Quad):", dc);
  await page.context().close();
}

console.log("page errors:", errors);
await browser.close();
