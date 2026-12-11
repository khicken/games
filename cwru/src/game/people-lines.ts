// Who people are when you look at them: what they are doing right now (from what they are really doing in the game),
// and one thing they love about campus. Names only float over heads; this is for the card (person-card.ts).

import { CLUBS } from "./club-list";
import type { Zone } from "./contracts";
import type { Npc } from "./life-npcs";
import { FIRST_NAMES, TIPS } from "./life-dialogue";

type Meal = "breakfast" | "lunch" | "dinner" | "";
const meal = (h: number): Meal => (h >= 7 && h < 10.5 ? "breakfast" : h >= 11 && h < 14.5 ? "lunch" : h >= 17 && h < 20.5 ? "dinner" : "");
const isDay = (h: number) => h >= 7.5 && h < 18;
const isLate = (h: number) => h >= 22 || h < 6;
const of = (a: readonly string[], seed: number) => a[Math.abs(seed) % a.length];

// Where someone is walking to, by the hour. "" = nobody goes there at this hour.
const GOING: Record<string, (h: number, s: number) => string> = {
  ksl: (h, s) => (isLate(h) ? "Up for a long night at the library" : h < 11 ? "Off to grab a desk at the library" : of(["Going to study at KSL", "Meeting a group at KSL", "Returning a book to KSL", "Coffee first, then the library"], s)),
  tink: (h, s) => (meal(h) ? `Getting ${meal(h)} at Tink` : isLate(h) ? "" : of(["Meeting friends at Tink", "Late for a club meeting at Tink", "Off to find a couch in Tink"], s)),
  thwing: (h, s) => (h >= 12 && h < 23 ? of(["Off to the Jolly Scholar", "Meeting someone at Thwing"], s) : ""),
  leutner: (h, s) => (meal(h) ? of([`Off to ${meal(h)} at Leutner`, `Hungry, so: Leutner`], s) : ""),
  fribley: (h, s) => (meal(h) ? of([`Off to ${meal(h)} at Fribley`, "Hungry, so: Fribley"], s) : ""),
  strosacker: (h, s) => (isDay(h) ? of(["Late for a lecture in Strosacker", "Big lecture in Strosacker next", "Saving seats in Strosacker"], s) : ""),
  nord: (h, s) => (h >= 7.5 && h < 11 ? "Bagel run to Nord" : isDay(h) ? of(["Class in Nord next", "Group project in Nord"], s) : ""),
  glennan: (h, s) => (isDay(h) ? of(["Lab in Glennan next", "Off to fix a robot in Glennan"], s) : ""),
  "sears-thinkbox": (h, s) => (h >= 10 && h < 20 ? of(["Off to laser-cut something at think[box]", "Picking up a 3D print at think[box]"], s) : ""),
  iseb: (h, s) => (isDay(h) ? of(["Off to see the new Susi building", "Lab in the new Susi building"], s) : ""),
  pbl: (h, s) => (isDay(h) ? of(["Class in the wavy building next", "Off to the wavy building"], s) : ""),
  veale: (h, s) => (h >= 6.5 && h < 22 ? of(["Off to the gym", "Basketball at Veale", "Going for a run on Veale's track"], s) : ""),
  "wade-lagoon": (h, s) => (h >= 7 && h < 21 ? of(["Taking a lap around the lagoon", "Off to say hi to the geese"], s) : ""),
  "wade-park": (h) => (h >= 8 && h < 21 ? "Walking up to Wade Oval" : ""),
  cma: (h, s) => (h >= 10 && h < 16.5 ? of(["Off to the art museum, because it's free", "Sketching at the art museum"], s) : ""),
  botanical: (h) => (h >= 10 && h < 16 ? "Off to see the Botanical Garden" : ""),
  "natural-history": (h) => (h >= 10 && h < 16 ? "Off to see some dinosaurs" : ""),
  severance: (h) => (h >= 18 && h < 20 ? "Off to hear the orchestra" : ""),
  uptown: (h, s) => (h >= 11 && h < 22 ? of(["Ice cream run to Mitchell's", "Getting pizza in Uptown", "Off to the bookstore in Uptown"], s) : ""),
  hessler: (h) => (h >= 16 ? "Walking home to Hessler" : ""),
  euclid: (h) => (h >= 7 && h < 22 ? "Catching the HealthLine downtown" : ""),
  "case-quad": (h, s) => (isLate(h) ? "" : of(["Meeting friends on the quad", "Cutting across the Case Quad"], s)),
  "mather-quad": (h, s) => (isLate(h) ? "" : of(["Meeting someone by the sundial", "Off to Mather Quad"], s)),
  "michelson-morley": (h) => (isDay(h) ? "Meeting someone at the fountain" : ""),
  freiberger: (h) => (isDay(h) ? "Off to lie down on Freiberger Field" : ""),
  "wade-commons": (h) => (h >= 9 && h < 20 ? "Picking up a package" : ""),
  adelbert: (h) => (h >= 9 && h < 16.5 ? "Dropping off a form at Adelbert" : ""),
  amasa: (h) => (isDay(h) ? "Off to find the chapel's gargoyle" : ""),
  nrv: (h) => (isDay(h) ? "" : "Walking home"),
  srv: (h) => (isDay(h) ? "" : "Walking home, up the hill"),
};

