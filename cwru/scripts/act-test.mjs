// End-to-end check of the activities: bike, Spartan Dash, tag, nearby chat. Two players in one browser.
// Screenshots go to shots/act/.
// usage: node scripts/act-test.mjs [baseUrl]   (default http://localhost:3204/cwru)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3204/cwru";
const OUT = "shots/act";
const RIDE = "shots/ride";
mkdirSync(OUT, { recursive: true });
mkdirSync(RIDE, { recursive: true });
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
  await page.goto(`${BASE}?room=${room}&t=13&w=clear`);
  await page.waitForTimeout(2500);
  await page.locator("input").first().fill(name).catch(() => {});
  await page.getByRole("button", { name: /play/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => localStorage.removeItem("cwru-dash-v1"));
  return { ctx, page, errors };
}
const W = (p, f, arg) => p.page.evaluate(f, arg);
const state = (p) => W(p, () => ({ ...window.__cwru.player.state, riding: window.__cwru.player.riding }));
const key = async (p, k, ms = 60) => {
  await p.page.keyboard.down(k);
  await sleep(ms);
  await p.page.keyboard.up(k);
};
// windows auto-pause when unfocused: bring one forward and resume it
const front = async (p) => {
  await p.page.bringToFront();
  await sleep(250);
  const r = p.page.getByRole("button", { name: /^resume$/i });
  if (await r.count()) await r.click();
  await sleep(250);
};
const shot = (p, n) => p.page.screenshot({ path: `${OUT}/${n}.png` });
// put `p` at (x,z) facing yaw, camera behind
const tp = (p, x, z, yaw) =>
  W(p, ([x, z, yaw]) => {
    window.__cwru.player.teleport(x, z, yaw);
    window.__cwru.cam.snap(yaw, 0.25);
  }, [x, z, yaw]);

// call a ride the way a player does: hold E with nothing in front, push toward the one you want, let go.
// Something in front (a person, a bench)? Then E is theirs, so use the touch button's route instead.
const call = async (p, kind) => {
  if (await W(p, () => !!window.__cwru.ix.now)) {
    await W(p, (k) => window.__cwru.game.act({ t: k === "bike" ? "bike" : "board" }), kind);
    return false;
  }
  await p.page.keyboard.down("e");
  await sleep(550);
  const k = kind === "bike" ? "a" : "d";
  await p.page.keyboard.down(k);
  await sleep(150);
  await p.page.keyboard.up(k);
  await p.page.keyboard.up("e");
  return true;
};

const room = "act-" + Math.random().toString(36).slice(2, 7);
const A = await player("Alice", room);
const B = await player("Bob", room);
let seen = false;
for (let i = 0; i < 40 && !seen; i++) {
  await sleep(1000);
  seen = (await W(A, () => window.__cwru.net.players().size)) > 0 && (await W(B, () => window.__cwru.net.players().size)) > 0;
}
check("peers connected", seen);
const aId = await W(A, () => window.__cwru.net.selfId);
const bId = await W(B, () => window.__cwru.net.selfId);

// Open ground near spawn: the heading with the longest clear run (probes world collision every 2 m).
const sp = await W(A, () => window.__cwru.world.data.spawn);
const open = await W(A, () => {
  const { world, player } = window.__cwru;
  const sp = world.data.spawn;
  const v = player.position.clone();
  let best = { yaw: 0, d: 0 };
  for (let k = 0; k < 24; k++) {
    const yaw = (k / 24) * Math.PI * 2;
    let d = 0;
    for (; d < 90; d += 0.5) {
      const x = sp.x - Math.sin(yaw) * d, z = sp.z - Math.cos(yaw) * d;
      v.set(x, world.heightAt(x, z) + 0.1, z);
      if (world.collide(v, 0.9, 1.5) || world.surfaceAt(x, z) === "water") break;
    }
    if (d > best.d) best = { yaw, d };
  }
  return best;
});
console.log("open heading", open);
check("the spot where players arrive is open", open.d > 10, `${open.d} m`);
await tp(A, sp.x, sp.z, open.yaw);
await tp(B, sp.x - 4, sp.z + 6, 0);
await sleep(800);

// ---------------- 1. Bike ----------------
// running speed for reference
let s0 = await state(A);
await A.page.keyboard.down("w");
await A.page.keyboard.down("Shift");
await sleep(2500);
let s1 = await state(A);
await A.page.keyboard.up("Shift");
await A.page.keyboard.up("w");
const runV = Math.hypot(s1.x - s0.x, s1.z - s0.z) / 2.5;
await tp(A, sp.x, sp.z, open.yaw);
await sleep(400);

