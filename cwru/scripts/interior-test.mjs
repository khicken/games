// End-to-end check of building interiors: walk into Kelvin Smith Library and a generic building and back out,
// order coffee at the KSL counter, check walls hold, the floor holds (never into the void), remote players show only
// in the same space, a bike can't ride in, and measure fps / draw calls outside vs inside.
// usage: node scripts/interior-test.mjs [baseUrl] [shotDir]   (default http://localhost:3204/cwru shots/interiors)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { auditAll } from "./interior-audit.mjs";

const BASE = process.argv[2] || "http://localhost:3204/cwru";
const OUT = process.argv[3] || "shots/interiors";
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
  await page.goto(`${BASE}?room=${room}&t=13&w=clear`);
  await page.waitForTimeout(2500);
  await page.locator("input").first().fill(name).catch(() => {});
  await page.getByRole("button", { name: /play/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const W = (p, f, arg) => p.page.evaluate(f, arg);
const info = (p) => W(p, () => ({ ...window.__cwru.interiors.info(), y: window.__cwru.player.state.y, x: window.__cwru.player.state.x, z: window.__cwru.player.state.z, prompt: window.__cwru.interiors.prompt(), held: window.__cwru.player.state.held }));
const hold = async (p, k, ms) => {
  await p.page.keyboard.down(k);
  await sleep(ms);
  await p.page.keyboard.up(k);
};
const front = async (p) => {
  await p.page.bringToFront();
  await sleep(250);
  const r = p.page.getByRole("button", { name: /^resume$/i });
  if (await r.count()) await r.click();
  await sleep(250);
};
const shot = (p, n) => p.page.screenshot({ path: `${OUT}/${n}.png` });
const fps = (p) =>
  W(p, () =>
    new Promise((r) => {
      let n = 0;
      const t0 = performance.now();
      const f = () => {
        n++;
        if (performance.now() - t0 < 2000) requestAnimationFrame(f);
        else {
          const i = window.__cwru.render.renderer.info.render;
          r({ fps: Math.round(n / 2), calls: i.calls, tris: i.triangles });
        }
      };
      requestAnimationFrame(f);
    }),
  );
// stand 3 m out from a door, facing it, camera behind
const atDoor = (p, d, back = 3) =>
  W(p, ([d, back]) => {
    const yaw = Math.atan2(d.nx, d.nz); // facing -n, into the door
    window.__cwru.player.teleport(d.x + d.nx * back, d.z + d.nz * back, yaw);
    window.__cwru.cam.snap(yaw, 0.2);
  }, [d, back]);
// inside: stand at local (lx, lz) facing local yaw (0 = toward the entrance, PI = into the room)
const atLocal = (p, lx, lz, lyaw = Math.PI, y = 0) =>
  W(p, ([lx, lz, lyaw, y]) => {
    const it = window.__cwru.interiors;
    const w = it.toWorld(lx, lz);
    const d = it.doors().find((q) => q.bid === it.info().bid);
    const yaw = Math.atan2(-d.nx, -d.nz) + lyaw;
    window.__cwru.player.teleport(w[0], w[1], yaw, 420 + y + 0.05);
    window.__cwru.cam.snap(yaw, 0.2);
  }, [lx, lz, lyaw, y]);
// sample the player's height for a while: in a pocket the feet must stay on the floor (never fall into the void)
const steadyFloor = async (p, ms = 1200) => {
  let lo = Infinity, hi = -Infinity;
  for (let t = 0; t < ms; t += 150) {
    const i = await info(p);
    lo = Math.min(lo, i.local[1]);
    hi = Math.max(hi, i.local[1]);
    await sleep(150);
  }
  return { lo, hi };
};
const inRect = (i, m = 0.05) => i.local[0] > i.x0 - m && i.local[0] < i.x1 + m && i.local[2] > -m && i.local[2] < i.d + m;

const room = "int-" + Math.random().toString(36).slice(2, 7);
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

const doors = await W(A, () => window.__cwru.interiors.doors());
check("doors registered", doors.length > 50, `${doors.length} buildings with an entrance`);
const ksl = doors.find((d) => d.landmark === "ksl");
check("KSL has a door", !!ksl, ksl ? ksl.name : "");

// perf outside (spawn view)
const sp = await W(A, () => window.__cwru.world.data.spawn);
await W(A, (sp) => {
  window.__cwru.player.teleport(sp.x, sp.z, sp.yaw);
  window.__cwru.cam.snap(sp.yaw, 0.25);
}, sp);
await sleep(1500);
const perfOut = await fps(A);
console.log("perf outside", perfOut);

// ---- KSL: walk in through the door ----
await atDoor(A, ksl, 2);
await sleep(600);
let i0 = await info(A);
check("door prompt outside KSL", /^Enter /.test(i0.prompt ?? ""), i0.prompt);
await shot(A, "00-ksl-door");
await A.page.keyboard.down("w");
for (let t = 0; t < 40 && !(await info(A)).inside; t++) await sleep(100);
await A.page.keyboard.up("w");
await sleep(900);
let i1 = await info(A);
check("walked into KSL", i1.inside && i1.theme === "library", `${i1.title} (${i1.theme})`);
check("KSL: inside the footprint", i1.inFootprint && inRect(i1), `local ${i1.local.map((v) => v.toFixed(2))}`);
let f1 = await steadyFloor(A);
check("KSL: standing on the floor", f1.lo > -0.05 && f1.hi < 0.6, `y ${f1.lo.toFixed(2)}..${f1.hi.toFixed(2)}`);
await shot(A, "01-ksl-entry");
const perfKsl = await fps(A);
console.log("perf inside KSL", perfKsl);
// walls hold: run at the side wall for 3 s
await atLocal(A, 0, 5, -Math.PI / 2); // facing local +x
await hold(A, "w", 3000);
let i2 = await info(A);
check("KSL: wall stops you", inRect(i2) && i2.local[0] < i2.x1, `x ${i2.local[0].toFixed(2)} < ${i2.x1}`);
f1 = await steadyFloor(A, 600);
check("KSL: still on the floor at the wall", f1.lo > -0.05, `y ${f1.lo.toFixed(2)}`);
// order coffee at the counter
const sts = await W(A, () => window.__cwru.interiors.stations());
const cof = sts.find((s) => s.kind === "coffee");
check("KSL: coffee counter", !!cof);
if (cof) {
  await atLocal(A, cof.x, cof.z + 0.3, 0); // facing the counter (toward the entrance)
  await sleep(400);
  const lp = await W(A, () => window.__cwru.life.prompt());
  check("KSL: coffee prompt", /coffee/i.test(lp?.label ?? ""), lp?.label);
  await shot(A, "02-ksl-coffee");
  await hold(A, "e", 80);
  await sleep(500);
  const h = (await info(A)).held;
  check("KSL: got coffee", h === "coffee", h);
}
await atLocal(A, -3, Math.min(14, i1.d - 3), Math.PI);
await sleep(500);
await shot(A, "03-ksl-stacks");
// remote visibility: Bob outside cannot see Alice, then Bob enters KSL and can
// (a background tab doesn't run its frame loop: bring Bob forward while he looks)
await front(B);
await sleep(1500);
const visOut = await W(B, (id) => window.__cwru.remotes.get(id)?.avatar.root.visible, aId);
check("remote inside hidden from outside", visOut === false, String(visOut));
await W(B, (bid) => window.__cwru.interiors.enter(bid), ksl.bid);
await sleep(1500);
const visIn = await W(B, (id) => window.__cwru.remotes.get(id)?.avatar.root.visible, aId);
check("remote visible in the same interior", visIn === true, String(visIn));
await shot(B, "03b-ksl-bob-sees-alice");
await W(B, () => window.__cwru.interiors.exit());
await front(A);
// walk out: face the entrance and go
await atLocal(A, 0, 3.2, 0);
await A.page.keyboard.down("w");
for (let t = 0; t < 40 && (await info(A)).inside; t++) await sleep(100);
await A.page.keyboard.up("w");
await sleep(900);
let i3 = await info(A);
const dOut = Math.hypot(i3.x - ksl.x, i3.z - ksl.z);
check("walked out of KSL", !i3.inside && dOut < 4 && Math.abs(i3.y - ksl.y) < 1.5, `${dOut.toFixed(1)} m from the door, y ${i3.y.toFixed(2)} (door ${ksl.y.toFixed(2)})`);
await sleep(600);
check("no instant re-entry", !(await info(A)).inside);

// ---- a generic building: press E at its main door (doors-test checks that every side door lets you back out at itself) ----
const gen = await W(A, (sp) => {
  const it = window.__cwru.interiors;
  const B = new Map(window.__cwru.world.data.buildings.map((b) => [b.id, b]));
  const list = it.doors().filter((d) => d.main && !d.landmark && B.get(d.bid)?.kind !== "dorm" && B.get(d.bid)?.kind !== "house");
  list.sort((a, b) => Math.hypot(a.x - sp.x, a.z - sp.z) - Math.hypot(b.x - sp.x, b.z - sp.z));
  return list[0];
}, sp);
check("generic building door", !!gen, gen ? `${gen.name || gen.bid}` : "");
await atDoor(A, gen, 1.6);
await sleep(500);
await hold(A, "e", 80);
await sleep(1200);
let g1 = await info(A);
check("E at the door: inside", g1.inside, `${g1.title} (${g1.theme})`);
check("generic: inside the footprint", g1.inFootprint && inRect(g1), `local ${g1.local.map((v) => v.toFixed(2))}`);
let gf = await steadyFloor(A);
check("generic: standing on the floor", gf.lo > -0.05 && gf.hi < 0.6, `y ${gf.lo.toFixed(2)}..${gf.hi.toFixed(2)}`);
await shot(A, "04-generic-lobby");
const perfGen = await fps(A);
console.log("perf inside generic", perfGen);
await A.page.keyboard.down("w");
await sleep(3500);
await A.page.keyboard.up("w");
g1 = await info(A);
gf = await steadyFloor(A, 600);
check("generic: walking stays in the room", inRect(g1) && gf.lo > -0.05, `local ${g1.local.map((v) => v.toFixed(2))}`);
await shot(A, "05-generic-deeper");
await atLocal(A, 0, 1.6, 0);
await sleep(300);
const ep = (await info(A)).prompt;
check("exit prompt by the door", /exit/i.test(ep ?? ""), ep);
await hold(A, "e", 80);
await sleep(1000);
g1 = await info(A);
// you leave by the door you stand at, which may not be the one you came in by
const genOut = await W(A, (bid) => window.__cwru.interiors.doors().filter((d) => d.bid === bid), gen.bid);
const genD = Math.min(...genOut.map((d) => Math.hypot(g1.x - d.x, g1.z - d.z)));
check("E at the exit: back outside", !g1.inside && genD < 4, `${genD.toFixed(1)} m from a door`);

// ---- no riding in ----
await atDoor(A, gen, 6);
await W(A, () => window.__cwru.player.ride(true));
await sleep(300);
await A.page.keyboard.down("w");
await sleep(2500);
await A.page.keyboard.up("w");
const rb = await W(A, () => ({ inside: window.__cwru.interiors.inside, riding: window.__cwru.player.riding }));
check("riding a bike never enters", !rb.inside, JSON.stringify(rb));
await W(A, () => window.__cwru.player.ride(false));

// ---- every building with its own rooms: build it, stand on its floor by the door, and leave ----
const own = [
  ["ksl"], ["tink"], ["thwing"], ["pbl"], ["severance"], ["strosacker"], ["amasa"], ["cma"], ["leutner"], ["fribley"], ["veale"], ["sears"], ["nord"], ["adelbert"], ["clark"], ["cmnh"], ["cbg"], ["moca"],
  [/^allen memorial/i],
  [/^schmitt/i], [/^rockefeller b/i], [/harkness memorial chapel/i], [/church of the covenant/i], [/^wyant/i], [/^hovorka/i], [/^sears library/i], [/^bingham/i], [/^guilford/i], [/susi/i], [/^smith house/i], [/gund/i],
];
for (const [key] of own) {
  const d = doors.find((q) => (typeof key === "string" ? q.landmark === key : key.test(q.name ?? "")));
  if (!d) {
    check(`${key}: has a door`, false);
    continue;
  }
  const ms = await W(A, (bid) => {
    const t0 = performance.now();
    window.__cwru.interiors.enter(bid);
    return Math.round(performance.now() - t0);
  }, d.bid);
  await sleep(700);
  const t = await info(A);
  const f = await steadyFloor(A, 450);
  await W(A, () => window.__cwru.interiors.exit());
  await sleep(500);
  const out = await info(A);
  check(`${t.title ?? key}: in and out`, t.inside && inRect(t) && f.lo > -0.05 && f.hi < 0.6 && /exit/i.test(t.prompt ?? "") && !out.inside && out.y < 300, `${ms} ms, ${t.prompt}`);
}
// stairs: walk into the room from the bottom step and end up upstairs (secs: long enough to walk the whole flight at 1.8 m/s;
// PBL's is 1.2 m to the first step and a 9 m run, 5.7 s, so 5 s only passed when sampling was slow)
for (const [lm, name, lx, lz, secs, top] of [["adelbert", "", 0, 5.5, 5, 3.8], ["tink", "", -18.3, 8.4, 8, 4], ["pbl", "", -8.8, 24.8, 7, 4.2], ["", "hovorka", 7.6, 4, 5, 4], ["", "allen memorial", 0, 4.6, 5, 4.2]]) {
  const d = doors.find((q) => (lm ? q.landmark === lm : new RegExp(name, "i").test(q.name ?? "")));
  await W(A, (bid) => window.__cwru.interiors.enter(bid), d.bid);
  await sleep(500);
  await atLocal(A, lx, lz, Math.PI);
  await sleep(300);
  let hi = -9;
  await A.page.keyboard.down("w");
  for (let i = 0; i < secs * 5; i++) {
    await sleep(200);
    hi = Math.max(hi, (await info(A)).local[1]);
  }
  await A.page.keyboard.up("w");
  check(`${lm || name}: stairs go up`, hi > top - 0.3, `${hi.toFixed(2)} m`);
}

// ---- nothing just stops: every room walked on its colliders (scripts/interior-audit.mjs says what it looks for) ----
const audit = await auditAll(A.page);
const bad = audit.filter((r) => r.issues.length);
for (const r of bad) for (const [k, x, z, y, note] of r.issues) console.log(`  ${r.name || r.bid}: ${k} at ${x}, ${z}, y ${y}: ${note}`);
check(`${audit.length} rooms: no dead ends, dead doors, drops or rooms out of reach`, bad.length === 0, `${bad.length} with something to fix`);

// ---- screenshots of the landmark interiors ----
const tours = [
  ["tink", "06-tink", 0, 6],
  ["severance", "07-severance-foyer", 0, 3],
  ["severance", "08-severance-hall", 0, 12],
  ["pbl", "09-pbl-atrium", 0, 4],
  ["amasa", "10-amasa-chapel", 0, 3],
  ["cma", "11-cma-gallery", 0, 4],
];
for (const [lm, name, lx, lz] of tours) {
  const d = doors.find((q) => q.landmark === lm);
  if (!d) {
    check(`${lm}: has a door`, false);
    continue;
  }
  await W(A, (bid) => window.__cwru.interiors.enter(bid), d.bid);
  await atLocal(A, lx, lz, Math.PI);
  await sleep(1200);
  const t = await info(A);
  const f = await steadyFloor(A, 600);
  check(`${lm}: inside, on the floor`, t.inside && f.lo > -0.05 && inRect(t), `${t.title} (${t.theme}) ${t.x1 - t.x0}x${t.d} m, ${t.boxes} colliders`);
  await shot(A, name);
}
const strosacker = await W(A, () => {
  const B = window.__cwru.world.data.buildings;
  const d = window.__cwru.interiors.doors();
  return d.find((q) => q.landmark === "strosacker" || /strosacker/i.test(q.name)) ?? d.find((q) => /auditorium/i.test(q.name));
});
if (strosacker) {
  await W(A, (bid) => window.__cwru.interiors.enter(bid), strosacker.bid);
  await atLocal(A, 0, 8, 0);
  await sleep(1200);
  const t = await info(A);
  check("lecture hall", t.inside && t.theme === "lecture", `${t.title} (${t.theme})`);
  await shot(A, "12-lecture-hall");
}
const perfSev = await (async () => {
  const d = doors.find((q) => q.landmark === "severance");
  await W(A, (bid) => window.__cwru.interiors.enter(bid), d.bid);
  await atLocal(A, 0, 10, Math.PI);
  await sleep(800);
  return fps(A);
})();
console.log("perf inside Severance", perfSev);
await W(A, () => window.__cwru.interiors.exit());
await sleep(800);
const back = await info(A);
check("outside again after the tour", !back.inside && back.y < 300);

const errs = [...A.errors, ...B.errors];
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(JSON.stringify({ perfOut, perfKsl, perfGen, perfSev }));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
