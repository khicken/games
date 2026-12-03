// Campus life: the onboarding quest chain + repeating dailies. One tracked quest at a time.
// life.ts reports actions (notify) and resolves live target positions (resolve); the runner owns the state.

import type { GameEvent, Quest } from "./contracts";
import type { ProgressStore } from "./life-progress";

export type QuestAction = "ol" | "feed" | "coffee" | "highfive" | "use" | "deliver" | "catch" | "snowhit" | "watch" | "club";

export interface QuestDef {
  id: string;
  title: string;
  detail: string;
  xp: number;
  coins: number;
  action?: QuestAction; // completes (or counts) on this action
  place?: string; // zone id for reach/use quests and the target
  reach?: number; // completes when within this many meters of the target
  count?: number; // number of actions needed
  timed?: boolean; // "make it to class before the bell"
  snowOnly?: boolean;
}

export const CHAIN: QuestDef[] = [
  { id: "welcome", title: "Welcome to Case", detail: "Talk to your orientation leader", xp: 50, coins: 10, action: "ol" },
  { id: "squirrel", title: "Feed a squirrel on the Case Quad", detail: "Stand still near a squirrel and feed it", xp: 60, coins: 5, action: "feed" },
  { id: "coffee", title: "Grab a coffee at KSL", detail: "Order at the coffee cart by the library", xp: 60, coins: 5, action: "coffee", place: "ksl" },
  { id: "class", title: "Make it to class at Strosacker", detail: "Get to Strosacker before the bell rings", xp: 100, coins: 15, place: "strosacker", reach: 5, timed: true },
  { id: "spartie", title: "Find Spartie", detail: "Give the Spartan mascot a high five", xp: 80, coins: 10, action: "highfive" },
  { id: "lagoon", title: "Visit Wade Lagoon", detail: "Walk to the lagoon by the art museum", xp: 80, coins: 10, place: "wade-lagoon", reach: 14 },
  { id: "leutner", title: "Lunch at Leutner", detail: "Grab lunch at Leutner Commons", xp: 80, coins: 10, action: "use", place: "leutner" },
  { id: "thinkbox", title: "Tour think[box]", detail: "Check out the think[box] makerspace", xp: 80, coins: 10, action: "use", place: "sears" },
  { id: "srv", title: "Climb Cedar Hill to SRV", detail: "Hike up the hill to the South Residential Village", xp: 120, coins: 20, place: "srv", reach: 18 },
];

export const DAILIES: QuestDef[] = [
  { id: "d-deliver", title: "Return a lost Case ID", detail: "Find the owner and hand it back", xp: 70, coins: 10, action: "deliver" },
  { id: "d-catch", title: "Catch 3 frisbees", detail: "Catch frisbees on the quad", xp: 70, coins: 10, action: "catch", count: 3 },
  { id: "d-snow", title: "Hit 5 snowballs", detail: "Hit students or players with snowballs", xp: 80, coins: 12, action: "snowhit", count: 5, snowOnly: true },
  { id: "d-feed", title: "Feed 3 squirrels", detail: "The quad squirrels are always hungry", xp: 60, coins: 8, action: "feed", count: 3 },
  { id: "d-watch", title: "Watch the Thwing open mic", detail: "Take a seat at the stage near Thwing", xp: 60, coins: 8, action: "watch", place: "thwing" },
  { id: "d-cma", title: "Take a photo at the CMA", detail: "The art museum is free. Snap a photo", xp: 70, coins: 10, action: "use", place: "cma" },
  { id: "d-clubs", title: "Sign up for 3 clubs", detail: "Visit the club fair tables on the quad", xp: 70, coins: 10, action: "club", count: 3 },
  { id: "d-spartie", title: "High-five Spartie", detail: "Spartie roams the Case Quad", xp: 50, coins: 8, action: "highfive" },
];

export interface QuestRunner {
  current(): Quest | null;
  def(): QuestDef | null;
  // live target position: resolver returns false if unknown
  update(dt: number, px: number, pz: number, snowing: boolean, out: GameEvent[]): void;
  notify(a: QuestAction, place: string | null, out: GameEvent[]): boolean; // true if it advanced the quest
  setDeliverName(name: string): void;
}