// E with nothing in front: a tap does nothing, a hold opens the bike-or-skateboard pick; B is retired
// A clear spot: step along the open heading until E has no target. People and Spartie roam, so one fixed spot is not enough.
const clearSpot = async () => {
  for (const d of [12, 8, 16, 20, 24, 5, 28, 34, 40]) {
    if (d > open.d - 3) continue;
    await W(A, ([x, z, yaw, d]) => {
      window.__cwru.player.teleport(x - Math.sin(yaw) * d, z - Math.cos(yaw) * d, yaw);
      window.__cwru.cam.snap(yaw, 0.25);
    }, [sp.x, sp.z, open.yaw, d]);
    await sleep(500);
    if (!(await W(A, () => window.__cwru.ix.now))) return;
  }
};
await clearSpot();
await key(A, "b");
await key(A, "k");
await key(A, "e");
await sleep(1500);
check("B, K and a tap of E call nothing", !(await state(A)).riding && (await W(A, () => window.__cwru.bikes.hud().kind)) === "none");
if (await W(A, () => window.__cwru.ix.now)) await clearSpot(); // squirrels on Freiberger Field walk up to you
await A.page.keyboard.down("e");
await sleep(600);
check("holding E with nothing in front opens the ride pick", (await A.page.locator("[data-ride-pick]").count()) === 1, JSON.stringify(await W(A, () => window.__cwru.ix.now && window.__cwru.ix.now.label)));
await shot(A, "bike-0-ride-pick");
await A.page.keyboard.up("e");
await sleep(400);
await shot(A, "bike-1-summon");
await sleep(2200);
let sa = await state(A);
check("letting go calls the bike and you get on", sa.riding && (await W(A, () => window.__cwru.player.vehicle)) === "bike", `anim=${sa.anim}`);
await shot(A, "bike-2-mounted");

// remote sees the bike (B stands ~5 m away, looking at A)
{
  const aNow = await state(A);
  await tp(B, aNow.x + 4, aNow.z + 3, Math.atan2(4, 3));
  await sleep(1500);
}
const remote = await W(B, (id) => {
  const p = window.__cwru.net.players().get(id);
  let vis = 0;
  window.__cwru.bikes.group.traverse((o) => {
    if (o.parent === window.__cwru.bikes.group && o.visible) vis++;
  });
  return { veh: p?.veh, anim: p?.anim, visibleBikes: vis };
}, aId);
check("remote player sees the bike", remote.veh === "bike" && remote.anim === "ride" && remote.visibleBikes >= 1, JSON.stringify(remote));
await shot(B, "bike-4-remote-view");
// speed, coasting, braking (ride along the open heading, 2 s of sprint pedalling)
s0 = await state(A);
await A.page.keyboard.down("w");
await A.page.keyboard.down("Shift");
await sleep(1000);
const sMid = await state(A);
await sleep(1000);
s1 = await state(A);
const rideV1 = await W(A, () => window.__cwru.player.bike.v);
await shot(A, "bike-3-riding");
await A.page.keyboard.up("Shift");
await A.page.keyboard.up("w");
const rideAvg = Math.hypot(s1.x - sMid.x, s1.z - sMid.z);
check("riding is faster than running", rideV1 > runV * 2 && rideAvg > runV * 1.5, `run ${runV.toFixed(1)} m/s; bike ${rideV1.toFixed(1)} m/s after 2 s (${rideAvg.toFixed(1)} m covered in second 2)`);
await sleep(500);
const coastV = await W(A, () => window.__cwru.player.bike.v);
await sleep(1000);
const coastV2 = await W(A, () => window.__cwru.player.bike.v);
check("coasts after letting go (keeps rolling, slowly loses speed)", coastV > rideV1 * 0.7 && coastV2 < coastV && coastV2 > 3, `then ${coastV2.toFixed(1)} m/s 1 s later; ` + `v ${coastV.toFixed(1)} m/s 0.5 s after release`);
await A.page.keyboard.down("s");
await sleep(700);
await A.page.keyboard.up("s");
const brakeV = await W(A, () => window.__cwru.player.bike.v);
check("pulling back brakes", brakeV < coastV2 - 4, `v ${brakeV.toFixed(1)} m/s after 0.7 s of S`);
// bell: the other player gets it over the net (it used to be played only locally)
await W(B, () => {
  const n = window.__cwru.net;
  const orig = n.onEvent;
  window.__bells = 0;
  n.onEvent = (from, nm, ev) => {
    if (ev.t === "bell") window.__bells++;
    orig(from, nm, ev);
  };
});
await key(A, "q");
await sleep(1200);
check("the bike bell reaches the other player", (await W(B, () => window.__bells)) > 0);
// wall: ride at the Case Western Reserve sign / buildings north of spawn for up to 8 s: must stop (or crash), not pass through
await tp(A, sp.x, sp.z, 0);
await sleep(300);
let stopped = false;
let crashed = false;
await A.page.keyboard.down("w");
let prev = await state(A);
for (let i = 0; i < 16; i++) {
  await sleep(500);
  const s = await state(A);
  if (!s.riding) {
    crashed = true;
    break;
  }
  if (Math.hypot(s.x - prev.x, s.z - prev.z) < 0.3 && i > 2) {
    stopped = true;
    break;
  }
  prev = s;
}
await A.page.keyboard.up("w");
check("world collision stops the bike", stopped || crashed, stopped ? "stopped at an obstacle" : crashed ? "crashed off the bike" : "never hit anything in 8 s");
await shot(A, "bike-5-wall");
if (crashed) await sleep(2500);
// get off
sa = await state(A);
if (sa.riding) await key(A, "e");
await sleep(400);
sa = await state(A);
check("E gets off", !sa.riding);

