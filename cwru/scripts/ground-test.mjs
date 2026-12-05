// Ground structures: walk over a road bridge (Adelbert Rd over the rail cut), under a rail bridge (Mayfield Rd under
// the Red Line / NS bridge at Little Italy), along the track over that same bridge, up the end stairs onto the Little
// Italy platform, and along a covered walkway. Also checks the new meshes and the draw-call budget.
// Screenshots go to shots/ground/ (not committed).
// usage: node scripts/ground-test.mjs [baseUrl]   (default http://localhost:3204/cwru)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3204/cwru";
const OUT = "shots/ground";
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
await page.goto(`${BASE}?room=ground-${Math.random().toString(36).slice(2, 7)}&t=13&w=clear`);
await page.waitForTimeout(2500);
await page.locator("input").first().fill("Ground").catch(() => {});
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!window.__cwru, null, { timeout: 90000 });
await page.waitForTimeout(2000);

const W = (f, arg) => page.evaluate(f, arg);
const state = () => W(() => ({ ...window.__cwru.player.state }));
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const tp = (x, z, yaw, pitch = 0.2) => W(([x, z, yaw, pitch]) => { window.__cwru.player.teleport(x, z, yaw); window.__cwru.cam.snap(yaw, pitch); }, [x, z, yaw, pitch]);
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const look = (x, z, yaw, pitch) => W(([x, z, yaw, pitch]) => { window.__cwru.player.teleport(x, z, yaw); window.__cwru.cam.snap(yaw, pitch); }, [x, z, yaw, pitch]);

// ---------------------------------------------------------------------------------------------
const info = await W(() => {
  const { world } = window.__cwru;
  const count = (name) => {
    const g = world.group.getObjectByName(name), out = {};
    g?.traverse((o) => { if (o.isMesh || o.isLine) out[o.name] = o.isInstancedMesh ? o.count : o.geometry.getAttribute("position").count; });
    return out;
  };
  const bridges = world.group.getObjectByName("bridges"), rail = world.group.getObjectByName("rail");
  const decks = bridges?.userData.decks || [], platforms = rail?.userData.platforms || [];
  const P = world.data.paths;
  const inter = (a, b, c, d) => {
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null;
  };
  // the road over the rail: the Adelbert Road deck chain (OSM splits it into several bridge ways), joined end to end
  const ad = decks.filter((d) => !d.rail && /Adelbert/.test(P[d.path].name || ""));
  let over = null;
  if (ad.length) {
    const top = ad.slice().sort((a, b) => b.under - a.under)[0];
    let pts = P[top.path].pts.slice();
    const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
    for (let grow = true; grow; ) {
      grow = false;
      for (const d of ad) {
        const q = P[d.path].pts;
        if (q === P[top.path].pts || pts.includes(q[1])) continue;
        if (same(q[0], pts[pts.length - 1])) { pts = pts.concat(q.slice(1)); grow = true; }
        else if (same(q[q.length - 1], pts[pts.length - 1])) { pts = pts.concat(q.slice(0, -1).reverse()); grow = true; }
        else if (same(q[q.length - 1], pts[0])) { pts = q.slice(0, -1).concat(pts); grow = true; }
        else if (same(q[0], pts[0])) { pts = q.slice(1).reverse().concat(pts); grow = true; }
      }
    }
    over = { ...top, chain: pts };
  }
  // the street under a rail bridge: Mayfield Road crossing a rail deck
  let under = null;
  for (const d of decks.filter((d) => d.rail)) {
    const rp = P[d.path].pts;
    for (const p of P) {
      if (p.kind !== "major" || !/Mayfield/.test(p.name || "")) continue;
      for (let i = 1; i < p.pts.length && !under; i++)
        for (let j = 1; j < rp.length && !under; j++) {
          const X = inter(p.pts[i - 1], p.pts[i], rp[j - 1], rp[j]);
          if (X) under = { deck: d, road: p.pts, X, seg: i, rail: rp };
        }
    }
    if (under) break;
  }
  // a covered walkway near Cedar-University (OSM covered=yes footway)
  const cov = P.filter((p) => p.kind === "footway" && p.pts.some(([x, z]) => Math.hypot(x - 252, z - 447) < 14)).sort((a, b) => b.pts.length - a.pts.length);
  return { meshes: { ...count("rail"), ...count("bridges") }, nDecks: decks.length, ours: (bridges?.userData.colliders || 0) + (rail?.userData.colliders || 0), decks: decks.slice(0, 50), over: over && { ...over, pts: over.chain }, under, platforms, colliders: world.colliderCount(), cov: cov.map((p) => p.pts) };
});
check("rail + bridge meshes built", Object.keys(info.meshes).length >= 5, JSON.stringify(info.meshes));
check("bridge decks built", info.nDecks >= 20, `${info.nDecks} decks; colliders: ${info.ours} rail/bridge of ${info.colliders} total`);
check("rail decks clear the street below", info.decks.filter((d) => d.rail).every((d) => d.under > -0.5), info.decks.filter((d) => d.rail).map((d) => d.under.toFixed(1)).join(" "));
check("platforms baked", info.platforms.length === 2, info.platforms.map((p) => `${p.name} y=${p.y}`).join(", "));

