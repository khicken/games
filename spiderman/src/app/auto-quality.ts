// Watches frame times in play, for slow computers only. When the last 3 s ran under 55 fps, update() names the next
// step down: the low preset, then fewer pixels. If neither made frames faster, the limit is not the graphics
// (a 30 Hz screen, a battery saver), so it says to put them back.
export function createFrameWatch() {
  const times: number[] = [];
  let total = 0;
  let wait = 5; // the first seconds compile shaders, on any computer
  let steps = 0;
  let before = 0; // the median frame time before any step
  return {
    update(s: number): "low" | "pixels" | "restore" | null {
      if (steps > 2) return null;
      if (s > 0.5) return null; // a hidden tab or a stall, not the frame rate
      if (wait > 0) {
        wait -= s;
        return null;
      }
      times.push(s);
      total += s;
      if (total < 3) return null;
      // The median, so a few hitches on a fast computer do not count.
      const median = times.sort((a, b) => a - b)[times.length >> 1];
      times.length = 0;
      total = 0;
      if (steps === 2) {
        steps = 3;
        return median > before * 0.9 ? "restore" : null;
      }
      if (median <= 1 / 55) return null;
      if (!steps) before = median;
      wait = 3;
      return ++steps === 1 ? "low" : "pixels";
    },
  };
}
