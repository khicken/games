// Outdoor stairs: walk up and down the Elephant Stairs (SRV) and the Glennan-Veale stairs, look at them from the
// ground, and check a bike stops at the first step. Screenshots go to shots/stairs/.
// usage: node scripts/stairs-test.mjs [baseUrl]   (default http://localhost:3204/cwru)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3204/cwru";
const OUT = "shots/stairs";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = "") => {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  " + info : ""}`);
};

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--autoplay-policy=no-user-gesture-required", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/WebSocket|relay|ERR_|404/.test(m.text()) && errors.push(m.text()));
await page.goto(`${BASE}?room=stairs-${Math.random().toString(36).slice(2, 7)}&t=11&w=clear`);
await page.waitForTimeout(2500);
await page.locator("input").first().fill("Stairs").catch(() => {});
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!window.__cwru, null, { timeout: 90000 });
await page.waitForTimeout(2000);

const W = (f, arg) => page.evaluate(f, arg);
const state = () => W(() => ({ ...window.__cwru.player.state, riding: window.__cwru.player.riding }));
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const tp = (x, z, yaw, pitch = 0.2) => W(([x, z, yaw, pitch]) => { window.__cwru.player.teleport(x, z, yaw); window.__cwru.cam.snap(yaw, pitch); }, [x, z, yaw, pitch]);
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

// the two flights, bottom -> top, from the campus data
const flights = await W(() => {
  const { world } = window.__cwru;
  const P = world.data.paths;
  const len = (p) => p.pts.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - p.pts[i - 1][0], q[1] - p.pts[i - 1][1]) : 0), 0);
  const ele = P.find((p) => p.kind === "steps" && /^Elephant/.test(p.name || ""));
  const gv = P.filter((p) => p.kind === "steps" && p.pts.some(([x, z]) => Math.hypot(x - 86.8, z - 285.8) < 12)).sort((a, b) => len(b) - len(a))[0];
  const orient = (p) => {
    const pts = p.pts.slice();
    const h0 = world.heightAt(...pts[0]), h1 = world.heightAt(...pts[pts.length - 1]);
    if (h1 < h0) pts.reverse();
    return { pts, w: p.width, y0: Math.min(h0, h1), y1: Math.max(h0, h1), name: p.name };
  };
  const steps = P.filter((p) => p.kind === "steps").length;
  return { ele: ele && orient(ele), gv: gv && orient(gv), steps, hasOn: typeof world.onStairs === "function" };
});
check("world exposes onStairs", flights.hasOn);
check("Elephant Stairs in the data", !!flights.ele, flights.ele ? `rise ${(flights.ele.y1 - flights.ele.y0).toFixed(1)} m` : "");
check("Glennan-Veale stairs in the data", !!flights.gv, flights.gv ? `rise ${(flights.gv.y1 - flights.gv.y0).toFixed(1)} m` : "");
const meshes = await W(() => {
  const g = window.__cwru.world.group.getObjectByName("stairs");
  const out = {};
  g?.traverse((o) => { if (o.isMesh) out[o.name] = o.geometry.getAttribute("position").count / 3; });
  return out;
});
check("stairs merged into few meshes", Object.keys(meshes).length > 0 && Object.keys(meshes).length <= 4, JSON.stringify(meshes));

// tread heights step up along the flight (sample the walkable ground every 10 cm along the centre line)
const profile = (f) => W((f) => {
  const { world } = window.__cwru;
  const out = [];
  for (let i = 1; i < f.pts.length; i++) {
    const [ax, az] = f.pts[i - 1], [bx, bz] = f.pts[i], L = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s < L; s += 0.1) out.push(+world.heightAt(ax + ((bx - ax) * s) / L, az + ((bz - az) * s) / L).toFixed(3));
  }
  let risers = 0, maxR = 0, down = 0;
  for (let i = 1; i < out.length; i++) {
    const d = out[i] - out[i - 1];
    if (d > 0.05) { risers++; maxR = Math.max(maxR, d); }
    if (d < -0.02) down++;
  }
  return { risers, maxR, down, n: out.length };
}, f);

