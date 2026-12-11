// Classroom buildings: a lobby, a corridor and four real kinds of room, dressed per building, plus the halls that are
// one of a kind (Clark's Gothic room, the Hovorka Atrium, Adelbert Hall, the CMA atrium).
// References: UTech's classroom photos (case.edu/utech, "list of classrooms") and the 2026 campus tour. What is guessed
// is listed in memory/cwru-interiors.md. Remember: coming in, right is -x.
import type { IMat } from "../interiors-tex";
import type { Builder } from "./kit";
import { student } from "./kit";
import { sky } from "./life";
import type { Plan } from "./plans";

export type RoomKind = "tablet" | "chalk" | "seminar" | "chem" | "scopes" | "cad" | "tiered" | "lounge" | "office";
export interface Look {
  hall: [IMat, string]; // corridor floor
  floor: [IMat, string]; // room floor
  wall: string;
  wain?: { k: IMat; col: string; h: number };
  trim: string; // door and window frames
  chair: string;
  accent: string;
  ceil?: [IMat, string];
}

// The three eras of classroom building on campus.
export const OLD: Look = { hall: ["terrazzo", "#d6cbb6"], floor: ["tile", "#efe6d2"], wall: "#f1e8d4", wain: { k: "wood", col: "#6b4327", h: 1.05 }, trim: "#3c2617", chair: "#24335c", accent: "#7a2531" };
export const MID: Look = { hall: ["terrazzo", "#c9c5bb"], floor: ["stripe", "#b4afa8"], wall: "#f0ebdf", wain: { k: "tile", col: "#c8b48e", h: 1.25 }, trim: "#4d4640", chair: "#24335c", accent: "#0a304e" };
export const NEW: Look = { hall: ["concrete", "#cfcdc7"], floor: ["stripe", "#a9adb2"], wall: "#f6f5f2", trim: "#8f969c", chair: "#2f5f9e", accent: "#2c62b0" };

