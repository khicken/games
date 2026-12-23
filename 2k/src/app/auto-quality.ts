import type { Quality } from "./contracts";

// Automatic graphics for slow computers. game.ts feeds it the time between drawn frames during live play; a null level
// means the default look. It is applied for a player who never picked a quality, and only offered to an old save.

const LEVELS: (Quality | null)[] = [null, "medium", "low"];
/** slow: the middle frame of a window is under 22 fps, so below any screen (24 Hz: 41.7 ms) and a 30 Hz power cap */
const SLOW_MS = 45;
/** this slow (under 12 fps), Medium would not be enough: go straight to Low and spare one rebuild */
const VERY_SLOW_MS = 83;
const WINDOW_MS = 3000;
const WINDOW_FRAMES = 6;
/** ignored after play starts or resumes and after a change, while shaders and textures are still being built */
const SETTLE_MS = 4000;
/** a frame counts for no more than this toward settling, so one long one cannot skip it */
const SETTLE_FRAME_MS = 500;
/** 55 fps for this many windows after a drop: try the default look again, one time only */
const GOOD_MS = 18.2;
const GOOD_WINDOWS = 5;

export function createAutoQuality() {
  let level = 0;
  let waited = 0;
  let sum = 0;
  let slow = 0;
  let good = 0;
  let retried = false;
  const win: number[] = [];

  /** menus, pause, loading, a hidden tab or a resize: forget what was measured, keep the level */
  function pause() {
    waited = sum = slow = good = 0;
    win.length = 0;
  }

  return {
    pause,
    /** one drawn frame of live play; returns the level to draw at */
    frame(ms: number): Quality | null {
      if (waited < SETTLE_MS) {
        waited += Math.min(ms, SETTLE_FRAME_MS);
        return LEVELS[level];
      }
      win.push(ms);
      sum += ms;
      if (sum < WINDOW_MS || win.length < WINDOW_FRAMES) return LEVELS[level];
      // the middle frame, so a few stalls (shaders, another program) never read as a slow computer
      const mid = win.sort((a, b) => a - b)[win.length >> 1];
      win.length = 0;
      sum = 0;
      slow = mid > SLOW_MS ? slow + 1 : 0;
      good = mid < GOOD_MS ? good + 1 : 0;
      if (slow >= 2 && level < LEVELS.length - 1) {
        level = mid > VERY_SLOW_MS ? LEVELS.length - 1 : level + 1;
        pause();
      } else if (good >= GOOD_WINDOWS && level > 0 && !retried) {
        retried = true;
        level = 0;
        pause();
      }
      return LEVELS[level];
    },
  };
}
