// Run: npx tsx --test tests/lan-move-clock.test.ts
// A guest walks at a steady speed. The host's ticks and the guest's drift apart, so a snapshot holds the guest's
// pose for 0, 1 or 2 of its ticks. Its time must say when the guest was there, not when the host looked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMover } from "../src/game/net/host-move";
import { createInterp, type Pose } from "../src/game/net/interp";

const STEP = 0.216; // blocks per tick, a 4.3 blocks/s walk

function walk(sendsTime: boolean) {
  const pos = { x: 0, y: 64, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; } };
  const mover = createMover(pos, 0);
  const seen = createInterp();
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Guest tick i at 1000 + 50i on the host's clock, 90000 ms ahead on its own. It runs in a frame, so it leaves 0 to
  // 30 ms late, often just as the host ticks.
  const moves = Array.from({ length: 200 }, (_, i) => ({ i, sent: 91000 + 50 * i, arrives: 1000 + 50 * i + 1 + rand() * 30 }));
  const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const speeds: number[] = [];
  let tick = 0, next = 0, last: number | null = null;
  for (let now = 1000; now < 9000; now += 1000 / 60) {
    while (next < moves.length && moves[next].arrives <= now) {
      const m = moves[next++];
      if (mover.move(m.i * STEP, 64, 0, "overworld", 0, tick, false, () => false).ok) mover.stamp(sendsTime ? m.sent : null, m.arrives);
    }
    if (now >= 1000 + tick * 50.3 + 20) {
      tick++;
      seen.push(mover.at() ?? now, now, { x: pos.x, y: pos.y, z: pos.z, yaw: 0, pitch: 0 });
    }
    if (!seen.sample(now, pose)) continue;
    if (last !== null && now > 2000) speeds.push((pose.x - last) * 60);
    last = pose.x;
  }
  speeds.sort((a, b) => a - b);
  return { low: speeds[Math.floor(speeds.length * 0.05)], high: speeds[Math.floor(speeds.length * 0.95)] };
}

test("a steady walk plays back steady when the guest sends its tick time", () => {
  const { low, high } = walk(true);
  assert.ok(low > 4.2 && high < 4.45, `speed p5 ${low.toFixed(2)} p95 ${high.toFixed(2)}`);
});

test("an older guest without a tick time is timed by arrival, not by the host tick", () => {
  const { low, high } = walk(false);
  assert.ok(low > 2.5 && high < 6.5, `speed p5 ${low.toFixed(2)} p95 ${high.toFixed(2)}`);
});

test("a position the host set itself keeps no guest time", () => {
  const pos = { x: 0, y: 64, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; } };
  const mover = createMover(pos, 0);
  assert.equal(mover.at(), undefined);
  mover.move(1, 64, 0, "overworld", 0, 1, false, () => false);
  mover.stamp(500, 10500);
  assert.equal(mover.at(), 10500);
  mover.teleport(100, 64, 0, "overworld", 2);
  assert.equal(mover.at(), undefined);
});

test("two poses stamped almost together cannot throw a player far past the newest one", () => {
  // sentAt comes from the sender, so a modified client can make the gap tiny and the speed huge
  const interp = createInterp();
  const out: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  interp.push(1000, 1000, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  interp.push(1001, 1001, { x: 0.3, y: 0, z: 0, yaw: 0, pitch: 0 });
  assert.ok(interp.sample(1400, out));
  assert.ok(out.x <= 0.3 * 3 + 1e-9, `drawn at ${out.x}`);
});