function fill(b: Builder, kind: RoomKind, xa: number, xb: number, za: number, zb: number, k: Look, left: boolean) {
  const cx = (xa + xb) / 2, w = xb - xa, zf = zb >= b.d - 0.01 ? zb : zb - 0.11;
  const inner = left ? xa : xb, outer = left ? xb : xa, s = left ? 1 : -1; // s points away from the corridor
  b.rectH(k.floor[0], k.floor[1], xa, za, xb, zb, 0.006);
  const board = (cell: number, bw = Math.min(5, w - 2.4)) => b.panel(cell, cx, 0.9, zf, bw, 1.4, 1, k.trim);
  const teacher = () => {
    b.table(cx - s * 2.2, zb - 1.5, 1.5, 0.7, 0.75, "#b98650", "wood");
    b.m("plaster", "#22262b").box(cx - s * 2.2, 0.75, zb - 1.5, 0.5, 0.34, 0.06);
  };
  if (kind === "tablet" || kind === "chalk") {
    board(kind === "chalk" ? 1 : 0);
    b.art(13, cx + w * 0.22, 1.2, zf - 0.06, 2.4, 1.5, 1, "#d9dcdf");
    teacher();
    for (let z = zb - 3.3; z > za + 0.9; z -= 1.15)
      for (let i = 0, x = inner + s * 1.6; s * (outer - x) > 0.7; x += s * 0.86, i++) {
        if (Math.abs(x - cx) < 0.5) continue;
        b.chair(x, z, 0, k.chair, 0, i % 2 === 0, "#9aa0a6", false);
        b.m("furn", "#d8b47e").box(x - 0.2, 0.68, z + 0.22, 0.32, 0.03, 0.5); // the writing tablet
        b.m("metal", "#9aa0a6").box(x - 0.24, 0.42, z + 0.1, 0.03, 0.27, 0.03);
      }
    for (let z = zb - 3.3; z > za + 0.9; z -= 1.15) {
      const p = inner + s * 1.3, q = cx - s * 0.5, r = cx + s * 0.5, t = outer - s * 0.5;
      b.collide(p, q, 0, 0.46, z - 0.24, z + 0.24);
      b.collide(r, t, 0, 0.46, z - 0.24, z + 0.24);
    }
    b.npc(cx - s * 2.2, zb - 0.8, 1, "Professor", false, 0, ["Read chapter four for Thursday.", "Yes, this will be on the exam.", "Anyone? Anyone?"]);
    const st = b.stations[b.stations.length - 4];
    if (st?.kind === "sit") b.npc(st.x, st.z - 0.3, 0, student(b), true, 0, ["Is this the right room?", "Save me a seat next week."]);
  } else if (kind === "seminar") {
    board(1, 3.2);
    const L = Math.min(5, zb - za - 3.4);
    b.table(cx, (za + zb) / 2, 1.5, L, 0.75, "#6b4327", "wood");
    for (let z = (za + zb) / 2 - L / 2 + 0.6; z < (za + zb) / 2 + L / 2; z += 1) {
      b.chair(cx - 1.15, z, 2, "#5a2f22");
      b.chair(cx + 1.15, z, 3, "#5a2f22");
    }
    b.shelfZ(outer - s * 0.35, (za + zb) / 2, Math.min(4, zb - za - 2), 2.2, left ? 3 : 2);
    b.npc(cx + 1.15, (za + zb) / 2, 3, student(b), true, 0, ["Nobody did the reading.", "It's only me and the professor some days."]);
  } else if (kind === "chem") {
    b.panel(0, cx, 1.2, zf, 2.6, 1.2, 1, k.trim);
    for (let z = za + 2.6; z < zb - 1.4; z += 2.5) {
      b.box("plaster", "#d8dbdd", cx + s * 0.6, 0, z, w - 3.6, 0.86, 1.1);
      b.box("furn", "#1f2226", cx + s * 0.6, 0.86, z, w - 3.4, 0.06, 1.25, false);
      for (let x = cx - w / 2 + 2.6; x < cx + w / 2 - 1.4; x += 1.3) {
        b.cyl("glass", "#bfe2ea", x, 0.92, z, 0.11, 0.24, 0.04, 8, false);
        b.cyl("plaster", b.r() < 0.5 ? "#4fb3c9" : "#e0762b", x, 0.92, z, 0.1, 0.08, 0.1, 8, false);
        b.m("metal", "#8f959b").box(x + 0.4, 0.92, z, 0.03, 0.5, 0.03);
      }
    }
    // fume hoods along the outside wall
    for (let z = za + 1.6; z < zb - 1.4; z += 2.2) {
      b.box("plaster", "#eef0f1", outer - s * 0.5, 0, z, 0.9, 2.5, 1.8);
      b.rectV("glass", "#9fc0cc", z, 1, outer - s * 0.97, 1.5, 0.9, left ? 3 : 2);
      b.m("light", "#e9f6ff").box(outer - s * 0.6, 1.9, z, 0.6, 0.05, 1.4);
    }
    b.npc(cx, za + 1.6, 0, "Lab TA", false, 0, ["Goggles on. No, over your eyes.", "Titrate slowly. Slowly!", "Lab reports are due Friday."]);
  } else if (kind === "scopes") {
    for (let z = za + 2.6; z < zb - 1; z += 2.4) {
      b.box("wood", "#c99a62", cx + s * 0.5, 0.82, z, w - 3, 0.06, 0.9, false);
      b.collide(cx + s * 0.5 - (w - 3) / 2, cx + s * 0.5 + (w - 3) / 2, 0, 0.9, z - 0.45, z + 0.45);
      b.m("metal", "#4a4f55").box(cx + s * 0.5, 0, z + 0.3, w - 3.2, 0.82, 0.05);
      b.m("wood", "#c99a62").box(cx + s * 0.5, 1.28, z + 0.25, w - 3, 0.05, 0.4);
      for (let x = cx + s * 0.5 - w / 2 + 2.1; x < cx + s * 0.5 + w / 2 - 1.6; x += 1.5) {
        b.m("metal", "#d4d8dc").box(x, 1.33, z + 0.25, 0.5, 0.34, 0.34);
        b.rectV("art", "#ffffff", x, 1.35, z + 0.07, 0.46, 0.3, 1, [0.004, 0.254, 0.246, 0.496]);
        b.m("metal", "#2b2e33").box(x + 0.55, 0.88, z + 0.1, 0.36, 0.18, 0.3);
        b.m("metal", "#2b2e33").box(x, 1.28, z + 0.25, 0.04, 0.05, 0.3);
        b.chair(x, z - 0.8, 0, "#d2542c");
      }
    }
    b.panel(0, cx, 1.2, zf, 2.6, 1.2, 1, k.trim);
  } else if (kind === "cad") {
    b.art(13, cx, 1.2, zf, 2.8, 1.7, 1, "#d9dcdf");
    for (let z = za + 2.4; z < zb - 2; z += 2) {
      b.table(cx + s * 0.6, z, w - 3.4, 0.8, 0.74, "#e9e6df", "plaster");
      for (let x = cx + s * 0.6 - w / 2 + 2.4; x < cx + s * 0.6 + w / 2 - 1.8; x += 1.3) {
        b.m("plaster", "#22262b").box(x, 0.84, z + 0.18, 0.66, 0.42, 0.04);
        b.art(7, x, 0.87, z + 0.2, 0.6, 0.36, 1);
        b.m("plaster", "#22262b").box(x, 0.74, z + 0.18, 0.06, 0.12, 0.06);
        b.m("plaster", "#22262b").box(x, 0.74, z - 0.12, 0.4, 0.02, 0.14);
        b.chair(x, z - 0.75, 0, "#2b2e33");
      }
    }
    b.npc(cx, za + 1.2, 0, student(b), false, 0, ["SolidWorks crashed. Again.", "It compiles on my machine.", "I've been here since yesterday."]);
  } else if (kind === "tiered") {
    // U-shaped white desks stepping up away from the board, with a flat lane along the corridor
    board(0);
    b.art(13, cx, 1.3, zf - 0.06, 3, 1.8, 1, "#d9dcdf");
    const a0 = inner + s * 1.5;
    for (let i = 0; i < 4; i++) {
      const z1 = zb - 3.2 - i * 1.5, y = i * 0.3;
      if (z1 - 1.4 < za) break;
      const m = (a0 + outer) / 2, ww = Math.abs(outer - a0);
      if (y > 0) b.box(k.floor[0], k.floor[1], m, 0, (za + z1) / 2, ww, y, z1 - za);
      b.box("plaster", "#f4f3ef", m, y, z1 - 0.3, ww - 2.2, 0.74, 0.08);
      b.box("plaster", "#f4f3ef", m, y + 0.74, z1 - 0.45, ww - 2.2, 0.05, 0.6, false);
      for (let x = Math.min(a0, outer) + 1.6; x < Math.max(a0, outer) - 1.4; x += 0.95) b.chair(x, z1 - 1.0, 0, "#5a3d28", y);
    }
    b.npc(cx, zb - 1.4, 1, "Professor", false, 0, ["Form groups of four.", "Let's look at the next slide."]);
  } else if (kind === "lounge") {
    b.rectH("carpet", k.accent, cx - 3, za + 2, cx + 3, zb - 1.4, 0.012);
    b.sofa(cx, zb - 1.2, 4, 1, k.accent);
    b.sofa(outer - s * 0.8, (za + zb) / 2, 3, left ? 3 : 2, k.accent);
    b.easy(cx - s * 2, za + 2.2, 0, "#c8742f");
    b.rtable(cx, (za + zb) / 2, 0.7, 0.42, "#c99a62");
    b.cafe(inner + s * 2, zb - 2, k.chair, "#f2f0ea", 4);
    b.art(6, cx, 1.2, zf, 2.4, 1.8, 1, k.trim);
    b.npc(cx - 0.8, zb - 1.2, 1, student(b), true, 0, ["Free food on the third floor. Go.", "I live here now.", "This couch has seen things."]);
  } else {
    b.table(cx, (za + zb) / 2 + 0.6, 2.2, 1, 0.76, "#6b4327", "wood");
    b.chair(cx, (za + zb) / 2 + 1.5, 1, "#24282d");
    b.chair(cx - 0.7, (za + zb) / 2 - 0.6, 0, k.chair);
    b.chair(cx + 0.7, (za + zb) / 2 - 0.6, 0, k.chair);
    b.shelfZ(outer - s * 0.35, (za + zb) / 2, Math.min(4, zb - za - 2), 2.2, left ? 3 : 2);
    b.rectH("carpet", "#6b2f35", cx - 2.4, za + 1.6, cx + 2.4, zb - 1, 0.012);
    b.npc(cx, (za + zb) / 2 + 1.5, 1, "Professor", true, 0, ["My door is always open. Except now.", "Have you considered grad school?", "Office hours are Tuesdays at two."]);
  }
  const mz = (za + zb) / 2;
  for (const z of [za + (zb - za) * 0.28, za + (zb - za) * 0.72]) for (const x of [cx - w * 0.22, cx + w * 0.22]) b.light(x, z, 4.4, 0.3);
  if (kind !== "chem" && kind !== "seminar" && kind !== "office") b.windows(za + 0.8, zb - 0.8, outer, left ? 3 : 2, 1.0, 1.9, 1.5, 2.4);
  else b.lights.push({ x: cx, z: mz, y: 3, r: 4, k: 0.2 });
}

