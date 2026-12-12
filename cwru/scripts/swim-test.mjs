// End-to-end check of swimming: wade into Wade Lagoon, swim, speed with Shift, float, walk out, ride a bike into the
// water, wade in a fountain, swim and climb out in the Veale pool, dive off the Natatorium's 3 m board; a second
// player sees the swimmer.
// Screenshots go to shots/swim/.
// usage: node scripts/swim-test.mjs [baseUrl]   (default http://localhost:3204/cwru)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3204/cwru";
const OUT = "shots/swim";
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

async function player(name, room) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/WebSocket|relay|ERR_|404/.test(m.text()) && errors.push(m.text()));
  await page.goto(`${BASE}?room=${room}&t=13&w=clear`, { timeout: 170000 });
  await page.waitForTimeout(2500);
  await page.locator("input").first().fill(name).catch(() => {});
  await page.getByRole("button", { name: /play/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const W = (p, f, arg) => p.page.evaluate(f, arg);
const state = (p) =>
  W(p, () => {
    const P = window.__cwru.player;
    return { ...P.state, riding: P.riding, seated: !!P.seated, swim: P.swim.on, wade: P.swim.wade, level: P.swim.level };
  });
const front = async (p) => {
  await p.page.bringToFront();
  await sleep(250);
  const r = p.page.getByRole("button", { name: /^resume$/i });
  if (await r.count()) await r.click();
  await sleep(250);
};
const shot = (p, n) => p.page.screenshot({ path: `${OUT}/${n}.png` });
const tp = (p, x, z, yaw, y) =>
  W(p, ([x, z, yaw, y]) => {
    window.__cwru.player.teleport(x, z, yaw, y ?? undefined);
    window.__cwru.cam.snap(yaw, 0.3);
  }, [x, z, yaw, y ?? null]);
const fmt = (s) => `x ${s.x.toFixed(1)} z ${s.z.toFixed(1)} y ${s.y.toFixed(2)} anim ${s.anim} speed ${s.speed.toFixed(2)} wade ${s.wade.toFixed(2)} swim ${s.swim}`;
// hold keys for ms, sampling the state every 120 ms
const hold = async (p, keys, ms, each) => {
  for (const k of keys) await p.page.keyboard.down(k);
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await sleep(120);
    if (each && (await each(await state(p)))) break;
  }
  for (const k of keys) await p.page.keyboard.up(k);
};
// average horizontal speed over the last `ms` of a hold
const speedOver = async (p, keys, ms, settle) => {
  for (const k of keys) await p.page.keyboard.down(k);
  await sleep(settle);
  const a = await state(p);
  const t0 = Date.now();
  await sleep(ms);
  const b = await state(p);
  const dt = (Date.now() - t0) / 1000;
  for (const k of keys) await p.page.keyboard.up(k);
  return Math.hypot(b.x - a.x, b.z - a.z) / dt;
};

const room = "swim-" + Math.random().toString(36).slice(2, 7);
const A = await player("Swimmer", room);
const B = await player("Watcher", room);
let seen = false;
for (let i = 0; i < 40 && !seen; i++) {
  await sleep(1000);
  seen = (await W(A, () => window.__cwru.net.players().size)) > 0 && (await W(B, () => window.__cwru.net.players().size)) > 0;
}
check("peers connected", seen);
const aId = await W(A, () => window.__cwru.net.selfId);

// ---------------- 1. Wade into Wade Lagoon (west shore, heading east) ----------------
const E = -Math.PI / 2; // yaw facing +x
await front(A);
await tp(A, -294, -254, E);
await tp(B, -296, -250, E);
await sleep(1500);
const dry = await state(A);
check("start on the dry west shore", !dry.swim && dry.wade === 0, fmt(dry));
let maxWade = 0, wadeSpeeds = [], swamAt = null;
await hold(A, ["w"], 16000, (s) => {
  if (!s.swim) {
    maxWade = Math.max(maxWade, s.wade);
    if (s.wade > 0.45 && s.speed > 0.2) wadeSpeeds.push(s.speed);
  }
  if (s.swim && !swamAt) swamAt = s;
  return s.swim && s.anim === "swim";
});
await sleep(300);
let s = await state(A);
const wv = wadeSpeeds.length ? wadeSpeeds.reduce((a, b) => a + b, 0) / wadeSpeeds.length : -1;
check("walking in, you wade (water up the legs)", maxWade > 0.4, `max wade ${maxWade.toFixed(2)} m`);
check("wading is slower than walking (1.8 m/s)", wv > 0 && wv < 1.45, `${wv.toFixed(2)} m/s over ${wadeSpeeds.length} samples`);
check("past chest depth you swim", !!swamAt && s.swim, swamAt ? fmt(swamAt) : fmt(s));
await shot(A, "1-swim-start");

// ---------------- 2. Float: no input, tread water at the surface ----------------
await sleep(2500);
s = await state(A);
const floatOk = s.swim && s.anim === "tread" && Math.abs(s.y - (s.level - 1.05)) < 0.12;
check("still, you tread water at the surface (no sinking)", floatOk, fmt(s) + ` level ${s.level.toFixed(2)}`);
const hintText = (p) => W(p, () => [...document.querySelectorAll(".lbl.on-world")].map((e) => e.innerText.replace(/\s+/g, " ")).join(" | "));
let hints = await hintText(A);
check("swimming, the hint bar shows Crawl and nothing about running or jumping", /Crawl/.test(hints) && !/\b(Run|Jump)\b/.test(hints), hints);
await shot(A, "2-tread");

// ---------------- 3. Speed: slow strokes, Shift for the crawl ----------------
// swim along the lagoon (north = yaw 0 keeps us in deep water); the camera points where we swim
await W(A, () => window.__cwru.cam.snap(0, 0.3));
await sleep(300);
const vSlow = await speedOver(A, ["w"], 1500, 1500);
s = await state(A);
check("swimming is slow (about 1 m/s)", vSlow > 0.75 && vSlow < 1.3 && s.anim === "swim", `${vSlow.toFixed(2)} m/s ${fmt(s)}`);
await shot(A, "3-breaststroke");
const vFast = await speedOver(A, ["w", "Shift"], 1500, 1500);
s = await state(A);
check("Shift swims faster (front crawl)", vFast > 1.6 && vFast > vSlow * 1.5, `${vFast.toFixed(2)} m/s vs ${vSlow.toFixed(2)}`);
await shot(A, "3-crawl");

// ---------------- 4. The other player sees the swimmer ----------------
const aNow = await state(A);
await front(B);
await W(B, ([x, z]) => {
  const P = window.__cwru.player;
  // stand on the shore west of the swimmer, looking at them
  P.teleport(-292, z, -Math.PI / 2);
  window.__cwru.cam.snap(-Math.PI / 2, 0.15);
}, [aNow.x, aNow.z]);
await front(A);
await hold(A, ["w"], 1500);
await front(B);
await sleep(1200);
const remote = await W(B, (id) => {
  const r = window.__cwru.net.players().get(id);
  return r ? { anim: r.anim, x: r.x, y: r.y, z: r.z } : null;
}, aId);
const aS = await state(A);
check("the other player sees you swim (synced state)", !!remote && (remote.anim === "swim" || remote.anim === "tread") && Math.abs(remote.y - aS.y) < 0.5, JSON.stringify(remote));
await shot(B, "4-remote-view");

// ---------------- 5. Swim back to the shore: stand up and wade out ----------------
await front(A);
await W(A, () => window.__cwru.cam.snap(Math.PI / 2, 0.3)); // camera facing -x: W swims west
await sleep(300);
let stood = null;
await hold(A, ["w", "Shift"], 30000, (st) => {
  if (!st.swim && !stood) stood = st;
  return !st.swim && st.wade === 0;
});
s = await state(A);
check("swimming into the shallows you stand up and walk out", !!stood && !s.swim && s.wade === 0 && s.grounded, `${stood ? fmt(stood) : "-"} -> ${fmt(s)}`);
await shot(A, "5-walked-out");

// ---------------- 6. Ride a bike into the lagoon ----------------
await tp(A, -305, -254, E);
await sleep(600);
await W(A, () => window.__cwru.game.act({ t: "bike" }));
let riding = false;
for (let i = 0; i < 20 && !riding; i++) {
  await sleep(300);
  riding = (await state(A)).riding;
}
check("got on a bike on the shore", riding);
let offAt = null;
await hold(A, ["w"], 12000, (st) => {
  if (!st.riding && !offAt) offAt = st;
  return !!offAt && (st.swim || st.wade > 0.3);
});
await sleep(1800);
s = await state(A);
const bike = await W(A, () => {
  const { bikes, player, world } = window.__cwru;
  let best = null;
  for (const o of bikes.group.children) {
    if (!o.visible || o.isInstancedMesh) continue;
    const d = Math.hypot(o.position.x - player.state.x, o.position.z - player.state.z);
    if (o.position.lengthSq() > 0 && (!best || d < best.d)) best = { x: o.position.x, y: o.position.y, z: o.position.z, d };
  }
  if (best) {
    const w = { level: NaN, bed: NaN };
    best.wet = world.swimAt(best.x, best.z, best.y, w) ? w.level - best.y : 0;
  }
  return best;
});
check("riding into deep water drops you into it", !!offAt && !s.riding && (s.swim || s.wade > 0.3), `${offAt ? fmt(offAt) : "-"} -> ${fmt(s)}`);
check("the bike stays at the edge", !!bike && bike.wet < 0.5 && bike.d > 1, JSON.stringify(bike));
await shot(A, "6-bike-left-at-edge");

// ---------------- 6b. Drive a car into the lagoon ----------------
const ci = await W(A, () => {
  const { cars, player } = window.__cwru;
  const p = player.state;
  return cars.list.map((c) => ({ i: c.i, d: Math.hypot(c.x - p.x, c.z - p.z), free: !c.driver })).filter((c) => c.free).sort((a, b) => a.d - b.d)[0]?.i ?? -1;
});
const cs = await W(A, (i) => { const c = window.__cwru.cars.list[i]; return { x: c.x, z: c.z, yaw: c.yaw }; }, ci);
await W(A, ([x, z, yaw]) => {
  const s = Math.sin(yaw), co = Math.cos(yaw), lx = -1.5; // the driver's door (left)
  window.__cwru.player.teleport(x + lx * co, z - lx * s, yaw - Math.PI / 2);
  window.__cwru.cam.snap(yaw + 0.7, 0.3);
}, [cs.x, cs.z, cs.yaw]);
await sleep(900);
await A.page.keyboard.press("e");
await sleep(800);
const inCar = await W(A, () => window.__cwru.cars.driving);
check("got in a car", inCar);
await W(A, ([i, yaw]) => {
  const c = window.__cwru.cars.list[i];
  c.x = -306;
  c.z = -258;
  c.yaw = yaw;
  window.__cwru.cam.snap(yaw, 0.3);
}, [ci, E]);
await sleep(800);
let carOut = null;
await hold(A, ["w"], 12000, (st) => {
  if (!carOut && !st.seated) carOut = st;
  return !!carOut && (st.swim || st.wade > 0.3);
}).catch(() => {});
await sleep(1800);
s = await state(A);
const carNow = await W(A, (i) => {
  const c = window.__cwru.cars.list[i], w = { level: NaN, bed: NaN }, world = window.__cwru.world;
  return { x: c.x, z: c.z, driver: c.driver, driving: window.__cwru.cars.driving, wet: world.swimAt(c.x, c.z, c.y, w) ? w.level - world.heightAt(c.x, c.z) : 0 };
}, ci);
check("driving into deep water drops you into it", !carNow.driving && (s.swim || s.wade > 0.3), `${fmt(s)} car ${JSON.stringify(carNow)}`);
check("the car stays at the edge", !carNow.driver && carNow.wet < 0.3, JSON.stringify(carNow));
await shot(A, "6b-car-left-at-edge");

// ---------------- 7. Fountain: wading only ----------------
const fo = await W(A, () => window.__cwru.world.data.props.find((p) => p.kind === "fountain" && Math.hypot(p.x - 129.1, p.z + 391.4) < 1));
await tp(A, fo.x + 1.6, fo.z, Math.PI / 2);
await sleep(1200);
await hold(A, ["w"], 1200);
s = await state(A);
check("a fountain basin is wading, not swimming", !s.swim && s.wade > 0.2 && s.wade < 0.5, fmt(s));
await shot(A, "7-fountain");

// ---------------- 8. The Veale pool: swim, then Space climbs out onto the deck ----------------
const inV = await W(A, () => window.__cwru.interiors.enter("w108481330"));
await sleep(2500);
const pool = await W(A, () => {
  const I = window.__cwru.interiors;
  const a = I.toWorld(13, 72.5), b = I.toWorld(13, 73.5);
  return { x: a[0], z: a[1], yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])), info: I.info() };
});
check("into Veale", inV && pool.info.inside, JSON.stringify(pool.info.title));
await tp(A, pool.x, pool.z, pool.yaw, 420.2);
await sleep(800);
let inPool = null;
await hold(A, ["w"], 6000, (st) => {
  if (st.swim && !inPool) inPool = st;
  return st.swim;
});
await sleep(1500);
s = await state(A);
check("jumping in the Veale pool you swim", s.swim && Math.abs(s.y - (419.7 - 1.05)) < 0.15, fmt(s));
await shot(A, "8-veale-pool");
// swim a few metres out, turn round, swim back to the deck edge and press Space
await hold(A, ["w"], 2500);
await W(A, (yaw) => window.__cwru.cam.snap(yaw + Math.PI, 0.3), pool.yaw);
await sleep(300);
const tBack = Date.now();
await hold(A, ["w"], 6000, (st) => Date.now() - tBack > 1500 && st.speed < 0.2 && st.swim);
hints = await hintText(A);
check("at the pool edge the hint bar shows Climb out", /Climb out/.test(hints), hints);
const poolWater = await W(A, () => {
  let k = null;
  window.__cwru.render.scene.traverse((o) => {
    if (o.isMesh && o.visible && o.material?.customProgramCacheKey?.() === "cwru-water3-pool") k = o.material.customProgramCacheKey();
  });
  return k;
});
check("the pool is drawn with the lagoon's water shader", poolWater === "cwru-water3-pool");
await A.page.keyboard.down("Space");
await sleep(200);
await A.page.keyboard.up("Space");
await sleep(1200);
s = await state(A);
check("Space at the pool edge climbs out onto the deck", !s.swim && s.grounded && Math.abs(s.y - 420) < 0.1, fmt(s));
await shot(A, "8-climbed-out");
const wet = await W(A, () => window.__cwru.player.avatar.root.children.some((m) => m.isSkinnedMesh && m.material.roughness < 0.5));
check("you look wet after swimming", wet);
await W(A, () => window.__cwru.interiors.exit());
await sleep(1500);

