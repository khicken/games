// Interior models for interiors.ts. Each interior is a "pocket": a room built in its own local frame (floor at y 0,
// front wall at z 0 with the entrance at x 0, the room running toward +z) that interiors.ts places at the building's
// own x, z but POCKET_Y up, so remote players inside share the building's footprint. Geometry is merged per material
// with baked light (ceiling light pools, wall AO), so a whole interior is ~10-14 draw calls of MeshBasicMaterial.
import * as THREE from "three";
import type { Building, XZ } from "./contracts";
import { pointIn } from "./buildings-shape";
import { panelUV } from "./interiors-tex";
import { anyHall } from "./interiors/class";
import { house } from "./interiors/life";
import { garage, home, shop } from "./interiors/places";
import { monitor, vending } from "./interiors/props";
import { osmUse } from "./interiors/uses";
import { planFor } from "./interiors/plans";
import type { Glaze } from "./glass-openings";
import { glassSpecFor } from "./data/glass-specs";
import { roomGlass } from "./glass-spec-pack";

export const POCKET_Y = 420; // under the net wire's y cap (500) so remote players inside sync too

import { Builder, FACE_YAW, type Interior, type OutDoor, rnd, hashStr, student, type Theme, TONES } from "./interiors/kit";
export { boxTop, hashStr } from "./interiors/kit";
export type { Interior, LBox, NpcSpec, OutDoor, RoomExit, Station, StationKind, Theme } from "./interiors/kit";

interface Spec { H: number; maxW: number; maxD: number; minW: number; minD: number }
const SPEC: Record<Theme, Spec> = {
  library: { H: 6.5, maxW: 54, maxD: 44, minW: 22, minD: 24 },
  student: { H: 7, maxW: 48, maxD: 38, minW: 24, minD: 20 },
  concert: { H: 13, maxW: 38, maxD: 58, minW: 28, minD: 42 },
  gallery: { H: 9, maxW: 46, maxD: 38, minW: 20, minD: 18 },
  lecture: { H: 6.5, maxW: 26, maxD: 26, minW: 16, minD: 18 },
  chapel: { H: 11, maxW: 16, maxD: 32, minW: 12, minD: 22 },
  dining: { H: 5, maxW: 40, maxD: 30, minW: 18, minD: 16 },
  maker: { H: 5.5, maxW: 36, maxD: 28, minW: 16, minD: 14 },
  gym: { H: 9, maxW: 40, maxD: 30, minW: 26, minD: 20 },
  dorm: { H: 3.6, maxW: 24, maxD: 22, minW: 12, minD: 11 },
  office: { H: 3.6, maxW: 36, maxD: 30, minW: 12, minD: 11 },
  clinic: { H: 3.4, maxW: 36, maxD: 30, minW: 12, minD: 11 },
  music: { H: 4.6, maxW: 36, maxD: 30, minW: 12, minD: 11 },
  shop: { H: 3.5, maxW: 18, maxD: 20, minW: 7, minD: 8 },
  home: { H: 2.75, maxW: 12, maxD: 13, minW: 7.5, minD: 8.5 },
  garage: { H: 3, maxW: 24, maxD: 22, minW: 6, minD: 6.5 },
  academic: { H: 4.2, maxW: 42, maxD: 34, minW: 12, minD: 11 },
};