/** The room across the back where the corridor comes out: windows on the far wall, somewhere to sit at both ends. */
function commons(b: Builder, z0: number, k: Look) {
  const { x0, x1, d } = b, zm = (z0 + d) / 2;
  for (let x = x0 + 2.4; x < x1; x += 4.2) b.light(x, zm, 4, 0.34);
  b.late.push(() => {
    const n = Math.max(1, Math.floor((x1 - x0 - 2) / 3)), st = (x1 - x0 - 2) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + 1 + (i + 0.5) * st;
      if (!b.doorNear(x, d, 1, 2.3)) b.windows(x - 1, x + 1, d, 1, 0.8, Math.min(2.2, b.H - 1.4), 2, 2);
    }
  });
  b.rectH("carpet", k.accent, x1 - 4.4, z0 + 0.5, x1 - 0.5, d - 0.5, 0.008);
  b.sofa(x1 - 0.6, zm, 2.6, 3, k.accent);
  b.easy(x1 - 3.4, zm, 2, "#c8742f");
  b.rtable(x1 - 2, zm, 0.5, 0.42, "#c99a62");
  b.sofa(x0 + 4.6, z0 + 0.7, 2.2, 0, k.accent);
  b.cafe(x0 + 1.9, zm, k.chair, "#f2f0ea", 4);
  b.box("metal", "#2c3e63", x0 + 7, 0, z0 + 0.55, 1, 1.9, 0.8);
  b.rectV("light", "#cfe6ff", x0 + 7, 0.75, z0 + 0.96, 0.66, 1, 0);
  b.stations.push({ kind: "toast", x: x0 + 7, z: z0 + 1.5, y: 0, r: 1.1, label: "Use the vending machine", text: "B4. It dropped two. Nobody saw.", icon: "🥨" });
  b.potted(x1 - 5.2, z0 + 0.7, 1.2);
  b.potted(x0 + 0.8, z0 + 0.7, 1.2);
  if (x1 > 10) b.cafe(4.6, zm, k.chair, "#f2f0ea", 4, true);
  b.art(6, x1 - 6.8, 1.2, z0 + 0.1, 2, 1.4, 0, k.trim);
  if (b.r() < 0.7) b.npc(x0 + 1.9 - 0.55, zm, 2, student(b), true, 0, ["Quietest spot in the building.", "I've got an hour between classes.", "Good light back here."]);
}

export interface HallSpec {
  look: Look;
  sub: string;
  /** [kind, room number]: left front, right front, left back, right back (left as you walk in). */
  rooms: [RoomKind, string][];
  board?: string; // directory text under the name
  about?: string;
  x0?: number;
  x1?: number;
  d?: number;
  H?: number;
  lobby?: (b: Builder, L: number) => void;
}

/** A classroom building: lobby across the front, corridor straight ahead, rooms either side. */
export function classHall(spec: HallSpec): Plan {
  const x0 = spec.x0 ?? -11, x1 = spec.x1 ?? 11, d = spec.d ?? 26, H = spec.H ?? 4;
  const build = (b: Builder, name: string) => {
    const { x0, x1, d } = b; // (the spare set is used at other sizes)
    // deep enough: the corridor opens into a commons across the back. Otherwise it ends at a window with a bench.
    const k = spec.look, L = 5.4, C = 1.5, Q = d >= 22 ? 3.6 : 0, E = d - Q, M = L + (E - L) / 2;
    b.base = 0.5;
    if (k.wain) b.wain = k.wain;
    b.shell(k.hall[0], k.hall[1], "plaster", k.wall, k.ceil?.[0] ?? "ceiling", k.ceil?.[1] ?? "#ffffff");
    b.doors(0, 0, 0);
    b.sign(name, spec.sub, "#ffffff", "#0a304e", 0, 2.75, L - 0.14, 5, 1);
    for (let x = x0 + 2.4; x < x1; x += 4.2) b.light(x, 2.7, 4, 0.32);
    for (let z = L + 1.6; z < d; z += 3.6) b.light(0, z, 3, 0.36);
    b.partX(L, x0, x1, [[0, 2.8]], k.wall);
    for (const s of [1, -1]) {
      b.partZ(s * C, L, E, [[L + 1.5, 1.2], [M + 1.5, 1.2]], k.wall);
      b.partX(M, s > 0 ? C : x0, s > 0 ? x1 : -C, [], k.wall);
      if (Q) b.partX(E, s > 0 ? C - 0.1 : x0, s > 0 ? x1 : 0.1 - C, [], k.wall);
      for (const z of [L + 1.5, M + 1.5]) if (!k.wain) {
        b.m("furn", k.trim).box(s * C, 0, z - 0.6, 0.26, 2.4, 0.08);
        b.m("furn", k.trim).box(s * C, 0, z + 0.6, 0.26, 2.4, 0.08);
      }
    }
    spec.rooms.forEach(([kind, num], i) => {
      const left = i % 2 === 0, za = i < 2 ? L + 0.1 : M + 0.1, zb = i < 2 ? M : E;
      fill(b, kind, left ? C + 0.1 : x0, left ? x1 : -C - 0.1, za, zb, k, left);
      if (num) b.sign(num, "", "#ffffff", "#0a304e", za + 2.6, 1.65, left ? C - 0.12 : -C + 0.12, 0.5, left ? 3 : 2);
    });
    // corridor: notice boards between the doors
    for (const z of [L + 5.6, M + 5.6]) if (z < E - 1.2) {
      b.panel(14, z, 1.15, C - 0.12, 1.8, 1.1, 3, k.trim);
      b.art(6, z, 1.15, -C + 0.1, 1.5, 1.1, 2, k.trim);
    }
    if (Q) commons(b, E, k);
    else b.corridorEnd(0, d, 1, C * 2);
    // lobby: directory, bench, notice board; stairs and lift doors on the back wall
    b.lift(-C - 1.6, L - 0.1, 1);
    b.woodDoor(C + 1.5, L - 0.1, 1, 1.1, 2.2, 0, "The stairwell is locked. Upstairs is offices and labs.");
    b.sign("Stairs", "", "#ffffff", "#0a304e", C + 1.5, 2.3, L - 0.13, 0.7, 1);
    if (spec.board) b.sign(spec.board, "", k.trim, "#f4f1e8", -5.6, 1.6, L - 0.13, 3.2, 1);
    b.box("wood", k.trim, x1 - 0.5, 0, 2.8, 0.5, 0.45, 2.4);
    b.stations.push({ kind: "sit", x: x1 - 0.9, z: 2.8, y: 0, r: 0.9, label: "Sit", yaw: Math.PI / 2 });
    b.panel(14, 6, 1.1, 0, 2, 1.4, 0, k.trim);
    b.plant(x0 + 0.9, 0.9, 1);
    b.npc(5.4, 3.6, 3, student(b), false, 0, ["Do you know where room 201 is?", "Class is upstairs. The elevator's slow.", "Best vending machine on campus, right here."]);
    spec.lobby?.(b, L);
    if (spec.about) b.about(spec.about);
  };
  return { rect: { x0, x1, d }, H, sub: spec.sub, build };
}