// ---------------- 1b. Racks, e-scooter, skateboard ----------------
const rshot = (p, n) => p.page.screenshot({ path: `${RIDE}/${n}.png` });
// the rack of a kind nearest to spawn, and a spot 1.8 m out in front of its middle slot, facing it
const rackNear = (kind) =>
  W(A, ([kind, sx, sz]) => {
    const list = window.__cwru.bikes.racks.list.filter((r) => r.kind === kind);
    list.sort((a, b) => Math.hypot(a.x - sx, a.z - sz) - Math.hypot(b.x - sx, b.z - sz));
    const r = list[0];
    const s = r.slots[Math.floor(r.slots.length / 2)];
    return { i: r.i, n: r.slots.length, x: s.x + Math.sin(s.yaw) * 1.8, z: s.z + Math.cos(s.yaw) * 1.8, yaw: s.yaw, cx: r.x, cz: r.z, name: r.name };
  }, [kind, sp.x, sp.z]);
const filled = (i) => W(A, (i) => window.__cwru.bikes.racks.list[i].full.filter(Boolean).length, i);
const remoteVeh = async () => {
  const aNow = await state(A);
  await tp(B, aNow.x + 4, aNow.z + 3, Math.atan2(4, 3));
  await sleep(1300);
  return W(B, (id) => {
    const p = window.__cwru.net.players().get(id);
    let vis = 0;
    window.__cwru.bikes.group.traverse((o) => {
      if (o.parent === window.__cwru.bikes.group && o.visible) vis++;
    });
    return { veh: p?.veh, anim: p?.anim, vis };
  }, aId);
};
const promptText = () => A.page.evaluate(() => document.body.innerText);

// bike rack: E takes one (slot empties), E docks it back (slot refills)
const br = await rackNear("bike");
console.log("bike rack", br);
await tp(A, br.x, br.z, br.yaw);
await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw + 0.5, 0.3));
await sleep(900);
await rshot(A, "rack-1-bikes");
const bikeFree0 = await filled(br.i);
check("bike rack shows the E Ride bike prompt", /Ride bike/i.test(await promptText()), `free ${bikeFree0}/${br.n}`);
// double-tapped E: the second press must not dock it straight back
await key(A, "e");
await sleep(120);
await key(A, "e");
await sleep(500);
sa = await W(A, () => ({ riding: window.__cwru.player.riding, veh: window.__cwru.player.vehicle }));
const bikeFree1 = await filled(br.i);
check("E takes a bike from the rack (slot empties; a double tap does not undo it)", sa.riding && sa.veh === "bike" && bikeFree1 === bikeFree0 - 1, `${JSON.stringify(sa)} rack ${bikeFree0} -> ${bikeFree1}`);
await rshot(A, "rack-2-took-bike");
check("riding a rack bike near the rack offers Dock bike", /Dock bike/i.test(await promptText()));
await key(A, "e");
await sleep(500);
sa = await W(A, () => ({ riding: window.__cwru.player.riding }));
check("E docks it back (slot refills)", !sa.riding && (await filled(br.i)) === bikeFree0, `rack now ${await filled(br.i)}`);
// crouched at the rack: E still takes one (the prompt showed, but E used to be swallowed)
await tp(A, br.x, br.z, br.yaw);
await sleep(300);
await key(A, "c");
await sleep(500);
await key(A, "e");
await sleep(500);
sa = await W(A, () => ({ riding: window.__cwru.player.riding, veh: window.__cwru.player.vehicle }));
check("E takes a bike while crouched", sa.riding && sa.veh === "bike", JSON.stringify(sa));
await key(A, "e"); // dock it again
await sleep(500);
if (await W(A, () => window.__cwru.player.crawling)) await key(A, "c"); // stand up (riding may have already)
await sleep(300);
check("...and docks it back", !(await W(A, () => window.__cwru.player.riding)) && (await filled(br.i)) === bikeFree0);

