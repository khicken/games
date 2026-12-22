import type { Box, MapDef, Vec } from "../shared/contracts";

// Each solid thing has a kind. The scene draws every part by its kind, so the boxes and the picture always agree.
export type SfPart = Box & { k: string };
const parts: SfPart[] = [];
const P = (k: string, x0: number, z0: number, x1: number, z1: number, h: number) => { parts.push({ k, x0, z0, x1, z1, h }); };
const at = (k: string, x: number, z: number, w: number, d: number, h: number) => P(k, x - w / 2, z - d / 2, x + w / 2, z + d / 2, h);
const W = 2.6; // wall height for sight. The scene draws walls lower.

// ---------- bridge (north-west) ----------
P("bay", -25, -18.6, -22, -10.6, 0.95);
P("bridgeLeg", -32, -14.7, -31.1, -13.3, 6);
P("bridgeLeg", -25.9, -14.7, -25, -13.3, 6);
at("toll", -28.5, -8.9, 1.3, 1.6, 1.5);
at("cones", -31, -8.4, 1.2, 0.7, 0.6);
at("cableSpool", -30.9, -18.2, 1.2, 1.1, 1.1);

// ---------- Palace of Fine Arts ----------
P("palace", -18.6, -23, -12.4, -19.2, 6);
P("lagoon", -18.6, -16.8, -12.6, -13.6, 0.45);
at("urn", -20.6, -17.6, 0.9, 0.9, 1.4);
at("urn", -20.6, -14.6, 0.9, 0.9, 1.4);
at("urn", -11.6, -20.9, 0.9, 0.9, 1.4);
P("hedge", -22, -11.9, -18.2, -11.2, W);
P("hedge", -14.8, -11.9, -9.4, -11.2, W);
P("hedge", -10.2, -23, -9.4, -19.7, W);
P("hedge", -10.2, -16.4, -9.4, -11.9, W);

// ---------- pier ----------
P("basin", -5.4, -20.4, 0.8, -16, 0.9);
P("crabStand", -8.9, -15, -6.7, -13.9, 1.2);
at("kiosk", 3.6, -14.1, 1.7, 1.5, 2.2);
at("barrels", 4.3, -21.9, 1.2, 1.4, 1);
P("pierRail", -9.4, -11.7, -5.6, -11.4, 0.9);
P("pierRail", -1.4, -11.7, 5, -11.4, 0.9);
at("fogHorn", -7.7, -22.6, 1.4, 0.8, 1.5);

// ---------- Ferry Building ----------
P("wall:ferry", 5, -23, 5.3, -19.6, W);
P("wall:ferry", 5, -17, 5.3, -11.7, W);
P("wall:ferry", 5.3, -12, 8, -11.7, W);
P("wall:ferry", 10.6, -12, 14.8, -11.7, W);
P("wall:ferry", 17.4, -12, 20.3, -11.7, W);
P("wall:ferry", 20, -23, 20.3, -17.6, W);
P("wall:ferry", 20, -15, 20.3, -12, W);
P("clockTower", 10.9, -23, 14.5, -21.1, 6);
P("cheese", 7.2, -18.1, 10, -17, 1.05);
P("bread", 15.4, -18.1, 18.2, -17, 1.05);
P("flowers", 11.5, -16, 14, -14.7, 1);
P("mailDesk", 16.7, -22.9, 19.7, -22, 1.2);
at("fruit", 7, -13.4, 2, 1, 0.9);

// ---------- Coit Tower garden ----------
P("coit", 25.4, -23, 28.4, -20, 6);
P("hedge", 23, -20.2, 23.9, -14.4, W);
P("hedge", 23.9, -15.3, 27.2, -14.4, W);
P("hedge", 28.7, -18.4, 29.5, -14.4, W);
P("hedge", 20.3, -11.9, 24.2, -11.1, W);
P("hedge", 27, -11.9, 32, -11.1, W);
at("rose", 25.7, -13.1, 1.6, 0.9, 0.6);
at("viewer", 31.2, -13.2, 0.7, 0.7, 1.2);
at("brake", 31.3, -19.6, 1, 0.6, 1.3);

// ---------- Embarcadero (north street) ----------
at("news", -12.6, -8.6, 1.9, 1, 1.4);
at("bikes", -4.2, -8.4, 2, 0.75, 0.9);
at("planter", 6.5, -8.9, 1.4, 1, 0.9);
at("lamp", 20.8, -7.9, 0.36, 0.36, 1.2);
at("lamp", -8.6, -10.8, 0.36, 0.36, 1.2);
at("lamp", -20.4, -10.6, 0.36, 0.36, 1.2);
at("lamp", 12.7, -11.1, 0.36, 0.36, 1.2);
at("bench", 17.2, -9, 1.8, 0.7, 0.7);

