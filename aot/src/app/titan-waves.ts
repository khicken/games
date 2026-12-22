import type { TitanKind } from "./contracts";

export type BossKind = "female" | "armored" | "beast" | "jaw";

// Titans are drawn TITAN_SCALE times their canon height, so they tower over the houses as they do
// on screen. Difficulty math divides it back out (`base()` in titans.ts), so fights stay as tuned.
export const TITAN_SCALE = 1.3;
const S = TITAN_SCALE;

export const BOSS: Record<BossKind, { name: string; jp: string; height: number; text: string; points: number }> = {
  female: { name: "Female Titan", jp: "女型の巨人", height: 14 * S, text: "Cut two limbs, then her nape", points: 1500 },
  armored: { name: "Armored Titan", jp: "鎧の巨人", height: 15 * S, text: "Cut behind both knees, then the nape", points: 2500 },
  beast: { name: "Beast Titan", jp: "獣の巨人", height: 17 * S, text: "Close in through the rocks. Cut his nape", points: 2000 },
  jaw: { name: "Jaw Titan", jp: "顎の巨人", height: 8 * S, text: "Dodge his bite, then cut the nape", points: 1800 },
};

const ROTATION: BossKind[] = ["jaw", "female", "beast", "armored"];

export const isBoss = (k: TitanKind): k is BossKind => k === "female" || k === "armored" || k === "beast" || k === "jaw";

export function bossFor(n: number): BossKind | null {
  if (n === 4) return "female";
  if (n === 7) return "beast";
  if (n === 10) return "armored";
  if (n > 10 && (n - 10) % 3 === 0) return ROTATION[((n - 10) / 3 - 1) % ROTATION.length];
  return null;
}

export const heat = (n: number) => Math.max(0, n - 10);
export const isHorde = (n: number) => n > 10 && (n - 10) % 3 === 2;
// Waves 1 to 4 teach the game. After that the titans get better, and the count grows slowly so a wave is not a grind.
const past = (n: number, from: number) => Math.max(0, n - from);
export const quotaFor = (n: number, boss: boolean) => (boss ? 4 + Math.ceil(Math.min(n, 16) / 2) : Math.round((n <= 5 ? 6 + 2 * n : Math.min(26, 16 + past(n, 5) * 0.7)) * (isHorde(n) ? 1.5 : 1)));
export const damageK = (n: number) => Math.min(2, 1 + past(n, 5) * 0.06);
export const speedK = (n: number) => Math.min(1.6, 1 + past(n, 4) * 0.04);
export const aggroK = (n: number) => Math.min(2.5, 1 + past(n, 4) * 0.12); // how often a titan attacks
export const paceK = (n: number) => Math.min(1.3, 1 + past(n, 5) * 0.025); // how fast an attack plays, the tell stays readable
export const guardP = (n: number) => (n < 6 ? 0 : Math.min(0.5, 0.15 + past(n, 6) * 0.035)); // share of titans that cover the nape
export const depotsOpen = (n: number) => (n >= 11 ? 2 : n >= 6 ? 3 : 5);
// Full nape cuts a boss takes. A boss that returns takes more.
export const bossHits = (k: BossKind, n: number) => (k === "beast" ? 3 : 2) + (n >= 14 ? 1 : 0) + (n >= 26 ? 1 : 0);

export function pickKind(n: number, r: number, R0: (a: number, b: number) => number): [TitanKind, number] {
  const R = (a: number, b: number) => R0(a, b) * S;
  const h = heat(n);
  const tall = Math.min(16, n >= 3 ? 15 + h * 0.1 : n === 2 ? 14 : 12);
  let c = 0;
  const band = (on: boolean, p: number) => on && r < (c += p);
  if (isHorde(n)) {
    if (band(true, 0.45)) return ["crawler", R(4, 6)];
    if (band(true, 0.2)) return ["runner", R(8, 10)];
    return ["abnormal", R(5, 8)];
  }
  if (band(n >= 6, 0.07)) return ["climber", R(8, 12)];
  if (band(n >= 5, 0.08)) return ["runner", R(9, 13)];
  if (band(n >= 3, 0.05)) return ["smiler", R(12, 14)];
  if (band(n >= 3, 0.15)) return ["crawler", R(4, 7)];
  if (band(n >= 2, n >= 3 ? 0.27 + Math.min(0.15, h * 0.01) : 0.28)) return ["abnormal", R(10, 14)];
  if (band(true, 0.12)) return ["normal", R(4, 7)];
  return ["normal", R(8, tall)];
}
