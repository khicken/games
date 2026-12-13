// Synthesized ambience, used only when public/sfx has no recordings (audio-amb-rec.ts is the real one): wind, distant
// Euclid Ave traffic, snow hush, rain, crowd murmur, and sparse birds / crickets.
// Beds are looping noise sources whose gains and filters are ridden toward targets on a slow timer (not per frame).

import type { Weather } from "./contracts";
import { type Core, noiseShot, panner, rand, tone } from "./audio-core";

export interface AmbState {
  hours: number;
  weather: Weather;
  zone: string | null;
  crowd: number;
  x?: number;
  z?: number;
  inside?: boolean;
  room?: "pool" | "room" | null;
}

interface Bed {
  src: AudioBufferSourceNode;
  f: BiquadFilterNode;
  g: GainNode;
}

function bed(c: Core, buf: AudioBuffer, type: BiquadFilterType, freq: number, q: number, rate = 1): Bed {
  const src = c.ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.playbackRate.value = rate;
  const f = c.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.ctx.createGain();
  g.gain.value = 0;
  src.connect(f).connect(g).connect(c.amb);
  src.start(c.ctx.currentTime, Math.random() * (buf.duration - 0.5));
  return { src, f, g };
}

const STREET = /euclid|uptown|street|ave|cedar|adelbert-rd|mlk/i;
const BUSY = /tink|thwing|ksl|leutner|fribley|uptown|quad|wade/i;

export function createAmbience(c: Core) {
  const wind = bed(c, c.brown, "bandpass", 500, 0.7);
  const gust = bed(c, c.pink, "bandpass", 900, 2.5, 0.8);
  const traffic = bed(c, c.brown, "lowpass", 260, 0.5, 0.7);
  const hush = bed(c, c.pink, "highpass", 5000, 0.4);
  const rain = bed(c, c.white, "highpass", 1800, 0.5);
  // Crowd babble: two formant-ish bands on pink noise, gently gated.
  const crowdA = bed(c, c.pink, "bandpass", 450, 1.6, 0.9);
  const crowdB = bed(c, c.pink, "bandpass", 1300, 2.2, 1.1);

  let st: AmbState = { hours: 15, weather: "snow", zone: null, crowd: 0 };
  let windPhase = Math.random() * 10;
  let nextCar = 0;
  let nextBird = 0;
  let nextCricket = 0;
  let alive = true;

  const ride = (p: AudioParam, v: number, tc = 1.2) => p.setTargetAtTime(v, c.ctx.currentTime, tc);

  function tick() {
    if (!alive) return;
    const t = c.ctx.currentTime;
    const night = st.hours < 6.5 || st.hours > 18.5;
    const snow = st.weather === "snow";
    const street = st.zone ? STREET.test(st.zone) : false;
    const busy = st.zone ? BUSY.test(st.zone) : false;

    // Wind: slow random walk in level and pitch, gusts on top. December by the lake is windy.
    windPhase += 0.5;
    const base = st.weather === "clear" ? 0.07 : 0.11;
    const w = base * (0.75 + 0.35 * Math.sin(windPhase * 0.13) + 0.2 * Math.sin(windPhase * 0.041 + 1));
    ride(wind.g.gain, w, 1.5);
    ride(wind.f.frequency, 380 + 260 * (0.5 + 0.5 * Math.sin(windPhase * 0.09)), 2);
    const g = Math.max(0, Math.sin(windPhase * 0.07 + 2) - 0.55) * 0.12;
    ride(gust.g.gain, g, 1.2);
    ride(gust.f.frequency, 700 + 900 * Math.max(0, Math.sin(windPhase * 0.11)), 1.5);

    // Distant traffic on Euclid Ave: always there, much closer on the street.
    ride(traffic.g.gain, (street ? 0.22 : 0.07) * (night ? 0.6 : 1), 2);
    if (t > nextCar) {
      nextCar = t + rand(street ? 3 : 7, street ? 8 : 18);
      const pan = rand(-0.8, 0.8);
      const d = panner(c, c.amb, pan);
      const v = street ? 0.12 : 0.035;
      // A car passing: rising then falling filtered noise (tyres on wet road) over ~4 s.
      noiseShot(c, d, t, { type: "bandpass", freq: 300, freqTo: 900, q: 0.8, peak: v, attack: 2.0, decay: 2.2, buf: c.pink });
      if (snow || st.weather === "rain") noiseShot(c, d, t + 0.6, { type: "highpass", freq: 2500, peak: v * 0.5, attack: 1.4, decay: 1.8 });
    }

    // Snow hush: a soft high air. Rain: steady hiss.
    ride(hush.g.gain, snow ? 0.025 : 0, 3);
    ride(rain.g.gain, st.weather === "rain" ? 0.09 : 0, 3);

    // Crowd murmur scales with nearby people.
    const crowd = Math.min(1, st.crowd > 1 ? st.crowd / 12 : Math.max(0, st.crowd)) + (busy && !night ? 0.08 : 0);
    const wob = 0.8 + 0.3 * Math.sin(t * 0.7) * Math.sin(t * 1.9);
    ride(crowdA.g.gain, crowd * 0.13 * wob, 0.6);
    ride(crowdB.g.gain, crowd * 0.06 * wob, 0.6);
    ride(crowdA.f.frequency, 380 + rand(0, 160), 0.3);
    ride(crowdB.f.frequency, 1100 + rand(0, 500), 0.3);

    // Birds: sparse by day. In December only a few chickadees and cardinals; snow quiets them.
    if (!night && st.weather !== "rain" && t > nextBird) {
      nextBird = t + rand(snow ? 9 : 4, snow ? 22 : 11);
      bird(c, t + rand(0, 0.5));
    }
    // Crickets only on summer nights.
    const month = new Date().getMonth();
    if (night && month >= 5 && month <= 8 && st.weather !== "rain" && t > nextCricket) {
      nextCricket = t + 0.9;
      for (let i = 0; i < 3; i++) cricket(c, t + i * 0.3 + rand(0, 0.08));
    }
  }

  const timer = window.setInterval(() => {
    try {
      tick();
    } catch {
      /* audio must never throw */
    }
  }, 500);

  return {
    set(s: AmbState) {
      st = s;
    },
    dispose() {
      alive = false;
      clearInterval(timer);
      for (const b of [wind, gust, traffic, hush, rain, crowdA, crowdB]) {
        try {
          b.src.stop();
          b.src.disconnect();
          b.g.disconnect();
        } catch {
          /* already stopped */
        }
      }
    },
  };
}

function bird(c: Core, t: number) {
  const d = panner(c, c.amb, rand(-0.9, 0.9));
  const kind = Math.random();
  if (kind < 0.5) {
    // Chickadee "fee-bee": two clean whistles, the second lower.
    tone(c, d, t, { freq: 3950, freqTo: 3900, peak: 0.018, attack: 0.02, decay: 0.28 });
    tone(c, d, t + 0.36, { freq: 3400, freqTo: 3350, peak: 0.016, attack: 0.02, decay: 0.3 });
  } else {
    // Cardinal "cheer cheer": down-slurred chirps.
    const n = 3 + Math.floor(rand(0, 3));
    for (let i = 0; i < n; i++) tone(c, d, t + i * 0.22, { freq: 4200, freqTo: 2100, peak: 0.016, attack: 0.01, decay: 0.15 });
  }
}

function cricket(c: Core, t: number) {
  const d = panner(c, c.amb, rand(-0.7, 0.7));
  for (let i = 0; i < 3; i++) tone(c, d, t + i * 0.028, { freq: 4700, peak: 0.01, attack: 0.003, decay: 0.018 });
}
