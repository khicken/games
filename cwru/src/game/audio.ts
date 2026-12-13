// CWRU Simulator audio. Ambience, footsteps, swimming and cars are real recordings (public/sfx, loaded through
// audio-samples.ts, credited in public/sfx/CREDITS.md); synthesis is kept for UI cues, and for the world only when
// the recordings are missing (no manifest): then the old synthesized beds (audio-amb.ts) stand in.
// One AudioContext per page, created lazily on the first user gesture (the Play click). The menus use playUi() on the
// same context; the game uses createAudio(). Nothing here may throw.

import type { AmbPlaces, Audio, GameEvent, Surface, Vehicle, Weather } from "./contracts";
import { type Core, createCore, noiseShot, OSC } from "./audio-core";
import { footstep, playEvent, uiSound } from "./audio-sfx";
import { createAmbience, type AmbState } from "./audio-amb";
import { createRecordedAmbience, type RecordedAmbience } from "./audio-amb-rec";
import { createRideLoop, type RideLoop } from "./audio-ride";
import { createSamples, playSample, SampleBed, sfxManifest, type Samples, type SfxManifest } from "./audio-samples";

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

/** Recorded footsteps: grass (and snow, slower), pavement and stone outside, hard floors inside, wading in water. */
let lastStep = 0,
  stepSide = 1;
function recStep(c: Core, s: Samples, surface: Surface, run: boolean, inside: boolean): boolean {
  const t = c.ctx.currentTime;
  if (t - lastStep < 0.12) return true;
  const soft = surface === "grass" || surface === "snow";
  const name = surface === "water" ? "swim" : soft ? "step-grass" : inside ? "step-floor" : "step-hard";
  stepSide = -stepSide;
  const ok = playSample(c.ctx, s, name, c.sfx, {
    gain: (run ? 0.55 : 0.38) * (surface === "water" ? 0.4 : 1) * (0.85 + Math.random() * 0.2),
    rate: (surface === "snow" ? 0.85 : surface === "wood" ? 0.9 : 1) * (0.94 + Math.random() * 0.12),
    pan: stepSide * 0.1,
  });
  if (ok) lastStep = t;
  return ok;
}

/** A car from the recordings: the idle loop pitched up with speed and throttle, a rev on a hard start. */
function createCarLoop(c: Core, s: Samples) {
  const idle = new SampleBed(c.ctx, s, "car-idle", c.sfx);
  let lastLoad = 0, lastRev = 0;
  return {
    set(on: boolean, speed: number, load: number) {
      const t = c.ctx.currentTime;
      idle.set(on ? 0.35 + 0.25 * load : 0, on ? 0.12 : 0.3);
      // the bed's own source: pitch it (gear changes every 4.5 m/s, like the synth it replaces)
      const src = idle.source;
      if (src) {
        const v = Math.abs(speed), gear = v % 4.5;
        src.playbackRate.setTargetAtTime(on ? 0.9 + gear * 0.12 + load * 0.15 + Math.min(v, 20) * 0.01 : 0.9, t, 0.12);
      }
      if (on && load > 0.8 && lastLoad < 0.3 && Math.abs(speed) < 3 && t - lastRev > 4) {
        lastRev = t;
        playSample(c.ctx, s, "car-rev", c.sfx, { gain: 0.45 });
      }
      lastLoad = load;
    },
    dispose() {
      idle.dispose();
    },
  };
}

