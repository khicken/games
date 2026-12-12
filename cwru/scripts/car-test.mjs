// Drivable cars (src/game/life-cars.ts), end to end with two players in one browser: get in with E, drive, turn,
// brake, crash into a building, stop for a player in the road, get out with E on the kerb side, walk into a parked
// one, and what the other player sees. The car and the driver must never be inside a building.
// usage: node scripts/car-test.mjs [baseUrl]   (default http://localhost:3204/cwru). Screenshots: shots/car/.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3204/cwru";
const OUT = "shots/car";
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
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
async function player(name, room) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}?room=${room}&t=13&w=clear`);
  await page.waitForTimeout(2500);
  await page.locator("input").first().fill(name).catch(() => {});
  await page.getByRole("button", { name: /play/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  // helpers inside the page: is (x, z) inside a building footprint; the four corners of car i
  await page.evaluate(() => {
    const inPoly = (x, z, p) => {
      let a = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) a = !a;
      return a;
    };
    window.__inBuilding = (x, z) => {
      for (const b of window.__cwru.world.data.buildings) {
        if (b.minHeight) continue; // bridges and overhangs: you pass under them
        if (inPoly(x, z, b.poly) && !(b.holes || []).some((h) => inPoly(x, z, h))) return b.name || b.id || "a building";
      }
      return "";
    };
    window.__corners = (i) => {
      const c = window.__cwru.cars.list[i], s = Math.sin(c.yaw), co = Math.cos(c.yaw), hw = 0.9, hl = c.body === "hatch" ? 2.1 : 2.36;
      return [[-hw, -hl], [hw, -hl], [-hw, hl], [hw, hl]].map(([lx, lz]) => [c.x + lx * co + lz * s, c.z - lx * s + lz * co]);
    };
    window.__carIn = (i) => window.__corners(i).map(([x, z]) => window.__inBuilding(x, z)).find((n) => n) || "";
  });
  return { ctx, page, errors };
}
const W = (p, f, arg) => p.page.evaluate(f, arg);
const front = async (p) => {
  await p.page.bringToFront();
  await sleep(250);
  const r = p.page.getByRole("button", { name: /^resume$/i });
  if (await r.count()) await r.click();
  await sleep(250);
};
const shot = (p, n) => p.page.screenshot({ path: `${OUT}/${n}.png` });
const car = (p, i) => W(p, (i) => { const c = window.__cwru.cars.list[i], k = window.__cwru.cars; return { x: c.x, z: c.z, y: c.y, yaw: c.yaw, driver: c.driver, v: k.speed, driving: k.driving, inB: window.__carIn(i) }; }, i);

const room = "car-" + Math.random().toString(36).slice(2, 7);
const A = await player("Alice", room);
const B = await player("Bob", room);
let seen = false;
for (let i = 0; i < 40 && !seen; i++) {
  await sleep(1000);
  seen = (await W(A, () => window.__cwru.net.players().size)) > 0 && (await W(B, () => window.__cwru.net.players().size)) > 0;
}
check("peers connected", seen);
const aId = await W(A, () => window.__cwru.net.selfId);
await front(A);

// ---- the cars, and what they cost to draw ----
const info = await W(A, () => {
  const { cars, render } = window.__cwru;
  const meshes = [];
  render.scene.traverse((o) => o.name.startsWith("drivable-") && meshes.push(o.name));
  const inB = cars.list.filter((c) => window.__carIn(c.i)).map((c) => c.i);
  return { n: cars.list.length, meshes, inB };
});
check("cars wait in lots and parking lanes", info.n >= 30, `${info.n} cars`);
check("all the cars cost four draws (one per body type, one for the wheels)", info.meshes.length === 4, info.meshes.join(" "));
check("no car waits inside a building", info.inB.length === 0, JSON.stringify(info.inB));

// the parked car nearest the spawn whose driver's door is open; the driving checks then move it (while you sit in it)
// to a street with a long clear run, so they measure driving and not the scenery
const pick = await W(A, () => {
  const { cars, world, player } = window.__cwru;
  const v = player.position.clone(), sp = world.data.spawn;
  const list = cars.list.map((c) => ({ i: c.i, d: Math.hypot(c.x - sp.x, c.z - sp.z) })).sort((a, b) => a.d - b.d);
  for (const { i, d } of list) {
    const c = cars.list[i], s = Math.sin(c.yaw), co = Math.cos(c.yaw), x = c.x - 1.5 * co, z = c.z + 1.5 * s;
    v.set(x, world.heightAt(x, z) + 0.05, z);
    if (!world.collide(v, 0.3, 1.6)) return { i, d };
  }
  return null;
});
const road = await W(A, () => {
  const { world, player } = window.__cwru;
  const v = player.position.clone(), sp = world.data.spawn;
  const runOf = (x, z, yaw) => {
    let d = 0;
    const h0 = world.heightAt(x, z);
    for (; d < 60; d += 1.5) {
      const px = x - Math.sin(yaw) * d, pz = z - Math.cos(yaw) * d;
      if (world.surfaceAt(px, pz) !== "road" || Math.abs(world.heightAt(px, pz) - h0) > 2.5 || world.onStairs?.(px, pz)) break;
      v.set(px, world.heightAt(px, pz) - 0.2, pz);
      if (world.collide(v, 1.3, 1.8)) break;
    }
    return d;
  };
  const out = [];
  for (const p of world.data.paths) {
    if (p.kind !== "road" && p.kind !== "major") continue;
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
      if (L < 50) continue;
      const yaw = Math.atan2(-(bx - ax), -(bz - az));
      const o = Math.min(1.8, p.width / 4), x = ax + ((bx - ax) / L) * 4 + (-(bz - az) / L) * o, z = az + ((bz - az) / L) * 4 + ((bx - ax) / L) * o;
      if (runOf(x, z, yaw) >= 54) out.push({ x, z, yaw, d: Math.hypot(x - sp.x, z - sp.z) });
    }
  }
  out.sort((a, b) => a.d - b.d);
  return out[0] ?? null;
});
console.log("car", pick, "road", road);
if (!pick || !road) {
  check("found a car and a clear street", false);
  process.exit(1);
}
const I = pick.i;

// ---- get in ----
let c0 = await car(A, I);
await W(A, ([x, z, yaw]) => {
  const s = Math.sin(yaw), co = Math.cos(yaw), lx = -1.5; // the driver's door (left)
  window.__cwru.player.teleport(x + lx * co, z - lx * s, yaw - Math.PI / 2);
  window.__cwru.cam.snap(yaw + 0.7, 0.3);
}, [c0.x, c0.z, c0.yaw]);
await sleep(900);
const label = await W(A, () => window.__cwru.ix.now?.label ?? "");
check("at a car door E says Drive car", label === "Drive car", label);
await shot(A, "1-door");
await A.page.keyboard.press("e");
await sleep(700);
let s = await W(A, () => ({ driving: window.__cwru.cars.driving, seated: window.__cwru.player.seated, anim: window.__cwru.player.state.anim, prompt: document.body.innerText.includes("Get out") }));
check("E gets in: you sit in the driver's seat and the HUD says how to get out", s.driving && s.seated && s.anim === "sit" && s.prompt, JSON.stringify(s));
await shot(A, "2-in");
await W(A, ([i, x, z, yaw]) => {
  const c = window.__cwru.cars.list[i];
  c.x = x;
  c.z = z;
  c.yaw = yaw;
  window.__cwru.cam.snap(yaw, 0.3);
}, [I, road.x, road.z, road.yaw]);
await sleep(800);
c0 = await car(A, I);

// ---- drive (the other window samples what it sees at the same time: windows stay live unfocused) ----
const t0 = Date.now();
let maxV = 0, inB = "", far = 0;
const steps = [], rs = [];
const bSees = () => W(B, ([i, id]) => { const c = window.__cwru.cars.list[i], r = window.__cwru.net.players().get(id); return { x: c.x, z: c.z, driver: c.driver, anim: r?.anim, t: performance.now() }; }, [I, aId]);
await A.page.keyboard.down("w");
for (let k = 0; k < 18; k++) {
  await sleep(160);
  const c = await car(A, I);
  maxV = Math.max(maxV, c.v);
  if (c.inB) inB = c.inB;
  far = Math.hypot(c.x - c0.x, c.z - c0.z);
  steps.push(await W(A, (i) => { const c = window.__cwru.cars.list[i], w = window.__cwru.world; return c.y - w.heightAt(c.x, c.z); }, I));
  rs.push(await bSees());
}
await shot(A, "3-drive");
const kmh = maxV * 3.6;
check("W drives: up to about 40 km/h on a street, not more", kmh > 28 && kmh <= 41, `${kmh.toFixed(0)} km/h after ${((Date.now() - t0) / 1000).toFixed(1)} s, ${far.toFixed(0)} m`);
const gap = Math.max(...steps.map(Math.abs));
check("the car sits on the drawn street (body within 10 cm of the ground under it)", gap < 0.1, `${(gap * 100).toFixed(1)} cm`);
const last = rs[rs.length - 1];
let jump = 0, moved = 0;
for (let k = 1; k < rs.length; k++) {
  const d = Math.hypot(rs[k].x - rs[k - 1].x, rs[k].z - rs[k - 1].z), dt = (rs[k].t - rs[k - 1].t) / 1000;
  moved += d;
  jump = Math.max(jump, d - dt * 12);
}
const aNow = await car(A, I); // remotes are drawn about 0.4 s back (net interpolation)
check("the other player sees you driving it (car under your seated avatar)", last.driver === aId && last.anim === "sit" && Math.hypot(last.x - aNow.x, last.z - aNow.z) < aNow.v * 0.6 + 1, JSON.stringify({ ...last, behind: +Math.hypot(last.x - aNow.x, last.z - aNow.z).toFixed(2) }));
check("...and it moves smoothly there (no jumps beyond the speed)", moved > 10 && jump < 0.6, `moved ${moved.toFixed(0)} m, worst ${jump.toFixed(2)} m over`);

// ---- brake from speed, then reverse ----
const vB = (await car(A, I)).v;
await A.page.keyboard.up("w");
await A.page.keyboard.down("s");
let tStop = 0;
for (let k = 0; k < 40; k++) {
  await sleep(100);
  if ((await car(A, I)).v < 0.3) {
    tStop = (k + 1) / 10;
    break;
  }
}
await A.page.keyboard.up("s");
check("S brakes to a stop", vB > 8 && tStop > 0 && tStop < 2.5, `from ${(vB * 3.6).toFixed(0)} km/h in ${tStop} s`);
await A.page.keyboard.down("s");
await sleep(1800);
const vR = (await car(A, I)).v;
await A.page.keyboard.up("s");
check("holding S again reverses (slowly)", vR < -1 && vR >= -4.1, `${vR.toFixed(1)} m/s`);
await sleep(1500);

// ---- turn ----
await A.page.keyboard.down("w");
await sleep(1500);
const yaw0 = (await car(A, I)).yaw, vT = (await car(A, I)).v;
await A.page.keyboard.down("d");
await sleep(1000);
await A.page.keyboard.up("d");
const yaw1 = (await car(A, I)).yaw;
let dy = yaw1 - yaw0;
dy = Math.atan2(Math.sin(dy), Math.cos(dy));
check("D steers right", dy < -0.25, `${dy.toFixed(2)} rad in 1 s at ${(vT * 3.6).toFixed(0)} km/h`);
await A.page.keyboard.up("w");
await A.page.keyboard.down("s");
await sleep(1500);
await A.page.keyboard.up("s");
await sleep(500);

// ---- a player in the road: the car stops, nobody is run over ----
{
  const c = await car(A, I);
  const ahead = 16;
  await W(B, ([x, z, yaw]) => window.__cwru.player.teleport(x, z, yaw), [c.x - Math.sin(c.yaw) * ahead, c.z - Math.cos(c.yaw) * ahead, c.yaw + Math.PI]);
  await sleep(1200);
  let minGap = 99;
  await A.page.keyboard.down("w");
  for (let k = 0; k < 24; k++) {
    await sleep(200);
    const g = await W(A, ([i, id]) => {
      const c = window.__cwru.cars.list[i], r = window.__cwru.net.players().get(id);
      if (!r) return 99;
      const s = Math.sin(c.yaw), co = Math.cos(c.yaw), dx = r.x - c.x, dz = r.z - c.z;
      const lx = dx * co - dz * s, lz = dx * s + dz * co;
      return Math.max(Math.abs(lx) - 0.9, Math.abs(lz) - 2.36);
    }, [I, await W(B, () => window.__cwru.net.selfId)]);
    minGap = Math.min(minGap, g);
  }
  const v = (await car(A, I)).v;
  await shot(A, "4-player-in-road");
  await A.page.keyboard.up("w");
  check("a player in the road: the car stops short and nobody is run over", minGap > 0.3 && v < 0.5, `closest ${minGap.toFixed(2)} m, v ${v.toFixed(2)} m/s`);
  await W(B, () => window.__cwru.player.teleport(window.__cwru.world.data.spawn.x, window.__cwru.world.data.spawn.z, 0));
}

// ---- crash into a building ----
{
  const spot = await W(A, () => {
    const { world, player } = window.__cwru;
    const v = player.position.clone(), ps = player.state;
    const bs = world.data.buildings.filter((b) => !b.minHeight && Math.hypot(b.poly[0][0] - ps.x, b.poly[0][1] - ps.z) < 500);
    // of the open walls, the one whose collider sits deepest inside the drawn wall (scanline colliders on a slanted wall)
    let best = null;
    for (const b of bs) {
      const p = b.poly;
      for (let i = 0; i < p.length; i++) {
        const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az);
        if (L < 8) continue;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        let nx = (bz - az) / L, nz = -(bx - ax) / L;
        if (window.__inBuilding(mx + nx * 2, mz + nz * 2)) (nx = -nx), (nz = -nz); // outward
        let ok = true;
        const h0 = world.heightAt(mx + nx * 14, mz + nz * 14);
        for (let d = 4; d <= 16 && ok; d += 1.5) {
          const x = mx + nx * d, z = mz + nz * d;
          if (Math.abs(world.heightAt(x, z) - h0) > 0.4 || world.surfaceAt(x, z) === "water" || world.onStairs?.(x, z) || window.__inBuilding(x, z)) ok = false;
          v.set(x, world.heightAt(x, z) - 0.2, z);
          if (world.collide(v, 1.2, 1.8)) ok = false;
        }
        if (!ok) continue;
        let d = 1;
        for (; d > -1; d -= 0.02) {
          v.set(mx + nx * d, world.heightAt(mx + nx * d, mz + nz * d) + 0.3, mz + nz * d);
          if (world.collide(v, 0.02, 1.2)) break;
        }
        if (!best || d < best.d) best = { x: mx + nx * 14, z: mz + nz * 14, yaw: Math.atan2(nx, nz), name: b.name, d: Math.round(d * 100) / 100 };
      }
    }
    return best;
  });
  if (!spot) check("found a wall to drive into", false);
  else {
    await W(A, ([i, x, z, yaw]) => {
      const c = window.__cwru.cars.list[i];
      c.x = x;
      c.z = z;
      c.yaw = yaw;
      window.__cwru.cam.snap(yaw, 0.3);
    }, [I, spot.x, spot.z, spot.yaw]);
    await sleep(600);
    let worst = "", vMax = 0;
    await A.page.keyboard.down("w");
    for (let k = 0; k < 22; k++) {
      await sleep(200);
      const c = await car(A, I);
      vMax = Math.max(vMax, c.v);
      if (c.inB) worst = c.inB;
    }
    await A.page.keyboard.up("w");
    const c = await car(A, I);
    await shot(A, "5-crash");
    const dWall = Math.hypot(c.x - spot.x, c.z - spot.z);
    check("driving into a building stops the car at the wall, never inside", !worst && vMax > 5 && dWall > 8 && dWall < 13.5, `${spot.name ?? "building"} (collider ${spot.d} m off the wall): ${vMax.toFixed(1)} m/s, stopped after ${dWall.toFixed(1)} m of 14, inside: ${worst || "no"}`);
  }
}
check("the car never went inside a building while driving", !inB, inB);

// ---- get out ----
await A.page.keyboard.press("e");
await sleep(900);
s = await W(A, (i) => {
  const { cars, player, world } = window.__cwru;
  const c = cars.list[i], p = player.state;
  const v = player.position.clone();
  const stuck = world.collide(v.set(p.x, p.y + 0.05, p.z), 0.28, 1.6);
  return { driving: cars.driving, seated: player.seated, d: Math.hypot(p.x - c.x, p.z - c.z), inB: window.__inBuilding(p.x, p.z), stuck, anim: p.anim };
}, I);
check("E gets out beside the car, on open ground (not in a wall or a building)", !s.driving && !s.seated && s.d > 1 && s.d < 4 && !s.inB && !s.stuck, JSON.stringify(s));
await shot(A, "6-out");
await sleep(800);
const cA = await car(A, I), cB = await car(B, I);
check("the other player sees it parked where you left it", cB.driver === null && Math.hypot(cA.x - cB.x, cA.z - cB.z) < 0.3, `${Math.hypot(cA.x - cB.x, cA.z - cB.z).toFixed(2)} m apart`);

// ---- a parked car is solid ----
{
  const c = await car(A, I);
  const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  await W(A, ([x, z, yaw]) => (window.__cwru.player.teleport(x, z, yaw), window.__cwru.cam.snap(yaw, 0.3)), [c.x + rx * 3.2, c.z + rz * 3.2, Math.atan2(rx, rz)]);
  await sleep(500);
  await A.page.keyboard.down("w");
  await sleep(1500);
  await A.page.keyboard.up("w");
  const g = await W(A, (i) => {
    const c = window.__cwru.cars.list[i], p = window.__cwru.player.state, s = Math.sin(c.yaw), co = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z;
    return Math.max(Math.abs(dx * co - dz * s) - 0.9, Math.abs(dx * s + dz * co) - 2.36);
  }, I);
  check("walking into a parked car stops you at its side", g > 0.15, `${g.toFixed(2)} m outside the body`);
}

// ---- E is the only key, and getting back in works ----
{
  const c = await car(A, I);
  const s0 = Math.sin(c.yaw), co = Math.cos(c.yaw);
  await W(A, ([x, z, yaw]) => window.__cwru.player.teleport(x, z, yaw), [c.x - 1.5 * co, c.z + 1.5 * s0, c.yaw - Math.PI / 2]);
  await sleep(600);
  await A.page.keyboard.press("e");
  await sleep(600);
  const back = await W(A, () => window.__cwru.cars.driving);
  await A.page.keyboard.press("e");
  await sleep(800);
  check("E again gets back in, and E gets out again", back && !(await W(A, () => window.__cwru.cars.driving)));
}

console.log("errors A", A.errors.slice(0, 5));
console.log("errors B", B.errors.slice(0, 5));
check("no page errors", !A.errors.length && !B.errors.length);
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} passed`);
await browser.close();
process.exit(fails.length ? 1 : 0);
