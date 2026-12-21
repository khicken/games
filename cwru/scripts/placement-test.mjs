// Placement audit: is anything that stands up (walls, porticos, plinths, signs, lamps, cars) drawn on a street, a
// sidewalk or a path; do stairs meet the walks at both ends; are buildings the right size and distance apart.
//   node scripts/placement-test.mjs                     data only (a few seconds): footprints against pavement
//   node scripts/placement-test.mjs http://localhost:3000/cwru   also loads the game and reads what is really drawn
// Fails (exit 1) when something reaches more than TOL meters into pavement. Options: --all lists every find.
const TOL = 0.15, LOW = 0.45;
const { CAMPUS, CAMPUS_EXTRA } = await import("../src/game/data/campus.ts");
const URL_ = process.argv.find((a) => a.startsWith("http")), ALL = process.argv.includes("--all");
let failed = 0;

// ---------------------------------------------------------------------------------------------
// Pavement as laid: every path ribbon with its half-widths. Runs in node and in the page.
function pavement(data, flags) {
  const C = 8, grid = new Map();
  const add = (s, pad) => {
    for (let i = Math.floor((Math.min(s.ax, s.bx) - pad) / C); i <= Math.floor((Math.max(s.ax, s.bx) + pad) / C); i++)
      for (let j = Math.floor((Math.min(s.az, s.bz) - pad) / C); j <= Math.floor((Math.max(s.az, s.bz) + pad) / C); j++) { const k = i * 8192 + j, l = grid.get(k); l ? l.push(s) : grid.set(k, [s]); }
  };
  data.paths.forEach((p, i) => {
    const f = flags[i] || 0;
    if (p.kind === "rail" || p.kind === "steps" || f & (4 | 32 | 64)) return; // bridges, covered walks and skywalks may pass through
    const h = p.width / 2, w = p.sides;
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k];
      add({ ax, az, bx, bz, p, i, l0: w ? w[k * 2 - 2] : h, r0: w ? w[k * 2 - 1] : h, l1: w ? w[k * 2] : h, r1: w ? w[k * 2 + 1] : h }, h + 1);
    }
  });
  /** How far inside the pavement a point is (m from its edge), and which path; null when off it. */
  return (x, z) => {
    let best = null;
    for (const s of grid.get(Math.floor(x / C) * 8192 + Math.floor(z / C)) || []) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz);
      if (L < 1e-6) continue;
      const t = ((x - s.ax) * dx + (z - s.az) * dz) / L / L;
      if (t < 0 || t > 1) continue;
      const o = (-(x - s.ax) * dz + (z - s.az) * dx) / L; // + = right
      const room = o >= 0 ? s.r0 + (s.r1 - s.r0) * t - o : s.l0 + (s.l1 - s.l0) * t + o;
      if (room > 0 && (!best || room > best.d)) best = { d: room, p: s.p };
    }
    return best;
  };
}
const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const wallDist = (x, z, b) => { let m = Infinity; for (const r of [b.poly, ...(b.holes || [])]) for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length], dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return m; };
const label = (p) => `${p.kind === "major" || p.kind === "road" ? "street" : p.kind}${p.name ? " " + p.name : ""}`;
const pave = pavement(CAMPUS, CAMPUS_EXTRA.pathFlags);

