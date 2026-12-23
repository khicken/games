import { createSamples } from "./audio-samples";

// The climb's sound, from the recordings in public/sfx only. No beds and no music: the silence is the point.

export interface ClimbAudio {
  /** Call from a key or click: browsers hold sound back until then. */
  unlock(): void;
  readonly blocked: boolean;
  dribble(strength: number): void;
  squeak(): void;
  /** A window passed. `floor` pitches it up; the last one is the deep one. */
  knock(floor: number, last: boolean): void;
  takeoff(): void;
  slam(height: number, clean: boolean): void;
  thud(): void;
  dispose(): void;
}

export function createClimbAudio(volume: number): ClimbAudio {
  const ctx = new AudioContext({ latencyHint: "interactive" });
  const out = ctx.createDynamicsCompressor();
  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(out).connect(ctx.destination);
  const samples = createSamples(ctx);
  samples.load();
  /** Roars still ringing, so a fall can cut them. */
  let crowd: GainNode[] = [];

  function play(id: string, gain: number, rate = 1, delay = 0, lp = 0): GainNode | null {
    const buf = samples.get(id);
    if (!buf) return null;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      src.connect(f).connect(g);
    } else src.connect(g);
    g.connect(master);
    src.start(ctx.currentTime + delay);
    return g;
  }
  const one = (pre: string, n: number) => `${pre}_0${1 + Math.floor(Math.random() * n)}`;

  return {
    unlock() {
      if (ctx.state !== "running") void ctx.resume();
    },
    get blocked() {
      return ctx.state !== "running";
    },
    dribble: (strength) => void play(one("dribble", 9), 0.25 + strength * 0.4),
    squeak: () => void play("squeak_02", 0.2),
    knock(floor, last) {
      // one recording, so every knock is the same ball: only the pitch moves
      play("dribble_03", last ? 1.3 : 0.55 + floor * 0.04, last ? 0.5 : 0.85 + floor * 0.13);
      if (last) play("backboard_01", 0.55, 0.62);
    },
    takeoff() {
      play("squeak_05", 0.35);
      play("dribble_01", 0.5, 0.7);
    },
    slam(height, clean) {
      const k = Math.min(1, height / 16);
      play(one("dunk_rim", 2), 0.9 + k * 0.4, 1.05 - k * 0.15);
      play("rim_rattle_in_02", 0.5);
      play("swish_02", 0.4, 0.9, 0.04);
      if (clean) play("backboard_02", 0.5 + k * 0.5, 0.7);
      // the block answers, louder the higher he went
      const g = play(k > 0.6 ? "roar_07" : "cheer_05", 0.25 + k * k * 0.9, 1, 0.08, 1800 + k * 5000);
      if (g) crowd.push(g);
      if (k > 0.8 && clean) {
        const g2 = play("roar_05", 0.8, 1, 0.35);
        if (g2) crowd.push(g2);
      }
    },
    thud() {
      for (const g of crowd) g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      crowd = [];
      play("ball_bounce_away_01", 0.9, 0.55, 0, 700);
      play("catch_02", 1.2, 0.45, 0, 500);
      play("dribble_05", 0.9, 0.45, 0.02, 400);
    },
    dispose() {
      samples.dispose();
      void ctx.close();
    },
  };
}
