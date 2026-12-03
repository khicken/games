// Campus life: XP, levels, titles, CaseCash, cosmetic unlocks. Persists to localStorage "cwru-progress".

import type { GameEvent, Progress } from "./contracts";

export const PROGRESS_KEY = "cwru-progress";
const SAVE_VERSION = 1;

// Level -> title. Index = first level that earns the title.
const TITLES: [level: number, title: string][] = [
  [1, "Freshman"],
  [3, "Sophomore"],
  [5, "Junior"],
  [7, "Senior"],
  [9, "Grad Student"],
  [12, "PhD Candidate"],
  [15, "Professor"],
  [20, "Spartan Legend"],
];

export function titleFor(level: number): string {
  let t = TITLES[0][1];
  for (const [l, name] of TITLES) if (level >= l) t = name;
  return t;
}

// XP needed to go from `level` to `level + 1`.
export function xpToNext(level: number): number {
  return 100 + 50 * (level - 1);
}

// Cosmetic id -> level that unlocks it. Items not listed here are always free.
// Ids are "<slot>-<value>" matching AvatarLook fields: hat-*, top-*, print-*.
export const UNLOCKS: Readonly<Record<string, number>> = {
  "hat-cap": 2,
  "print-case": 2,
  "top-jersey": 3,
  "print-spartans": 3,
  "hat-earmuffs": 4,
  "top-puffer": 5,
  "print-cwru": 5,
  "print-thinkbox": 6,
  "print-number": 7,
  "hat-grad": 8,
  "top-labcoat": 9,
};

export const UNLOCK_NAMES: Readonly<Record<string, string>> = {
  "hat-cap": "Baseball cap",
  "print-case": "CASE tee print",
  "top-jersey": "Spartans jersey",
  "print-spartans": "Spartans print",
  "hat-earmuffs": "Lake-effect earmuffs",
  "top-puffer": "Cleveland winter puffer",
  "print-cwru": "CWRU print",
  "print-thinkbox": "think[box] print",
  "print-number": "Jersey number print",
  "hat-grad": "Graduation cap",
  "top-labcoat": "Lab coat",
};

// True if the cosmetic is free or the player has reached its level.
export function isUnlocked(id: string, p: Pick<Progress, "level" | "unlocked">): boolean {
  const need = UNLOCKS[id];
  return need === undefined || p.level >= need || p.unlocked.includes(id);
}

export interface ProgressStore {
  readonly p: Progress;
  snapshot(): Progress; // new object only when something changed (cheap for React diffing)
  addXp(xp: number, out: GameEvent[]): void;
  addCoins(n: number): void;
  stat(key: string, add?: number): number;
  markDone(id: string): void;
  isDone(id: string): boolean;
  save(): void; // writes if dirty
  reset(): void;
}

function emptyProgress(): Progress {
  return { xp: 0, level: 1, title: titleFor(1), coins: 0, unlocked: [], done: [], stats: {} };
}

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

function load(): Progress {
  const p = emptyProgress();
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(PROGRESS_KEY) : null;
    if (!raw) return p;
    const j = JSON.parse(raw) as Record<string, unknown>;
    if (!j || typeof j !== "object") return p;
    p.level = Math.floor(num(j.level, 1, 99, 1));
    p.xp = Math.floor(num(j.xp, 0, 1e7, 0));
    p.coins = Math.floor(num(j.coins, 0, 1e7, 0));
    p.title = titleFor(p.level);
    if (Array.isArray(j.unlocked)) p.unlocked = j.unlocked.filter((s): s is string => typeof s === "string" && s in UNLOCKS);
    if (Array.isArray(j.done)) p.done = j.done.filter((s): s is string => typeof s === "string" && s.length < 40).slice(0, 200);
    if (j.stats && typeof j.stats === "object")
      for (const [k, v] of Object.entries(j.stats as Record<string, unknown>)) if (k.length < 40) p.stats[k] = Math.floor(num(v, 0, 1e9, 0));
  } catch {
    // corrupt or blocked storage: start fresh
  }
  return p;
}

export function createProgressStore(): ProgressStore {
  const p = load();
  let dirty = false;
  let snap: Progress | null = null;
  const touch = () => {
    dirty = true;
    snap = null;
  };

  const unlockUpTo = (out: GameEvent[]) => {
    for (const id in UNLOCKS) {
      if (UNLOCKS[id] <= p.level && !p.unlocked.includes(id)) {
        p.unlocked.push(id);
        out.push({ t: "toast", text: `Unlocked: ${UNLOCK_NAMES[id] ?? id}`, icon: "🎁" });
      }
    }
  };

  return {
    p,
    snapshot() {
      if (!snap) snap = { ...p, unlocked: p.unlocked.slice(), done: p.done.slice(), stats: { ...p.stats } };
      return snap;
    },
    addXp(xp, out) {
      if (xp <= 0) return;
      p.xp += Math.round(xp);
      while (p.xp >= xpToNext(p.level) && p.level < 99) {
        p.xp -= xpToNext(p.level);
        p.level++;
        const old = p.title;
        p.title = titleFor(p.level);
        out.push({ t: "level", level: p.level, title: p.title });
        if (p.title !== old) out.push({ t: "toast", text: `You're a ${p.title} now!`, icon: "🎓" });
        p.coins += 5 * p.level;
        unlockUpTo(out);
      }
      touch();
    },
    addCoins(n) {
      p.coins = Math.max(0, p.coins + Math.round(n));
      touch();
    },
    stat(key, add = 0) {
      if (add) {
        p.stats[key] = (p.stats[key] ?? 0) + add;
        touch();
      }
      return p.stats[key] ?? 0;
    },
    markDone(id) {
      if (!p.done.includes(id)) {
        p.done.push(id);
        touch();
      }
    },
    isDone(id) {
      return p.done.includes(id);
    },
    save() {
      if (!dirty) return;
      dirty = false;
      try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({ v: SAVE_VERSION, ...p }));
      } catch {
        // storage full or blocked: keep playing
      }
    },
    reset() {
      Object.assign(p, emptyProgress());
      touch();
    },
  };
}
