// Campus life: NPC names and what they say. Real places and traditions only; what each fact rests on is in
// memory/cwru-people.md. Keep every line short (fits a bubble) and worth hearing once.

export const FIRST_NAMES = [
  "Kevin", "Priya", "Marcus", "Aisha", "Ethan", "Mei", "Jordan", "Sofia", "Tyler", "Fatima",
  "Noah", "Ananya", "Diego", "Hannah", "Omar", "Grace", "Liam", "Zoe", "Raj", "Emily",
  "Jamal", "Chloe", "Wei", "Maya", "Lucas", "Nia", "Arjun", "Olivia", "Sam", "Isabella",
  "Daniel", "Leah", "Hiro", "Ava", "Mateo", "Jasmine", "Ben", "Riya", "Caleb", "Yuna",
  "Theo", "Imani", "Felix", "Clara", "Dev", "Rosa", "Eli", "Naomi", "Kofi", "Ivy",
  "Hugo", "Layla", "Owen", "Anya", "Miles", "Tessa", "Juan", "Freya", "Malik", "Lucy",
];

// What someone studies -> lines only they say. The subject itself is never shown on screen.
export const MAJORS: Record<string, string[]> = {
  bme: [
    "I'm printing a heart valve at think[box]. A plastic one. For now.",
    "Two labs today. I packed three snacks.",
    "I said I'd sleep after the midterm. That was two midterms ago.",
  ],
  cs: [
    "My code worked on the first try. I don't trust it.",
    "Donald Knuth went here. My homework does not live up to it.",
    "It works on my laptop. My grader does not own my laptop.",
    "I fixed one bug and now there are four. They have names.",
  ],
  mech: [
    "Statics ruined bridges for me. I just see arrows now.",
    "The Baja team races a car we built ourselves. In the mud.",
    "I broke a part on purpose today. For a grade. Best class ever.",
  ],
  chem: [
    "Lab ran long. Please don't ask what color it was supposed to be.",
    "I've washed the same beaker three times. I think it's fine.",
    "My goggles left a mark. I have a lecture in ten minutes.",
  ],
  circuits: [
    "Something in lab smelled like smoke. It was my circuit.",
    "I fixed one lamp, and now my whole floor brings me lamps.",
  ],
  nursing: [
    "Clinical starts before the sun does. I've made peace with it.",
    "I practiced taking blood pressure on my whole suite. They're fine.",
    "If you faint, I've got you. Please don't, though.",
  ],
  bio: [
    "My fruit flies got loose. If you see any, they're mine.",
    "The black squirrels are just gray squirrels with a fancy gene.",
    "I counted squirrels for class. I lost count at the first tree.",
  ],
  econ: [
    "My class meets in the building that looks like it's melting.",
    "Talking to you costs me ten minutes of homework. Worth it.",
  ],
  physics: [
    "The most famous failed experiment in physics happened right here.",
    "I spent all day proving something falls. It does.",
  ],
  math: [
    "I proved something beautiful today. Then I found the mistake.",
    "The answer was one. Four pages, and the answer was one.",
  ],
  music: [
    "I play viola. Go ahead, I've heard all the jokes.",
    "Practice rooms are full, so now the whole dorm gets to hear it.",
    "My cello weighs more than my backpack, and it doesn't have wheels.",
  ],
  art: [
    "My homework is to stare at one painting for an hour.",
    "The armor room at the museum. Go. Thank me later.",
  ],
  english: [
    "I have to read two hundred pages by Thursday. It's Wednesday.",
    "I changed the title of my essay. That counts as work.",
  ],
  psych: [
    "I need ten people for my study. It pays in candy.",
    "Say the first word you think of. Interesting. No reason.",
  ],
  theater: [
    "I'm off book! Ask me anything. Except act two.",
    "Opening night is Friday. My costume is mostly pins right now.",
  ],
  undeclared: [
    "I still haven't picked a major. Got any you're not using?",
    "I came here for engineering. Now I'm in a pottery class.",
  ],
  grad: [
    "My advisor said two more weeks. That was in spring.",
    "A seminar with free pizza is just dinner with slides.",
  ],
};

