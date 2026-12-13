// The one sample module: every recorded sound in the game (public/sfx/, made by scripts/sfx-build.mjs, credited in
// public/sfx/CREDITS.md) is fetched and decoded here. The manifest says what exists; a missing or fake manifest
// leaves the old synthesized beds in charge (audio.ts). Files marked lazy are fetched on first use; the rest start
// loading on Play. Nothing here throws: a clip that fails to load is simply silent.

export interface SampleInfo {
  dur: number;
  loop?: boolean;
  pad?: number; // loops: s of the loop stored before and after it; play loopStart = pad .. loopEnd = pad + dur
  takes?: [number, number][]; // sprite: [start, length] of each take, seconds
  lazy?: boolean;
}
export interface SfxManifest {
  v: 1;
  fake: boolean;
  files: Record<string, SampleInfo>;
  attribution: string[]; // CC BY lines that must be shown in the game
}

const BASE = "/cwru/sfx/";
let manifestP: Promise<SfxManifest | null> | null = null;

/** The manifest, fetched once (null when there are no recordings). Safe before Play: no audio is touched. */
export function sfxManifest(): Promise<SfxManifest | null> {
  if (!manifestP)
    manifestP = fetch(BASE + "manifest.json", { cache: "no-cache" })
      .then((r) => (r.ok ? (r.json() as Promise<SfxManifest>) : null))
      .then((m) => (m && m.v === 1 && m.files ? m : null))
      .catch(() => null);
  return manifestP;
}

/** CC BY lines for the settings page (empty when there are none). */
export async function sfxAttribution(): Promise<string[]> {
  const m = await sfxManifest();
  return m?.attribution ?? [];
}

export interface Samples {
  readonly manifest: SfxManifest;
  has(name: string): boolean;
  info(name: string): SampleInfo | undefined;
  /** The decoded buffer if it is ready; otherwise starts loading it and returns null. */
  get(name: string): AudioBuffer | null;
  load(name: string): Promise<AudioBuffer | null>;
  /** For tests: names decoded so far. */
  loaded(): string[];
}

export function createSamples(ctx: BaseAudioContext, manifest: SfxManifest): Samples {
  const bufs = new Map<string, AudioBuffer>();
  const pending = new Map<string, Promise<AudioBuffer | null>>();
  const load = (name: string): Promise<AudioBuffer | null> => {
    if (!manifest.files[name]) return Promise.resolve(null);
    let p = pending.get(name);
    if (!p) {
      p = fetch(BASE + name + ".ogg")
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((a) => ctx.decodeAudioData(a))
        .then((b) => (bufs.set(name, b), b))
        .catch(() => null);
      pending.set(name, p);
    }
    return p;
  };
  for (const [n, f] of Object.entries(manifest.files)) if (!f.lazy) void load(n);
  return {
    manifest,
    has: (n) => !!manifest.files[n],
    info: (n) => manifest.files[n],
    get(n) {
      const b = bufs.get(n);
      if (b) return b;
      void load(n);
      return null;
    },
    load,
    loaded: () => [...bufs.keys()],
  };
}

/** A looping recording on its own gain (and optional pan), started at a random point. Silent until the buffer is in. */
export class SampleBed {
  readonly g: GainNode;
  private src: AudioBufferSourceNode | null = null;
  private pan: StereoPannerNode | null = null;
  level = 0;
  constructor(
    private ctx: AudioContext,
    private s: Samples,
    readonly name: string,
    dest: AudioNode,
    panned = false,
  ) {
    this.g = ctx.createGain();
    this.g.gain.value = 0;
    if (panned && ctx.createStereoPanner) {
      this.pan = ctx.createStereoPanner();
      this.g.connect(this.pan).connect(dest);
    } else this.g.connect(dest);
  }
  /** Ride toward v (0..1+) over tc s. Loads and starts the loop the first time it is wanted. */
  set(v: number, tc = 1.5, pan?: number) {
    this.level = v;
    if (v > 0.001 && !this.src) {
      const b = this.s.get(this.name);
      if (b) {
        const src = this.ctx.createBufferSource();
        src.buffer = b;
        const info = this.s.info(this.name), pad = info?.pad ?? 0, len = pad && info ? info.dur : b.duration;
        src.loop = true;
        if (pad) (src.loopStart = pad), (src.loopEnd = pad + len);
        src.connect(this.g);
        src.start(this.ctx.currentTime, pad + Math.random() * len);
        this.src = src;
      }
    }
    this.g.gain.setTargetAtTime(Math.max(0, v), this.ctx.currentTime, tc);
    if (this.pan && pan !== undefined) this.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), this.ctx.currentTime, 0.4);
  }
  get playing() {
    return !!this.src;
  }
  /** The running loop (to ride its playbackRate), or null before it starts. */
  get source() {
    return this.src;
  }
  dispose() {
    try {
      this.src?.stop();
      this.src?.disconnect();
      this.g.disconnect();
      this.pan?.disconnect();
    } catch {
      /* already stopped */
    }
    this.src = null;
  }
}

/**
 * Play a recording once (a take from a sprite, or the whole clip). rate shifts pitch and speed together; pan -1..1;
 * lp, when given, low-passes it (distance, walls). Returns false when the clip is not loaded yet.
 */
export function playSample(ctx: AudioContext, s: Samples, name: string, dest: AudioNode, o: { gain: number; rate?: number; pan?: number; take?: number; lp?: number; at?: number }): boolean {
  const b = s.get(name);
  if (!b) return false;
  const info = s.info(name);
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = o.rate ?? 1;
  const g = ctx.createGain();
  g.gain.value = o.gain;
  let tail: AudioNode = g;
  if (o.pan !== undefined && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, o.pan));
    tail = g.connect(p);
  }
  if (o.lp) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = o.lp;
    src.connect(f).connect(g);
  } else src.connect(g);
  tail.connect(dest);
  const t = o.at ?? ctx.currentTime;
  const takes = info?.takes;
  if (takes && takes.length) {
    const k = takes[(o.take ?? Math.floor(Math.random() * takes.length)) % takes.length];
    src.start(t, k[0], k[1]);
  } else src.start(t);
  src.onended = () => {
    try {
      src.disconnect();
      tail.disconnect();
    } catch {
      /* gone */
    }
  };
  return true;
}