// ---- the engineering quad and friends -----------------------------------------------------------

const trophies = (b: Builder, x: number) => {
  b.box("furn", "#4a3a2c", x, 0, 0.5, 3, 2.1, 0.5);
  b.rectV("glass", "#dfeaf0", x, 0.5, 0.78, 2.8, 1.5, 0);
  for (let i = -1; i <= 1; i++) b.cyl("metal", "#e0b64a", x + i * 0.8, 1, 0.66, 0.1, 0.36, 0.15, 8, false);
};

export const NORD = classHall({
  look: { ...MID, floor: ["stripe", "#a89f97"], chair: "#24335c" }, sub: "Case School of Engineering", x0: -13, x1: 11, d: 30, H: 4.4, board: "211  400  356  310",
  rooms: [["tablet", "211"], ["tiered", "400"], ["cad", "356"], ["lounge", ""]],
  about: "Nord Hall houses the Case School of Engineering's offices and many of its classrooms.",
  lobby: (b) => {
    b.box("marble", "#f4f2ee", -8, 0, 3.4, 3.4, 1.05, 0.8);
    b.box("light", "#ffe9c4", -8, 1.05, 3.4, 1.4, 0.3, 0.5, false);
    b.sign("Einstein Bros. Bagels", "", "#ffffff", "#7a2531", -8, 2.5, 5.27, 2.6, 1);
    b.npc(-8, 4.4, 1, "Barista");
    b.stations.push({ kind: "coffee", x: -8, z: 2.4, y: 0, r: 1.8, label: "Get a coffee" });
    for (const x of [-11, -5]) b.rtable(x, 1.6, 0.5, 0.74);
  },
});
export const BINGHAM = classHall({
  look: { ...OLD, floor: ["tile", "#efe7d4"] }, sub: "Civil and environmental engineering", rooms: [["chalk", "304"], ["seminar", "103"], ["office", "201"], ["cad", "102"]],
  about: "The Bingham Building is one of the old Case School of Applied Science buildings on the engineering quad.", lobby: (b) => trophies(b, -7.4),
});
export const SEARS_LIB = classHall({
  look: { ...MID, floor: ["tile", "#e2d8c4"] }, sub: "Case School of Engineering", H: 4.2, rooms: [["tablet", "541"], ["scopes", "Circuits Lab"], ["cad", "480"], ["lounge", ""]],
  about: "The Sears Library Building faces the engineering quad. Its circuits lab is where most engineers meet their first oscilloscope.",
  lobby: (b) => {
    b.wallV("plaster", "#2c62b0", -10.9, -4.4, 0, 4.2, 5.28, 1);
    b.sign("#webelonghere", "Office of Multicultural Affairs", "#ffffff", "#2c62b0", -8, 1.6, 5.24, 3.6, 1);
  },
});
export const WHITE = classHall({
  look: { ...MID, chair: "#7a2531" }, sub: "Materials science and engineering", rooms: [["tablet", "411"], ["chem", "310"], ["office", "330"], ["lounge", ""]],
  about: "The White Building is home to materials science: metals, ceramics, and the electron microscopes that look at them.", lobby: (b) => trophies(b, -7.4),
});
export const OLIN = classHall({
  look: { ...NEW, accent: "#7a2531" }, sub: "Engineering and computing", d: 28, rooms: [["cad", "404"], ["tablet", "314"], ["lounge", "803"], ["office", "508"]],
  about: "The Olin Building is the tall one on the engineering quad, with computer science and systems labs inside.",
});
export const GLENNAN = classHall({ look: MID, sub: "Mechanical and aerospace engineering", rooms: [["cad", "421"], ["scopes", "Controls Lab"], ["office", "411"], ["tablet", "313"]], about: "The Glennan Space Engineering Building is named for T. Keith Glennan, president of Case and the first administrator of NASA.", lobby: (b) => trophies(b, -7.4) });
export const WICKENDEN = classHall({ look: MID, sub: "Biomedical engineering", rooms: [["tablet", "322"], ["scopes", "BME Lab"], ["office", "309"], ["lounge", ""]], about: "The Wickenden Building is home to biomedical engineering, named for Case president William Wickenden." });
export const SMITH_AW = classHall({ look: MID, sub: "Chemical and biomolecular engineering", rooms: [["chalk", "104"], ["chem", "Unit Ops Lab"], ["office", "116"], ["tablet", "329"]], about: "The A. W. Smith Building is home to chemical engineering, named for Albert W. Smith." });
export const KENT_SMITH = classHall({ look: NEW, sub: "Macromolecular science", rooms: [["chem", "Polymer Lab"], ["tablet", "115"], ["office", "400"], ["lounge", ""]], about: "The Kent Hale Smith Building is home to macromolecular science: polymers, in other words." });
export const CHEM = (sub: string, about: string) => classHall({ look: { ...OLD, floor: ["tile", "#e9e2d2"] }, sub, rooms: [["chem", "Organic Lab"], ["chalk", "113"], ["chem", "Analytical Lab"], ["office", "206"]], about });
export const MORLEY = CHEM("Chemistry", "Morley Chemical Laboratory is named for Edward Morley, the chemist of the Michelson–Morley experiment.");
export const CLAPP = classHall({ look: MID, sub: "Chemistry", rooms: [["tablet", "108"], ["chem", "Chem 113 Lab"], ["office", "312"], ["chem", "Physical Chem"]], about: "Clapp Hall holds chemistry labs and is joined to its neighbors by the Hovorka Atrium." });
export const DEGRACE = classHall({ look: MID, sub: "Biology", rooms: [["tablet", "312"], ["chem", "Biology Lab"], ["seminar", "115"], ["office", "228"]], about: "DeGrace Hall is where biology lives, part of the science center with Millis, Clapp and Schmitt." });
export const MILLIS = classHall({ look: MID, sub: "Science center", rooms: [["tablet", "123"], ["chem", "Teaching Lab"], ["lounge", ""], ["office", "210"]], about: "The Millis Science Center ties biology and chemistry together beside Schmitt Auditorium." });
export const CRAWFORD = classHall({ look: MID, sub: "Classrooms and offices", rooms: [["cad", "13"], ["tablet", "11"], ["office", "209"], ["lounge", ""]], about: "Crawford Hall holds classrooms, computer labs and offices at the Euclid end of the main quad." });
export const TOMLINSON = classHall({ look: MID, sub: "Student services", rooms: [["lounge", ""], ["office", "101"], ["office", "102"], ["seminar", "110"]], about: "Tomlinson Hall was the student union of the old Case Institute of Technology." });
export const GUILFORD = classHall({ look: OLD, sub: "English", rooms: [["seminar", "301"], ["office", "112"], ["office", "106"], ["lounge", ""]], about: "Guilford House was the first dormitory of the college for women, the Flora Stone Mather College. It is named for Linda Guilford." });
export const MATHER_HOUSE = classHall({ look: OLD, sub: "History and political science", rooms: [["seminar", "100"], ["chalk", "107"], ["office", "111"], ["lounge", ""]], about: "Mather House was built for the Flora Stone Mather College for Women." });
export const MATHER_MEM = classHall({ look: OLD, sub: "Anthropology and sociology", rooms: [["chalk", "201"], ["seminar", "225"], ["office", "238"], ["chalk", "104"]], about: "Flora Stone Mather Memorial Building was given in memory of the college's benefactor." });
export const HAYDN = classHall({ look: OLD, sub: "Music", rooms: [["chalk", "201"], ["lounge", ""], ["seminar", "218"], ["office", "101"]], about: "Haydn Hall houses the music department.",
  lobby: (b) => {
    b.box("furn", "#15171a", -7.6, 0, 2.6, 1.5, 0.95, 1.6);
    b.m("plaster", "#f4f2ee").box(-6.78, 0.72, 2.6, 0.16, 0.05, 1.3);
    b.stations.push({ kind: "toast", x: -6.2, z: 2.6, y: 0, r: 1.4, label: "Play the piano", text: "Chopsticks. The whole hall heard.", icon: "🎹" });
  } });
