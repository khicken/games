// Frame cost probe: per view, triangles / draw calls / GPU ms per pass (timer queries), CPU ms of the game loop,
// and the heaviest meshes. Adaptive resolution is pinned (?dpr=fixed), so runs compare like for like.
// usage: node scripts/perf-probe.mjs [baseUrl] [outDir] [tag] [quality] [season] [views] [--run] [--prof]
//   --run   also sprint across campus and report the worst frames
//   --prof  also print a CPU profile (self time per function) at the quad
// CPU = p50 of the JS time of one animation frame; GPU = p25 of the timer queries (other programs share the GPU).
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const flags = process.argv.filter((a) => a.startsWith("--"));
const [BASE = "http://localhost:3901/cwru", OUT = "shots/perf-render", TAG = "x", QUAL = "high", SEASON = "summer", ONLY = ""] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
mkdirSync(OUT, { recursive: true });

// eye [x, y above ground, z], look-at [x, y above ground, z], hours
const VIEWS = {
  quad: { eye: [20, 2.6, 40], at: [-10, 8, -80], h: 13.5 },
  uptown: { eye: [290, 2.6, -600], at: [360, 8, -660], h: 13.5 },
  lagoon: { eye: [-235, 2.6, -175], at: [-290, 8, -420], h: 13.5 },
  mather: { eye: [-30, 2.6, -560], at: [60, 6, -540], h: 13.5 },
  euclid: { eye: [-60, 2.6, -270], at: [120, 6, -330], h: 13.5 },
  village: { eye: [365, 2.6, -1005], at: [313, 8, -978], h: 13.5 },
  night: { eye: [20, 2.6, 40], at: [-10, 8, -80], h: 22.5 },
  high: { eye: [60, 60, 160], at: [-10, 0, -80], h: 13.5 },
};
const VP = { width: 1536, height: 864 };
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const ctx = await browser.newContext({ viewport: VP, deviceScaleFactor: 1.25 });
await ctx.addInitScript((q) => {
  localStorage.setItem("cwru.prefs.v1", JSON.stringify({ v: 1, name: "Perf", quality: q }));
  localStorage.setItem("cwru-ride-tip-v1", "1");
  // JS time of each animation frame callback
  const P = (window.__perf = { cpu: [], frame: [], at: [], on: false, spans: {} });
  const raf = window.requestAnimationFrame.bind(window);
  let last = 0;
  window.requestAnimationFrame = (f) => raf((t) => {
    const a = performance.now();
    f(t);
    const d = performance.now() - a;
    if (P.on && d > 0.3) { P.cpu.push(d); P.frame.push(t - last); P.at.push(a); }
    if (d > 0.3) last = t;
  });
}, QUAL);
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("pageerror " + String(e)));
page.on("console", (m) => { if (m.type() === "error" && !/WebSocket|relay|ERR_|404|favicon/.test(m.text())) errs.push(m.text().slice(0, 400)); });
await page.goto(`${BASE}?room=perf${Date.now() % 100000}&t=13.5&w=${SEASON === "winter" ? "snow" : "clear"}&offline=1&season=${SEASON}&dpr=fixed`, { timeout: 180000 });
await page.waitForTimeout(6000);
await page.getByRole("button", { name: /play/i }).first().click({ timeout: 60000 });
await page.waitForFunction(() => !!window.__cwru && !!window.__cwru.player, null, { timeout: 180000 });
await page.waitForTimeout(4000);

