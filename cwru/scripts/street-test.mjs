// Street audit: is every street drawn where it is, as wide as it is, joined to the next one, and lying on the ground.
//   node scripts/street-test.mjs                          data only (seconds): overlaps, broken junctions, width steps,
//                                                         roads that stop short, lane plans that do not fit
//   node scripts/street-test.mjs http://localhost:3000/cwru   also loads the game and reads the road as drawn: holes,
//                                                         buried or floating asphalt, bumps a car would feel, paint off the road
// Fails (exit 1) on any find in the sections marked FAIL. Options: --all lists every find, --map x0 z0 x1 z1 limits the
// report to a box.
const { CAMPUS, CAMPUS_EXTRA } = await import("../src/game/data/campus.ts");
const URL_ = process.argv.find((a) => a.startsWith("http")), ALL = process.argv.includes("--all");
const mi = process.argv.indexOf("--map"), BOX = mi > 0 ? process.argv.slice(mi + 1, mi + 5).map(Number) : null;
const inBox = (x, z) => !BOX || (x >= BOX[0] && x <= BOX[2] && z >= BOX[1] && z <= BOX[3]);
const F = CAMPUS_EXTRA.pathFlags, LANES = CAMPUS_EXTRA.lanes, P = CAMPUS.paths;
const STREET = (p) => p.kind === "major" || p.kind === "road";
const DECK = (i) => !!(F[i] & (4 | 64)); // bridges and skywalks (a covered street lies on the ground like any other)
const at = (x, z) => `${Math.round(x)},${Math.round(z)}`;
const nm = (i) => `${P[i].name || "(" + P[i].kind + ")"} #${i}`;
let failed = 0;
const report = (title, rows, fail, fmt) => {
  rows = rows.filter((r) => inBox(r.x, r.z));
  console.log(`${title}: ${rows.length}${fail ? "" : " (shown, not failed)"}`);
  for (const r of ALL ? rows : rows.slice(0, 25)) console.log("  " + fmt(r));
  if (fail) failed += rows.length;
};

// ---------------------------------------------------------------------------------------------
// Geometry of the drawn carriageway: centre line, half-widths left / right per point (p.sides after fitPavement)
const half = (p, k, side) => (p.sides ? p.sides[k * 2 + (side > 0 ? 1 : 0)] : p.width / 2);
const segs = [];
P.forEach((p, i) => {
  if (!(STREET(p) || p.kind === "service") || F[i] & 64) return;
  for (let k = 1; k < p.pts.length; k++) {
    const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-3) continue;
    segs.push({ deck: DECK(i), i, k, ax, az, bx, bz, L, tx: (bx - ax) / L, tz: (bz - az) / L, l0: half(p, k - 1, -1), r0: half(p, k - 1, 1), l1: half(p, k, -1), r1: half(p, k, 1) });
  }
});
const C = 10, grid = new Map();
for (const s of segs) {
  const pad = Math.max(s.l0, s.r0, s.l1, s.r1) + 1;
  for (let a = Math.floor((Math.min(s.ax, s.bx) - pad) / C); a <= Math.floor((Math.max(s.ax, s.bx) + pad) / C); a++)
    for (let b = Math.floor((Math.min(s.az, s.bz) - pad) / C); b <= Math.floor((Math.max(s.az, s.bz) + pad) / C); b++) {
      const key = a * 8192 + b;
      (grid.get(key) || grid.set(key, []).get(key)).push(s);
    }
}
const near = (x, z) => grid.get(Math.floor(x / C) * 8192 + Math.floor(z / C)) || [];
/** Where (x, z) lies on segment s: along t (0..1), across o (+ right), room = metres inside the drawn edge. */
const onSeg = (s, x, z) => {
  const t = ((x - s.ax) * s.tx + (z - s.az) * s.tz) / s.L, o = -(x - s.ax) * s.tz + (z - s.az) * s.tx;
  const u = Math.max(0, Math.min(1, t)), room = o >= 0 ? s.r0 + (s.r1 - s.r0) * u - o : s.l0 + (s.l1 - s.l0) * u + o;
  return { t, o, room };
};
// nodes: which paths share each point
const nkey = (q) => q[0].toFixed(2) + "," + q[1].toFixed(2), nodes = new Map();
P.forEach((p, i) => { if (p.kind !== "rail") for (const q of p.pts) { const k = nkey(q); (nodes.get(k) || nodes.set(k, new Set()).get(k)).add(i); } });
const shared = (i, j) => { const out = []; for (const q of P[i].pts) if (nodes.get(nkey(q))?.has(j)) out.push(q); return out; };
const sharedCache = new Map(), sharedOf = (i, j) => { const k = i < j ? i * 65536 + j : j * 65536 + i; if (!sharedCache.has(k)) sharedCache.set(k, shared(i, j)); return sharedCache.get(k); };
const linked = (i, j, x, z, r) => sharedOf(i, j).some((q) => Math.hypot(q[0] - x, q[1] - z) < r);

