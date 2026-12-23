// The Windward targets can be shot: with the real terrain, landmarks, trees and rocks, no tree or rock stands between
// the places Wren shoots from and the targets.
// Run from zelda/:  node --experimental-transform-types --import ./scripts/trials/register.mjs scripts/check/windward-range-check.ts
export {};
const ctx2d: unknown = new Proxy({}, {
  get: (_t, k) => (typeof k !== "string" ? undefined
    : k.startsWith("create") ? () => ({ addColorStop() {} })
      : k === "getImageData" ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
        : () => {}),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }) };

const THREE = await import("three");
const SRC = "../../src/app/"; // a non-literal path keeps tsc from rejecting the .ts extension node needs
const { createWorld } = (await import(SRC + "world.ts")) as typeof import("../../src/app/world");
const { createLandmarks } = (await import(SRC + "landmarks.ts")) as typeof import("../../src/app/landmarks");
const { TreeSystem } = (await import(SRC + "nature-trees.ts")) as typeof import("../../src/app/nature-trees");
const { PropSystem } = (await import(SRC + "nature-props.ts")) as typeof import("../../src/app/nature-props");
const { makePlaceEnv } = (await import(SRC + "nature-util.ts")) as typeof import("../../src/app/nature-util");
const { planBluffTrial } = (await import(SRC + "landmark-trial-bluff.ts")) as typeof import("../../src/app/landmark-trial-bluff");

const world = createWorld(1337);
const look = { uniforms: { uTime: { value: 0 }, uFogNear: { value: 50 }, uFogFar: { value: 400 } }, glsl: "", toon: () => new THREE.MeshLambertMaterial(), patch: (m: unknown) => m } as never;
createLandmarks(new THREE.Scene(), world, look, "high");
const env = makePlaceEnv(world), group = new THREE.Group();
new TreeSystem(group, look).place(env);
new PropSystem(group, look).place(env);

const BLUFF = { x: -140, z: -430 };
const P = planBluffTrial(world, BLUFF.x, BLUFF.z);
const hit = { hit: false, dist: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), kind: "terrain" as const, box: null as null | { owner: string } };
const eye = (x: number, y: number, z: number) => ({ x, y: y + 1.5, z });
const from = {
  "pier": eye(P.pier.x, P.pier.top, P.pier.z),
  "pier left": eye(P.pier.x - 4, P.pier.top, P.pier.z),
  "pier right": eye(P.pier.x + 4, P.pier.top, P.pier.z),
  "5 m out": eye(P.pier.x, world.heightAt(P.pier.x, P.pier.z - 5), P.pier.z - 5),
};
const decks = { "near deck": eye(P.pier.x, P.test.nearDeck.top, P.test.nearDeck.z) };

let fails = 0;
function shots(origins: Record<string, { x: number; y: number; z: number }>, targets: { id: string; x: number; y: number; z: number }[]) {
  for (const [name, o] of Object.entries(origins)) {
    const blocked: string[] = [];
    for (const t of targets) {
      const dx = t.x - o.x, dy = t.y - o.y, dz = t.z - o.z, len = Math.hypot(dx, dy, dz);
      if (world.raycast(o.x, o.y, o.z, dx / len, dy / len, dz / len, len - 1.2, hit as never, false) && hit.box?.owner.startsWith("nature:")) blocked.push(`${t.id} by ${hit.box.owner} at ${hit.dist.toFixed(0)} m`);
    }
    if (blocked.length) fails++;
    console.log(`${blocked.length ? "FAIL" : "ok  "} ${name} -> ${targets.map((t) => t.id).join(", ")}${blocked.length ? ": " + blocked.join("; ") : ""}`);
  }
}
shots(from, P.teach.targets);
shots(from, P.test.chainTargets);
shots(decks, [...P.test.chainTargets, P.test.farTarget, ...P.bonus.targets]);

const standing = [...world.near(P.pier.x, P.pier.z - 45, 75)].filter((b) => b.owner.startsWith("nature:")
  && Math.abs((b.minX + b.maxX) / 2 - P.pier.x) < 14 && (b.minZ + b.maxZ) / 2 < P.pier.z + 4 && (b.minZ + b.maxZ) / 2 > P.pier.z - 90);
console.log(`trunks and rocks on the range: ${standing.length}`);
if (standing.length) fails++;
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
