// Synthesized one-shot sounds: footsteps per surface, jumps, throws, snowballs, squirrels, coffee, bells, jingles, UI.

import type { GameEvent, Surface, Vehicle } from "./contracts";
import { type Core, noiseShot, OSC, panner, rand, tone } from "./audio-core";

let stepSide = 1;
let lastStep = 0;

export function footstep(c: Core, surface: Surface, run: boolean) {
  const t = c.ctx.currentTime + 0.005;
  if (t - lastStep < 0.12) return;
  lastStep = t;
  stepSide = -stepSide;
  const v = (run ? 1.25 : 0.85) * rand(0.8, 1.1);
  const d = panner(c, c.sfx, stepSide * 0.12);
  switch (surface) {
    case "snow": {
      // Crunch: a dense run of tiny filtered grains over ~140 ms, plus a soft compression thump.
      const grains = run ? 14 : 11;
      for (let i = 0; i < grains; i++) {
        const tt = t + (i / grains) * rand(0.1, 0.16) + rand(0, 0.01);
        noiseShot(c, d, tt, { type: "bandpass", freq: rand(1400, 4200), q: rand(2, 5), peak: 0.16 * v * rand(0.5, 1), attack: 0.001, decay: rand(0.008, 0.025) });
      }
      noiseShot(c, d, t, { type: "lowpass", freq: 380, peak: 0.22 * v, attack: 0.005, decay: 0.1, buf: c.brown });
      break;
    }
    case "grass":
      noiseShot(c, d, t, { type: "bandpass", freq: rand(1800, 2800), q: 0.8, peak: 0.07 * v, attack: 0.012, decay: 0.09 });
      noiseShot(c, d, t, { type: "lowpass", freq: 260, peak: 0.12 * v, attack: 0.004, decay: 0.06, buf: c.brown });
      break;
    case "water":
      noiseShot(c, d, t, { type: "bandpass", freq: 900, freqTo: 2600, q: 2, peak: 0.16 * v, attack: 0.01, decay: 0.18 });
      tone(c, d, t + 0.03, { freq: rand(500, 800), freqTo: rand(1200, 1600), peak: 0.03 * v, attack: 0.005, decay: 0.06 });
      break;
    case "wood":
      tone(c, d, t, { freq: rand(150, 190), freqTo: 90, peak: 0.18 * v, attack: 0.002, decay: 0.09 });
      noiseShot(c, d, t, { type: "bandpass", freq: 1200, q: 3, peak: 0.08 * v, attack: 0.001, decay: 0.04 });
      break;
    case "stone":
    case "road":
    case "path":
    default: {
      const hard = surface === "stone" ? 1.2 : surface === "road" ? 0.9 : 1;
      // Heel then toe: two short clicks with a low body.
      noiseShot(c, d, t, { type: "bandpass", freq: rand(2600, 3400) * hard, q: 1.5, peak: 0.09 * v, attack: 0.001, decay: 0.03 });
      noiseShot(c, d, t + 0.035, { type: "bandpass", freq: rand(1800, 2400) * hard, q: 1.2, peak: 0.05 * v, attack: 0.001, decay: 0.035 });
      noiseShot(c, d, t, { type: "lowpass", freq: 300, peak: 0.16 * v, attack: 0.002, decay: 0.06, buf: c.brown });
      // Winter campus: a little slush grit on paved paths.
      noiseShot(c, d, t + 0.01, { type: "highpass", freq: 3500, peak: 0.02 * v, attack: 0.005, decay: 0.07 });
    }
  }
}

function whoosh(c: Core, t: number, peak = 0.12, len = 0.28) {
  noiseShot(c, c.sfx, t, { type: "bandpass", freq: 350, freqTo: 1800, q: 1.4, peak, attack: len * 0.55, decay: len * 0.45, buf: c.pink });
}

function splat(c: Core, t: number, me: boolean) {
  const v = me ? 1.4 : 0.9;
  noiseShot(c, c.sfx, t, { type: "lowpass", freq: 2200, freqTo: 500, peak: 0.3 * v, attack: 0.002, decay: 0.16 });
  for (let i = 0; i < 6; i++)
    noiseShot(c, c.sfx, t + rand(0, 0.06), { type: "bandpass", freq: rand(1800, 4000), q: 4, peak: 0.08 * v, attack: 0.001, decay: rand(0.01, 0.03) });
  if (me) tone(c, c.sfx, t, { freq: 110, freqTo: 55, peak: 0.25, attack: 0.002, decay: 0.15 });
}