export const GUND = classHall({ look: { ...MID, floor: ["stripe", "#8f8a94"] }, sub: "School of Law", x0: -13, x1: 13, d: 28, H: 4.4, rooms: [["tiered", "159"], ["seminar", "A59"], ["tiered", "157"], ["office", "Dean"]], about: "Gund Hall is home to the School of Law. Its tiered rooms are made for cold calls.", lobby: (b) => { b.shelfX(-8, 0.6, 5, 2.2, false); b.shelfX(8.6, 0.6, 3, 2.2, false); } });
export const MANDEL = classHall({ look: NEW, sub: "School of Applied Social Sciences", rooms: [["tablet", "108"], ["seminar", "115"], ["lounge", ""], ["office", "234"]], about: "The Mandel School trains social workers." });
export const WOLSTEIN = classHall({ look: NEW, sub: "Medical research", rooms: [["chem", "Research Lab"], ["seminar", "1413"], ["chem", "Genomics"], ["lounge", ""]], about: "The Wolstein Research Building holds medical school labs." });
export const DIVELY = classHall({ look: NEW, sub: "Executive education", rooms: [["tiered", "101"], ["seminar", "203"], ["tiered", "102"], ["lounge", ""]], about: "The George S. Dively Building hosts Weatherhead's executive education." });
export const ELDRED = classHall({ look: OLD, sub: "Theater", x0: -10, x1: 10, rooms: [["lounge", ""], ["office", "Costume Shop"], ["chalk", "Acting Studio"], ["lounge", ""]], about: "Eldred Hall opened as a student center and became the university's theater." });
export const ISEB = classHall({
  look: { ...NEW, ceil: ["plaster", "#fbfbfa"] }, sub: "Interdisciplinary research", x0: -14, x1: 14, d: 28, H: 4.8, rooms: [["chem", "Research Lab"], ["cad", "Data Lab"], ["lounge", ""], ["chem", "Materials Lab"]],
  about: "The newest building on the engineering quad, home to research teams from across the university.",
  lobby: (b) => {
    // the blond-wood framed nook
    b.box("wood", "#e0bc86", 9, 0, 4.9, 5.4, 0.45, 0.8);
    for (const x of [6.2, 11.8]) b.box("wood", "#e0bc86", x, 0, 4.8, 0.2, 3.2, 1, false);
    b.box("wood", "#e0bc86", 9, 3.1, 4.8, 5.8, 0.2, 1, false);
    b.sign("First Year Engineering Experience", "Roger E. Susi CIT '77", "#0a304e", "#f4efe4", 9, 1.5, 5.26, 4, 1);
    for (const x of [7.5, 9, 10.5]) b.stations.push({ kind: "sit", x, z: 4.2, y: 0, r: 0.8, label: "Sit", yaw: 0 });
    b.curtain(2, 13.6, 0, 0, 0.2, 4.4, 1.6, "#8f969c", 2.2);
    b.curtain(-13.6, -2, 0, 0, 0.2, 4.4, 1.6, "#8f969c", 2.2);
  },
});

/** For every other academic building: one of several sets, picked by the building. */
const ERAS = [OLD, MID, NEW, { ...MID, wain: { k: "tile" as IMat, col: "#8fa79a", h: 1.25 }, accent: "#2f6b4a" }, { ...OLD, floor: ["stripe", "#9c948a"] as [IMat, string], chair: "#7a2531" }];
const SETS: RoomKind[][] = [["tablet", "seminar", "office", "lounge"], ["chalk", "chem", "cad", "office"], ["tablet", "cad", "lounge", "office"], ["chem", "tablet", "office", "seminar"], ["tiered", "chalk", "lounge", "office"], ["scopes", "tablet", "seminar", "lounge"]];
export function anyHall(seed: number, sub: string): Plan {
  const set = SETS[(seed >>> 3) % SETS.length], f = 100 * (1 + ((seed >>> 7) % 3));
  return classHall({ look: ERAS[seed % ERAS.length], sub, rooms: set.map((k, i) => [k, k === "lounge" ? "" : String(f + 1 + i * 2 + ((seed >>> 9) % 20))] as [RoomKind, string]) });
}

// ---- Clark Hall: the Gothic lecture hall --------------------------------------------------------

