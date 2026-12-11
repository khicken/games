// Per-remote snapshot buffer. Frames carry the sender's clock; the buffer learns the offset to mine
// from arrivals and renders a little in the past, so movement stays smooth through jitter and loss.

import type { NetPlayerSnap } from "./contracts";
import { newFrame, wrapAngle, type StateFrame } from "./net-wire";

export const INTERP_DELAY = 55; // ms, the floor; grows with jitter and send gap
export const EXTRAP_MAX = 250; // ms past the newest frame before a player freezes in place
const N = 32;

export type InterpBuffer = {
  // arrival: my performance.now(). Returns false for a stale or duplicate frame.
  push(f: StateFrame, arrival: number): boolean;
  // Writes the pose for my time `now`. False when empty.
  sample(now: number, direct: boolean, out: NetPlayerSnap): boolean;
  readonly count: number;
  readonly delay: number;
  readonly jitter: number;
  clear(): void;
};

export function createInterp(): InterpBuffer {
  const ring: StateFrame[] = Array.from({ length: N }, newFrame);
  let head = 0;
  let count = 0;
  let base = NaN; // my clock minus the sender clock, at the fastest transit seen lately
  let jitter = 0;
  let gap = 33;
  let delay = INTERP_DELAY;
  let lastSample = 0;
  const at = (k: number) => ring[(head - 1 - k + N * 2) % N]; // 0 = newest

  function push(f: StateFrame, arrival: number): boolean {
    if (count && f.t <= at(0).t) return false;
    // (a keepalive from a player standing still says nothing about how often poses come)
    if (count && f.t - at(0).t < 300) gap += (f.t - at(0).t - gap) * 0.15;
    const d = ring[head];
    d.t = f.t; d.x = f.x; d.y = f.y; d.z = f.z; d.yaw = f.yaw; d.speed = f.speed; d.anim = f.anim; d.held = f.held; d.veh = f.veh;
    head = (head + 1) % N;
    count = Math.min(N, count + 1);
    const off = arrival - f.t;
    if (Number.isNaN(base) || off < base) base = off;
    else {
      // creep up slowly, so a clock drift or route change is followed without trusting one slow frame
      jitter += (off - base - jitter) * 0.1;
      base += (off - base) * 0.01;
    }
    return true;
  }

  function sample(now: number, direct: boolean, out: NetPlayerSnap): boolean {
    if (!count) return false;
    // Keepalives arrive 1 s apart while idle, so the gap term is capped: a stopped player needs no buffer.
    const want = direct
      ? Math.min(400, Math.max(INTERP_DELAY, Math.min(gap, 220) * 1.35 + jitter * 2))
      : Math.min(700, Math.max(170, Math.min(gap, 200) * 1.4 + jitter * 2.5));
    // drift toward the target at 5% of real time, so nobody visibly speeds up or slows down
    const step = Math.min(100, Math.max(0, now - lastSample)) * 0.05;
    delay = lastSample ? delay + Math.max(-step, Math.min(step, want - delay)) : want;
    lastSample = now;
    const t = now - base - delay;
    const n0 = at(0);
    if (t >= n0.t || count === 1) {
      copy(n0, out);
      if (count > 1 && t > n0.t) {
        const p = at(1);
        const span = n0.t - p.t;
        if (span > 0 && span < 400) {
          const k = Math.min(t - n0.t, EXTRAP_MAX) / span;
          out.x = n0.x + (n0.x - p.x) * k;
          out.y = n0.y + (n0.y - p.y) * k;
          out.z = n0.z + (n0.z - p.z) * k;
        }
      }
      return true;
    }
    for (let k = 1; k < count; k++) {
      const a = at(k);
      if (a.t <= t) {
        const b = at(k - 1);
        const u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
        out.x = a.x + (b.x - a.x) * u;
        out.y = a.y + (b.y - a.y) * u;
        out.z = a.z + (b.z - a.z) * u;
        out.yaw = wrapAngle(a.yaw + wrapAngle(b.yaw - a.yaw) * u);
        out.speed = a.speed + (b.speed - a.speed) * u;
        const src = u < 0.5 ? a : b;
        out.anim = src.anim;
        out.held = src.held;
        out.veh = src.veh;
        return true;
      }
    }
    copy(at(count - 1), out);
    return true;
  }

  return {
    push,
    sample,
    get count() { return count; },
    get delay() { return delay; },
    get jitter() { return jitter; },
    clear() { count = 0; base = NaN; jitter = 0; gap = 33; lastSample = 0; delay = INTERP_DELAY; },
  };
}

function copy(f: StateFrame, out: NetPlayerSnap) {
  out.x = f.x; out.y = f.y; out.z = f.z; out.yaw = f.yaw; out.speed = f.speed; out.anim = f.anim; out.held = f.held; out.veh = f.veh;
}
