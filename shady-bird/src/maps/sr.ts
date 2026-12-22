import type { Box, MapDef } from "../shared/contracts";

// San Ramon. A creek runs in an S through the town and splits it in two. Six bridges join the banks.
// Each solid part has a kind, so sr-scene.ts draws the same boxes that the physics uses.
export type SrKind =
  | "water" | "hedge" | "wall" | "wallN" | "glass" | "fence" | "tree"
  | "oak" | "windmill" | "scope" | "boulder" | "picnic"
  | "bed" | "shed" | "trellis" | "scarecrow" | "compost"
  | "house" | "drums" | "amp" | "mailboxes" | "car"
  | "bench" | "bikes" | "milepost"
  | "playtower" | "swing" | "dome" | "cart" | "seesaw" | "pump"
  | "bleachers" | "hoop" | "ballrack" | "scorer" | "bins"
  | "shelf" | "desk" | "rtable" | "bookdrop"
  | "cinema" | "bell" | "fountain" | "heater" | "cafe" | "kiosk" | "pot"
  | "reception" | "desks" | "coffeebar" | "palm"
  | "counter" | "stool" | "stall" | "truck" | "pumpkin" | "post"
  | "net" | "umpire" | "backboard" | "valve" | "blower";
export type SrPart = Box & { k: SrKind; v: number }; // v picks a color or a variant

const parts: SrPart[] = [];
const P = (k: SrKind, h: number, ...rs: [number, number, number, number, number?][]) => {
  for (const [x0, z0, x1, z1, v] of rs) parts.push({ k, x0, z0, x1, z1, h, v: v ?? 0 });
};

// Creek (2.4 m wide) and two ponds. Low boxes: you see a bird on the other bank, but you cannot reach it.
P("water", 0.3,
  [-19.2, -23, -16.8, -17.4], [-19.2, -14.4, -16.8, -5.2], [-19.2, -2, -16.8, 10],
  [-16.8, 7.6, -13.4, 10], [-10.2, 7.6, -1.8, 10], [1.4, 7.6, 6, 10],
  [3.6, 10, 6, 10.6], [3.6, 13.4, 6, 16.8], [3.6, 19.8, 6, 23],
  [19.5, -8.6, 22.6, 1.6], [18.5, -7.6, 23.6, 0.6], [27.4, -8.6, 29.2, 1.6], [26.4, -7.6, 30.2, 0.6]);
P("hedge", 1.7,
  // lookout, garden
  [-32, -10, -28, -9], [-25, -10, -21.6, -9], [-24.6, -14, -23.7, -10], [-32, 5.4, -27.4, 6.3], [-24.2, 5.4, -19.2, 6.3],
  // plaza
  [-11.6, -7.6, -10.6, -5], [-11.6, -1.8, -10.6, 3.4], [-9.8, 6.6, -2.6, 7.6], [2.4, 6.6, 6, 7.6], [9, -5.8, 9.9, -1.6], [9, 1, 9.9, 4],
  // library lawn
  [12.2, -11.6, 13.1, -6.6], [12.2, -2.6, 16, -1.7],
  // trail, park
  [-15.6, 13.6, -9.6, 14.5], [-6.4, 13.6, -1.8, 14.5], [1.6, 13.6, 3.6, 14.5], [-7.6, 16.6, -6.7, 19.4],
  // market, tennis
  [20, 14.6, 21, 17.9], [20, 20.8, 21, 23], [21, 17, 27.6, 17.9]);
P("tree", 2.2,
  [-15.6, 10, -14.9, 10.7], [-9, 10, -8.3, 10.7, 1], [-4.6, 10, -3.9, 10.7, 2],
  [20.6, 1.6, 21.3, 2.3, 1], [28, 1.6, 28.7, 2.3, 2], [15.2, -23, 15.9, -22.3], [-31.4, -23, -30.7, -22.3, 2]);

// Oak Hill lookout
P("oak", 3, [-27.4, -22.8, -26, -21.6]);
P("windmill", 5, [-22.8, -22.8, -21, -21]);
P("scope", 1.3, [-30.7, -19.4, -30, -18.7]);
P("boulder", 1, [-25.4, -17.6, -23.6, -16.2], [-20.6, -18.9, -19.4, -18, 1]);
P("picnic", 0.8, [-30, -14.6, -27.6, -13]);

// Community garden
P("bed", 0.6, [-30.6, -7.2, -28.8, -2.8, 0], [-27, -7.2, -25.2, -4.8, 1], [-23.4, -7.2, -21.6, -2.8, 2], [-27, -3, -25.2, 0.2, 3]);
P("shed", 2.2, [-32, 0.6, -29.2, 3]);
P("trellis", 1.8, [-23.4, 0.2, -20.8, 0.9]);
P("scarecrow", 1.5, [-28.1, -1, -27.7, -0.6]);
P("compost", 0.9, [-22.4, 3.6, -20.6, 4.8]);