export function createQuestRunner(
  store: ProgressStore,
  resolve: (d: QuestDef, out: { x: number; z: number; y?: number }) => boolean,
  onStart: (d: QuestDef) => void,
): QuestRunner {
  let def: QuestDef | null = null;
  let quest: Quest | null = null;
  let n = 0;
  let started = false;
  const target = { x: 0, z: 0, y: 0 as number | undefined };
  let hasTarget = false;
  let deliverName = "";
  let snowNow = false;

  const pickNext = (): QuestDef | null => {
    for (const q of CHAIN) if (!store.isDone(q.id)) return q;
    // dailies cycle
    let idx = store.stat("dailyIdx");
    for (let k = 0; k < DAILIES.length; k++) {
      const d = DAILIES[(idx + k) % DAILIES.length];
      if (d.snowOnly && !snowNow) continue;
      if (k > 0) store.stat("dailyIdx", k);
      idx = (idx + k) % DAILIES.length;
      return d;
    }
    return DAILIES[0];
  };

  const build = () => {
    if (!def) {
      quest = null;
      return;
    }
    const title = def.id === "d-deliver" && deliverName ? `Return ${deliverName}'s lost ID` : def.title;
    quest = {
      id: def.id,
      title,
      detail: def.detail,
      target: hasTarget ? target : null,
      progress: def.count ? { n, of: def.count } : undefined,
      xp: def.xp,
      timer: def.timed ? (quest?.id === def.id ? quest.timer : undefined) : undefined,
    };
  };

  const start = (out: GameEvent[]) => {
    def = pickNext();
    n = 0;
    started = true;
    quest = null;
    if (!def) return;
    onStart(def);
    hasTarget = resolve(def, target);
    build();
    const q = quest as Quest | null;
    if (q) out.push({ t: "quest", id: def.id, done: false, title: q.title, xp: def.xp });
  };

  const complete = (out: GameEvent[]) => {
    if (!def || !quest) return;
    const d = def;
    out.push({ t: "quest", id: d.id, done: true, title: quest.title, xp: d.xp });
    if (d.id.startsWith("d-")) {
      store.stat("dailies", 1);
      store.stat("dailyIdx", 1);
    } else store.markDone(d.id);
    store.addCoins(d.coins);
    store.addXp(d.xp, out);
    out.push({ t: "toast", text: `+${d.xp} XP  ·  +${d.coins} CaseCash`, icon: "⭐" });
    def = null;
    quest = null;
    start(out);
  };

  return {
    current: () => quest,
    def: () => def,
    setDeliverName(name) {
      deliverName = name;
      build();
    },
    update(dt, px, pz, snowing, out) {
      snowNow = snowing;
      if (!started) start(out);
      if (!def || !quest) return;
      // a snow-only daily when the snow stops: skip it
      if (def.snowOnly && !snowing) {
        store.stat("dailyIdx", 1);
        def = null;
        start(out);
        return;
      }
      hasTarget = resolve(def, target);
      quest.target = hasTarget ? target : null;
      if (def.timed) {
        if (quest.timer === undefined) {
          const d = hasTarget ? Math.hypot(target.x - px, target.z - pz) : 150;
          quest.timer = Math.round(Math.min(150, Math.max(40, d / 3.6 + 25)));
        }
        quest.timer -= dt;
        if (quest.timer <= 0) {
          out.push({ t: "bell" });
          out.push({ t: "toast", text: "Late! The bell rang. Try again.", icon: "🔔" });
          const d = hasTarget ? Math.hypot(target.x - px, target.z - pz) : 150;
          quest.timer = Math.round(Math.min(150, Math.max(40, d / 3.6 + 25)));
          quest = { ...quest };
        }
      }
      if (def.reach && hasTarget && Math.hypot(target.x - px, target.z - pz) < def.reach) {
        if (def.timed) out.push({ t: "bell" });
        if (def.timed) store.stat("classesOnTime", 1);
        complete(out);
      }
    },
    notify(a, place, out) {
      if (!def || def.action !== a) return false;
      if (def.place && a === "use" && place !== def.place) return false;
      if (def.count) {
        n++;
        if (n < def.count) {
          build();
          return true;
        }
      }
      complete(out);
      return true;
    },
  };
}