// A flock taking off: a rush of quick, papery wingbeats that fade as the birds climb away.
function flutter(c: Core, t: number) {
  const beats = 22;
  for (let i = 0; i < beats; i++) {
    const tt = t + (i / beats) * 0.9 + rand(0, 0.03);
    const fade = 1 - i / beats;
    noiseShot(c, c.sfx, tt, { type: "bandpass", freq: rand(500, 1300), q: rand(0.8, 1.6), peak: 0.06 * fade * rand(0.6, 1), attack: 0.004, decay: rand(0.03, 0.06), buf: c.pink });
  }
}

function chitter(c: Core, t: number) {
  // Eastern gray squirrel: a fast burst of short nasal chirps, then a churr.
  const n = 7 + Math.floor(rand(0, 5));
  const dest = panner(c, c.sfx, rand(-0.4, 0.4));
  for (let i = 0; i < n; i++) {
    const tt = t + i * rand(0.045, 0.06);
    const f = rand(2600, 3600);
    tone(c, dest, tt, { type: "triangle", freq: f, freqTo: f * 0.65, peak: 0.05, attack: 0.003, decay: 0.03 });
  }
  noiseShot(c, dest, t + n * 0.05, { type: "bandpass", freq: 3000, q: 6, peak: 0.04, attack: 0.01, decay: 0.2, rate: 0.5 });
}

function pour(c: Core, t: number) {
  // Liquid into a cup: a band of noise that climbs in pitch as the cup fills, with bubbles.
  noiseShot(c, c.sfx, t, { type: "bandpass", freq: 500, freqTo: 1500, q: 6, peak: 0.09, attack: 0.08, decay: 1.4 });
  noiseShot(c, c.sfx, t, { type: "lowpass", freq: 700, peak: 0.05, attack: 0.1, decay: 1.3, buf: c.brown });
  for (let i = 0; i < 16; i++) {
    const tt = t + 0.1 + rand(0, 1.3);
    const f = rand(500, 900) + (tt - t) * 500;
    tone(c, c.sfx, tt, { freq: f, freqTo: f * 1.5, peak: 0.025, attack: 0.002, decay: 0.035 });
  }
  // Cup clink at the end.
  tone(c, c.sfx, t + 1.55, { freq: 2400, peak: 0.04, attack: 0.001, decay: 0.25 });
  tone(c, c.sfx, t + 1.55, { freq: 3710, peak: 0.02, attack: 0.001, decay: 0.18 });
}

// A church bell: inharmonic partials (hum, prime, tierce, quint, nominal...) with long, staggered decays.
const BELL = [
  [0.5, 0.55, 5.5],
  [1, 0.4, 3.8],
  [1.183, 0.28, 3.2],
  [1.506, 0.2, 2.6],
  [2, 0.24, 2.2],
  [2.514, 0.12, 1.6],
  [2.662, 0.1, 1.4],
  [3.011, 0.08, 1.1],
  [4.166, 0.05, 0.8],
] as const;

function bellNote(c: Core, t: number, f: number, v: number) {
  const out = c.ctx.createGain();
  out.gain.value = v;
  out.connect(c.sfx);
  out.connect(c.verb);
  for (const [r, a, d] of BELL) tone(c, out, t, { freq: f * r, peak: a * 0.18, attack: 0.004, decay: d });
  noiseShot(c, out, t, { type: "bandpass", freq: f * 3, q: 2, peak: 0.05, attack: 0.001, decay: 0.05 });
}

function chapelBell(c: Core, t: number) {
  // Westminster quarter phrase on the Amasa Stone Chapel bells, distant.
  const E4 = 329.63,
    C4 = 261.63,
    D4 = 293.66,
    G3 = 196;
  const notes = [E4, C4, D4, G3, G3, D4, E4, C4];
  notes.forEach((f, i) => bellNote(c, t + i * 0.62 + (i >= 4 ? 0.5 : 0), f, i === 3 || i === 7 ? 0.9 : 0.7));
}

