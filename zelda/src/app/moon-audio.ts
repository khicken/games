// Moon prototype: the sound of the drag. A sea that roars in proportion to how fast it is being hauled, a chord that
// opens as the village comes out, a glass voice that sings the moon's bearing, the rope, the bell, the gulls.

export interface AudioState {
  /** Speed of the water, m/s. */
  wv: number;
  /** Speed of the moon, m/s. */
  mv: number;
  tension: number;
  held: boolean;
  /** 0..1: how much of the village is out of the sea. */
  drained: number;
  /** -1..1 moon bearing, left to right on screen. */
  pan: number;
  lamps: number;
  swell: number;
  /** 0..1: the sea hanging on to the village, about to give. */
  strain: number;
}

export interface MoonAudio {
  update(dt: number, s: AudioState): void;
  grab(): void;
  /** A drowned ship breaks the surface. */
  ship(pan: number): void;
  /** The sea lets go of the village. */
  letGo(): void;
  release(): void;
  bell(strength: number, pan: number): void;
  lamp(n: number, pan: number): void;
  lampOut(pan: number): void;
  gulls(): void;
  splash(size: number, pan: number): void;
  shout(pan: number): void;
  cheer(pan: number): void;
  finale(): void;
  level(): { rms: number; peak: number; state: string; clips: number };
  resume(): void;
  suspend(): void;
  dispose(): void;
}

const BASE = "/zelda/sfx/";
const PENTA = [0, 2, 4, 7, 9];
const hz = (semi: number) => 146.83 * Math.pow(2, semi / 12); // from D3
const degree = (n: number) => hz(PENTA[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5));

