// Swimming: the numbers player.ts uses for wading / swimming / climbing out, and the water effects for everyone in
// the water (ripples and a wake in the water shader, splashes for other players going in).
// Water comes from world.swimAt: the lagoon and ponds (data areas), Doan Brook, fountain basins, the Veale pool inside.

import type { GameEvent, Quality, RemotePlayer, World } from "./contracts";
import type { WorldExtra } from "./world";

/** Water deeper than this (surface - bottom) and you swim; it is chest height on the 1.75 m avatar. */
export const SWIM_IN = 1.2;
/** Swimming into water shallower than this, you stand up and wade. */
export const SWIM_OUT = 1.05;
/** Swimming, the feet (avatar root) hang this far under the surface: the poses put the chest at the waterline. */
export const SWIM_SINK = 1.05;
/** m/s: breaststroke, and front crawl with Shift. Running is 5. */
export const SWIM = 1.05;
export const SWIM_FAST = 2.1;
/** m/s^2 speeding up, and the glide slowing down. */
export const SWIM_ACC = 2.6;
export const SWIM_DRAG = 1.7;
/** Space climbs out onto a bank (or pool deck) at most this far above the water. */
export const CLIMB_MAX = 0.85;
export const CLIMB_T = 0.55;
/** Riding into water deeper than this throws you off into it; the ride stays at the edge. */
export const RIDE_WET = 0.45;

/** Wading: speed factor for water `d` m deep at the feet (knee 0.5 m: 0.7, waist 1 m: 0.45). */
export function wadeSlow(d: number): number {
  return d > 0.05 ? 1 - Math.min(0.55, d * 0.6) : 1;
}

/** The local player as swim-fx sees it (player.ts PlayerX). */
interface Swimmer {
  readonly state: { x: number; z: number; speed: number; yaw: number };
  readonly swim: { readonly on: boolean; readonly wade: number };
}

/**
 * Ripples round whoever is in the water (you first, then the nearest remotes, four at most), and a splash sound when
 * someone else jumps in nearby. Low quality: no ripples (same mechanics). No allocation per frame.
 */
export function createSwimFx(world: World & Partial<WorldExtra>, quality: Quality) {
  const out: GameEvent[] = [];
  const was = new Map<string, boolean>();
  const pick: { x: number; z: number; vx: number; vz: number; k: number; d: number }[] = [0, 1, 2, 3].map(() => ({ x: 0, z: 0, vx: 0, vz: 0, k: 0, d: 0 }));
  const on = quality !== "low" && !!world.wake;
  return {
    update(me: Swimmer, remotes: ReadonlyMap<string, RemotePlayer>): GameEvent[] {
      out.length = 0;
      let n = 0;
      const s = me.state;
      if (me.swim.on || me.swim.wade > 0.2) {
        const v = s.speed, k = me.swim.on ? 0.45 + 0.4 * Math.min(1, v / 2) : Math.min(0.6, me.swim.wade) * Math.min(1, v / 1.5);
        const p = pick[n++];
        p.x = s.x;
        p.z = s.z;
        p.vx = -Math.sin(s.yaw) * v;
        p.vz = -Math.cos(s.yaw) * v;
        p.k = k;
        p.d = 0;
      }
      for (const r of remotes.values()) {
        const sw = r.anim === "swim" || r.anim === "tread";
        const d = Math.hypot(r.x - s.x, r.z - s.z);
        if (sw && was.get(r.id) === false && d < 40) out.push({ t: "splash", x: r.x, z: r.z, k: 0.6 });
        was.set(r.id, sw);
        if (!sw || d > 60) continue;
        // keep the nearest ones
        let slot = n < 4 ? n++ : -1;
        if (slot < 0) {
          let far = 0;
          for (let i = 1; i < 4; i++) if (pick[i].d > pick[far].d) far = i;
          if (pick[far].d <= d || (far === 0 && (me.swim.on || me.swim.wade > 0.2))) continue;
          slot = far;
        }
        const p = pick[slot];
        p.x = r.x;
        p.z = r.z;
        p.vx = -Math.sin(r.yaw) * r.speed;
        p.vz = -Math.cos(r.yaw) * r.speed;
        p.k = 0.45 + 0.4 * Math.min(1, r.speed / 2);
        p.d = d;
      }
      if (was.size > remotes.size + 8) for (const id of was.keys()) if (!remotes.has(id)) was.delete(id);
      if (on) {
        for (let i = 0; i < n; i++) world.wake!(i, pick[i].x, pick[i].z, pick[i].vx, pick[i].vz, pick[i].k);
        world.wakes!(n);
      }
      return out;
    },
  };
}