function jingle(c: Core, t: number, notes: number[], step: number, v: number, sparkle = false) {
  OSC.cue = true;
  notes.forEach((f, i) => {
    const tt = t + i * step;
    tone(c, c.ui, tt, { type: "triangle", freq: f, peak: 0.12 * v, attack: 0.008, decay: 0.45 });
    tone(c, c.ui, tt, { type: "sine", freq: f * 2, peak: 0.04 * v, attack: 0.005, decay: 0.3 });
    tone(c, c.verb, tt, { type: "sine", freq: f, peak: 0.05 * v, attack: 0.01, decay: 0.6 });
  });
  if (sparkle) for (let i = 0; i < 10; i++) tone(c, c.ui, t + notes.length * step + i * 0.04, { freq: rand(2500, 5200), peak: 0.025, attack: 0.002, decay: 0.12 });
  OSC.cue = false;
}

const N = (semi: number) => 523.25 * Math.pow(2, semi / 12); // C5 based

export function questJingle(c: Core) {
  jingle(c, c.ctx.currentTime + 0.02, [N(0), N(4), N(7), N(12)], 0.085, 1, true);
}

export function levelJingle(c: Core) {
  const t = c.ctx.currentTime + 0.02;
  jingle(c, t, [N(-5), N(0), N(4), N(7)], 0.1, 1);
  // Held chord on top.
  for (const s of [0, 4, 7, 12]) {
    tone(c, c.ui, t + 0.42, { type: "triangle", freq: N(s), peak: 0.07, attack: 0.02, decay: 1.4 });
    tone(c, c.verb, t + 0.42, { type: "sine", freq: N(s) * 2, peak: 0.03, attack: 0.03, decay: 1.6 });
  }
  for (let i = 0; i < 16; i++) tone(c, c.ui, t + 0.45 + i * 0.05, { freq: rand(2500, 6000), peak: 0.02, attack: 0.002, decay: 0.15 });
}

// ---- Activities: bike, Spartan Dash, tag ----

// Thumb bike bell: a bright struck dome, two quick dings, inharmonic partials.
function bikeBell(c: Core, t: number, v: number) {
  for (const dt of [0, 0.13]) {
    for (const [r, a, d] of [[1, 0.2, 0.7], [2.76, 0.09, 0.4], [5.4, 0.04, 0.22], [1.51, 0.05, 0.5]] as const) {
      tone(c, c.sfx, t + dt, { freq: 2100 * r, peak: a * v, attack: 0.001, decay: d });
    }
    tone(c, c.verb, t + dt, { freq: 2100, peak: 0.05 * v, attack: 0.002, decay: 0.8 });
    noiseShot(c, c.sfx, t + dt, { type: "highpass", freq: 5000, peak: 0.05 * v, attack: 0.001, decay: 0.02 });
  }
}

// Racks, scooters and skateboards
function rideSfx(c: Core, t: number, kind: "take" | "dock" | "board" | "pickup" | "pop" | "clack" | "bump", veh: Vehicle) {
  switch (kind) {
    case "take":
    case "dock":
      // the dock latch: a metal clunk, and an electric chirp for a scooter
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 1400, q: 4, peak: 0.12, attack: 0.001, decay: 0.06 });
      tone(c, c.sfx, t, { freq: 220, freqTo: 140, peak: 0.12, attack: 0.002, decay: 0.09 });
      if (veh === "scooter") {
        tone(c, c.sfx, t + 0.08, { type: "square", freq: kind === "take" ? 1320 : 990, peak: 0.025, attack: 0.002, decay: 0.07 });
        tone(c, c.sfx, t + 0.17, { type: "square", freq: kind === "take" ? 1760 : 660, peak: 0.025, attack: 0.002, decay: 0.09 });
      }
      break;
    case "board":
      // board slapped down on the pavement
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 900, q: 1.5, peak: 0.22, attack: 0.001, decay: 0.07 });
      tone(c, c.sfx, t, { freq: 160, freqTo: 90, peak: 0.16, attack: 0.001, decay: 0.08 });
      break;
    case "pickup":
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 1200, q: 2, peak: 0.08, attack: 0.001, decay: 0.05 });
      tone(c, c.sfx, t + 0.03, { freq: 300, freqTo: 420, peak: 0.05, attack: 0.002, decay: 0.07 });
      break;
    case "pop":
      // tail snapped on the ground: a sharp wooden pop
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 1700, q: 2.5, peak: 0.3, attack: 0.001, decay: 0.045 });
      tone(c, c.sfx, t, { freq: 420, freqTo: 180, peak: 0.16, attack: 0.001, decay: 0.05 });
      break;
    case "clack":
      // four wheels and the deck landing
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 1100, q: 1.6, peak: 0.28, attack: 0.001, decay: 0.08 });
      noiseShot(c, c.sfx, t + 0.018, { type: "bandpass", freq: 1500, q: 2, peak: 0.16, attack: 0.001, decay: 0.05 });
      tone(c, c.sfx, t, { freq: 130, freqTo: 70, peak: 0.2, attack: 0.001, decay: 0.1 });
      break;
    case "bump":
      // small wheels over a kerb
      tone(c, c.sfx, t, { freq: 110, freqTo: 70, peak: 0.12, attack: 0.001, decay: 0.07 });
      noiseShot(c, c.sfx, t, { type: "lowpass", freq: 700, peak: 0.1, attack: 0.001, decay: 0.06, buf: c.brown });
      break;
  }
}

