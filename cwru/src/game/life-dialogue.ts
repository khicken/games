// Campus life: NPC names, majors and lines. Affectionate CWRU in-jokes. Keep every line short (fits a bubble).

export const FIRST_NAMES = [
  "Kevin", "Priya", "Marcus", "Aisha", "Ethan", "Mei", "Jordan", "Sofia", "Tyler", "Fatima",
  "Noah", "Ananya", "Diego", "Hannah", "Omar", "Grace", "Liam", "Zoe", "Raj", "Emily",
  "Jamal", "Chloe", "Wei", "Maya", "Lucas", "Nia", "Arjun", "Olivia", "Sam", "Isabella",
  "Daniel", "Leah", "Hiro", "Ava", "Mateo", "Jasmine", "Ben", "Riya", "Caleb", "Yuna",
];

// Major -> lines that only that major says.
export const MAJORS: Record<string, string[]> = {
  "BME Major": [
    "BME is just pre-med with extra MATLAB.",
    "I'm building a heart valve in think[box]. Also I haven't slept.",
    "My lab rotation is at the Clinic. My sleep rotation is never.",
    "Biomedical engineering: twice the labs, half the free time.",
    "Every BME here has said 'I might switch to pre-med' at least once.",
  ],
  "CS Major": [
    "My code compiled on the first try. I'm scared.",
    "Donald Knuth went to Case. No pressure, right?",
    "I'm at Hacker Society tonight. We're building a squirrel tracker.",
    "Segfault at 2 AM in KSL. Classic Tuesday.",
    "Internship apps are due and my GitHub is just homework.",
    "Data structures midterm. Pray for my linked lists.",
  ],
  "MechE Major": [
    "Statics has ruined bridges for me. I see force diagrams everywhere.",
    "Got a co-op lined up for spring. Goodbye, lake-effect snow. Hello, cubicle.",
    "Spartan Racing needs a new intake. I live in think[box] now.",
    "Thermo problem set took eleven hours. Entropy wins again.",
    "Glennan has a lab I've never seen in daylight.",
  ],
  "ChemE Major": [
    "Transport phenomena. The phenomenon is me transporting myself to bed.",
    "My reactor design homework is literally on fire. Figuratively.",
    "ChemE: where 'it's just mass balance' is a lie.",
  ],
  "EE Major": [
    "Circuits lab in Glennan. Something smelled like smoke. It was my grade.",
    "I fixed my roommate's lamp. Now I'm the floor's electrician.",
    "Signals and systems is mostly Fourier and tears.",
  ],
  "Nursing Major": [
    "Clinicals start at 6 AM at UH. The sun isn't even up.",
    "Nursing kids run this campus on cold brew and 12-hour shifts.",
    "If you faint on the quad, I've got you. Please don't faint.",
  ],
  "Pre-Med": [
    "Orgo, research, volunteering, MCAT. Sleep is not on the list.",
    "University Hospitals is right there. Motivation, or a threat?",
    "I shadowed at the Clinic. I mostly shadowed a coffee pot.",
    "My GPA spreadsheet has a GPA spreadsheet.",
    "Every pre-med here is also a BME, a bio, or a liar.",
  ],
  "Biology Major": [
    "I'm studying the squirrels. For science. They're studying me back.",
    "Did you know Cleveland has black squirrels? Look, there's one!",
    "Bio lab ran late. My fruit flies have better social lives.",
  ],
  "Econ Major": [
    "Weatherhead is in the Gehry building. I still get lost in it.",
    "The opportunity cost of this conversation is my problem set.",
    "Coffee at KSL costs more every semester. Inflation is real.",
  ],
  "Physics Major": [
    "Michelson and Morley disproved the ether right here, at Case.",
    "Rockefeller building has a basement I'm not allowed to talk about.",
    "Physics is easy. It's the math that hates me.",
  ],
  "Math Major": [
    "I proved a theorem today. It was wrong, but beautifully wrong.",
    "Yost Hall is where math majors go to become legends.",
    "My proof was 'trivially left to the reader.' I am the reader.",
  ],
  "Music Major": [
    "I take lessons at CIM and sneak into Severance rehearsals.",
    "The Cleveland Orchestra plays right there. Student tickets are a steal.",
    "My cello is heavier than my backpack and I walk it up the hill.",
  ],
  "Art History Major": [
    "The CMA is free. I basically live there.",
    "I write papers about paintings I can visit on a lunch break.",
    "Wade Lagoon at sunset is better than half the art in Europe.",
  ],
  "English Major": [
    "My SAGES seminar turned out to be my favorite class.",
    "I read in the Thwing study lounge. Nobody knows it's there.",
    "Guilford House has the coziest reading nooks on campus.",
  ],
  "Psych Major": [
    "I'm running a study on how fearless the quad squirrels are.",
    "Case students rank sleep below coffee. That's my thesis.",
    "Mather Quad people are calmer. I have data. Sort of.",
  ],
  "Data Science Major": [
    "I scraped Leutner's menu for two years. Chicken wins, always.",
    "My model predicts snow. Easy. It's Cleveland.",
    "I made a heat map of where the squirrels attack. It's the quad.",
  ],
  "Materials Sci Major": [
    "EMSE: I can tell you why your phone screen cracked.",
    "Polymers are everywhere. Your frisbee? Polymer. You're welcome.",
  ],
  "Civil Eng Major": [
    "Someone has to design bridges that survive Cleveland winters.",
    "I judge every sidewalk on campus. The hill gets a C-minus.",
  ],
  "Cog Sci Major": [
    "Cog sci is psych, CS, linguistics and vibes.",
    "I study how people decide. Still can't pick between Leutner and Fribley.",
  ],
  "Theater Major": [
    "We have a show at the Eldred Theater this weekend. Come!",
    "I performed at the Thwing open mic. Three people clapped. Huge.",
  ],
  "Undeclared": [
    "I'm undeclared. Everyone says it's fine. It's fine.",
    "I came for engineering, stayed for the CMA. Help.",
  ],
  "Grad Student": [
    "My advisor said 'two more weeks' in 2023.",
    "Free pizza at a seminar? I'm there. That's my dinner.",
    "I've been in Nord so long I have a favorite outlet.",
  ],
};