// scooter dock
const sr = await rackNear("scooter");
console.log("scooter dock", sr);
// finding one: the HUD points at a dock ~20 m away, and docks / racks are on the map
{
  const ox = sr.x + Math.sin(sr.yaw) * 18, oz = sr.z + Math.cos(sr.yaw) * 18;
  await tp(A, ox, oz, Math.atan2(-(sr.cx - ox), -(sr.cz - oz)));
  await sleep(900);
  const pill = (await A.page.locator("[data-ride-near]").textContent().catch(() => "")) ?? "";
  check("HUD shows the nearby scooters with distance and count", /\d+ scooters?\b/i.test(pill) && /\d+ m/.test(pill), pill);
  await rshot(A, "rack-0-scooters-from-18m");
  const nRacks = await W(A, () => window.__cwru.bikes.racks.list.length);
  check("there are plenty of docks and racks around campus", nRacks >= 24, `${nRacks}`);
}
await tp(A, sr.x, sr.z, sr.yaw);
await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw - 0.6, 0.3));
await sleep(900);
await rshot(A, "rack-3-scooters");
const scFree0 = await filled(sr.i);
await key(A, "e");
await sleep(500);
sa = await W(A, () => ({ riding: window.__cwru.player.riding, veh: window.__cwru.player.vehicle, anim: window.__cwru.player.state.anim }));
check("E takes a scooter from the dock (slot empties)", sa.riding && sa.veh === "scooter" && (await filled(sr.i)) === scFree0 - 1, JSON.stringify(sa));
// taking turns the scooter round (away from the dock) but riding steers relative to the camera: the camera must swing
// behind, or W reads as "pull back" and you reverse into the dock
{
  const c = await W(A, () => {
    const d = window.__cwru.cam.yaw - window.__cwru.player.state.yaw;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  });
  check("camera swings behind the rider after taking from a dock", c < 0.3, `camera ${c.toFixed(2)} rad off the heading`);
  await A.page.keyboard.down("w");
  await sleep(700);
  const v = await W(A, () => window.__cwru.player.bike.v);
  await A.page.keyboard.up("w");
  check("W right after taking rides forward, not backward", v > 0.5, `v ${v.toFixed(2)} m/s`);
  await sleep(300);
}
let rv = await remoteVeh();
check("remote player sees the scooter", rv.veh === "scooter" && rv.anim === "scoot" && rv.vis >= 1, JSON.stringify(rv));
{
  // racks are shared: the other player's dock is one short too (it used to stay full: a duplicate scooter)
  const bn = await W(B, (i) => window.__cwru.bikes.racks.list[i].full.filter(Boolean).length, sr.i);
  check("the other player's dock shows the scooter gone", bn === scFree0 - 1, `B sees ${bn}, A took one of ${scFree0}`);
}
await rshot(B, "scooter-0-remote");
// stand still for portraits: side and back
await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw + Math.PI / 2, 0.12));
await sleep(700);
await rshot(A, "scooter-1-side");
await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw, 0.2));
await sleep(700);
await rshot(A, "scooter-2-back");
// speed on open ground
await tp(A, sp.x, sp.z, open.yaw);
await sleep(400);
await A.page.keyboard.down("w");
await A.page.keyboard.down("Shift");
await sleep(2500);
const scV = await W(A, () => window.__cwru.player.bike.v);
await rshot(A, "scooter-3-riding");
// let go first: riding steers toward the camera, so a sideways camera with W held turns you off the cleared path
await A.page.keyboard.up("Shift");
await A.page.keyboard.up("w");
await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw + 1.3, 0.15));
await sleep(150);
await rshot(A, "scooter-4-riding-side");
await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw, 0.2));
check("scooter speed is between running and the bike", scV > runV + 0.8 && scV < rideV1 - 1, `run ${runV.toFixed(1)}, scooter ${scV.toFixed(1)}, bike ${rideV1.toFixed(1)} m/s`);
await sleep(1500);
// E off away from a rack: it stays parked; then K: the scooter goes home and the board comes out
await key(A, "e");
await sleep(400);
sa = await W(A, () => ({ riding: window.__cwru.player.riding, hud: window.__cwru.bikes.hud() }));
check("E gets off the scooter (it stays parked)", !sa.riding && sa.hud.kind === "scooter" && sa.hud.parkedNear, JSON.stringify(sa));
await sleep(300);
check("next to the parked scooter the prompt says E Ride scooter", /Ride scooter/i.test(await promptText()));
await key(A, "e");
await sleep(500);
sa = await W(A, () => ({ riding: window.__cwru.player.riding, veh: window.__cwru.player.vehicle }));
check("E gets back on it", sa.riding && sa.veh === "scooter", JSON.stringify([sa, await W(A, () => [window.__cwru.ix.now?.label, window.__cwru.bikes.hud(), window.__cwru.player.crawling, window.__cwru.player.state])]));
await key(A, "e");
await sleep(400);