function clark(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  const L = 5;
  b.base = 0.46;
  b.wain = { k: "wood", col: "#4a2c1c", h: 1.6 };
  b.shell("wood", "#7a5232", "plaster", "#efe6d0", "slat", "#5a3a24");
  b.entrance(name, "Baker-Nord Center for the Humanities", "#ffffff", "#0a304e", 3.2);
  b.light(0, 2.4, 5, 0.4, true, 4);
  b.light(5, 2.4, 4, 0.3, false, 4);
  b.light(-5, 2.4, 4, 0.3, false, 4);
  b.partX(L, x0, x1, [[0, 2.2]], "#efe6d0");
  b.sign("309", "", "#ffffff", "#0a304e", 1.9, 1.7, L - 0.14, 0.5, 1);
  b.box("wood", "#4a2c1c", x0 + 3, 0, 3.9, 3, 0.45, 0.6);
  b.art(12, x0 + 3, 1.7, L - 0.12, 1.2, 1.5, 1, "#8a6a3a");
  b.art(12, x1 - 3, 1.7, L - 0.12, 1.2, 1.5, 1, "#8a6a3a");
  // hammerbeam roof trusses
  for (let z = L + 2; z < d; z += 3.4) {
    b.archX("wood", "#3a2415", x0 + 1.7, x1 - 1.7, z, 4.2, H - 4.5, 0.26, true, 10);
    for (const s of [-1, 1]) {
      const wx = s > 0 ? x1 : x0;
      b.beam("wood", "#3a2415", [wx, 4.2, z], [wx - s * 2, 4.2, z], 0.28, 0.3);
      b.beam("wood", "#3a2415", [wx - s * 0.1, 2.6, z], [wx - s * 1.8, 4.1, z], 0.2, 0.22);
      b.beam("wood", "#3a2415", [wx, H - 2.4, z], [0, H - 0.1, z], 0.24, 0.3);
    }
    b.beam("wood", "#3a2415", [x0 + 3, H - 1.5, z], [x1 - 3, H - 1.5, z], 0.2, 0.24);
    b.cyl("metal", "#3a3128", 0, 3.6, z, 0.36, 0.25, 0.5, 8, false);
    b.ball("light", "#ffe0a0", 0, 3.6, z, 0.2);
    b.light(0, z, 6, 0.42, false, 4);
  }
  // the big tracery window at the end: stone mullions over a wide pointed opening
  b.rectV("view", "#ffffff", 0, 2, d - 0.04, 6, 2.6, 1, [0, 0.1, 0.27, 0.55]);
  b.lunette("view", "#ffffff", -3, 3, d - 0.05, 1, 4.6, 2.2, true);
  b.archX("concrete", "#d8cdb6", -3, 3, d - 0.1, 4.6, 2.2, 0.3, true, 12);
  for (const x of [-3, -1.5, 0, 1.5, 3]) b.m("concrete", "#d8cdb6").box(x, 2, d - 0.1, Math.abs(x) === 3 ? 0.3 : 0.14, Math.abs(x) === 3 ? 2.6 : 3.4, 0.16);
  b.m("concrete", "#d8cdb6").box(0, 1.9, d - 0.1, 6.3, 0.16, 0.24);
  b.m("concrete", "#d8cdb6").box(0, 3.4, d - 0.1, 6, 0.12, 0.14);
  b.archX("concrete", "#d8cdb6", -3, 0, d - 0.1, 4.6, 1.2, 0.14, true, 8);
  b.archX("concrete", "#d8cdb6", 0, 3, d - 0.1, 4.6, 1.2, 0.14, true, 8);
  b.lights.push({ x: 0, z: d - 3, y: 4, r: 7, k: 0.35 });
  for (const [x, dir] of [[x0, 2], [x1, 3]] as [number, 2 | 3][]) b.windows(L + 1, d - 4.4, x, dir, 2.0, 1.9, 1.2, 3.4);
  // stone fireplace, left
  b.box("concrete", "#cfc3aa", x1 - 0.4, 0, d - 2.6, 0.8, 2.6, 2.8);
  b.m("plaster", "#17120e").box(x1 - 0.82, 0, d - 2.6, 0.06, 1.3, 1.5);
  // wooden tablet chairs facing the window end
  b.table(0, d - 2, 2.2, 0.8, 0.76, "#4a2c1c", "wood");
  for (let z = d - 4; z > L + 1.6; z -= 1.15) {
    for (let x = x0 + 1.6; x < x1 - 1.2; x += 0.9) {
      if (Math.abs(x) < 0.8) continue;
      b.chair(x, z, 0, "#8a5a34", 0, Math.round(x * 10) % 2 === 0, "#6b4327", false);
      b.m("wood", "#b98650").box(x - 0.2, 0.68, z + 0.2, 0.3, 0.03, 0.5);
    }
    b.collide(x0 + 1.3, -0.9, 0, 0.46, z - 0.24, z + 0.24);
    b.collide(0.9, x1 - 1, 0, 0.46, z - 0.24, z + 0.24);
  }
  b.npc(0, d - 1.2, 1, "Professor", false, 0, ["Hammerbeams. You don't get those in a lecture hall anymore.", "Close reading, please. Closer.", "The window does most of the teaching."]);
  b.about("Clark Hall was built for the Flora Stone Mather College for Women. Room 309 still has its timber roof and fireplace.");
}
export const CLARK: Plan = { rect: { x0: -9, x1: 9, d: 23 }, H: 8.4, sub: "Baker-Nord Center for the Humanities", build: clark };

// ---- the Hovorka Atrium -------------------------------------------------------------------------

function hovorka(b: Builder) {
  const { x0, x1, d, H } = b;
  const M = 4.2;
  b.base = 0.6;
  b.shell("tile", "#c98a63", "plaster", "#f1ead9", "plaster", "#f4f1e8");
  for (let x = x0 + 2; x < x1; x += 3) for (let z = 1.5; z < d; z += 3) b.m("tile", "#4a3a34").box(x, 0, z, 0.42, 0.008, 0.42);
  // glass barrel roof
  const g = b.g.view, from = g.count;
  b.vault("view", "#ffffff", x0, x1, 0, d, H - 2.8, 2.75, false, 14, 4);
  for (let i = from; i < g.count; i++) g.u[i * 2 + 1] = 0.94;
  for (const [z, dir] of [[0.03, 0], [d - 0.03, 1]] as [number, 0 | 1][]) b.lunette("plaster", "#f1ead9", x0, x1, z, dir, H - 2.8, 2.75, false, 14);
  for (let z = 0.2; z <= d; z += 2.6) b.archX("metal", "#efe9d8", x0, x1, z, H - 2.85, 2.7, 0.14, false, 14);
  // Morley's rock-faced sandstone wall on the left, brick on the right
  b.wallV("concrete", "#b5835f", 0, d, 0, H - 2.7, x1 - 0.03, 3);
  for (let z = 0.5; z < d; z += 1.1) for (let y = 0.1; y < H - 3; y += 0.62) b.m("concrete", ["#a87656", "#bb8a66", "#9b6b4d"][Math.floor(b.r() * 3)]).box(x1 - 0.06, y, z + (Math.round(y / 0.62) % 2) * 0.5, 0.1 + b.r() * 0.08, 0.54, 1.0);
  b.wallV("brick", "#9a5238", 0, d, 0, H - 2.7, x0 + 0.03, 2);
  b.sign("HOVORKA ATRIUM", "", "#f1ead9", "#8a4630", d / 2, 3, x0 + 0.06, 5, 2);
  b.doors(0, 0, 0, 3, 2.5, "#efe9d8");
  // yellow-ochre columns
  for (const x of [x0 + 5, x1 - 5]) for (const z of [4, d - 4.6]) b.cyl("plaster", "#d9a441", x, 0, z, 0.34, H - 1.6, 0.34, 16);
  // the cream mezzanine bridge and stairs
  b.slab("tile", "#c98a63", x0, d - 3.4, x1, d, M, 0.5, "#f4ecd8");
  b.rail(x0, d - 3.4, x1 - 2.6, d - 3.4, M, "bars", "#efe6cf");
  b.stairs(x1 - 2.4, x1 - 0.3, d - 12, d - 3.4, 0, M, 0, "tile", "#e9dfc6", "bars", "#efe6cf");
  for (const [x, t] of [[-12, "Clapp Hall"], [-3, "Millis Science Center"], [6, "Morley Laboratory"]] as [number, string][]) {
    if (x < x0 + 1 || x > x1 - 1) continue;
    b.woodDoor(x, d, 1, 1.1, 2.2, M);
    b.woodDoor(x, d, 1, 1.1, 2.2);
    b.sign(t, "", "#ffffff", "#0a304e", x, 2.5, d - 0.04, 1.8, 1);
  }
  for (let x = x0 + 4; x < x1; x += 5) b.light(x, d - 1.7, 4, 0.3, true, M - 0.5);
  for (let x = x0 + 4; x < x1; x += 5) for (let z = 3; z < d - 4; z += 4) b.light(x, z, 6, 0.28, false);
  for (const [x, z] of [[-13, 4], [-9.6, 7.5], [-13.5, 10.6], [-5.6, 10.4], [3.4, 6], [5.4, 10]]) {
    if (x < x0 + 2) continue;
    b.cafe(x, z, "#3a3f45", "#e9e2d2", 4);
    if (b.r() < 0.6) b.npc(x - 0.55, z, 2, student(b), true, 0, ["Orgo at nine. Coffee first.", "This is the only warm way between buildings.", "Pre-med? Pre-tired."]);
  }
  b.potted(x0 + 1.4, 1.4, 1.5);
  b.potted(x1 - 3.4, 1.4, 1.5);
  b.about("The Hovorka Atrium roofs over the space between Morley, Clapp and Millis, so the old outside walls are now inside.", 3);
}
export const HOVORKA: Plan = { rect: { x0: -16, x1: 9, d: 17 }, H: 10, sub: "Chemistry and biology", build: hovorka };

