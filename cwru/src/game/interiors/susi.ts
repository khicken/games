// The Roger E. Susi Interdisciplinary Research Building (ISEB, opened 22 October 2026, architect HGA).
// From HGA's renderings on case.edu/facilities/projects/roger-e-susi-interdisciplinary-research-building and the
// floor guide on case.edu/news/built-impact: the Forum behind the quad glass, then a white atrium with walkways and
// glass-fronted labs on both sides of every floor, a blond-wood art wall at its end, and glass to MLK behind that.
// All five floors are here, and the café a level down on the MLK side, lit by the glass above it.
import type { Builder, Dir } from "./kit";
import { student } from "./kit";
import type { Plan } from "./plans";

const W = "#f6f6f4", WOOD = "#e0bd8a", DARK = "#2c3034";
const FH = 4.4, TH = 0.45; // floor to floor, slab
const VX = 6, WX = 9, Z0 = 9, Z1 = 27; // the atrium, the labs' glass, and where both start and end
const LV = [0, FH, FH * 2, FH * 3, FH * 4], TOP = FH * 4; // the five floors
const PX = 2, LY = -FH; // the café pit: x from PX to the left wall, z from Z1 to the back glass, floor at LY

/** Upholstered bench with a back, on any floor. */
function couch(b: Builder, x: number, z: number, len: number, face: Dir, y: number, col: string) {
  const v = face < 2, s = face === 0 || face === 2 ? 1 : -1, hx = v ? len / 2 : 0.42, hz = v ? 0.42 : len / 2;
  b.m("fabric", col).box(x, y, z, hx * 2, 0.42, hz * 2);
  b.m("fabric", col, 0.85).box(v ? x : x - s * 0.36, y + 0.42, v ? z - s * 0.36 : z, v ? len : 0.14, 0.42, v ? 0.14 : len);
  b.collide(x - hx, x + hx, y, y + 0.45, z - hz, z + hz);
  b.stations.push({ kind: "sit", x: v ? x : x + s * 0.6, z: v ? z + s * 0.6 : z, y, r: 0.9, label: "Sit", yaw: [0, Math.PI, Math.PI / 2, -Math.PI / 2][face] });
}
function tables(b: Builder, x: number, z: number, y: number, col: string) {
  b.rtable(x, z, 0.55, 0.74, "#f7f7f5", y);
  b.chair(x - 0.85, z, 2, col, y);
  b.chair(x + 0.85, z, 3, col, y);
}
function greenery(b: Builder, x: number, z: number, y: number) {
  b.cyl("plaster", W, x, y, z, 0.26, 0.5, 0.34, 12);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 0.2 + (i % 4) * 0.11, h = y + 0.8 + (i % 5) * 0.2;
    b.beam("fabric", i % 3 ? "#4b7f42" : "#39663a", [x, y + 0.5, z], [x + Math.cos(a) * r, h, z + Math.sin(a) * r], 0.15, 0.03);
  }
}
/** A wall across, from x = xa to xb, on one floor. */
function across(b: Builder, z: number, xa: number, xb: number, y: number, h: number) {
  b.wallV("plaster", W, xa, xb, y, y + h, z - 0.1, 1);
  b.wallV("plaster", W, xa, xb, y, y + h, z + 0.1, 0);
  b.collide(xa, xb, y, y + h, z - 0.1, z + 0.1);
}

