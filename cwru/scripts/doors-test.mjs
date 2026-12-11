// Every door on campus, with real movement and collision: can a player walk from the nearest path to it, get the
// prompt, walk in, walk around, walk out again and land outside the same door? Simulated (the game's own player,
// world and interiors code, stepped in a loop without drawing), so ~1000 doors take a couple of minutes.
// usage: node scripts/doors-test.mjs [baseUrl] [--only=text] [--all] [--json=file] [--shots]
//   --only=text   just the buildings whose name or id contains the text
//   --all         print every door, not only the failures
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const BASE = args.find((a) => /^http/.test(a)) || "http://localhost:3204/cwru";
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const ONLY = opt("only"), ALL = args.includes("--all"), JSON_OUT = opt("json");

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--autoplay-policy=no-user-gesture-required", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${BASE}?room=doors-${Math.random().toString(36).slice(2, 7)}&t=13&w=clear`);
await page.waitForTimeout(2500);
await page.locator("input").first().fill("Doors").catch(() => {});
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!window.__cwru, null, { timeout: 120000 });
await page.waitForTimeout(2000);

// ---- the simulator, in the page ----
await page.evaluate(() => {
  const C = window.__cwru, { world, player, interiors, cam } = C;
  const R = 0.3, H = 1.7, STEP = 0.45, G = 0.4;
  // a vector-like thing world.collide can push: the player's own position class
  const V = new player.position.constructor();
  const idle = () => ({ moveX: 0, moveY: 0, run: false, jump: false, crawl: false, primary: false, guard: false, interact: false, grab: false, lookX: 0, lookY: 0, zoom: 0, emote: null, map: false, chat: false, menu: false, device: "keyboard" });
  const step = (moveY, yaw, o = {}) => {
    const st = Object.assign(idle(), { moveY }, o);
    player.update(1 / 30, st, yaw);
    interiors.update(1 / 30, st);
  };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  // standing room at (x, z) coming from height y: returns the new y, or NaN when blocked / too high / a drop
  const stand = (x, z, y) => {
    const f = world.floorAt(x, z, y + 0.02, R * 0.6);
    if (f - y > STEP || y - f > STEP) return NaN;
    V.set(x, f, z);
    world.collide(V, R, H);
    return Math.hypot(V.x - x, V.z - z) > 0.06 ? NaN : f;
  };
  const kindAt = (x, z) => world.surfaceAt(x, z);
  // flood out from the door until real paving that leads somewhere (40 m of it or the goal distance)
  const route = (d, maxD = 60) => {
    let start = null;
    for (const o of [0.5, 0.8, 1.1, 1.4, 1.8, 2.2]) {
      const x = d.x + d.nx * (o - 0.5), z = d.z + d.nz * (o - 0.5);
      for (const y of [d.y, world.heightAt(x, z)]) {
        const f = stand(x, z, y);
        if (!Number.isNaN(f) && Math.abs(f - d.y) < 1.2) { start = [x, z, f]; break; }
      }
      if (start) break;
    }
    if (!start) return { ok: false, why: "no room to stand at the door" };
    const N = Math.ceil(maxD / G) + 2, key = (i, j) => (i + N) * 4096 + j + N;
    const q = [[0, 0, start[2], -1]], seen = new Set([key(0, 0)]);
    const B = world.data.bounds;
    let goal = -1, far = 0;
    for (let h = 0; h < q.length && q.length < 60000; h++) {
      const [i, j, y] = q[h];
      const x = start[0] + i * G, z = start[1] + j * G, dist = Math.hypot(i, j) * G;
      far = Math.max(far, dist);
      const s = dist > 2.5 ? kindAt(x, z) : "";
      if ((s === "path" || s === "road") && Math.abs(y - world.heightAt(x, z)) < 0.6) {
        goal = h;
        break;
      }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + a, nj = j + b, k = key(ni, nj);
        if (seen.has(k) || Math.hypot(ni, nj) * G > maxD) continue;
        const nx = start[0] + ni * G, nz = start[1] + nj * G;
        if (nx < B.minX + 13 || nx > B.maxX - 13 || nz < B.minZ + 13 || nz > B.maxZ - 13) continue;
        const f = stand(nx, nz, y);
        if (Number.isNaN(f)) continue;
        seen.add(k);
        q.push([ni, nj, f, h]);
      }
    }
    if (goal < 0) return { ok: false, why: far < 8 ? `boxed in (${far.toFixed(1)} m)` : `no path within ${maxD} m`, far };
    const pts = [];
    for (let h = goal; h >= 0; h = q[h][3]) pts.push([start[0] + q[h][0] * G, start[1] + q[h][1] * G, q[h][2]]);
    return { ok: true, pts, len: pts.length * G };
  };
  const P = () => player.state;
  const local = () => interiors.info();
  window.__doorSim = (n) => {
    const d = interiors.doors()[n];
    const r = { i: n, bid: d.bid, name: d.name, x: +d.x.toFixed(1), z: +d.z.toFixed(1), y: +d.y.toFixed(2), kind: d.kind ?? "", main: d.main ?? true, fails: [], warn: [] };
    // what is right in front?
    const g = world.heightAt(d.x, d.z);
    r.rise = +(d.y - world.heightAt(d.x + d.nx * 3, d.z + d.nz * 3)).toFixed(2);
    if (d.y - g < -0.35) r.fails.push(`buried ${(g - d.y).toFixed(1)} m`);
    for (const t of [1.2, 2.2, 3.2]) {
      V.set(d.x + d.nx * t, Math.max(d.y, world.heightAt(d.x + d.nx * t, d.z + d.nz * t)) + 0.02, d.z + d.nz * t);
      const ox = V.x, oz = V.z;
      world.collide(V, 0.25, H);
      if (Math.hypot(V.x - ox, V.z - oz) > 0.15) { (t < 2 ? r.fails : r.warn).push(`something ${t.toFixed(1)} m in front`); break; }
    }
    const rt = route(d);
    if (!rt.ok) { r.fails.push("unreachable: " + rt.why); return r; }
    r.walk = +rt.len.toFixed(0);
    // walk it
    if (interiors.inside) interiors.exit();
    const a = rt.pts[0];
    player.teleport(a[0], a[1], 0, a[2] + 0.05);
    const out0 = idle();
    for (let i = 0; i < 3; i++) step(0, 0);
    let wp = 1, t = 0, prompt = null, stuck = 0, lx = P().x, lz = P().z;
    const pts = rt.pts;
    while (wp < pts.length && t < 900 && !interiors.inside) {
      const s = P();
      let [tx, tz] = pts[wp];
      if (Math.hypot(tx - s.x, tz - s.z) < 0.35) { wp++; continue; }
      step(1, yawTo(tx - s.x, tz - s.z), { run: pts.length - wp > 14 });
      t++;
      if (interiors.prompt()) prompt = interiors.prompt();
      const m = Math.hypot(P().x - lx, P().z - lz);
      stuck = m < 0.01 ? stuck + 1 : 0;
      lx = P().x; lz = P().z;
      if (stuck > 30) break;
    }
    if (stuck > 30) r.fails.push(`stuck ${Math.hypot(P().x - d.x, P().z - d.z).toFixed(1)} m from the door`);
    // then straight at the leaves
    r.in = "";
    const tgt = [d.x - d.nx * 0.6, d.z - d.nz * 0.6];
    for (let i = 0; i < 60 && !interiors.inside; i++) {
      step(1, yawTo(tgt[0] - P().x, tgt[1] - P().z));
      if (interiors.prompt()) prompt = interiors.prompt();
    }
    if (interiors.inside) r.in = "walk";
    else {
      step(0, yawTo(-d.nx, -d.nz), { interact: true });
      for (let i = 0; i < 12 && !interiors.inside; i++) step(0, 0);
      if (interiors.inside) r.in = "E";
    }
    r.prompt = prompt;
    // a bin or a railing off the line is fine as long as you can walk in past it
    if (r.in === "walk") for (let i = r.fails.length; i--; ) if (/in front$/.test(r.fails[i])) r.warn.push(...r.fails.splice(i, 1));
    if (!interiors.inside) { r.fails.push("could not get in"); return r; }
    if (local().bid !== d.bid) { r.fails.push("led into another building: " + local().title); interiors.exit(); return r; }
    if (!prompt) r.warn.push("no prompt");
    // ---- inside ----
    for (let i = 0; i < 20; i++) step(0, 0);
    const L0 = local();
    r.room = L0.theme;
    const inRoom = (L) => L.inside && L.local[1] > -0.1 && L.local[0] > L.x0 - 0.1 && L.local[0] < L.x1 + 0.1 && L.local[2] > -0.1 && L.local[2] < L.d + 0.1;
    if (!inRoom(L0)) r.fails.push("spawned outside the room");
    const in0 = { x: P().x, z: P().z, yaw: P().yaw };
    // walk ahead into the room, then come back and out the way we came
    for (let i = 0; i < 30; i++) step(1, in0.yaw);
    const L1 = local();
    if (!L1.inside) r.fails.push("walking in threw us out");
    else {
      if (Math.hypot(P().x - in0.x, P().z - in0.z) < 0.5) r.warn.push("blocked just inside");
      if (!inRoom(L1)) r.fails.push("fell out of the room");
      let sawExit = false;
      for (let i = 0; i < 240 && interiors.inside; i++) {
        const dd = Math.hypot(P().x - in0.x, P().z - in0.z);
        const yaw = dd > 0.6 && i < 100 ? yawTo(in0.x - P().x, in0.z - P().z) : in0.yaw + Math.PI;
        step(1, yaw);
        if (/exit/i.test(interiors.prompt() ?? "")) sawExit = true;
      }
      if (interiors.inside) {
        step(0, in0.yaw + Math.PI, { interact: true });
        for (let i = 0; i < 12 && interiors.inside; i++) step(0, 0);
        r.warn.push("walk-out failed");
      }
      if (interiors.inside) { r.fails.push("could not get out"); interiors.exit(); }
      if (!sawExit) r.warn.push("no exit prompt");
    }
    // ---- outside again ----
    const e0 = { x: P().x, z: P().z, y: P().y };
    for (let i = 0; i < 30; i++) step(0, 0);
    const s = P();
    const off = Math.hypot(s.x - d.x, s.z - d.z);
    if (interiors.inside) { r.fails.push("sucked back in"); interiors.exit(); }
    if (off > 4) r.fails.push(`came out ${off.toFixed(1)} m from the door`);
    else if (Math.abs(s.y - d.y) > 1) r.fails.push(`came out ${(s.y - d.y).toFixed(1)} m off the sill`);
    if (Math.hypot(s.x - e0.x, s.z - e0.z) > 0.5 || Math.abs(s.y - e0.y) > 0.5) r.warn.push("slid or fell on landing");
    // walk away
    const w0 = { x: P().x, z: P().z };
    for (let i = 0; i < 25; i++) step(1, yawTo(d.nx, d.nz));
    if (interiors.inside) { r.fails.push("sucked back in walking away"); interiors.exit(); }
    else if (Math.hypot(P().x - w0.x, P().z - w0.z) < 0.4) r.warn.push("boxed in on landing");
    return r;
  };
});