// ---- Adelbert Hall ------------------------------------------------------------------------------

function adelbert(b: Builder) {
  const { x0, x1, d, H } = b;
  const M = 4;
  b.base = 0.52;
  b.shell("wood", "#9a6a3e", "plaster", "#f2ead6", "plaster", "#fbf8f0");
  b.doors(0, 0, 0, 2.8, 2.6, "#3c2617");
  b.rectH("carpet", "#7a2531", -2, 1.6, 2, d - 7.8, 0.008);
  // white columns carrying a gallery on three sides, a stair straight ahead
  b.slab("carpet", "#7a2531", x0, 0, -5, d, M, 0.4, "#f7f3ea");
  b.slab("carpet", "#7a2531", 5, 0, x1, d, M, 0.4, "#f7f3ea");
  b.slab("carpet", "#7a2531", -5, d - 3, 5, d, M, 0.4, "#f7f3ea");
  b.stairs(-1.8, 1.8, d - 10.4, d - 3, 0, M, 0, "wood", "#8a5a34", "bars", "#f4efe2");
  b.rail(-5, 0.1, -5, d - 3, M, "bars", "#f4efe2");
  b.rail(5, 0.1, 5, d - 3, M, "bars", "#f4efe2");
  b.rail(-5, d - 3, -1.9, d - 3, M, "bars", "#f4efe2");
  b.rail(1.9, d - 3, 5, d - 3, M, "bars", "#f4efe2");
  for (const s of [-1, 1]) for (let z = 2.4; z < d; z += 4.8) {
    b.cyl("plaster", "#fbf8f0", s * 5, 0, z, 0.26, M - 0.4, 0.22, 16);
    b.m("plaster", "#fbf8f0").box(s * 5, M - 0.62, z, 0.7, 0.22, 0.7);
    b.m("plaster", "#fbf8f0").box(s * 5, 0, z, 0.7, 0.2, 0.7);
  }
  b.cyl("metal", "#c9a24a", 0, H - 2.2, 5.4, 0.5, 0.2, 0.9, 10, false);
  for (let i = 0; i < 8; i++) b.ball("light", "#ffe6b0", Math.cos(i * 0.785) * 0.9, H - 1.9, 5.4 + Math.sin(i * 0.785) * 0.9, 0.12);
  b.m("metal", "#c9a24a").box(0, H - 2, 5.4, 0.04, 2, 0.04);
  for (const z of [3, 8, 13]) b.light(0, z, 7, 0.36, false);
  for (const s of [-1, 1]) for (let z = 3; z < d; z += 5) {
    b.light(s * 8, z, 4.4, 0.36, true, M - 0.4);
    b.light(s * 8, z, 4.4, 0.3, false, H);
  }
  // offices behind white doors, portraits between them, reception and settees
  const doors: [number, string][] = [[4, "Office of the President"], [10, "Office of the Provost"]];
  doors.forEach(([z, t], i) => {
    const x = i ? x0 : x1, dir = i ? 2 : 3;
    b.woodDoor(z, x, dir, 1.2, 2.3);
    b.sign(t, "", "#ffffff", "#0a304e", z, 2.5, x + (i ? 0.04 : -0.04), 2.2, dir);
  });
  for (const [x, dir] of [[x0, 2], [x1, 3]] as [number, 2 | 3][]) for (const z of [7, 13.4]) {
    b.art(12, z, 1.5, x, 1.1, 1.4, dir, "#b08a3a");
    b.art(12, z, M + 1.5, x, 1.1, 1.4, dir, "#b08a3a");
    b.sofa(dir === 2 ? x + 0.7 : x - 0.7, z, 2.2, dir, "#24335c");
  }
  b.box("wood", "#5a3620", -7.4, 0, 3.4, 2.4, 1.05, 0.9);
  b.npc(-7.4, 4.5, 1, "Reception", false, 0, ["The president's office is upstairs. No, you can't just go up.", "Tours start at admissions, across the way.", "Careful on the stairs, they're polished."]);
  b.windows(x0 + 1, -2.2, 0, 0, 1, 2.2, 1.3, 2.6);
  b.windows(2.2, x1 - 1, 0, 0, 1, 2.2, 1.3, 2.6);
  b.windows(x0 + 1, x1 - 1, d, 1, M + 0.8, 1.8, 1.3, 3.2);
  b.about("Adelbert Hall, from 1882, was the first building of Western Reserve's Cleveland campus. A fire gutted the inside in 1991 and it was rebuilt.", 3.4);
}
export const ADELBERT: Plan = { rect: { x0: -11, x1: 11, d: 18 }, H: 8, sub: "University administration", build: adelbert };

// ---- the Cleveland Museum of Art: the Ames Family Atrium ----------------------------------------

