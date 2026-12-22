// Every sound is built here from oscillators and noise, then rendered once to a mono buffer.
import type { MapId } from "@/shared/contracts";

export const SOUND_NAMES = ["step", "coo", "jobOpen", "jobDone", "bag", "startle", "report", "bell", "vote", "voteEnd", "sentAway", "hatch", "mimic", "trouble", "crisisTick", "fixed", "win", "lose", "click", "deny", "join"] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

export const RATE = 44100;
const PEAK = 0.7; // -3 dBFS

type Ctx = OfflineAudioContext;
let noiseData: Float32Array<ArrayBuffer> | null = null;

function noise(): Float32Array<ArrayBuffer> {
  if (!noiseData) {
    noiseData = new Float32Array(RATE * 2);
    for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1;
  }
  return noiseData;
}

// attack, hold at level, then exponential-like release to silence
function env(c: Ctx, t: number, a: number, level: number, hold: number, r: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0, 0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + a);
  g.gain.setValueAtTime(level, t + a + hold);
  g.gain.setTargetAtTime(0, t + a + hold, r / 4);
  g.gain.linearRampToValueAtTime(0, t + a + hold + r * 1.5);
  return g;
}

type Tone = { t?: number; f: number; to?: number; type?: OscillatorType; level?: number; a?: number; hold?: number; r?: number; lp?: number };
function tone(c: Ctx, o: Tone) {
  const { t = 0, f, to, type = "sine", level = 0.5, a = 0.005, hold = 0, r = 0.2, lp } = o;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + a + hold + r);
  let n: AudioNode = osc;
  if (lp) {
    const l = c.createBiquadFilter();
    l.frequency.value = lp;
    n = n.connect(l);
  }
  n.connect(env(c, t, a, level, hold, r)).connect(c.destination);
  osc.start(t);
  osc.stop(t + a + hold + r * 1.5 + 0.02);
}

type Puff = { t?: number; f: number; to?: number; q?: number; type?: BiquadFilterType; level?: number; a?: number; hold?: number; r?: number };
function puff(c: Ctx, o: Puff) {
  const { t = 0, f, to, q = 1, type = "bandpass", level = 0.5, a = 0.004, hold = 0, r = 0.1 } = o;
  const src = c.createBufferSource();
  const b = c.createBuffer(1, noise().length, RATE);
  b.copyToChannel(noise(), 0);
  src.buffer = b;
  src.loop = true;
  const fl = c.createBiquadFilter();
  fl.type = type;
  fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if (to) fl.frequency.exponentialRampToValueAtTime(to, t + a + hold + r);
  src.connect(fl).connect(env(c, t, a, level, hold, r)).connect(c.destination);
  src.start(t, Math.random());
  src.stop(t + a + hold + r * 1.5 + 0.02);
}

// a small metal or wood object: partials with their own decay
function chime(c: Ctx, t: number, f: number, level: number, r: number, parts: [number, number, number][] = [[1, 1, 1], [2.01, 0.3, 0.6], [3.9, 0.12, 0.3]]) {
  for (const [m, l, d] of parts) tone(c, { t, f: f * m, level: level * l, a: 0.003, r: r * d });
}
const wood = (c: Ctx, t: number, f: number, level: number) => {
  tone(c, { t, f, to: f * 0.8, level, a: 0.002, r: 0.07 });
  puff(c, { t, f: f * 3, q: 2, level: level * 0.5, a: 0.001, r: 0.025 });
};

// A pigeon coo: a breathy voiced tone with a rolled "rrr" that opens into a round "oo".
function coo(c: Ctx, t: number, base: number, len: number, level: number) {
  const wave = c.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0.42, 0.16, 0.07, 0.03]));
  const osc = c.createOscillator();
  osc.setPeriodicWave(wave);
  const curve = (pts: number[]) => new Float32Array(pts);
  osc.frequency.setValueCurveAtTime(curve([0.88, 0.97, 1.02, 1.14, 1.22, 1.17, 1.04, 0.9].map((m) => m * base)), t, len);
  const roll = c.createGain();
  roll.gain.value = 0.62;
  const lfo = c.createOscillator();
  lfo.frequency.value = 24 + Math.random() * 5;
  const depth = c.createGain();
  depth.gain.setValueAtTime(0.38, t);
  depth.gain.linearRampToValueAtTime(0.36, t + len * 0.35);
  depth.gain.linearRampToValueAtTime(0.04, t + len * 0.6);
  lfo.connect(depth).connect(roll.gain);
  const throat = c.createBiquadFilter();
  throat.frequency.setValueCurveAtTime(curve([1.6, 2.2, 3.4, 3, 1.8].map((m) => m * base)), t, len);
  throat.Q.value = 3;
  const amp = c.createGain();
  amp.gain.setValueAtTime(0, 0);
  amp.gain.setValueCurveAtTime(curve([0, 0.55, 0.7, 0.5, 0.85, 1, 0.8, 0.4, 0]).map((v) => v * level), t, len);
  osc.connect(throat).connect(roll).connect(amp).connect(c.destination);
  osc.start(t);
  lfo.start(t);
  osc.stop(t + len + 0.02);
  lfo.stop(t + len + 0.02);
  puff(c, { t, f: base * 3.2, q: 1.6, level: level * 0.16, a: len * 0.3, hold: len * 0.3, r: len * 0.25 });
}