/** One floor of labs on one side (s = 1 left, -1 right): glass to the walkway, doorways, two rooms. */
function labs(b: Builder, s: 1 | -1, y: number, rooms: [string, "bench" | "fab" | "clinic" | "robot" | "books" | "meet"][]) {
  const h = y > TOP - 1 ? FH : FH - TH, x = s * WX, dir: Dir = s > 0 ? 3 : 2; // dir: facing the walkway
  const doors = [Z0 + 1.6, Z1 - 1.6];
  // glass: white knee wall, dark mullions, a white band over the doors
  let a = Z0;
  for (const [p, q] of [[a, doors[0] - 0.75], [doors[0] + 0.75, doors[1] - 0.75], [doors[1] + 0.75, Z1]]) {
    const m = (p + q) / 2, L = q - p;
    b.m("plaster", W).box(x, y, m, 0.16, 0.7, L);
    b.rectV("glass", "#cfe4ea", m, y + 0.7, x, L, 2.2, 2);
    const n = Math.max(1, Math.round(L / 1.6));
    for (let i = 0; i <= n; i++) b.m("metal", DARK).box(x, y + 0.7, p + (L * i) / n, 0.08, 2.2, 0.06);
    b.collide(x - 0.1, x + 0.1, y, y + h, p, q);
    a = q;
  }
  b.m("plaster", W).box(x, y + 2.9, (Z0 + Z1) / 2, 0.18, h - 2.9, Z1 - Z0);
  for (const z of doors) {
    b.mark("gap", z, x, 2, 1.5, y);
    for (const o of [-0.75, 0.75]) b.m("metal", DARK).box(x, y, z + o, 0.14, 2.9, 0.08);
  }
  for (const z of [Z0, Z1]) across(b, z, Math.min(x, s * 16), Math.max(x, s * 16), y, h), b.m("plaster", W).box(x, y, z, 0.24, h, 0.24);
  across(b, 18, Math.min(x, s * 16), Math.max(x, s * 16), y, h);
  rooms.forEach(([name, kind], i) => {
    const za = i ? 18.1 : Z0 + 0.1, zb = i ? Z1 - 0.1 : 17.9, zm = (za + zb) / 2, in_ = i ? -1 : 1; // the door end
    const zd = doors[i];
    b.sign(name, "", "#ffffff", "#0a304e", zd + in_ * 2.2, y + 3.0, x - s * 0.1, 3, dir);
    b.rectH("terrazzo", "#e4e8e9", Math.min(x, s * 16), za, Math.max(x, s * 16), zb, y + 0.006);
    b.panel(kind === "meet" || kind === "books" ? 14 : 13, s * 12.5, y + 1.2, i ? zb : za, 2, 1.4, i ? 1 : 0);
    for (const z of [za + 2.4, zb - 2.4]) {
      b.light(s * 12.5, z, 4.5, 0.34, false, y + h);
      b.m("light", "#fbfdff").box(s * 12.5, y + h - 0.04, z, 4.4, 0.03, 0.16);
    }
    const Z = (t: number) => zm + in_ * t; // away from the door
    const out = s * 15.97, face: Dir = s > 0 ? 3 : 2;
    if (kind === "bench" || kind === "clinic" || kind === "fab") {
      for (const t of [-0.6, 2.4]) {
        b.box("furn", "#40464d", s * 12.4, y, Z(t), 3.6, 0.86, 0.9);
        b.m("tile", "#f8f8f6").box(s * 12.4, y + 0.86, Z(t), 3.8, 0.05, 1.05);
        for (let k = 0; k < 5; k++) b.m(k % 2 ? "plaster" : "metal", ["#3a6ea5", "#f2f2f0", "#d8723a", "#e9e9e6", "#4a9a8a"][k]).box(s * 12.4 - 1.5 + k * 0.72, y + 0.91, Z(t) + (k % 2 ? 0.2 : -0.2), 0.16, 0.1 + (k % 3) * 0.1, 0.14);
      }
      // fume hoods on the outside wall
      for (const t of [-2.4, -0.2, 2]) {
        b.box("metal", "#e3e6e8", s * 15.5, y, Z(t), 0.95, 2.5, 1.9);
        b.rectV("light", "#dcefff", Z(t), y + 0.95, s * 15.5 - s * 0.485, 1.5, 0.85, face);
        b.m("metal", DARK).box(s * 15.5 - s * 0.49, y + 0.9, Z(t), 0.04, 0.05, 1.6);
      }
      if (kind === "fab") b.box("metal", "#e06a20", s * 10.4, y, Z(3.5), 1.2, 1.7, 1.1), b.rectV("light", "#bfe6ff", s * 10.4, y + 0.8, Z(3.5) - in_ * 0.56, 0.8, 0.6, in_ > 0 ? 1 : 0);
      if (kind === "clinic") b.box("plaster", "#e9f2f5", s * 10.6, y, Z(3.5), 1.6, 1.2, 1), b.m("light", "#8fd8ff").box(s * 10.6, y + 1.2, Z(3.5), 0.6, 0.45, 0.06);
      b.npc(s * 12.4, Z(0.5), in_ > 0 ? 1 : 0, "Researcher", false, y, ["Goggles on past this line, please.", "We share everything here. That's the point of the place.", "Sixty-four fume hoods in this building. I counted."]);
    } else if (kind === "robot") {
      b.rectH("stripe", "#3d5a80", s * 12.5 - 1.8, Z(0.6) - 2, s * 12.5 + 1.8, Z(0.6) + 2, y + 0.012);
      for (const o of [-1, 1]) {
        const c = s * 12.5 + o, z = Z(0.6);
        b.box("metal", DARK, c, y, z, 0.5, 0.7, 0.5);
        b.beam("metal", "#e0702a", [c, y + 0.7, z], [c + o * 0.4, y + 1.5, z + 0.2], 0.18);
        b.beam("metal", "#e0702a", [c + o * 0.4, y + 1.5, z + 0.2], [c - o * 0.4, y + 1.7, z + 0.5], 0.14);
      }
      b.box("furn", "#40464d", s * 15.4, y, Z(0.5), 0.9, 0.76, 5);
      for (const t of [-1.2, 0.5, 2.2]) b.rectV("light", "#9fd0ff", Z(t), y + 0.95, out - s * 0.02, 1, 0.6, face);
      b.npc(s * 11, Z(2.6), s > 0 ? 2 : 3, "Engineer", false, y, ["It hands you the cup nine times out of ten.", "The prosthetic hand upstairs can feel. Really."]);
    } else {
      b.windows(za + 0.4, zb - 0.4, out, face, y + 0.9, 2, 1.8, 2.6);
      b.box("wood", WOOD, s * 12.5, y, Z(0.4), 1.3, 0.74, 3.4);
      for (const t of [-0.8, 0.4, 1.6]) for (const o of [-1, 1]) b.chair(s * 12.5 + o * 1.0, Z(t), o > 0 ? 3 : 2, kind === "books" ? "#7a2c4a" : "#3d5a80", y);
      const zw = i ? 18.12 : 17.88, dw: Dir = i ? 0 : 1; // the wall between the two rooms
      if (kind === "books") b.rectV("books", "#ffffff", s * 12.5, y, zw, 5, 2.3, dw, [0, 0, 2.5, 1]);
      else b.rectV("panel", "#ffffff", s * 12.5, y + 1, zw, 3.2, 1.6, dw, [0.004, 0.754, 0.246, 0.996]);
    }
  });
}

