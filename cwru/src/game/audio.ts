// CWRU Simulator audio: fully synthesized (Web Audio), no files.
// One AudioContext per page, created lazily on the first user gesture (or at once if the page already had one).
// The menus use playUi() on the same context; the game uses createAudio(). Nothing here may throw.

import type { Audio, GameEvent, Weather } from "./contracts";
import { type Core, createCore } from "./audio-core";
import { playEvent, uiSound } from "./audio-sfx";
import { createAmbience, type AmbState } from "./audio-amb";
import { createRideLoop, type RideLoop } from "./audio-ride";

type UiKind = Parameters<Audio["ui"]>[0];

let shared: Core | null = null;
let failed = false;
let volume = 0.8;
let listening = false;

function activated() {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua ? ua.hasBeenActive : false;
}

function ensure(): Core | null {
  if (shared || failed || typeof window === "undefined") return shared;
  try {
    shared = createCore();
    shared.master.gain.value = volume;
    if (shared.ctx.state === "suspended") void shared.ctx.resume().catch(() => {});
  } catch {
    failed = true;
    shared = null;
  }
  return shared;
}

function gesture() {
  ensure();
  if (shared && shared.ctx.state === "suspended" && !document.hidden) void shared.ctx.resume().catch(() => {});
}

// Suspend only for a hidden tab. Sounds are scheduled at currentTime, so no queue replays on return.
function vis() {
  if (!shared) return;
  if (document.hidden) void shared.ctx.suspend().catch(() => {});
  else void shared.ctx.resume().catch(() => {});
}

function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  const o = { capture: true } as const;
  window.addEventListener("pointerdown", gesture, o);
  window.addEventListener("keydown", gesture, o);
  window.addEventListener("touchend", gesture, o);
  document.addEventListener("visibilitychange", vis);
}

function live(): Core | null {
  const c = shared ?? (activated() ? ensure() : null);
  return c && c.ctx.state === "running" ? c : null;
}

/** Menu / HUD sound on the shared context. Safe to call any time. */
export function playUi(kind: UiKind) {
  try {
    listen();
    const c = live();
    if (c) uiSound(c, kind);
  } catch {
    /* never throw */
  }
}

/** Master volume 0..1 for everything (menus included). */
export function setMasterVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
  try {
    if (shared) shared.master.gain.setTargetAtTime(volume, shared.ctx.currentTime, 0.05);
  } catch {
    /* never throw */
  }
}

export function createAudio(): Audio {
  listen();
  let amb: ReturnType<typeof createAmbience> | null = null;
  let rideLoop: RideLoop | null = null;
  let rideOn = false;
  let disposed = false;
  let ambState: AmbState = { hours: 15, weather: "snow" as Weather, zone: null, crowd: 0 };

  const core = () => {
    if (disposed) return null;
    const c = live();
    if (c && !amb) {
      amb = createAmbience(c);
      amb.set(ambState);
    }
    return c;
  };
  if (activated()) core();

  return {
    play(ev: GameEvent) {
      try {
        const c = core();
        if (c) playEvent(c, ev);
      } catch {
        /* never throw */
      }
    },
    setAmbience(o) {
      ambState = { hours: o.hours, weather: o.weather, zone: o.zone, crowd: o.crowd };
      try {
        core();
        amb?.set(ambState);
      } catch {
        /* never throw */
      }
    },
    setVolume: setMasterVolume,
    ride(veh, speed, grounded, load) {
      try {
        if (veh === "none" && !rideOn) return; // nothing playing: no work on foot
        const c = core();
        if (!c) return;
        if (!rideLoop) rideLoop = createRideLoop(c);
        rideLoop.set(veh, speed, grounded, load);
        rideOn = veh !== "none";
      } catch {
        /* never throw */
      }
    },
    ui(kind) {
      try {
        const c = core();
        if (c) uiSound(c, kind);
      } catch {
        /* never throw */
      }
    },
    dispose() {
      disposed = true;
      try {
        amb?.dispose();
      } catch {
        /* ignore */
      }
      amb = null;
      try {
        rideLoop?.dispose();
      } catch {
        /* ignore */
      }
      rideLoop = null;
    },
  };
}