// Cul-de-sac with a garage band
P("house", 2.4, [-32, 6.3, -28.2, 11.6, 0], [-21.6, 17.6, -15.6, 23, 1]);
P("wall", 2.6, [-32, 16.6, -30.2, 17, 3], [-27.8, 16.6, -24.6, 17, 3], [-25, 17, -24.6, 18.2, 3], [-25, 21.6, -24.6, 23, 3], [-32, 22.7, -25, 23, 3]);
P("drums", 1, [-31.2, 18.6, -29.4, 20.2]);
P("amp", 1, [-28.6, 17.2, -27.4, 17.9], [-31.6, 21.4, -30.4, 22.4, 1]);
P("mailboxes", 1.3, [-24.7, 12.2, -23, 13]);
P("car", 1.1, [-23.2, 7, -20, 8.7]);

// Iron Horse Trail
P("bench", 0.5, [-12.8, 12.7, -11.2, 13.4]);
P("bikes", 0.9, [-4.8, 12.6, -2.8, 13.4]);
P("milepost", 1.4, [2.6, 10.1, 3.1, 10.6]);

// Central Park
P("playtower", 1.8, [-13, 16.8, -10.8, 18.8]);
P("swing", 1.3, [-14.8, 20.2, -14.4, 21.6], [-11.6, 20.2, -11.2, 21.6, 1]);
P("dome", 1.2, [-9.4, 19.8, -7.4, 21.8]);
P("seesaw", 0.7, [-5.4, 21.6, -2.4, 22.2]);
P("cart", 1.4, [1.2, 21, 2.8, 22]);
P("pump", 1, [0.6, 15.6, 1.3, 16.3]);

// School gym
P("wallN", 2.6, [-15, -23, -3, -22.6, 0]);
P("wall", 2.6, [-15, -22.6, -14.6, -17.8, 0], [-15, -15.2, -14.6, -14.6, 0], [-14.6, -15, -10.8, -14.6, 0], [-7.8, -15, -3.4, -14.6, 0], [-3.4, -22.6, -3, -17.8, 0], [-3.4, -15.2, -3, -14.6, 0]);
P("bleachers", 1.1, [-11, -22.6, -5, -21]);
P("scorer", 0.8, [-14, -22.4, -12, -21.7]);
P("hoop", 2, [-14.6, -20, -14.1, -19.4], [-3.9, -20, -3.4, -19.4, 1]);
P("ballrack", 0.9, [-6.4, -15.8, -4.6, -15.1]);
P("bins", 1.1, [-2.6, -23, -0.4, -21.8]);

// Public library
P("wallN", 2.6, [1, -23, 14, -22.6, 1]);
P("wall", 2.6, [1, -22.6, 1.4, -20.6, 1], [1, -18, 1.4, -14.6, 1], [1.4, -15, 5.4, -14.6, 1], [8.4, -15, 14, -14.6, 1], [13.6, -22.6, 14, -18.6, 1], [13.6, -16, 14, -15, 1]);
P("shelf", 1.9, [3.4, -21.2, 4.2, -17], [6, -21.2, 6.8, -18, 1], [8.6, -21.2, 9.4, -17, 2]);
P("desk", 0.9, [10.8, -21, 13, -20.1]);
P("rtable", 0.7, [10.6, -17.4, 12, -16]);
P("bookdrop", 1.2, [-0.1, -17.4, 1, -16.2]);

// City Center plaza
P("cinema", 4, [-8, -11.4, 4, -7.6]);
P("bell", 1.4, [-0.45, -0.45, 0.45, 0.45]);
P("fountain", 0.8, [4.2, -4.6, 7.4, -2.6], [4.8, -5.2, 6.8, -2]);
P("heater", 1.5, [-7.2, -4.8, -6.8, -4.4], [-7.2, 2.6, -6.8, 3], [4.4, 3.4, 4.8, 3.8]);
P("cafe", 0.8, [-8.6, -2.2, -7.4, -1, 0], [-6.8, 0.2, -5.6, 1.4, 1], [-4.4, 4.4, -3.2, 5.6, 2], [6, 0.8, 7.2, 2, 0]);
P("kiosk", 1.8, [6.2, -11, 7.8, -9.4]);
P("pot", 1, [-9.4, -7.6, -8.5, -6.7], [4.6, -7.9, 5.5, -7], [-14.6, -2, -13.7, -1.1], [-14.6, 2.6, -13.7, 3.5]);
P("blower", 1, [-14.9, -10.4, -13.6, -9.4]);