// ---------------------------------------------------------------------------------------------
console.log("1. Footprints (walls in campus.ts) against pavement");
{
  const rows = [];
  for (const b of CAMPUS.buildings) {
    if (b.minHeight >= 2.5) continue;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of b.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    let n = 0, worst = 0, at = null, on = null;
    for (let x = x0; x < x1; x += 0.25) for (let z = z0; z < z1; z += 0.25) {
      const h = pave(x, z);
      if (!h || h.d <= 0.05 || !inRing(x, z, b.poly) || (b.holes || []).some((r) => inRing(x, z, r))) continue;
      n++;
      const d = Math.min(h.d, wallDist(x, z, b)); // how far the two really overlap
      if (d > worst) (worst = d), (at = [x, z]), (on = h.p);
    }
    if (n) rows.push([worst, n / 16, b, at, on]);
  }
  rows.sort((a, b) => b[1] - a[1]);
  const bad = rows.filter((r) => r[0] > TOL);
  for (const [d, m2, b, at, on] of bad.slice(0, ALL ? 999 : 25)) console.log(`  ${(b.name || b.id).slice(0, 44).padEnd(44)} ${m2.toFixed(1).padStart(7)} m2  ${d.toFixed(2)} m deep  at ${at.map(Math.round)}  on ${label(on)}`);
  console.log(`  ${bad.length} buildings overlap pavement by more than ${TOL} m, ${bad.reduce((s, r) => s + r[1], 0).toFixed(0)} m2 in all`);
  failed += bad.length;
}

// ---------------------------------------------------------------------------------------------
console.log("2. Size, position and distances against the county's 2023 building outlines (placement-ref.json)");
{
  const { existsSync, readFileSync, writeFileSync } = await import("node:fs");
  const file = new URL("./placement-ref.json", import.meta.url), raw = new URL("./.cache/cuyahoga-2023-footprints.geojson", import.meta.url);
  const area = (r) => { let a = 0, x = 0, z = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; z += (p[1] + q[1]) * c; }); return { a: Math.abs(a / 2), c: [x / (3 * a), z / (3 * a)] }; };
  if (process.argv.includes("--ref") && existsSync(raw)) {
    const out = {}, rings = JSON.parse(readFileSync(raw, "utf8")).features.flatMap((g) => (g.geometry?.type === "MultiPolygon" ? g.geometry.coordinates : g.geometry ? [g.geometry.coordinates] : [])).map((p) => p[0].slice(0, -1).map(([lon, lat]) => [(lon + 81.60813) * 83490.97, (41.50402 - lat) * 111063.63]));
    for (const b of CAMPUS.buildings) {
      if (!b.name || b.id.startsWith("c")) continue;
      const mine = area(b.poly), hit = rings.map(area).filter((r) => Math.hypot(r.c[0] - mine.c[0], r.c[1] - mine.c[1]) < 12 && r.a / mine.a > 0.6 && r.a / mine.a < 1.7).sort((p, q) => Math.abs(p.a - mine.a) - Math.abs(q.a - mine.a))[0];
      if (hit) out[b.id] = [b.name, Math.round(hit.a), Math.round(hit.c[0] * 10) / 10, Math.round(hit.c[1] * 10) / 10];
    }
    writeFileSync(file, "{\n" + Object.entries(out).map(([k, v]) => JSON.stringify(k) + ":" + JSON.stringify(v)).join(",\n") + "\n}\n");
  }
  const ref = JSON.parse(readFileSync(file, "utf8")), rows = [], at = {};
  for (const b of CAMPUS.buildings) if (ref[b.id]) { const m = area(b.poly), r = ref[b.id]; at[r[0]] = [m.c, [r[2], r[3]]]; rows.push([Math.hypot(m.c[0] - r[2], m.c[1] - r[3]), Math.sqrt(m.a / r[1]), r[0]]); }
  const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
  console.log(`  ${rows.length} buildings: median centre offset ${med(rows.map((r) => r[0])).toFixed(2)} m, median length scale ${med(rows.map((r) => r[1])).toFixed(3)}; over 4 m or 8% off:`);
  for (const [d, k, n] of rows.filter((r) => r[0] > 4 || Math.abs(r[1] - 1) > 0.08).sort((a, b) => b[0] - a[0]).slice(0, ALL ? 99 : 8)) console.log(`    ${n.slice(0, 44).padEnd(44)} centre ${d.toFixed(1)} m, scale ${k.toFixed(2)}`);
  const PAIRS = [["Severance Music Center", "Kelvin Smith Library"], ["Adelbert Hall", "Amasa Stone Chapel"], ["Kelvin Smith Library", "Tinkham Veale University Center"], ["Tinkham Veale University Center", "Cleveland Museum of Art"], ["Adelbert Hall", "Thwing Center"], ["Thwing Center", "Peter B. Lewis Building"], ["Eldred Hall", "Strosacker Auditorium"], ["Olin Building", "Glennan Building"], ["Allen Memorial Medical Library", "Severance Music Center"], ["Leutner Commons", "Wade Commons"], ["Guilford House", "Harkness Chapel"], ["Fribley Commons", "Adelbert Hall"]];
  for (const [a, b] of PAIRS) if (at[a] && at[b]) { const d = (i) => Math.hypot(at[a][i][0] - at[b][i][0], at[a][i][1] - at[b][i][1]); const e = Math.abs(d(0) - d(1)); console.log(`    ${(a + " to " + b).padEnd(66)} game ${d(0).toFixed(0)} m, real ${d(1).toFixed(0)} m${e > 4 ? "  <-- off" : ""}`); if (e > 4) failed++; }
}

