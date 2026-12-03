// Run: npx tsx --test tests/respawn-rejoin.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { RESPAWN_RETRY_MS, RESPAWN_TRIES, respawnRetry, respawnWanted, savedDead } from "../src/game/net/host-rules";

test("a player record saved on the death screen reads as dead on rejoin", () => {
  assert.equal(savedDead({ dead: true, health: 0, pos: [1, 64, 1] }), true);
  // Left before the dead flag was saved, but with no health left.
  assert.equal(savedDead({ health: 0, pos: [1, 64, 1] }), true);
  assert.equal(savedDead({ dead: false, health: -2 }), true);
  assert.equal(savedDead({ dead: false, health: 7 }), false);
  assert.equal(savedDead({ health: 20 }), false);
  assert.equal(savedDead(undefined), false);
  assert.equal(savedDead({ dead: "yes", health: "0" }), false);
});

test("a rejoined dead player gets a respawn spot; a live one cannot teleport by asking", () => {
  // Client died, left, rejoined: the host loads the record, so the player is dead and nothing is pending.
  const record = { dead: true, health: 0, pos: [40, 70, -12] };
  assert.equal(respawnWanted(true, savedDead(record), null), true);
  // A live player asking for a spot is refused.
  assert.equal(respawnWanted(true, false, null), false);
  assert.equal(respawnWanted(undefined, true, null), false);
  // A retry while the first ask still waits for terrain keeps waiting, even though health was already reset.
  assert.equal(respawnWanted(true, false, { join: false }), true);
  // A join placement still pending is not a respawn the player may claim.
  assert.equal(respawnWanted(true, false, { join: true }), false);
});

test("the client asks again when no answer comes, and never waits forever", () => {
  let asked: { at: number; tries: number } | null = { at: 0, tries: 1 };
  let sends = 0;
  for (let now = 0; now <= 60000 && asked; now += 1000) {
    const r = respawnRetry(asked, now);
    if (r === "drop") asked = null;
    else if (r === "send") {
      asked = { at: now, tries: asked.tries + 1 };
      sends++;
    }
  }
  assert.equal(asked, null, "gave up");
  assert.equal(sends, RESPAWN_TRIES - 1);
  assert.equal(respawnRetry({ at: 0, tries: 1 }, RESPAWN_RETRY_MS - 1), "wait");
  assert.equal(respawnRetry({ at: 0, tries: 1 }, RESPAWN_RETRY_MS), "send");
});