// ---------- Painted Ladies ----------
P("ladies", -32, -6.6, -21, -2.4, 5);
at("picnic", -26.2, 2.4, 2, 1.5, 0.8);
at("tree", -30.7, 1.2, 0.8, 0.8, 1.2);
at("tree", -21.6, 4.1, 0.8, 0.8, 1.2);
at("tree", -29.6, 6, 0.8, 0.8, 1.2);
P("stone", -28.4, 6.5, -23, 6.9, 0.6);
at("slide", -22.2, 0.6, 1.5, 0.9, 1.2);

// ---------- hill street ----------
P("hill", -18.5, -6.6, -14.5, 0.8, W);
P("hillLow", -18.5, 0.8, -14.5, 6.6, 1.2);
at("flowerCart", -10.8, 3.6, 0.9, 1.8, 1);
at("lamp", -10.5, -2.3, 0.36, 0.36, 1.2);

// ---------- Bluejay office ----------
P("officeBack", -6, -8, 1, -6.2, W);
P("wall:office", -10, -6.5, -6, -6.2, W);
P("wall:office", 1, -6.5, 2.1, -6.2, W);
P("wall:office", 4.6, -6.5, 6, -6.2, W);
P("wall:office", -10, -6.2, -9.7, -1.3, W);
P("wall:office", -10, 1.2, -9.7, 6.5, W);
P("wall:office", 5.7, -6.2, 6, -0.6, W);
P("wall:office", 5.7, 1.9, 6, 6.5, W);
P("wall:office", -9.7, 6.2, -4, 6.5, W);
P("wall:office", -1, 6.2, 5.7, 6.5, W);
P("coffeeBar", -5.7, -6.2, -1.4, -5.3, 1.05);
P("rack", -0.8, -6.2, 0.8, -5.4, 1.5);
P("desks", -9, -4.9, -6.6, -3, 0.8);
P("desks", 1.9, 3.7, 5, 5.5, 0.8);
P("couch", -9.4, 5, -6.4, 5.9, 0.8);
P("coffeeTable", -8.6, 3.3, -7.2, 4.1, 0.45);
at("beanbag", -5.4, 4.6, 0.9, 0.9, 0.6);
at("officePlant", 5.2, -3.4, 0.7, 0.7, 1.3);
at("officePlant", -9.2, 2.2, 0.7, 0.7, 1.3);
at("bell", -2, 0.2, 0.9, 0.9, 1.3);

// ---------- Chinatown ----------
at("gatePost", 6.7, -7.1, 0.7, 0.7, 3);
at("gatePost", 11.3, -7.1, 0.7, 0.7, 3);
P("shopTea", 11.8, -5.8, 16, -2, 3);
P("shopCookie", 11.8, 1.3, 16, 4.9, 3);
P("teaStall", 7.9, -4, 10, -3.1, 1.1);
at("crates", 6.6, 4.9, 0.9, 1.4, 0.9);
at("dumplings", 9.6, 3.6, 1.5, 1, 1);

// ---------- Pyramid lobby ----------
P("pyramid", 22.4, -7.6, 28.6, -2, 6);
P("wall:lobby", 19, -7.6, 19.3, -2.6, W);
P("wall:lobby", 19, -0.2, 19.3, 6.6, W);
P("wall:lobby", 19.3, 6.3, 23.8, 6.6, W);
P("wall:lobby", 27, 6.3, 32, 6.6, W);
P("reception", 23.4, 0.7, 27.6, 1.7, 1.1);
at("redwood", 20.6, 4.9, 1.3, 1.3, 1.2);
at("redwood", 29.6, 3.2, 1.3, 1.3, 1.2);
at("bench", 23.6, 4.4, 1.8, 0.7, 0.7);
at("redwood", 20.4, -5.2, 1.2, 1.2, 1.2);

// ---------- Mission Street (south street) ----------
at("planter", 8.6, 8.4, 1.5, 1.1, 0.9);
at("bikes", -8, 7.5, 2, 0.75, 0.9);
at("busStop", 16.6, 7.7, 2.2, 0.8, 1.2);
at("lamp", -20.6, 8.2, 0.36, 0.36, 1.2);
at("lamp", 0.6, 7.2, 0.36, 0.36, 1.2);
at("lamp", 23, 7.4, 0.36, 0.36, 1.2);
at("lamp", 11.6, 12.2, 0.36, 0.36, 1.2);