// 1. FAIL: parallel carriageways drawn over each other away from a junction (one ribbon on top of another)
{
  const pairs = new Map();
  P.forEach((p, i) => {
    if (!STREET(p) || DECK(i)) return;
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L;
      for (let d = 1; d < L; d += 2) {
        const x = ax + tx * d, z = az + tz * d, hw = Math.max(half(p, k, 1), half(p, k, -1));
        for (const s of near(x, z)) {
          if (s.i === i || s.deck || !STREET(P[s.i])) continue;
          if (Math.abs(tx * s.tx + tz * s.tz) < 0.9) continue; // crossing streets: section 2
          const q = onSeg(s, x, z);
          if (q.t < 0 || q.t > 1) continue;
          // how far this centre line lies inside the other ribbon plus own half-width on that side
          const px = s.ax + s.tx * q.t * s.L - x, pz = s.az + s.tz * q.t * s.L - z, face = -px * tz + pz * tx > 0 ? 1 : -1; // the side of p that faces q
          const u = d / L, mine = half(p, k - 1, face) * (1 - u) + half(p, k, face) * u, over = q.room + mine;
          if (over < 0.4) continue;
          if (linked(i, s.i, x, z, hw + Math.max(s.l0, s.r0) + 12)) continue;
          const key = Math.min(i, s.i) + ":" + Math.max(i, s.i), r = pairs.get(key) || { a: Math.min(i, s.i), b: Math.max(i, s.i), len: 0, over: 0, x, z };
          r.len += 1; // each way samples its own side: 2 m / 2
          if (over > r.over) Object.assign(r, { over, x, z });
          pairs.set(key, r);
        }
      }
    }
  });
  const rows = [...pairs.values()].filter((r) => r.len >= 6).sort((a, b) => b.len * b.over - a.len * a.over);
  report("1. Parallel ribbons drawn over each other (FAIL)", rows, true, (r) => `${nm(r.a)} / ${nm(r.b)}: ${r.len.toFixed(0)} m long, up to ${r.over.toFixed(1)} m deep, at ${at(r.x, r.z)}`);
}

// 2. FAIL: streets crossing with no shared node (a junction the drive graph and the paint do not know)
{
  const rows = [], seen = new Set();
  for (const s of segs) {
    if (s.deck || !STREET(P[s.i])) continue;
    for (const o of near((s.ax + s.bx) / 2, (s.az + s.bz) / 2)) {
      if (o.i <= s.i || o.deck || !STREET(P[o.i])) continue;
      const den = s.tx * o.tz - s.tz * o.tx;
      if (Math.abs(den) < 0.2) continue;
      const dx = o.ax - s.ax, dz = o.az - s.az, t = (dx * o.tz - dz * o.tx) / den, u = (dx * s.tz - dz * s.tx) / den;
      if (t <= 0.5 || t >= s.L - 0.5 || u <= 0.5 || u >= o.L - 0.5) continue;
      const x = s.ax + s.tx * t, z = s.az + s.tz * t, key = s.i + ":" + o.i;
      if (seen.has(key) || linked(s.i, o.i, x, z, 3)) continue;
      seen.add(key);
      rows.push({ a: s.i, b: o.i, x, z });
    }
  }
  report("2. Streets crossing without a junction node (FAIL)", rows, true, (r) => `${nm(r.a)} x ${nm(r.b)} at ${at(r.x, r.z)}`);
}