export const cooPitch = (slot: number) => 300 * 2 ** ((slot * 1.4) / 12);

type Def = { len: number; db: number; takes?: number; draw(c: Ctx, take: number): void };
// db is the loudest 100 ms of the sound, in dBFS RMS. It sets the mix.
export const DEFS: Record<SoundName, Def> = {
  step: { len: 0.12, db: -32, takes: 4, draw(c, k) {
    puff(c, { f: 620 + k * 90, type: "lowpass", level: 0.5, a: 0.003, r: 0.05 });
    tone(c, { f: 150 + k * 14, to: 90, level: 0.35, r: 0.05 });
  } },
  coo: { len: 0.85, db: -20, takes: 20, draw(c, k) { // take = slot * 2 + phrase
    const f = cooPitch(k >> 1);
    if (k % 2 === 0) coo(c, 0.01, f, 0.6, 0.6);
    else { coo(c, 0.01, f * 1.06, 0.24, 0.45); coo(c, 0.3, f, 0.48, 0.6); }
  } },
  jobOpen: { len: 0.35, db: -23, draw(c) { wood(c, 0, 520, 0.5); wood(c, 0.09, 780, 0.45); } },
  jobDone: { len: 0.8, db: -20, draw(c) { [659, 831, 988].forEach((f, i) => chime(c, i * 0.085, f, 0.3, 0.4)); } },
  bag: { len: 0.6, db: -18, draw(c) {
    puff(c, { f: 2400, to: 300, q: 0.8, level: 0.7, a: 0.02, r: 0.22 });
    tone(c, { t: 0.14, f: 190, to: 65, level: 0.7, r: 0.18 });
    for (let i = 0; i < 7; i++) puff(c, { t: 0.18 + i * 0.045, f: 3500 - i * 250, q: 3, level: 0.18, r: 0.05 });
  } },
  startle: { len: 0.55, db: -19, draw(c) {
    tone(c, { f: 420, to: 900, type: "triangle", level: 0.45, a: 0.01, hold: 0.04, r: 0.1, lp: 2500 });
    for (let i = 0; i < 6; i++) puff(c, { t: 0.05 + i * 0.06, f: 1100, q: 1.2, level: 0.55 - i * 0.07, a: 0.012, r: 0.035 });
  } },
  report: { len: 1, db: -16, draw(c) {
    [0, 0.17, 0.34].forEach((t, i) => tone(c, { t, f: i === 2 ? 784 : 587, type: "triangle", level: 0.5, a: 0.008, hold: i === 2 ? 0.25 : 0.07, r: 0.14, lp: 2200 }));
  } },
  bell: { len: 2.4, db: -16, draw(c) {
    const p: [number, number, number][] = [[0.5, 0.35, 1.2], [1, 1, 1], [1.19, 0.5, 0.8], [1.56, 0.3, 0.6], [2, 0.3, 0.5], [2.66, 0.18, 0.35]];
    [0, 0.55].forEach((t) => chime(c, t, 440, 0.25, 1.1, p));
  } },
  vote: { len: 0.25, db: -23, draw(c) { wood(c, 0, 330, 0.7); puff(c, { t: 0.02, f: 1800, q: 1, level: 0.2, r: 0.05 }); } },
  voteEnd: { len: 0.9, db: -19, draw(c) { for (let i = 0; i < 5; i++) wood(c, i * 0.07, 300 + i * 25, 0.3 + i * 0.05); chime(c, 0.4, 523, 0.45, 0.3); } },
  sentAway: { len: 1.8, db: -19, draw(c) { // burner puff, then a balloon that rises
    puff(c, { f: 500, to: 900, type: "lowpass", level: 0.5, a: 0.08, hold: 0.15, r: 0.3 });
    tone(c, { t: 0.25, f: 294, to: 880, type: "triangle", level: 0.35, a: 0.15, hold: 0.5, r: 0.5, lp: 1800 });
    tone(c, { t: 0.25, f: 297, to: 889, level: 0.25, a: 0.15, hold: 0.5, r: 0.5 });
  } },
  hatch: { len: 0.45, db: -23, draw(c) { wood(c, 0, 210, 0.7); puff(c, { t: 0.02, f: 500, to: 1500, q: 2, level: 0.3, a: 0.05, r: 0.08 }); wood(c, 0.2, 160, 0.55); } },
  mimic: { len: 0.8, db: -22, draw(c) {
    [523, 698, 587, 880, 784, 1175].forEach((f, i) => tone(c, { t: i * 0.065, f, to: f * 1.12, level: 0.3, a: 0.02, r: 0.12 }));
    puff(c, { f: 900, to: 4000, q: 2, level: 0.2, a: 0.25, r: 0.2 });
  } },
  trouble: { len: 1.5, db: -17, draw(c) {
    for (let i = 0; i < 4; i++) tone(c, { t: i * 0.3, f: i % 2 ? 330 : 440, type: "triangle", level: 0.5, a: 0.02, hold: 0.18, r: 0.06, lp: 1600 });
  } },
  crisisTick: { len: 0.2, db: -22, draw(c) { wood(c, 0, 1150, 0.6); tone(c, { f: 575, level: 0.25, r: 0.06 }); } },
  fixed: { len: 1, db: -19, draw(c) {
    tone(c, { f: 220, to: 660, type: "triangle", level: 0.35, a: 0.1, r: 0.2, lp: 2000 });
    chime(c, 0.28, 880, 0.4, 0.45);
  } },
  win: { len: 2, db: -17, draw(c) {
    [392, 494, 587, 494, 784].forEach((f, i) => { const t = i * 0.16; chime(c, t, f, 0.35, i === 4 ? 0.9 : 0.25); tone(c, { t, f: f / 2, type: "triangle", level: 0.2, r: 0.2, lp: 900 }); });
    coo(c, 0.95, 520, 0.6, 0.25);
  } },
  lose: { len: 1.8, db: -18, draw(c) {
    [440, 415, 370].forEach((f, i) => tone(c, { t: i * 0.3, f, to: i === 2 ? f * 0.82 : f, type: "triangle", level: 0.45, a: 0.02, hold: i === 2 ? 0.4 : 0.14, r: 0.25, lp: 1200 }));
  } },
  click: { len: 0.08, db: -26, draw(c) { wood(c, 0, 900, 0.6); } },
  deny: { len: 0.35, db: -22, draw(c) { tone(c, { f: 196, type: "triangle", level: 0.6, hold: 0.05, r: 0.05, lp: 900 }); tone(c, { t: 0.13, f: 165, type: "triangle", level: 0.6, hold: 0.07, r: 0.06, lp: 900 }); } },
  join: { len: 0.5, db: -23, draw(c) { tone(c, { f: 440, to: 660, level: 0.45, a: 0.02, r: 0.1 }); chime(c, 0.12, 880, 0.3, 0.2); } },
};