function bikeSfx(c: Core, t: number, kind: "summon" | "mount" | "dismount" | "bell" | "brake" | "crash", far: boolean, veh: Vehicle = "bike") {
  switch (kind) {
    case "bell":
      bikeBell(c, t, far ? 0.45 : 1);
      break;
    case "summon":
      // freewheel ticking that speeds up as it rolls in, then a soft tire hum
      for (let i = 0; i < 18; i++) {
        const tt = t + Math.pow(i / 18, 0.7) * 0.9;
        noiseShot(c, c.sfx, tt, { type: "bandpass", freq: 3800, q: 8, peak: 0.05, attack: 0.001, decay: 0.012 });
      }
      noiseShot(c, c.sfx, t, { type: "lowpass", freq: 300, freqTo: 600, peak: 0.06, attack: 0.25, decay: 0.8, buf: c.brown });
      break;
    case "mount":
      tone(c, c.sfx, t, { freq: 140, freqTo: 90, peak: 0.12, attack: 0.002, decay: 0.08 });
      noiseShot(c, c.sfx, t + 0.04, { type: "bandpass", freq: 2600, q: 5, peak: 0.06, attack: 0.001, decay: 0.03 });
      break;
    case "dismount":
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 2200, q: 6, peak: 0.05, attack: 0.001, decay: 0.03 });
      tone(c, c.sfx, t + 0.05, { freq: 900, freqTo: 700, peak: 0.03, attack: 0.002, decay: 0.08 });
      break;
    case "brake":
      // rubber on pavement
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 1800, freqTo: 1300, q: 3, peak: 0.1, attack: 0.02, decay: 0.45 });
      tone(c, c.sfx, t, { type: "sawtooth", freq: 820, freqTo: 760, peak: 0.012, attack: 0.03, decay: 0.4 });
      break;
    case "crash":
      noiseShot(c, c.sfx, t, { type: "lowpass", freq: 600, peak: 0.35, attack: 0.002, decay: 0.25, buf: c.brown });
      tone(c, c.sfx, t, { freq: 100, freqTo: 45, peak: 0.25, attack: 0.002, decay: 0.2 });
      for (let i = 0; i < 5; i++) tone(c, c.sfx, t + 0.05 + i * 0.07, { freq: rand(1800, 3200), peak: 0.03, attack: 0.001, decay: 0.15 });
      if (veh === "bike") bikeBell(c, t + 0.1, 0.2);
      break;
  }
}

function dashSfx(c: Core, t: number, kind: "count" | "go" | "check" | "finish" | "best" | "quit") {
  switch (kind) {
    case "count":
      tone(c, c.ui, t, { type: "square", freq: 880, peak: 0.05, attack: 0.002, decay: 0.16 });
      break;
    case "go":
      tone(c, c.ui, t, { type: "square", freq: 1760, peak: 0.06, attack: 0.002, decay: 0.45 });
      tone(c, c.verb, t, { freq: 1760, peak: 0.04, attack: 0.004, decay: 0.6 });
      break;
    case "check":
      jingle(c, t, [N(7), N(12), N(16)], 0.06, 0.7);
      break;
    case "finish":
      jingle(c, t, [N(0), N(4), N(7), N(12)], 0.09, 1);
      break;
    case "best":
      levelJingle(c);
      break;
    case "quit":
      jingle(c, t, [N(4), N(0)], 0.1, 0.5);
      break;
  }
}

