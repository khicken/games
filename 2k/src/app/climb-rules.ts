// The climb's numbers, in one place for tuning. Pure: no three.js, no DOM.

export const FLOOR = 2.8; // metres
export const FIRST_FLOORS = 5; // the first jump: the roofline
export const CHALK_FLOORS = 6; // the figure on the water tank
export const GRACE = 0.12; // s past the top before he falls
export const CHALK_Y = CHALK_FLOORS * FLOOR;

/** The clean window before the top. Two falls in a row widen it a little (solo only, unsaid). */
export const cleanWindow = (falls: number) => (falls >= 2 ? 0.31 : 0.25);

/** How many floors this jump can reach: walking 2, sprinting 4, +1 per clean slam in a row. */
export const ceilingFloors = (sprint: boolean, streak: number) => Math.min(CHALK_FLOORS, (sprint ? 4 : 2) + streak);

/** Seconds from takeoff to the top: 1.2 s for the shortest climb, 2.5 s for the highest. */
export const topTime = (floors: number) => 1.2 + (floors - 2) * 0.325;

/** Height of the feet at time t: a thrown ball, then a moment at the top. */
export function climbY(t: number, T: number, H: number): number {
  const u = Math.min(1, Math.max(0, t / T));
  return H * u * (2 - u);
}

/**
 * When the windows knock. The last one is the moment the clean window opens; the gaps before it grow toward it, so the
 * ear learns one shape for every height: quick, slower, slower, long, NOW.
 */
export function knockTimes(T: number, clean: number): number[] {
  const out = [T - clean];
  for (let gap = 0.4; out[0] - gap > 0.08; gap = Math.max(0.1, gap * 0.74)) out.unshift(out[0] - gap);
  return out;
}

export type Release = "early" | "clean" | "late";
export function judge(t: number, T: number, clean: number): Release {
  if (t < T - clean) return "early";
  return t <= T + GRACE ? "clean" : "late";
}