// ---------- ambience ----------
export const EVENT_DEFS = {
  horn: { len: 3.4, db: -30, draw(c: Ctx) { // far fog horn
    for (const [f, l] of [[98, 0.5], [98.7, 0.4], [147, 0.25], [196, 0.1]]) tone(c, { f, type: "triangle", level: l, a: 0.6, hold: 1.4, r: 0.8, lp: 420 });
  } },
  plop: { len: 0.6, db: -34, draw(c: Ctx) { puff(c, { f: 700, to: 250, q: 1, level: 0.5, a: 0.08, r: 0.2 }); tone(c, { t: 0.14, f: 300, to: 620, level: 0.3, r: 0.07 }); } },
  pass: { len: 3.6, db: -33, draw(c: Ctx) { puff(c, { f: 180, to: 700, type: "lowpass", level: 0.6, a: 1.6, r: 1.2 }); } },
  ring: { len: 0.9, db: -38, draw(c: Ctx) { chime(c, 0, 2093, 0.3, 0.25); chime(c, 0.14, 2093, 0.3, 0.35); } },
  cricket: { len: 0.45, db: -37, draw(c: Ctx) { for (let i = 0; i < 4; i++) tone(c, { t: i * 0.055, f: 4300, level: 0.4, a: 0.008, hold: 0.012, r: 0.015 }); } },
  mower: { len: 7, db: -37, draw(c: Ctx) {
    for (const f of [86, 87.4, 172]) tone(c, { f, to: f * 1.05, type: "sawtooth", level: f > 100 ? 0.15 : 0.35, a: 2.5, hold: 2, r: 1.6, lp: 330 });
  } },
} satisfies Record<string, { len: number; db: number; draw(c: Ctx): void }>;
export type EventName = keyof typeof EVENT_DEFS;

