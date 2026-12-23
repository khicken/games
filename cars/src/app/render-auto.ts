// Automatic quality for slow computers. game.ts feeds it every frame of play and applies the level.
// Level 0 is the player's quality, untouched. It only steps down, so it cannot swing between two levels.

export const AUTO_LEVELS = 2; // 1 drops the costly passes, 2 also draws fewer pixels
const SLOW_FPS = 48; // under this is slow; a 50 Hz screen is not
const SPELL = 3; // s per measurement
const SPELLS = 2; // slow measurements in a row before a step
const SETTLE = 2; // s left out after play starts, resumes or a level changes
const STALL = 0.25; // a longer frame counts as this, so one stall does not read as a slow computer
const GAP = 1; // s, a longer frame is a suspended page
const CPU_BOUND = 0.7; // share of the frame spent on the main thread
const SAME = 1.5; // fps, a rate this close to the one before the first step has gained nothing
const FAST = 0.019; // s, a screen capped at 30 or 40 Hz never delivers frames this close together
const FAST_FRAMES = 5; // this many prove it, in a row or not: a slow computer stalls in between

export function createAutoQuality() {
  let level = 0, before = 0; // before: fps that caused the first step
  let helped = false; // a lowered measurement beat it, so drawing less does something here
  let t = -SETTLE, frames = 0, busy = 0, slow = 0, locked = 0;
  let capped = false; // every step gained nothing with an idle main thread: a frame cap, not a slow computer
  // Until the screen has shown fast frames (game.ts draws nothing for a moment while a map loads), a low rate may be its cap.
  let fast = 0, uncapped = false;
  const pause = () => {
    t = -SETTLE;
    frames = busy = slow = locked = 0;
  };
  return {
    get level() {
      return level;
    },
    pause,
    get uncapped() {
      return uncapped;
    },
    // dt: seconds between the refresh times of two frames, for every frame, also in loading and menus.
    screen(dt: number) {
      if (dt > 0.002 && dt < FAST && ++fast >= FAST_FRAMES) uncapped = true;
    },
    // dt: seconds since the last frame. work: seconds of main thread the frame took. True when the level changed.
    frame(dt: number, work: number) {
      if (capped || !uncapped) return false;
      if (dt > GAP) return pause(), false;
      t += Math.min(dt, STALL);
      if (t <= 0) return false;
      frames++;
      busy += Math.min(work, STALL);
      if (t < SPELL) return false;
      const fps = frames / t, load = busy / t;
      t = frames = busy = 0;
      if (level && fps >= before + SAME) helped = true;
      locked = !helped && Math.abs(fps - before) < SAME && load < 0.4 ? locked + 1 : 0;
      slow = fps < SLOW_FPS ? slow + 1 : 0;
      if (slow < SPELLS) return false;
      if (level === AUTO_LEVELS) {
        if (locked < SPELLS) return false;
        capped = true;
        level = 0;
      } else if (level === 1 && load > CPU_BOUND) return false; // fewer pixels do not help a slow processor
      else if (level++ === 0) before = fps;
      pause();
      return true;
    },
  };
}