// walk a polyline: steer the camera at the next waypoint and hold W
async function walk(pts, label, maxMs = 60000, shotEvery = 0) {
  const t0 = Date.now();
  let i = 1, k = 0, minY = Infinity, maxY = -Infinity, stuck = 0, last = await state();
  await page.keyboard.down("w");
  while (i < pts.length && Date.now() - t0 < maxMs) {
    const s = await state();
    minY = Math.min(minY, s.y);
    maxY = Math.max(maxY, s.y);
    const [tx, tz] = pts[i];
    if (Math.hypot(tx - s.x, tz - s.z) < 0.7) { i++; continue; }
    await W(([y]) => window.__cwru.cam.snap(y, 0.18), [yawTo(tx - s.x, tz - s.z)]);
    await sleep(120);
    if (Math.hypot(s.x - last.x, s.z - last.z) < 0.02) stuck++;
    else stuck = 0;
    if (stuck > 25) break;
    last = s;
    if (shotEvery && ++k % shotEvery === 0) await shot(`${label}-${String(k).padStart(3, "0")}`);
  }
  await page.keyboard.up("w");
  await sleep(300);
  return { done: i >= pts.length, end: await state(), minY, maxY, ms: Date.now() - t0 };
}
// waypoints every ~1.5 m along the flight, plus a lead-in and lead-out
const dense = (pts, d = 1.5) => {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / d));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
};
const ext = (pts, m) => {
  const [a, b] = [pts[0], pts[1]], [c, d] = [pts[pts.length - 2], pts[pts.length - 1]];
  const la = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ld = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1;
  return { before: [a[0] - ((b[0] - a[0]) / la) * m, a[1] - ((b[1] - a[1]) / la) * m], after: [d[0] + ((d[0] - c[0]) / ld) * m, d[1] + ((d[1] - c[1]) / ld) * m] };
};

for (const [id, f] of [["glennan-veale", flights.gv], ["elephant", flights.ele]]) {
  if (!f) continue;
  const pr = await profile(f);
  check(`${id}: treads step up along the flight`, pr.risers >= 5 && pr.down === 0, JSON.stringify(pr));
  const { before, after } = ext(f.pts, 3);
  const a = f.pts[0], b = f.pts[1];
  // ground views: from the bottom looking up, and from the side
  await tp(before[0], before[1], yawTo(b[0] - a[0], b[1] - a[1]), 0.05);
  await sleep(1800);
  await shot(`${id}-1-bottom`);
  // from the top, looking back down the flight
  const c = f.pts[f.pts.length - 2], d = f.pts[f.pts.length - 1];
  await tp(after[0], after[1], yawTo(c[0] - d[0], c[1] - d[1]), 0.35);
  await sleep(1500);
  await shot(`${id}-2-from-top`);
  // walk up
  await tp(before[0], before[1], yawTo(b[0] - a[0], b[1] - a[1]));
  await sleep(800);
  const s0 = await state();
  const up = await walk(dense([before, ...f.pts, after]), `${id}-up`, 90000, id === "elephant" ? 25 : 8);
  await shot(`${id}-3-top`);
  check(`${id}: walked up to the top`, up.done && up.end.y > f.y1 - 0.6, `y ${s0.y.toFixed(2)} -> ${up.end.y.toFixed(2)} (top ${f.y1.toFixed(2)}), ${(up.ms / 1000).toFixed(1)} s`);
  // and back down
  const down = await walk(dense([after, ...f.pts.slice().reverse(), before]), `${id}-down`, 90000);
  await shot(`${id}-4-down`);
  check(`${id}: walked back down`, down.done && down.end.y < f.y0 + 0.6, `y -> ${down.end.y.toFixed(2)} (bottom ${f.y0.toFixed(2)})`);
}

// bike: ride at the Glennan-Veale flight from 12 m out; it must stop at the first step
if (flights.gv) {
  const f = flights.gv, a = f.pts[0], b = f.pts[1];
  const dl = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / dl, uz = (b[1] - a[1]) / dl;
  const yaw = yawTo(ux, uz);
  await tp(a[0] - ux * 12, a[1] - uz * 12, yaw);
  await sleep(600);
  await W(() => window.__cwru.game.act({ t: "bike" })); // the Ride button's route
  await sleep(2600);
  let s = await state();
  if (s.riding) {
    await W(([y]) => window.__cwru.cam.snap(y, 0.2), [yaw]);
    await page.keyboard.down("w");
    for (let k = 0; k < 30; k++) { await sleep(150); await W(([y]) => window.__cwru.cam.snap(y, 0.2), [yaw]); }
    await page.keyboard.up("w");
    await sleep(500);
    s = await state();
    await shot("bike-at-stairs");
    const onSt = await W(([x, z]) => window.__cwru.world.onStairs(x, z), [s.x, s.z]);
    check("bike stops at the foot of the stairs", !onSt && s.y < f.y0 + 0.5, `y ${s.y.toFixed(2)} (bottom ${f.y0.toFixed(2)}), riding ${s.riding}, at ${s.x.toFixed(1)},${s.z.toFixed(1)}`);
  } else check("bike summoned for the stairs check", false, JSON.stringify(s));
}

const perf = await W(async () => {
  const r = window.__cwru.render.renderer.info.render;
  const t0 = performance.now();
  let n = 0;
  await new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  return { fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1), calls: r.calls, tris: r.triangles };
});
console.log("perf", JSON.stringify(perf));
check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
const fail = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
