// Automatic quality for slow computers. Pure: game.ts feeds it one call per drawn frame and applies the level.
// Level 0 is the player's own settings; each higher level is cheaper.

// A smaller loaded radius halves the work of walking into new land on a slow CPU. A lower pixel ratio only
// helps a slow GPU, so those steps are not taken while the main thread fills most of the frame.
export const LEVELS = [
  { renderDistance: 32, pixelScale: 1 },
  { renderDistance: 8, pixelScale: 1 },
  { renderDistance: 6, pixelScale: 1 },
  { renderDistance: 6, pixelScale: 0.75 },
  { renderDistance: 6, pixelScale: 0.5 },
];

const SLOW_FPS = 55;
const WINDOW_MS = 1000;
// Four one-second windows: a spell shorter than 2 s can touch three at most.
const SLOW_WINDOWS = 4;
// Ignored after play starts or resumes (chunks are still filling in), and after a level change.
const START_MS = 5000;
const SETTLE_MS = 3000;
// A gap this long is a suspended page, not a frame.
const GAP_MS = 2000;
// Going back up needs the frame cap held with this much main thread time per frame to spare, for a while.
const SPARE_WORK_MS = 8;
const CPU_BOUND = 0.5; // share of the frame spent in main thread work
const RAISE_MS = 10000;
// A drop this soon after a raise means the raise was too much, so the next one waits longer.
const UNDONE_MS = 30000;

// The screen refresh from the first frame gaps. Not the smallest one: a browser can deliver early frames
// back to back. Slower than 30 Hz is not a screen limit, so that and no usable reading count as 60 Hz.
export function screenRefreshMs(gaps: number[]): number {
  const ms = gaps.filter((g) => g >= 2).sort((a, b) => a - b)[2];
  return ms < 1000 / 30 + 1 ? ms : 1000 / 60;
}

export function createGovernor() {
  let level = 0;
  let hold = START_MS;
  let sum = 0, work = 0, worst = 0, n = 0;
  let slow = 0, fast = 0;
  let raiseAfter = RAISE_MS;
  let sinceRaise = Infinity;

  function clear() {
    sum = work = worst = n = 0;
  }

  function change(to: number) {
    level = to;
    slow = fast = 0;
    hold = SETTLE_MS;
  }

  return {
    get level() {
      return level;
    },
    // Menus, pause, loading and hidden tabs: forget the part measured so far, keep the level.
    pause() {
      clear();
      slow = fast = 0;
      hold = START_MS;
    },
    // Back to the player's own settings.
    reset() {
      this.pause();
      level = 0;
      raiseAfter = RAISE_MS;
      sinceRaise = Infinity;
    },
    // frameMs: time since the last drawn frame. workMs: main thread time it took. cap: the Max Framerate setting.
    // refreshMs: how often the browser offers a frame.
    frame(frameMs: number, workMs: number, cap: number, refreshMs = 1000 / 60): number {
      if (!(frameMs > 0) || frameMs > GAP_MS) return level;
      sinceRaise += frameMs;
      if (hold > 0) {
        hold -= frameMs;
        return level;
      }
      sum += frameMs;
      work += workMs;
      if (frameMs > worst) worst = frameMs;
      n++;
      if (sum < WINDOW_MS || n < 2) return level;
      // The longest frame is left out, so one stall does not make a window slow.
      const fps = ((n - 1) * 1000) / (sum - worst);
      const spare = work / n <= SPARE_WORK_MS;
      const cpuBound = work / sum > CPU_BOUND;
      const next = LEVELS[level + 1];
      const helps = !!next && !(cpuBound && next.pixelScale < LEVELS[level].pixelScale);
      const span = sum;
      clear();
      // A slow screen, a battery saver or the cap (which skips whole refreshes) limits the best possible rate.
      const every = cap < 260 ? Math.max(1, Math.ceil((1000 / cap - 2) / refreshMs)) : 1;
      const best = 1000 / (refreshMs * every);
      const floor = Math.min(SLOW_FPS, best * 0.92);
      const good = Math.min(SLOW_FPS + 3, best * 0.97);
      slow = fps < floor ? slow + 1 : 0;
      fast = fps >= good && spare ? fast + span : 0;
      if (slow >= SLOW_WINDOWS && helps) {
        if (sinceRaise < UNDONE_MS) raiseAfter *= 4;
        sinceRaise = Infinity;
        change(level + 1);
      } else if (fast >= raiseAfter && level > 0) {
        sinceRaise = 0;
        change(level - 1);
      }
      return level;
    },
  };
}