// [event, shortest gap s, longest gap s]
export const AMBIENT_EVENTS: Record<MapId, [EventName, number, number][]> = {
  sf: [["horn", 22, 50], ["plop", 4, 11]],
  ny: [["pass", 8, 20], ["ring", 25, 60]],
  sr: [["cricket", 0.7, 2.6], ["mower", 30, 70]],
};

// Loudest 100 ms window, and the largest sample.
export function measure(d: Float32Array, rate: number) {
  const win = Math.min(d.length, Math.round(rate * 0.1));
  let sum = 0, best = 0, peak = 0, nan = 0;
  for (let i = 0; i < d.length; i++) {
    const v = d[i];
    if (!Number.isFinite(v)) { nan++; continue; }
    if (Math.abs(v) > peak) peak = Math.abs(v);
    sum += v * v;
    if (i >= win) { const o = d[i - win]; if (Number.isFinite(o)) sum -= o * o; }
    if (sum > best) best = sum;
  }
  return { peak, nan, rms: Math.sqrt(best / win) };
}

function level(d: Float32Array, rate: number, db: number) {
  const { peak, rms } = measure(d, rate);
  if (!rms) return;
  const g = Math.min(10 ** (db / 20) / rms, PEAK / peak);
  const fade = Math.round(rate * 0.005);
  for (let i = 0; i < d.length; i++) d[i] *= g * Math.min(1, (d.length - i) / fade);
}

async function render(len: number, db: number, draw: (c: Ctx) => void): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(1, Math.ceil(len * RATE), RATE);
  draw(c);
  const b = await c.startRendering();
  level(b.getChannelData(0), RATE, db);
  return b;
}
export const renderSound = (name: SoundName, take = 0) => render(DEFS[name].len, DEFS[name].db, (c) => DEFS[name].draw(c, take));
export const renderEvent = (name: EventName) => render(EVENT_DEFS[name].len, EVENT_DEFS[name].db, EVENT_DEFS[name].draw);

// Seamless noise bed. Filtered by hand so that the loop point can be crossfaded.
const BEDS: Record<MapId, { lp: number; hum: number; swell: number; db: number }> = {
  sf: { lp: 520, hum: 0, swell: 0.6, db: -40 }, // water
  ny: { lp: 230, hum: 0.012, swell: 0.15, db: -38 }, // city
  sr: { lp: 900, hum: 0, swell: 0.35, db: -46 }, // evening air
};
export function renderBed(map: MapId): AudioBuffer {
  const rate = 22050, n = rate * 19, f = rate * 2;
  const { lp, hum, swell, db } = BEDS[map];
  const raw = new Float32Array(n + f);
  const k = 1 - Math.exp((-2 * Math.PI * lp) / rate);
  let a = 0, b = 0, low = 0;
  for (let i = 0; i < raw.length; i++) {
    a += k * (Math.random() * 2 - 1 - a);
    b += k * (a - b);
    low += 0.004 * (b - low);
    const t = i / rate;
    const s = 1 - swell * (0.5 + 0.25 * Math.sin(t * 1.9) + 0.25 * Math.sin(t * 0.77 + 2));
    raw[i] = (b - low) * s + hum * (Math.sin(t * 2 * Math.PI * 120) + 0.5 * Math.sin(t * 2 * Math.PI * 181));
  }
  const out = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate });
  const d = out.getChannelData(0);
  d.set(raw.subarray(0, n));
  for (let i = 0; i < f; i++) d[i] = raw[i] * Math.sqrt(i / f) + raw[n + i] * Math.sqrt(1 - i / f);
  level(d, rate, db);
  return out;
}

// The loop under a crisis: two soft thumps and a wooden tick.
export const renderTension = () => render(1.2, -26, (c) => {
  tone(c, { f: 130, to: 80, type: "triangle", level: 0.7, a: 0.008, r: 0.12, lp: 600 });
  tone(c, { t: 0.22, f: 115, to: 75, type: "triangle", level: 0.5, a: 0.008, r: 0.12, lp: 600 });
  wood(c, 0.7, 700, 0.12);
});