function susi(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  const levels = LV;
  b.base = 0.6;
  b.below = FH;
  b.holes.push({ x0: PX, x1, z0: Z1, z1: d });
  // the shell by hand: the entrance floor stops at the café pit, whose walls go a storey further down
  b.rectH("terrazzo", "#efefec", x0, 0, x1, Z1, 0);
  b.rectH("terrazzo", "#efefec", x0, Z1, PX, d, 0);
  b.rectH("terrazzo", "#e6e1d8", PX, Z1, x1, d, LY);
  b.rectH("plaster", "#fbfbfa", x0, 0, x1, d, H, false);
  b.wallV("plaster", W, x0, x1, 0, H, 0, 0);
  b.wallV("plaster", W, x0, x1, 0, H, d, 1);
  b.wallV("slat", WOOD, PX, x1, LY, 0, d, 1); // below the street: blond slats under the MLK glass
  b.wallV("plaster", W, 0, d, 0, H, x0, 2);
  b.wallV("plaster", W, 0, d, 0, H, x1, 3);
  b.wallV("plaster", W, Z1, d, LY, 0, x1, 3);
  b.wallV("plaster", W, PX, x1, LY, 0, Z1, 0);
  b.wallV("plaster", W, Z1, d, LY, 0, PX, 2);
  const T = 1.5;
  b.collide(x0 - T, x1 + T, -T, 0, -T, Z1);
  b.collide(x0 - T, PX, -T, 0, Z1, d + T);
  b.collide(PX, x1 + T, LY - T, LY, Z1, d + T);
  b.collide(PX, x1, LY - T, 0, Z1 - T, Z1);
  b.collide(PX - T, PX, LY - T, 0, Z1, d);
  b.collide(x0 - T, x1 + T, H, H + T, -T, d + T);
  b.collide(x0 - T, x0, -T, H + T, -T, d + T);
  b.collide(x1, x1 + T, LY - T, H + T, -T, d + T);
  b.collide(x0 - T, x1 + T, -T, H + T, -T, 0);
  b.collide(x0 - T, x1 + T, LY - T, H + T, d, d + T);
  // ---- glass, floor by floor: bronze to the quad, white to MLK
  b.late.push(() => {
    const back = b.exits.find((e) => Math.abs(e.z - d) < 0.5);
    for (const y of levels) {
      const top = y > TOP - 1 ? H - 0.15 : y + FH - TH;
      if (y) b.curtain(x0 + 0.4, x1 - 0.4, 0, 0, y + 0.1, top, 1.6, "#6b5540", 3.9, y);
      else for (const [a, c] of [[x0 + 0.4, -2], [2, x1 - 0.4]]) b.curtain(a, c, 0, 0, 0.1, top, 1.6, "#6b5540", 3.9);
      if (y || !back) b.curtain(x0 + 0.4, x1 - 0.4, d, 1, y + 0.1, top, 1.6, "#f2f4f5", 3.9, y);
      else for (const [a, c] of [[x0 + 0.4, back.x - 1.3], [back.x + 1.3, x1 - 0.4]]) if (c - a > 0.6) b.curtain(a, c, d, 1, 0.1, top, 1.6, "#f2f4f5", 3.9);
    }
  });
  b.doors(0, 0, 0, 3.4, 2.7, "#6b5540");
  b.m("metal", "#6b5540").box(0, 2.85, 0.08, 4, FH - TH - 2.85, 0.1);
  // skylight over the atrium
  b.rectH("light", "#b4d4f2", -VX, Z0, VX, Z1, H - 0.03, false);
  for (let z = Z0; z <= Z1; z += 3) b.m("metal", "#f7f7f5").box(0, H - 0.4, z, VX * 2, 0.4, 0.14);
  for (const x of [-2, 2]) b.m("metal", "#f7f7f5").box(x, H - 0.3, 18, 0.1, 0.3, Z1 - Z0);
  for (let z = Z0 + 2; z < Z1; z += 4) for (const x of [-3, 3]) b.light(x, z, 8, 0.3, false, H);

  // ---- floors, columns, rails
  // the stair from level L to L + 1 runs up one side of the atrium, the next one up the other
  const side = (L: number): 1 | -1 => (L % 2 === 0 ? -1 : 1);
  for (let L = 1; L < LV.length; L++) {
    const y = LV[L], arr = side(L - 1), dep = L < LV.length - 1 ? side(L) : 0;
    for (const [xa, za, xb, zb] of [[x0, 0, x1, Z0], [x0, Z1, x1, d], [x0, Z0, -VX, Z1], [VX, Z0, x1, Z1]]) b.slab("terrazzo", "#efefec", xa, za, xb, zb, y, TH, W);
    // blond slats under the Forum's and the lounge's ceilings
    b.rectH("slat", WOOD, x0, 0.12, x1, Z0 - 0.1, y - TH - 0.01, false);
    b.rectH("slat", WOOD, x0, Z1 + 0.1, x1, d - 0.12, y - TH - 0.01, false);
    b.rail(dep < 0 ? -3.5 : -VX, Z0, dep > 0 ? 3.5 : VX, Z0, y, "bars", DARK);
    b.rail(-VX, Z1, -2.2, Z1, y, "bars", DARK);
    b.rail(2.2, Z1, VX, Z1, y, "bars", DARK);
    for (const s of [-1, 1]) {
      const x = s * VX, a = dep === s ? 11 : Z0;
      if (arr === s) b.rail(x, a, x, 19.5, y, "bars", DARK), b.rail(x, 22, x, Z1, y, "bars", DARK);
      else b.rail(x, a, x, Z1, y, "bars", DARK);
    }
    // the landing where the stair from below arrives
    b.slab("wood", WOOD, Math.min(arr * 3.5, arr * VX), 19.5, Math.max(arr * 3.5, arr * VX), 22, y, TH, W);
    b.rail(arr * 3.5, 19.5, arr * 3.5, 22, y, "bars", DARK);
    b.rail(Math.min(arr * 3.5, arr * VX), 22, Math.max(arr * 3.5, arr * VX), 22, y, "bars", DARK);
    // and the floor the next one starts from
    if (dep) {
      b.slab("wood", WOOD, Math.min(dep * 3.5, dep * VX), Z0, Math.max(dep * 3.5, dep * VX), 11, y, TH, W);
      b.rail(dep * 3.5, Z0, dep * 3.5, 11, y, "bars", DARK);
    }
  }
  for (const x of [-VX, VX]) for (const z of [Z0, 18, Z1]) b.cyl("plaster", W, x + Math.sign(x) * 0.3, 0, z, 0.26, H, 0.26, 14);
  // ---- the stairs: blond wood, black bars, open underneath above the first
  for (let L = 0; L < LV.length - 1; L++) {
    const s = side(L);
    b.stairs(Math.min(s * 5.9, s * 3.5), Math.max(s * 5.9, s * 3.5), 11, 19.5, LV[L], LV[L + 1], 0, "wood", WOOD, "bars", DARK, L > 0);
  }
  b.hang("Stairs up", "Labs on both sides", -4.7, 2.9, 10.6, 1.8, "x", "#ffffff", "#0a304e", 4.2);

  // ---- the art wall, floor to skylight, with the elevators behind it
  b.box("slat", WOOD, 0, 0, 26.2, 4.4, H - 0.4, 1.5);
  const tint = ["#c98f4e", "#f0dcb8", "#0a304e", "#9c6a34", "#4a7fb0", "#e9c992", "#b5472c"];
  for (let i = 0; i < 80; i++) {
    const w = 0.3 + b.r() * 0.55, hh = 0.3 + b.r() * 1.1;
    b.m("wood", tint[Math.floor(b.r() * tint.length)]).box((b.r() - 0.5) * 3.5, 2.6 + b.r() * (H - 5.2), 25.42, w, hh, 0.06 + b.r() * 0.1);
  }
  levels.forEach((y, i) => {
    for (const x of [-0.95, 0.95]) b.lift(x, 26.96, 0, y, "The lifts are for lab carts and key cards. Take the wood stairs.");
    b.sign(`Floor ${i + 1}`, "", "#ffffff", "#0a304e", 0, y + 2.65, 26.96, 1.6, 0);
  });

  // ---- floor 1: the Forum, a living room behind the quad glass
  b.hang(name, "Interdisciplinary research", 0, 3.0, 5.6, 4.6, "x", "#ffffff", "#0a304e", FH - TH);
  b.rectH("carpet", "#5b7386", -13.4, 2.2, -4.4, 7.6, 0.01);
  couch(b, -9, 7, 4.2, 1, 0, "#3d5a80");
  couch(b, -9, 2.6, 4.2, 0, 0, "#8a9aa6");
  couch(b, -12.6, 4.8, 2, 2, 0, "#d8893f");
  b.rtable(-9.9, 4.8, 0.6, 0.42, "#f7f7f5");
  b.rtable(-8, 4.8, 0.6, 0.42, "#f7f7f5");
  // the blond wall with its screens and ring lights; ivy on the other end
  b.wallV("slat", WOOD, 0.3, Z0 - 0.2, 0, FH - TH, x1 - 0.04, 3);
  for (const z of [2.6, 6.2]) b.panel(3, z, 1.2, x1 - 0.06, 2.4, 1.35, 3, "#111");
  b.rectV("fabric", "#4b8a43", 4.6, 0.4, x0 + 0.05, 6, 3, 2);
  for (let i = 0; i < 60; i++) b.ball("fabric", ["#3b7538", "#5fa052", "#4b8a43"][i % 3], x0 + 0.1, 0.5 + b.r() * 2.8, 1.7 + b.r() * 5.8, 0.16, 0.2, 0.26, 5);
  for (const [x, z, f] of [[6.4, 3, 2], [10.2, 3, 3], [6.4, 6.4, 2], [10.2, 6.4, 3]] as [number, number, Dir][]) couch(b, x, z, 1.1, f, 0, f === 2 ? "#4a7fb0" : "#d8893f");
  for (const z of [3, 6.4]) b.rtable(8.3, z, 0.55, 0.42, "#f7f7f5");
  for (const [x, z] of [[-9, 4.8], [8.3, 4.7]]) {
    b.arc("light", "#fff6e2", x, z, 1.5, 0, Math.PI * 2, 3.3, 3.38, 0.1, false, 26);
    for (const o of [-1.5, 1.5]) b.m("metal", "#d4d8dc").box(x + o, 3.38, z, 0.02, 0.6, 0.02);
  }
  for (const x of [-9, 0, 9]) for (const z of [2.4, 6.6]) b.light(x, z, 5, 0.3, false, FH - TH);
  b.npc(-9, 2.35, 0, student(b), true, 0, ["It opened in October. Still smells new.", "This is the Forum. Nobody has class in here, so it's always free."]);
  b.npc(3.2, 6.8, 1, "Greeter", false, 0, ["Coffee's a floor down, by the MLK windows.", "Walk up the wood stairs and look down. That's the view.", "Five floors, and half of them won't let me in."]);
  greenery(b, 4.2, 1.2, 0);
  greenery(b, -4, 1.2, 0);

  // ---- the atrium floor
  b.rectH("terrazzo", "#dfe2e1", -3, 11.5, 3, 24.8, 0.005);
  for (const [x, z] of [[0, 13], [1.6, 16.4], [-1.4, 19.6], [1.2, 22.6]]) tables(b, x, z, 0, "#f2f2f0");
  b.npc(-0.85, 13, 2, student(b), true, 0, ["Look up. It goes all the way to the sky.", "I'm waiting for a centrifuge. Forty minutes."]);
  for (const [x, z] of [[4.4, 12.5], [4.4, 21.5]]) greenery(b, x, z, 0);
  for (const x of [-7.5, 7.5]) for (const y of levels) for (let z = 11; z < Z1; z += 5) {
    const h = y > TOP - 1 ? H : y + FH - TH;
    b.light(x, z, 4, 0.26, false, h);
    b.m("light", "#fffaf0").box(x, h - 0.03, z, 0.16, 0.02, 3.4);
  }

  // ---- the café, a floor down on the MLK side: a wood stair along the pit's front wall, a counter on the
  // left wall, tables under two storeys of glass. Up top, a rail round the pit and a lounge on the other side.
  b.stairs(PX, 10.7, Z1 + 0.1, Z1 + 1.7, LY, 0, 3, "wood", WOOD, "bars", DARK, true);
  b.rail(PX, Z1, 9, Z1, 0, "bars", DARK);
  b.rail(PX, Z1 + 1.75, PX, d - 0.2, 0, "bars", DARK);
  b.hang("Café", "Lower level · MLK Drive", 0.2, 2.4, Z1 + 0.9, 2.6, "z", "#ffffff", "#1f3a4a", FH - TH);
  const cx = 14.2;
  b.box("slat", WOOD, cx, LY, 31, 0.8, 1.05, 4.6);
  b.m("marble", "#f7f7f5").box(cx - 0.05, LY + 1.05, 31, 0.95, 0.06, 4.8);
  b.box("wood", "#a5713f", x1 - 0.32, LY, 31, 0.6, 0.95, 5);
  b.m("wood", "#a5713f").box(x1 - 0.2, LY + 1.6, 31, 0.36, 0.04, 5);
  for (let i = 0; i < 9; i++) b.cyl("plaster", ["#f4f2ec", "#1f3a4a", "#c98f4e"][i % 3], x1 - 0.2, LY + 1.64, 28.9 + i * 0.5, 0.05, 0.14, 0.05, 8, false);
  b.box("plaster", "#1f3a4a", x1 - 0.15, LY + 2.5, 31, 0.3, 1.1, 6.4, false);
  b.sign("Caribou Coffee", "", "#ffffff", "#1f3a4a", 31, LY + 2.7, x1 - 0.32, 4, 3);
  b.box("metal", "#c9ced2", cx, LY + 1.11, 29.6, 0.5, 0.5, 0.9, false);
  b.m("light", "#fff3dc").box(cx - 0.3, LY + 1.11, 32.4, 0.4, 0.42, 1.2);
  b.npc(15, 30.6, 3, "Barista", false, LY, ["Medium roast? It's the only roast before ten.", "The street's right there, through the doors upstairs."]);
  b.stations.push({ kind: "coffee", x: 12.9, z: 31, y: LY, r: 1.8, label: "Get a coffee" });
  for (const [x, z] of [[4.4, 31.6], [7.4, 32.7], [7.6, 30.2], [10.6, 31.6]]) tables(b, x, z, LY, "#3d5a80");
  couch(b, PX + 0.65, 31.5, 3, 2, LY, "#d8893f");
  b.plant(12.4, 33.3, 1.2, LY);
  b.plant(PX + 0.6, 29.2, 1, LY);
  b.npc(7.6 - 0.85, 30.2, 2, student(b), true, LY, ["The café is down here because the street is.", "Best light in the building, this time of day."]);
  for (const [x, z] of [[5, 30.8], [9, 30.8], [13, 30.8], [5, 33], [9, 33], [13, 33]]) {
    b.cyl("metal", "#2a2d31", x, 0.6, z, 0.008, FH - TH - 0.6, 0.008, 4, false);
    b.cyl("light", "#ffe2b0", x, 0.35, z, 0.16, 0.25, 0.05, 12, false);
    b.light(x, z, 4.2, 0.26, false, 0.4);
  }
  // the lounge on the right of the pit, at the entrance level
  for (const [x, z] of [[-13, 30.5], [-10, 31.6], [-7.2, 29.6], [-3.4, 32]]) tables(b, x, z, 0, "#3d5a80");
  couch(b, -14.6, 28, 2, 2, 0, "#d8893f");
  for (const y of levels) for (const x of [-11, 0, 11]) if (y || x < 0) b.light(x, 30.5, 5, 0.3, false, y > TOP - 1 ? H : y + FH - TH);

  // ---- floors 2 and 3: lounges at both ends, so each one is a loop
  for (const y of LV.slice(1)) {
    const c = [["#3d5a80", "#d8893f"], ["#8a3b52", "#d8b04a"], ["#2f6b5a", "#d8893f"], ["#5a4a8a", "#e0b04a"]][LV.indexOf(y) - 1];
    couch(b, -11, 2.2, 3.4, 0, y, c[0]);
    couch(b, -13.6, 5, 2, 2, y, c[1]);
    couch(b, 11, 2.2, 3.4, 0, y, c[1]);
    b.rtable(-11, 4.4, 0.6, 0.42, "#f7f7f5", y);
    b.rtable(11, 4.4, 0.6, 0.42, "#f7f7f5", y);
    for (const x of [-5, 0, 5]) tables(b, x, 2.4, y, "#f2f2f0");
    for (const x of [-10, -5, 5, 10]) tables(b, x, 31.2, y, "#3d5a80");
    couch(b, -14, 28.4, 2.2, 2, y, c[0]);
    couch(b, 14, 28.4, 2.2, 3, y, c[1]);
    greenery(b, -15, 1, y);
    greenery(b, 15, 33, y);
    for (const x of [-9, 0, 9]) b.light(x, 4.5, 5, 0.3, false, y > TOP - 1 ? H : y + FH - TH);
    b.npc(5.85 - 1.7, 2.4, 2, student(b), true, y, ["You can see the whole engineering quad from here.", "Best seat in the building. Don't tell anyone."]);
    for (const x of [x0, x1]) b.windows(0.6, Z0 - 0.4, x, x < 0 ? 2 : 3, y + 0.9, 2, 1.8, 2.8);
  }
  b.hang("Labs", "Precision Diagnostics · Molecular Therapeutics", -7.5, FH + 2.6, 22.6, 2.6, "x", "#ffffff", "#0a304e", FH * 2 - TH);
  b.hang("Nord Family Floor", "NeuroTechnology · Humanities", 7.5, FH * 2 + 2.7, 22.6, 2.6, "x", "#ffffff", "#0a304e", FH * 3 - TH);
  b.hang("Labs", "Biomanufacturing · Energy Materials", -7.5, FH * 3 + 2.6, 22.6, 2.6, "x", "#ffffff", "#0a304e", FH * 4 - TH);
  b.hang("Labs and offices", "Prosthetics · Computation", 7.5, FH * 4 + 2.7, 22.6, 2.6, "x", "#ffffff", "#0a304e", H);

  labs(b, -1, 0, [["Advanced Materials", "fab"], ["Manufacturing", "fab"]]);
  labs(b, 1, 0, [["Galm Electrochemical", "bench"], ["Shared Instruments", "clinic"]]);
  labs(b, -1, FH, [["Precision Diagnostics", "clinic"], ["Diagnostics Suite", "meet"]]);
  labs(b, 1, FH, [["Molecular Therapeutics", "bench"], ["Meeting Rooms", "meet"]]);
  labs(b, -1, FH * 2, [["Humanities Hub", "books"], ["Baker-Nord Center", "books"]]);
  labs(b, 1, FH * 2, [["NeuroTechnology", "clinic"], ["NeuroRobotics", "robot"]]);
  // floors four and five: which lab is where is a guess (no public floor guide for them)
  labs(b, -1, FH * 3, [["Biomanufacturing", "fab"], ["Cell Culture", "bench"]]);
  labs(b, 1, FH * 3, [["Energy Materials", "bench"], ["Imaging Core", "clinic"]]);
  labs(b, -1, FH * 4, [["Computation Lab", "meet"], ["Faculty Offices", "books"]]);
  labs(b, 1, FH * 4, [["Prosthetics Lab", "robot"], ["Seminar Room", "meet"]]);
  b.about("The Roger E. Susi Interdisciplinary Research Building opened on October 22, 2026: five floors of shared labs, where engineers, doctors and humanists work side by side.", 3);
}

export const ISEB: Plan = { rect: { x0: -16, x1: 16, d: 34 }, H: FH * 5, sub: "Interdisciplinary research", build: susi };