// Office park by the lake
P("wallN", 2.6, [17, -23, 32, -22.6, 2]);
P("wall", 2.6, [17, -22.6, 17.4, -19.6, 2], [17, -16.8, 17.4, -12.4, 2], [27.4, -17.4, 27.8, -14.6, 2], [27.8, -17.4, 30, -17, 2]);
P("glass", 1.2, [17, -12.4, 20, -12.1], [23, -12.4, 27.4, -12.1], [30, -12.4, 32, -12.1]);
P("reception", 1, [21, -17.4, 24, -16]);
P("desks", 0.8, [19.4, -21.4, 22.2, -20], [29.4, -21.4, 32, -19.8, 1]);
P("coffeebar", 1.1, [24.6, -22.6, 27.4, -21.8]);
P("palm", 1.2, [18, -15, 19, -14], [25.4, -15, 26.4, -14], [30.9, -16.8, 31.9, -15.8]);

// Boba shop
P("wall", 2.6, [10, 4, 13, 4.4, 4], [15.6, 4, 19, 4.4, 4], [10, 4.4, 10.4, 6.8, 4], [10, 9.4, 10.4, 11.6, 4], [10.4, 11.2, 15.4, 11.6, 4], [18.2, 11.2, 19, 11.6, 4], [18.6, 4.4, 19, 11.2, 4]);
P("counter", 1.1, [15.6, 4.4, 18.6, 6]);
P("stool", 0.7, [11.2, 9, 12.5, 10.3, 0], [15.6, 8.4, 16.8, 9.6, 1], [11.2, 5.2, 12.3, 6.3, 2]);

// Farmers market
P("stall", 1.7, [8, 15.8, 10.8, 17, 0], [13, 15.8, 15.8, 17, 1], [17.2, 17.4, 20, 18.6, 2], [9.4, 19.6, 12.2, 20.8, 3], [14, 19.8, 16.8, 21, 4]);
P("pumpkin", 0.9, [7.2, 21.4, 8.8, 22.6]);
P("truck", 1.4, [16.8, 21.7, 20, 23]);
P("post", 1.4, [6.8, 14.6, 7.2, 15]);

// Tennis court
P("fence", 1.3, [21, 4.6, 21.2, 10.8], [21, 14.4, 21.2, 17], [21.2, 4.6, 25, 4.8], [28, 4.6, 32, 4.8]);
P("net", 0.8, [22.6, 10.9, 30.2, 11.1]);
P("umpire", 1.4, [30.8, 10.5, 31.7, 11.5]);
P("backboard", 1.8, [23.4, 20.6, 26.6, 21]);
P("valve", 0.9, [-20.6, -11.8, -20.1, -11.3], [22, 18.4, 22.5, 18.9]);

export const srParts: readonly SrPart[] = parts;

const ring = Array.from({ length: 10 }, (_, i) => ({ x: Math.sin((i / 10) * Math.PI * 2) * 2.6, z: Math.cos((i / 10) * Math.PI * 2) * 2.6 }));