// Anyone can say these.
export const GENERAL: string[] = [
  "You heading to Tink? I could go for lunch.",
  "Leutner or Fribley tonight? Choose wisely.",
  "Leutner has the better stir fry. Fight me.",
  "Fribley is underrated and I will not be taking questions.",
  "KSL's 24-hour floors at 3 AM hit different.",
  "The KSL Starbucks line is longer than my problem set.",
  "If you're lost, just follow the smell of think[box] laser cutters.",
  "think[box] lets you use the 3D printers for free. Free!",
  "The HealthLine is free with your Case ID. Best perk ever.",
  "Took the HealthLine to Uptown for Mitchell's ice cream. Worth it.",
  "Mitchell's in Uptown. That's the whole plan for tonight.",
  "Corbo's in Little Italy. The cassata cake changed my life.",
  "Little Italy is a ten-minute walk. Cannoli are a ten-second walk after.",
  "Is it Case? Case Western? CWRU? Yes.",
  "My parents still call it 'Case Western Reserve College.'",
  "Fun fact: 'Western Reserve' is from Connecticut. Long story.",
  "Remember when they tried to rebrand it as just 'Case'? Iconic.",
  "Nobody says 'Case Western Reserve University' out loud. Too long.",
  "Every day at Case feels like the third Thursday of the semester.",
  "SAGES seminar has me writing essays about things I like. Weird but cool.",
  "Strosacker lecture halls are freezing. Bring a hoodie.",
  "Strosacker is the only room on campus with more seats than students awake.",
  "The squirrels on the quad are fearless. One took my bagel.",
  "Don't make eye contact with the black squirrel. He knows things.",
  "The squirrels here have tenure.",
  "Case Quad or Mather Quad? It's like picking a favorite parent.",
  "Mather Quad has better trees. Case Quad has better squirrels.",
  "The CMA is free. Like, actually free. Go!",
  "Wade Lagoon is my emergency calm-down spot.",
  "Severance Hall looks like a Greek temple fell into Cleveland.",
  "I got student tickets to the Cleveland Orchestra. Fancy.",
  "Co-op students come back with money and a thousand-yard stare.",
  "Did you see Spartie on the quad? He gives the best high fives.",
  "Spartie hugged me before my midterm. I got a B. Thanks, Spartie.",
  "Go Spartans! I think we have a game this weekend?",
  "NRV for first year, then you earn the hill.",
  "SRV people walk up Cedar Hill every day. Calves of steel.",
  "The hill to SRV is a personality trait.",
  "NRV versus SRV: north has proximity, south has views.",
  "Hudson Relays is coming. Our class is winning this year.",
  "Hudson Relays has been around since 1910. That's commitment.",
  "Is there a Case Bash this weekend? Nobody actually knows.",
  "I sat in the Thwing study lounge for six hours. I studied for one.",
  "The Jolly Scholar in Thwing. That's where the good fries are.",
  "Thwing open mic tonight. Someone's doing slam poetry about Orgo.",
  "Rockefeller building looks haunted. In a scholarly way.",
  "Adelbert Hall is the oldest building on campus. It's seen things.",
  "Amasa Stone Chapel bells mean you're late for class.",
  "I wave at Spartie every morning. He waves back. Best friendship.",
  "PBL is the wavy Gehry building. It looks like it's melting.",
  "Weatherhead's building looks like a crumpled piece of tin. Beautiful.",
  "The Euclid Avenue crosswalk is a test of faith.",
  "Uptown has everything: books, pizza, and a parking garage.",
  "Wait, there's a whole art museum next to campus? And it's free?",
  "Veale is open. I said I'd work out. I'm getting a pretzel instead.",
  "My roommate joined five clubs at the fair and goes to zero.",
  "Join the Film Society. The Sci-Fi Marathon is 30-plus hours.",
  "Case Rocket Team launched something. Not sure where it landed.",
  "I signed up for ballroom dance. My feet are not ready.",
  "A cappella auditions are this week. I've been humming in KSL.",
  "Everyone here double majors. Some triple. I'm tired just saying it.",
  "Finals week at KSL is basically a camping trip.",
  "My planner says 'sleep' at 4 AM. Ambitious.",
  "Did you get the email about the email about the emails?",
  "University Circle is the most museum-per-square-foot place I know.",
  "Cleveland gets a bad rap. It's actually great here.",
  "The Cleveland skyline from the top of the hill is sneaky good.",
  "Lake Erie is right there and I've only been once. Shameful.",
  "I'm not lost. I'm exploring Glennan on purpose.",
  "Nord Hall has the best study spots. Don't tell anyone.",
  "Sears building and think[box]? Same block, different energy.",
  "I tried to find the tunnels. There are no tunnels. Or are there?",
  "Squirrel stole my granola bar. I respect the hustle.",
  "If you feed a squirrel here, it tells all its friends.",
  "We call it 'Case' to save time for problem sets.",
  "My hoodie says CWRU. My soul says 'need nap.'",
  "Office hours in Strosacker were packed. Midterm must be soon.",
];