export function createAudio(): Audio {
  listen();
  let amb: ReturnType<typeof createAmbience> | null = null;
  let rec: RecordedAmbience | null = null;
  let samples: Samples | null = null;
  let manifest: SfxManifest | null | undefined; // undefined: not known yet
  let places: AmbPlaces | null = null;
  let car: ReturnType<typeof createCarLoop> | null = null;
  let carOn = false;
  let rideLoop: RideLoop | null = null;
  let rideOn = false;
  let disposed = false;
  let ambState: AmbState = { hours: 15, weather: "snow" as Weather, zone: null, crowd: 0 };
  const DEV = process.env.NODE_ENV !== "production";
  const evLog: string[] = []; // dev: the last events, for tests
  void sfxManifest().then((m) => {
    manifest = m;
    core();
  });

  const core = () => {
    if (disposed) return null;
    const c = live();
    if (c && manifest !== undefined && !amb && !rec) {
      if (manifest) {
        samples = createSamples(c.ctx, manifest);
        rec = createRecordedAmbience(c, samples);
        if (places) rec.setPlaces(places);
        rec.set(ambState);
      } else {
        amb = createAmbience(c);
        amb.set(ambState);
      }
      if (typeof window !== "undefined" && process.env.NODE_ENV !== "production")
        (window as unknown as { __cwruAudio?: unknown }).__cwruAudio = { samples: () => samples?.loaded() ?? [], beds: () => rec?.levels() ?? null, mode: () => (rec ? "recorded" : "synth"), fake: () => !!manifest?.fake, oscUi: () => OSC.ui, oscWorld: () => OSC.world, places: () => places, events: () => evLog, core: () => c, ui: (k: Parameters<typeof uiSound>[1]) => uiSound(c, k) };
    }
    return c;
  };
  if (activated()) core();

  return {
    play(ev: GameEvent) {
      try {
        const c = core();
        if (!c) return;
        if (DEV && ev.t !== "step") evLog.push(ev.t + ("kind" in ev ? ":" + ev.kind : "") + ("car" in ev && ev.car ? ":car" : "")), evLog.length > 40 && evLog.shift();
        if (samples) {
          const s = samples;
          if (ev.t === "step") {
            if (!recStep(c, s, ev.surface, ev.run, !!ambState.inside)) footstep(c, ev.surface === "water" || ev.surface === "wood" ? "path" : ev.surface, ev.run);
            return;
          }
          if (ev.t === "splash") {
            playSample(c.ctx, s, "swim", c.sfx, { gain: 0.25 + 0.6 * ev.k, rate: 1.05 - 0.2 * ev.k });
            return;
          }
          if ((ev.t === "bike" || ev.t === "ride") && ev.car) {
            if (ev.kind === "mount" || ev.kind === "dismount") playSample(c.ctx, s, "car-door", c.sfx, { gain: 0.6 });
            else if (ev.kind === "bell") playSample(c.ctx, s, "car-horn", c.sfx, { gain: 0.6 });
            else if (ev.kind === "crash" || ev.kind === "bump") {
              // a knock through the body: low noise only (the shake event adds its own rumble)
              const hard = ev.kind === "crash" ? 1 : 0.4;
              noiseShot(c, c.sfx, c.ctx.currentTime, { type: "lowpass", freq: 260, peak: 0.35 * hard, attack: 0.002, decay: 0.18, buf: c.brown });
            }
            return;
          }
        }
        playEvent(c, ev);
      } catch {
        /* never throw */
      }
    },
    setAmbience(o) {
      ambState = { hours: o.hours, weather: o.weather, zone: o.zone, crowd: o.crowd, x: o.x, z: o.z, inside: o.inside, room: o.room };
      try {
        core();
        amb?.set(ambState.inside ? { ...ambState, weather: "clear" } : ambState); // the synth beds have no walls
        rec?.set(ambState);
      } catch {
        /* never throw */
      }
    },
    setVolume: setMasterVolume,
    setPlaces(p: AmbPlaces) {
      places = p;
      try {
        rec?.setPlaces(p);
      } catch {
        /* never throw */
      }
    },
    ride(veh: Vehicle | "car", speed, grounded, load) {
      try {
        if (veh === "none" && !rideOn && !carOn) return; // nothing playing: no work on foot
        const c = core();
        if (!c) return;
        if (samples && (veh === "car" || carOn)) {
          // the recorded car; the scooter / skateboard loop is still the synthesized one
          if (!car) car = createCarLoop(c, samples);
          car.set(veh === "car", speed, load ?? 0);
          carOn = veh === "car";
          if (veh === "car" || !rideOn) return; // on foot again: no scooter loop to build
        }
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
        rec?.dispose();
        car?.dispose();
      } catch {
        /* ignore */
      }
      rec = null;
      car = null;
      try {
        rideLoop?.dispose();
      } catch {
        /* ignore */
      }
      rideLoop = null;
    },
  };
}
