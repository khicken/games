// Watches every squirrel on every frame, at several places and in two seasons, and FAILS (exit code 1) on the glitches
// players have reported: hopping on the spot, twitching, sliding, spinning, sinking into the ground, floating, NaNs,
// standing in walls or on roads. Close-up screenshots go to shots/squirrels/ (look at them too).
// usage: node scripts/squirrel-probe.mjs [baseUrl] [secondsPerPlace=20]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3700/cwru";
const SECS = Number(process.argv[3] || 20);
const OUT = "shots/squirrels";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});

async function open(query) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}?${query}&room=sq${Math.random().toString(36).slice(2, 7)}&offline=1`);
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: /^play$/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 120000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const c = window.__cwru;
    window.__sq = null;
    c.life.group.traverse((o) => { if (!window.__sq && o.isInstancedMesh && o.count === 34) window.__sq = o; });
  });
  const go = (x, z, yaw) => page.evaluate(([x, z, yaw]) => { window.__cwru.player.teleport(x, z, yaw); window.__cwru.cam.snap(yaw, 0.25); }, [x, z, yaw]);

  // Record the squirrels' matrices every frame, then look for glitches.
  async function watch(label, secs) {
    const r = await page.evaluate(async (secs) => {
      const w = window.__cwru.world, body = window.__sq, N = body.count;
      const frames = [], times = [];
      const t0 = performance.now();
      await new Promise((done) => {
        const tick = () => {
          frames.push(body.instanceMatrix.array.slice(0, N * 16));
          times.push((performance.now() - t0) / 1000);
          if (performance.now() - t0 < secs * 1000) requestAnimationFrame(tick);
          else done();
        };
        requestAnimationFrame(tick);
      });
      const issues = {};
      const note = (k, s) => ((issues[k] ??= { n: 0, e: [] }).n++, issues[k].e.length < 3 && issues[k].e.push(s));
      // points on the animal (its own space): four paws, nose, rump
      const PTS = [[0.035, 0, 0.06], [-0.035, 0, 0.06], [0.03, 0.035, -0.07], [-0.03, 0.035, -0.07], [0, 0.16, -0.155], [0, 0.06, 0.12]];
      const floor = (x, z, y) => w.floorAt(x, z, y - 0.3, 0.06);
      const trunkNear = (x, z) => w.data.trees.some((t) => t.trunk && Math.hypot(t.x - x, t.z - z) < t.trunk.r * 1.6 + 0.9);
      let moved = 0, climbs = 0, worstSink = 0, worstTwitch = 0;
      for (let i = 0; i < N; i++) {
        const o = i * 16;
        // split this squirrel's track where it was respawned (a jump of more than 1.5 m)
        const runs = [[]];
        for (let f = 0; f < frames.length; f++) {
          const a = frames[f], p = [a[o + 12], a[o + 13], a[o + 14]];
          if (!p.every(Number.isFinite)) { note("NaN", `#${i}`); break; }
          const last = runs[runs.length - 1], q = last[last.length - 1];
          if (q && Math.hypot(p[0] - q.x, p[2] - q.z) > 1.5) {
            const P = window.__cwru.player.position;
            if (Math.hypot(q.x - P.x, q.z - P.z) < 60) note("teleport", `#${i} at ${q.x.toFixed(0)},${q.z.toFixed(0)}`);
            runs.push([]);
          }
          const s = Math.hypot(a[o], a[o + 1], a[o + 2]) || 1e-6;
          runs[runs.length - 1].push({ f, t: times[f], x: p[0], y: p[1], z: p[2], s, fx: -a[o + 8] / s, fy: -a[o + 9] / s, fz: -a[o + 10] / s, ux: a[o + 4] / s, uy: a[o + 5] / s, uz: a[o + 6] / s });
        }
        for (const R of runs) {
          if (R.length < 30) continue;
          let sunkT = 0, floatT = 0, flips = 0, ldx = 0, ldz = 0, climbed = false;
          let sinkMax = 0;
          for (let k = 1; k < R.length; k++) {
            const A = R[k - 1], B = R[k], dt = Math.max(1 / 75, B.t - A.t);
            const d = Math.hypot(B.x - A.x, B.z - A.z);
            moved += d;
            const turn = Math.acos(Math.min(1, A.fx * B.fx + A.fy * B.fy + A.fz * B.fz));
            if (turn / dt > 20) note("spin", `#${i} ${(turn / dt).toFixed(0)} rad/s`);
            if (d > 0.002) {
              if (ldx * (B.x - A.x) + ldz * (B.z - A.z) < 0) flips++;
              ldx = B.x - A.x;
              ldz = B.z - A.z;
            }
            // on the ground or a trunk?
            const g = floor(B.x, B.z, B.y + 0.1), up = B.y - g;
            const onTrunk = trunkNear(B.x, B.z) && (up > 0.12 || Math.abs(B.uy) < 0.75);
            if (onTrunk) climbed = true;
            if (B.s < 1 && B.s < 0.9) continue; // growing in
            // lowest point of the animal against the ground under that point
            let sink = 0;
            for (const [px, py, pz] of PTS) {
              const rx = B.uy * -B.fz - B.uz * -B.fy, ry = B.uz * -B.fx - B.ux * -B.fz, rz = B.ux * -B.fy - B.uy * -B.fx; // up x back = right
              const qx = B.x + (rx * px + B.ux * py - B.fx * pz) * B.s, qy = B.y + (ry * px + B.uy * py - B.fy * pz) * B.s, qz = B.z + (rz * px + B.uz * py - B.fz * pz) * B.s;
              sink = Math.max(sink, floor(qx, qz, B.y + 0.1) - qy);
            }
            if (sink > sinkMax) sinkMax = sink;
            if (sink > 0.05) sunkT += dt;
            if (up > 0.16 && up < 1.2 && !onTrunk) floatT += dt;
          }
          if (climbed) climbs++;
          const secs = R[R.length - 1].t - R[0].t;
          worstSink = Math.max(worstSink, sinkMax);
          if (sunkT > 0.35 || sinkMax > 0.14) note("sunk", `#${i} ${(sinkMax * 100).toFixed(0)} cm, ${sunkT.toFixed(1)} s`);
          if (floatT > 0.5) note("floating", `#${i} ${floatT.toFixed(1)} s`);
          if (flips > R.length * 0.12) note("jitter", `#${i} reversed ${flips}x in ${R.length} frames`);
          // twitch: bouncing or rocking while getting nowhere, in any 2-second stretch
          for (let k = 0; k + 5 < R.length; ) {
            let e = k;
            while (e < R.length - 1 && R[e].t - R[k].t < 2) e++;
            const seg = R.slice(k, e + 1);
            k = e;
            if (seg[seg.length - 1].t - seg[0].t < 1.8) break;
            let ext = 0, ups = 0, dir = 0, travel = 0, turn = 0;
            for (let q = 1; q < seg.length; q++) {
              ext = Math.max(ext, Math.hypot(seg[q].x - seg[0].x, seg[q].z - seg[0].z));
              const dy = seg[q].y - seg[q - 1].y;
              travel += Math.abs(dy);
              if (Math.abs(dy) > 0.002 && Math.sign(dy) !== dir) { ups++; dir = Math.sign(dy); }
              turn += Math.acos(Math.min(1, seg[q].fx * seg[q - 1].fx + seg[q].fy * seg[q - 1].fy + seg[q].fz * seg[q - 1].fz));
            }
            worstTwitch = Math.max(worstTwitch, ext < 0.25 ? travel : 0);
            if (ext < 0.25 && ups >= 8 && travel > 0.2) note("hopping on the spot", `#${i} ${ups} bounces in 2 s at ${seg[0].x.toFixed(0)},${seg[0].z.toFixed(0)}`);
            if (ext < 0.25 && turn > 8) note("twitching", `#${i} turned ${turn.toFixed(1)} rad in 2 s on the spot`);
          }
          const E = R[R.length - 1], surf = w.surfaceAt(E.x, E.z);
          if (surf === "road" || surf === "water") note("on " + surf, `#${i} at ${E.x.toFixed(0)},${E.z.toFixed(0)}`);
          const v = window.__cwru.player.position.clone().set(E.x, E.y + 0.1, E.z);
          if (!climbed && w.collide(v, 0.02, 0.2) && !trunkNear(E.x, E.z)) note("inside something", `#${i} at ${E.x.toFixed(0)},${E.z.toFixed(0)}`);
          void secs;
        }
      }
      return { frames: frames.length, moved: Math.round(moved), climbs, worstSink: +worstSink.toFixed(3), worstTwitch: +worstTwitch.toFixed(3), issues };
    }, secs);
    const bad = Object.keys(r.issues);
    if (bad.length) failed++;
    console.log(`${bad.length ? "FAIL" : "PASS"}  ${label}  ${(r.frames / secs).toFixed(0)} fps, ${r.moved} m run, ${r.climbs} climbs, lowest paw ${(r.worstSink * 100).toFixed(1)} cm under`);
    for (const k of bad) console.log(`      ${k}: ${r.issues[k].n}  ${r.issues[k].e.join(" | ")}`);
    return r;
  }

  // Film the nearest squirrel from a meter away: n frames, gap ms apart. The player stays where it is.
  async function film(name, n = 4, gap = 180) {
    const ok = await page.evaluate(() => {
      const c = window.__cwru, a = window.__sq.instanceMatrix.array, P = c.player.position;
      let best = -1, bd = 60;
      for (let i = 0; i < 34; i++) {
        const x = a[i * 16 + 12], z = a[i * 16 + 14], d = Math.hypot(x - P.x, z - P.z);
        if (d < bd && d > 1) { bd = d; best = i; }
      }
      if (best < 0) return false;
      window.__camUpdate ??= c.cam.update;
      let ang = null;
      c.cam.update = () => {
        const b = window.__sq.instanceMatrix.array, o = best * 16, x = b[o + 12], y = b[o + 13], z = b[o + 14];
        ang ??= Math.atan2(b[o + 8], b[o + 10]) + 1.1; // from its side
        const cam = c.render.camera;
        cam.position.set(x + Math.sin(ang) * 1.15, y + 0.4, z + Math.cos(ang) * 1.15);
        cam.lookAt(x, y + 0.12, z);
      };
      return true;
    });
    if (!ok) return;
    await sleep(400);
    for (let k = 0; k < n; k++) {
      await page.screenshot({ path: `${OUT}/${name}-${k}.png`, clip: { x: 340, y: 160, width: 600, height: 400 } });
      await sleep(gap);
    }
    await page.evaluate(() => { window.__cwru.cam.update = window.__camUpdate; });
  }
  return { page, errors, go, watch, film, close: () => ctx.close() };
}

