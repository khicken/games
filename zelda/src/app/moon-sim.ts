// HOLLOWMERE moon prototype (?moon=1): the layout, the one sea formula (JS and GLSL), and the moon's weight.
// The sea goes where the moon goes: far from the point under the moon it drains away, and right under it heaps up.

/** Village centre, the spot Wren starts on, and where the moon hangs when nobody pulls it. */
export const VILLAGE = { x: -40, z: 603 } as const;
export const SPAWN = { x: -40, z: 566 } as const;
export const HOME = { x: -40, z: 670 } as const;
export const MOON_ALT = 49;
export const MOON_R = 29;
export const BOUNDS = { x0: -230, x1: 150, z0: 620, z1: 765 };

/** Sea shape: level = -drain * tide.g * smoothstep(r0, r1, d) + heap * exp(-(d/heapR)^2), d = distance to the water point. */
export const SEA = { drain: 10, r0: 105, r1: 195, heap: 11.5, heapR: 36 };

/**
 * How much of that drain the sea has given up. It clings to the village: pulled, it gives a little, strains, then tears
 * away all at once. `strain` is how near it is to letting go, `since` the seconds since it did (large = long ago).
 */
export const tide = { g: 0.16, strain: 0, broke: false, since: 99, times: 0, calm: 0 };

/** Advance the sea's grip. True on the step it lets go. */
export function stepTide(dt: number, wx: number, wz: number): boolean {
  const pull = smoothstep(SEA.r0, SEA.r1, Math.hypot(VILLAGE.x - wx, VILLAGE.z - wz));
  if (!tide.broke) {
    tide.since = 99;
    // the first time it holds hard; after that it knows the way
    tide.strain = clamp(tide.strain + dt * (pull > 0.5 ? pull / (tide.times ? 1.5 : 3.2) : -0.8), 0, 1);
    tide.g += (0.16 + 0.2 * tide.strain - tide.g) * Math.min(1, dt * 3);
    if (tide.strain < 1) return false;
    tide.broke = true;
    tide.since = 0;
    tide.times++;
    tide.calm = 0;
    return true;
  }
  tide.since += dt;
  tide.strain = Math.max(0, tide.strain - dt * 1.6);
  // letting go: fast, with a little overshoot that settles
  const k = Math.min(1, tide.since / 1.5);
  const want = k * k * (3 - 2 * k) + Math.sin(Math.min(1, tide.since / 2.6) * Math.PI) * 0.09;
  tide.g = 0.36 + 0.64 * want;
  // the sea has had the village back for a while: it takes hold again
  tide.calm = pull < 0.08 ? tide.calm + dt : 0;
  if (tide.calm > 2.5) {
    tide.broke = false;
    tide.strain = 0;
  }
  return false;
}