// Hook the renderer: pass + mesh attribution and GPU timers
await page.evaluate(() => {
  const g = window.__cwru, R = g.render, r = R.renderer, gl = r.getContext();
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const M = (window.__m = { on: false, passes: {}, objs: {}, frames: 0, gpu: {}, pend: [], cur: null, phase: null, ext: !!ext });
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  M.gpuName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "?";
  const setPhase = (p) => {
    if (p === M.phase) return;
    if (M.cur) { gl.endQuery(ext.TIME_ELAPSED_EXT); M.pend.push(M.cur); M.cur = null; }
    M.phase = p;
    if (p && M.on && ext) { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); M.cur = { q, p, f: M.frames }; }
  };
  const nameOf = (o) => {
    let n = o.name || "";
    for (let p = o.parent; p && p.type !== "Scene"; p = p.parent) if (p.name) { n = p.name + "/" + n; break; }
    return n + (o.isInstancedMesh ? `[i${o.geometry.getAttribute("position").count / 3 | 0}t]` : o.isSkinnedMesh ? "[skin]" : "") + (o.isInstancedMesh ? "" : "");
  };
  const post = (m) => { const f = m.fragmentShader || ""; return f.includes("uRadius") ? "ao" : f.includes("uAoTexel") ? "ao" : f.includes("gradeAces") ? "grade" : "bloom"; };
  const orig = r.renderBufferDirect;
  r.renderBufferDirect = function (camera, scene, geo, mat, obj, group) {
    let p;
    if (!scene || scene.isScene !== true) p = obj.type === "Mesh" && mat.isShaderMaterial && !mat.isShadow && camera.isOrthographicCamera && Math.abs(camera.right) === 1 ? post(mat) : "shadow";
    else if (scene !== R.scene) p = "other";
    else p = camera === R.camera ? "main" : camera.isOrthographicCamera ? "shadow" : "mirror";
    setPhase(p);
    const i = r.info.render, t0 = i.triangles, c0 = i.calls;
    orig.call(this, camera, scene, geo, mat, obj, group);
    if (M.on) {
      const t = i.triangles - t0, c = i.calls - c0;
      const a = (M.passes[p] ||= { t: 0, c: 0 });
      a.t += t; a.c += c;
      const k = p + " " + nameOf(obj);
      const b = (M.objs[k] ||= { t: 0, c: 0 });
      b.t += t; b.c += c;
    }
  };
  const base = R.__base || (R.__base = R.render.bind(R));
  const cam = R.camera;
  R.render = () => {
    const s = R.__shot;
    if (s) { cam.position.set(...s.e); cam.lookAt(...s.a); cam.updateMatrixWorld(); g.player.avatar.root.visible = false; }
    for (const x of M.pend.splice(0)) {
      if (gl.getQueryParameter(x.q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) ((M.gpu[x.f] ||= {}), (M.gpu[x.f][x.p] = (M.gpu[x.f][x.p] || 0) + gl.getQueryParameter(x.q, gl.QUERY_RESULT) / 1e6)); gl.deleteQuery(x.q); }
      else M.pend.push(x);
    }
    base();
    setPhase(null);
    if (M.on) M.frames++;
  };
  // where the loop's JS time goes
  for (const [k, o, f] of [["life", g.life, "update"], ["player", g.player, "update"], ["world", g.world, "update"], ["renderUpd", R, "update"], ["submit", R, "render"], ["labels", g.labels, "commit"], ["interiors", g.interiors, "update"], ["bikes", g.bikes, "update"], ["cam", g.cam, "update"]]) {
    const was = o[f].bind(o);
    o[f] = (...a) => { const t = performance.now(); const x = was(...a); const P = window.__perf; if (P.on) (P.spans[k] ||= []).push(performance.now() - t); return x; };
  }
});

const pct = (a, p) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };
const r2 = (x) => Math.round(x * 100) / 100;
const all = { tag: TAG, quality: QUAL, season: SEASON, views: {} };
const snap = async (shot) => {
  if (shot) await page.evaluate(() => { for (const c of document.querySelectorAll("body *")) if (c.tagName !== "CANVAS") c.style.setProperty("visibility", "hidden", "important"); else c.style.setProperty("visibility", c.clientWidth < 400 ? "hidden" : "visible", "important"); });
};
for (const name of (ONLY || Object.keys(VIEWS).join(",")).split(",")) {
  const s = VIEWS[name];
  const raw = await page.evaluate(async (s) => {
    const g = window.__cwru, R = g.render, W = g.world, M = window.__m, P = window.__perf;
    if (R.setDate) R.setDate(new Date(2026, 5, 21));
    R.setTime(s.h);
    g.player.teleport(s.eye[0], s.eye[2], 0);
    const y = W.heightAt(s.eye[0], s.eye[2]) + s.eye[1];
    R.__shot = { e: [s.eye[0], y, s.eye[2]], a: [s.at[0], W.heightAt(s.at[0], s.at[2]) + s.at[1], s.at[2]] };
    await new Promise((r) => setTimeout(r, 3500));
    M.passes = {}; M.objs = {}; M.frames = 0; M.gpu = {}; P.cpu = []; P.frame = []; P.spans = {};
    M.on = P.on = true;
    await new Promise((r) => setTimeout(r, 4000));
    M.on = P.on = false;
    await new Promise((r) => setTimeout(r, 300));
    const c = R.renderer.domElement;
    return { n: M.frames, passes: M.passes, objs: M.objs, gpu: Object.values(M.gpu), cpu: P.cpu, frame: P.frame, spans: P.spans, size: [c.width, c.height], gpuName: M.gpuName };
  }, s);
  const passes = {};
  for (const k of new Set([...Object.keys(raw.passes), ...raw.gpu.flatMap(Object.keys)])) {
    const p = raw.passes[k] || { t: 0, c: 0 };
    passes[k] = { tris: Math.round(p.t / raw.n), calls: r2(p.c / raw.n), gpu: r2(pct(raw.gpu.map((x) => x[k] || 0), 0.25)) };
  }
  const tot = { tris: 0, calls: 0, gpu: r2(pct(raw.gpu.map((x) => Object.values(x).reduce((a, b) => a + b, 0)), 0.25)) };
  for (const p of Object.values(passes)) { tot.tris += p.tris; tot.calls = r2(tot.calls + p.calls); }
  const top = Object.entries(raw.objs).map(([k, v]) => [k, Math.round(v.t / raw.n), r2(v.c / raw.n)]).sort((a, b) => b[1] - a[1]);
  const v = { total: tot, cpu: r2(pct(raw.cpu, 0.5)), cpu95: r2(pct(raw.cpu, 0.95)), ms: r2(pct(raw.frame, 0.5)), spans: Object.fromEntries(Object.entries(raw.spans).map(([k, a]) => [k, r2(pct(a, 0.5))])), passes, size: raw.size, gpuName: raw.gpuName, top: top.slice(0, 400) };
  all.views[name] = v;
  console.log(`\n## ${name} ${TAG} ${QUAL} ${SEASON} ${raw.size.join("x")} frame ${v.ms}ms  tris ${(tot.tris / 1e6).toFixed(2)}M calls ${tot.calls} GPU ${tot.gpu}ms CPU ${v.cpu}ms (p95 ${v.cpu95})`);
  console.log("  passes " + Object.entries(passes).map(([k, p]) => `${k} ${(p.tris / 1e3).toFixed(0)}k/${p.calls}c/${p.gpu}ms`).join("  "));
  console.log("  cpu " + JSON.stringify(v.spans));
  if (process.env.TOP) for (const t of top.slice(0, +process.env.TOP)) console.log("   ", t[0], t[1], t[2]);
  await snap(true);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  await page.screenshot({ path: `${OUT}/${TAG}-${QUAL}-${SEASON}-${name}.png` });
}