/** Footprint area, m². */
const areaOf = (b: Building) => Math.abs(b.poly.reduce((s, p, i) => { const q = b.poly[(i + 1) % b.poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

export function themeFor(b: Building): Theme {
  const n = (b.name ?? "").toLowerCase();
  switch (b.landmark) {
    case "ksl":
    case "allen":
      return "library";
    case "tink":
    case "thwing":
      return "student";
    case "severance":
      return "concert";
    case "pbl":
    case "cma":
      return "gallery";
    case "amasa":
      return "chapel";
    case "strosacker":
      return "lecture";
    case "leutner":
    case "fribley":
    case "wade":
      return "dining";
    case "sears":
      return "maker";
    case "veale":
      return "gym";
  }
  // what the building is really used for: the name first, then OSM (uses.ts), then size
  const use = planFor(b) ? "" : osmUse(b.id), area = areaOf(b), own = !!planFor(b);
  const greek = /\b(alpha|beta|gamma|delta|epsilon|zeta|theta|iota|kappa|lambda|sigma|phi|chi|psi|omega|tau|upsilon|fiji)\b/i.test(n);
  if (!own) {
    if (/denison hall|institute of music|music settlement/.test(n)) return "music";
    if (greek || /lofts|apartments|residence|hotel|inn\b|lodge|transplant house|ronald mcdonald|glidden|courtyard|tudor arms|assisted living|manor\b/.test(n)) return "dorm";
    if (/fitness|dance center/.test(n)) return "gym";
    if (/galler|sculpture center|artists archive/.test(n)) return "gallery";
    if (/water plant|service building|service center|medical center company/.test(n)) return "garage";
    if (/health services|\bems\b|dialysis|hearing and speech|emergency|cancer|\bmedical\b|hospital|clinic/.test(n)) return "clinic";
    if (/\bden\b|coffee house|wash|barberia|smoke shop|market|bakery|orchid|ristorante|restaurant|trattoria|pizza|nida|michaelangelo|mama santa|albatros|club togo|uptown|bank/.test(n)) return "shop";
    if (/public safety|police|\[u\]tech|alumni center|offices?\b|incorporated|bellflower house|welcome center|visitor information|information center|research center|foundation|clubhouse|college club|community center|literary|arts-inspired|cemetery/.test(n)) return "office";
    const byUse: Record<string, Theme> = { m: "music", g: "garage", c: "clinic", s: "shop", o: "office" };
    if (byUse[use]) return byUse[use];
  }
  if (/library/.test(n)) return "library";
  if (/chapel|church/.test(n) || b.kind === "church") return "chapel";
  if (/auditorium|lecture|theater|theatre/.test(n)) return "lecture";
  if (/commons|dining|cafe|café/.test(n)) return "dining";
  if (/think|maker|machine shop/.test(n)) return "maker";
  if (/gym|athletic|recreation|fieldhouse|natatorium/.test(n)) return "gym";
  if (/museum|gallery|institute of art/.test(n)) return "gallery";
  if (/student center|university center/.test(n)) return "student";
  if (b.kind === "dorm" || /house|residence|village|dorm/.test(n)) return "dorm";
  if (use === "a") return area < 300 ? "home" : "dorm";
  if (b.kind === "house") return "home";
  if (!b.name && !own) return area < 60 ? "garage" : area < 300 ? "home" : "office";
  return "academic";
}

// ------------------------------------------------------------------------------------------------
// Rect fitting: grow a rectangle from just inside the door until its edges leave the footprint.

export function fitRect(b: Building, ox: number, oz: number, yaw: number, theme: Theme): { x0: number; x1: number; d: number } {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const inside = (lx: number, lz: number) => pointIn(b.poly as XZ[], b.holes as XZ[][] | undefined, ox + lx * c + lz * s, oz - lx * s + lz * c);
  const frac = (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az)));
    let k = 0;
    for (let i = 0; i <= n; i++) if (inside(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) k++;
    return k / (n + 1);
  };
  const S = SPEC[theme];
  let x0 = -1.5, x1 = 1.5, d = 2;
  const M = 0.6; // keep the room a little inside the outer walls
  for (let it = 0; it < 200; it++) {
    let grew = false;
    if (x1 - x0 < S.maxW && frac(x0 - 0.5 - M, 0.5, x0 - 0.5 - M, d) > 0.85) { x0 -= 0.5; grew = true; }
    if (x1 - x0 < S.maxW && frac(x1 + 0.5 + M, 0.5, x1 + 0.5 + M, d) > 0.85) { x1 += 0.5; grew = true; }
    if (d < S.maxD && frac(x0, d + 0.5 + M, x1, d + 0.5 + M) > 0.85) { d += 0.5; grew = true; }
    if (!grew) break;
  }
  // the pocket floats above the world, so small or odd footprints just get a roomy minimum
  let w = x1 - x0;
  if (w < S.minW) {
    const e = (S.minW - w) / 2;
    x0 -= e;
    x1 += e;
    w = S.minW;
  }
  if (d < S.minD) d = S.minD;
  // keep the door off the side walls
  if (x0 > -3) { x1 += -3 - x0; x0 = -3; }
  if (x1 < 3) { x0 -= 3 - x1; x1 = 3; }
  return { x0: Math.round(x0 * 2) / 2, x1: Math.round(x1 * 2) / 2, d: Math.round(d * 2) / 2 };
}

/** The room rectangle for a building: its own plan when it has one, else fitted to the footprint. */
export function rectFor(b: Building, ox: number, oz: number, yaw: number, theme: Theme) {
  return planFor(b)?.rect ?? fitRect(b, ox, oz, yaw, theme);
}

// ------------------------------------------------------------------------------------------------
// Themes. Entrance at (0, 0) facing +z (the room); the player arrives at (0, 1.6).

function library(b: Builder, name: string, ksl: boolean) {
  const { x0, x1, d } = b;
  b.shell("carpet", "#7d8aa0", "plaster", "#efe9df");
  b.rectH("wood", "#c89a66", -4, 0, 4, 6.5, 0.003); // wood entry floor
  b.lightGrid(4.5, 5.5, 0.5);
  b.entrance(name, ksl ? "Kelvin Smith Library · Case Western Reserve" : "Library", "#ffffff", "#0a304e");
  b.windows(2, d - 2, x0, 2, 1.0, 3.6, 2.2, 4);
  b.windows(2, d - 2, x1, 3, 1.0, 3.6, 2.2, 4);
  // coffee counter (left of the door) with barista and menu board
  const cx = Math.max(x0 + 3.5, -6.5);
  b.box("furn", "#5b3a26", cx, 0, 3.6, 4.4, 1.05, 0.8);
  b.box("marble", "#ffffff", cx, 1.05, 3.6, 4.6, 0.06, 0.95, false);
  b.box("metal", "#c0c4c8", cx - 1.2, 1.11, 3.45, 0.7, 0.55, 0.5, false); // espresso machine
  b.box("metal", "#30343a", cx + 0.9, 1.11, 3.45, 0.35, 0.4, 0.35, false);
  b.box("light", "#ffd9a0", cx + 1.6, 1.11, 3.5, 0.5, 0.35, 0.4, false); // pastry case
  b.panel(12, cx, 1.6, 0, 2.2, 2.2, 0, "#1d1d1f");
  b.sign(ksl ? "Cramelot Cafe" : "Library Café", "", "#f2c14e", "#1d1d1f", cx, 3.9, 0.03, 3.2, 0);
  b.npc(cx, 2.6, 0, "Barista", false, 0);
  b.stations.push({ kind: "coffee", x: cx, z: 4.6, y: 0, r: 1.9, label: "Order coffee" });
  b.light(cx, 3.6, 4, 0.35, false);
  // circulation desk (right of the door)
  const dx = Math.min(x1 - 3.5, 6.5);
  b.box("furn", "#7a5236", dx, 0, 3.6, 4.4, 1.05, 0.8);
  b.box("wood", "#d8b07a", dx, 1.05, 3.6, 4.6, 0.06, 0.95, false);
  b.box("metal", "#202326", dx - 0.8, 1.11, 3.5, 0.5, 0.35, 0.05, false); // monitor
  b.box("metal", "#202326", dx + 0.9, 1.11, 3.5, 0.5, 0.35, 0.05, false);
  b.sign("Circulation · Ask Us", "", "#ffffff", "#0a304e", dx, 2.6, 0.03, 3.2, 0);
  b.npc(dx, 2.6, 0, "Librarian", false, 0, ["Shh... just kidding. Finals week is loud.", "The quiet rooms are actually quiet.", "Need a study room? Book it online!", "Return your books before break!"]);
  // study tables with green lamps
  const tz0 = 7, tz1 = Math.max(tz0 + 4, Math.min(d * 0.45, 16));
  for (let z = tz0 + 1.4; z < tz1 - 0.8; z += 3.2)
    for (let x = x0 + 3; x < x1 - 2.5; x += 4.2) {
      if (Math.abs(x) < 1.8) continue;
      b.table(x, z, 2.6, 1.2, 0.76, "#a0703f", "wood");
      b.box("metal", "#2f6b3a", x - 0.6, 0.76, z, 0.32, 0.18, 0.18, false);
      b.box("light", "#fff2c4", x - 0.6, 0.94, z, 0.34, 0.05, 0.2, false);
      b.box("metal", "#2f6b3a", x + 0.6, 0.76, z, 0.32, 0.18, 0.18, false);
      b.box("light", "#fff2c4", x + 0.6, 0.94, z, 0.34, 0.05, 0.2, false);
      b.light(x, z, 2.2, 0.25, false, 1.2);
      for (const ox of [-0.7, 0.7]) {
        b.seat(x + ox, z - 0.95, 0, 0, "#6b4a32", "furn");
        b.seat(x + ox, z + 0.95, 1, 0, "#6b4a32", "furn");
      }
      if (b.r() < 0.35) b.npc(x + (b.r() < 0.5 ? -0.7 : 0.7), z - 0.95 + 0.36, 0, student(b), true, 0, ["Three exams this week. Send help.", "Have you tried the 3rd floor? Best views.", "I've been here since 9 AM..."]);
      if (b.r() < 0.4) b.box("plaster", ["#c03030", "#2a5ab8", "#f2c14e"][Math.floor(b.r() * 3)], x + 0.3, 0.76, z + 0.2, 0.3, 0.05, 0.22, false); // a book
    }
  // stacks: rows of shelves left and right of a central aisle
  for (let z = tz1 + 1; z < d - 1.5; z += 2.6) {
    const la = x0 + 1.2, lb = -1.8, ra = 1.8, rb = x1 - 1.2;
    if (lb - la > 1.5) b.shelfX((la + lb) / 2, z, lb - la);
    if (rb - ra > 1.5) b.shelfX((ra + rb) / 2, z, rb - ra);
  }
  b.sign("Stacks · A–Z", "", "#ffffff", "#5a3d28", 0, 2.9, tz1 + 0.2, 2.8, 1);
  b.plant(x0 + 1, 1, 1.2);
  b.plant(x1 - 1, 1, 1.2);
  // reading banners
  b.panel(14, 9, 1.2, x0, 1.6, 1.6, 2);
}

function studentCenter(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.shell("marble", "#efe8dc", "plaster", "#f4f1ea");
  b.lightGrid(5, 6.5, 0.45);
  b.entrance(name, "Student center · Food court · Lounge", "#ffffff", "#7a1f2f");
  b.windows(1.5, d - 1.5, x0, 2, 0.6, H - 1.6, 2.6, 3.2);
  b.windows(1.5, d - 1.5, x1, 3, 0.6, H - 1.6, 2.6, 3.2);
  // food court along the back wall
  const stalls = [
    { n: "Grill", c: "#b84a2a" },
    { n: "Bowls", c: "#2f8a4a" },
    { n: "Toasts", c: "#e6b422" },
    { n: "Global", c: "#1f4fa8" },
  ];
  const sw = Math.min(8, (b.W - 2) / stalls.length);
  stalls.forEach((s, i) => {
    const x = b.cx + (i - (stalls.length - 1) / 2) * sw;
    b.box("furn", s.c, x, 0, d - 2.6, sw - 1.2, 1.0, 0.8);
    b.box("marble", "#ffffff", x, 1.0, d - 2.6, sw - 1.0, 0.06, 0.95, false);
    b.box("light", "#ffe7b8", x, 1.06, d - 2.55, sw - 2, 0.3, 0.5, false); // food glass
    b.panel(12, x, 2.3, d, Math.min(2.6, sw - 2), Math.min(2.6, sw - 2), 1, "#111");
    b.sign(s.n, "", "#ffffff", s.c, x, 4.4, d - 0.03, sw - 1.6, 1);
    b.npc(x, d - 1.6, 1, `Cook · ${s.n}`, false, 0);
    b.light(x, d - 3, 3.5, 0.3, false);
    b.stations.push({ kind: "toast", x, z: d - 3.6, y: 0, r: 1.6, label: "Order food", text: s.n === "Toasts" ? "Grilled cheese acquired. Worth it." : s.n === "Bowls" ? "A rice bowl, extra sauce." : s.n === "Grill" ? "Burger and fries. Classic." : "Pad thai, the good stuff.", icon: "🍽️" });
  });
  // seating: tables with chairs in the middle
  for (let z = 7; z < d - 5; z += 3.2)
    for (let x = b.cx - b.W / 2 + 7; x < x1 - 2.5; x += 3.6) {
      if (Math.abs(x) < 1.6) continue;
      b.table(x, z, 1.2, 1.2, 0.75, "#e8e2d6", "plaster");
      b.seat(x - 0.9, z, 2, 0, "#2b4a8b", "plaster");
      b.seat(x + 0.9, z, 3, 0, "#2b4a8b", "plaster");
      if (b.r() < 0.22) b.npc(x - 0.9 + 0.36, z, 2, student(b), true, 0, ["Tink at noon is chaos.", "The grill line is worth it.", "I'm meeting my lab group here.", "Have you been to the rooftop?"]);
    }
  // lounge on the left: rug, sofas, TV
  const lx = x0 + 3.5;
  b.m("carpet", "#8c5a7a").box(lx, 0, d * 0.4, 5, 0.015, 7);
  b.sofa(lx - 1.6, d * 0.4, 5, 2, "#3d5a80");
  b.sofa(lx + 1.6, d * 0.4 + 2.6, 2.4, 3, "#c06040");
  b.table(lx, d * 0.4, 1.2, 2, 0.4, "#5a3d28", "wood");
  b.panel(3, d * 0.4, 1.6, x0, 2.6, 1.6, 2, "#111");
  b.stations.push({ kind: "toast", x: lx, z: d * 0.4 - 2.6, y: 0, r: 1.5, label: "Watch TV", text: "Spartans up by 7 in the 4th!", icon: "📺" });
  b.plant(x1 - 1, 1, 1.3);
  b.plant(x0 + 1, 1, 1.3);
  b.plant(x1 - 1, d - 4.5, 1.3);
}

function concert(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  const fz = 8; // foyer depth
  b.shell("wood", "#b07a48", "plaster", "#efe2c8", "ceiling", "#f3e6c8");
  b.rectH("marble", "#f4eee2", x0, 0, x1, fz, 0.004);
  b.entrance(name, "Home of The Cleveland Orchestra", "#f2d488", "#3a1020");
  // foyer: columns, chandeliers, usher
  for (const x of [x0 + 3, x0 + 7, x1 - 7, x1 - 3]) {
    b.box("marble", "#f6f0e2", x, 0, fz / 2, 0.9, H, 0.9);
    b.box("marble", "#e4d6b8", x, 0, fz / 2, 1.2, 0.4, 1.2, false);
    b.box("marble", "#e4d6b8", x, H - 0.5, fz / 2, 1.2, 0.5, 1.2, false);
  }
  const chand = (x: number, z: number, y: number, s: number) => {
    b.box("metal", "#c9a227", x, y, z, 0.05, H - y, 0.05, false);
    b.box("metal", "#c9a227", x, y - 0.25 * s, z, 1.6 * s, 0.25 * s, 1.6 * s, false);
    b.box("light", "#fff1c8", x, y - 0.7 * s, z, 1.2 * s, 0.45 * s, 1.2 * s, false);
    b.box("light", "#fff1c8", x, y - 1.0 * s, z, 0.6 * s, 0.3 * s, 0.6 * s, false);
    b.light(x, z, 7 * s, 0.5, false, y - 0.8 * s);
  };
  chand(0, fz / 2, Math.min(H - 1, 6), 0.9);
  b.m("carpet", "#7a1f2f").box(0, 0, fz / 2, 3, 0.015, fz - 1);
  b.npc(2.4, 4.6, 3, "Usher", false, 0, ["Programs are on the table. Enjoy the show!", "Tonight: Beethoven's Ninth.", "Please silence your phones.", "The organ has 6,025 pipes."]);
  // partition into the hall, two doorways
  const g1 = Math.max(x0 + 2, -b.W / 4), g2 = Math.min(x1 - 2, b.W / 4);
  b.partX(fz, x0, x1, [[g1, 2.4], [g2, 2.4], [0, 2.4]], "#e8d8b8", "plaster");
  b.sign(name, "", "#f2d488", "#3a1020", 0, 3.0, fz - 0.1, 5, 1);
  // stage at the back
  const sz = d - 9;
  b.box("wood", "#8a5a30", b.cx, 0, (sz + d) / 2, b.W - 2, 1.1, d - sz);
  b.m("wood", "#6a4020").box(b.cx, 0, sz + 0.02, b.W - 2, 1.1, 0.04);
  b.stations.push({ kind: "toast", x: 0, z: sz - 1, y: 0, r: 2, label: "Applaud", text: "Bravo! The orchestra takes a bow.", icon: "👏" });
  // organ pipes and back wall panels
  for (let i = 0; i < 31; i++) {
    const x = b.cx + (i - 15) * 0.55;
    const h = 3 + (15 - Math.abs(i - 15)) * 0.35;
    b.box("metal", "#e6d9a6", x, 4.5, d - 0.5, 0.36, h, 0.36, false);
  }
  b.box("wood", "#5a3418", b.cx, 4.2, d - 0.35, 18, 0.3, 0.6, false);
  // musicians on stage (chairs + stands + piano)
  for (let row = 0; row < 3; row++)
    for (let i = -4; i <= 4; i++) {
      const x = i * 1.6 + (row % 2) * 0.8, z = sz + 2 + row * 1.9;
      if (Math.abs(x) > b.W / 2 - 2) continue;
      b.seat(x, z, 1, 1.1, "#222", "furn", false, false);
      b.box("metal", "#333", x, 1.1, z - 0.7, 0.04, 1.1, 0.04, false);
      b.box("metal", "#222", x, 2.15, z - 0.7, 0.5, 0.35, 0.03, false);
      if ((i + row) % 3 === 0) b.npc(x, z - 0.36, 1, "Musician", true, 1.1);
    }
  b.box("furn", "#111", b.cx - 6, 1.1, sz + 1.6, 1.5, 1.0, 2.0, false);
  b.light(b.cx, sz + 4, 9, 0.6, false, H);
  // audience: flat orchestra rows near the stage, then the back rows on tiers rising toward the foyer; steps up
  // from the foyer doorways reach the top tier, and the tiers step back down toward the stage.
  const rows: { z: number; y: number }[] = [];
  for (let z = sz - 2.2; z > fz + 3.4; z -= 1.05) rows.push({ z, y: 0 });
  const nT = Math.min(5, Math.max(0, rows.length - 6));
  for (let k = 1; k <= nT; k++) {
    const r = rows[rows.length - nT + k - 1];
    r.y = Math.round(0.3 * k * 100) / 100;
    const zs = fz + 0.1 + (k - 1) * 0.45, ze = r.z + 0.6;
    b.box("wood", "#9a6838", b.cx, r.y - 0.3, (zs + ze) / 2, b.W, 0.3, ze - zs);
    b.m("carpet", "#5a1622").box(b.cx, r.y - 0.3, ze, b.W, 0.3, 0.02);
  }
  for (const r of rows) {
    for (let x = x0 + 2.4; x < x1 - 2.2; x += 0.6) {
      if (Math.abs(x) < 0.9) continue; // center aisle
      b.seat(x, r.z, 0, r.y, "#9b2335", "fabric", true, false);
    }
    // one collider per row half (seat height) so the rows are steppable
    b.collide(x0 + 2.1, -0.9, r.y, r.y + 0.45, r.z - 0.25, r.z + 0.25);
    b.collide(0.9, x1 - 2.1, r.y, r.y + 0.45, r.z - 0.25, r.z + 0.25);
    if (b.r() < 0.5) {
      const x = x0 + 2.4 + Math.floor(b.r() * ((b.W - 5) / 0.6)) * 0.6;
      if (Math.abs(x) >= 0.9) b.npc(x, r.z + 0.36, 0, "Concertgoer", true, r.y);
    }
  }
  // side walls: boxes / panels and sconces
  b.windows(fz + 3, sz - 1, x0, 2, 5, 4.5, 1.6, 5, 1);
  b.windows(fz + 3, sz - 1, x1, 3, 5, 4.5, 1.6, 5, 1);
  chand(0, (fz + sz) / 2, H - 2.5, 1.4);
  chand(-b.W / 4, (fz + sz) / 2 - 6, H - 2.5, 1);
  chand(b.W / 4, (fz + sz) / 2 - 6, H - 2.5, 1);
  for (let zz = fz + 3; zz < d - 2; zz += 6) {
    b.light(x0 + 0.6, zz, 3.5, 0.35, false, 3.5);
    b.light(x1 - 0.6, zz, 3.5, 0.35, false, 3.5);
    b.box("light", "#ffe2a0", x0 + 0.15, 3.3, zz, 0.2, 0.4, 0.3, false);
    b.box("light", "#ffe2a0", x1 - 0.15, 3.3, zz, 0.2, 0.4, 0.3, false);
  }
}

function gallery(b: Builder, name: string, pbl: boolean) {
  const { x0, x1, d, H } = b;
  b.shell(pbl ? "wood" : "marble", pbl ? "#d0a070" : "#f2eee6", "plaster", "#fbfbf8");
  b.lightGrid(6, 7, 0.4);
  b.entrance(name, pbl ? "Weatherhead School of Management · Frank Gehry" : "Free and open to all", "#ffffff", pbl ? "#2a2a2a" : "#1a1a1a");
  // art on the walls
  let cell = 4;
  const hang = (a0: number, a1: number, c: number, dir: 0 | 1 | 2 | 3) => {
    for (let a = a0 + 2.5; a < a1 - 1.5; a += 4.2) {
      const s = 1.6 + b.r() * 0.8;
      b.panel(cell, a, 1.5, c, s, s, dir, b.r() < 0.5 ? "#b8913a" : "#202020");
      cell = cell === 11 ? 4 : cell + 1;
      b.light(dir < 2 ? a : c + (dir === 2 ? 1.5 : -1.5), dir < 2 ? c + (dir === 0 ? 1.5 : -1.5) : a, 2.6, 0.35, false, 3.2);
    }
  };
  hang(1, d - 1, x0, 2);
  hang(1, d - 1, x1, 3);
  hang(x0 + 1, x1 - 1, d, 1);
  // free-standing walls with more art
  if (b.W > 22) {
    for (const x of [b.cx - b.W / 4, b.cx + b.W / 4]) {
      b.box("plaster", "#f4f4f0", x, 0, d * 0.6, 5, 3.6, 0.3);
      b.panel(cell, x, 1.3, d * 0.6 - 0.15, 2, 2, 1);
      cell = cell === 11 ? 4 : cell + 1;
      b.panel(cell, x, 1.3, d * 0.6 + 0.15, 2, 2, 0);
      cell = cell === 11 ? 4 : cell + 1;
    }
  }
  // sculptures on pedestals
  for (let i = 0; i < 5; i++) {
    const x = b.cx + (b.r() - 0.5) * (b.W - 8), z = 7 + b.r() * (d - 12);
    if (Math.abs(x) < 2) continue;
    b.box("plaster", "#ffffff", x, 0, z, 0.9, 1.0, 0.9);
    const col = ["#c9a227", "#3a3a3a", "#b04a2a", "#8aa0b0"][i % 4];
    b.m("metal", col).box(x, 1.0, z, 0.35, 0.9, 0.35, b.r());
    b.m("metal", col).box(x, 1.6, z, 0.6, 0.25, 0.2, b.r() * 3);
    b.light(x, z, 2, 0.3, false, 3);
  }
  // benches
  for (let z = 6; z < d - 4; z += 7) {
    b.box("wood", "#6b4a32", b.cx, 0, z, 3, 0.45, 0.7);
    for (const o of [-1, 0, 1]) b.stations.push({ kind: "sit", x: b.cx + o, z: z - 0.7, y: 0, r: 0.8, label: "Sit", yaw: FACE_YAW[1] });
  }
  if (pbl) {
    // Gehry steel ribbons sweeping under the skylight
    for (let i = 0; i < 9; i++) {
      const z = 3 + (i * (d - 6)) / 8;
      const g = b.m("metal", i % 2 ? "#d8dde2" : "#c4cad0");
      const m = new THREE.Matrix4().compose(new THREE.Vector3(b.cx + Math.sin(i * 0.9) * 3, H - 1.6 - Math.cos(i * 0.7) * 0.8, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 * Math.sin(i), 0.3 * i, 0.4 * Math.cos(i * 1.3))), new THREE.Vector3(b.W * 0.7, 0.08, 2.6));
      g.add(new THREE.BoxGeometry(1, 1, 1), m);
    }
    b.stations.push({ kind: "toast", x: 0, z: d / 2, y: 0, r: 3, label: "Look up", text: "Gehry's steel ribbons ripple overhead.", icon: "🏛️" });
    b.npc(x1 - 3, 5, 3, "Weatherhead student", false, 0, ["Case study due at 9. Again.", "Gehry designed this. The roof is wild.", "The atrium echoes. Whisper!"]);
  } else {
    b.stations.push({ kind: "use", x: 0, z: d * 0.45, y: 0, r: 4, label: "Take photo", place: "cma" });
    b.npc(x1 - 3, 5, 3, "Docent", false, 0, ["Admission is free. Always has been.", "The armor court is to your left.", "No flash photography, please!"]);
  }
}

function lecture(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.wain = { k: "wood", col: "#8a6a4a", h: 1.0 };
  b.shell("carpet", "#6a4a52", "plaster", "#ece6dc");
  b.lightGrid(4.5, 5, 0.45);
  // front: screen above the door, boards either side, lectern
  b.rectV("panel", "#ffffff", 0, 3.0, 0.03, 5.6, 3.15, 0, panelUV(2));
  b.box("metal", "#202020", 0, 2.92, 0.05, 5.8, 0.08, 0.1, false);
  b.rectV("panel", "#ffffff", 0, 0, 0.02, 2.6, 2.8, 0, panelUV(15));
  b.sign("EXIT", "", "#ffffff", "#2e7d32", 0, 2.82, 0.03, 0.9, 0);
  for (const s of [-1, 1]) b.panel(s < 0 ? 1 : 0, s * Math.min(6.5, b.W / 2 - 3), 1.0, 0, 4, 2.2, 0, "#7a5a3a");
  b.box("wood", "#6b4a32", 3.4, 0, 3.0, 0.9, 1.15, 0.7);
  b.box("metal", "#111", 3.4, 1.15, 3.0, 0.4, 0.02, 0.3, false);
  b.npc(3.4, 2.4, 0, "Professor", false, 0, ["...and that's why entropy always wins.", "Office hours are Tuesday at 4.", "This will be on the exam. Probably.", "Any questions? No? Great."]);
  b.sign(name, "Lecture hall", "#ffffff", "#0a304e", -Math.min(6.5, b.W / 2 - 3), 3.6, 0.03, 4, 0);
  b.m("carpet", "#4a4f57").box(0, 0, 1.0, 2.6, 0.015, 1.6);
  // tiers rising toward the back, seats face the front (-z)
  let y = 0;
  const nr = Math.max(1, Math.floor((d - 1 - 5.2) / 1.1) + 1);
  const rise = Math.min(0.3, Math.round(((H - 3.6) / nr) * 20) / 20);
  for (let z = 5.2, i = 0; z < d - 1; z += 1.1, i++) {
    y = Math.round(i * rise * 100) / 100;
    if (y > 0) {
      b.box("carpet", "#5a3e46", b.cx, 0, (z - 0.55 + d) / 2, b.W, y, d - (z - 0.55));
      b.m("wood", "#8a6a4a").box(b.cx, y - 0.02, z - 0.55, b.W, 0.02, 0.05);
    }
    // long desk in front of the seats
    b.box("wood", "#a07a52", -b.W / 4 - 0.6, y, z - 0.42, b.W / 2 - 3, 0.75, 0.32);
    b.box("wood", "#a07a52", b.W / 4 + 0.6, y, z - 0.42, b.W / 2 - 3, 0.75, 0.32);
    for (let x = x0 + 1.6; x < x1 - 1.5; x += 0.65) {
      if (Math.abs(x) < 1.2) continue;
      b.seat(x, z, 1, y, "#2b4a8b", "fabric", true, false);
    }
    b.collide(x0 + 1.3, -1.2, y, y + 0.45, z - 0.25, z + 0.25);
    b.collide(1.2, x1 - 1.3, y, y + 0.45, z - 0.25, z + 0.25);
    if (b.r() < 0.55) {
      const x = x0 + 1.6 + Math.floor(b.r() * ((b.W - 3.2) / 0.65)) * 0.65;
      if (Math.abs(x) >= 1.2) b.npc(x, z - 0.36, 1, student(b), true, y, ["Is this seat taken?", "Did you do the reading?", "I can't believe it's only week 3."]);
    }
  }
  b.windows(4, d - 1.5, x0, 2, 1.6 + y, Math.max(1.2, H - y - 2.4), 1.6, 3.5);
  b.windows(4, d - 1.5, x1, 3, 1.6 + y, Math.max(1.2, H - y - 2.4), 1.6, 3.5);
}

function chapel(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.shell("marble", "#d8cfc0", "plaster", "#e8dcc8", "ceiling", "#d8c6a8");
  b.entrance(name, "Place of worship · open to all", "#f2d488", "#3a2a18");
  b.windows(3, d - 3, x0, 2, 2.2, H - 4, 1.4, 3.4, 1);
  b.windows(3, d - 3, x1, 3, 2.2, H - 4, 1.4, 3.4, 1);
  b.rectV("window", "#ffffff", 0, 3, d - 0.02, 3.2, H - 4.5, 1, [0.502, 0, 1, 1]);
  // ribs
  for (let z = 2; z < d; z += 3.4) {
    b.box("wood", "#5a3a20", b.cx, H - 0.5, z, b.W, 0.5, 0.35, false);
    b.box("wood", "#5a3a20", x0 + 0.2, 0, z, 0.4, H, 0.4, false);
    b.box("wood", "#5a3a20", x1 - 0.2, 0, z, 0.4, H, 0.4, false);
    b.light(b.cx, z, 5, 0.3, false, H - 3);
    b.box("light", "#ffe2a0", b.cx, H - 3.4, z, 0.5, 0.6, 0.5, false);
    b.box("metal", "#2a2a2a", b.cx, H - 2.8, z, 0.03, 2.3, 0.03, false);
  }
  b.m("carpet", "#7a1f2f").box(0, 0, d / 2, 1.8, 0.015, d - 2);
  // pews facing the altar (+z)
  for (let z = 4; z < d - 6; z += 1.3)
    for (const s of [-1, 1]) {
      const len = b.W / 2 - 2.2, x = s * (1.3 + len / 2);
      b.box("wood", "#6b4528", x, 0, z, len, 0.45, 0.5);
      b.m("wood", "#5b3a20").box(x, 0.45, z - 0.25, len, 0.55, 0.08);
      for (let o = -len / 2 + 0.4; o < len / 2; o += 0.7) b.stations.push({ kind: "sit", x: x + o, z: z + 0.36, y: 0, r: 0.6, label: "Sit", yaw: Math.PI });
    }
  // altar
  b.box("marble", "#efe6d6", b.cx, 0, d - 3, b.W - 2, 0.45, 6);
  b.box("marble", "#ffffff", 0, 0.45, d - 3, 2.4, 1.0, 1);
  b.box("light", "#fff1c8", -1, 1.45, d - 3, 0.06, 0.4, 0.06, false);
  b.box("light", "#fff1c8", 1, 1.45, d - 3, 0.06, 0.4, 0.06, false);
  b.light(0, d - 3, 4, 0.5, false, 2);
  b.stations.push({ kind: "toast", x: 0, z: d - 7, y: 0, r: 2, label: "Reflect", text: "A quiet moment. The stained glass glows.", icon: "🕯️" });
}

function dining(b: Builder, name: string, leutner: boolean) {
  const { x0, x1, d } = b;
  b.wain = { k: "tile", col: "#7f9a8c", h: 1.2 };
  b.shell("tile", "#e8e2d8", "plaster", "#f2ede2");
  b.lightGrid(4, 5, 0.45);
  b.entrance(name, "Dining · All you care to eat", "#ffffff", "#2f6b3a");
  b.windows(2, d - 2, x0, 2, 0.9, 2.6, 2.2, 3.5);
  b.windows(2, d - 2, x1, 3, 0.9, 2.6, 2.2, 3.5);
  // serving line along the back
  const len = Math.min(b.W - 4, 18);
  b.box("metal", "#c8ccd2", b.cx, 0, d - 2.4, len, 0.95, 0.9);
  b.box("light", "#ffe0a8", b.cx, 0.95, d - 2.3, len - 1, 0.25, 0.6, false);
  b.box("metal", "#8a9098", b.cx, 1.5, d - 2.4, len, 0.05, 0.9, false);
  for (let i = 0; i < 3; i++) {
    const x = b.cx + (i - 1) * (len / 3);
    b.panel(12, x, 2.0, d, 1.8, 1.8, 1, "#111");
    b.npc(x, d - 1.4, 1, "Dining staff", false, 0, ["Stir fry station is open!", "Grab a tray, hon.", "Soup of the day: tomato basil."]);
  }
  b.sign(leutner ? "Leutner Stir Fry" : "Serving Line", "", "#ffffff", "#2f6b3a", b.cx, 3.3, d - 0.03, 5, 1);
  b.stations.push(
    leutner
      ? { kind: "use", x: b.cx, z: d - 3.6, y: 0, r: 2.5, label: "Eat lunch", place: "leutner" }
      : { kind: "toast", x: b.cx, z: d - 3.6, y: 0, r: 2.5, label: "Grab a plate", text: "Chicken tenders. A Case classic.", icon: "🍗" },
  );
  // long tables
  for (let z = 6; z < d - 5; z += 3.4)
    for (let x = x0 + 4; x < x1 - 3; x += 7) {
      if (Math.abs(x) < 2) continue;
      b.table(x, z, 4.2, 1.1, 0.75, "#c89a66", "wood");
      for (let o = -1.5; o <= 1.5; o += 1) {
        b.seat(x + o, z - 0.85, 0, 0, "#3d5a80", "plaster");
        b.seat(x + o, z + 0.85, 1, 0, "#3d5a80", "plaster");
      }
      if (b.r() < 0.4) b.npc(x - 0.5, z - 0.85 + 0.36, 0, student(b), true, 0, ["Leutner > Fribley. Fight me.", "Swipe or CaseCash?", "The waffle maker is back!"]);
    }
}

function maker(b: Builder, name: string, sears: boolean) {
  const { x0, x1, d } = b;
  b.shell("tile", "#b8bcc0", "plaster", "#e8ecef", "ceiling", "#dfe3e6");
  b.lightGrid(4, 5, 0.5);
  b.entrance(sears ? "think[box]" : name, sears ? "Sears think[box] · Invention center" : "Makerspace", "#ffffff", "#e06a20");
  // pegboards on the walls
  for (let z = 3; z < d - 2; z += 4) {
    b.panel(13, z, 1.2, x0, 3, 1.6, 2, "#555");
    b.panel(13, z, 1.2, x1, 3, 1.6, 3, "#555");
  }
  // workbenches and 3D printers
  for (let z = 5; z < d - 2; z += 3.6)
    for (let x = x0 + 3.5; x < x1 - 3; x += 5) {
      if (Math.abs(x) < 2) continue;
      b.table(x, z, 3, 1.2, 0.9, "#c89a66", "wood");
      if (b.r() < 0.6) {
        b.box("metal", "#2a2d31", x - 0.8, 0.9, z, 0.55, 0.6, 0.55, false);
        b.box("light", "#ffd080", x - 0.8, 1.0, z + 0.28, 0.4, 0.3, 0.01, false);
      }
      b.box("metal", "#d84a2a", x + 0.7, 0.9, z, 0.4, 0.25, 0.3, false);
      b.seat(x, z - 0.9, 0, 0, "#30343a", "metal");
    }
  b.panel(14, 4, 1.2, 0, 2.2, 1.6, 0, "#555");
  b.stations.push(
    sears
      ? { kind: "use", x: 0, z: d / 2, y: 0, r: 4, label: "Look around", place: "sears" }
      : { kind: "toast", x: 0, z: d / 2, y: 0, r: 4, label: "Tinker", text: "You soldered your first LED!", icon: "🔧" },
  );
  b.npc(x1 - 3, 4, 3, "Shop staff", false, 0, ["Safety glasses on!", "Laser cutter is booked until 5.", "Want to learn the 3D printers?"]);
}

function gym(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.shell("court", "#ffffff", "plaster", "#e2e4e8", "metal", "#b0b6bc");
  b.lightGrid(6, 8, 0.45);
  b.entrance(name, "Go Spartans!", "#f2c14e", "#0a304e");
  // court lines
  const cw = Math.min(b.W - 6, 28), cd = Math.min(d - 10, 15), cz = 4 + cd / 2 + 2;
  const line = (x: number, z: number, w: number, dd: number) => b.m("plaster", "#ffffff").box(x, 0, z, w, 0.012, dd);
  line(b.cx, cz - cd / 2, cw, 0.08);
  line(b.cx, cz + cd / 2, cw, 0.08);
  line(b.cx - cw / 2, cz, 0.08, cd);
  line(b.cx + cw / 2, cz, 0.08, cd);
  line(b.cx, cz, 0.08, cd);
  b.m("carpet", "#0a304e").box(b.cx, 0, cz, 3, 0.011, 3);
  // hoops at both ends
  for (const s of [-1, 1]) {
    const x = b.cx + s * (cw / 2 - 0.6);
    b.box("metal", "#ffffff", x, 2.9, cz, 0.06, 1.05, 1.8, false);
    b.box("metal", "#e06a20", x - s * 0.35, 3.05, cz, 0.45, 0.03, 0.45, false);
  }
  // bleachers along the back
  for (let i = 0; i < 5; i++) {
    const z = d - 0.45 - i * 0.9, y = (4 - i) * 0.4;
    if (i < 2) for (const x of [x0 + 2, x1 - 2]) b.rail(x, z - 0.45, x, z + 0.45, y + 0.4, "bars", "#2d3136", 0.9);
    b.box("wood", "#b08a5a", b.cx, 0, z, b.W - 4, y + 0.4, 0.9);
    for (let x = x0 + 3; x < x1 - 3; x += 1.5) b.stations.push({ kind: "sit", x, z: z - 0.55, y, r: 0.7, label: "Sit", yaw: 0 });
  }
  b.sign("SPARTANS", "", "#f2c14e", "#0a304e", b.cx, H - 3, d - 0.03, 8, 1);
  b.stations.push({ kind: "toast", x: b.cx, z: cz, y: 0, r: 2, label: "Shoot hoops", text: "Swish! Nothing but net.", icon: "🏀" });
  b.npc(x0 + 3, cz, 2, "Coach", false, 0, ["Hustle! Two more laps!", "Intramurals sign-up is open.", "Hydrate, people!"]);
}

/** Generic academic building: lobby, then a corridor with classrooms, labs, offices and a lounge. */
type Mode = "academic" | "office" | "clinic" | "music";
const MODE: Record<Mode, { sign: string; kinds: string[]; lines: string[]; who: string }> = {
  academic: { sign: "Classrooms · Labs", kinds: ["classroom", "lab", "lounge", "office", "classroom", "lab"], who: "", lines: ["Do you know where room 201 is?", "This building has the best vending machine.", "My lab is down the hall."] },
  office: { sign: "Offices · Meeting rooms", kinds: ["office", "meeting", "office", "office", "lounge"], who: "Staff", lines: ["Are you here for the ten o'clock?", "The printer is jammed again.", "Sign in at the front desk, please."] },
  clinic: { sign: "Exam rooms", kinds: ["exam", "exam", "office", "exam", "lounge"], who: "Nurse", lines: ["Have a seat, they'll call your name.", "Fill in both sides of the form.", "Masks are by the door."] },
  music: { sign: "Rehearsal hall · Practice rooms", kinds: ["rehearsal", "practice", "practice", "office", "practice"], who: "", lines: ["Practice rooms are first come, first served.", "Wind ensemble is in the big hall at four.", "Someone left a trombone in room 3 again."] },
};

function academic(b: Builder, name: string, mode: Mode = "academic") {
  const { x0, x1, d } = b;
  const M = MODE[mode];
  const lob = Math.min(6.5, d * 0.45);
  const clinic = mode === "clinic";
  b.wain = clinic ? null : { k: "wood", col: mode === "office" ? "#5d5f63" : "#7a5c40", h: 1.05 };
  if (mode !== "office") b.wallK = "block"; // teaching and clinic corridors: painted block; offices are drywall
  b.shell("tile", clinic ? "#dcdcd4" : "#cfc6b8", b.wallK, clinic ? "#eef0ee" : mode === "office" ? "#e6e4df" : "#e9e2d4");
  if (!clinic) b.rectH("carpet", mode === "office" ? "#4e555e" : "#7a6a5a", x0, lob, x1, d, 0.004);
  b.lightGrid(4, 4.5, 0.45);
  b.entrance(name, mode === "academic" ? "Case Western Reserve University" : "", "#ffffff", clinic ? "#1d5f7a" : "#0a304e", lob * 0.55);
  b.panel(14, Math.max(x0 + 2, -5), 1.1, 0, 2, 1.5, 0, "#555");
  b.plant(x0 + 1, 1, 1);
  b.plant(x1 - 1, 1, 1);
  b.bins(x0 + 2.4, 0.4, 0, 0);
  if (mode === "academic" || mode === "music") b.sofa(x1 - 2.5, lob / 2 + 0.6, 3, 3, "#2b4a8b");
  else {
    // a front desk and a row of waiting chairs
    b.box("wood", clinic ? "#e8e6e0" : "#6b5440", x1 - 2.2, 0, lob / 2, 0.7, 1.08, 2.6);
    b.m("marble", "#f2f0ec").box(x1 - 2.25, 1.08, lob / 2, 0.85, 0.04, 2.7);
    b.panel(3, lob / 2, 1.35, x1 - 1.6, 0.5, 0.32, 3, "#18191b");
    b.npc(x1 - 1.3, lob / 2, 3, M.who, false, 0, M.lines);
    if (lob > 5.5) for (let i = 0; i < 4; i++) if (-2 - i * 0.62 > x0 + 0.8) b.chair(-2 - i * 0.62, lob - 0.75, 1, clinic ? "#3f7f8a" : "#2f3a4a");
  }
  b.windows(1, lob, x0, 2, 1, 2, 1.6, 3);
  if (mode === "academic" || mode === "music") b.npc(x1 - 2.5 - 0.6, lob / 2 + 0.2, 3, student(b), true, 0, M.lines);
  if (d - lob < 5) return;
  // corridor down the middle (or along one side when narrow)
  const narrow = b.W < 13;
  let ca = narrow ? x0 : -1.4, cb = narrow ? x0 + 2.6 : 1.4;
  if (ca - x0 < 4) ca = x0; // too thin for a room: the corridor has it
  if (x1 - cb < 4) cb = x1;
  const rooms: [number, number][] = [];
  if (ca > x0) rooms.push([x0, ca]);
  if (cb < x1) rooms.push([cb, x1]);
  b.partX(lob, x0, x1, [[(ca + cb) / 2, cb - ca]]);
  // lobby face of that partition: wayfinding sign, a TV with a bench, a notice board
  const fz = lob - 0.12;
  b.sign(M.sign, "", "#ffffff", clinic ? "#1d5f7a" : "#0a304e", (ca + cb) / 2, 2.6, fz, Math.min(3.2, cb - ca + 0.6), 1);
  if (x1 - cb > 3) {
    const mR = (cb + x1) / 2;
    b.panel(3, mR, 1.35, fz, 1.8, 1.05, 1, "#222");
    if (lob >= 6.4) b.box("furn", "#5a4636", mR, 0, lob - 0.75, 1.8, 0.45, 0.5); // clear of the sofa
  }
  if (ca - x0 > 3) b.panel(14, (x0 + ca) / 2, 1.1, fz, 2, 1.4, 1, "#555");
  // big generic buildings get a lecture room at the back
  let back = d;
  if (mode === "academic" && b.W >= 24 && d - lob >= 22) {
    back = d - 11;
    b.partX(back, x0, x1, [[(ca + cb) / 2, 2]]);
    b.sign("Lecture Hall", "", "#ffffff", "#0a304e", (ca + cb) / 2, 2.6, back - 0.12, 2.6, 1);
    for (let z = back + 2.5, i = 0; z < d - 1; z += 1.1, i++) {
      const y = Math.round(i * 0.2 * 100) / 100;
      if (y > 0) b.box("carpet", "#5a3e46", b.cx, 0, (z - 0.55 + d) / 2, b.W, y, d - (z - 0.55));
      for (let x = x0 + 1.5; x < x1 - 1.4; x += 0.65) if (Math.abs(x - (ca + cb) / 2) > 1) b.seat(x, z, 1, y, "#2b4a8b", "fabric", true, false);
      b.collide(x0 + 1.2, x1 - 1.2, y, y + 0.45, z - 0.25, z + 0.25);
      b.box("wood", "#a07a52", b.cx, y, z - 0.42, b.W - 3, 0.75, 0.3, false);
    }
    b.rectV("panel", "#ffffff", (ca + cb) / 2 + (x1 > -x0 ? 3.9 : -3.9), 1.0, back + 0.13, 4.6, 2.6, 0, panelUV(2)); // beside the way in
  }
  const kinds = M.kinds;
  let ki = Math.floor(b.r() * 3);
  let num = 101 + Math.floor(b.r() * 3) * 100;
  for (const [ra, rb] of rooms) {
    const side = rb <= ca ? -1 : 1; // the room is right (-1) or left of the corridor
    const wallX = side < 0 ? rb : ra;
    const len = back - lob;
    const n = Math.max(1, Math.round(len / 7));
    const doors: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const z0 = lob + (i * len) / n, z1 = lob + ((i + 1) * len) / n;
      doors.push([z0 + 1.6, 1.3]);
      if (i > 0) b.partX(z0, ra, rb, []);
      const kind = kinds[ki++ % kinds.length];
      const mx = (ra + rb) / 2, mz = (z0 + z1) / 2, w = rb - ra - 1, dd = z1 - z0 - 1;
      if (b.signs.length < 14) b.sign(`${num}`, "", "#ffffff", "#30343a", z0 + 1.6, 2.5, wallX - side * 0.12, 0.6, side < 0 ? 2 : 3);
      num++;
      b.light(mx, mz, 4, 0.2, false);
      // every room: a bin inside the door; the room face of the corridor wall is at wallX + side * 0.1
      const inX = wallX + side * 0.1, inDir = side < 0 ? 3 : 2, rc = b.rc;
      b.cyl("metal", rc() < 0.5 ? "#3a3d42" : "#1f6fb5", wallX + side * 0.4, 0, z0 + 0.45, 0.16, 0.45, 0.18, 10, false);
      if (kind === "classroom") {
        // a clock facing the board, a projector, the teacher's desk, a cork board by the door
        b.art(14, mz, 2.15, inX, 0.42, 0.42, inDir);
        b.m("metal", "#3a3d42").box(mx, b.H - 0.25, mz, 0.04, 0.25, 0.04);
        b.m("metal", "#d9dcdf").box(mx, b.H - 0.42, mz, 0.38, 0.17, 0.34);
        b.table((side < 0 ? ra : rb) - side * 1.15, mz + Math.min(1.7, dd / 2 - 0.8), 0.7, 1.4, 0.76, "#8a6040", "wood");
        if (w > 3) b.panel(14, mx, 1.15, z0 + 0.1, Math.min(2.2, w - 1.4), 1.1, 0, "#6b4a2c");
        const far = side < 0 ? ra : rb;
        b.panel(b.r() < 0.5 ? 0 : 1, mz, 0.9, far, Math.min(3.5, dd - 1), 1.6, side < 0 ? 2 : 3, "#9aa");
        for (let zz = z0 + 1.5; zz < z1 - 1; zz += 1.4)
          for (let xx = mx - w / 2 + 1.2; xx < mx + w / 2 - 1.5; xx += 1.5) {
            if (Math.abs(xx - far) < 2) continue;
            b.table(xx, zz, 0.9, 0.6, 0.72, "#c8b8a0", "furn");
            b.seat(xx - side * 0.6, zz, side < 0 ? 3 : 2, 0, "#3d5a80", "plaster");
          }
      } else if (kind === "lab") {
        // sheet vinyl instead of carpet, a fume hood on the outer wall, a safety poster
        b.rectH("tile", "#d9d6cc", ra, z0 + 0.05, rb, z1 - 0.05, 0.007);
        const far = side < 0 ? ra : rb;
        if (dd > 3.5) {
          b.box("metal", "#dfe2e4", far - side * 0.45, 0, z1 - 1.35, 0.9, 2.3, 1.5);
          b.m("furn", "#2a2d31").box(far - side * 0.91, 0.95, z1 - 1.35, 0.02, 0.95, 1.2);
        }
        b.art(6, mx, 1.25, z1 - 0.1, 0.9, 1.2, 1);
        for (let zz = z0 + 1.8; zz < z1 - 1; zz += 2.4) {
          b.box("furn", "#30343a", mx, 0, zz, Math.max(1, w - 2), 0.92, 1);
          b.box("tile", "#ffffff", mx - w / 4, 0.92, zz, 0.2, 0.3, 0.2, false);
          b.box("light", "#a8e6ff", mx + w / 5, 0.92, zz, 0.12, 0.22, 0.12, false);
        }
        b.panel(13, mz, 1.2, side < 0 ? ra : rb, 2, 1.4, side < 0 ? 2 : 3, "#555");
      } else if (kind === "lounge") {
        b.sofa(mx, z1 - 1.1, Math.min(3.5, w - 1), 1, "#7a2c4a");
        b.table(mx, mz, 1.4, 0.8, 0.4, "#5a3d28", "wood");
        b.plant(side < 0 ? ra + 0.8 : rb - 0.8, z0 + 1, 1);
        b.rectH("fabric", ["#5f7f6b", "#b4675c", "#3f4a5c"][Math.floor(rc() * 3)], mx - 1.6, mz - 1.3, mx + 1.6, z1 - 0.6, 0.012);
        vending(b, (side < 0 ? ra : rb) - side * 0.43, mz, side < 0 ? 2 : 3, ["#1f2a44", "#7a1f24", "#202224"][Math.floor(rc() * 3)]);
        for (const zz of [z0 + 2.6, z1 - 2.2]) if (zz > z0 + 1.6 && zz < z1 - 1.6) b.art([6, 11, 4, 12][Math.floor(rc() * 4)], zz, 1.3, inX, 0.6, 0.85, inDir);
      } else if (kind === "meeting") {
        // a long table, a screen at the end, a whiteboard on the side
        const L = Math.min(dd - 2, 4.2);
        b.table(mx, mz, Math.min(1.2, w - 2), L, 0.75, "#6e5038", "wood");
        for (let t = -L / 2 + 0.45; t < L / 2 - 0.3; t += 0.75) for (const s of [-1, 1]) b.chair(mx + s * (Math.min(1.2, w - 2) / 2 + 0.35), mz + t, s < 0 ? 2 : 3, "#2f3236");
        b.panel(3, mx, 1.2, z1 - 0.1, Math.min(2, w - 1), 1.15, 1, "#111");
        b.panel(0, mz, 0.95, side < 0 ? ra : rb, Math.min(2.4, dd - 1.5), 1.2, side < 0 ? 2 : 3, "#9aa");
      } else if (kind === "exam") {
        // padded table with its paper roll, a sink counter, a stool, a chair for whoever came along
        b.rectH("tile", "#e2e4e0", ra, z0 + 0.05, rb, z1 - 0.05, 0.007);
        const far = side < 0 ? ra : rb;
        b.box("furn", "#cfd2d4", far - side * 0.9, 0, mz + 0.4, 0.7, 0.55, 1.8);
        b.m("fabric", "#3c6f86").box(far - side * 0.9, 0.55, mz + 0.4, 0.68, 0.12, 1.78);
        b.m("plaster", "#f6f6f2").box(far - side * 0.9, 0.675, mz + 0.4, 0.5, 0.01, 1.78);
        b.box("furn", "#d8d2c4", mx, 0, z1 - 0.85, Math.min(2.4, w - 1), 0.9, 0.6);
        b.m("marble", "#f0eee8").box(mx, 0.9, z1 - 0.85, Math.min(2.5, w - 0.9), 0.04, 0.66);
        b.cyl("metal", "#b8bdc2", mx + 0.3, 0.9, z1 - 0.8, 0.18, 0.05, 0.16, 12, false);
        b.m("furn", "#d8d2c4").box(mx, 1.5, z1 - 0.72, Math.min(2.4, w - 1), 0.7, 0.35);
        b.cyl("metal", "#4a4e54", mx - 0.6, 0, mz - 0.6, 0.22, 0.55, 0.2, 10);
        b.chair(wallX + side * 0.6, z1 - 1.8, side < 0 ? 3 : 2, "#3f7f8a");
        b.art(6, mz - 1.2, 1.3, far - side * 0.1, 0.7, 0.95, side < 0 ? 2 : 3);
        b.lights.push({ x: mx, z: mz, y: b.H - 0.2, r: 3.2, k: 0.1 });
      } else if (kind === "rehearsal" || kind === "practice") {
        // fabric panels on the walls; a piano; chairs and stands that face the far wall
        const far = side < 0 ? ra : rb;
        b.rectH("wood", "#b98a5a", ra, z0 + 0.05, rb, z1 - 0.05, 0.007);
        for (const zz of [z0 + 1.8, z1 - 1.8]) b.rectV("fabric", ["#5a3a3a", "#3a4a5a", "#4a4a3a"][Math.floor(rc() * 3)], zz, 1.0, far - side * 0.1, 1.2, 1.8, side < 0 ? 2 : 3);
        const piano = (px: number, pz: number, face: 2 | 3) => {
          b.box("furn", "#141414", px, 0, pz, 0.62, 1.3, 1.5);
          b.m("plaster", "#f4f2ea").box(px + (face === 2 ? 0.36 : -0.36), 0.72, pz, 0.12, 0.03, 1.3);
          b.m("furn", "#141414").box(px + (face === 2 ? 0.36 : -0.36), 0.0, pz, 0.12, 0.72, 0.08);
          b.box("furn", "#1c1c1c", px + (face === 2 ? 0.95 : -0.95), 0, pz, 0.38, 0.5, 0.8);
        };
        const stand = (sx: number, sz: number) => {
          b.cyl("metal", "#1c1d1f", sx, 0, sz, 0.012, 1.05, 0.012, 5, false);
          b.m("metal", "#1c1d1f").box(sx, 1.05, sz, 0.36, 0.26, 0.36, 0, false);
        };
        if (kind === "practice") {
          piano(far - side * 0.35, mz, side < 0 ? 2 : 3);
          stand(mx, mz + 1);
          b.chair(mx, mz + 1.6, 1, "#2a2a2a");
        } else {
          piano(far - side * 0.35, z1 - 1.4, side < 0 ? 2 : 3);
          b.box("wood", "#5a3e2a", far - side * 1.4, 0, mz, 0.9, 0.2, 0.9);
          stand(far - side * 1.4, mz);
          for (let r = 0; r < 3; r++) for (let t = -1; t <= 1; t += 0.5) {
            const rr = 2.2 + r * 1.2, a = t * 0.7, cx = far - side * 1.4 - side * Math.cos(a) * rr, cz = mz + Math.sin(a) * rr;
            if (Math.abs(cx - wallX) < 0.7 || cz < z0 + 0.6 || cz > z1 - 0.6) continue;
            b.chair(cx, cz, side < 0 ? 3 : 2, "#232427");
            stand(cx + side * 0.55, cz);
          }
        }
      } else {
        b.table(mx, mz, 1.6, 0.8, 0.75, "#8a6040", "wood");
        b.seat(mx, mz + 0.8, 1, 0, "#202020", "fabric");
        monitor(b, mx - 0.25, 0.75, mz - 0.12, 0, 0.52, 13);
        b.shelfZ(side < 0 ? ra + 0.35 : rb - 0.35, mz, Math.min(3, dd), 2, side < 0 ? 2 : 3);
        // diplomas by the door, a filing cabinet, a desk lamp
        for (const o of [-0.35, 0.35]) b.panel(4 + Math.floor(rc() * 8), mx + o, 1.45, z0 + 0.1, 0.45, 0.36, 0, "#3a2f26");
        b.box("metal", "#8a9096", wallX + side * 0.45, 0, z1 - 0.7, 0.5, 1.3, 0.6);
        b.cyl("light", "#fbe9c6", mx + 0.55, 0.75, mz - 0.2, 0.1, 0.12, 0.06, 8, false);
        b.lights.push({ x: mx + 0.5, z: mz, y: 1.1, r: 1.6, k: 0.12 });
        if (b.r() < 0.6) b.npc(mx, mz + 0.8 - 0.36, 1, "Professor", true, 0, ["My door is always open. Except now.", "Have you considered grad school?", "Read chapter 4 for Thursday."]);
      }
    }
    b.partZ(wallX, lob, back, doors);
    b.dressWall(lob, back, wallX - side * 0.1, side < 0 ? 2 : 3, doors);
  }
  if (back === d) b.corridorEnd((ca + cb) / 2, d, 1, cb - ca);
  b.wearPath(ca + 0.1, lob + 0.2, cb - 0.1, back);
  if (cb - ca <= 3.2) b.fireDoors((ca + cb) / 2, lob + 0.1, cb - ca - 0.2, 1, 0.75);
  for (const [x, dir] of [[ca, 2], [cb, 3]] as const) if (x === (dir === 2 ? x0 : x1)) b.late.push(() => { if (!b.doorNear((lob + back) / 2, x, dir, (back - lob) / 2)) b.windows(lob + 1, back - 1, x, dir, 1, 1.9, 1.4, 4.5); });
}