const doors = await page.evaluate(() => window.__cwru.interiors.doors());
const buildings = await page.evaluate(() => window.__cwru.world.data.buildings.map((b) => ({ id: b.id, name: b.name, kind: b.kind, style: b.style, landmark: b.landmark, h: b.height, min: b.minHeight })));
const has = new Set(doors.map((d) => d.bid));
const want = doors.map((d, i) => [d, i]).filter(([d]) => !ONLY || `${d.name} ${d.bid}`.toLowerCase().includes(ONLY.toLowerCase()));
const t0 = Date.now();
const res = [];
for (let k = 0; k < want.length; k += 12) {
  const chunk = want.slice(k, k + 12).map(([, i]) => i);
  const out = await page.evaluate((ids) => ids.map((i) => { try { return window.__doorSim(i); } catch (e) { return { i, fails: ["threw " + e.message], warn: [] }; } }), chunk);
  res.push(...out.map((r) => ({ name: doors[r.i].name, bid: doors[r.i].bid, ...r })));
  if (k % 240 === 0) process.stderr.write(`${k}/${want.length} `);
}
const drawn = await page.evaluate(() => window.__cwru.world.drawnDoors ?? window.__cwru.interiors.drawnDoors?.() ?? []);
const px = (v, n) => String(v ?? "").slice(0, n).padEnd(n);
const line = (r) => `${r.fails.length ? "FAIL" : r.warn.length ? "warn" : "ok  "} ${px(r.name || r.bid, 30)} ${px(r.kind, 7)} (${px(r.x, 6)},${px(r.z, 7)}) rise ${px(r.rise, 5)} walk ${px(r.walk, 3)} in:${px(r.in, 4)} ${[...r.fails, ...r.warn.map((w) => "~" + w)].join("; ")}`;
res.sort((a, b) => b.fails.length - a.fails.length || (a.name || "~").localeCompare(b.name || "~"));
for (const r of res) if (ALL || ONLY || r.fails.length) console.log(line(r));