// 3. FAIL: the same street changes width by more than 2.5 m at a node with no junction (a step in the kerb line)
{
  const rows = [];
  for (const [k, set] of nodes) {
    const st = [...set].filter((i) => STREET(P[i]) && !DECK(i));
    if (st.length !== 2 || set.size > 2) continue;
    const [a, b] = st, [x, z] = k.split(",").map(Number), isEnd = (i) => nkey(P[i].pts[0]) === k || nkey(P[i].pts.at(-1)) === k;
    if (!isEnd(a) || !isEnd(b)) continue; // a side street meeting the middle of a piece: a junction
    const away = (i) => { const p = P[i], j = nkey(p.pts[0]) === k ? 0 : p.pts.length - 1, a = p.pts[j], c = p.pts[j ? j - 1 : 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[0] - a[0]) / L, (c[1] - a[1]) / L]; };
    if (away(a)[0] * away(b)[0] + away(a)[1] * away(b)[1] > -0.7) continue; // pieces meeting at a corner
    const end = (i) => { const p = P[i], j = nkey(p.pts[0]) === k ? 0 : p.pts.length - 1; return [half(p, j, -1) + half(p, j, 1), j]; };
    const [wa] = end(a), [wb] = end(b);
    if (Math.abs(wa - wb) > 2.5) rows.push({ a, b, wa, wb, x, z });
  }
  rows.sort((p, q) => Math.abs(q.wa - q.wb) - Math.abs(p.wa - p.wb));
  report("3. Width steps where one street piece meets the next (FAIL)", rows, true, (r) => `${nm(r.a)} ${r.wa.toFixed(1)} m -> ${nm(r.b)} ${r.wb.toFixed(1)} m at ${at(r.x, r.z)}`);
}

// 4. FAIL: a street that stops 0.5-25 m short of another street (or overlaps it without joining)
{
  const rows = [];
  // dead ends checked on the aerial: the street really stops there
  const REAL = [[534, -1322, "East 120th Street: the brick alley ends at the Lake View Cemetery fence, the cemetery drive 17 m on (aerial 2025)"]];
  P.forEach((p, i) => {
    if (!STREET(p) || DECK(i)) return;
    for (const j of [0, p.pts.length - 1]) {
      const q = p.pts[j];
      if ([...nodes.get(nkey(q))].filter((j) => STREET(P[j]) || P[j].kind === "service").length > 1) continue;
      const [x, z] = q, b = p.pts[j ? j - 1 : 1], L = Math.hypot(x - b[0], z - b[1]) || 1, ux = (x - b[0]) / L, uz = (z - b[1]) / L;
      // look straight ahead past the end
      let hit = null;
      for (let d = 0; d <= 25 && !hit; d += 0.5) for (const s of near(x + ux * d, z + uz * d)) {
        if (s.i === i || s.deck) continue;
        const r = onSeg(s, x + ux * d, z + uz * d);
        if (r.t >= 0 && r.t <= 1 && r.room > 0) { hit = { s, d }; break; }
      }
      if (REAL.some(([rx, rz]) => Math.hypot(rx - x, rz - z) < 5)) continue;
      if (hit && hit.d > 0.5 && inBox(x, z)) rows.push({ i, o: hit.s.i, d: hit.d, x, z });
    }
  });
  rows.sort((a, b) => b.d - a.d);
  report("4. Streets that end short of the next road (FAIL)", rows, true, (r) => `${nm(r.i)} stops ${r.d.toFixed(1)} m before ${nm(r.o)} at ${at(r.x, r.z)}`);
}