// Snowing (Cleveland winter).
export const SNOW: string[] = [
  "Lake-effect snow. Of course. It's Tuesday.",
  "It was sunny ten minutes ago. Welcome to Cleveland.",
  "I can't feel my face, but I can feel my GPA dropping.",
  "Snowball fight on the quad! Grab one with R!",
  "The wind between Strosacker and Nord is a crime.",
  "Cleveland winter rule: always bring two hats.",
  "Classes are never cancelled for snow. Never.",
  "I walked up the hill to SRV in this. Respect me.",
  "My puffer coat has a puffer coat.",
  "If the HealthLine is late, I'm moving into Tink.",
  "First snow? Wait until February.",
  "Snow day at Case means you still go to lab.",
];

// After dark.
export const NIGHT: string[] = [
  "KSL is open late. My dorm is just a place for my stuff.",
  "Midnight snack run to Tink? Please?",
  "The quad lamps at night look like a movie set.",
  "Night walks around Wade Lagoon are elite.",
  "It's late. Why are you out here? Same reason as me, probably.",
  "Pulling an all-nighter in KSL. Pray for me.",
  "The stars over the Case Quad. Or is that a drone from think[box]?",
  "If you hear chanting, it's just the a cappella group rehearsing.",
];

// Morning (before 10).
export const MORNING: string[] = [
  "8 AM class in Strosacker. Who did this to us?",
  "Morning! I need the KSL Starbucks immediately.",
  "Early bird gets the good seat in Strosacker.",
];

// Zone id -> lines said near that place.
export const ZONE_LINES: Record<string, string[]> = {
  ksl: ["KSL second floor: the quiet floor. Whisper.", "I reserved a KSL study room. It's mine now.", "KSL lawn, the Oval, is perfect for frisbee."],
  tink: ["Tink food court lines at noon are wild.", "Tink has the comfiest couches on campus.", "Club meeting in Tink at 7. Free pizza, they promised."],
  "wade-lagoon": ["The swans here have more confidence than I do.", "Wade Lagoon reflections are an Instagram cheat code.", "This is where I come to feel peaceful before exams."],
  pbl: ["PBL's roof looks like it's waving at me.", "I took an elevator in PBL and ended up somewhere new."],
  severance: ["Severance Hall is gorgeous inside. Go to a concert!", "The Cleveland Orchestra is one of the best in the world. Right here."],
  leutner: ["Leutner's stir fry station is undefeated.", "Leutner brunch on weekends is a whole event."],
  fribley: ["Fribley late night is a vibe.", "South side loyalty means Fribley forever."],
  thwing: ["The Thwing ballroom hosts the best dances.", "Thwing study lounge. The secret's out now."],
  strosacker: ["Strosacker 'Auditorium' is a polite word for 'cave.'", "I fell asleep in Strosacker and woke up in a different lecture."],
  sears: ["think[box] has seven floors. I've only seen three.", "Laser cutter reservations at think[box] fill up fast."],
  iseb: ["ISEB finally opened! Sorry, the Susi building. Nobody calls it that yet.", "The cafe in ISEB is the new spot to cram.", "They built ISEB where Yost Hall used to be. Way more windows now."],
  nrv: ["NRV is where the friendships start. And the fire drills.", "My NRV floor still has a group chat."],
  srv: ["SRV people have better views and stronger legs.", "Made it up the hill. Time to nap."],
  euclid: ["The HealthLine stops right here. Free with your Case ID.", "Euclid Avenue: survive the crosswalk, win a prize."],
  uptown: ["Uptown pizza and Mitchell's. A perfect Saturday.", "I buy my books in Uptown and then don't read them."],
  cma: ["Free museum, free AC, free inspiration.", "The CMA atrium is the best place to read on a snow day."],
  "case-quad": ["The Case Quad squirrels run this place.", "Club fair is on the quad today! Go sign up!"],
  "mather-quad": ["Mather Quad: where humanities majors bask in the sun.", "Mather Quad is quieter. Don't tell the engineers."],
  adelbert: ["Adelbert Hall is where the president's office is. Act natural."],
  amasa: ["Amasa Stone Chapel weddings happen here sometimes. So pretty."],
  glennan: ["Glennan's basement labs could survive anything."],
  nord: ["Nord Hall is open late and nobody's around. Perfect."],
  veale: ["Veale's track is warm when it's snowing outside."],
};