/** Build the interior of building b (rect from fitRect) in its local frame. */
export function buildInterior(b: Building, theme: Theme, rect: { x0: number; x1: number; d: number }, outDoors: OutDoor[] = [], glaze?: Glaze): Interior {
  const plan = planFor(b);
  const H = plan?.H ?? SPEC[theme].H;
  const B = new Builder(rect.x0, rect.x1, rect.d, H, hashStr(b.id));
  B.glassOf = glaze?.spec ?? roomGlass(glassSpecFor(b), 0); // its glass, as the outside shows it (data/glass-specs.ts)
  if (glaze) B.glaze(glaze, outDoors); // the building's own windows, where they are outside (glass-openings.ts)
  // lamp colour: warm where people live, eat and listen, cool tubes where they work and get treated
  B.tone = TONES[({ dorm: "warm", home: "warm", dining: "warm", shop: "warm", student: "warm", chapel: "warm", concert: "warm", library: "neutral", gallery: "neutral", lecture: "neutral", music: "neutral" } as Partial<Record<Theme, "warm" | "neutral">>)[theme] ?? "cool"];
  const name = b.name ?? ({ dorm: "Residence Hall", library: "Library", home: "A house", garage: "Garage", shop: "Shop", office: "Offices", clinic: "Clinic" } as Partial<Record<Theme, string>>)[theme] ?? "Campus Building";
  if (plan) {
    B.trueColor = true;
    plan.build(B, name, b);
  }
  else switch (theme) {
    case "library": library(B, name, b.landmark === "ksl"); break;
    case "student": studentCenter(B, name); break;
    case "concert": concert(B, name); break;
    case "gallery": gallery(B, name, b.landmark === "pbl"); break;
    case "lecture": lecture(B, name); break;
    case "chapel": chapel(B, name); break;
    case "dining": dining(B, name, b.landmark === "leutner" || /leutner/i.test(name)); break;
    case "maker": maker(B, name, b.landmark === "sears" || /think|sears/i.test(name)); break;
    case "gym": gym(B, name); break;
    case "dorm": house(B, name, b.kind === "brick" || b.kind === "dorm"); break;
    case "office": academic(B, name, "office"); break;
    case "clinic": academic(B, name, "clinic"); break;
    case "music": academic(B, name, "music"); break;
    case "shop": shop(B, name); break;
    case "home": home(B, name); break;
    case "garage": garage(B, name, b.kind !== "house" && (/plant|service|company/i.test(name) || areaOf(b) > 200)); break;
    default:
      // room enough for a corridor with real classrooms either side: usually that, dressed by the building
      if (rect.x0 <= -9 && rect.x1 >= 9 && rect.d >= 19 && hashStr(b.id) % 4) {
        B.trueColor = true;
        anyHall(hashStr(b.id), "").build(B, name, b);
      } else academic(B, name);
  }
  B.otherExits(outDoors);
  B.finishWalls();
  const group = B.finish();
  const SUB: Record<Theme, string> = {
    library: "Library", student: "Student center", concert: "Concert hall", gallery: "Gallery", lecture: "Lecture hall", chapel: "Chapel",
    dining: "Dining hall", maker: "Makerspace", gym: "Gym", dorm: "Residence hall", academic: "Inside",
    office: "Offices", clinic: "Clinic", music: "Music building", shop: "Shop", home: "House", garage: "Garage",
  };
  return {
    group,
    marks: B.marks,
    own: !!plan,
    boxes: B.boxes,
    water: B.water,
    below: B.below || undefined,
    stations: B.stations,
    npcs: B.npcs,
    exits: B.exits,
    x0: rect.x0,
    x1: rect.x1,
    d: rect.d,
    H,
    theme,
    title: plan?.title ?? name,
    sub: plan?.sub ?? SUB[theme],
    glass: B.glass,
    glassSpec: B.glassOf(0),
    glassLog: B.glassLog,
    rule: B.rule,
    bits: B.bits,
    dispose() {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        if (m.userData.ownMat) {
          const mat = m.material as THREE.MeshBasicMaterial;
          mat.map?.dispose();
          mat.dispose();
        }
      });
    },
  };
}