export const sr: MapDef = {
  id: "sr",
  name: "San Ramon",
  tagline: "Sunny lawns, six bridges and angry geese",
  bounds: { x0: -32, z0: -23, x1: 32, z1: 23 },
  zones: [
    { id: "lookout", name: "Oak Hill Lookout", x0: -32, z0: -23, x1: -18, z1: -9.5, indoor: false },
    { id: "garden", name: "Community Garden", x0: -32, z0: -9.5, x1: -18, z1: 5.8, indoor: false },
    { id: "culdesac", name: "Cul-de-sac", x0: -32, z0: 5.8, x1: -15.6, z1: 23, indoor: false },
    { id: "trail", name: "Iron Horse Trail", x0: -15.6, z0: 4, x1: 6, z1: 14, indoor: false },
    { id: "park", name: "Central Park", x0: -15.6, z0: 14, x1: 4.8, z1: 23, indoor: false },
    { id: "gym", name: "School Gym", x0: -18, z0: -23, x1: -3, z1: -14.6, indoor: true },
    { id: "library", name: "Public Library", x0: -3, z0: -23, x1: 14, z1: -14.6, indoor: true },
    { id: "plaza", name: "City Center", x0: -18, z0: -14.6, x1: 14, z1: 4, indoor: false },
    { id: "office", name: "Lake Office Park", x0: 14, z0: -23, x1: 32, z1: 4, indoor: false },
    { id: "boba", name: "Boba Shop", x0: 6, z0: 4, x1: 20.8, z1: 14.6, indoor: true },
    { id: "market", name: "Farmers Market", x0: 4.8, z0: 14.6, x1: 20.5, z1: 23, indoor: false },
    { id: "tennis", name: "Tennis Court", x0: 20.8, z0: 4, x1: 32, z1: 23, indoor: false },
  ],
  boxes: parts.map(({ x0, z0, x1, z1, h }) => ({ x0, z0, x1, z1, h })),
  spawns: ring,
  bell: { x: 0, z: 0 },
  stations: [
    { id: "s-kites", kind: "kite", label: "Untangle kites in the oak", zone: "lookout", x: -26.7, z: -21 },
    { id: "s-diablo", kind: "photo", label: "Take a Mount Diablo photo", zone: "lookout", x: -30.3, z: -18.1, prop: "mountain" },
    { id: "s-seeds", kind: "crumbs", label: "Sort the zucchini crumbs", zone: "garden", x: -24.3, z: -5.6 },
    { id: "s-drip", kind: "pipes", label: "Fix the drip line", zone: "garden", x: -22.2, z: 1.6 },
    { id: "s-mail", kind: "post", label: "Sort the HOA letters", zone: "culdesac", x: -23.8, z: 13.6 },
    { id: "s-guitar", kind: "grip", label: "Tune the garage guitar", zone: "culdesac", x: -28, z: 18.5, prop: "guitar" },
    { id: "s-tire", kind: "grip", label: "Pump the flat bike tire", zone: "trail", x: -3.8, z: 12 },
    { id: "s-seesaw", kind: "scale", label: "Weigh the seesaw kid", zone: "park", x: -3.9, z: 21, prop: "kid" },
    { id: "s-splash", kind: "pipes", label: "Fix the splash pad", zone: "park", x: 0.95, z: 16.9 },
    { id: "s-shotclock", kind: "clock", label: "Set the gym wall clock", zone: "gym", x: -13, z: -21.1 },
    { id: "s-returns", kind: "post", label: "Sort the overdue notices", zone: "library", x: -0.7, z: -16.8 },
    { id: "s-latefee", kind: "clock", label: "Set the late fee clock", zone: "library", x: 11.9, z: -19.5 },
    { id: "s-cinema", kind: "marquee", label: "Fix the cinema sign", zone: "plaza", x: -2, z: -6.9, prop: "FILM" },
    { id: "s-fountain", kind: "pipes", label: "Unclog the fountain", zone: "plaza", x: 5.8, z: -1.4 },
    { id: "s-coldbrew", kind: "coffee", label: "Pour the office cold brew", zone: "office", x: 26, z: -21.2 },
    { id: "s-goose", kind: "photo", label: "Photograph the angry goose", zone: "office", x: 25, z: -3.5, prop: "goose" },
    { id: "s-boba", kind: "coffee", label: "Pour the brown sugar latte", zone: "boba", x: 17.1, z: 6.6 },
    { id: "s-pumpkin", kind: "scale", label: "Weigh the giant pumpkin", zone: "market", x: 9.4, z: 22, prop: "pumpkin" },
    { id: "s-market", kind: "marquee", label: "Fix the avocado sign", zone: "market", x: 14.4, z: 17.6, prop: "RIPE" },
    { id: "s-net", kind: "kite", label: "Untangle the tennis net", zone: "tennis", x: 26.4, z: 11.8 },
  ],
  hatches: [
    // Every group has a hatch on each side of the creek.
    { id: "h-lookout", x: -31, z: -11.2, links: ["h-alley", "h-park"] },
    { id: "h-alley", x: -1.2, z: -21.1, links: ["h-lookout", "h-park"] },
    { id: "h-park", x: -14.6, z: 22.4, links: ["h-lookout", "h-alley"] },
    { id: "h-shed", x: -30.4, z: 3.7, links: ["h-cul", "h-promenade"] },
    { id: "h-cul", x: -22.6, z: 21.8, links: ["h-shed", "h-promenade"] },
    { id: "h-promenade", x: -15.8, z: 4.8, links: ["h-shed", "h-cul"] },
    { id: "h-office", x: 31.1, z: -10.2, links: ["h-tennis", "h-market"] },
    { id: "h-tennis", x: 30.6, z: 21.6, links: ["h-office", "h-market"] },
    { id: "h-market", x: 7.4, z: 13, links: ["h-office", "h-tennis"] },
  ],
  troubles: {
    dim: { name: "Dust cloud", alert: "Dust cloud. Turn off the leaf blower.", panels: [{ id: "p-blower", label: "Turn off the leaf blower", x: -14.2, z: -8.8 }] },
    crisis: {
      name: "Sprinklers stuck on",
      alert: "Sprinklers stuck on. Close both valves.",
      panels: [
        { id: "p-valve-hill", label: "Close the hill valve", x: -20.4, z: -12.4 },
        { id: "p-valve-court", label: "Close the court valve", x: 23.1, z: 18.8 },
      ],
    },
  },
};
