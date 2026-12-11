// Where the built walls and roofs stand beyond their map footprints (porticos, wings, eaves), so trees keep clear of
// them. Reads the running game (dev server), writes trees-built.json, which trees-lib.mjs adds to the footprints.
//   node scripts/trees-built.mjs [http://localhost:4010/cwru]     then: node scripts/build-trees.mjs
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const BASE = process.argv[2] ?? "http://localhost:4010/cwru", HERE = dirname(fileURLToPath(import.meta.url));
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: false, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"] });
const p = await b.newPage({ viewport: { width: 900, height: 500 } });
// the game frees geometry after upload (geo-pack.ts): keep it for this run
await p.route(/\/_next\/static\/chunks\/.*\.js/, async (route) => {
  const r = await route.fetch(), body = await r.text();
  await route.fulfill({ response: r, body: body.replace(/this\.array = null;/g, "") });
});
await p.goto(`${BASE}?room=tr${Date.now() % 100000}&t=13&w=clear&offline=1&date=12-10`, { timeout: 180000 });
await p.waitForTimeout(3000);
await p.getByRole("button", { name: /play/i }).first().click({ timeout: 90000 });
await p.waitForFunction(() => !!window.__cwru && !!window.__cwru.player, null, { timeout: 180000 });
await p.waitForTimeout(15000);
const r = await p.evaluate(() => {
  const W = window.__cwru.world, trees = W.data.trees, C = 8, H = new Map(), roof = new Map(), seg = new Map();
  let tris = 0;
  trees.forEach((t, i) => { const k = Math.floor(t.x / C) + "," + Math.floor(t.z / C); (H.get(k) ?? H.set(k, []).get(k)).push(i); });
  let root = W.group;
  while (root.parent) root = root.parent;
  root.updateMatrixWorld(true);
  const groups = [];
  root.traverse((o) => { if (o.name === "buildings" || o.name === "landmarks") groups.push(o); });
  for (const g0 of groups) g0.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position?.count || o.name === "bld-signs") return;
    const pos = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : pos.count, m = o.matrixWorld.elements;
    const P = (j) => { j = ix ? ix.getX(j) : j; const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j); return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; };
    for (let k = 0; k < n; k += 3) {
      const A = P(k), B = P(k + 1), D = P(k + 2), xs = [A[0], B[0], D[0]], zs = [A[2], B[2], D[2]], ys = [A[1], B[1], D[1]];
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      if (!(x1 - x0 < 200 && z1 - z0 < 200)) continue;
      tris++;
      const det = (B[2] - D[2]) * (A[0] - D[0]) + (D[0] - B[0]) * (A[2] - D[2]), M = 9.5;
      const wall = Math.abs(det) < 0.02 * Math.hypot(x1 - x0, z1 - z0) && y1 - y0 > 1.2;
      for (let i = Math.floor((x0 - M) / C); i <= Math.floor((x1 + M) / C); i++) for (let j = Math.floor((z0 - M) / C); j <= Math.floor((z1 + M) / C); j++) for (const ti of H.get(i + "," + j) ?? []) {
        const t = trees[ti], g = W.heightAt(t.x, t.z);
        if (wall) {
          if (y1 - g < 4 || y0 - g > 5) continue;
          const key = [A, B, D].map((q) => [Math.round(q[0] * 10), Math.round(q[2] * 10)]);
          // the triangle's plan is a line: its two ends furthest apart
          let best = null, bd = 0;
          for (const [a, c] of [[0, 1], [1, 2], [0, 2]]) { const d = Math.hypot(key[a][0] - key[c][0], key[a][1] - key[c][1]); if (d > bd) { bd = d; best = [...key[a], ...key[c]]; } }
          if (bd < 5) continue;
          const [ax, az, bx, bz] = best.map((v) => v / 10), dx = bx - ax, dz = bz - az, f = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.z - az) * dz) / (dx * dx + dz * dz)));
          if (Math.hypot(t.x - ax - f * dx, t.z - az - f * dz) < t.r + 0.5) seg.set(best.join(), best);
        } else if (Math.abs(det) > 1e-6) {
          const u = ((B[2] - D[2]) * (t.x - D[0]) + (D[0] - B[0]) * (t.z - D[2])) / det, v = ((D[2] - A[2]) * (t.x - D[0]) + (A[0] - D[0]) * (t.z - D[2])) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const y = u * A[1] + v * B[1] + (1 - u - v) * D[1] - g;
          if (y > 1.5) roof.set(ti, [Math.round(t.x * 10), Math.round(t.z * 10)]);
        }
      }
    }
  });
  return { tris, groups: groups.length, seg: [...seg.values()], roof: [...roof.values()] };
});
await b.close();
console.log(`${r.groups} groups, ${r.tris} triangles; ${r.seg.length} wall lines near trees, ${r.roof.length} trees under a roof`);
if (r.tris < 200000) { console.error("too little geometry read; nothing written"); process.exit(1); }
// only what the footprints do not already say
const { CAMPUS, BUILT } = await import("./trees-lib.mjs");
const inside = (x, z, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], q = pts[j], ax = a.x ?? a[0], az = a.z ?? a[1], bx = q.x ?? q[0], bz = q.z ?? q[1]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; };
const near = (x, z) => CAMPUS.buildings.some((bl) => { const P = bl.footprint ?? bl.poly ?? bl.pts; return inside(x, z, P) || [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([a, c]) => inside(x + a, z + c, P)); });
const walls = r.seg.filter(([ax, az, bx, bz]) => [0, 0.25, 0.5, 0.75, 1].some((f) => !near((ax + (bx - ax) * f) / 10, (az + (bz - az) * f) / 10))).sort((a, c) => a[0] - c[0] || a[1] - c[1]);
// trees already moved off a wall no longer show it: keep what earlier runs found (delete the json to start over)
const both = (a, c) => [...new Map([...a, ...c].map((v) => [v.join(), v])).values()].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
writeFileSync(join(HERE, "trees-built.json"), JSON.stringify({ walls: both(BUILT.walls, walls), roof: both(BUILT.roof, r.roof) }));
console.log(`${walls.length} wall lines beyond the footprints written`);