// a bike called onto a raised floor (deck / plaza above the ground) stays up there instead of dropping you below
{
  const deck = await W(A, () => {
    const { world, player } = window.__cwru;
    const v = player.position.clone();
    for (let x = -300; x <= 300; x += 3)
      for (let z = -700; z <= 100; z += 3) {
        const t = world.heightAt(x, z);
        const f = world.floorAt(x, z, t + 4, 0.4);
        if (f - t < 0.7 || f - t > 4) continue;
        v.set(x, f + 0.05, z);
        if (world.collide(v, 0.6, 1.7)) continue;
        let ok = true;
        for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (Math.abs(world.floorAt(x + dx, z + dz, f + 0.3, 0.3) - f) > 0.2) ok = false;
        if (ok) return { x, z, f };
      }
    return null;
  });
  if (!deck) check("found a raised floor to test on", false);
  else {
    await W(A, ([x, z, y]) => {
      window.__cwru.player.teleport(x, z, 0, y);
      window.__cwru.cam.snap(0, 0.3);
    }, [deck.x, deck.z, deck.f]);
    await sleep(600);
    await call(A, "bike");
    await sleep(2800);
    const s = await state(A);
    check("calling the bike on a raised floor keeps you on it", s.riding && Math.abs(s.y - deck.f) < 0.35, `floor ${deck.f.toFixed(2)}, y ${s.y.toFixed(2)}, riding ${s.riding}`);
    await rshot(A, "bike-on-deck");
    if (s.riding) await key(A, "e");
    await sleep(400);
  }
}

// skateboard
await tp(A, sp.x, sp.z, open.yaw);
await sleep(300);
await call(A, "skate");
await sleep(500);
sa = await W(A, () => ({ riding: window.__cwru.player.riding, veh: window.__cwru.player.vehicle, anim: window.__cwru.player.state.anim }));
check("hold E, D, let go: the skateboard, and you ride it", sa.riding && sa.veh === "skate", JSON.stringify(sa));
check("the parked scooter went back to its dock", (await filled(sr.i)) === scFree0, `dock ${await filled(sr.i)}/${sr.n}`);
await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw + Math.PI / 2, 0.12));
await sleep(700);
await rshot(A, "skate-1-side");
await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw - Math.PI / 2, 0.12));
await sleep(500);
await rshot(A, "skate-1b-side-front");
await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw, 0.2));
await sleep(500);
await rshot(A, "skate-2-back");
rv = await remoteVeh();
check("remote player sees the skateboard", rv.veh === "skate" && (rv.anim === "skate" || rv.anim === "push") && rv.vis >= 1, JSON.stringify(rv));
await rshot(B, "skate-0-remote");
await tp(A, sp.x, sp.z, open.yaw);
await sleep(300);
let pushSeen = false;
await A.page.keyboard.down("w");
for (let i = 0; i < 10; i++) {
  await sleep(200);
  if ((await W(A, () => window.__cwru.player.state.anim)) === "push") pushSeen = true;
  if (i === 3) {
    // same: release W while the camera looks sideways, then face forward again
    await A.page.keyboard.up("w");
    await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw + Math.PI / 2, 0.12));
    await sleep(60);
    await rshot(A, "skate-3-push-side");
    await W(A, () => window.__cwru.cam.snap(window.__cwru.player.state.yaw, 0.2));
    await A.page.keyboard.down("w");
  }
  if (i === 6) await rshot(A, "skate-4-push-back");
}
const skV = await W(A, () => window.__cwru.player.bike.v);
check("push-kicks accelerate the board", pushSeen && skV > 3.5, `v ${skV.toFixed(1)} m/s, push anim ${pushSeen}`);
// ollie
const y0 = (await state(A)).y;
await key(A, " ", 60);
let maxUp = 0, boardUp = 0;
for (let i = 0; i < 12; i++) {
  await sleep(40);
  const r = await W(A, () => {
    const { player, bikes } = window.__cwru;
    let by = -99;
    bikes.group.children.forEach((c) => {
      if (c.visible && c.name === "skateboard") by = c.position.y;
    });
    return { y: player.state.y, by };
  });
  if (r.y - y0 > maxUp) {
    maxUp = r.y - y0;
    boardUp = r.by - y0;
  }
  if (i === 4) await rshot(A, "skate-5-ollie");
}
await A.page.keyboard.up("w");
check("Space ollies: you leave the ground and the board comes with you", maxUp > 0.2 && Math.abs(boardUp - maxUp) < 0.05, `peak ${maxUp.toFixed(2)} m, board ${boardUp.toFixed(2)} m`);
await sleep(1200);
await key(A, "e");
await sleep(400);
sa = await W(A, () => ({ riding: window.__cwru.player.riding, kind: window.__cwru.bikes.hud().kind }));
check("E picks the board up", !sa.riding && sa.kind === "none", JSON.stringify(sa));