// ---- summary ----
const CAMPUS = (b) => (b.style || b.landmark || /CWRU|House|Hall|Commons|Center/.test(b.name ?? "")) && b.name && b.kind !== "garage" && !b.min && !/Bridge|Skywalk|Dugout|Shed|Pavilion|Gateway|Titanic/.test(b.name);
const okBid = new Set(res.filter((r) => !r.fails.length).map((r) => r.bid));
const noDoor = ONLY ? [] : buildings.filter((b) => CAMPUS(b) && !has.has(b.id));
const noGood = ONLY ? [] : buildings.filter((b) => CAMPUS(b) && has.has(b.id) && !okBid.has(b.id));
const nameless = ONLY ? [] : buildings.filter((b) => b.name && !has.has(b.id) && !CAMPUS(b));
// a door the models draw with no way in within 2 m
const ghost = ONLY ? [] : drawn.filter((g) => !doors.some((d) => Math.hypot(d.x - g.x, d.z - g.z) < Math.max(2, (g.w ?? 0) / 2 + 1)));
console.log(`\n${doors.length} doors on ${has.size} of ${buildings.length} buildings; tested ${res.length} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
const bad = res.filter((r) => r.fails.length);
console.log(`doors that work: ${res.length - bad.length}  fail: ${bad.length}  (walk in: ${res.filter((r) => r.in === "walk").length}, needs E: ${res.filter((r) => r.in === "E").length})`);
const why = {};
for (const r of bad) for (const f of r.fails) { const k = f.replace(/[\d.-]+/g, "#"); why[k] = (why[k] || 0) + 1; }
console.log("why:", Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(" | "));
console.log(`named campus buildings with no door at all (${noDoor.length}): ${noDoor.map((b) => `${b.name} [${b.id}]`).join(", ")}`);
console.log(`named campus buildings whose doors all fail (${noGood.length}): ${noGood.map((b) => `${b.name} [${b.id}]`).join(", ")}`);
console.log(`other named buildings with no door (${nameless.length}): ${nameless.map((b) => b.name).join(", ")}`);
console.log(`drawn doors with no way in (${ghost.length}): ${ghost.map((g) => `(${g.x.toFixed(0)},${g.z.toFixed(0)}) ${g.what ?? ""}`).join(", ")}`);
if (errors.length) console.log("page errors:", errors.slice(0, 5));
if (JSON_OUT) { mkdirSync("shots", { recursive: true }); writeFileSync(JSON_OUT, JSON.stringify({ doors, res, noDoor, noGood, ghost }, null, 1)); }
await browser.close();
const fail = bad.length + noDoor.length + noGood.length + ghost.length;
console.log(fail ? `\nFAIL (${fail})` : "\nPASS");
process.exit(fail ? 1 : 0);