// ---------- cable car barn ----------
P("wall:barn", -32, 10.5, -28, 10.8, W);
P("wall:barn", -25.4, 10.5, -18.2, 10.8, W);
P("wall:barn", -14.8, 10.5, -14, 10.8, W);
P("wall:barn", -14.3, 10.8, -14, 16.4, W);
P("wall:barn", -14.3, 19, -14, 23, W);
P("wheels", -30.6, 13.4, -24.4, 14.8, 1.4);
P("parkedCar", -21.7, 13.6, -19.3, 18.8, 2);
P("workbench", -31.9, 21.9, -27.6, 22.9, 1);
at("gears", -23.6, 20.8, 1.7, 1.3, 1);
at("brake", -30.9, 18.6, 1, 0.6, 1.3);
at("boiler", -16.1, 21.7, 1.8, 1.8, 1.5);

// ---------- Mission ----------
P("theater", -11, 10.5, -4, 14.6, 4);
P("wall:burrito", -2.3, 10.5, 1.8, 10.8, W);
P("wall:burrito", -2.3, 10.8, -2, 16.2, W);
P("wall:burrito", -2, 15.9, 0.4, 16.2, W);
P("wall:burrito", 2.8, 15.9, 4.8, 16.2, W);
P("grill", -1.8, 11.9, 1.5, 12.8, 1.1);
at("cafeTable", -0.8, 14.8, 1, 1, 0.8);
P("mural", 4.5, 10.5, 10.2, 14.4, 3);
P("wall:mural", 6.4, 17.8, 10.2, 18.1, W);
at("dumpster", 9, 18.9, 1.9, 1.2, 1.2);
P("muralLow", -11, 18.6, -5.4, 20.5, 2);
at("cafeTable", -3, 18.6, 1, 1, 0.8);
at("cafeTable", 3.6, 19.6, 1, 1, 0.8);
at("tacoCart", 0.4, 21.6, 2, 1.1, 1.3);

// ---------- crooked lane ----------
P("bloom", 13, 13.1, 20, 14, 1.8);
P("bloom", 23, 13.1, 28.6, 14, 1.8);
P("bloom", 15.8, 16.3, 24.4, 17.2, 1.8);
P("bloom", 27.2, 16.3, 32, 17.2, 1.8);
P("bloom", 13, 19.5, 18, 20.4, 1.8);
P("bloom", 20.6, 19.5, 29.3, 20.4, 1.8);
at("stuckCar", 25.8, 21.9, 2, 1.1, 0.95);

export const sfParts: readonly SfPart[] = parts;

const bell: Vec = { x: -2, z: 0.2 };
const ring = Array.from({ length: 10 }, (_, i) => ({ x: bell.x + Math.sin((i / 10) * Math.PI * 2) * 2.6, z: bell.z + Math.cos((i / 10) * Math.PI * 2) * 2.6 }));