// ---------------- 1c. E: one target, the one you face ----------------
{
  // park a bike 1.6 m out from a door, stand between the two: facing the door E says Enter, facing the bike E says Ride
  const D = await W(A, () => {
    const { interiors, world, player } = window.__cwru;
    const v = player.position.clone();
    for (const d of interiors.doors()) {
      const x = d.x + d.nx * 1.3, z = d.z + d.nz * 1.3;
      v.set(x, d.y + 0.1, z);
      if (!world.collide(v, 0.5, 1.6) && Math.abs(world.floorAt(x, z, d.y + 0.4, 0.3) - d.y) < 0.15) return d;
    }
    return null;
  });
  if (!D) check("found a door to test E at", false);
  else {
    const inYaw = Math.atan2(D.nx, D.nz); // facing the door
    await W(A, ([x, z, yaw, y]) => {
      window.__cwru.player.teleport(x, z, yaw, y);
      window.__cwru.cam.snap(yaw, 0.2);
      window.__cwru.game.act({ t: "bike" });
    }, [D.x + D.nx * 2.2, D.z + D.nz * 2.2, inYaw, D.y]);
    await sleep(2600);
    const rode = (await state(A)).riding;
    await key(A, "e"); // E by a door while riding gets off, it does not go in
    await sleep(500);
    const s = await W(A, () => ({ riding: window.__cwru.player.riding, inside: window.__cwru.interiors.inside, off: window.__cwru.ix.now?.label ?? "" }));
    check("E on a bike by a door gets off and stays outside", rode && !s.riding && !s.inside, JSON.stringify(s));
    const face = async (yaw) => {
      await W(A, ([x, z, yaw, y]) => {
        window.__cwru.player.teleport(x, z, yaw, y);
        window.__cwru.cam.snap(yaw, 0.2);
      }, [D.x + D.nx * 1.3, D.z + D.nz * 1.3, yaw, D.y]);
      await sleep(500);
      return W(A, () => window.__cwru.ix.now?.label ?? "");
    };
    const a = await face(inYaw), away = await face(inYaw + Math.PI);
    check("E picks the door or the bike by which one you face", /^Enter/.test(a) && /bike/.test(away), `${a} / ${away}`);
    await shot(A, "e-1-bike-by-door");
  }
}

{
  // a parked car (life-cars.ts): at the driver's door E says Drive car, E gets in, the HUD says how to get out, E gets out
  const C = await W(A, () => {
    const { cars, world, player } = window.__cwru;
    const v = player.position.clone(), sp = world.data.spawn;
    const list = cars.list.filter((c) => !c.driver).map((c) => ({ c, d: Math.hypot(c.x - sp.x, c.z - sp.z) })).sort((a, b) => a.d - b.d);
    for (const { c } of list) {
      const s = Math.sin(c.yaw), co = Math.cos(c.yaw), x = c.x - 1.5 * co, z = c.z + 1.5 * s;
      v.set(x, world.heightAt(x, z) + 0.05, z);
      if (!world.collide(v, 0.3, 1.6)) return { i: c.i, x, z, yaw: c.yaw - Math.PI / 2 };
    }
    return null;
  });
  if (!C) check("found a car to test E at", false);
  else {
    await tp(A, C.x, C.z, C.yaw);
    await sleep(700);
    const at = await W(A, () => window.__cwru.ix.now?.label ?? "");
    await key(A, "e");
    await sleep(600);
    const inside = await W(A, () => ({ driving: window.__cwru.cars.driving, anim: window.__cwru.player.state.anim, out: document.body.innerText.includes("Get out") }));
    await shot(A, "e-2-car");
    await key(A, "e");
    await sleep(700);
    const out = await W(A, () => ({ driving: window.__cwru.cars.driving, seated: window.__cwru.player.seated }));
    check("E at a car door: Drive car, E gets in (HUD: Get out), E gets out", at === "Drive car" && inside.driving && inside.anim === "sit" && inside.out && !out.driving && !out.seated, JSON.stringify({ at, inside, out }));
  }
}