// 5. FAIL: lane plan and drawn width disagree: lanes squeezed under 2.7 m (wider than 3.6 m, parseSection keeps them 3.5 m
//    and paints the rest as a parking strip / shoulder at the kerb)
{
  const W = { p: 2.4, b: 1.6, c: 3.3, y: 0 }, rows = [];
  P.forEach((p, i) => {
    const spec = LANES[i];
    if (!STREET(p) || !spec || spec === "|") return;
    const t = spec.split(" "), nl = t.filter((s) => /^[fr]/.test(s)).length, fixed = t.reduce((s, k) => s + (W[k[0]] ?? 0), 0);
    if (!nl) return;
    const lw = (p.width - 0.6 - fixed) / nl, m = p.pts[Math.floor(p.pts.length / 2)];
    if (lw < 2.7) rows.push({ i, lw, spec, x: m[0], z: m[1] });
  });
  rows.sort((a, b) => Math.abs(b.lw - 3.3) - Math.abs(a.lw - 3.3));
  report("5. Lane plans squeezed into too narrow a street (FAIL)", rows, true, (r) => `${nm(r.i)} ${P[r.i].width} m "${r.spec}": lanes ${r.lw.toFixed(1)} m at ${at(r.x, r.z)}`);
}

// 6. shown: paint planned past a trimmed kerb (fitPavement narrowed one side under the lane plan)
{
  const rows = [];
  P.forEach((p, i) => {
    if (!STREET(p) || !p.sides || !LANES[i] || LANES[i] === "|") return;
    let worst = 0, wk = 0;
    for (let k = 0; k < p.pts.length; k++) for (const sg of [-1, 1]) { const cut = p.width / 2 - half(p, k, sg); if (cut > worst) (worst = cut), (wk = k); }
    if (worst > 0.5) rows.push({ i, worst, x: p.pts[wk][0], z: p.pts[wk][1] });
  });
  report("6. Kerbs pulled in under a lane plan (paint follows them, paintClip)", rows, false, (r) => `${nm(r.i)} kerb pulled in ${r.worst.toFixed(1)} m at ${at(r.x, r.z)}`);
}

