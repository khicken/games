// Watches frame times in play. update() is true when the last 3 s ran under 55 fps, so the graphics should step down.
export function createFrameWatch() {
  const times: number[] = [];
  let total = 0;
  let wait = 5; // the first seconds compile shaders, on any computer
  return {
    update(s: number) {
      if (s > 0.5) return false; // a hidden tab or a stall, not the frame rate
      if (wait > 0) {
        wait -= s;
        return false;
      }
      times.push(s);
      total += s;
      if (total < 3) return false;
      // The median, so a few hitches on a fast computer do not count.
      const slow = times.sort((a, b) => a - b)[times.length >> 1] > 1 / 55;
      times.length = 0;
      total = 0;
      if (slow) wait = 3;
      return slow;
    },
  };
}
