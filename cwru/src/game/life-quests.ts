// Campus life: the onboarding quest chain + repeating dailies. One tracked quest at a time.
// life.ts reports actions (notify) and resolves live target positions (resolve); the runner owns the state.

import type { GameEvent, Quest } from "./contracts";
import type { ProgressStore } from "./life-progress";

export type QuestAction = "ol" | "feed" | "coffee" | "highfive" | "use" | "deliver" | "catch" | "snowhit" | "watch" | "club" | "ride" | "dash" | "discover";

export interface QuestDef {
  id: string; // kept in saves: never rename or reuse one
  title: string;
  detail: string; // how or why, up to 10 words
  xp: number;
  action?: QuestAction; // completes (or counts) on this action
  place?: string; // zone id (or a SPOTS id in life-tour.ts) for reach/use quests and the target
  reach?: number; // completes when within this many meters of the target
  count?: number; // number of actions needed
  timed?: boolean; // "make it to class before the bell"
  snowOnly?: boolean;
}

// The main line: a first tour of campus, near to far from the club fair where everyone starts. Each one shows a real place or tradition, or teaches one control.
export const CHAIN: QuestDef[] = [
  { id: "welcome", title: "Say hi to Priya", detail: "Your orientation leader, right by the fair", xp: 50, action: "ol" },
  { id: "fair", title: "Join a club", detail: "Sign up at any booth", xp: 60, action: "club" },
  { id: "spartie", title: "High-five Spartie", detail: "Our mascot, hanging out at the fair", xp: 80, action: "highfive" },
  { id: "squirrel", title: "Feed a squirrel", detail: "Walk up slowly and stand still", xp: 60, action: "feed" },
  { id: "coffee", title: "Get coffee at KSL", detail: "The cart outside the library", xp: 60, action: "coffee", place: "ksl" },
  { id: "wheels", title: "Find some wheels", detail: "Take a bike or scooter from any rack", xp: 60, action: "ride" },
  { id: "thinker", title: "Photograph The Thinker", detail: "Bombed in 1970, never repaired", xp: 80, action: "use", place: "thinker" },
  { id: "lagoon", title: "Visit Wade Lagoon", detail: "The pond below the art museum", xp: 80, place: "wade-lagoon", reach: 14 },
  { id: "gehry", title: "See the Gehry building", detail: "Business school, steel ribbons", xp: 80, place: "pbl", reach: 12 },
  { id: "leutner", title: "Eat at Leutner", detail: "The north side dining hall", xp: 80, action: "use", place: "leutner" },
  { id: "relays", title: "See the Hudson Relays rocks", detail: "Winning classes are carved behind Adelbert", xp: 60, place: "relays", reach: 6 },
  { id: "fountain", title: "Find the fountain", detail: "Light's speed was measured here in 1887", xp: 60, place: "michelson-morley", reach: 9 },
  { id: "class", title: "Make it to class", detail: "Reach Strosacker before the bell", xp: 100, place: "strosacker", reach: 5, timed: true },
  { id: "thinkbox", title: "Make something at think[box]", detail: "Seven floors of tools, open to all", xp: 80, action: "use", place: "sears" },
  { id: "srv", title: "Climb the Elephant Stairs", detail: "The big steps to the south side", xp: 120, place: "elephant-top", reach: 6 },
];

// After the main line, these repeat.
export const DAILIES: QuestDef[] = [
  { id: "d-place", title: "Discover a new place", detail: "Follow the beam", xp: 60, action: "discover" },
  { id: "d-deliver", title: "Return a lost ID", detail: "Find its owner", xp: 70, action: "deliver" },
  { id: "d-catch", title: "Catch 3 frisbees", detail: "With the pair on Case Quad", xp: 70, action: "catch", count: 3 },
  { id: "d-dash", title: "Run the Spartan Dash", detail: "Six landmarks, against the clock", xp: 90, action: "dash" },
  { id: "d-snow", title: "Land 5 snowballs", detail: "Students or friends", xp: 80, action: "snowhit", count: 5, snowOnly: true },
  { id: "d-feed", title: "Feed 3 squirrels", detail: "They are always hungry", xp: 60, action: "feed", count: 3 },
  { id: "d-watch", title: "Watch the open mic", detail: "Take a seat by Thwing", xp: 60, action: "watch", place: "thwing" },
  { id: "d-clubs", title: "Sign up for 3 clubs", detail: "At the fair on Freiberger Field", xp: 70, action: "club", count: 3 },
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
  skip: (d: QuestDef) => boolean = () => false, // nothing left to do for this one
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
      if ((d.snowOnly && !snowNow) || skip(d)) continue;
      if (k > 0) store.stat("dailyIdx", k);
      idx = (idx + k) % DAILIES.length;
      return d;
    }
    return DAILIES[1];
  };

  const build = () => {
    if (!def) {
      quest = null;
      return;
    }
    const title = def.id === "d-deliver" && deliverName ? `Return ${deliverName}'s ID` : def.title;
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
    store.addXp(d.xp, out);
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
          out.push({ t: "toast", text: "Late! Try again", icon: "🔔" });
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