function tagSfx(c: Core, t: number, kind: "invite" | "start" | "it" | "tagged" | "end" | "win" | "lose" | "no") {
  switch (kind) {
    case "invite":
      jingle(c, t, [N(7), N(4), N(7)], 0.07, 0.6);
      break;
    case "start":
      tone(c, c.ui, t, { type: "square", freq: 1320, peak: 0.05, attack: 0.002, decay: 0.12 });
      tone(c, c.ui, t + 0.14, { type: "square", freq: 1760, peak: 0.06, attack: 0.002, decay: 0.3 });
      break;
    case "it":
      tone(c, c.sfx, t, { freq: 160, freqTo: 80, peak: 0.2, attack: 0.002, decay: 0.12 });
      jingle(c, t + 0.03, [N(5), N(0), N(-5)], 0.07, 0.7);
      break;
    case "tagged":
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 1800, q: 1.5, peak: 0.15, attack: 0.001, decay: 0.06 });
      jingle(c, t + 0.03, [N(7), N(12)], 0.06, 0.7);
      break;
    case "win":
      jingle(c, t, [N(0), N(4), N(7), N(12)], 0.09, 1, true);
      break;
    case "lose":
    case "end":
      jingle(c, t, [N(7), N(3), N(0)], 0.12, 0.6);
      break;
    case "no":
      tone(c, c.ui, t, { freq: 440, freqTo: 330, peak: 0.05, attack: 0.004, decay: 0.15 });
      break;
  }
}

export function playEvent(c: Core, ev: GameEvent) {
  const t = c.ctx.currentTime + 0.005;
  switch (ev.t) {
    case "step":
      footstep(c, ev.surface, ev.run);
      break;
    case "splash": {
      // into the water: a heavy slap and the spray falling back (the water step, bigger)
      const v = 0.5 + ev.k;
      noiseShot(c, c.sfx, t, { type: "lowpass", freq: 1800, freqTo: 400, peak: 0.26 * v, attack: 0.003, decay: 0.22, buf: c.brown });
      noiseShot(c, c.sfx, t + 0.02, { type: "bandpass", freq: 900, freqTo: 2600, q: 1.5, peak: 0.16 * v, attack: 0.01, decay: 0.3 });
      for (let i = 0; i < 5; i++) tone(c, c.sfx, t + 0.05 + rand(0, 0.25), { freq: rand(500, 900), freqTo: rand(1200, 1800), peak: 0.025 * v, attack: 0.004, decay: 0.05 });
      break;
    }
    case "rustle": {
      // twigs and leaves brushing past: a few short breaths of high noise, very quiet
      const p = 0.035 * ev.k * (ev.me ? 1 : 0.4);
      for (let i = 0; i < 3; i++) noiseShot(c, c.sfx, t + i * rand(0.05, 0.1), { type: "bandpass", freq: rand(3200, 5600), q: 0.7, peak: p * rand(0.5, 1), attack: 0.03, decay: rand(0.06, 0.13) });
      break;
    }
    case "jump":
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 600, freqTo: 1400, q: 1, peak: 0.06, attack: 0.04, decay: 0.12, buf: c.pink });
      noiseShot(c, c.sfx, t, { type: "lowpass", freq: 250, peak: 0.1, attack: 0.002, decay: 0.05, buf: c.brown });
      break;
    case "land": {
      const v = Math.min(1.6, 0.5 + ev.speed / 8);
      noiseShot(c, c.sfx, t, { type: "lowpass", freq: 420, peak: 0.28 * v, attack: 0.002, decay: 0.12, buf: c.brown });
      noiseShot(c, c.sfx, t, { type: "lowpass", freq: 140, peak: 0.3 * v, attack: 0.002, decay: 0.14, buf: c.brown }); // body thud (noise: no oscillator in play)
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 2500, q: 1, peak: 0.05 * v, attack: 0.002, decay: 0.08 });
      break;
    }
    case "primary":
      whoosh(c, t, 0.08, 0.18);
      break;
    case "whoosh":
      whoosh(c, t);
      break;
    case "hit":
      splat(c, t, ev.me);
      break;
    case "catch":
      tone(c, c.sfx, t, { freq: 180, freqTo: 120, peak: 0.16, attack: 0.002, decay: 0.08 });
      noiseShot(c, c.sfx, t, { type: "bandpass", freq: 1500, q: 2, peak: 0.08, attack: 0.001, decay: 0.05 });
      jingle(c, t + 0.05, [N(7), N(12)], 0.06, 0.5);
      break;
    case "squirrel":
      chitter(c, t);
      break;
    case "flutter":
      flutter(c, t);
      break;
    case "coffee":
      pour(c, t);
      break;
    case "bell":
      chapelBell(c, t);
      break;
    case "quest":
      if (ev.done) questJingle(c);
      else jingle(c, t, [N(7), N(12)], 0.08, 0.6);
      break;
    case "level":
      levelJingle(c);
      break;
    case "toast":
      tone(c, c.ui, t, { freq: 1320, peak: 0.04, attack: 0.004, decay: 0.12 });
      break;
    case "shake":
      noiseShot(c, c.sfx, t, { type: "lowpass", freq: 200, peak: 0.1 * Math.min(1, ev.amount), attack: 0.005, decay: 0.2, buf: c.brown });
      break;
    case "bike":
      if (ev.kind === "bell" && ev.veh === "scooter") {
        // e-scooter: an electronic two-tone horn chirp instead of a bell
        tone(c, c.sfx, t, { type: "square", freq: 1250, peak: ev.far ? 0.015 : 0.035, attack: 0.003, decay: 0.09 });
        tone(c, c.sfx, t + 0.12, { type: "square", freq: 1250, peak: ev.far ? 0.015 : 0.035, attack: 0.003, decay: 0.09 });
      } else bikeSfx(c, t, ev.kind, !!ev.far, ev.veh ?? "bike");
      break;
    case "ride":
      rideSfx(c, t, ev.kind, ev.veh);
      break;
    case "dash":
      dashSfx(c, t, ev.kind);
      break;
    case "tag":
      tagSfx(c, t, ev.kind);
      break;
    case "zone":
    case "say":
      break;
  }
}

