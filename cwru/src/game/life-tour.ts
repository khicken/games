// The campus tour: 12 real places. Walk up to one (or travel there) and it is found for good. Found places are kept in
// the progress save as "tour:<id>", so the pause menu can read them from HudState.progress.done.
// Facts are checked; sources are in memory/cwru-menu.md.

import type { GameEvent, World } from "./contracts";
import { anchorNear, findOpen, findZone } from "./life-places";
import type { ProgressStore } from "./life-progress";

export interface TourStop {
  id: string;
  zone?: string; // campus zone
  at?: [x: number, z: number]; // or a spot
  short: string; // the tile
  look?: readonly [x: number, z: number]; // what to face there; default: the zone's center
  view?: readonly [x: number, z: number]; // where the whole front is in sight; default: the closest path
  name: string;
  fact: string; // one short true line
}

export const TOUR: readonly TourStop[] = [
  // where real visitors start: across Bellflower Road, facing the door
  { id: "welcome", view: [208, -817], look: [216, -794], zone: "b-undergraduate-admission-welcome-center", short: "Welcome", name: "Admission Welcome Center", fact: "Visiting CWRU? Check in here first" },
  { id: "fountain", zone: "michelson-morley", short: "Fountain", name: "Michelson-Morley Fountain", fact: "They measured light's speed here in 1887" },
  { id: "adelbert", view: [-44.5, -55], zone: "adelbert", short: "Adelbert", name: "Adelbert Hall", fact: "Hudson Relays winners are carved in rocks out back" },
  { id: "strosacker", view: [31, 108], zone: "strosacker", short: "Strosacker", name: "Strosacker Auditorium", fact: "Film Society shows movies on weekends" },
  { id: "amasa", view: [-132, -138], zone: "amasa", short: "Chapel", name: "Amasa Stone Chapel", fact: "Three tower sides have angels, one a gargoyle" },
  { id: "severance", view: [-127, -202], look: [-119, -228], zone: "severance", short: "Severance", name: "Severance Hall", fact: "Home of the Cleveland Orchestra" },
  { id: "lagoon", view: [-212, -224], look: [-260, -250], zone: "wade-lagoon", short: "Lagoon", name: "Wade Lagoon", fact: "The pond below the art museum" },
  { id: "cma", view: [-283, -458], zone: "cma", short: "Art Museum", name: "Cleveland Museum of Art", fact: "Admission is free" },
  { id: "ksl", view: [-80, -342], zone: "ksl", short: "KSL", name: "Kelvin Smith Library", fact: "The main library" },
  { id: "tink", view: [-82, -450], zone: "tink", short: "Tink", name: "Tinkham Veale University Center", fact: "The student center, open since 2014" },
  { id: "pbl", view: [77, -690], zone: "pbl", short: "Gehry", name: "Peter B. Lewis Building", fact: "Frank Gehry's steel ribbons, 2002" },
  { id: "thinkbox", view: [170, 385], zone: "sears-thinkbox", short: "think[box]", name: "Sears think[box]", fact: "Seven floors of tools, open to everyone" },
  { id: "elephant", at: [539, 375], look: [490, 327], short: "Elephant", name: "Elephant Stairs", fact: "Steps deep enough for an elephant" },
];

/** Where a stop is on the map. */
export function stopXZ(s: TourStop, zone: (id: string) => { x: number; z: number } | null | undefined): { x: number; z: number } | null {
  if (s.at) return { x: s.at[0], z: s.at[1] };
  return (s.zone && zone(s.zone)) || null;
}

/** Places a quest can point at that are not campus zones. */
export const SPOTS: Readonly<Record<string, [x: number, z: number]>> = {
  thinker: [-285.5, -475.2],
  relays: [-23.5, -56.8],
  "elephant-top": [539, 375],
};

export interface Tour {
  /** Looks for a place just reached. */
  update(dt: number, px: number, pz: number, out: GameEvent[]): boolean;
  /** Where to stand to see a stop. */
  point(id: string): { x: number; z: number; name: string } | null;
  /** The closest place not found yet. */
  nearest(px: number, pz: number): { x: number; z: number } | null;
  left(): number;
}

const XP = 40;

export function createTour(world: World, store: ProgressStore): Tour {
  interface P {
    s: TourStop;
    x: number; // where to stand
    z: number;
    cx: number; // the place itself
    cz: number;
    r: number;
  }
  let pts: P[] | null = null;
  let t = 0;
  const all = () => {
    if (pts) return pts;
    pts = [];
    for (const s of TOUR) {
      const z = s.zone ? findZone(world, s.zone) : null;
      if (!s.at && !z) continue;
      const cx = s.at ? s.at[0] : z!.x, cz = s.at ? s.at[1] : z!.z;
      const v = s.at ?? s.view;
      const p = v ? findOpen(world, v[0], v[1], 0.5, 14) : anchorNear(world, cx, cz, Math.max(60, z!.r * 2));
      pts.push({ s, x: p.x, z: p.z, cx, cz, r: s.at ? 8 : Math.min(45, Math.max(16, z!.r)) });
    }
    return pts;
  };
  const found = (id: string) => store.isDone("tour:" + id);
  const left = () => {
    let n = 0;
    for (const s of TOUR) if (!found(s.id)) n++;
    return n;
  };
  return {
    left,
    point(id) {
      const p = all().find((q) => q.s.id === id);
      return p ? { x: p.x, z: p.z, name: p.s.name } : null;
    },
    nearest(px, pz) {
      let best: P | null = null, bd = Infinity;
      for (const p of all()) {
        if (found(p.s.id)) continue;
        const d = (p.x - px) ** 2 + (p.z - pz) ** 2;
        if (d < bd) (bd = d), (best = p);
      }
      return best;
    },
    update(dt, px, pz, out) {
      t -= dt;
      if (t > 0) return false;
      t = 0.4;
      for (const p of all()) {
        if (found(p.s.id)) continue;
        if (Math.hypot(p.cx - px, p.cz - pz) > p.r && Math.hypot(p.x - px, p.z - pz) > 9) continue;
        store.markDone("tour:" + p.s.id);
        out.push({ t: "place", name: p.s.name, fact: p.s.fact, n: TOUR.length - left(), of: TOUR.length });
        store.addXp(XP, out);
        if (left() === 0) {
          // the whole tour: the graduation cap, whatever level you are
          if (!store.p.unlocked.includes("hat-grad")) store.p.unlocked.push("hat-grad");
          store.stat("tours", 1);
          out.push({ t: "toast", text: "Whole campus seen! You earned the graduation cap", icon: "🎓" });
        }
        return true;
      }
      return false;
    },
  };
}
