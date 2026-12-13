// Shared Web Audio plumbing for the synthesized CWRU Simulator sound: context, buses, noise buffers, reverb.
// Everything here is created once, lazily, after the first user gesture.

export interface Core {
  ctx: AudioContext;
  master: GainNode; // user volume
  sfx: GainNode;
  amb: GainNode;
  ui: GainNode;
  verb: GainNode; // send into the reverb
  white: AudioBuffer; // 2 s white noise
  pink: AudioBuffer; // 4 s pink noise
  brown: AudioBuffer; // 4 s brown noise
}

export function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}

function noise(ctx: AudioContext, seconds: number, kind: "white" | "pink" | "brown"): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const fade = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  const d = new Float32Array(n + fade);
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0,
      last = 0;
    for (let i = 0; i < n + fade; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "white") d[i] = w * 0.5;
      else if (kind === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    // Crossfade the extra tail into the head, so the loop seam (n-1 -> 0) is continuous.
    for (let i = 0; i < n; i++) out[i] = d[i];
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      out[i] = d[i] * t + d[n + i] * (1 - t);
    }
  }
  return buf;
}

function impulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      // Early reflections in the first 60 ms, then a smooth diffuse tail.
      const er = i < ctx.sampleRate * 0.06 && Math.random() < 0.004 ? 0.6 : 0;
      d[i] = ((Math.random() * 2 - 1) * Math.pow(1 - t, decay) + er * (Math.random() - 0.5)) * 0.5;
    }
  }
  return buf;
}

export function createCore(): Core {
  const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = W.AudioContext || W.webkitAudioContext;
  if (!Ctor) throw new Error("no web audio");
  const ctx = new Ctor({ latencyHint: "interactive" });

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.2;
  // Keep true peak under -1 dBFS.
  const out = ctx.createGain();
  out.gain.value = 0.85;
  comp.connect(out).connect(ctx.destination);

  const master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(comp);

  const bus = (v: number) => {
    const g = ctx.createGain();
    g.gain.value = v;
    g.connect(master);
    return g;
  };
  const sfx = bus(0.9);
  const amb = bus(0.55);
  const ui = bus(0.85); // cues read over the recorded beds (audio-test "mix")

  const conv = ctx.createConvolver();
  conv.buffer = impulse(ctx, 3.2, 3);
  const verbOut = ctx.createGain();
  verbOut.gain.value = 0.35;
  conv.connect(verbOut).connect(master);
  const verb = ctx.createGain();
  verb.gain.value = 1;
  verb.connect(conv);

  return {
    ctx,
    master,
    sfx,
    amb,
    ui,
    verb,
    white: noise(ctx, 2, "white"),
    pink: noise(ctx, 4, "pink"),
    brown: noise(ctx, 4, "brown"),
  };
}

// One-shot helpers. All take an absolute start time.

export function envGain(c: Core, dest: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = c.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return g;
}

export function noiseShot(
  c: Core,
  dest: AudioNode,
  t: number,
  o: { type: BiquadFilterType; freq: number; q?: number; peak: number; attack: number; decay: number; buf?: AudioBuffer; freqTo?: number; rate?: number },
) {
  const src = c.ctx.createBufferSource();
  src.buffer = o.buf ?? c.white;
  src.playbackRate.value = o.rate ?? 1;
  const f = c.ctx.createBiquadFilter();
  f.type = o.type;
  f.frequency.setValueAtTime(o.freq, t);
  if (o.freqTo) f.frequency.exponentialRampToValueAtTime(o.freqTo, t + o.attack + o.decay);
  f.Q.value = o.q ?? 1;
  const g = envGain(c, dest, t, o.peak, o.attack, o.decay);
  src.connect(f).connect(g);
  const off = Math.random() * ((src.buffer?.duration ?? 2) - 1);
  src.start(t, Math.max(0, off));
  src.stop(t + o.attack + o.decay + 0.05);
}

/** Oscillator starts on the UI bus (cues). Tests compare it with every OscillatorNode.start: the rest must be 0 in play. */
export const OSC = { ui: 0, world: [] as number[], cue: false }; // cue: inside a UI jingle (its reverb send counts as UI)

export function tone(
  c: Core,
  dest: AudioNode,
  t: number,
  o: { type?: OscillatorType; freq: number; freqTo?: number; peak: number; attack: number; decay: number; detune?: number; glide?: number },
) {
  const osc = c.ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.freqTo) osc.frequency.exponentialRampToValueAtTime(o.freqTo, t + (o.glide ?? o.attack + o.decay));
  if (o.detune) osc.detune.value = o.detune;
  const g = envGain(c, dest, t, o.peak, o.attack, o.decay);
  osc.connect(g);
  if (dest === c.ui || OSC.cue) OSC.ui++;
  else if (OSC.world.length < 50) OSC.world.push(Math.round(o.freq));
  osc.start(t);
  osc.stop(t + o.attack + o.decay + 0.05);
}

export function panner(c: Core, dest: AudioNode, pan: number): AudioNode {
  if (!c.ctx.createStereoPanner) return dest;
  const p = c.ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(dest);
  return p;
}
