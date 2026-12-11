// Load-time benchmark: 4x CPU + Fast 4G, cold cache, on a production build (next build, next start).
// Measures bytes, time to menu, Play -> first rendered frame, longest main-thread block, heap and GL memory.
// usage: node scripts/load-bench.mjs [url] [runs] [--nothrottle] [--shots=dir] [--wait=ms before Play]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith("--"));
const opt = (n, d) => { const a = args.find((x) => x === `--${n}` || x.startsWith(`--${n}=`)); return a ? (a.split("=")[1] ?? true) : d; };
const URL_ = pos[0] || "http://localhost:3902/cwru";
const RUNS = +(pos[1] || 1), THROTTLE = !opt("nothrottle"), SHOTS = opt("shots"), WAIT = +opt("wait", 0);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs in the page before any script: counts GL draws per frame, GL memory and long tasks.
const probe = () => {
  const B = (window.__bench = { long: [], marks: {}, gl: [], frames: 0, marksList: [] });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) B.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true });
  const px = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x822d: 2, 0x822f: 4, 0x8229: 1, 0x822b: 2, 0x8c3a: 4, 0x8cac: 4, 0x81a6: 4, 0x81a5: 2, 0x88f0: 4, 0x8cad: 8, 0x8051: 3, 0x8c41: 3 };
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, a) {
    const gl = orig.call(this, t, a);
    if (!gl || !/webgl/.test(t) || gl.__b) return gl;
    const S = (gl.__b = { buf: new Map(), tex: new Map(), rb: new Map(), draws: 0, firstBig: 0, canvas: this, alive: true });
    B.gl.push(S);
    const bound = new Map(), btex = new Map(), texUnit = { u: 0 };
    let rb = null;
    const wrap = (n, f) => { const o = gl[n]; if (!o) return; gl[n] = function (...x) { f(x); return o.apply(gl, x); }; };
    wrap("bindBuffer", ([t, b]) => bound.set(t, b));
    const ovao = gl.bindVertexArray?.bind(gl);
    if (ovao) gl.bindVertexArray = (v) => { ovao(v); };
    wrap("bufferData", ([t, d]) => { const b = t === 0x8893 ? gl.getParameter(0x8895) : bound.get(t); if (b) S.buf.set(b, typeof d === "number" ? d : d?.byteLength || 0); });
    wrap("deleteBuffer", ([b]) => S.buf.delete(b));
    wrap("activeTexture", ([u]) => (texUnit.u = u));
    wrap("bindTexture", ([t, x]) => btex.set(texUnit.u + ":" + t, x));
    const cur = (t) => btex.get(texUnit.u + ":" + (t >= 0x8515 && t <= 0x851a ? 0x8513 : t));
    wrap("texStorage2D", ([t, l, f, w, h]) => { let s = 0; for (let i = 0; i < l; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i) * (px[f] || 4); if (cur(t)) S.tex.set(cur(t), s * (t === 0x8513 ? 6 : 1)); });
    wrap("texImage2D", (x) => { const c = cur(x[0]); if (!c || x[1] !== 0) return; const w = x.length >= 9 ? x[3] : x[5]?.width || 0, h = x.length >= 9 ? x[4] : x[5]?.height || 0; S.tex.set(c, w * h * (px[x[2]] || 4)); });
    wrap("deleteTexture", ([t]) => S.tex.delete(t));
    wrap("bindRenderbuffer", ([, r]) => (rb = r));
    wrap("renderbufferStorageMultisample", ([, n, f, w, h]) => rb && S.rb.set(rb, w * h * (px[f] || 4) * Math.max(1, n)));
    wrap("renderbufferStorage", ([, f, w, h]) => rb && S.rb.set(rb, w * h * (px[f] || 4)));
    wrap("deleteRenderbuffer", ([r]) => S.rb.delete(r));
    const tick = () => { S.draws++; };
    for (const n of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) wrap(n, tick);
    wrap("readPixels", () => {});
    return gl;
  };
  const visible = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === "none" || c.visibility === "hidden") return 0; o *= +c.opacity; } return o; };
  B.visible = visible;
  B.load = [];
  window.addEventListener("cwru:load", (e) => B.load.push([Math.round(performance.now()), +e.detail.p.toFixed(2), e.detail.label]));
  // per frame: is a WebGL canvas with real draws on screen, is the HUD up
  const raf = window.requestAnimationFrame.bind(window);
  let prev = 0;
  const loop = (t) => {
    raf(loop);
    const now = performance.now();
    B.maxGap = Math.max(B.maxGap || 0, prev ? now - prev : 0);
    if (B.marks.play) B.maxGapPlay = Math.max(B.maxGapPlay || 0, prev ? now - Math.max(prev, B.marks.play) : 0);
    prev = now;
    const txt = document.body?.innerText || "";
    if (!B.marks.menu && [...document.querySelectorAll("button")].some((b) => /play/i.test(b.innerText))) B.marks.menu = now;
    let scene = false;
    for (const s of B.gl) { if (s.draws > 60 && s.canvas.isConnected && visible(s.canvas) > 0.5) scene = true; s.last = s.draws; s.draws = 0; }
    if (scene && !B.marks.titleScene) B.marks.titleScene = now;
    if (B.marks.play) {
      // the Loading card (inset-0 z-30) hides the scene; the HUD clock means we are in
      const loading = /walking to campus/i.test(txt);
      if (loading) B.marks.sawLoading = 1;
      if (!B.marks.hud && B.marks.sawLoading && !loading && /\d{1,2}:\d{2}\s*(AM|PM)/i.test(txt)) B.marks.hud = now;
      if (!B.marks.gameFrame && B.marks.sawLoading && !loading && scene) B.marks.gameFrame = now;
      if (B.marks.hud && !scene) B.hudNoScene = (B.hudNoScene || 0) + 1;
    }
  };
  raf(loop);
  document.addEventListener("click", (e) => { const b = e.target.closest?.("button"); if (b && /^\s*play/i.test(b.innerText) && !B.marks.play) { B.marks.play = performance.now(); B.maxGapPlay = 0; } }, true);
  B.mem = () => B.gl.filter((s) => s.canvas.isConnected || s.buf.size).map((s) => ({ buf: [...s.buf.values()].reduce((a, b) => a + b, 0), tex: [...s.tex.values()].reduce((a, b) => a + b, 0), rb: [...s.rb.values()].reduce((a, b) => a + b, 0), draws: s.last }));
};

