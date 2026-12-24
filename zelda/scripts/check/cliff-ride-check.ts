// Cliffwatch knot ride on the real terrain: the lines carry Wren up, a catch at the top is refused, the ride stays clear
// of the rock, and the ledge is the only footing to come back to.
// Run from zelda/:  node --experimental-strip-types --import ./scripts/trials/register.mjs scripts/check/cliff-ride-check.ts
export {};
const ctx2d: unknown = new Proxy({}, {
  get: (_t, k) => (typeof k === "string" && k.startsWith("create") ? () => ({ addColorStop() {} }) : () => {}),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }) };

const THREE = await import("three");
const SRC = "../../src/app/"; // a non-literal path keeps tsc from rejecting the .ts extension node needs
const { GRAVITY, PLAYER } = (await import(SRC + "contracts.ts")) as typeof import("../../src/app/contracts");
const { createWorld } = (await import(SRC + "world.ts")) as typeof import("../../src/app/world");
const { createLandmarks } = (await import(SRC + "landmarks.ts")) as typeof import("../../src/app/landmarks");
const { planCliffTrial } = (await import(SRC + "landmark-trial-cliff.ts")) as typeof import("../../src/app/landmark-trial-cliff");
const { createThread, rideStep } = (await import(SRC + "thread.ts")) as typeof import("../../src/app/thread");

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) fails++;
  console.log(`${cond ? "ok  " : "FAIL"} ${msg}`);
};

const world = createWorld(1337);
const look = { uniforms: { uTime: { value: 0 }, uFogNear: { value: 50 }, uFogFar: { value: 400 } }, glsl: "", toon: () => new THREE.MeshLambertMaterial(), patch: (m: unknown) => m } as never;
const lm = createLandmarks(new THREE.Scene(), world, look, "high") as unknown as { towers: { front: { x: number; y: number; z: number } }[]; anchors: import("../../src/app/contracts").ThreadAnchor[] };
const P = planCliffTrial(world, lm.towers[0].front as never);
const knots = [0, 1, 2].map((i) => lm.anchors.find((a) => a.id === `cliff:knot${i}`)!);
const ledge = P.teach.geometry.ledge, edge = P.edge;
ok(knots.every((k) => k?.steep === true), "the three cliff knots are registered as cliff lines");

// without the flag the old rule turns the ride round: it goes down
{
  const a = knots[1].pos, b = knots[2].pos;
  const old = { s: 5, dir: 1 as 1 | -1, v: 4 }, now = { s: 5, dir: 1 as 1 | -1, v: 4 };
  for (let i = 0; i < 30; i++) { rideStep(old, a, b, 1 / 60, false); rideStep(now, a, b, 1 / 60, true, true); }
  ok(old.dir === -1 && old.s < 5, `plain line: the ride turns downhill (s 5 -> ${old.s.toFixed(1)})`);
  ok(now.dir === 1 && now.s > 6, `cliff line: the ride climbs, even when exhausted (s 5 -> ${now.s.toFixed(1)})`);
}

const btn = () => ({ down: false, pressed: false, released: false, held: 0 });
function harness() {
  const th = createThread(new THREE.Scene(), world, look);
  const player = {
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, mode: "ground", lockId: -1, exhausted: false,
    lanternPos: new THREE.Vector3(), aimOrigin: new THREE.Vector3(), aimDir: new THREE.Vector3(),
  };
  const input = { btn: { thread: btn(), jump: btn() } };
  const ctx = {
    dt: 1 / 60, realDt: 1 / 60, time: 0, world, input, player, enemies: [], env: { daylight: 1 },
    camera: new THREE.PerspectiveCamera(60, 1, 0.1, 500),
    combat: { strike() {}, shoot() {} }, fx: { burst() {}, trail() {} },
    progress: { wickOil: 0, seeds: 0, powers: [], hintsSeen: [], glimmersSpent: 0 }, anchors: lm.anchors,
  };
  const frame = () => {
    ctx.time += 1 / 60;
    const ev = th.update(ctx as never);
    input.btn.thread.pressed = false;
    return ev;
  };
  const tap = (p: { x: number; y: number; z: number }) => {
    player.aimDir.set(p.x - player.aimOrigin.x, p.y - player.aimOrigin.y, p.z - player.aimOrigin.z).normalize();
    input.btn.thread.pressed = true;
    frame();
  };
  return { th, player, frame, tap };
}