// ---------------------------------------------------------------------------------------------
if (URL_) {
  const { chromium } = await import("playwright-core");
  const { existsSync } = await import("node:fs");
  const exe = "C:/Program Files/Google/Chrome/Application/chrome.exe";
  const browser = await chromium.launch({ executablePath: existsSync(exe) ? exe : undefined, headless: false, args: ["--enable-gpu", "--ignore-gpu-blocklist", process.platform === "win32" ? "--use-angle=d3d11" : "--use-angle=metal", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"] });
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  await page.addInitScript(() => (window.__cwruKeepGeo = true));
  await page.goto(`${URL_}?room=street-${Math.random().toString(36).slice(2, 7)}&t=12&w=clear`);
  await page.waitForTimeout(2000);
  await page.locator("input").first().fill("Streets").catch(() => {});
  await page.getByRole("button", { name: /play|walk|start|enter/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru?.world, null, { timeout: 240000 });
  await page.waitForTimeout(3000);
  const res = await page.evaluate(({ flags }) => {
    const W = window.__cwru.world, data = W.data;
    let probe = null;
    window.__cwru.render.scene.traverse((o) => { if (o.name === "paths" && o.userData.paving) probe = o.userData; });
    if (!probe) return { error: "the paths group carries no userData.paving / terrain (world-paths.ts)" };
    const pav = probe.paving.at, ter = probe.terrain;
    const STREET = (p) => p.kind === "major" || p.kind === "road";
    const out = { hole: [], buried: [], floating: [], bump: [], steep: [], n: 0 };
    const past = (p, k, x, z) => [k - 1, k + 1].some((m) => {
      if (m < 1 || m >= p.pts.length) return false;
      const [ax, az] = p.pts[m - 1], [bx, bz] = p.pts[m], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = L ? ((x - ax) * dx + (z - az) * dz) / L : -1;
      if (t < 0 || t > 1) return false;
      const sd = ((x - ax) * dz - (z - az) * dx) / Math.sqrt(L), h = p.sides ? p.sides[m * 2 - (sd > 0 ? 2 : 1)] ?? p.width / 2 : p.width / 2;
      return Math.abs(sd) > h - 0.1;
    });
    data.paths.forEach((p, i) => {
      const f = flags[i] || 0;
      if (!(STREET(p) || p.kind === "service") || f & (4 | 64)) return;
      for (let k = 1; k < p.pts.length; k++) {
        const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.5) continue;
        const tx = (bx - ax) / L, tz = (bz - az) / L, hl = p.sides ? Math.min(p.sides[k * 2 - 2], p.sides[k * 2]) : p.width / 2, hr = p.sides ? Math.min(p.sides[k * 2 - 1], p.sides[k * 2 + 1]) : p.width / 2;
        // lanes a car drives: lines across the carriageway, 0.5 m in from each kerb
        for (let o = -hl + 0.5; o <= hr - 0.5; o += Math.max(1, (hl + hr - 1) / 4)) {
          const hs = [], ts = [];
          for (let d = 0.5; d < L - 0.5; d += 1) {
            const x = ax + tx * d - tz * o, z = az + tz * d + tx * o;
            // past the inside of a sharp bend the straight lane line runs out over the next piece's kerb: a car turns there
            if (past(p, k, x, z)) { hs.length = ts.length = 0; continue; }
            const pv = pav(x, z), tv = ter.at(x, z), h = W.heightAt(x, z);
            out.n++;
            if (Number.isNaN(pv)) out.hole.push([i, x, z, 0]);
            else if (pv - tv < 0.004) out.buried.push([i, x, z, pv - tv]);
            else if (pv - tv > 0.35) out.floating.push([i, x, z, pv - tv]);
            // a kink: the grade changes by more than 10 % within a metre (a kerb, a step, a seam between ribbons)
            hs.push(h);
            ts.push(tv);
            const n = hs.length;
            // (with the same bend in the ground under it: there the road follows the terrain)
            if (n >= 3 && Math.abs(hs[n - 1] - 2 * hs[n - 2] + hs[n - 3]) > 0.1) out.bump.push([i, x, z, hs[n - 1] - 2 * hs[n - 2] + hs[n - 3], ts[n - 1] - 2 * ts[n - 2] + ts[n - 3]]);
            if (n >= 6 && Math.abs(hs[n - 1] - hs[n - 6]) > 0.75) out.steep.push([i, x, z, (hs[n - 1] - hs[n - 6]) / 5]);
          }
        }
      }
    });
    // paint: every marking triangle centre must lie on asphalt (a street, drive, crossing or car park)
    const paint = [];
    window.__cwru.render.scene.traverse((o) => { if (o.isMesh && /^paint-|street-symbols/.test(o.name)) paint.push(o); });
    const marks = [];
    for (const o of paint) {
      const pos = o.geometry.getAttribute("position"), idx = o.geometry.index?.array, nt = (idx ? idx.length : pos.count) / 3;
      for (let t = 0; t < nt; t++) {
        let x = 0, z = 0, y = 0;
        for (let k = 0; k < 3; k++) { const v = idx ? idx[t * 3 + k] : t * 3 + k; x += pos.getX(v) / 3; y += pos.getY(v) / 3; z += pos.getZ(v) / 3; }
        marks.push([x, z, y - pav(x, z), o.name]);
      }
    }
    return { ...out, marks, meshes: paint.map((o) => o.name) };
  }, { flags: [...F] });
  await browser.close();
  if (res.error) { console.log("7. " + res.error); failed++; }
  else {
    const group = (list, r) => {
      const g = [];
      for (const c of list) { const m = g.find((q) => q.i === c[0] && Math.hypot(q.x - c[1], q.z - c[2]) < r); if (m) { m.n++; if (Math.abs(c[3]) > Math.abs(m.v)) m.v = c[3]; } else g.push({ i: c[0], x: c[1], z: c[2], v: c[3], n: 1 }); }
      return g.sort((a, b) => b.n - a.n);
    };
    console.log(`   (${res.n} road samples read)`);
    report("7. Holes: no road surface drawn on the carriageway (FAIL)", group(res.hole, 10).filter((r) => r.n >= 3), true, (r) => `${nm(r.i)} ${r.n} m at ${at(r.x, r.z)}`);
    report("8. Buried road: terrain over the asphalt, z-fighting (FAIL)", group(res.buried, 10).filter((r) => r.n >= 3), true, (r) => `${nm(r.i)} ${r.n} samples, ${(r.v * 100).toFixed(1)} cm at ${at(r.x, r.z)}`);
    report("9. Floating road: asphalt over 35 cm above the ground (FAIL)", group(res.floating, 10), true, (r) => `${nm(r.i)} ${r.n} samples, up to ${r.v.toFixed(2)} m at ${at(r.x, r.z)}`);
    // a kink of the road surface itself (a seam, a step between ribbons, a deck end) fails; where the ground under the
    // road bends as sharply the road only follows it (the terrain fit: campus-geo.mjs roadTerms), and a drive
    // may really ramp up to a garage or a dock: those are shown
    const own = (c) => Math.abs(c[3] - c[4]) > 0.07, drive = (c) => P[c[0]].kind === "service";
    report("10. Kinks in the road surface a car would feel: the grade changes over 10 % within 1 m along a lane and the ground under it does not (FAIL)", group(res.bump.filter((c) => own(c) && !drive(c)), 6).filter((r) => r.n >= 2), true, (r) => `${nm(r.i)} ${r.n}x, ${(r.v * 100).toFixed(0)} % at ${at(r.x, r.z)}`);
    report("10a. Kinks that follow the ground, or a drive's ramp (shown; the ground is the terrain fit's)", group(res.bump.filter((c) => !own(c) || drive(c)), 6).filter((r) => r.n >= 2), false, (r) => `${nm(r.i)} ${r.n}x, ${(r.v * 100).toFixed(0)} % at ${at(r.x, r.z)}`);
    report("10b. Grades over 15 % (the terrain under the road; shown, not failed)", group(res.steep, 15), false, (r) => `${nm(r.i)} ${r.n}x, up to ${(r.v * 100).toFixed(0)} % at ${at(r.x, r.z)}`);
    // paint against the drawn pavement (data): street, service, crossing or parking area
    // (a bend, or two pieces of a street meeting end to end, is drawn mitred: the round joint inside the mitre counts too)
    const joints = new Map();
    P.forEach((p, i) => { if ((STREET(p) || p.kind === "service") && !(F[i] & 64)) p.pts.forEach((q, k) => { if (k && k < p.pts.length - 1 || nodes.get(nkey(q)).size > 1) { const h = Math.min(half(p, k, -1), half(p, k, 1)), key = Math.floor(q[0] / C) * 8192 + Math.floor(q[1] / C); (joints.get(key) || joints.set(key, []).get(key)).push([q[0], q[1], h]); } }); });
    const onJoint = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [jx, jz, h] of joints.get((Math.floor(x / C) + a) * 8192 + Math.floor(z / C) + b) || []) if (Math.hypot(x - jx, z - jz) < h + 0.05) return true; return false; };
    const onRoad = (x, z) => { for (const s of near(x, z)) { const r = onSeg(s, x, z); if (r.t >= -0.02 && r.t <= 1.02 && r.room > -0.05) return true; } return onJoint(x, z); };
    const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
    const lots = CAMPUS.areas.filter((a) => a.kind === "parking");
    const cross = [];
    P.forEach((p, i) => { if (p.kind === "footway" && F[i] & 2) for (let k = 1; k < p.pts.length; k++) cross.push([p.pts[k - 1], p.pts[k], p.width / 2]); });
    const onCross = (x, z) => cross.some(([a, b, h]) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < h + 0.1; });
    // (a stall line ends on the lot edge: 0.2 m of slack there)
    const ringD = (x, z, r) => { let m = Infinity; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return m; };
    const off = res.marks.filter(([x, z]) => !onRoad(x, z) && !onCross(x, z) && !lots.some((a) => inRing(x, z, a.poly) || ringD(x, z, a.poly) < 0.2));
    const og = [];
    for (const [x, z, , name] of off) { const m = og.find((q) => Math.hypot(q.x - x, q.z - z) < 8); if (m) m.n++; else og.push({ x, z, n: 1, name }); }
    og.sort((a, b) => b.n - a.n);
    console.log(`   (${res.marks.length} paint triangles in ${res.meshes.join(", ")})`);
    report("11. Paint off the road (FAIL)", og.filter((r) => r.n >= 2), true, (r) => `${r.name} ${r.n} triangles at ${at(r.x, r.z)}`);
  }
}
console.log(failed ? `FAIL: ${failed} finds` : "PASS");
process.exit(failed ? 1 : 0);
