// Recorded ambience (public/sfx through audio-samples.ts): the campus by day or by night, birds by season, wind,
// distant traffic and HealthLine buses near Euclid, rain, the snow hush, the fair crowd at the booths, water at the
// lagoon and Doan Brook, and indoors the room tone or Veale's pool hall. Each bed is one seamless loop whose gain is
// ridden toward a target twice a second (never per frame); outdoor beds share a bus that is low-passed and turned
// down when you go inside. No oscillators: nothing here is synthesized.

import type { AmbPlaces, CampusData, XZ } from "./contracts";
import { FAIR } from "./club-list";
import type { AmbState } from "./audio-amb";
import type { Core } from "./audio-core";
import { ENV } from "./render-env";
import { SampleBed, playSample, type Samples } from "./audio-samples";


/** Place-sound sources from the map: water shores and Euclid every ~8 m, stream centre lines as baked. */
export function ambPlaces(data: CampusData, streams: { pts: Float32Array }[]): AmbPlaces {
  const line = (pts: XZ[], closed: boolean, out: number[], step = 8) => {
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], k = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
      for (let j = 0; j < k; j++) out.push(x0 + ((x1 - x0) * j) / k, z0 + ((z1 - z0) * j) / k);
    }
  };
  const water: number[] = [], euclid: number[] = [], brook: number[] = [];
  for (const a of data.areas) if (a.kind === "water") line(a.poly, true, water);
  for (const p of data.paths) if (p.name && /^euclid av/i.test(p.name) && p.kind !== "footway") line(p.pts, false, euclid, 10);
  for (const s of streams) for (let i = 0; i + 2 < s.pts.length; i += 3) brook.push(s.pts[i], s.pts[i + 2]);
  return { water, brook, euclid, fair: [FAIR.x, FAIR.z] };
}