/** What someone walking to this zone is up to. "" when nobody would go there at this hour. */
export function goingTo(z: Zone, hours: number, seed: number): string {
  const g = GOING[z.id];
  if (g) return g(hours, seed);
  if (z.kind !== "dorm") return "";
  return isDay(hours) ? of([`Forgot something at ${z.name}`, "", ""], seed) : `Walking home to ${z.name}`;
}

/** What this person is doing this second. About ten words at most. */
export function doing(n: Npc, list: readonly Npc[], hours: number): string {
  const friend = n.partner >= 0 ? list[n.partner].name : "";
  if (n.disc || n.chaseT > 0) return n.chaseT > 0 ? "Running for that frisbee" : `About to throw to ${friend || "you"}`;
  switch (n.role) {
    case "walk":
      if (n.pause > 0 && n.talkT <= 0 && n.held === "phone") return of(["Texting somebody back", "Looking for the right building", "Reading a very long email", "Picking the next song"], n.seed);
      return n.going || of(["Out for a walk", "Killing time before class", "Taking the long way", "Listening to a podcast about sharks"], n.seed);
    case "sit":
      return n.baseHeld === "book" ? "Reading on the one good bench" : isLate(hours) ? "Too awake to go to bed" : of(["Taking a break", "Waiting for a friend who's always late", "Watching squirrels instead of studying"], n.seed);
    case "chat":
      return friend ? `Catching up with ${friend}` : "Catching up with a friend";
    case "phone":
      return "Texting somebody back";
    case "frisbee":
      return friend ? `Playing frisbee with ${friend}` : "Playing frisbee";
    case "club":
      return CLUBS.find((c) => c.id === n.meta)?.who ?? "";
    case "barista":
      return "Makes your coffee, gets your name wrong";
    case "ol":
      return "Helping new students find their way";
    case "perform":
      return "Singing at the open mic";
    case "audience":
      return "Here for the open mic";
    case "spartie":
      return "Our mascot. Gives high fives.";
  }
}

/** A real player, from what their character is doing. */
export function playerDoing(p: { anim: string; veh?: string | null; riding?: boolean }, place: string): string {
  if (p.veh === "bike" || p.veh === "scooter") return `Riding a ${p.veh}`;
  if (p.veh === "skate" || p.veh === "board") return "On a skateboard";
  if (p.anim === "sit") return "Sitting down";
  if (p.anim === "dance") return "Dancing";
  if (p.anim === "run") return "Running somewhere";
  return place ? `At ${place}` : "Walking around campus";
}

export const tipFor = (seed: number): string => TIPS[Math.abs(seed) % TIPS.length];

// ---- people inside buildings: the rooms name them by job, or "Priya · BME" ----
const JOBS: Record<string, string> = {
  barista: "Makes your coffee, gets your name wrong",
  librarian: "Knows where every book is",
  usher: "Showing people to their seats",
  musician: "Warming up before the concert",
  concertgoer: "Waiting for the music to start",
  docent: "Ask about any painting",
  professor: "Getting ready for class",
  "dining staff": "Serving up dinner",
  "shop staff": "Can teach you any machine here",
  coach: "Running practice",
  ra: "Looks after this whole floor",
};
const SITTING = ["Looking busy", "On page one of two hundred", "Saving this seat for someone", "Three pages into the reading", "On a break. A long break.", "Waiting for a friend", "Finishing homework due in an hour", "Pretending to study"];
const STANDING = ["Between classes", "Looking for the right room", "Waiting for a friend"];

/** Rooms give "Librarian", "Cook · Dunkin'" or "Priya · BME". Everybody gets a first name; the rest goes on the card. */
export function insidePerson(spec: string, seed: number, sit: boolean, nth: number, taken: (name: string) => boolean): { name: string; line: string; job: boolean } {
  const [a, b] = spec.split(" · ");
  let k = seed % FIRST_NAMES.length;
  for (let i = 0; i < FIRST_NAMES.length && taken(FIRST_NAMES[k]); i++) k = (k + 1) % FIRST_NAMES.length;
  const first = FIRST_NAMES[k];
  const job = JOBS[a.toLowerCase()];
  if (job) return { name: first, line: job, job: true };
  if (a === "Cook") return { name: first, line: `Cooking at ${b}`, job: true };
  const named = !a.includes(" ") && (!!b || FIRST_NAMES.includes(a)) && !taken(a);
  return { name: named ? a : first, line: of(sit ? SITTING : STANDING, nth), job: false };
}
