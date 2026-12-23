import assert from "node:assert/strict";
import { test } from "node:test";
import { PLAYER_R, type Box } from "../src/shared/contracts";
import { blocked, move, solidOf, type Solid } from "../src/shared/physics";
import { MAPS } from "../src/maps";
import { walk } from "../src/game/walk";

const STEP = 5.2 / 60; // m in one frame at normal speed
const small = (b: Box) => b.x1 - b.x0 <= 1.25 && b.z1 - b.z0 <= 1.25;
// Starts that touch the middle of one side of a box and walk into it.
const sides = (b: Box) => {
  const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, r = PLAYER_R + 0.001;
  return [[x, b.z0 - r, 0, 1], [x, b.z1 + r, 0, -1], [b.x0 - r, z, 1, 0], [b.x1 + r, z, -1, 0]];
};
function go(s: Solid, step: typeof walk, [x, z, ux, uz]: number[], frames: number) {
  const p = { x, z };
  let done = 0;
  for (let i = 0; i < frames; i++) {
    const was = { ...p };
    step(s, p, ux * STEP, uz * STEP);
    // Where two boxes meet, move() itself can end a hair inside one or push a little farther than a step.
    // walk() must add nothing to that.
    const plain = { ...was };
    move(s, plain, ux * STEP, uz * STEP);
    assert.ok(!blocked(s, p.x, p.z) || (p.x === plain.x && p.z === plain.z), `inside a box at ${p.x}, ${p.z}`);
    const moved = Math.hypot(p.x - was.x, p.z - was.z);
    assert.ok(moved <= Math.max(STEP, Math.hypot(plain.x - was.x, plain.z - was.z)) + 1e-9, `too fast at ${p.x}, ${p.z}`);
    done = (p.x - x) * ux + (p.z - z) * uz;
  }
  return done;
}

test("walk: a bird steps around a small thing in its way", () => {
  for (const m of Object.values(MAPS)) {
    const s = solidOf(m);
    let stuck = 0, passed = 0;
    for (const b of m.boxes.filter(small))
      for (const side of sides(b)) {
        if (blocked(s, side[0], side[1]) || go(s, move, side, 60) > 0.1) continue; // no room, or no stop
        stuck++;
        if (go(s, walk, side, 60) > 0.6) passed++;
      }
    console.log(`${m.id}: ${passed} of ${stuck} dead stops pass`);
    assert.ok(passed >= stuck * 0.8, m.id);
  }
});

test("walk: walls and large things still stop a bird", () => {
  for (const m of Object.values(MAPS)) {
    const s = solidOf(m);
    for (const b of m.boxes.filter((k) => !small(k)))
      for (const side of sides(b)) {
        if (blocked(s, side[0], side[1])) continue;
        const a = { x: side[0], z: side[1] }, c = { ...a };
        for (let i = 0; i < 60; i++) { move(s, a, side[2] * STEP, side[3] * STEP); walk(s, c, side[2] * STEP, side[3] * STEP); }
        assert.deepEqual(c, a, `${m.id} ${JSON.stringify(b)}`);
      }
  }
});

// A crate 0.6 m from the end of a thin wall in San Ramon. The bird is 0.7 m wide.
test("walk: no slide into a gap narrower than the bird", () => {
  const s = solidOf(MAPS.sr);
  for (const [z, dz] of [[10.149, 1], [11.851, -1]]) {
    const p = { x: 31.25, z };
    for (let i = 0; i < 60; i++) {
      walk(s, p, 0, (dz * 5.2) / 60);
      assert.ok(!blocked(s, p.x, p.z), `inside a box at ${p.x.toFixed(2)} ${p.z.toFixed(2)}`);
    }
  }
});

// The room refuses a place more than a little inside a box (room.ts, clear()) and pulls the bird back.
test("walk: the slide never leads where the room would pull the bird back", () => {
  for (const m of Object.values(MAPS)) {
    const s = solidOf(m);
    for (const b of m.boxes.filter(small))
      for (const [x, z, ux, uz] of sides(b))
        for (let off = -0.8; off <= 0.8; off += 0.05) {
          const p = { x: x + (uz ? off : 0), z: z + (ux ? off : 0) };
          if (blocked(s, p.x, p.z)) continue;
          for (let i = 0; i < 90; i++) {
            walk(s, p, ux * STEP, uz * STEP);
            assert.ok(!blocked(s, p.x, p.z, 0.27), `${m.id} inside a box at ${p.x.toFixed(2)} ${p.z.toFixed(2)}`);
          }
        }
  }
});