const rows = [];
for (let run = 0; run < RUNS; run++) {
  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: false,
    args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--enable-precise-memory-info", "--mute-audio"],
  });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  let bytes = 0, jsBytes = 0; const type = new Map();
  cdp.on("Network.responseReceived", (e) => type.set(e.requestId, e.response.url));
  const big = [];
  cdp.on("Network.loadingFinished", (e) => { const u = type.get(e.requestId) || ""; if (!u.startsWith("http://localhost")) return; bytes += e.encodedDataLength; if (/\.js/.test(u)) jsBytes += e.encodedDataLength; if (e.encodedDataLength > 30000) big.push([u.split("/").pop(), e.encodedDataLength]); });
  if (THROTTLE) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 165, downloadThroughput: (9000 * 1024 * 0.9) / 8, uploadThroughput: (1500 * 1024) / 8 });
  }
  await page.addInitScript(probe);
  await page.goto(`${URL_}?t=13&w=clear`, { waitUntil: "commit" });
  const play = page.getByRole("button", { name: /^play/i }).first();
  await play.waitFor({ timeout: 120000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/menu.png` }).catch(() => {});
  if (WAIT) await sleep(WAIT);
  const bytesMenu = bytes;
  await play.click({ timeout: 120000, noWaitAfter: true });
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < 120000) {
    if (SHOTS && i < 40) await page.screenshot({ path: `${SHOTS}/p${String(Date.now() - t0).padStart(6, "0")}.png`, timeout: 60000 }).catch(() => {});
    i++;
    const m = await page.evaluate(() => window.__bench.marks);
    if (m.gameFrame && m.hud) break;
    await sleep(400);
  }
  await sleep(THROTTLE ? 5000 : 3000);
  if (THROTTLE) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await sleep(4000);
  const b = await page.evaluate(() => { const B = window.__bench; return { load: B.load, marks: B.marks, long: B.long, maxGap: B.maxGap, maxGapPlay: B.maxGapPlay, hudNoScene: B.hudNoScene || 0, mem: B.mem() }; });
  await cdp.send("HeapProfiler.enable");
  await cdp.send("HeapProfiler.collectGarbage");
  const heap = await cdp.send("Runtime.getHeapUsage");
  const MB = (n) => +(n / 1048576).toFixed(1);
  const pre = b.long.filter((l) => l[0] < b.marks.play), post = b.long.filter((l) => l[0] + l[1] >= b.marks.play);
  const row = {
    kB: Math.round(bytes / 1024), kBmenu: Math.round(bytesMenu / 1024), jsKB: Math.round(jsBytes / 1024),
    menuMs: Math.round(b.marks.menu), titleSceneMs: Math.round(b.marks.titleScene || 0), playMs: Math.round(b.marks.play),
    playToFrame: Math.round(b.marks.gameFrame - b.marks.play), playToHud: Math.round(b.marks.hud - b.marks.play), hudNoScene: b.hudNoScene,
    maxLongTitle: Math.max(0, ...pre.map((l) => l[1])), maxLongPlay: Math.max(0, ...post.map((l) => l[1])), maxFrameGap: Math.round(b.maxGap), maxGapPlay: Math.round(b.maxGapPlay),
    heapMB: MB(heap.usedSize), bufMB: MB(heap.backingStorageSize || 0), gl: b.mem.map((m) => ({ bufMB: MB(m.buf), texMB: MB(m.tex), rbMB: MB(m.rb), draws: m.draws })),
  };
  rows.push(row);
  console.log(JSON.stringify(row));
  console.log("long >150ms:", JSON.stringify(b.long.filter((l) => l[1] > 150)));
  console.log("files:", JSON.stringify(big));
  if (opt("progress")) console.log("load:", JSON.stringify(b.load.filter((l, i, a) => !i || l[1] - a[i - 1][1] > 0.03 || l[2] !== a[i - 1][2])));
  if (errors.length) console.log("ERRORS", errors.slice(0, 5));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/end.png` }).catch(() => {});
  await browser.close();
}