export function createMoonAudio(volume: number): MoonAudio | null {
  if (typeof AudioContext === "undefined") return null;
  const ac = new AudioContext();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 4;
  comp.attack.value = 0.008;
  comp.release.value = 0.25;
  const master = ac.createGain();
  master.gain.value = 0;
  master.gain.setTargetAtTime(0.72 * volume, ac.currentTime, 0.4);
  master.connect(comp).connect(ac.destination);
  // dev only: lets the test script hear how loud it is
  const meter = process.env.NODE_ENV !== "production" ? ac.createAnalyser() : null;
  if (meter) comp.connect(meter);

  // a long stone room of a sky
  const verb = ac.createConvolver();
  {
    const len = Math.floor(ac.sampleRate * 3.6);
    const b = ac.createBuffer(2, len, ac.sampleRate);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        lp += (rnd() - lp) * 0.45;
        d[i] = lp * Math.pow(1 - i / len, 3.2);
      }
    }
    verb.buffer = b;
  }
  const wetOut = ac.createGain();
  wetOut.gain.value = 0.55;
  verb.connect(wetOut).connect(master);

  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  {
    const d = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.2;
      d[i] = last + (Math.random() * 2 - 1) * 0.12;
    }
  }

  const gain = (v: number, to: AudioNode = master) => {
    const g = ac.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  };
  const filter = (type: BiquadFilterType, f: number, q = 0.7) => {
    const n = ac.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    return n;
  };
  const panner = (p: number, to: AudioNode = master) => {
    const n = ac.createStereoPanner();
    n.pan.value = Math.max(-1, Math.min(1, p));
    n.connect(to);
    return n;
  };

  const clips = new Map<string, AudioBuffer>();
  const loops: AudioBufferSourceNode[] = [];
  let dead = false;
  const load = async (name: string) => {
    try {
      const r = await fetch(`${BASE}${name}.mp3`);
      if (!r.ok) return;
      clips.set(name, await ac.decodeAudioData(await r.arrayBuffer()));
    } catch {}
  };
  const loop = (buf: AudioBuffer, rate: number, ...chain: AudioNode[]) => {
    const s = ac.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.playbackRate.value = rate;
    let n: AudioNode = s;
    for (const c of chain) n = n.connect(c);
    s.start(0, Math.random() * buf.duration);
    loops.push(s);
  };

  const surf = gain(0.0), rain = gain(0), river = gain(0);
  const riverLp = filter("lowpass", 700);
  const rainLp = filter("lowpass", 1200);
  void Promise.all(["bed-sea-1", "bed-river-1", "bed-rain-heavy-1", "bed-wind-1", "creak-1", "creak-2", "creak-3", "creak-4", "creak-5", "swim-1", "swim-3", "swim-5"].map(load)).then(() => {
    if (dead) return;
    const sea = clips.get("bed-sea-1"), rv = clips.get("bed-river-1"), rn = clips.get("bed-rain-heavy-1"), wind = clips.get("bed-wind-1");
    if (sea) loop(sea, 0.85, surf);
    if (rv) loop(rv, 0.6, riverLp, river);
    if (rn) loop(rn, 0.55, rainLp, rain);
    if (wind) loop(wind, 0.8, filter("lowpass", 500), gain(0.12));
  });

  // the roar: low noise that opens up with speed
  const roarLp = filter("lowpass", 120, 0.9), roar = gain(0);
  loop(noise, 0.7, roarLp, roar);
  const hiss = gain(0);
  loop(noise, 1.6, filter("bandpass", 2400, 0.6), hiss);
  // the moon's weight
  const rumble = gain(0);
  for (const f of [36.7, 55.1, 73.6]) {
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.connect(filter("lowpass", 130)).connect(rumble);
    o.start();
  }
  // the sea hanging on: a low groan that climbs as it is stretched
  const groan = gain(0), groanSend = gain(0.6, verb);
  groan.connect(groanSend);
  const groanLp = filter("lowpass", 260, 7);
  groanLp.connect(groan);
  const groaners = [49, 49.9, 73.9].map((f) => {
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.connect(groanLp);
    o.start();
    return { o, f };
  });
  // the chord: D major add 9, spread wide
  const padLp = filter("lowpass", 300, 0.5), pad = gain(0);
  padLp.connect(pad);
  const padSend = gain(0.7, verb);
  pad.connect(padSend);
  const voices = [hz(-12), hz(0), hz(7), hz(14), hz(16), hz(21)];
  voices.forEach((f, i) => {
    for (const det of [-5, 4]) {
      const o = ac.createOscillator();
      o.type = i < 2 ? "sawtooth" : "triangle";
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(gain(i < 2 ? 0.07 : 0.11, panner(((i % 2) * 2 - 1) * (0.15 + i * 0.1), padLp)));
      o.start();
    }
  });
  // the glass voice
  const glass = gain(0), glassSend = gain(0.9, verb);
  glass.connect(glassSend);
  const voice = ac.createOscillator(), voice2 = ac.createOscillator();
  voice.frequency.value = degree(10);
  voice2.frequency.value = degree(10) * 2.003;
  const vib = ac.createOscillator(), vibG = ac.createGain();
  vib.frequency.value = 4.6;
  vibG.gain.value = 3.2;
  vib.connect(vibG);
  vibG.connect(voice.frequency);
  vibG.connect(voice2.frequency);
  voice.connect(glass);
  voice2.connect(gain(0.22, glass));
  voice.start();
  voice2.start();
  vib.start();

  const tone = (type: OscillatorType, f: number, at: number, peak: number, attack: number, decay: number, to: AudioNode, bend = f) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (bend !== f) o.frequency.exponentialRampToValueAtTime(bend, at + attack + decay * 0.8);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    o.connect(g).connect(to);
    o.start(at);
    o.stop(at + attack + decay + 0.05);
  };
  const burst = (at: number, f0: number, f1: number, peak: number, dur: number, to: AudioNode, type: BiquadFilterType = "lowpass") => {
    const s = ac.createBufferSource(), g = ac.createGain(), lp = filter(type, f0);
    s.buffer = noise;
    lp.frequency.setValueAtTime(f0, at);
    lp.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.06, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(lp).connect(g).connect(to);
    s.start(at, Math.random());
    s.stop(at + dur + 0.05);
  };
  const clip = (name: string, vol: number, rate: number, pan: number) => {
    const b = clips.get(name);
    if (!b) return;
    const s = ac.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    s.connect(gain(vol, panner(pan)));
    s.start();
  };
  const room = (p: number, dry: number, send: number) => {
    const n = panner(p, gain(dry));
    n.connect(gain(send / Math.max(dry, 0.01), verb));
    return n;
  };

  let creakT = 0, dripT = 0, lastTension = 0, note = 10;
  const set = (p: AudioParam, v: number, tau = 0.12) => p.setTargetAtTime(v, ac.currentTime, tau);

  return {
    level() {
      if (!meter) return { rms: 0, peak: 0, state: ac.state, clips: clips.size };
      const d = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(d);
      let sum = 0, peak = 0;
      for (const v of d) {
        sum += v * v;
        peak = Math.max(peak, Math.abs(v));
      }
      return { rms: Math.sqrt(sum / d.length), peak, state: ac.state, clips: clips.size };
    },
    update(dt, s) {
      const t = ac.currentTime;
      const w = Math.min(1, s.wv / 34), m = Math.min(1, s.mv / 45);
      set(surf.gain, 0.32 + w * 0.3 - s.drained * 0.14, 0.4);
      set(roar.gain, Math.pow(w, 0.8) * 0.95, 0.18);
      set(roarLp.frequency, 130 + w * 900, 0.2);
      set(hiss.gain, w * w * 0.16);
      set(river.gain, w * 0.7 + (s.drained > 0.5 ? 0.06 : 0), 0.25);
      set(rain.gain, w * 0.6, 0.25);
      set(riverLp.frequency, 500 + w * 1400);
      set(rumble.gain, m * m * 0.22 + (s.held ? s.tension * 0.035 : 0));
      set(pad.gain, (s.held ? 0.05 + m * 0.07 : 0.015) + s.drained * 0.2 + s.swell * 0.28, s.held ? 0.5 : 1.4);
      set(padLp.frequency, 260 + s.drained * 1300 + s.swell * 2200 + m * 500, 0.6);
      // the voice steps along the scale with the bearing of the moon
      const want = 10 + Math.round(s.pan * 6);
      if (want !== note) {
        note = want;
        set(voice.frequency, degree(note), 0.09);
        set(voice2.frequency, degree(note) * 2.003, 0.09);
      }
      set(glass.gain, s.held ? 0.018 + m * 0.085 : 0, s.held ? 0.3 : 0.9);
      set(groan.gain, s.strain * s.strain * 0.34, 0.1);
      set(groanLp.frequency, 140 + s.strain * 520, 0.1);
      for (const { o, f } of groaners) set(o.frequency, f * (1 + s.strain * 0.55), 0.2);
      creakT -= dt * (1 + s.strain * 4);
      const jerk = Math.abs(s.tension - lastTension) / Math.max(dt, 1e-3);
      lastTension = s.tension;
      if (s.held && creakT <= 0 && (jerk > 0.6 || (s.tension > 0.45 && Math.random() < dt * 2))) {
        creakT = 0.55 + Math.random() * 0.5;
        clip(`creak-${1 + ((Math.random() * 5) | 0)}`, 0.16 + s.tension * 0.3, 0.55 + Math.random() * 0.3, -0.1);
      }
      // drips off the roofs once they are out
      dripT -= dt;
      if (s.drained > 0.2 && dripT <= 0) {
        dripT = 0.03 + Math.random() * 0.22 / s.drained;
        const f = 900 + Math.random() * 2200;
        tone("sine", f, t, 0.008 + Math.random() * 0.02, 0.003, 0.07, room(Math.random() * 1.6 - 0.8, 1, 0.5), f * 1.7);
      }
    },
    ship(pan) {
      const t = ac.currentTime;
      // a fog horn from a long way down, then her own bell
      const lp = filter("lowpass", 420, 2);
      lp.connect(room(pan, 0.9, 1.1));
      for (const [f, at] of [[55, 0], [55.6, 0], [82.4, 0], [73.4, 1.9], [74, 1.9], [110, 1.9]]) tone("sawtooth", f, t + at, 0.22, 0.35, 2.0, lp, f * 0.985);
      burst(t, 2400, 140, 0.4, 2.2, room(pan, 0.9, 0.5));
      for (let i = 0; i < 4; i++) tone("sine", 523 * (i % 2 ? 1.19 : 1), t + 1.2 + i * 0.42, 0.07, 0.004, 1.6, room(pan, 0.6, 0.9));
      clip("creak-3", 0.6, 0.5, pan);
    },
    letGo() {
      const t = ac.currentTime;
      // the thud of it giving, then the whole bay pouring away
      tone("sine", 130, t, 0.8, 0.008, 1.4, master, 28);
      burst(t, 900, 90, 0.55, 1.6, master);
      burst(t + 0.05, 400, 5200, 0.34, 1.1, room(0, 0.9, 0.7), "bandpass");
      burst(t + 0.5, 4200, 300, 0.3, 2.4, room(0, 0.8, 0.6));
      clip("creak-1", 0.7, 0.45, 0);
    },
    grab() {
      const t = ac.currentTime;
      tone("sine", 96, t, 0.55, 0.012, 0.9, master, 34);
      // the rope twangs taut
      const lp = filter("lowpass", 1400, 3);
      lp.frequency.exponentialRampToValueAtTime(180, t + 1.1);
      lp.connect(room(0, 1, 0.6));
      tone("sawtooth", 73.4, t, 0.2, 0.006, 1.2, lp, 71);
      tone("sawtooth", 110.6, t, 0.12, 0.006, 0.9, lp, 108);
      burst(t, 2600, 200, 0.35, 0.7, master);
      clip("creak-2", 0.6, 0.6, 0);
    },
    release() {
      const t = ac.currentTime;
      tone("sine", 220, t, 0.1, 0.02, 0.8, room(0, 1, 0.6), 82);
      clip("creak-4", 0.3, 0.8, 0);
    },
    bell(strength, pan) {
      const t = ac.currentTime;
      const out = room(pan, 0.8, 0.7);
      for (const [ratio, level, decay] of [[0.5, 0.5, 7], [1, 0.55, 4.5], [1.188, 0.3, 3], [1.5, 0.18, 2.4], [2, 0.3, 2], [2.52, 0.1, 1.4], [3.01, 0.08, 1], [4.17, 0.05, 0.6]]) {
        tone("sine", 196 * ratio * (1 + (ratio % 1) * 0.002), t, level * strength * 0.34, 0.004, decay, out);
      }
      burst(t, 5000, 900, 0.09 * strength, 0.08, out);
    },
    lamp(n, pan) {
      const t = ac.currentTime;
      const out = room(pan, 0.7, 0.8);
      const f = degree(9 + n);
      tone("sine", f, t, 0.16, 0.006, 1.8, out);
      tone("sine", f * 2.01, t + 0.02, 0.05, 0.004, 0.9, out);
      tone("sine", degree(11 + n), t + 0.16, 0.09, 0.006, 1.6, out);
      burst(t, 700, 2400, 0.08, 0.18, out, "bandpass"); // the wick catching
    },
    lampOut(pan) {
      burst(ac.currentTime, 3500, 300, 0.2, 0.5, room(pan, 0.8, 0.4));
    },
    gulls() {
      const t = ac.currentTime;
      for (let i = 0; i < 16; i++) {
        const at = t + Math.random() * 2.8, f = 1300 + Math.random() * 700;
        const bp = filter("bandpass", 2100, 3);
        bp.connect(room(Math.random() * 1.6 - 0.8, 0.9, 0.5));
        tone("sawtooth", f, at, 0.05 + Math.random() * 0.06, 0.04, 0.16 + Math.random() * 0.25, bp, f * 0.62);
        if (i % 3 === 0) tone("sawtooth", f * 1.04, at + 0.26, 0.05, 0.03, 0.2, bp, f * 0.7);
      }
      for (let i = 0; i < 9; i++) burst(t + i * 0.09 + Math.random() * 0.05, 1500, 500, 0.12, 0.09, master, "bandpass"); // wings
    },
    splash(size, pan) {
      const t = ac.currentTime;
      burst(t, 3200, 220, 0.3 * size, 0.5 + size * 0.7, room(pan, 1, 0.4));
      clip(`swim-${[1, 3, 5][(Math.random() * 3) | 0]}`, 0.5 * size, 0.8, pan);
    },
    shout(pan) {
      // an indignant "oi": two formants sliding from o to i
      const t = ac.currentTime;
      const out = room(pan, 0.9, 0.35);
      const src = ac.createOscillator(), env = ac.createGain();
      src.type = "sawtooth";
      src.frequency.setValueAtTime(330, t);
      src.frequency.linearRampToValueAtTime(430, t + 0.14);
      src.frequency.exponentialRampToValueAtTime(300, t + 0.45);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.5, t + 0.04);
      env.gain.setValueAtTime(0.5, t + 0.28);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      for (const [a, b, level] of [[520, 360, 1], [900, 2500, 0.5]]) {
        const bp = filter("bandpass", a, 7);
        bp.frequency.setValueAtTime(a, t + 0.08);
        bp.frequency.linearRampToValueAtTime(b, t + 0.34);
        src.connect(bp).connect(gain(level, env));
      }
      env.connect(out);
      src.start(t);
      src.stop(t + 0.55);
    },
    cheer(pan) {
      const t = ac.currentTime;
      const out = room(pan, 0.6, 0.8);
      [9, 11, 14].forEach((n, i) => tone("triangle", degree(n), t + i * 0.14, 0.09, 0.01, 0.9, out));
    },
    finale() {
      const t = ac.currentTime;
      const out = room(0, 0.7, 0.9);
      [0, 5, 7, 9, 10, 12, 14, 15, 17].forEach((n, i) => {
        tone("sine", degree(n + 5), t + i * 0.13, 0.11, 0.012, 3.2, out);
        tone("triangle", degree(n + 5) * 0.5, t + i * 0.13, 0.05, 0.05, 2.6, out);
      });
      tone("sine", hz(-24), t, 0.3, 0.3, 4.5, master);
    },
    resume() {
      if (ac.state === "suspended") void ac.resume();
    },
    suspend() {
      void ac.suspend();
    },
    dispose() {
      dead = true;
      for (const s of loops) s.stop();
      void ac.close();
    },
  };
}