// ---------------- 1d. Jab on the move ----------------
// Real player code, stepped at 60 fps outside the render loop, so the distances are exact.
{
  const j = await W(A, ([sx, sz, yaw]) => {
    const { player } = window.__cwru;
    const legs = [];
    player.avatar.root.traverse((o) => o.isSkinnedMesh && legs.push(...o.skeleton.bones));
    // a clear straight 12 m: step along until a plain walk covers its full distance
    let ox = sx, oz = sz;
    // the crouch flag toggles on change, so find the value that leaves you standing
    let crawl = false;
    const run = ({ run = false, jabs = [], T = 2, stopAt = 99 }) => {
      player.teleport(ox, oz, yaw);
      let at = null, max = 0, feet = 0, n = 0, prev = null;
      for (let i = 0; i < T * 60; i++) {
        const t = i / 60;
        const I = { moveX: 0, moveY: t < stopAt ? 1 : 0, run, jump: false, crawl, primary: jabs.some((x) => Math.abs(x - t) < 1 / 120), guard: false, interact: false, grab: false, lookX: 0, lookY: 0, zoom: 0, emote: null, map: false, chat: false, menu: false, device: "keyboard" };
        player.update(1 / 60, I, yaw);
        if (player.crawling) crawl = !crawl;
        max = Math.max(max, player.state.speed);
        if (t >= stopAt && !at) at = { x: player.state.x, z: player.state.z };
        if (player.state.anim === "jab") {
          // how much the joints move while the jab plays: frozen legs barely do
          const now = legs.map((b) => b.quaternion.x);
          if (prev) { feet += now.reduce((s, v, k) => s + Math.abs(v - prev[k]), 0); n++; }
          prev = now;
        } else prev = null;
      }
      const s = player.state;
      return { d: Math.hypot(s.x - ox, s.z - oz), max, after: at ? Math.hypot(s.x - at.x, s.z - at.z) : 0, legs: n ? feet / n : 0 };
    };
    for (let k = 0; k < 20; k++) {
      ox = sx - Math.sin(yaw) * k * 2;
      oz = sz - Math.cos(yaw) * k * 2;
      if (run({ run: true }).d > 8) break;
    }
    const many = [0.5, 0.75, 1, 1.25, 1.5, 1.75];
    return { walk: run({}), walkJab: run({ jabs: many }), sprint: run({ run: true }), sprintJab: run({ run: true, jabs: many }), still: run({ jabs: many, stopAt: 0 }), stop: run({ run: true, jabs: [1], stopAt: 1.1 }) };
  }, [sp.x, sp.z, open.yaw]);
  const r = (n) => n.toFixed(2);
  check("jabbing while walking: no burst, only slightly slower", j.walk.d > 3 && j.walkJab.d < j.walk.d && j.walkJab.d > j.walk.d * 0.75 && j.walkJab.max <= j.walk.max + 0.05, `${r(j.walk.d)} m without, ${r(j.walkJab.d)} m with six jabs`);
  check("jabbing while sprinting: the same", j.sprint.d > 8 && j.sprintJab.d < j.sprint.d && j.sprintJab.d > j.sprint.d * 0.75 && j.sprintJab.max <= j.sprint.max + 0.05, `${r(j.sprint.d)} m without, ${r(j.sprintJab.d)} m with`);
  check("jabbing while standing still does not move you", j.still.d < 0.02, `${r(j.still.d)} m`);
  check("letting go of W mid-jab stops you", j.sprint.d > 8 && j.stop.after < 0.75, `${r(j.stop.after)} m to stop from a sprint`);
  check("the legs keep stepping during a jab on the move", j.walkJab.legs > j.still.legs * 1.15, `joint motion ${j.walkJab.legs.toFixed(3)} moving, ${j.still.legs.toFixed(3)} still`);
  await tp(A, sp.x, sp.z, open.yaw);
}

// ---------------- 2. Spartan Dash ----------------
const dashInfo = await W(A, () => ({ pad: window.__cwru.dash.pad, cps: window.__cwru.dash.checkpoints }));
await tp(A, dashInfo.pad.x + 1, dashInfo.pad.z + 1, 0);
await sleep(600);
const prompt = await A.page.evaluate(() => /start spartan dash/i.test(document.body.innerText));
check("start pad shows the E prompt", prompt);
await shot(A, "dash-1-pad");
await key(A, "e");
await sleep(500);
check("E on the pad starts the countdown", (await W(A, () => window.__cwru.dash.phase)) === "count");
await shot(A, "dash-2-countdown");
await sleep(3000);
check("countdown -> run", (await W(A, () => window.__cwru.dash.phase)) === "run");
for (let i = 0; i < dashInfo.cps.length; i++) {
  const c = dashInfo.cps[i];
  const n = dashInfo.cps[i + 1];
  await tp(A, c.x, c.z, n ? Math.atan2(-(n.x - c.x), -(n.z - c.z)) : 0);
  await sleep(i === 1 ? 600 : 4000);
  if (i === 1) {
    await shot(A, "dash-3-running");
    await sleep(3000);
  }
}
await sleep(500);
const dashEnd = await W(A, () => ({ phase: window.__cwru.dash.phase, best: localStorage.getItem("cwru-dash-v1"), hud: window.__cwru.dash.hud() }));
check("dash finishes after the last checkpoint", dashEnd.phase === "done", `t=${dashEnd.hud?.t?.toFixed(1)}`);
check("personal best saved (foot)", !!dashEnd.best && JSON.parse(dashEnd.best).foot > 0, dashEnd.best);
await shot(A, "dash-4-finish");
await sleep(1500);
const aName = await W(B, (id) => window.__cwru.net.players().get(id)?.name, aId);
const bLine = await W(B, (nm) => window.__cwru.chatLines().map((l) => l.text).filter((t) => t.startsWith(`${nm} finished the Spartan Dash in`) && /\d+:\d+\.\d/.test(t)), aName);
check("finish is announced in the other player's chat", bLine.length > 0, bLine[0] ?? "");
// give up
await W(A, () => window.__cwru.game.act({ t: "dashStart" }));
await sleep(3500);
await A.page.keyboard.down("h");
await sleep(600);
await shot(A, "dash-5-giving-up");
await sleep(700);
await A.page.keyboard.up("h");
const afterH = await W(A, () => window.__cwru.dash.phase);
const controlsOpen = await A.page.evaluate(() => /controls/i.test(document.querySelector("[role=dialog]")?.textContent ?? ""));
check("hold H gives up (and does not open the controls sheet)", afterH === "idle" && !controlsOpen, `phase=${afterH}`);