function cma(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.6;
  b.shell("concrete", "#a9a7a2", "plaster", "#f2f1ee", "plaster", "#f5f5f4");
  // granite paving joints
  for (let x = x0 + 4; x < x1; x += 4) b.m("concrete", "#8d8b87").box(x, 0, d / 2, 0.05, 0.006, d);
  // the curved glass roof on white ribs
  const g = b.g.view, from = g.count;
  b.vault("view", "#ffffff", x0, x1, 0, d, H - 2.6, 2.5, false, 16, 5);
  for (let i = from; i < g.count; i++) g.u[i * 2 + 1] = 0.94;
  for (let z = 0.2; z <= d; z += 3.2) b.archX("metal", "#f7f7f6", x0, x1, z, H - 2.7, 2.5, 0.22, false, 16);
  for (let x = x0 + 5.5; x < x1; x += 5.5) {
    const t = (x - x0) / (x1 - x0);
    b.m("metal", "#f7f7f6").box(x, H - 2.75 + 2.5 * Math.sin(Math.PI * t), d / 2, 0.12, 0.12, d);
  }
  for (const [z, dir] of [[0.03, 0], [d - 0.03, 1]] as [number, 0 | 1][]) b.lunette("plaster", "#f2f1ee", x0, x1, z, dir, H - 2.6, 2.5, false, 16);
  for (let x = x0 + 5; x < x1; x += 8) for (let z = 4; z < d; z += 7) b.light(x, z, 10, 0.3, false);
  b.doors(0, 0, 0, 3.6, 2.8, "#50565c");
  // dark wood slats either side, over a glass ground floor
  for (const [x, dir] of [[x0, 2], [x1, 3]] as [number, 2 | 3][]) {
    const s = dir === 2 ? 1 : -1;
    b.wallV("slat", "#5c4130", 0, d, 4.4, H - 2.6, x + s * 0.03, dir);
    b.m("metal", "#d7dadd").box(x + s * 0.1, 4.2, d / 2, 0.2, 0.25, d);
    for (let z = 1; z < d; z += 3.2) {
      b.m("metal", "#d7dadd").box(x + s * 0.06, 0, z, 0.1, 4.2, 0.1);
      b.rectV("glass", "#b9ccd4", z + 1.6, 0.2, x + s * 0.05, 3.1, 4, dir);
    }
  }
  b.sign("Special Exhibitions", "", "#2b2e33", "#f2f1ee", d * 0.55, 3, x0 + 0.1, 3, 2);
  b.sign("Provenance Café", "", "#2b2e33", "#f2f1ee", d * 0.55, 3, x1 - 0.1, 3, 3);
  // ---- the 1916 building's white Georgian marble front closes the far end
  const z = d - 0.6, W = "#f4f1ea";
  b.box("marble", W, 0, 0, d - 0.2, 34, 9.2, 0.4);
  b.box("marble", "#e9e5dc", 0, 0, d - 2.2, 12, 0.5, 3.6);
  b.box("marble", "#eeeae2", 0, 0, d - 4.3, 13, 0.25, 0.8);
  for (const x of [-4.5, -1.6, 1.6, 4.5]) {
    b.cyl("marble", W, x, 0.5, d - 2, 0.45, 6.2, 0.38, 18);
    b.m("marble", W).box(x, 6.6, d - 2, 1.1, 0.35, 1.0);
    b.m("marble", W).box(x, 0.5, d - 2, 1.1, 0.2, 1.1);
  }
  b.box("marble", W, 0, 6.95, d - 1.6, 11.4, 1.1, 2.4, false);
  b.m("marble", "#e4dfd4").box(0, 8.05, d - 1.6, 12, 0.25, 2.7);
  for (let i = 0; i < 6; i++) b.m("marble", W).box(0, 8.3 + i * 0.3, d - 1.5, 11 - i * 1.9, 0.3, 2.2);
  b.box("marble", W, 0, 9.2, d - 0.3, 36, 0.4, 0.8, false);
  b.rectV("plaster", "#3a3128", 0, 0.5, z + 0.08, 2.4, 4.2, 1);
  for (const x of [-13, -9, 9, 13]) {
    b.m("marble", "#ddd7ca").box(x, 1.2, z + 0.14, 2.4, 5, 0.12);
    b.archX("marble", W, x - 1.2, x + 1.2, z, 6.2, 1, 0.2);
    b.m("marble", W).box(x - 1.3, 1.2, z, 0.25, 5, 0.2);
    b.m("marble", W).box(x + 1.3, 1.2, z, 0.25, 5, 0.2);
  }
  b.sign("1916 Building", "European and American galleries", "#2b2e33", "#f2f1ee", 0, 5.1, z - 0.1, 2.4, 1);
  // ---- planting beds of bamboo and yellow flowers, long benches
  for (const s of [-1, 1]) {
    b.box("concrete", "#bdbab4", s * 10, 0, 16, 4, 0.45, 13);
    b.m("fabric", "#4a3a2c").box(s * 10, 0.45, 16, 3.6, 0.04, 12.6);
    for (let i = 0; i < 60; i++) {
      const x = s * 10 + (b.r() - 0.5) * 3.2, zz = 16 + (b.r() - 0.5) * 12, h = 1.6 + b.r() * 2.2;
      b.beam("fabric", i % 3 ? "#6f9a4a" : "#8fb058", [x, 0.45, zz], [x + (b.r() - 0.5) * 0.6, 0.45 + h, zz + (b.r() - 0.5) * 0.6], 0.05);
      b.m("fabric", i % 4 ? "#7fae4e" : "#e8c53a").box(x, 0.45 + h * 0.55, zz, 0.5, h * 0.4, 0.5);
    }
    for (const zz of [12, 20]) b.stations.push({ kind: "sit", x: s * 7.6, z: zz, y: 0, r: 1, label: "Sit", yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
    b.collide(s * 8, s * 12, 0, 3, 9.5, 22.5);
    b.offLimits(s * 10, 16, 3, 2);
  }
  for (const [x, zz] of [[15.5, 8], [18, 11], [15.5, 14], [18.5, 17]]) b.cafe(x, zz, "#3a3f45", "#f2f0ea", 4);
  b.box("wood", "#5c4130", -4.6, 0, 5, 4, 1.05, 0.9);
  b.m("marble", W).box(-4.6, 1.05, 5, 4.2, 0.06, 1.1);
  b.npc(-4.6, 6, 1, "Museum guide", false, 0, ["Admission's free. It always has been.", "The armor court is through the old building.", "Students from Case come here to study. Best light in the city."]);
  b.npc(14.6, 8, 2, student(b), true, 0, ["Sketching for my art history class.", "It's free and it's quiet. Why would I leave?"]);
  b.npc(3, 24, 0, student(b), false, 0, ["They put a roof over the whole courtyard."]);
  b.stations.push({ kind: "use", x: 0, z: d * 0.45, y: 0, r: 4, label: "Take photo", place: "cma" });
  b.about("The Ames Family Atrium, finished in 2012 to a design by Rafael Viñoly, joins the museum's 1916 building to its newer wings. Entry is free.", 3.4);
}
export const CMA: Plan = { rect: { x0: -22, x1: 22, d: 38 }, H: 15, sub: "Ames Family Atrium", build: cma };