// ---------------------------------------------------------------------------------------------
// ---------------------------------------------------------------------------------------------
console.log("3. The walk network: gaps, pinches and dead ends (walk-network.mjs)");
{
  const { walkNetwork } = await import("./walk-network.mjs"), { walkSurface } = await import("../src/game/data/walks.ts"), { DOORS } = await import("../src/game/data/doors.ts");
  const net = walkNetwork(CAMPUS, CAMPUS_EXTRA.pathFlags, Object.values(DOORS).flat(), walkSurface());
  // Walks that really end there: [x, z, why]. All compared with the county's Fall 2026 aerial.
  const REAL = [
    [-129, -153, "Euclid's median: the crossing's two halves meet on it"], [-525, -834, "Rockefeller Park trail ends in the woods"],
    [-169, -792, "Botanical Garden bed"], [898, -37, "foot of a 3 m wall (lidar 35.9 to 39.1 m in 1.3 m), the walk above behind it; no flight mapped"], [-185, -819, "garden ring, ends at the fountain bed"], [-232, -877, "garden"], [-278, -932, "garden"], [-410, -777, "garden"],
    [305, -721, "stops at the hedge behind the lot"], [540, -1325, "lawn between it and the street"], [-628, -991, "lawn between two yards"],
    [591, 365, "the tennis courts' gate"], [234, 336, "service yard"], [269, 260, "service yard by the tracks"], [202, -1023, "spur to the dining hall's side door"],
    [401, -946, "the Village's bench court"], [-317, -616, "under the building's bridge"], [-363, -275, "woods over the lagoon"], [-117, -313, "Severance's loading dock"],
    [-9, -1193, "house garden"], [453, -339, "the lot's edge, not mapped"], [-257, 806, "stub street at the tracks"], [270, 430, "the rapid station's fence"],
    [270, -771, "back lot"], [-628, 248, "plaza of the clinic garage"], [-663, 473, "gate in a fence"], [960, -109, "drive ramp, not mapped"], [57, 579, "back yard"],
    [-655, 110, "clinic plaza, not mapped"], [-674, -1074, "school yard"], [-685, -1109, "school yard"], [-687, -1143, "garage forecourt, not mapped"], [-181, -1071, "yard gate"],
    [490, 208, "squeezed between a wall and the planting strip"], [481, 221, "the same strip"], [271, -143, "squeezed past the tower's corner"], [-225, 732, "squeezed past a wall"],
    [31, -637, "tail of the walk beside its way round Peter B. Lewis's flare"], [445, 265, "tail beside its way round Noyes Commons' steps"], [-55, -98, "stops at Amasa's east steps"],
    [28, -633, "its other tail"], [-381, -303, "tails beside the way round the fountain"], [956, -357, "tails beside the way round a stoop"], [311, -949, "goes on under a roof"], [305, -368, "goes on under a roof"],
    [650, -23, "house corner on the sidewalk"], [749, -369, "house on the sidewalk"], [-488, -760, "squeezed past a wall"], [878, -847, "0.9 m past a house corner on E 123rd (the drawn kerb is ~1 m out there, aerial)"],
  ];
  const ok = (g) => REAL.some(([x, z]) => Math.hypot(g.x - x, g.z - z) < 3);
  const rows = [...net.gaps.map((g) => [g, `${g.d.toFixed(1)} m short of a ${g.to}`]), ...net.dead.map((g) => [g, "goes nowhere"]), ...net.pinched.map((g) => [g, `${g.w.toFixed(1)} m wide`]), ...net.notches.map((g) => [g, "notch at a joint"])].filter(([g]) => !ok(g));
  for (const [g, why] of rows.slice(0, ALL ? 999 : 20)) console.log(`  ${g.cross ? "crossing" : "walk"} ${g.name || ""} at ${Math.round(g.x)},${Math.round(g.z)}: ${why}`);
  console.log(`  ${rows.length} breaks in ${net.ends} walk ends (${REAL.length} known real ends)`);
  failed += rows.length;
}