const near = (pts: number[], x: number, z: number) => {
  let best = 1e9, bi = -1;
  for (let i = 0; i < pts.length; i += 2) {
    const d = (pts[i] - x) ** 2 + (pts[i + 1] - z) ** 2;
    if (d < best) (best = d), (bi = i);
  }
  return { d: Math.sqrt(best), x: bi >= 0 ? pts[bi] : x, z: bi >= 0 ? pts[bi + 1] : z };
};
const ss = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createRecordedAmbience(c: Core, s: Samples) {
  const ctx = c.ctx;
  // the recordings sit lower than the old synth beds: measured in audio-test, a UI click must stand 9 dB+ over them
  const trim = ctx.createGain();
  trim.gain.value = 0.5;
  trim.connect(c.amb);
  // outdoor bus: muffled and quieter behind walls
  const outLp = ctx.createBiquadFilter();
  outLp.type = "lowpass";
  outLp.frequency.value = 20000;
  const out = ctx.createGain();
  outLp.connect(out).connect(trim);
  // the fair's murmur loses its top with distance, so no one's words carry across the quad
  const crowdLp = ctx.createBiquadFilter();
  crowdLp.type = "lowpass";
  crowdLp.frequency.value = 1200;
  crowdLp.connect(outLp);
  const bed = (n: string, dest: AudioNode = outLp, panned = false) => new SampleBed(ctx, s, n, dest, panned);
  const B = {
    day: bed("campus-day"),
    night: bed("campus-night"),
    spring: bed("birds-spring"),
    winter: bed("birds-winter"),
    wind: bed("wind"),
    traffic: bed("traffic", outLp, true),
    rain: bed("rain"),
    snow: bed("snow"),
    crowd: bed("crowd", crowdLp, true),
    lagoon: bed("lagoon", outLp, true),
    brook: bed("brook", outLp, true),
    room: bed("room", trim),
    pool: bed("pool", trim),
  };
  let st: AmbState = { hours: 15, weather: "clear", zone: null, crowd: 0 };
  let places: AmbPlaces | null = null;
  let windPhase = Math.random() * 10;
  let nextBus = 0;
  let alive = true;

  function tick() {
    if (!alive) return;
    const t = ctx.currentTime, h = st.hours;
    const day = ss(5.2, 7.2, h) * (1 - ss(18.2, 20.2, h)); // 1 by day, 0 by night
    const dawn = ss(4.8, 5.8, h) * (1 - ss(7, 8.5, h)); // the chorus at first light
    const month = new Date().getMonth(); // 0 Jan
    const warm = month >= 2 && month <= 8; // March-September: the spring chorus; otherwise the few winter birds
    const rain = st.weather === "rain", snow = st.weather === "snow", grey = st.weather === "cloudy" || rain || snow;
    const inside = !!st.inside, x = st.x ?? 0, z = st.z ?? 0;

    // walls: outdoor beds muffled to a low rumble indoors
    outLp.frequency.setTargetAtTime(inside ? 500 : 20000, t, 0.25);
    out.gain.setTargetAtTime(inside ? 0.3 : 1, t, 0.25);

    B.day.set(day * (rain ? 0.35 : snow ? 0.45 : 0.55));
    B.night.set((1 - day) * 0.45);
    const birds = (rain ? 0.15 : snow ? 0.4 : 1) * (day + dawn * 0.8);
    B.spring.set(warm ? birds * 0.4 : 0, 3);
    B.winter.set(warm ? 0 : birds * 0.35, 3);

    // wind: a slow random walk in level, stronger under cloud and in snow
    windPhase += 0.5;
    const w = (grey ? 0.32 : 0.2) * (0.7 + 0.3 * Math.sin(windPhase * 0.13) + 0.25 * Math.max(0, Math.sin(windPhase * 0.07 + 2)));
    B.wind.set(w, 1.5);

    B.rain.set(rain ? 0.7 : 0, 3);
    B.snow.set(snow ? 0.55 : 0, 3);

    if (places) {
      // Euclid: the distant rumble everywhere, the street itself within ~150 m, and a bus now and then
      const e = near(places.euclid, x, z), dE = e.d;
      const street = 1 - ss(25, 160, dE);
      B.traffic.set((0.22 + 0.6 * street) * (day > 0.5 ? 1 : 0.6), 2, street > 0.2 ? Math.sign(e.x - x) * 0.4 : 0);
      if (dE < 90 && !inside && t > nextBus) {
        nextBus = t + 35 + Math.random() * 50 * (day > 0.5 ? 1 : 2.5);
        const g = 0.5 * (1 - ss(10, 90, dE));
        playSample(ctx, s, "bus", outLp, { gain: g, pan: Math.max(-0.8, Math.min(0.8, (e.x - x) / 30)), rate: 0.95 + Math.random() * 0.1, lp: 2500 + 9000 * (1 - ss(10, 90, dE)) });
      } else if (dE < 140) s.get("bus"); // fetch it before it is needed

      // the fair: booths' murmur within ~70 m by day, plus nearby players
      const fd = Math.hypot(places.fair[0] - x, places.fair[1] - z);
      const fair = (1 - ss(15, 75, fd)) * (0.3 + 0.7 * day);
      B.crowd.set(Math.min(0.9, fair * 0.8 + st.crowd * 0.25), 1, fd > 20 ? Math.sign(places.fair[0] - x) * 0.3 : 0);
      crowdLp.frequency.setTargetAtTime(1200 + 4800 * (1 - ss(15, 75, fd)), ctx.currentTime, 0.5);

      // water: lapping at the lagoon edge (none when it is iced over), the brook within ~35 m
      const wa = near(places.water, x, z), ice = ss(0.45, 0.8, ENV.snow.value);
      B.lagoon.set(0.6 * (1 - ss(4, 40, wa.d)) * (1 - ice), 1, Math.sign(wa.x - x) * 0.5);
      const br = near(places.brook, x, z);
      B.brook.set(0.7 * (1 - ss(5, 40, br.d)), 1, Math.sign(br.x - x) * 0.5);
    } else B.traffic.set(0.25 * (day > 0.5 ? 1 : 0.6));

    // indoors: the pool hall in Veale, room tone and air handling everywhere else
    B.pool.set(inside && st.room === "pool" ? 0.75 : 0, 0.4);
    B.room.set(inside && st.room !== "pool" ? 0.5 : 0, 0.4);
  }

  const timer = window.setInterval(() => {
    try {
      tick();
    } catch {
      /* audio must never throw */
    }
  }, 500);

  return {
    set(next: AmbState) {
      const inChanged = !!next.inside !== !!st.inside || next.room !== st.room;
      st = next;
      if (inChanged)
        try {
          tick(); // walls close at once, not on the next half-second
        } catch {
          /* never throw */
        }
    },
    setPlaces(p: AmbPlaces) {
      places = p;
    },
    /** For tests: which beds are audible now. */
    levels() {
      const o: Record<string, number> = {};
      for (const [k, b] of Object.entries(B)) o[k] = +(b.playing ? b.level : 0).toFixed(3);
      return o;
    },
    dispose() {
      alive = false;
      clearInterval(timer);
      for (const b of Object.values(B)) b.dispose();
      try {
        out.disconnect();
      } catch {
        /* gone */
      }
    },
  };
}
export type RecordedAmbience = ReturnType<typeof createRecordedAmbience>;