// Anyone can say these.
export const GENERAL: string[] = [
  "Want to get lunch at Tink? I'm starving.",
  "Leutner or Fribley tonight? There is a right answer.",
  "If you find a blue water bottle, it's mine.",
  "I'm three minutes late, so I might as well be ten.",
  "Did class get moved? I'm standing in an empty room's hallway.",
  "I joined five clubs at the fair. I've been to one.",
  "Somebody's roommate is playing trombone. It's been an hour.",
  "Group project update: it's just me now.",
  "Do I know you from orientation? I know everyone from orientation.",
  "I took the wrong stairs and found a whole new hallway.",
  "My phone's at two percent and so am I.",
  "I brought an umbrella, so it won't rain. You're welcome.",
  "A squirrel took my bagel. It looked me in the eye.",
  "I'm taking the long way. It's the best part of my day.",
  "Is it Case or CWRU? I've been here two years. No idea.",
  "The Western Reserve was Connecticut's. Yes, the one in New England.",
  "You say it like 'crew.' C-W-R-U. Crew.",
  "Spartie high-fived me before my exam. I passed. Not a coincidence.",
  "I'm going to nap for twenty minutes. See you tomorrow.",
  "Race you to the other side of the quad?",
  "If anyone asks, I was at the gym.",
  "My parents are visiting. Quick, where's somewhere impressive?",
  "I've got a frisbee, a free hour and no arm. Join us?",
  "There's a bagel place in Nord. This changes everything.",
  "Last one to Tink buys the dumplings.",
  "I emailed my professor at midnight. They answered at 12:01.",
  "I learned to ride a scooter today. Nobody saw. Good.",
  "Meet me by the fountain that looks like a lipstick.",
  "That shuttle's called the Greenie. It isn't green.",
  "I waved at someone who wasn't waving at me. I live here now.",
  "The chapel has a gargoyle on just one side. Go look.",
  "I only came outside to take a photo of the sky.",
  "One more lap, then I'll start the essay.",
  "Our class is winning Hudson Relays this year. I've decided.",
  "Free orchestra tickets, if your name gets drawn. Mine did once!",
  "I got a package! It's socks. I ordered socks.",
];

// Snowing (Cleveland winter).
export const SNOW: string[] = [
  "It was sunny ten minutes ago.",
  "I can't feel my face. Is it still here?",
  "Snowball fight! You're on my team. Duck.",
  "Two hats. That's the secret. Two.",
  "I put my boots on for this and the snow's already melting.",
  "Lake-effect snow: the lake's way of saying hi.",
  "My coat has a hood, and my hood has a hood.",
  "Somebody built a snowman with a calculator. Of course.",
];

// After dark.
export const NIGHT: string[] = [
  "Midnight snack? I know who still has fries.",
  "The quad's so pretty with the lamps on.",
  "I'm walking home the long way. The lit-up way.",
  "KSL's open all night, so technically I live there.",
  "You should be asleep. So should I. Anyway, hi.",
  "I came out to look at the stars. I found two.",
];

// Morning (before 10).
export const MORNING: string[] = [
  "Who signs up for an 8 AM? Me. I did this.",
  "Don't talk to me yet. Okay, now.",
  "I'm up early. By accident. Good morning!",
];