const PLACES = [
  ["Case Quad", 0, -10],
  ["Elephant Stairs slope", -115, -90],
  ["Mather Quad", 34, -534],
  ["Wade Lagoon", -249, -232],
];
for (const [season, q] of [["fall", "t=13&w=clear&season=fall"], ["winter", "t=13&w=snow&season=winter"]]) {
  const g = await open(q);
  for (const [name, x, z] of PLACES) {
    await g.go(x, z, 0);
    await sleep(2500);
    await g.watch(`${name}, ${season}, standing still`, SECS);
    await g.film(`${season}-${name.replace(/\W+/g, "-").toLowerCase()}`);
    if (name === "Case Quad") {
      await g.go(x, z, 0.6);
      await sleep(1000);
      await g.page.keyboard.down("Shift");
      await g.page.keyboard.down("w");
      const w = g.watch(`${name}, ${season}, running through`, 6);
      for (let k = 0; k < 5; k++) { await sleep(1000); await g.page.evaluate((k) => window.__cwru.cam.snap(k * 1.3, 0.25), k); }
      await w;
      await g.page.keyboard.up("w");
      await g.page.keyboard.up("Shift");
      await g.watch(`${name}, ${season}, after the run (coming back down)`, SECS);
    }
  }
  if (g.errors.length) { failed++; console.log("FAIL  page errors", g.errors.slice(0, 3)); }
  await g.close();
}
await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