export const sf: MapDef = {
  id: "sf",
  name: "San Francisco",
  tagline: "Hills, fog and one cuckoo.",
  bounds: { x0: -32, z0: -23, x1: 32, z1: 23 },
  zones: [
    { id: "bridge", name: "Golden Gate Bridge", x0: -32, z0: -23, x1: -22, z1: -7, indoor: false },
    { id: "palace", name: "Palace of Fine Arts", x0: -22, z0: -23, x1: -9.8, z1: -11.5, indoor: false },
    { id: "pier", name: "Sea Lion Pier", x0: -9.8, z0: -23, x1: 5, z1: -11.5, indoor: false },
    { id: "ferry", name: "Ferry Building", x0: 5, z0: -23, x1: 20.3, z1: -11.7, indoor: true },
    { id: "coit", name: "Coit Tower", x0: 20.3, z0: -23, x1: 32, z1: -11.1, indoor: false },
    { id: "ladies", name: "Painted Ladies", x0: -32, z0: -6.6, x1: -18.5, z1: 7, indoor: false },
    { id: "office", name: "Bluejay Office", x0: -10, z0: -6.5, x1: 6, z1: 6.5, indoor: true },
    { id: "chinatown", name: "Chinatown", x0: 6, z0: -7.6, x1: 19, z1: 6.6, indoor: false },
    { id: "pyramid", name: "Pyramid Lobby", x0: 19, z0: -7.6, x1: 32, z1: 6.6, indoor: true },
    { id: "barn", name: "Cable Car Barn", x0: -32, z0: 10.5, x1: -14, z1: 23, indoor: true },
    { id: "mission", name: "Mission", x0: -11.4, z0: 10.5, x1: 10.4, z1: 23, indoor: false },
    { id: "lombard", name: "Lombard Street", x0: 12.6, z0: 10.5, x1: 32, z1: 23, indoor: false },
  ],
  boxes: parts.map(({ x0, z0, x1, z1, h }) => ({ x0, z0, x1, z1, h })),
  spawns: ring,
  bell,
  stations: [
    { id: "s-cable", kind: "grip", label: "Tighten the bridge cable", zone: "bridge", x: -30.8, z: -17 },
    { id: "s-fog", kind: "photo", label: "Photograph the fog", zone: "bridge", x: -25.9, z: -20.6, prop: "fog" },
    { id: "s-lagoon", kind: "pipes", label: "Fix the lagoon fountain", zone: "palace", x: -15.6, z: -17.7 },
    { id: "s-crab", kind: "scale", label: "Weigh the grumpy crab", zone: "pier", x: -7.8, z: -13, prop: "crab" },
    { id: "s-sealion", kind: "photo", label: "Photograph a sea lion", zone: "pier", x: 1.9, z: -18.6, prop: "sea lion" },
    { id: "s-ferry", kind: "clock", label: "Set the ferry clock", zone: "ferry", x: 12.7, z: -20.2 },
    { id: "s-mail", kind: "post", label: "Sort the ferry mail", zone: "ferry", x: 18.2, z: -21.2 },
    { id: "s-seed", kind: "crumbs", label: "Sort the parrot snacks", zone: "coit", x: 26, z: -16.2 },
    { id: "s-steps", kind: "post", label: "Sort the neighbors' mail", zone: "ladies", x: -27.6, z: -1.5 },
    { id: "s-kite", kind: "kite", label: "Untangle the park kites", zone: "ladies", x: -31, z: 3.6 },
    { id: "s-coffee", kind: "coffee", label: "Pour the founder coffee", zone: "office", x: -3.8, z: -4.5 },
    { id: "s-keys", kind: "crumbs", label: "Clean the keyboard crumbs", zone: "office", x: 3.4, z: 2.9 },
    { id: "s-sign", kind: "marquee", label: "Fix the cookie shop sign", zone: "chinatown", x: 13.9, z: 5.7, prop: "BAKE" },
    { id: "s-tea", kind: "scale", label: "Weigh the oolong tea", zone: "chinatown", x: 9, z: -2.3, prop: "tea" },
    { id: "s-lobby", kind: "clock", label: "Reset the lobby clock", zone: "pyramid", x: 25.5, z: -1.1 },
    { id: "s-pipes", kind: "pipes", label: "Fix the lobby pipes", zone: "pyramid", x: 31, z: -3.4 },
    { id: "s-grip", kind: "grip", label: "Test the cable grip", zone: "barn", x: -27.5, z: 15.7 },
    { id: "s-movie", kind: "marquee", label: "Fix the movie sign", zone: "mission", x: -7.5, z: 15.5, prop: "FILM" },
    { id: "s-salsa", kind: "coffee", label: "Pour the Mission mocha", zone: "mission", x: 0, z: 13.6 },
    { id: "s-lights", kind: "kite", label: "Untangle the garden lights", zone: "lombard", x: 30.8, z: 15.2 },
  ],
  hatches: [
    { id: "h-office", x: 0.9, z: -4.6, links: ["h-alley", "h-lane"] },
    { id: "h-alley", x: 8.7, z: 21.3, links: ["h-office", "h-lane"] },
    { id: "h-lane", x: 31, z: 21.6, links: ["h-office", "h-alley"] },
    { id: "h-bridge", x: -30.9, z: -21.4, links: ["h-steps", "h-barn"] },
    { id: "h-steps", x: -19.7, z: -4.4, links: ["h-bridge", "h-barn"] },
    { id: "h-barn", x: -25.6, z: 21.8, links: ["h-bridge", "h-steps"] },
    { id: "h-ferry", x: 6.6, z: -21.4, links: ["h-coit", "h-lobby"] },
    { id: "h-coit", x: 21.6, z: -21.6, links: ["h-ferry", "h-lobby"] },
    { id: "h-lobby", x: 30.8, z: 5.1, links: ["h-ferry", "h-coit"] },
  ],
  troubles: {
    dim: { name: "Fog bank", alert: "Fog bank! Fix the fog horn.", panels: [{ id: "t-horn", label: "Sound the fog horn", x: -7.7, z: -21.7 }] },
    crisis: {
      name: "Runaway cable car",
      alert: "Runaway cable car! Hold both brakes.",
      panels: [
        { id: "t-barn", label: "Pull the barn brake", x: -30.9, z: 19.4 },
        { id: "t-tower", label: "Pull the tower brake", x: 31.2, z: -18.7 },
      ],
    },
  },
};
