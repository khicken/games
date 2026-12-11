// The Student Activities Fair on Freiberger Field, the lawn between Tink and KSL: which clubs, and where the booths go.
// Every club is real and current in 2026 (sources: memory/cwru-people.md). To add one, append it here: the next free
// place in ROWS is used. `id` is the saved name ("club:<id>" in the progress save): never change one.

export type BoothProp =
  | "bandana" | "robot" | "mic" | "car" | "rocket" | "flags" | "oar" | "laptop" | "antenna" | "bridge" | "marshmallow"
  | "crate" | "flask" | "popcorn" | "camera" | "masks" | "spotlight" | "speaker" | "papers" | "ring" | "tiles";

export interface Club {
  id: string;
  sign: string; // what the booth says
  color: string;
  prop: BoothProp;
  who: string; // the person at the booth, on their card
  hi: string; // as you walk up
  join: string; // once you sign up
}

export const CLUBS: readonly Club[] = [
  // front row, facing where players arrive (left to right, seen from there)
  { id: "Big Games Club", sign: "Big Games Club", color: "#2e7d32", prop: "bandana", who: "Survived Humans vs. Zombies twice", hi: "Humans versus zombies. Ten days. Whole campus.", join: "Here's your bandana. You're human. For now." },
  { id: "CWRUbotix", sign: "CWRUbotix", color: "#546e7a", prop: "robot", who: "Taught that robot to wave", hi: "It drives. Mostly where we tell it to.", join: "You're on the robot team. It likes you already." },
  { id: "Dhamakapella", sign: "Dhamakapella", color: "#c2185b", prop: "mic", who: "Hums all day, can't help it", hi: "All voices. Not one instrument.", join: "Eight releases so far. Sing on the next one." },
  { id: "CWRU Motorsports", sign: "CWRU Motorsports", color: "#0a304e", prop: "car", who: "Has grease on both elbows", hi: "That's our Baja trophy. First in New York.", join: "We build a race car. Bring old clothes." },
  { id: "Case Rocket Team", sign: "Case Rocket Team", color: "#c0392b", prop: "rocket", who: "Glued every fin on that rocket", hi: "We build rockets. Big ones.", join: "Welcome to the rocket team. Don't panic." },
  { id: "A Cappella", sign: "A Cappella", color: "#1a5276", prop: "mic", who: "Sings in the stairwell. Great echo.", hi: "Can you hum? Then you can audition!", join: "You're on the audition list. Pick a song." },
  { id: "African Student Association", sign: "African Student Association", color: "#b8860b", prop: "flags", who: "Already planning the Cuisine Expo", hi: "Come hungry to our Cuisine Expo.", join: "See you at AfroGala. Dress up!" },
  { id: "CWRU Crew", sign: "CWRU Crew", color: "#0277bd", prop: "oar", who: "Rows about twenty hours a week", hi: "We won bronze at the Dad Vail Regatta.", join: "Never rowed? Perfect. We have a novice boat." },
  // middle row, facing Tink
  { id: "Hacker Society", sign: "Hacker Society", color: "#1f2d3d", prop: "laptop", who: "Took the toaster apart on purpose", hi: "Every week, somebody shows how something really works.", join: "Come this week. Bring something to break." },
  { id: "HackCWRU", sign: "HackCWRU", color: "#ef6c00", prop: "laptop", who: "Slept four hours last hackathon", hi: "One weekend. Build anything. Sleep is optional.", join: "You're in. Start dreaming up something weird." },
  { id: "cyberCWRU", sign: "cyberCWRU", color: "#00796b", prop: "laptop", who: "Will not tell you the password", hi: "Is your password your dog's name? Be honest.", join: "Good. Now change that password." },
  { id: "Case Amateur Radio Club", sign: "Amateur Radio W8EDU", color: "#6d4c41", prop: "antenna", who: "Talks to strangers over the airwaves", hi: "Our call sign is W8EDU. Want your own?", join: "Copy that, welcome aboard. Over." },
  { id: "Steel Bridge Team", sign: "Steel Bridge Team", color: "#607d8b", prop: "bridge", who: "Can bolt a bridge in minutes", hi: "We race to build a bridge. A real one.", join: "You're hired. Can you weld? You will." },
  { id: "Society of Women Engineers", sign: "Society of Women Engineers", color: "#7b1fa2", prop: "marshmallow", who: "In charge of the marshmallows", hi: "It's called S'mores with SWE. Yes, really.", join: "Next up: Cookies and Course Registration." },
  { id: "Food Recovery Network", sign: "Food Recovery Network", color: "#689f38", prop: "crate", who: "Never lets a bagel go to waste", hi: "Good food gets thrown out. We stop that.", join: "Great. Got strong arms? The trays are heavy." },
  { id: "Undergraduate Research Society", sign: "Undergrad Research Society", color: "#303f9f", prop: "flask", who: "Has a favorite pipette", hi: "Want to work in a lab? Start here.", join: "Find a professor you like. We'll help." },
  // back row, facing the middle aisle
  { id: "Film Society", sign: "Film Society", color: "#6c3483", prop: "popcorn", who: "Stayed awake for the whole marathon", hi: "We run the movies in Strosacker.", join: "Save January. Thirty-six hours of sci-fi." },
  { id: "STUDIO300", sign: "STUDIO300", color: "#37323e", prop: "camera", who: "Sees everything as a movie shot", hi: "We make films. Ever held a boom?", join: "You're in the crew. Quiet on set!" },
  { id: "Players' Theatre Group", sign: "Players' Theatre Group", color: "#8e1b3a", prop: "masks", who: "Cries on cue. Just ask.", hi: "We make whole plays in 24 hours.", join: "Break a leg. Not really." },
  { id: "Footlighters", sign: "CWRU Footlighters", color: "#c79a00", prop: "spotlight", who: "Knows every word of every musical", hi: "Musicals, run by students. Do you sing?", join: "Five, six, seven, eight. You're one of us." },
  { id: "Salsa Club", sign: "Salsa Club", color: "#d84315", prop: "speaker", who: "Never stands completely still", hi: "No partner needed. Two left feet welcome!", join: "Quick, quick, slow. There, you've started." },
  { id: "The Observer", sign: "The Observer", color: "#455a64", prop: "papers", who: "Wants to know what you think", hi: "The student paper since 1969. Any hot tips?", join: "You're a reporter now. Go interview Spartie." },
  { id: "Club Swim", sign: "CWRU Club Swim", color: "#0097a7", prop: "ring", who: "Smells a little like chlorine", hi: "All levels. If you can float, come by.", join: "Grab a towel. It's only cold once." },
  { id: "Mahjong Club", sign: "Mahjong Club", color: "#2e5e4e", prop: "tiles", who: "Looking for a fourth player", hi: "We need one more player. Sit down!", join: "You're our fourth. No take-backs." },
];

