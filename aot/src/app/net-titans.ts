import type { GameEvent, TitanPart, Titans, TitanView } from "./contracts";
import { NET_REC } from "./titans";

export const NET_PARTS: TitanPart[] = ["nape", "eyes", "armL", "armR", "legL", "legR"];
const YAW = 7;
const KEEP = new Set([0, 1, 2, 3, 8, 9]);

// Plays remote snapshots a little in the past, so a late or early one does not stall or skip the motion.
export function createTimeline() {
  const q: { t: number; s: number[] }[] = [];
  const out = { a: [] as number[], b: [] as number[], k: 0 };
  let off = Infinity; // local clock minus sender clock, for the quickest snapshot
  let gap = 0.1; // usual time between snapshots
  let late = 0; // how late recent snapshots came
  return {
    push(s: number[], sent?: number) {
      const now = performance.now() / 1000;
      const t = sent ?? now; // an older build sends no time
      // A second or more behind means the sender's clock stood still (sleep): start over, not 2 ms at a time.
      off = now - t - off > 1 ? now - t : Math.min(off + 0.002, now - t);
      late = Math.max(late * 0.97, Math.min(0.15, now - t - off));
      if (q.length) gap += (Math.min(0.5, t - q[q.length - 1].t) - gap) * 0.1;
      q.push({ t, s });
      if (q.length > 8) q.shift();
    },
    // The two snapshots around the shown time, and the blend between them.
    at() {
      if (!q.length) return null;
      const t = performance.now() / 1000 - off - gap - late - 0.02;
      while (q.length > 2 && q[1].t <= t) q.shift();
      const a = q[0];
      const b = q[1] ?? a;
      out.a = a.s;
      out.b = b.s;
      out.k = b === a ? 1 : Math.max(0, Math.min(1, (t - a.t) / Math.max(b.t - a.t, 0.001)));
      return out;
    },
  };
}

export function createMirror(titans: Titans) {
  const line = createTimeline();
  const at = new Map<number, number>();
  const mix: number[] = [];
  return {
    push: line.push,
    show(dt: number): GameEvent[] {
      const s = line.at();
      if (!s || !titans.net) return [];
      const { a, b, k } = s;
      at.clear();
      for (let i = 3; i + NET_REC <= a.length; i += NET_REC) at.set(a[i], i);
      mix.length = 0;
      mix.push(b[0], b[1], b[2]);
      for (let i = 3; i + NET_REC <= b.length; i += NET_REC) {
        const j = at.get(b[i]);
        for (let f = 0; f < NET_REC; f++) {
          const v = b[i + f];
          if (j === undefined || KEEP.has(f)) mix.push(v);
          else if (f === YAW) mix.push(a[j + f] + Math.atan2(Math.sin(v - a[j + f]), Math.cos(v - a[j + f])) * k);
          else mix.push(a[j + f] + (v - a[j + f]) * k);
        }
      }
      return titans.net.show(mix, dt);
    },
  };
}

export type NetRole = "solo" | "host" | "guest";

// Strikes run locally for instant feedback. A guest also sends the hp it took, and the host applies it.
// A squad skips bootcamp, and a guest never starts or steers waves.
export function wrapTitans(titans: Titans, role: () => NetRole, send: (id: number, part: TitanPart, dmg: number) => void): Titans {
  const w = Object.create(titans) as Titans;
  Object.defineProperty(w, "drill", { get: () => (role() === "solo" ? titans.drill : undefined) });
  w.start = () => role() !== "guest" && titans.start();
  w.lure = (p) => role() !== "guest" && titans.lure(p);
  const hp = new WeakMap<TitanView, number[]>();
  let stamp = 0;
  w.strike = (blade, target) => {
    stamp++;
    if (role() === "guest") {
      const list = titans.list();
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (!t.alive) continue;
        let a = hp.get(t);
        if (!a) hp.set(t, (a = [0, 0, 0, 0, 0, 0, 0]));
        for (let j = 0; j < 6; j++) a[j] = titans.partHealth(t, NET_PARTS[j]);
        a[6] = stamp;
      }
    }
    const r = titans.strike(blade, target);
    const { titan: t, zone: z } = r;
    const a = t && z && z !== "body" ? hp.get(t) : undefined;
    const was = a && a[6] === stamp ? a[NET_PARTS.indexOf(z as TitanPart)] : undefined;
    if (t && z && z !== "body" && was) {
      const now = titans.partHealth(t, z);
      const dmg = r.killed || now <= 0 ? 1 : was - now;
      if (dmg > 0) {
        send(t.id, z, dmg);
        titans.net?.own(t.id);
      }
    }
    return r;
  };
  return w;
}
