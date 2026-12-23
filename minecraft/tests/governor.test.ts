import { test } from "node:test";
import assert from "node:assert/strict";
import { createGovernor, LEVELS, screenRefreshMs } from "../src/game/render/governor";
import { DEFAULT_SETTINGS, mergeSettings, patchSettings } from "../src/game/ui/settings";

type Gov = ReturnType<typeof createGovernor>;

// Feeds `ms` of frames that each take `frame` ms, with `work` ms of main thread time.
function run(g: Gov, ms: number, frame: number, work = 4, cap = 120) {
  for (let t = 0; t < ms; t += frame) g.frame(frame, work, cap);
  return g.level;
}

test("60 fps never changes anything", () => {
  assert.equal(run(createGovernor(), 120000, 16.7), 0);
});

test("slow for about 3 s drops one step, not before", () => {
  const g = createGovernor();
  assert.equal(run(g, 7500, 33), 0); // 5 s start delay, then under 3 s slow
  assert.equal(run(g, 2000, 33), 1);
});

test("stays slow: one step at a time, down to the last", () => {
  const g = createGovernor();
  assert.equal(run(g, 9500, 33), 1);
  assert.equal(run(g, 3000, 33), 1); // settling after the change
  assert.equal(run(g, 5000, 33), 2);
  assert.equal(run(g, 60000, 33), 4);
});

test("a slow CPU gets a shorter view, never a blurrier picture", () => {
  const g = createGovernor();
  assert.equal(run(g, 120000, 33, 25), 2);
  assert.ok(LEVELS.slice(0, 3).every((l) => l.pixelScale === 1));
  // the same computer with the GPU as the limit goes on to the pixel ratio
  assert.equal(run(g, 60000, 33, 8), 4);
});

test("a computer at 3 fps is still caught", () => {
  assert.ok(run(createGovernor(), 20000, 340, 40) >= 1);
});

test("single stalls and short slow spells are ignored", () => {
  const g = createGovernor();
  run(g, 6000, 16.7);
  for (let i = 0; i < 30; i++) {
    g.frame(600, 500, 120);
    run(g, 1500, 16.7);
  }
  assert.equal(g.level, 0);
  run(g, 1900, 40);
  assert.equal(run(g, 5000, 16.7), 0);
});

test("a suspended page does not count", () => {
  const g = createGovernor();
  for (let i = 0; i < 100; i++) g.frame(60000, 4, 120);
  assert.equal(g.level, 0);
});

test("a low frame cap is not a slow computer", () => {
  assert.equal(run(createGovernor(), 60000, 1000 / 30, 4, 30), 0);
  // cap 40 on a 60 Hz screen draws every other refresh
  assert.equal(run(createGovernor(), 60000, 1000 / 30, 4, 40), 0);
});

test("time in menus restarts the count", () => {
  const g = createGovernor();
  for (let i = 0; i < 20; i++) {
    run(g, 7000, 33);
    g.pause();
  }
  assert.equal(g.level, 0);
});

test("headroom raises the level again, without headroom it stays", () => {
  const g = createGovernor();
  run(g, 9500, 33);
  assert.equal(run(g, 60000, 16.7, 14), 1); // on the cap, but the main thread is busy
  assert.equal(run(g, 15000, 16.7, 4), 0);
});

test("no oscillation: each failed raise makes the next one wait longer", () => {
  const g = createGovernor();
  let changes = 0, last = 0;
  // Fast at level 1, slow at level 0.
  for (let t = 0; t < 600000; ) {
    const frame = g.level === 0 ? 33 : 16.7;
    g.frame(frame, 4, 120);
    t += frame;
    if (g.level !== last) changes++, (last = g.level);
  }
  assert.ok(changes <= 7, `${changes} changes in 10 minutes`);
});

test("reset goes back to the player's settings", () => {
  const g = createGovernor();
  run(g, 9500, 33);
  g.reset();
  assert.equal(g.level, 0);
});

test("a graphics setting picked by hand turns it off for good", () => {
  assert.equal(patchSettings(DEFAULT_SETTINGS, { sensitivity: 1, maxFps: 30 }).autoQuality, true);
  const picked = patchSettings(DEFAULT_SETTINGS, { renderDistance: 16 });
  assert.equal(picked.autoQuality, false);
  assert.equal(patchSettings(picked, { renderDistance: 12 }).autoQuality, false);
  assert.equal(mergeSettings(picked).autoQuality, false);
});

test("settings saved before this: a changed graphics setting counts as picked", () => {
  assert.equal(mergeSettings({ master: 0.5 }).autoQuality, true);
  assert.equal(mergeSettings({ renderDistance: 12, graphics: "fancy" }).autoQuality, true);
  assert.equal(mergeSettings({ graphics: "fabulous" }).autoQuality, false);
});

test("a screen or browser that caps the frame rate is not a slow computer", () => {
  // 30 Hz and 50 Hz screens, or a battery saver
  for (const hz of [30, 50]) {
    const g = createGovernor();
    for (let t = 0; t < 120000; t += 1000 / hz) g.frame(1000 / hz, 4, 120, 1000 / hz);
    assert.equal(g.level, 0, `${hz} Hz`);
  }
});

test("Max Framerate 60 on a 72, 75 or 144 Hz screen is not slow", () => {
  // the cap skips whole refreshes: 2 of them at 72 and 75 Hz, 3 at 144 Hz
  for (const [hz, every] of [[72, 2], [75, 2], [144, 3]]) {
    const g = createGovernor();
    for (let t = 0; t < 120000; t += (every * 1000) / hz) g.frame((every * 1000) / hz, 4, 60, 1000 / hz);
    assert.equal(g.level, 0, `${hz} Hz`);
  }
});

test("a slow computer is still caught on a fast screen", () => {
  const g = createGovernor();
  for (let t = 0; t < 30000; t += 33) g.frame(33, 4, 120, 1000 / 144);
  assert.ok(g.level >= 1);
});

test("the screen refresh reading ignores frames delivered back to back", () => {
  const at = (first: number[], gap: number) => screenRefreshMs([...first, ...Array(12 - first.length).fill(gap)]);
  assert.equal(at([0.03], 1000 / 72), 1000 / 72); // seen in a production build
  assert.equal(at([0.03, 4], 16.7), 16.7);
  assert.equal(at([], 1000 / 30), 1000 / 30);
  assert.equal(at([], 80), 1000 / 60); // too slow to be a screen
  assert.equal(screenRefreshMs(Array(12).fill(0.03)), 1000 / 60);
});