if (URL_) {
  const { chromium } = await import("playwright-core");
  const exe = "C:/Program Files/Google/Chrome/Application/chrome.exe";
  const { existsSync } = await import("node:fs");
  const browser = await chromium.launch({ executablePath: existsSync(exe) ? exe : undefined, headless: false, args: ["--enable-gpu", "--ignore-gpu-blocklist", process.platform === "win32" ? "--use-angle=d3d11" : "--use-angle=metal", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"] });
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  await page.addInitScript(() => (window.__cwruKeepGeo = true)); // geo-pack.ts: leave vertex data readable
  await page.goto(`${URL_}?room=place-${Math.random().toString(36).slice(2, 7)}&t=12&w=clear`);
  await page.waitForTimeout(2000);
  await page.locator("input").first().fill("Place").catch(() => {});
  await page.getByRole("button", { name: /play|walk|start|enter/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 240000 });
  await page.waitForTimeout(5000);

  const doors = Object.values((await import("../src/game/data/doors.ts")).DOORS).flat();
  const { readFileSync, writeFileSync } = await import("node:fs");
  console.log("4. Everything drawn 0.3-2 m above the ground, against pavement");
  const hits = await page.evaluate(({ src, flags }) => {
    const C = window.__cwru, data = C.world.data, pave = eval("(" + src + ")")(data, flags);
    const SKIP = /ground|path|grass|tree|leaf|leaves|sky|cloud|water|rain|snow|stairs|rail|bridge|life|squirrel|label|player|remote|street-symbols|crowd|people|npc|flag|far|lamp-map|glow|beam|marker|bikes|scooter|shuttle|sun|star|bird|dust|interior|room/i;
    const out = new Map();
    let tris = 0;
    const meshes = [];
    C.render.scene.traverse((o) => {
      if (!o.isMesh || !o.geometry?.getAttribute("position")?.array) return;
      let chain = o.name || "";
      for (let p = o.parent; p; p = p.parent) { if (!p.visible && p.parent) return; chain = (p.name || "") + "/" + chain; }
      if (SKIP.test(chain)) return;
      meshes.push([o, chain]);
    });
    const g0 = new Map();
    const ground = (x, z) => { const k = Math.round(x / 2) * 8192 + Math.round(z / 2); let v = g0.get(k); if (v === undefined) g0.set(k, (v = C.world.heightAt(x, z))); return v; };
    const V = C.player.pos?.clone?.() || null;
    for (const [o, chain] of meshes) {
      const pos = o.geometry.getAttribute("position"), idx = o.geometry.index?.array, nt = (idx ? idx.length : pos.count) / 3;
      const mats = [];
      o.updateWorldMatrix(true, false);
      if (o.isInstancedMesh) { for (let k = 0; k < o.count; k++) { const m = o.matrixWorld.clone(); const im = m.clone(); o.getMatrixAt(k, im); mats.push(m.multiply(im).elements); } } else mats.push(o.matrixWorld.elements);
      for (const e of mats) for (let t = 0; t < nt; t++) {
        const P = [];
        for (let k = 0; k < 3; k++) { const v = idx ? idx[t * 3 + k] : t * 3 + k, x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v); P.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); }
        const gy = ground(P[0], P[2]), y0 = Math.min(P[1], P[4], P[7]), y1 = Math.max(P[1], P[4], P[7]);
        if (y0 > gy + 4 || y1 < gy - 2) continue;
        tris++;
        const L1 = Math.hypot(P[3] - P[0], P[4] - P[1], P[5] - P[2]), L2 = Math.hypot(P[6] - P[0], P[7] - P[1], P[8] - P[2]), L3 = Math.hypot(P[6] - P[3], P[7] - P[4], P[8] - P[5]);
        if (Math.max(L1, L2, L3) > 400) continue;
        const n = Math.min(200, Math.max(1, Math.ceil(Math.max(L1, L2, L3) / 0.3)));
        for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) {
          const u = a / n, v = b / n, w = 1 - u - v;
          const y = P[1] * w + P[4] * u + P[7] * v;
          if (y > gy + 4 || y < gy - 2) continue;
          const x = P[0] * w + P[3] * u + P[6] * v, z = P[2] * w + P[5] * u + P[8] * v;
          const h = pave(x, z);
          if (!h || h.d < 0.15) continue;
          const up = y - C.world.heightAt(x, z);
          if (up < 0.3 || up > 2) continue;
          const ck = Math.round(x * 4) * 65536 + Math.round(z * 4), c = out.get(ck);
          if (!c) out.set(ck, [x, z, h.d, up, chain, h.p.kind, h.p.name || ""]);
          else { if (up > c[3]) (c[3] = up), (c[4] = chain); }
        }
      }
    }
    return { tris, meshes: meshes.length, cells: [...out.values()] };
  }, { src: pavement.toString(), flags: [...CAMPUS_EXTRA.pathFlags] });
  // what hugs a wall (base course, frames, the wall at the end of a drive) counts as far as it reaches beyond the
  // wall line, the same way section 1 counts footprints
  const bb = CAMPUS.buildings.filter((b) => !(b.minHeight >= 2.5)).map((b) => [b, Math.min(...b.poly.map((q) => q[0])) - 1, Math.max(...b.poly.map((q) => q[0])) + 1, Math.min(...b.poly.map((q) => q[1])) - 1, Math.max(...b.poly.map((q) => q[1])) + 1]);
  hits.cells = hits.cells.filter((c) => !bb.some(([b, x0, x1, z0, z1]) => c[0] > x0 && c[0] < x1 && c[1] > z0 && c[1] < z1 && ((inRing(c[0], c[1], b.poly) && !(b.holes || []).some((r) => inRing(c[0], c[1], r))) || wallDist(c[0], c[1], b) <= TOL)));
  // group cells within 2.5 m of each other, whatever drew them
  const groups = [];
  for (const c of hits.cells) {
    const mine = groups.filter((q) => q.cells.some((k) => Math.hypot(k[0] - c[0], k[1] - c[1]) < 2.5));
    const g = mine[0] || { cells: [] };
    if (!mine.length) groups.push(g);
    for (const o of mine.slice(1)) { g.cells.push(...o.cells); groups.splice(groups.indexOf(o), 1); }
    g.cells.push(c);
  }
  const meshes = (g) => { const n = {}; for (const c of g.cells) { const k = c[4].split("/").filter(Boolean).at(-1); n[k] = (n[k] || 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 3).map((e) => e[0].replace("bld-", "")).join("+"); };
  // Really on the pavement in life: [x, z, radius, why]
  const ALLOW = [[-104, -178, 24, "HealthLine station"], [357, -671, 24, "HealthLine station"], [-67, -433, 4, "Tinkham Veale arcade posts"], [-83, -489, 4, "Tinkham Veale arcade posts"], [150, 435, 30, "Cedar-University bus shelter roof"],
    [-493, -135, 2.5, "The Artisan: the drive runs right up to this door's frame"], [1005, 258, 2.5, "The Ascent: the drive runs right up to this door's frame"],
    [414.7, -42.3, 3, "Robbins' terrace: the walk mapped on it lies under the deck at the old ground and meets the top of the steps"], [409.4, -31.6, 2.5, "Robbins' terrace steps: their foot and cheeks at the start of the walk to Circle Drive"]];
  // a parking gate's arm is meant to lie across its drive: the surveyed gates in details-mapped.ts
  const gates = [...readFileSync(new URL("../src/game/details-mapped.ts", import.meta.url), "utf8").match(/const GATES[^=]*= (\[.*\]);/)[1].matchAll(/\[(-?[\d.]+), (-?[\d.]+)\]/g)].map((m) => [+m[1], +m[2], 5, "parking gate"]);
  const gateArm = (r) => /^service/.test(r.on) && r.mesh.includes("details") && gates.some(([x, z, q]) => Math.hypot(r.x - x, r.z - z) < q);
  const nearB = (x, z) => { let n = "", d = 8; for (const b of CAMPUS.buildings) for (let i = 0; i < b.poly.length; i++) { const a = b.poly[i], c = b.poly[(i + 1) % b.poly.length], dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), q = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (q < d) (d = q), (n = `${b.name || b.id} (${q.toFixed(1)} m from its wall)`); } return n; };
  const rows = groups.map((g) => { const w = g.cells.reduce((a, c) => (c[2] > a[2] ? c : a)); return { m2: g.cells.length / 16, d: w[2], x: w[0], z: w[1], up: Math.max(...g.cells.map((c) => c[3])), mesh: meshes(g), cells: g.cells, built: g.cells.filter((c) => c[4].includes("buildings/")).length > g.cells.length * 0.7, on: `${w[5]} ${w[6]}`, near: nearB(w[0], w[1]) }; }).sort((a, b) => b.m2 - a.m2);
  // at a real door (data/doors.ts) the walk runs up to the steps, frame or canopy posts: shown, not failed
  const atDoor = (r) => !/^(street|service|major|road)/.test(r.on) && r.m2 < 8 && doors.some(([x, z, , w]) => Math.hypot(r.x - x, r.z - z) < w / 2 + 3.5);
  const bad = rows.filter((r) => r.m2 >= 0.12 && r.d > TOL && !ALLOW.some(([x, z, q]) => Math.hypot(r.x - x, r.z - z) < q) && !atDoor(r) && !gateArm(r));
  for (const r of ALL ? bad : bad.slice(0, 40)) console.log(`  ${r.mesh.slice(0, 30).padEnd(30)} ${r.m2.toFixed(1).padStart(6)} m2 ${r.d.toFixed(2)} m deep ${r.up.toFixed(1)} m tall at ${Math.round(r.x)},${Math.round(r.z)} on ${r.on} ${r.near ? "| " + r.near : ""}`);
  console.log(`  ${bad.length} things stand on pavement, ${bad.reduce((s, r) => s + r.m2, 0).toFixed(0)} m2 (${hits.meshes} meshes, ${hits.tris} triangles read)`);
  console.log("5. Outdoor stairs: both ends against the walk they meet");
  const flights = await page.evaluate(({ src, flags }) => {
    const C = window.__cwru, W = C.world, data = W.data, pave = eval("(" + src + ")")(data, flags);
    const inR = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
    const out = [], under = eval("(" + src + ")")(data, flags.map((f) => (f & (4 | 32 | 64) ? 0 : 4))); // a stair may meet a covered walk, a bridge or a skywalk too
    data.paths.forEach((p) => {
      if (p.kind !== "steps") return;
      const h0 = W.heightAt(...p.pts[0]), h1 = W.heightAt(...p.pts.at(-1));
      for (const end of [0, 1]) {
        const e = end ? p.pts.at(-1) : p.pts[0], b = end ? p.pts.at(-2) : p.pts[1], l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, ux = (e[0] - b[0]) / l, uz = (e[1] - b[1]) / l, hw = p.width / 2;
        const H = (s, o) => W.heightAt(e[0] + ux * s - uz * o * hw, e[1] + uz * s + ux * o * hw);
        let lip = 0;
        for (const o of [-0.5, 0, 0.5]) for (const s of [0, 0.2, 0.4, 0.6, 0.8, 1]) { const j = Math.abs(H(s + 0.04, o) - H(s - 0.04, o)); lip = Math.max(lip, s ? j : j - 0.2); } // at the end itself one riser may stand
        const on = (x, z) => pave(x, z) || under(x, z) || data.areas.some((a) => (a.kind === "plaza" || a.kind === "parking") && inR(x, z, a.poly)) || data.buildings.some((q) => inR(x, z, q.poly)) || data.paths.some((q) => q !== p && q.kind === "steps" && q.pts.some((t) => Math.hypot(t[0] - x, t[1] - z) < 1.2));
        let gap = 0;
        if (!on(e[0] + ux * 0.5, e[1] + uz * 0.5)) { gap = 9; for (let r = 0.5; r < 9 && gap === 9; r += 0.25) for (let a = 0; a < 16; a++) if (on(e[0] + ux * 0.5 + Math.cos((a * Math.PI) / 8) * r, e[1] + uz * 0.5 + Math.sin((a * Math.PI) / 8) * r)) { gap = r; break; } }
        out.push([p.name || "steps", e[0], e[1], lip, gap, Math.abs(h1 - h0), end]);
      }
    });
    return out;
  }, { src: pavement.toString(), flags: [...CAMPUS_EXTRA.pathFlags] });
  // over 5 cm between two points 8 cm apart is a lip (a 1:4 ramp gives 2 cm); a gap over 1 m is grass between stair and walk (the pad covers 1 m)
  // Stair ends that really are like this: [x, z, why]
  const STAIR_OK = [
    [401, -178, "climbs to the lawn behind the building; the 2024 and spring 2026 aerials show no walk up there"],
    [-550, -221, "ends on the house's own porch steps, with lawn past them (spring 2026 aerial)"],
    [-617, -349, "two flights meet end to end: the rise there is the next flight's first riser"],
    [389, -261, "two flights meet end to end: the rise there is the next flight's first riser"],
    [461, 417, "ends on Alumni House's own porch"],
    [565, 131, "ends on the house's back patio (paved in the spring 2026 aerial, not mapped)"],
  ];
  const badS = flights.filter((r) => !STAIR_OK.some(([x, z]) => Math.hypot(r[1] - x, r[2] - z) < 1.5)).filter((r) => r[3] > 0.05 || (r[4] > 1 && r[5] > 0.1)).sort((a, b) => b[3] + b[4] - a[3] - a[4]);
  for (const r of badS.slice(0, ALL ? 999 : 20)) console.log(`  ${r[0].slice(0, 30).padEnd(30)} at ${Math.round(r[1])},${Math.round(r[2])}  lip ${(r[3] * 100).toFixed(0)} cm  gap to paving ${r[4].toFixed(1)} m  (flight rises ${r[5].toFixed(1)} m)`);
  console.log(`  ${badS.length} of ${flights.length} stair ends do not meet their walk cleanly`);
  failed += badS.length;
  console.log("6. Steps of over 5 cm along a walk (on top of a 1:3 slope)");
  const steps = await page.evaluate((flags) => {
    const W = window.__cwru.world, data = W.data, out = [];
    const flight = data.paths.filter((p) => p.kind === "steps" || p.kind === "rail");
    const near = (x, z) => flight.some((p) => p.pts.some((b, i) => { if (!i) return false; const a = p.pts[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < p.width / 2 + 1; }));
    data.paths.forEach((p, i) => {
      if (!["footway", "path", "cycleway"].includes(p.kind) || flags[i] & (4 | 32 | 64)) return;
      let worst = null;
      for (let k = 1; k < p.pts.length; k++) {
        const a = p.pts[k - 1], b = p.pts[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 0.2) continue;
        for (let s = 0.1; s < l - 0.1; s += 0.16) {
          const at = (d) => W.heightAt(a[0] + ((b[0] - a[0]) * (s + d)) / l, a[1] + ((b[1] - a[1]) * (s + d)) / l), j = Math.abs(at(0.08) - at(-0.08));
          if (j > 0.05 + 0.16 * 0.33 && (!worst || j > worst[3])) { const x = a[0] + ((b[0] - a[0]) * s) / l, z = a[1] + ((b[1] - a[1]) * s) / l; if (!near(x, z)) worst = [p.name || "walk", x, z, j]; }
        }
      }
      if (worst) out.push(worst);
    });
    return out;
  }, [...CAMPUS_EXTRA.pathFlags]);
  // Walks that really pass a wall here: [x, z, why]. A rail bridge's abutment stands beside the walk: the grid node on
  // it carries the rail bed up to the deck (the track walk needs it there) and the walk's triangle takes the face.
  const WALK_OK = [
    [614, -506, "walk under the Lake Erie District bridge, 2.4 m from its north abutment"],
    [594, -506, "the same walk under the Cleveland Short Line bridges, 2.8 m from the west track's abutment"],
    [636, -951, "walk under the RTA Red Line bridge, 3 m from its abutment"],
  ];
  for (let k = steps.length - 1; k >= 0; k--) { const ok = WALK_OK.find(([x, z]) => Math.hypot(steps[k][1] - x, steps[k][2] - z) < 2.5); if (ok) { console.log(`  (${steps[k][1].toFixed(0)},${steps[k][2].toFixed(0)}: ${(steps[k][3] * 100).toFixed(0)} cm, shown, not failed: ${ok[2]})`); steps.splice(k, 1); } }
  for (const r of steps.sort((a, b) => b[3] - a[3]).slice(0, ALL ? 999 : 20)) console.log(`  ${r[0]} at ${r[1].toFixed(0)},${r[2].toFixed(0)}: ${(r[3] * 100).toFixed(0)} cm`);
  console.log(`  ${steps.length} walks with a step`);
  failed += steps.length;
  if (process.argv.includes("--learn")) {
    // terraces, porches and plinths that a model really builds beyond its footprint: walks stop at them (campus-pavement.mjs)
    const file = new URL("./campus-solids.json", import.meta.url), old = process.argv.includes("--fresh") ? [] : JSON.parse(readFileSync(file, "utf8"));
    const hull = (pts) => { const P = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (Q) => { const h = []; for (const p of Q) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); }; return [...half(P), ...half(P.reverse())]; };
    for (const r of bad) if (r.m2 >= 0.12 && /^(footway|cycleway|service)/.test(r.on) && r.built && r.near) old.push({ at: r.near.replace(/ \(.*/, ""), poly: hull(r.cells.flatMap((c) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [Math.round((c[0] + i * 0.35) * 10) / 10, Math.round((c[1] + j * 0.35) * 10) / 10]))) });
    writeFileSync(file, "[\n" + old.map((o) => JSON.stringify(o)).join(",\n") + "\n]\n");
  }
  failed += bad.length;
  await browser.close();
}
console.log(failed ? `FAIL: ${failed}` : "PASS");
process.exit(failed ? 1 : 0);