/** The middle of the fair, on the middle of the marked field (players arrive south of it: the spawn line in scripts/build-campus.mjs). `aisle` is half the main aisle. */
export const FAIR = { x: -104.4, z: -456, aisle: 4 } as const;

export interface BoothSpot { x: number; z: number; yaw: number }
// A booth's front is local -z, so yaw PI faces south. 8 m down the middle, 9 m between the last two rows, 3 m tents.
const ROWS: readonly { z: number; yaw: number }[] = [
  { z: FAIR.z + 9, yaw: Math.PI },
  { z: FAIR.z + 3.4, yaw: 0 },
  { z: FAIR.z - 8.8, yaw: Math.PI },
];
const COLS = [-17, -13.2, -9.4, -5.6, 5.6, 9.4, 13.2, 17];

export function boothSpot(i: number): BoothSpot | null {
  const row = ROWS[Math.floor(i / COLS.length)];
  return row ? { x: FAIR.x + COLS[i % COLS.length], z: row.z, yaw: row.yaw } : null;
}

/** Lamp pools under the strings of lights (buildings.ts bakes them with every other lamp). */
export const FAIR_LAMPS: readonly { x: number; z: number; e: number; r: number }[] = [-13, 0, 13].flatMap((dx) => [
  { x: FAIR.x + dx, z: FAIR.z + 13, e: 3.4, r: 13 },
  { x: FAIR.x + dx, z: FAIR.z - 2.7, e: 3.6, r: 13 },
]);