// walk a polyline: steer at the next waypoint and hold W; log every position
async function walk(pts, maxMs = 60000) {
  const t0 = Date.now(), log = [];
  let i = 1, stuck = 0, last = await state();
  await page.keyboard.down("w");
  while (i < pts.length && Date.now() - t0 < maxMs) {
    const s = await state();
    log.push(s);
    const [tx, tz] = pts[i];
    if (Math.hypot(tx - s.x, tz - s.z) < 0.8) { i++; continue; }
    await W(([y]) => window.__cwru.cam.snap(y, 0.18), [yawTo(tx - s.x, tz - s.z)]);
    await sleep(100);
    if (Math.hypot(s.x - last.x, s.z - last.z) < 0.02) stuck++;
    else stuck = 0;
    if (stuck > 25) break;
    last = s;
  }
  await page.keyboard.up("w");
  await sleep(300);
  return { done: i >= pts.length, end: await state(), log };
}
const dense = (pts, d = 2) => {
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
  return [[a[0] - ((b[0] - a[0]) / la) * m, a[1] - ((b[1] - a[1]) / la) * m], ...pts, [d[0] + ((d[0] - c[0]) / ld) * m, d[1] + ((d[1] - c[1]) / ld) * m]];
};
const nearest = (log, x, z) => log.reduce((b, s) => (Math.hypot(s.x - x, s.z - z) < Math.hypot(b.x - x, b.z - z) ? s : b), log[0]);
const ground = (x, z) => W(([x, z]) => window.__cwru.world.heightAt(x, z), [x, z]);

// ---------------------------------------------------------------------------------------------
// 1. over a road bridge
if (info.over) {
  const o = info.over, pts = ext(o.pts, 8), [a, b] = [pts[0], pts[1]];
  // side view from below, then walk across
  const sx = o.x - (o.pts[o.pts.length - 1][1] - o.pts[0][1]) * 0.6, sz = o.z + (o.pts[o.pts.length - 1][0] - o.pts[0][0]) * 0.6;
  await look(sx, sz, yawTo(o.x - sx, o.z - sz), 0.05);
  await sleep(1500);
  await shot("1-road-bridge-side");
  await tp(a[0], a[1], yawTo(b[0] - a[0], b[1] - a[1]));
  await sleep(800);
  const r = await walk(dense(pts));
  const m = nearest(r.log, o.x, o.z), g = await ground(o.x, o.z);
  await shot("1-road-bridge-top");
  check("walked across the Adelbert Rd bridge", r.done, `end ${r.end.x.toFixed(1)},${r.end.z.toFixed(1)}`);
  check("on the deck mid-span (not down in the cut)", Math.abs(m.y - o.top) < 0.5 && m.y - g > 2, `y ${m.y.toFixed(2)} deck ${o.top.toFixed(2)} ground ${g.toFixed(2)}`);
} else check("Adelbert Rd deck found", false);

