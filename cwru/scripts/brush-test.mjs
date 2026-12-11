// Trunks, branches and hedges as the player meets them: real keys, real physics.
//   node scripts/brush-test.mjs [baseUrl] [quality]
// For a sample of trees: run past with the body clipping the trunk's edge, and ride past the same way; run and walk
// under low crowns and through hedges; prints speeds kept and fails on a dead stop. Spots are saved in shots/brush-spots.json
// so an older build can be run over the same ones.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const [BASE = "http://localhost:4010/cwru", QUAL = "high"] = process.argv.slice(2);
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
let bad = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript((q) => localStorage.setItem("cwru.prefs.v1", JSON.stringify({ v: 1, name: "Test", quality: q })), QUAL);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 400)));
  page.on("console", (m) => m.type() === "error" && !/WebSocket|relay|ERR_|404|favicon/.test(m.text()) && console.log(m.text().slice(0, 800)));
  await page.goto(`${BASE}?room=br${Date.now() % 100000}&t=13&w=clear&offline=1&dpr=fixed`, { timeout: 180000 });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: /play/i }).first().click({ timeout: 90000 });
  await page.waitForFunction(() => !!window.__cwru?.player, null, { timeout: 180000 });
  await page.waitForTimeout(3500);

  const SPOTS = "shots/brush-spots.json";
  const fresh = await page.evaluate(() => {
    const W = window.__cwru.world;
    if (!W.brushAt) return null;
    const P = window.__cwru.player.position.clone(), H = (x, z) => W.heightAt(x, z);
    // a straight lane with no wall, step or other trunk in it
    const clear = (x, z, dx, dz, a, b, skip) => {
      for (let s = a; s <= b; s += 0.25) {
        const px = x + dx * s, pz = z + dz * s, y = H(px, pz);
        P.set(px, y + 0.02, pz);
        const own = skip && W.brush.collide(P, 0.6, 1.7);
        if (own) {
          // the trunk itself, unless something else stands against it
          for (const [ox, oz] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) {
            P.set(px + ox, y + 0.02, pz + oz);
            for (let n = 0; n < 5; n++) W.brush.collide(P, 0.51, 1.7);
            if (W.collide(P, 0.5, 1.7)) return false;
          }
        } else if (W.collide(P, 0.5, 1.7)) return false;
        if ( Math.abs(W.floorAt(px, pz, y + 1, 0.3) - y) > 0.15 || Math.abs(H(px + dx, pz + dz) - y) > 0.12) return false;
      }
      return true;
    };
    // the middle of the trunk at chest height (trunks lean)
    const mid = (t) => {
      let n = 0, sx = 0, sz = 0;
      for (let x = t.x - 1; x <= t.x + 1; x += 0.05)
        for (let z = t.z - 1; z <= t.z + 1; z += 0.05) {
          P.set(x, H(t.x, t.z), z);
          if (W.brush.collide(P, 0.02, 1.7)) (n++, (sx += x), (sz += z));
        }
      return n ? { x: sx / n, z: sz / n } : { x: t.x, z: t.z };
    };
    const out = { trunks: [], crowns: [], hedges: [] };
    const T = W.data.trees.filter((t) => Math.hypot(t.x, t.z) < 900);
    for (let i = 0; i < T.length && (out.trunks.length < 10 || out.crowns.length < 8); i += 7) {
      const t = T[i], a = i * 1.7, dx = Math.cos(a), dz = Math.sin(a);
      if (out.trunks.length < 10 && clear(t.x, t.z, dx, dz, -6, 6, true)) out.trunks.push({ ...mid(t), dx, dz, kind: t.kind, h: t.h });
      if (out.crowns.length < 8)
        for (const o of [1, 1.5, 2, 2.5]) {
          const x = t.x - dz * o, z = t.z + dx * o;
          let k = 0;
          for (let s = -1; s <= 1; s += 0.2) k += W.brushAt(x + dx * s, H(x, z), z + dz * s) / 11;
          if (k > 0.8 && k <= 1 && clear(x, z, dx, dz, -5, 5)) {
            out.crowns.push({ x, z, dx, dz, kind: t.kind, h: t.h });
            break;
          }
        }
    }
    for (let x = -600; x < 700 && out.hedges.length < 5; x += 1)
      for (let z = -1300; z < 500; z += 0.7) {
        if (W.brushAt(x, H(x, z), z) !== 2) continue;
        const a = [[1, 0], [0, 1]].find(([dx, dz]) => W.brushAt(x + dx * 2, H(x, z), z + dz * 2) < 2 && clear(x, z, dx, dz, -5, 4));
        if (!a) continue;
        out.hedges.push({ x, z, dx: a[0], dz: a[1] });
        x += 60;
        break;
      }
    return out;
  });
  if (fresh) writeFileSync(SPOTS, JSON.stringify(fresh));
  const S = fresh ?? (existsSync(SPOTS) ? JSON.parse(readFileSync(SPOTS, "utf8")) : null);
  console.log(`spots: ${S.trunks.length} trunks, ${S.crowns.length} crowns, ${S.hedges.length} hedges`);

  /** From 4 m before (x, z), `off` to the side, hold W along (dx, dz). Speed while within 1.6 m, and the time over. */
  const lane = async (p, off, mode) => {
    await page.evaluate(([p, off, mode]) => {
      const g = window.__cwru, x = p.x - p.dz * off - p.dx * 4, z = p.z + p.dx * off - p.dz * 4, yaw = Math.atan2(-p.dx, -p.dz);
      if (g.player.riding) g.player.ride(false);
      g.player.teleport(x, z, yaw);
      if (mode === "ride") g.player.ride(true, yaw, "bike");
      g.cam.snap(yaw);
      g.__lane = { p, n: 0, sum: 0, min: 99, crash: false, along: -4 };
    }, [p, off, mode]);
    await page.waitForTimeout(250);
    if (mode !== "walk") await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("w");
    const r = await page.evaluate((p) => new Promise((done) => {
      const g = window.__cwru, P = g.player.position, t0 = performance.now();
      let n = 0, sum = 0, min = 99, crash = false, lx = P.x, lz = P.z, lt = t0, best = -9;
      const yaw = Math.atan2(-p.dx, -p.dz);
      const tick = () => {
        g.cam.snap(yaw);
        const now = performance.now(), s = (P.x - p.x) * p.dx + (P.z - p.z) * p.dz, v = Math.hypot(P.x - lx, P.z - lz) / Math.max(0.001, (now - lt) / 1000);
        best = Math.max(best, s);
        if (s > -1.2 && s < 1.2 && now - lt > 4) (n++, (sum += v), (min = Math.min(min, g.player.riding ? Math.abs(g.player.bike.v) : g.player.state.speed)));
        if (g.player.riding && g.player.bike.crashed) crash = true;
        lx = P.x; lz = P.z; lt = now;
        if (s > 2.5 || now - t0 > 7000 || crash) return done({ over: s > 2.5, best: +best.toFixed(2), mean: +(sum / Math.max(1, n)).toFixed(2), min: +min.toFixed(2), crash, secs: +((now - t0) / 1000).toFixed(1) });
        requestAnimationFrame(tick);
      };
      tick();
    }), p);
    await page.keyboard.up("w");
    await page.keyboard.up("ShiftLeft");
    await page.waitForTimeout(120);
    return r;
  };
  const say = (name, rs, ok) => {
    const f = rs.filter((r) => !ok(r));
    bad += fresh ? f.length : 0;
    const av = (k) => (rs.reduce((a, r) => a + r[k], 0) / rs.length).toFixed(2);
    console.log(`${f.length ? "FAIL" : "ok  "} ${name}: got through ${rs.filter((r) => r.over).length}/${rs.length}, mean ${av("mean")} m/s, slowest ${av("min")}`, f.length ? JSON.stringify(f.slice(0, 4)) : "");
  };
  const run = async (name, spots, off, mode, ok) => {
    const rs = [];
    for (const p of spots) rs.push({ ...(await lane(p, off, mode)), at: [Math.round(p.x), Math.round(p.z)] });
    if (rs.length) say(name, rs, ok);
  };
  await run("run past a trunk, clipping its edge (0.35 m off centre)", S.trunks, 0.35, "run", (r) => r.over && r.min > 0.8);
  await run("run past a trunk, 0.6 m off centre", S.trunks, 0.6, "run", (r) => r.over && r.min > 1);
  await run("ride past a trunk, 0.6 m off centre", S.trunks, 0.6, "ride", (r) => r.over && !r.crash);
  await run("run under a low crown", S.crowns, 0, "run", (r) => r.over && r.mean > 3);
  await run("walk under a low crown", S.crowns, 0, "walk", (r) => r.over && r.mean > 1.2);
  await run("ride under a low crown", S.crowns, 0, "ride", (r) => r.over && !r.crash);
  await run("run through a hedge", S.hedges, 0, "run", (r) => r.over);
  await run("walk through a hedge", S.hedges, 0, "walk", (r) => r.over);
} finally {
  await browser.close();
}
console.log(bad ? `FAILED ${bad}` : "ALL OK");
process.exit(bad ? 1 : 0);