// ---------------- 9. Veale Natatorium: 8 lanes, 40 yards; walk out on the 3 m board and dive ----------------
const inN = await W(A, () => window.__cwru.interiors.enter("w1389656150"));
await sleep(2500);
const nat = await W(A, () => {
  const I = window.__cwru.interiors, info = I.info();
  const water = window.__cwru.interiors.audit("w1389656150")?.water ?? [];
  const x0 = Math.min(...water.map((w) => w.x0)), x1 = Math.max(...water.map((w) => w.x1));
  const a = I.toWorld(19.7, 6.2), b = I.toWorld(18.7, 6.2); // the back of the 3 m board (natatorium.ts)
  return { info, len: x1 - x0, wide: water.length ? water[0].z1 - water[0].z0 : 0, deep: Math.min(...water.map((w) => w.y - w.bed)), x: a[0], z: a[1], ux: b[0] - a[0], uz: b[1] - a[1], yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) };
});
check("into the Natatorium", inN && nat.info.inside && /Natatorium/.test(nat.info.title), JSON.stringify(nat.info.title));
check("40 yards long, 8 lanes of 7 ft, deeper than 7 ft", Math.abs(nat.len - 36.58) < 0.05 && Math.abs(nat.wide - 17.04) < 0.05 && nat.deep > 2.13, `len ${nat.len.toFixed(2)} wide ${nat.wide} deep ${nat.deep.toFixed(2)}`);
await tp(A, nat.x, nat.z, nat.yaw, 420 + 2.75);
await sleep(800);
s = await state(A);
check("standing on the 3 m board", s.grounded && Math.abs(s.y - 422.7) < 0.1, fmt(s));
// walk out to the end of the board until Space would dive
await A.page.keyboard.down("w");
const tW = Date.now();
while (Date.now() - tW < 4000 && !(await W(A, () => window.__cwru.player.swim.canDive()))) await sleep(60);
await A.page.keyboard.up("w");
await sleep(400);
hints = await hintText(A);
const along = (st) => (st.x - nat.x) * nat.ux + (st.z - nat.z) * nat.uz; // metres out from where we stood, toward the water
s = await state(A);
check("at the end of the board the hint bar shows Dive", /Dive/.test(hints) && s.y > 422.6, `${hints}  out ${along(s).toFixed(1)} m`);
await shot(A, "9-board");
let peak = 0, low = 1e9, sawDive = false, inAt = null;
await A.page.keyboard.down("Space");
await sleep(150);
await A.page.keyboard.up("Space");
const tD = Date.now();
while (Date.now() - tD < 4000) {
  const st = await state(A);
  peak = Math.max(peak, st.y);
  low = Math.min(low, st.y);
  if (st.anim === "dive") sawDive = true;
  if (st.swim && !inAt) inAt = st;
  if (sawDive && st.anim === "dive" && !inAt) await shot(A, "9-dive");
  await sleep(40);
}
s = await state(A);
check("Space at the end of the board dives", sawDive && peak > 423.2 && !!inAt, `peak ${peak.toFixed(2)} dive ${sawDive}`);
check("the dive goes into the deep end, clear of the board", inAt && along(inAt) > 3.4, inAt ? `out ${along(inAt).toFixed(1)} m` : "");
check("a dive goes under, then you come up and swim", low < 419.7 - 1.6 && s.swim && Math.abs(s.y - (419.7 - 1.05)) < 0.2, `lowest ${low.toFixed(2)}, now ${fmt(s)}`);
await shot(A, "9-after-dive");
await W(A, () => window.__cwru.interiors.exit());

console.log("errors A", A.errors.slice(0, 5));
console.log("errors B", B.errors.slice(0, 5));
check("no page errors", !A.errors.length && !B.errors.length);
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} passed`);
await browser.close();
process.exit(fails.length ? 1 : 0);