// 2. under a rail bridge, 3. along the track over it
if (info.under) {
  const u = info.under, [X, Z] = u.X, road = u.road;
  const i = u.seg, [ax, az] = road[i - 1], [bx, bz] = road[i], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
  const A = [X - ux * 25, Z - uz * 25], B = [X + ux * 25, Z + uz * 25];
  await look(A[0], A[1], yawTo(ux, uz), 0.12);
  await sleep(1500);
  await shot("2-underpass-approach");
  await tp(A[0], A[1], yawTo(ux, uz));
  await sleep(800);
  const r = await walk(dense([A, B]));
  const m = nearest(r.log, X, Z), g = await ground(X, Z);
  check("walked under the Mayfield Rd rail bridge", r.done, `end ${r.end.x.toFixed(1)},${r.end.z.toFixed(1)}`);
  check("stayed on the street under the deck", Math.abs(m.y - g) < 0.3 && u.deck.top - m.y > 4, `y ${m.y.toFixed(2)} street ${g.toFixed(2)} deck ${u.deck.top.toFixed(2)}`);
  await look(X - ux * 4, Z - uz * 4, yawTo(ux, uz), -0.25);
  await sleep(1200);
  await shot("2-underpass-under");
  // along the track: the rail path through the crossing
  const rp = u.rail, rpts = ext(rp, 10);
  await tp(rpts[0][0], rpts[0][1], yawTo(rpts[1][0] - rpts[0][0], rpts[1][1] - rpts[0][1]));
  await sleep(800);
  const r2 = await walk(dense(rpts));
  const m2 = nearest(r2.log, X, Z);
  await shot("3-on-rail-bridge");
  check("walked along the track over the rail bridge", r2.done, `end ${r2.end.x.toFixed(1)},${r2.end.z.toFixed(1)}`);
  check("on the rail deck above the street", m2.y - g > 4, `y ${m2.y.toFixed(2)} street ${g.toFixed(2)}`);
  await look(X + ux * 30 + uz * 8, Z + uz * 30 - ux * 8, yawTo(-ux * 30 - uz * 8, -uz * 30 + ux * 8), 0.02);
  await sleep(1500);
  await shot("2-underpass-street-view");
} else check("Mayfield Rd rail crossing found", false);

// 4. up the end stairs onto the Little Italy platform
const li = info.platforms.find((p) => /Little Italy/.test(p.name || ""));
if (li) {
  const zs = li.poly.map((p) => p[1]), xs = li.poly.map((p) => p[0]);
  const cx = xs.reduce((a, b) => a + b) / xs.length, zN = Math.min(...zs);
  const A = [cx, zN - 9], B = [cx, zN + 6];
  await look(cx + 9, zN - 14, yawTo(-9, 14), 0.1);
  await sleep(1500);
  await shot("4-platform-end");
  await tp(A[0], A[1], yawTo(0, 1));
  await sleep(800);
  const r = await walk(dense([A, B], 1));
  check("climbed the end stairs onto the Little Italy platform", r.done && Math.abs(r.end.y - li.y) < 0.3, `y ${r.end.y.toFixed(2)} platform ${li.y}`);
  await shot("4-on-platform");
} else check("Little Italy platform present", false);

// 5. along a covered walkway
if (info.cov.length) {
  const pts = info.cov[0], all = ext(pts, 3);
  await tp(all[0][0], all[0][1], yawTo(all[1][0] - all[0][0], all[1][1] - all[0][1]));
  await sleep(800);
  const r = await walk(dense(all, 1.5));
  await shot("5-covered-walk");
  check("walked along the covered walkway", r.done, `end ${r.end.x.toFixed(1)},${r.end.z.toFixed(1)}`);
} else check("covered walkway found", false);

// overview + draw calls at the Cedar-University station / MLK rail bridges
await look(175, 520, yawTo(60, -60), 0.25);
await sleep(2000);
await shot("6-cedar-university");
const perf = await W(async () => {
  const r = window.__cwru.render.renderer.info.render;
  const t0 = performance.now();
  let n = 0;
  await new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  return { fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1), calls: r.calls, tris: r.triangles };
});
check("draw calls under budget", perf.calls < 400, JSON.stringify(perf));
check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
const fail = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