// ---------------- 3. Tag ----------------
// A faces B, 3 m apart
await tp(A, sp.x, sp.z, 0);
await tp(B, sp.x, sp.z - 3, Math.PI);
await sleep(1500);
await front(A);
await key(A, "t");
await sleep(1200);
const inviteShown = await B.page.locator("[data-tag-invite]").count();
check("T sends a challenge; the other player gets Accept / Not now", inviteShown > 0);
await shot(B, "tag-1-invite");
// (an unfocused window auto-pauses: bring B forward and resume first)
await B.page.bringToFront();
await sleep(300);
if (await B.page.getByRole("button", { name: /^resume$/i }).count()) await B.page.getByRole("button", { name: /^resume$/i }).click();
await sleep(300);
await B.page.getByRole("button", { name: /accept/i }).click({ timeout: 5000 });
await sleep(1500);
const playA = await W(A, (r) => window.__cwru.tag.hud(window.__cwru.net.players()), null);
const playB = await W(B, () => window.__cwru.tag.hud(window.__cwru.net.players()));
check("accept starts a round; inviter is it", playA?.phase === "play" && playB?.phase === "play" && playA.itMe && !playB.itMe, `A:${playA?.it} B:${playB?.it}`);
await shot(A, "tag-2-a-is-it");
await shot(B, "tag-3-b-runs");
await sleep(2200); // start freeze
const bs = await state(B);
await tp(A, bs.x, bs.z + 0.6, 0);
await sleep(700);
const afterHit = await W(B, () => window.__cwru.tag.hud(window.__cwru.net.players()));
const afterHitA = await W(A, () => window.__cwru.tag.hud(window.__cwru.net.players()));
check("touching passes it on", afterHit?.itMe === true && afterHitA?.itMe === false, `B sees it=${afterHit?.it}, A sees it=${afterHitA?.it}`);
await shot(B, "tag-4-b-is-it");
// immediate tag-back is blocked (frozen)
const tb = await state(A);
await tp(B, tb.x, tb.z + 0.5, 0);
await sleep(500);
const tagBack = await W(A, () => window.__cwru.tag.hud(window.__cwru.net.players()));
check("no instant tag-back", tagBack?.itMe === false);
await tp(B, tb.x + 15, tb.z, 0);
// wait for time-up
const left = afterHit?.left ?? 60;
console.log(`waiting ${Math.ceil(left)} s for the round to end...`);
await sleep((left + 3) * 1000);
const endA = await W(A, () => window.__cwru.tag.hud(window.__cwru.net.players()));
const endB = await W(B, () => window.__cwru.tag.hud(window.__cwru.net.players()));
check("round ends with a result", endA?.phase === "over" && endB?.phase === "over" && endA.won === true && endB.won === false, `A: ${endA?.result} / B: ${endB?.result}`);
await shot(A, "tag-5-result-a");
await shot(B, "tag-6-result-b");

// ---------------- 4. Nearby chat ----------------
await tp(A, sp.x, sp.z, 0);
await tp(B, sp.x + 6, sp.z - 6, 0);
await sleep(1500);
await front(A);
await A.page.keyboard.press("Slash");
await sleep(500);
const nearMode = await A.page.locator("[data-near-mode]").count();
check("/ opens nearby chat", nearMode > 0);
await shot(A, "near-1-open");
await A.page.keyboard.type("psst near test");
await A.page.keyboard.press("Enter");
await sleep(1800);
const gotNear = await B.page.evaluate(() => document.body.innerText.includes("psst near test"));
check("near player (8 m) gets nearby chat", gotNear);
await shot(B, "near-2-received");
await tp(B, sp.x + 60, sp.z - 40, 0);
await sleep(2500);
await A.page.keyboard.press("Slash");
await sleep(500);
await A.page.keyboard.type("far away test");
await A.page.keyboard.press("Enter");
await sleep(1800);
const gotFar = await B.page.evaluate(() => document.body.innerText.includes("far away test"));
const nobody = await A.page.evaluate(() => document.body.innerText.includes("Nobody within"));
check("far player (72 m) does not get nearby chat", !gotFar && nobody);
// Enter is still campus chat
await A.page.keyboard.press("Enter");
await sleep(500);
await A.page.keyboard.type("campus wide hello");
await A.page.keyboard.press("Enter");
await sleep(1800);
check("Enter is still campus chat (far player gets it)", await B.page.evaluate(() => document.body.innerText.includes("campus wide hello")));
await shot(A, "near-3-after");

console.log("errors A", A.errors.slice(0, 5));
console.log("errors B", B.errors.slice(0, 5));
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} passed`);
await browser.close();
process.exit(fails.length ? 1 : 0);