export function uiSound(c: Core, kind: "click" | "hover" | "open" | "close" | "chat" | "join" | "leave" | "xp") {
  const t = c.ctx.currentTime + 0.002;
  const u = c.ui;
  switch (kind) {
    case "click":
      tone(c, u, t, { freq: 1700, freqTo: 1200, peak: 0.07, attack: 0.001, decay: 0.05 });
      noiseShot(c, u, t, { type: "highpass", freq: 4000, peak: 0.02, attack: 0.001, decay: 0.015 });
      break;
    case "hover":
      tone(c, u, t, { freq: 2600, peak: 0.012, attack: 0.002, decay: 0.03 });
      break;
    case "open":
      tone(c, u, t, { freq: 660, freqTo: 990, peak: 0.06, attack: 0.005, decay: 0.12, glide: 0.08 });
      noiseShot(c, u, t, { type: "bandpass", freq: 800, freqTo: 2500, q: 1, peak: 0.03, attack: 0.04, decay: 0.08, buf: c.pink });
      break;
    case "close":
      tone(c, u, t, { freq: 880, freqTo: 560, peak: 0.05, attack: 0.005, decay: 0.1, glide: 0.08 });
      break;
    case "chat":
      tone(c, u, t, { freq: 1046, peak: 0.05, attack: 0.003, decay: 0.08 });
      tone(c, u, t + 0.06, { freq: 1568, peak: 0.04, attack: 0.003, decay: 0.1 });
      break;
    case "join":
      jingle(c, t, [N(0), N(7)], 0.07, 0.45);
      break;
    case "leave":
      jingle(c, t, [N(7), N(0)], 0.07, 0.35);
      break;
    case "xp":
      tone(c, u, t, { freq: 1760, peak: 0.04, attack: 0.002, decay: 0.08 });
      tone(c, u, t + 0.05, { freq: 2637, peak: 0.035, attack: 0.002, decay: 0.12 });
      break;
  }
}