// Zone id -> lines said near that place.
export const ZONE_LINES: Record<string, string[]> = {
  ksl: ["Third floor, quiet rooms. You have to reserve one.", "I'm on my second coffee from Cramelot.", "I'll leave the library when I understand chapter six."],
  tink: ["There's a Dunkin' in there. Dangerous.", "The line at noon goes out the door. Go now.", "Everyone I know is in Tink. Let's find a couch."],
  "wade-lagoon": ["I come here to not think about my exam. It's not working.", "Walk all the way around. It's worth it.", "The goose and I have an understanding. I move."],
  "wade-park": ["Free concerts here on summer Wednesdays.", "Four museums around one lawn. Pick one."],
  pbl: ["It's supposed to look like that.", "I tried to sled off that roof in a dream.", "The inside is just as wavy. I get lost weekly."],
  severance: ["Fifteen dollars for a student ticket. I dressed up for it.", "I heard them tuning through the door. Still great."],
  leutner: ["Are you going in? I saved half a table.", "Two desserts. It's a dining hall, not a court of law."],
  fribley: ["Nobody walks up that hill twice in one night.", "I can see my room from here. Not going up yet."],
  thwing: ["The Jolly Scholar's downstairs. Follow the noise.", "I have a meeting in Thwing. Or I had one."],
  strosacker: ["Bring a sweater. That room is always cold.", "They show movies in here! Real ones, with popcorn.", "Sci-fi marathon's in January. About 36 hours. I'm training."],
  "sears-thinkbox": ["Anyone can use think[box]. Anyone! For free!", "I'm on floor three. There are seven. Send help.", "I laser-cut my name into something. Want one?"],
  iseb: ["This place just opened. It still smells new.", "I've been in there a week and only used one hallway."],
  nrv: ["My floor's doing a movie night. I made the popcorn.", "Fire drill at two in the morning. We're all friends now."],
  srv: ["The Elephant Stairs count as leg day.", "Top of the hill. Tell my legs I love them."],
  euclid: ["The HealthLine stops here and goes all the way downtown.", "Wait for the light. Trust me."],
  uptown: ["Mitchell's. One scoop. Fine, two.", "I came for a textbook and left with pizza."],
  cma: ["It's free. The whole museum. Just walk in.", "I have a favorite painting now. I'm that person."],
  "case-quad": ["There's a black steel sculpture here called Spitball. Really.", "Club fair's right over there. They have candy.", "Catch! ...Sorry, I don't have anything. Practicing."],
  "mather-quad": ["It's calmer on this side. I think it's the trees.", "Meet you at the sundial. It's been here since 1906."],
  adelbert: ["The relay winners get carved on that rock.", "The president's in there. Act like you read the syllabus."],
  amasa: ["Three angels up there, and one gargoyle. Find him."],
  "michelson-morley": ["It looks like a lipstick. It's actually about light.", "Two guys measured nothing here, and it changed physics."],
  nord: ["Bagels on the way to class. That's the whole plan.", "I've got class in five minutes. In theory."],
  glennan: ["Our robot walked today! Into a wall, but it walked."],
  veale: ["I ran a mile. Please be impressed.", "Pickup game in ten minutes if you want in."],
  "wade-commons": ["Package! Finally! I've been refreshing that page for days."],
  freiberger: ["Lie down on the grass. Just for one minute."],
};

// What each person tells you about their favorite spot. One per person, and it stays theirs. All true.
export const TIPS: string[] = [
  "My spot is think[box]. Seven floors of tools, free for everyone.",
  "KSL stays open all night during the semester. Bring your ID.",
  "The quiet rooms on KSL's third floor. You can reserve one.",
  "Cramelot Cafe, inside KSL. They know my order.",
  "Strosacker turns into a movie theater. The Film Society runs it.",
  "Every January, Strosacker plays sci-fi movies for 36 hours straight.",
  "The Cleveland Orchestra, for fifteen dollars with a student ID.",
  "Students can win free orchestra tickets every week. Enter the drawing.",
  "The art museum is free, so I go in for ten minutes.",
  "Amasa Stone Chapel has three angels on its tower, and one gargoyle.",
  "The Elephant Stairs, down by Murray Hill. Every step is giant.",
  "The shiny fountain on the Case Quad. It honors a famous experiment from 1887.",
  "Listen for the church bells on Euclid. There are 47 of them.",
  "Summer Fridays at lunch, somebody plays the church bells live.",
  "Hudson Relays in April. Twenty-six miles, class against class.",
  "Win Hudson Relays all four years and the president buys you dinner.",
  "There's a rock by Adelbert Hall with every winning class on it.",
  "Wade Oval on summer Wednesdays. Free concerts, so much food.",
  "Corbo's in Little Italy. Get the cassata cake.",
  "Mitchell's in Uptown. Ice cream counts as dinner.",
  "Merging, on Mather Quad. It's a fountain and also a staircase.",
  "The sundial on Mather Quad. It's been the meeting spot since 1906.",
  "Spitball, the big black sculpture on the quad. It's named after one.",
  "The Spirit Wall by Tink. Clubs paint over each other all year.",
  "The Jolly Scholar, down in Thwing. Right on campus.",
  "Freiberger Field, next to Tink. Best nap on campus.",
  "The stone man on Tomlinson Hall. He's called the Searcher.",
  "My friends on the Baja car. They won in New York this year.",
  "PBL at sunset, when the whole steel roof turns orange.",
  "The bench with nobody near it, at Wade Lagoon. I won't say which.",
];