if (flags.includes("--prof")) {
  const cdp = await ctx.newCDPSession(page);
  await page.evaluate(() => { window.__cwru.render.__shot = null; });
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
  await cdp.send("Profiler.start");
  await page.waitForTimeout(6000);
  const { profile } = await cdp.send("Profiler.stop");
  const self = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  profile.samples.forEach((id, i) => { const n = byId.get(id), k = `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.split("/").pop().slice(0, 40)}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) || 0) + profile.timeDeltas[i] / 1000); });
  console.log("\n## profile, self ms over 6 s");
  for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log("  ", v.toFixed(0), k);
}

if (flags.includes("--run")) {
  // sprint for 40 s through the middle of campus (teleport-free: the avatar is moved along a polyline at 9 m/s)
  const res = await page.evaluate(async () => {
    const g = window.__cwru, R = g.render, P = window.__perf, M = window.__m;
    R.__shot = null; M.on = false;
    const pts = [[20, 40], [-10, -80], [-40, -200], [-60, -270], [60, -330], [120, -420], [60, -540], [-30, -560], [120, -640], [290, -600], [360, -660]];
    let d = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push([d, l, i]); d += l; }
    const total = d;
    const was = g.player.update.bind(g.player);
    let s = 0, tl = performance.now();
    g.player.update = (dt, st, yaw) => {
      const now = performance.now(); s += ((now - tl) / 1000) * 18; tl = now;
      const q = seg.find((x) => s >= x[0] && s < x[0] + x[1]) || seg[seg.length - 1];
      const u = Math.min(1, (s - q[0]) / q[1]), a = pts[q[2] - 1], b = pts[q[2]];
      const x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, yw = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));
      const e = was(dt, st, yw);
      g.player.state.x = x; g.player.state.z = z; g.player.state.y = g.world.heightAt(x, z); g.player.position.set(x, g.player.state.y, z);
      if (Math.abs(((g.cam.yaw - yw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > 0.4 && g.cam.swing) g.cam.swing(yw);
      return e;
    };
    P.cpu = []; P.frame = []; P.at = []; P.on = true;
    const long = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push(Math.round(e.duration)))).observe({ type: "longtask" }); } catch {}
    await new Promise((r) => { const f = () => (s < total ? setTimeout(f, 100) : r()); f(); });
    P.on = false;
    g.player.update = was;
    return { cpu: P.cpu, frame: P.frame, long, total };
  });
  all.run = { frames: res.frame.length, p50: r2(pct(res.frame, 0.5)), p95: r2(pct(res.frame, 0.95)), p99: r2(pct(res.frame, 0.99)), max: r2(Math.max(...res.frame)), cpu50: r2(pct(res.cpu, 0.5)), cpu99: r2(pct(res.cpu, 0.99)), cpuMax: r2(Math.max(...res.cpu)), js16: res.cpu.filter((x) => x > 16).length, over33: res.frame.filter((x) => x > 33.5).length, over50: res.frame.filter((x) => x > 50).length, long: res.long };
  console.log("\n## run " + JSON.stringify(all.run));
}
writeFileSync(`${OUT}/${TAG}-${QUAL}-${SEASON}.json`, JSON.stringify(all, null, 1));
if (errs.length) console.log(errs.slice(0, 8).join("\n"));
await browser.close();