export function resetTide(): void {
  Object.assign(tide, { g: 0.16, strain: 0, broke: false, since: 99, times: 0, calm: 0 });
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Sea surface height without swell at (x, z), with the water gathered at (wx, wz). Mirrors SEA_GLSL. */
export function seaLevel(x: number, z: number, wx: number, wz: number): number {
  const d = Math.hypot(x - wx, z - wz);
  return -SEA.drain * tide.g * smoothstep(SEA.r0, SEA.r1, d) + SEA.heap * Math.exp(-(d * d) / (SEA.heapR * SEA.heapR));
}

const f = (n: number) => n.toFixed(2);
/** uMoonW.xy = the point the water has gathered at; uMoonW.w = tide.g; uSeaR = the two radii of the drain. */
export const SEA_GLSL = /* glsl */ `
uniform vec4 uMoonW; // x, y: water point (x, z); z: flow speed; w: how much the sea has let go
uniform vec2 uSeaR;
float moonLevel(vec2 xz) {
  float d = length(xz - uMoonW.xy);
  return -${f(SEA.drain)} * uMoonW.w * smoothstep(uSeaR.x, uSeaR.y, d) + ${f(SEA.heap)} * exp(-d * d / ${f(SEA.heapR * SEA.heapR)});
}
`;

export interface MoonState {
  /** Ground point under the moon. */
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Where the sea is: it runs after the moon. */
  wx: number;
  wz: number;
  wv: number; // speed of the water point, m/s
  y: number; // height of the moon's centre
  held: boolean;
  grabT: number; // seconds since the current grab
  freeT: number; // seconds since release
  tension: number; // 0..1 pull on the rope
  roll: number; // accumulated spin, radians
  pitch: number;
}

export function newMoon(): MoonState {
  return { x: HOME.x, z: HOME.z, vx: 0, vz: 0, wx: HOME.x, wz: HOME.z, wv: 0, y: MOON_ALT, held: false, grabT: 0, freeT: 99, tension: 0, roll: 0, pitch: 0 };
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** One fixed step. (tx, tz) is where the player is pulling while held. */
export function stepMoon(m: MoonState, dt: number, held: boolean, tx: number, tz: number, time: number): void {
  if (held && !m.held) m.grabT = 0;
  if (!held && m.held) m.freeT = 0;
  m.held = held;
  let ax = 0, az = 0, cap: number;
  tx = clamp(tx, BOUNDS.x0, BOUNDS.x1);
  tz = clamp(tz, BOUNDS.z0, BOUNDS.z1);
  if (held) {
    m.grabT += dt;
    // a moon does not start easily: the pull takes a second to get hold of it
    const w = 0.35 + 1.15 * smoothstep(0.15, 1.3, m.grabT);
    ax = (tx - m.x) * w * w - m.vx * 2 * 0.62 * w;
    az = (tz - m.z) * w * w - m.vz * 2 * 0.62 * w;
    cap = 58;
    const want = Math.hypot(tx - m.x, tz - m.z) / 70;
    m.tension += (clamp(0.25 + want, 0, 1) - m.tension) * Math.min(1, dt * 5);
  } else {
    m.freeT += dt;
    // it coasts, hangs a moment, then the sky takes it back, faster and faster
    const k = smoothstep(3, 9, m.freeT);
    ax = (HOME.x - m.x) * 0.14 * k - m.vx * (0.55 - 0.2 * k);
    az = (HOME.z - m.z) * 0.14 * k - m.vz * (0.55 - 0.2 * k);
    cap = 24;
    m.tension += (0 - m.tension) * Math.min(1, dt * 2);
  }
  m.vx += ax * dt;
  m.vz += az * dt;
  const sp = Math.hypot(m.vx, m.vz);
  if (sp > cap) {
    m.vx *= cap / sp;
    m.vz *= cap / sp;
  }
  m.x += m.vx * dt;
  m.z += m.vz * dt;
  if (m.x < BOUNDS.x0 || m.x > BOUNDS.x1) { m.x = clamp(m.x, BOUNDS.x0, BOUNDS.x1); m.vx *= -0.2; }
  if (m.z < BOUNDS.z0 || m.z > BOUNDS.z1) { m.z = clamp(m.z, BOUNDS.z0, BOUNDS.z1); m.vz *= -0.2; }
  const px = m.wx, pz = m.wz;
  const k = 1 - Math.exp(-dt / 0.75);
  m.wx += (m.x - m.wx) * k;
  m.wz += (m.z - m.wz) * k;
  m.wv += (Math.hypot(m.wx - px, m.wz - pz) / Math.max(dt, 1e-4) - m.wv) * Math.min(1, dt * 6);
  // it dips like a heavy lantern when swung, and breathes when still
  const yT = MOON_ALT - Math.min(9, sp * 0.22) + Math.sin(time * 0.5) * 0.7 - (held ? 2.5 * m.tension : 0);
  m.y += (yT - m.y) * Math.min(1, dt * 1.6);
  m.roll += (m.vx * dt) / (MOON_R * 2.6);
  m.pitch += (m.vz * dt) / (MOON_R * 2.6);
}

// ---------------------------------------------------------------------------------------------------------------------
// Wet memory: the highest water each spot has seen lately, so mud glistens and walls stream after the sea leaves.

export const WET = { x0: -256, z0: 540, cell: 2, nx: 216, nz: 56, dry: 0.2 } as const;

export interface WetField {
  peak: Float32Array;
  update(dt: number, wx: number, wz: number): void;
  at(x: number, z: number): number;
}

export function createWetField(): WetField {
  const peak = new Float32Array(WET.nx * WET.nz);
  for (let j = 0; j < WET.nz; j++) for (let i = 0; i < WET.nx; i++) peak[j * WET.nx + i] = seaLevel(WET.x0 + i * WET.cell, WET.z0 + j * WET.cell, HOME.x, HOME.z);
  return {
    peak,
    update(dt, wx, wz) {
      const fall = WET.dry * dt;
      for (let j = 0; j < WET.nz; j++) {
        const z = WET.z0 + j * WET.cell;
        for (let i = 0; i < WET.nx; i++) {
          const k = j * WET.nx + i;
          const l = seaLevel(WET.x0 + i * WET.cell, z, wx, wz);
          const p = peak[k] - fall;
          peak[k] = l > p ? l : p;
        }
      }
    },
    at(x, z) {
      const i = Math.round(clamp((x - WET.x0) / WET.cell, 0, WET.nx - 1)), j = Math.round(clamp((z - WET.z0) / WET.cell, 0, WET.nz - 1));
      return peak[j * WET.nx + i];
    },
  };
}
