// The Spire checkpoint: only with the barrier down, on the arena floor, clear of props and outside the Warden's wake ring.
// Run from zelda/:  node --experimental-strip-types --import ./scripts/trials/register.mjs scripts/check/spire-gate-check.ts
export {};
const ctx2d: unknown = new Proxy({}, {
  get: (_t, k) => (typeof k === "string" && k.startsWith("create") ? () => ({ addColorStop() {} }) : () => {}),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }) };

const THREE = await import("three");
const SRC = "../../src/app/"; // a non-literal path keeps tsc from rejecting the .ts extension node needs
const { newQuest } = (await import(SRC + "state.ts")) as typeof import("../../src/app/state");
const { createWorld } = (await import(SRC + "world.ts")) as typeof import("../../src/app/world");
const { createLandmarks } = (await import(SRC + "landmarks.ts")) as typeof import("../../src/app/landmarks");

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) fails++;
  console.log(`${cond ? "ok  " : "FAIL"} ${msg}`);
};

const world = createWorld(1337);
const look = { uniforms: { uTime: { value: 0 }, uFogNear: { value: 50 }, uFogFar: { value: 400 } }, glsl: "", toon: () => new THREE.MeshLambertMaterial(), patch: (m: unknown) => m } as never;
const lm = createLandmarks(new THREE.Scene(), world, look, "high") as unknown as import("../../src/app/contracts").LandmarksV2;
const centre = new THREE.Vector3(), gate = new THREE.Vector3();
ok(lm.targetPos({ kind: "spire" }, centre), "the arena centre is known");

lm.load(newQuest(), []);
ok(!lm.spireGate(centre, 38, gate), "no Spire checkpoint while the barrier stands");

const q = newQuest();
q.barrierDown = true;
q.stage = "spire";
q.beacons = [true, true, true, true];
lm.load(q, []);
ok(lm.spireGate(centre, 38, gate), "with the barrier down, a fall in the arena has a checkpoint");
const d = Math.hypot(gate.x - centre.x, gate.z - centre.z);
ok(d > 26 + 2 && d < 38, `it is outside the Warden's 26 m wake ring (${d.toFixed(1)} m)`);
ok(Math.abs(gate.y - centre.y) < 1, `on the arena floor (${(gate.y - centre.y).toFixed(2)} m from it)`);
const solid = [...world.near(gate.x, gate.z, 0.6)].filter((b) => b.maxY > gate.y + 0.4 && b.minY < gate.y + 1.8
  && b.minX < gate.x + 0.4 && b.maxX > gate.x - 0.4 && b.minZ < gate.z + 0.4 && b.maxZ > gate.z - 0.4);
ok(solid.length === 0, `nothing solid where Wren stands${solid.length ? ": " + solid.map((b) => b.owner).join(", ") : ""}`);
ok(!lm.spireGate({ x: centre.x, y: centre.y - 60, z: centre.z } as never, 60, gate), "a death far below the summit keeps the old checkpoint");
ok(!lm.spireGate({ x: -140, y: centre.y, z: -430 } as never, 60, gate), "a death elsewhere keeps the old checkpoint");

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
