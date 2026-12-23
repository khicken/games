import { makeBuffers, makeVoices, mtof } from "../audio-synth";

// Wind, one note per catch, and the city: its hum, its going out, and its coming back.

const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84]; // A minor pentatonic

export function createWakeAudio() {
  const ctx = new AudioContext({ latencyHint: "interactive" });
  const buf = makeBuffers(ctx);
  const v = makeVoices(ctx, buf.noise);
  const { g, filt } = v;

  const master = g(0.92);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  const room = g(1);
  const conv = ctx.createConvolver();
  conv.buffer = buf.impulse;
  room.connect(conv).connect(g(0.55)).connect(master);
  const dry = g(0.8);
  dry.connect(master);
  const wet = g(0.45);
  wet.connect(room);
  const both = g(1);
  both.connect(dry);
  both.connect(wet);

  const loop = (band: BiquadFilterType, f: number, q: number) => {
    const src = ctx.createBufferSource();
    src.buffer = buf.noise;
    src.loop = true;
    const flt = filt(band, f, q);
    const gain = g(0);
    src.connect(flt).connect(gain).connect(master);
    src.start(0, Math.random() * 2);
    return { gain, flt };
  };
  const wind = loop("bandpass", 350, 0.6);
  // The sound of a city with its power on: far traffic and a low mains hum.
  const traffic = loop("lowpass", 240, 0.5);
  const hum = g(0.0);
  for (const [f, a] of [[60, 1], [120, 0.4], [180, 0.15]] as const) {
    const o = ctx.createOscillator();
    o.frequency.value = f;
    o.connect(g(a)).connect(hum);
    o.start();
  }
  hum.connect(master);

  let step = 0;
  const now = () => ctx.currentTime + 0.01;

  return {
    resume() {
      void ctx.resume();
    },
    suspend() {
      void ctx.suspend();
    },
    setMuted(m: boolean) {
      master.gain.value = m ? 0 : 0.92;
    },
    /** `power` 1 while the city is on, 0 once it is dark. */
    update(speed: number, power: number) {
      const t = ctx.currentTime;
      const k = Math.min(1, speed / 45);
      wind.gain.gain.setTargetAtTime(0.025 + 0.3 * k * k, t, 0.15);
      wind.flt.frequency.setTargetAtTime(260 + 900 * k, t, 0.15);
      traffic.gain.gain.setTargetAtTime(0.22 * power, t, 0.12);
      hum.gain.setTargetAtTime(0.028 * power, t, 0.08);
    },
    /** A line takes hold: one plucked note. It climbs with each good release. */
    catchNote() {
      const t = now();
      v.pluck(both, t, SCALE[step % 7] - 12, 0.22, 0.5, "triangle");
      v.nz(both, t, 0.05, 0.1, "bandpass", 2400, 900, 1.5);
    },
    /** The line turns gold: a small high ping. */
    cue() {
      v.bell(both, now(), SCALE[step % 7] + 24, 0.035, 0.35);
    },
    whoosh(k: number) {
      v.nz(both, now(), 0.5, 0.16 * k, "bandpass", 500, 3200, 0.8, 0.08);
    },
    /** Light is thrown: a chord, then notes that run away up the street with it. */
    release(q: number) {
      const t = now();
      const base = SCALE[step % 7];
      step++;
      v.kick(dry, t, 0.35 * q, 0.6);
      for (const [n, a] of [[0, 1], [7, 0.7], [12, 0.5]] as const) v.bell(both, t, base + n, 0.16 * a * (0.5 + q / 2), 2.2);
      const count = 4 + Math.round(q * 6);
      for (let i = 0; i < count; i++) v.bell(wet, t + 0.14 + i * 0.085, SCALE[(i + step) % SCALE.length] + 12, 0.11 * (1 - i / (count + 2)), 1.1);
      v.nz(wet, t, 1.1, 0.1 * q, "highpass", 1800, 5200, 0.7, 0.25);
    },
    /** A square of the grid goes out. `k` 0..1: how near. */
    thud(k: number) {
      const t = now();
      v.kick(both, t, 0.14 + 0.55 * k * k, 0.2);
      v.tone(both, t, "sine", 90 + 30 * k, 32, 0.3, 0.14 + 0.2 * k, 0.004, 0.55);
      v.nz(both, t, 0.09, 0.05 + 0.16 * k, "lowpass", 1400, 200, 0.7);
    },
    /** The mains winding down. */
    powerDown() {
      const t = now();
      v.tone(both, t, "sine", 240, 30, 2.4, 0.2, 0.05, 2.8);
      v.tone(both, t, "triangle", 121, 24, 2.6, 0.12, 0.05, 2.8);
    },
    /** The great lamp wakes. */
    ignite() {
      const t = now();
      v.kick(dry, t, 0.95, 1.2);
      v.tone(dry, t, "sine", 55, 55, 0, 0.3, 0.02, 3.5);
      v.nz(wet, t, 2.8, 0.22, "bandpass", 300, 6000, 0.6, 1.0);
      for (const n of [45, 52, 57, 60, 64, 67, 72]) {
        for (const det of [-0.08, 0.08]) v.tone(both, t + 0.05, "triangle", mtof(n + det), mtof(n + det), 0, 0.045, 0.9, 5.5);
      }
      for (let i = 0; i < 28; i++) v.bell(wet, t + 0.35 + i * 0.13 + Math.random() * 0.04, SCALE[(i * 5) % SCALE.length] + (i > 14 ? 24 : 12), 0.09, 1.8);
    },
    dispose() {
      void ctx.close();
    },
  };
}

export type WakeAudio = ReturnType<typeof createWakeAudio>;