// stand on the lip, thread knot 2 and knot 1 (what the playthrough did), then step off
function stepOff(speed: number) {
  const H = harness();
  H.player.pos.set(edge.x - 0.5, world.heightAt(edge.x - 0.5, edge.z), edge.z);
  H.player.lanternPos.copy(H.player.pos).y += 1.2;
  H.player.aimOrigin.copy(H.player.pos).y += 1.6;
  H.tap(knots[2].pos);
  H.tap(knots[1].pos);
  const linked = H.th.state.used === 1;
  const ox = knots[0].pos.x - edge.x, oz = knots[0].pos.z - edge.z, ol = Math.hypot(ox, oz);
  H.player.mode = "air";
  H.player.vel.set((ox / ol) * speed, 0, (oz / ol) * speed);
  for (let i = 0; i < 240 && !H.th.state.ride.on; i++) {
    H.player.vel.y -= GRAVITY * PLAYER.fallGravityMul / 60;
    H.player.pos.addScaledVector(H.player.vel, 1 / 60);
    H.frame();
  }
  return { H, linked };
}

{
  const { H, linked } = stepOff(3);
  ok(linked, "knot 2 and knot 1 link from the lip");
  const ride = H.th.state.ride;
  ok(ride.on, "stepping off the lip catches the line on the way down");
  if (ride.on) {
    const start = ride.pos.y;
    let minClear = Infinity, lastY = start, down = 0, peak = start;
    for (let i = 0; i < 600 && ride.on; i++) {
      H.frame();
      if (!ride.on) break;
      if (ride.pos.y < lastY - 0.05 && i > 40) down++; // the first meters ease from the catch into the hang
      lastY = ride.pos.y;
      peak = Math.max(peak, ride.pos.y);
      // the middle of the ride, away from the two ends where she swings out and back
      if (ride.t > 0.2 && ride.t < 0.75) minClear = Math.min(minClear, ride.pos.y - world.heightAt(ride.pos.x, ride.pos.z));
    }
    ok(!ride.on && down === 0 && peak >= start + 4, `the ride climbs to the top: ${start.toFixed(1)} -> ${peak.toFixed(1)} m`);
    ok(minClear > 1, `Wren hangs clear of the rock (least height over the face below: ${minClear.toFixed(1)} m)`);
  }
}

// running and jumping off carry Wren meters out; one fall gives one ride, and the ledge arms the line again
for (const speed of [6, 9, 12]) {
  const { H } = stepOff(speed);
  ok(H.th.state.ride.on, `caught when leaving the lip at ${speed} m/s`);
  for (let i = 0; i < 900 && H.th.state.ride.on; i++) H.frame();
  const fall = () => {
    H.player.mode = "air";
    H.player.pos.set(knots[2].pos.x + 6, knots[2].pos.y - 9, knots[2].pos.z);
    for (let i = 0; i < 40; i++) H.frame(); // past the grab cooldown
    return H.th.state.ride.on;
  };
  ok(!fall(), "falling again after the ride does not repeat it");
  H.player.mode = "ground";
  H.player.pos.set(ledge.x, ledge.y, ledge.z);
  H.frame();
  ok(fall(), "back on the ledge, the same line catches again");
}

// a catch at the top end would only lower Wren into the hang, so there is none
{
  const H = harness();
  H.player.pos.set(edge.x - 0.5, world.heightAt(edge.x - 0.5, edge.z), edge.z);
  H.player.lanternPos.copy(H.player.pos).y += 1.2;
  H.player.aimOrigin.copy(H.player.pos).y += 1.6;
  H.tap(knots[2].pos);
  H.tap(knots[1].pos);
  H.player.mode = "air";
  H.player.pos.set(knots[2].pos.x, knots[2].pos.y - 2, knots[2].pos.z);
  H.frame();
  ok(!H.th.state.ride.on, "no catch at the top of a cliff line");
}

// footing: the ledge is flat; the old fall respawn beside the foot knot had nothing under it
{
  const slope = (x: number, z: number) => Math.atan(Math.hypot(world.heightAt(x + 0.5, z) - world.heightAt(x - 0.5, z), world.heightAt(x, z + 0.5) - world.heightAt(x, z - 0.5))) * 180 / Math.PI;
  ok(slope(ledge.x, ledge.z) < 35, `the ledge can be stood on (${slope(ledge.x, ledge.z).toFixed(0)} deg)`);
  const k0 = knots[0].pos, k1 = knots[1].pos;
  const dx = k0.x - k1.x, dz = k0.z - k1.z, l = Math.hypot(dx, dz);
  const x = k0.x + (dx / l) * 1.2, z = k0.z + (dz / l) * 1.2, gap = P.test.geometry.baseY - world.heightAt(x, z);
  ok(gap > 5, `(old respawn at the foot knot stood ${gap.toFixed(0)} m above the ground)`);
}

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
