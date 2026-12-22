// Smooths remote birds between snapshots.
//   link snap handler: interp.push(now, poses)
//   every frame:       interp.sample(link.serverNow())
import { FLAG, INTERP_MS, MAX_PLAYERS, TICK_HZ } from "../shared/contracts";
import type { Pose } from "../shared/contracts";

// The two extra tracks are for a disguised cuckoo, see GameEvent.disguise.
const KEEP = 16; // snapshots for each bird, 0.8 s
const WINDOW = 40; // arrivals that the jitter estimate looks at
const MIN_DELAY = 60;
const MAX_DELAY = 180;
const EXTRAPOLATE = 120;
const GONE = 150;
const STEP = 1000 / TICK_HZ;
const SNAP_DIST = 3;

type Sample = { t: number; x: number; z: number; yaw: number; flags: number };
type Track = { ring: Sample[]; head: number; n: number; missed: number; out: Pose };

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createInterp() {
  const tracks: Track[] = Array.from({ length: MAX_PLAYERS + 2 }, (_, slot) => ({
    ring: Array.from({ length: KEEP }, () => ({ t: 0, x: 0, z: 0, yaw: 0, flags: 0 })),
    head: 0,
    n: 0,
    missed: 0, // time of the first snapshot without this bird
    out: { slot, x: 0, z: 0, yaw: 0, flags: 0 },
  }));
  const out: Pose[] = [];
  const transit = new Float64Array(WINDOW);
  const sorted = new Float64Array(WINDOW);
  let count = 0;
  let latest = -Infinity;
  let offset = 0; // local clock minus snapshot time, for the fastest recent arrival
  let delay: number = INTERP_MS;

  const at = (tr: Track, back: number) => tr.ring[(tr.head - back + KEEP) % KEEP];

  return {
    push(now: number, poses: Pose[]) {
      // A big step back means that a different server clock is talking.
      if (now < latest - 1000) {
        count = 0;
        latest = -Infinity;
        for (const tr of tracks) tr.n = 0;
      }
      if (now <= latest) return;

      transit[count++ % WINDOW] = performance.now() - now;
      const n = Math.min(count, WINDOW);
      sorted.set(transit);
      sorted.subarray(0, n).sort();
      const min = sorted[0];
      offset = count === 1 || Math.abs(min - offset) > 250 ? min : offset + Math.max(-2, Math.min(2, min - offset));
      const jitter = sorted[Math.floor((n - 1) * 0.95)] - min;
      const target = Math.max(MIN_DELAY, Math.min(MAX_DELAY, STEP + jitter + 10));
      // Grow fast to stop stutter, shrink slowly so the change cannot be seen.
      if (count > 5) delay += Math.max(-1, Math.min(10, target - delay));

      for (const p of poses) {
        const tr = tracks[p.slot];
        if (!tr) continue;
        // A bird that comes back into view must not slide from where it left.
        if (tr.missed && now - at(tr, 0).t > GONE) tr.n = 0;
        tr.missed = 0;
        tr.head = (tr.head + 1) % KEEP;
        tr.n = Math.min(tr.n + 1, KEEP);
        const s = at(tr, 0);
        s.t = now;
        s.x = p.x;
        s.z = p.z;
        s.yaw = p.yaw;
        s.flags = p.flags;
      }
      for (const tr of tracks) if (tr.n && !tr.missed && at(tr, 0).t !== now) tr.missed = now;
      latest = now;
    },

    // Takes the server time now, but draws from its own arrival timeline. The link's clock cannot
    // know the one-way latency well enough, and a late timeline would extrapolate all the time.
    // The returned array and its poses are reused by the next call.
    sample(_serverNow?: number): Pose[] {
      const renderTime = performance.now() - offset - delay;
      out.length = 0;
      for (const tr of tracks) {
        if (!tr.n || (tr.missed && renderTime - tr.missed > GONE - STEP)) continue;
        const last = at(tr, 0);

        let a = last;
        let b = last;
        let k = 0;
        if (renderTime < last.t) {
          let i = 1;
          while (i < tr.n && at(tr, i).t > renderTime) i++;
          if (i < tr.n) {
            a = at(tr, i);
            b = at(tr, i - 1);
            // The room sends few snapshots while nothing changes. A bird must not creep over that gap.
            const from = b.t - a.t > GONE ? b.t - STEP : a.t;
            k = Math.max(0, (renderTime - from) / (b.t - from));
          } else a = b = at(tr, tr.n - 1);
        } else if (!tr.missed && tr.n > 1 && last.flags & FLAG.moving && last.t - at(tr, 1).t <= GONE) {
          a = at(tr, 1);
          k = 1 + Math.min(renderTime - last.t, EXTRAPOLATE) / (last.t - a.t);
        }
        // A teleport (a hatch or a meeting) jumps instead of sliding.
        if (Math.hypot(b.x - a.x, b.z - a.z) > SNAP_DIST) {
          if (k < 1) b = a;
          else a = b;
          k = 0;
        }
        const o = tr.out;
        o.x = a.x + (b.x - a.x) * k;
        o.z = a.z + (b.z - a.z) * k;
        o.yaw = a.yaw + turn(a.yaw, b.yaw) * Math.min(k, 1);
        o.flags = k < 1 ? a.flags : b.flags;
        out.push(o);
      }
      return out;
    },
    get delay() {
      return delay;
    },
  };
}
export type Interp = ReturnType<typeof createInterp>;
