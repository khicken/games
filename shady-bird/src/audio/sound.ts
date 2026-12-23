// Game sound. Every call is safe: an audio failure never reaches the game loop.
import type { MapId } from "@/shared/contracts";
import { AMBIENT_EVENTS, DEFS, SOUND_NAMES, renderBed, renderEvent, renderSound, renderTension, type EventName, type SoundName } from "./synth";

export { SOUND_NAMES, type SoundName };

export type PlayOpts = { x?: number; z?: number; voice?: number }; // voice picks the coo: the color of the bird as it looks
export interface Sound {
  unlock(): void; // call in a user gesture
  play(name: SoundName, opts?: PlayOpts): void;
  setListener(x: number, z: number): void;
  setAmbience(map: MapId | null): void;
  setTension(level: number): void; // 0..1
  setMuted(muted: boolean): void;
  setVolume(volume: number): void; // 0..1
  readonly ready: Promise<void>; // all buffers are rendered
  dispose(): void;
}

const RANGE = 12; // m

export function createSound(): Sound {
  const buffers = new Map<string, AudioBuffer>();
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let lx = 0, lz = 0, volume = 0.8, muted = false, tension = 0, disposed = false;
  let map: MapId | null = null;
  let bed: { gain: GainNode; sources: AudioBufferSourceNode[] } | null = null;
  let pulse: { gain: GainNode; src: AudioBufferSourceNode } | null = null;
  let timers: ReturnType<typeof setTimeout>[] = [];
  const lastTake: Partial<Record<SoundName, number>> = {};

  const safe = (fn: () => void) => { try { fn(); } catch (e) { console.warn("[sound]", e); } };
  const hidden = () => typeof document !== "undefined" && document.hidden;
  const idle = () => new Promise<void>((done) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => done(), { timeout: 200 });
    else setTimeout(done, 16);
  });

  // One buffer at a time, in idle time.
  const ready = (async () => {
    if (typeof OfflineAudioContext === "undefined") return;
    const jobs: [string, () => AudioBuffer | Promise<AudioBuffer>][] = [];
    for (const n of SOUND_NAMES) for (let k = 0; k < (DEFS[n].takes ?? 1); k++) jobs.push([`${n}:${k}`, () => renderSound(n, k)]);
    for (const list of Object.values(AMBIENT_EVENTS)) for (const [e] of list) jobs.push([`ev:${e}`, () => renderEvent(e)]);
    for (const m of ["sf", "ny", "sr"] as const) jobs.push([`bed:${m}`, () => renderBed(m)]);
    jobs.push(["tension", renderTension]);
    for (const [key, make] of jobs) {
      await idle();
      if (disposed) return;
      try {
        buffers.set(key, await make());
        if (key === `bed:${map}`) startBed();
        if (key === "tension") applyTension();
      } catch (e) { console.warn("[sound] render", key, e); }
    }
  })();

  function source(buffer: AudioBuffer, gain: number, pan = 0, rate = 1, loop = false) {
    const c = ctx!;
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = gain;
    let tail: AudioNode = src.connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      tail = tail.connect(p);
    }
    tail.connect(master!);
    src.onended = () => tail.disconnect();
    return { src, gain: g };
  }

  function stopBed() {
    timers.forEach(clearTimeout);
    timers = [];
    const old = bed;
    bed = null;
    if (old && ctx) safe(() => {
      old.gain.gain.setTargetAtTime(0, ctx!.currentTime, 0.2);
      old.sources.forEach((s) => s.stop(ctx!.currentTime + 1));
    });
  }

  function schedule(i: number, name: EventName, min: number, max: number) {
    timers[i] = setTimeout(() => {
      safe(() => {
        const b = buffers.get(`ev:${name}`);
        // a hidden or muted page drops the event, it never queues it
        if (b && ctx?.state === "running" && !hidden() && !muted) source(b, 0.5 + Math.random() * 0.5, Math.random() * 1.2 - 0.6, 0.96 + Math.random() * 0.08).src.start();
      });
      schedule(i, name, min, max);
    }, (min + Math.random() * (max - min)) * 1000);
  }

  function startBed() {
    if (!ctx || !map || bed) return;
    const b = buffers.get(`bed:${map}`);
    if (!b) return;
    safe(() => {
      const gain = ctx!.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(1, ctx!.currentTime, 0.6);
      gain.connect(master!);
      // two copies at different speeds, so the loop is not heard
      const sources = [1, 0.83].map((rate, i) => {
        const s = ctx!.createBufferSource();
        s.buffer = b;
        s.loop = true;
        s.playbackRate.value = rate;
        s.connect(gain);
        s.start(0, i * 7);
        return s;
      });
      bed = { gain, sources };
      AMBIENT_EVENTS[map!].forEach(([e, min, max], i) => schedule(i, e, min, max));
    });
  }

  function applyTension() {
    safe(() => {
      if (!ctx) return;
      const b = buffers.get("tension");
      if (tension > 0 && !pulse && b) {
        const p = source(b, 0, 0, 1, true);
        p.src.start();
        pulse = { gain: p.gain, src: p.src };
      }
      if (!pulse) return;
      pulse.gain.gain.setTargetAtTime(tension, ctx.currentTime, 0.15);
      pulse.src.playbackRate.setTargetAtTime(1 + 0.6 * tension, ctx.currentTime, 0.3);
      if (tension === 0) {
        pulse.src.stop(ctx.currentTime + 1);
        pulse = null;
      }
    });
  }

  const applyVolume = () => safe(() => { if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.02); });

  function visibility() {
    safe(() => {
      if (!ctx) return;
      if (hidden()) void ctx.suspend().catch(() => {});
      else void ctx.resume().catch(() => {});
    });
  }
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", visibility);

  return {
    ready,
    unlock() {
      safe(() => {
        if (disposed) return;
        if (!ctx) {
          ctx = new AudioContext({ latencyHint: "interactive" });
          master = ctx.createGain();
          master.gain.value = muted ? 0 : volume;
          // soft clip with no delay: straight up to 0.8, then it bends below 1
          const clip = ctx.createWaveShaper();
          clip.curve = Float32Array.from({ length: 2049 }, (_, i) => {
            const v = i / 1024 - 1, a = Math.abs(v);
            return a < 0.8 ? v : Math.sign(v) * (0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19));
          });
          master.connect(clip).connect(ctx.destination);
          // the first source in a context is slow; pay for it here
          source(ctx.createBuffer(1, 128, ctx.sampleRate), 0.001, 0.1).src.start();
          startBed();
          applyTension();
        }
        if (ctx.state !== "running" && !hidden()) void ctx.resume().catch(() => {});
      });
    },
    play(name, opts) {
      safe(() => {
        if (!ctx || muted || hidden() || ctx.state !== "running") return; // a suspended context would queue it
        let gain = 1, pan = 0;
        if (opts?.x !== undefined && opts.z !== undefined) {
          const dx = opts.x - lx, d = Math.hypot(dx, opts.z - lz);
          if (d >= RANGE) return;
          gain = (1 - d / RANGE) ** 1.5;
          pan = Math.max(-0.7, Math.min(0.7, dx / 9));
        }
        const takes = DEFS[name].takes ?? 1;
        let take = 0;
        if (name === "coo") take = (((opts?.voice ?? 0) % 10) + 10) % 10 * 2 + (Math.random() < 0.5 ? 0 : 1);
        else if (takes > 1) {
          take = Math.floor(Math.random() * takes);
          if (take === lastTake[name]) take = (take + 1) % takes;
          lastTake[name] = take;
        }
        const b = buffers.get(`${name}:${take}`);
        if (!b) return;
        const jitter = name === "step" || name === "coo" ? 0.03 : 0;
        source(b, gain, pan, 1 + (Math.random() * 2 - 1) * jitter).src.start();
      });
    },
    setListener(x, z) { lx = x; lz = z; },
    setAmbience(next) {
      if (next === map) return;
      stopBed();
      map = next;
      startBed();
    },
    setTension(v) {
      const next = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
      if (next === tension) return;
      tension = next;
      applyTension();
    },
    setMuted(b) { muted = b; applyVolume(); },
    setVolume(v) { volume = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : volume; applyVolume(); },
    dispose() {
      disposed = true;
      stopBed();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", visibility);
      safe(() => void ctx?.close().catch(() => {}));
      ctx = null;
      pulse = null;
      buffers.clear();
    },
  };
}
