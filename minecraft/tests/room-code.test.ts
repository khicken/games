// Run: npx tsx --test tests/room-code.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROOM_CODE_BITS, cleanRoomCode, newRoomCode, typeRoomCode, validCode } from "../src/game/net/protocol";
import { ROOM_WORDS } from "../src/game/net/room-words";
import { roomKeys } from "../src/game/net/room-crypto";

test("word list is 1024 distinct short lowercase words, three make 30 bits", () => {
  assert.equal(ROOM_WORDS.length, 1024);
  assert.equal(new Set(ROOM_WORDS).size, 1024);
  for (const w of ROOM_WORDS) assert.match(w, /^[a-z]{3,6}$/);
  assert.equal(ROOM_CODE_BITS, 30);
});

test("generated codes are three dashed words and round-trip through every input style", async () => {
  const seen = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const c = newRoomCode();
    seen.add(c);
    assert.ok(validCode(c), c);
    assert.equal(c.split("-").length, 3);
    for (const v of [c, c.toUpperCase(), c.replace(/-/g, " "), c.replace(/-/g, "_"), c.replace(/-/g, ""), `  ${c.replace(/-/g, "  ").toUpperCase()} `, `https://kalebkim.com/minecraft?code=${c}`, `https://x.test/minecraft#${c}`]) {
      assert.equal(cleanRoomCode(v).replace(/-/g, ""), c.replace(/-/g, ""), v);
      assert.ok(validCode(cleanRoomCode(v)), v);
    }
    assert.equal(cleanRoomCode(c), c);
  }
  assert.ok(seen.size > 295);
  const c = newRoomCode();
  assert.equal((await roomKeys(cleanRoomCode(c.replace(/-/g, "").toUpperCase()))).topic, (await roomKeys(c)).topic);
});

test("typing a space adds a dash, pasting a link or run-together code fixes itself", () => {
  assert.equal(typeRoomCode("Amber "), "amber-");
  assert.equal(typeRoomCode("amber  river_stone"), "amber-river-stone");
  assert.equal(typeRoomCode("amber-"), "amber-");
  assert.equal(typeRoomCode("amberriverfox"), "amber-river-fox");
  assert.equal(typeRoomCode("amberriverstonefox"), "amber-river-stone-fox");
  assert.equal(typeRoomCode("https://a.test/x?join=amber-river-stone-fox"), "amber-river-stone-fox");
});

test("old-format codes still join and unknown text passes through", async () => {
  assert.equal(cleanRoomCode("7kqx m3zp a9td"), "7KQX-M3ZP-A9TD");
  assert.equal(cleanRoomCode("7KQXM3ZPA9TD"), "7KQX-M3ZP-A9TD");
  assert.ok(validCode(cleanRoomCode("7kqx-m3zp-a9td")));
  assert.equal(cleanRoomCode("hello-there"), "hello-there");
  assert.ok(!validCode("hello-there"));
  assert.ok(validCode("amber-river-stone"));
  assert.ok(validCode("amber-river-stone-fox"), "four-word codes from the previous format still join");
  assert.ok(!validCode("amber-river"));
  assert.equal((await roomKeys("7KQX-M3ZP-A9TD")).topic, (await roomKeys(cleanRoomCode("7kqxm3zpa9td"))).topic);
});

test("a dashed code keeps its own word breaks, and every way of typing it reaches the same room", async () => {
  // "gearbeechant" also splits as gear-beech-ant
  for (const v of ["gear-bee-chant", "Gear Bee Chant", "https://x.test/minecraft?code=gear-bee-chant"]) assert.equal(cleanRoomCode(v), "gear-bee-chant", v);
  assert.ok(validCode(cleanRoomCode("gearbeechant")));
  assert.equal((await roomKeys(cleanRoomCode("gearbeechant"))).topic, (await roomKeys("gear-bee-chant")).topic);
});