// Barks when the player bumps into or jabs an NPC.
export const OUCH: string[] = [
  "Hey! I have a midterm tomorrow!",
  "Ow! Watch the coffee!",
  "Rude. I'm telling Spartie.",
  "Was that a jab? I'm a pre-med, I'll diagnose you.",
  "Not cool! I bruise easily, I'm an engineer.",
];
export const EXCUSE: string[] = ["Oh, sorry!", "Excuse me!", "Whoops, my bad.", "On your left!", "Sorry, late for lab!"];
export const SNOW_HIT: string[] = ["Hey! Oh, it's ON now.", "Snowball?! In MY quad?", "My problem set is wet now!", "Okay, that was a good throw."];
export const FRISBEE_CATCH: string[] = ["Nice throw!", "Got it! Heads up!", "Coming back your way!", "Ultimate team, here I come!"];
export const FRISBEE_LOST: string[] = ["Hey! Throw it back!", "That's our frisbee!", "Nice catch! Now toss it back!"];

export const SPARTIE_LINES: string[] = [
  "Spartie gives you a thumbs up.",
  "Spartie flexes. The crowd goes wild.",
  "Spartie points at the squirrels. They point back.",
  "Spartie does a little dance. Go Spartans!",
  "Spartie salutes you with his helmet crest.",
];

export const OL_LINES: string[] = [
  "Welcome to Case! I'm your orientation leader.",
  "Here's a bag of peanuts. The squirrels will love you.",
  "Pro tip: feed a squirrel right here on the quad.",
];

// Open-mic performer lines (original, sung).
export const OPEN_MIC: string[] = [
  "♪ My GPA's a cold front coming off the lake ♪",
  "♪ I left my heart in KSL, floor three ♪",
  "♪ Leutner, Fribley, why must I choose ♪",
  "♪ Took the HealthLine to my dreams ♪",
  "♪ Oh Spartie, won't you high-five me ♪",
  "♪ Squirrel took my bagel, now it owns my soul ♪",
  "Thank you, Thwing! Tip your barista!",
  "This next one's about Orgo. It's a sad one.",
];

export const CLUBS: { name: string; color: string; pitch: string }[] = [
  { name: "Case Rocket Team", color: "#c0392b", pitch: "We build rockets. Sometimes they even come back!" },
  { name: "Hacker Society", color: "#1f2d3d", pitch: "Hack nights every Friday. We have snacks and soldering irons." },
  { name: "Film Society", color: "#6c3483", pitch: "Our Sci-Fi Marathon runs 30-plus hours. Bring a pillow." },
  { name: "Ballroom Dance", color: "#b03a71", pitch: "No partner needed. Two left feet welcome!" },
  { name: "A Cappella", color: "#1a5276", pitch: "Can you hum? Then you can audition!" },
  { name: "Spartan Racing", color: "#0a304e", pitch: "We build a race car every year. Want to turn wrenches?" },
];

export function pick<T>(arr: readonly T[], r = Math.random()): T {
  return arr[Math.floor(r * arr.length) % arr.length];
}

// Line count, for tests and the report.
export function lineCount(): number {
  let n = GENERAL.length + SNOW.length + NIGHT.length + MORNING.length + OUCH.length + EXCUSE.length + SNOW_HIT.length;
  n += FRISBEE_CATCH.length + FRISBEE_LOST.length + SPARTIE_LINES.length + OL_LINES.length + OPEN_MIC.length;
  for (const k in MAJORS) n += MAJORS[k].length;
  for (const k in ZONE_LINES) n += ZONE_LINES[k].length;
  return n;
}