// Barks when the player bumps into or jabs an NPC.
export const OUCH: string[] = ["Hey! I have a midterm tomorrow!", "Ow! Watch the coffee!", "Rude. I'm telling Spartie.", "Okay, ow. What did I do?", "I'm not even in your class!"];
export const EXCUSE: string[] = ["Oh, sorry!", "Excuse me!", "Whoops, my bad.", "On your left!", "Sorry, late for lab!"];
export const SNOW_HIT: string[] = ["Hey! Oh, it's ON now.", "Right down the collar. Nice.", "My homework was in that pocket!", "Okay, that was a good throw."];
export const FRISBEE_CATCH: string[] = ["Nice throw!", "Got it! Heads up!", "Coming back your way!", "Go long!"];
export const FRISBEE_LOST: string[] = ["Hey! Throw it back!", "That's our frisbee!", "Nice catch! Now toss it back!"];

export const SPARTIE_LINES: string[] = [
  "Spartie gives you a thumbs up.",
  "Spartie flexes. The crowd goes wild.",
  "Spartie points at the squirrels. They point back.",
  "Spartie does a little dance. Go Spartans!",
  "Spartie bows. The helmet nearly falls off.",
];

export const OL_LINES: string[] = [
  "Welcome to Case! I'm here all week if you get lost.",
  "Take these peanuts. The squirrels will love you.",
  "Try it right here: walk up slow and feed one.",
];

// Open-mic performer lines (original, sung).
export const OPEN_MIC: string[] = [
  "♪ My grade's a cold front coming off the lake ♪",
  "♪ I left my heart in KSL, floor three ♪",
  "♪ Leutner, Fribley, why must I choose ♪",
  "♪ Took the HealthLine to my dreams ♪",
  "♪ Oh Spartie, won't you high-five me ♪",
  "♪ Squirrel took my bagel, now it owns my soul ♪",
  "Thank you, Thwing! I'm here until somebody needs the room!",
  "This next one's about my roommate. Hi, Dave.",
];

export const CLUBS: { name: string; color: string; pitch: string }[] = [
  { name: "Case Rocket Team", color: "#c0392b", pitch: "We build rockets. Big ones. New people always welcome." },
  { name: "Hacker Society", color: "#1f2d3d", pitch: "Every week somebody shows how something really works." },
  { name: "Film Society", color: "#6c3483", pitch: "We run the movies in Strosacker. Ask about the marathon." },
  { name: "Salsa Club", color: "#b03a71", pitch: "No partner needed. Two left feet welcome!" },
  { name: "A Cappella", color: "#1a5276", pitch: "Can you hum? Then you can audition!" },
  { name: "CWRU Motorsports", color: "#0a304e", pitch: "We build a race car every year. Want to turn wrenches?" },
];

export function pick<T>(arr: readonly T[], r = Math.random()): T {
  return arr[Math.floor(r * arr.length) % arr.length];
}

// Never the same line twice in a row out of one list.
const lastOf = new WeakMap<readonly string[], string>();
export function fresh(arr: readonly string[]): string {
  let s = pick(arr);
  if (arr.length > 1) for (let k = 0; k < 4 && s === lastOf.get(arr); k++) s = pick(arr);
  lastOf.set(arr, s);
  return s;
}
