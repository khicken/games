// Kelvin Smith Library. Layout from the library's own floor maps (case.stackmap.com floors 5 and 6) and the 2026
// campus tour panoramas: cafe to the right of the door, service desk ahead on the left, the round atrium with its
// curved white balconies straight ahead, the stair beyond it, Freedman Center and the commons at the far left.
import type { Builder } from "./kit";
import { student } from "./kit";
import type { V3 } from "../buildings-geo";
import type { Plan } from "./plans";

const F2 = 4.4; // second floor
const AX = 10, AZ0 = 13, AZ1 = 32, AR = 4.5; // atrium opening and its corner radius

/** The quarter of floor left over inside a rounded corner of the opening. */
function fillet(b: Builder, cx: number, cz: number, sx: number, sz: number) {
  const n = 7, r = AR;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * (Math.PI / 2), c = ((i + 1) / n) * (Math.PI / 2);
    const P = (q: number, y: number): V3 => [cx + sx * Math.cos(q) * r, y, cz + sz * Math.sin(q) * r];
    const K = (y: number): V3 => [cx + sx * r, y, cz + sz * r];
    b.m("stripe", "#cfc7be").triOut(P(a, F2), P(c, F2), K(F2), 0, 1, 0, [P(a, 0)[0], P(a, 0)[2], P(c, 0)[0], P(c, 0)[2], K(0)[0], K(0)[2]]);
    b.m("plaster", "#f2f1ee").triOut(P(a, F2 - 0.5), P(c, F2 - 0.5), K(F2 - 0.5), 0, -1, 0);
    // strips of floor you can stand on
    const x0 = P(a, 0)[0], x1 = P(c, 0)[0];
    b.collide(x0, x1, F2 - 0.5, F2, P(c, 0)[2], cz + sz * r);
  }
  const f = sx > 0 ? 0 : sz * Math.PI, to = (sz * Math.PI) / 2;
  b.arc("plaster", "#f7f6f3", cx, cz, r, f, to, F2 - 0.75, F2 + 1.0, 0.16);
  b.arc("metal", "#e8eaec", cx, cz, r, f, to, F2 + 1.06, F2 + 1.12, 0.1, false);
}

function pc(b: Builder, x: number, z: number, face: 0 | 1) {
  const s = face === 0 ? 1 : -1; // screen faces the sitter at z + s
  b.m("metal", "#22262a").box(x, 0.78, z, 0.2, 0.12, 0.14);
  b.m("metal", "#22262a").box(x, 0.9, z, 0.56, 0.36, 0.04);
  b.rectV("art", "#ffffff", x, 0.92, z + s * 0.025, 0.52, 0.32, face, [0.754, 0.504, 0.996, 0.746]);
  b.m("metal", "#2a2e33").box(x, 0.76, z + s * 0.28, 0.42, 0.02, 0.14);
}

function build(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.54;
  b.shell("stripe", "#cfc7be", "plaster", "#f1efe9");
  // ---- stone path: in from the door, then round the atrium
  b.rectH("tile", "#cfcbc2", -2.6, 0, 2.6, AZ0 + 3, 0.004);
  b.disc("tile", "#cfcbc2", 0, 22, 9.6, 0.004, 6.6);
  // ---- second floor plate around the atrium
  const fl = (ax: number, az: number, bx: number, bz: number) => b.slab("stripe", "#cfc7be", ax, az, bx, bz, F2, 0.5, "#f7f6f3", "#f2f1ee");
  fl(x0, 0, x1, AZ0);
  fl(x0, AZ1, x1, d);
  fl(x0, AZ0, -AX, AZ1);
  fl(AX, AZ0, x1, AZ1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) fillet(b, sx * (AX - AR), sz < 0 ? AZ0 + AR : AZ1 - AR, sx, sz);
  const par = (xa: number, za: number, xb: number, zb: number) => {
    b.rail(xa, za, xb, zb, F2, "wall", "#f7f6f3", 1.0);
    b.m("metal", "#e8eaec").box((xa + xb) / 2, F2 + 1.06, (za + zb) / 2, Math.abs(xb - xa) + 0.1, 0.06, Math.abs(zb - za) + 0.1);
  };
  par(-AX, AZ0 + AR, -AX, AZ1 - AR);
  par(AX, AZ0 + AR, AX, AZ1 - AR);
  par(-AX + AR, AZ0, AX - AR, AZ0);
  par(-0.9, AZ1, AX - AR, AZ1); // the gap at x -5.5 .. -0.9 takes the stair
  // ---- the stair, ahead and a little right
  b.stairs(-5.4, -1.0, AZ1 - 10, AZ1, 0, F2, 0, "tile", "#d6d2ca", "wall", "#f7f6f3");
  // ---- atrium skylight and upper windows
  b.box("light", "#f4f8fb", 0, H - 0.1, (AZ0 + AZ1) / 2, 14, 0.05, 13, false);
  for (let i = -3; i <= 3; i++) b.m("metal", "#d8dcdf").box(i * 2, H - 0.2, (AZ0 + AZ1) / 2, 0.14, 0.14, 13);
  for (let i = -2; i <= 2; i++) b.m("metal", "#d8dcdf").box(0, H - 0.2, (AZ0 + AZ1) / 2 + i * 3, 14, 0.14, 0.14);
  for (let z = AZ0 + 2; z < AZ1; z += 4) for (const x of [-5, 0, 5]) b.light(x, z, 8, 0.2, false, H);
  // ---- round columns, some wrapped with photo banners
  for (const x of [-AX - 1.2, AX + 1.2, -20, 20])
    for (const z of [6, 14, 22.5, 31, 38]) {
      b.cyl("plaster", "#f6f5f1", x, 0, z, 0.42, F2 - 0.5, 0.42, 16);
      b.cyl("plaster", "#f6f5f1", x, F2, z, 0.36, H - F2, 0.36, 14);
      if (Math.abs(x) < 15 && z > 10 && z < 33) {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2, c = ((i + 1) / 16) * Math.PI * 2, r = 0.45;
          const u0 = 0.746 - ((i % 8) / 8) * 0.242, u1 = 0.746 - (((i % 8) + 1) / 8) * 0.242;
          b.m("art", "#ffffff").quad([x + Math.cos(c) * r, 1.0, z + Math.sin(c) * r], [x + Math.cos(a) * r, 1.0, z + Math.sin(a) * r], [x + Math.cos(a) * r, 2.7, z + Math.sin(a) * r], [x + Math.cos(c) * r, 2.7, z + Math.sin(c) * r], [u1, 0.754, u0, 0.754, u0, 0.996, u1, 0.996]);
        }
      }
    }
  // ---- front: the curved glass wall, seen from inside
  b.curtain(x0 + 1, -1.6, 0, 0, 0.1, F2 - 0.6, 1.5);
  b.curtain(1.6, x1 - 1, 0, 0, 0.1, F2 - 0.6, 1.5);
  b.curtain(x0 + 1, x1 - 1, 0, 0, F2 + 0.4, H - 0.4, 1.8, "#e4e7e9", 2.2, F2);
  b.windows(4, d - 3, x1, 3, 0.9, 2.4, 2.4, 4.2);
  b.windows(8, d - 3, x0, 2, 0.9, 2.4, 2.4, 4.2);
  b.windows(2, d - 3, x1, 3, F2 + 0.9, 2.6, 2.4, 4.2);
  b.windows(2, d - 3, x0, 2, F2 + 0.9, 2.6, 2.4, 4.2);
  // ---- ceilings' lights
  for (const [ax, bx, az, bz] of [[x0, x1, 0, AZ0], [x0, x1, AZ1, d], [x0, -AX, AZ0, AZ1], [AX, x1, AZ0, AZ1]]) {
    b.lightGrid(4.6, 5.2, 0.34, az, bz, ax, bx, F2 - 0.5);
    b.lightGrid(6, 6.5, 0.3, az, bz, ax, bx, H);
  }
  b.doors(0, 0, 0);
  b.sign("Kelvin Smith Library", "", "#ffffff", "#51606b", 0, 3.05, AZ0, 5.5, 1); // on the balcony edge over the path
  // ---- left of the door: laptop kiosk, garage lift
  b.box("metal", "#2d3238", 4.6, 0, 0.75, 1.5, 1.9, 0.8);
  b.sign("Laptop Kiosk", "", "#ffffff", "#1c5f9e", 4.6, 1.5, 1.16, 1.4, 0);
  b.box("plaster", "#e9e6df", 8.4, 0, 0.9, 3.4, F2 - 0.5, 1.8);
  b.lift(8.4, 1.8, 0);
  b.sign("Lot 29 Garage", "", "#ffffff", "#3a444c", 8.4, 2.45, 1.8, 1.9, 0);
  // ---- ahead on the left: the service center
  const sx = 12.5, sz = 19;
  b.arc("concrete", "#8d9094", sx, sz, 2.9, Math.PI * 0.62, Math.PI * 1.75, 0, 1.0, 0.5);
  b.arc("marble", "#f2efe8", sx, sz, 2.85, Math.PI * 0.6, Math.PI * 1.77, 1.0, 1.06, 0.8, false);
  b.hang("Service Center", "Ask us!", sx - 2, 2.75, sz - 2.2, 3.4, "x", "#ffffff", "#2b3036", F2 - 0.5);
  b.npc(sx - 0.8, sz - 0.6, 1, "Librarian", false, 0, ["Need a study room? You can book it online.", "The laptop kiosk is by the front door.", "Upstairs is quieter. Head up the big stair.", "The Freedman Center is past the computers, far left."]);
  b.m("metal", "#202326").box(sx - 1.9, 1.06, sz - 2.0, 0.5, 0.36, 0.05);
  b.shelfZ(x1 - 4, sz, 5, 1.9, 3);
  b.sign("Pickup Shelf", "", "#ffffff", "#51606b", sz, 2.05, x1 - 4.3, 1.8, 3);
  for (const o of [-1.1, 0.2]) {
    b.box("plaster", "#3c4248", sx - 6 + 3, 0, sz + 4 + o, 0.5, 1.1, 0.6);
    b.rectV("art", "#ffffff", sz + 4 + o, 1.12, sx - 3.26, 0.45, 0.4, 3, [0.004, 0.004, 0.246, 0.246]);
  }
  b.sign("Self Checkout", "", "#ffffff", "#1c5f9e", sz + 3.6, 1.7, sx - 3.3, 1.5, 3);
  // ---- right of the door: Cramelot Cafe
  const cx = -19;
  b.m("concrete", "#d8d4cc").box(cx, 0, 4.3, 14, 0.012, 8);
  b.box("slat", "#b98a58", cx, 0, 2.5, 6, 1.02, 0.7);
  b.box("marble", "#f4f2ee", cx, 1.02, 2.5, 6.2, 0.06, 0.9, false);
  b.m("metal", "#c0c4c8").box(cx - 1.8, 1.08, 2.35, 0.8, 0.5, 0.5);
  b.box("light", "#ffe3b4", cx + 1.6, 1.08, 2.5, 1.4, 0.32, 0.45, false);
  b.m("metal", "#2a2e33").box(cx + 0.2, 1.08, 2.5, 0.36, 0.34, 0.3);
  b.box("plaster", "#3a3f45", cx, 2.75, 1.9, 6.4, 0.7, 0.25, false);
  b.sign("Cramelot Cafe", "", "#ffffff", "#8d3a1f", cx, 2.75, 2.06, 5.2, 0);
  b.art(3, cx - 3.9, 1.5, 0.12, 1.3, 1.1, 0);
  b.box("wood", "#8a5f3c", cx - 4.6, 0, 1.6, 1.4, 1.9, 1.0);
  b.npc(cx, 1.5, 0, "Barista · Cramelot Cafe");
  b.stations.push({ kind: "coffee", x: cx, z: 3.7, y: 0, r: 1.9, label: "Order coffee" });
  for (const [x, z] of [[-24.5, 5.5], [-21.5, 7.6], [-16.5, 7.4], [-13.4, 5.2]]) b.cafe(x, z, "#b5532c", "#f0ece4", 4);
  // ---- further right: leisure reading, then the art gallery
  b.sign("Leisure Reading", "", "#ffffff", "#51606b", 13.2, 2.4, x0, 2.6, 2);
  b.shelfX(-23, 11.5, 6, 1.4);
  b.shelfX(-23, 14.2, 6, 1.4);
  b.easy(-17, 12, 2, "#4c6a88");
  b.easy(-13.6, 12, 3, "#b5532c");
  b.rtable(-15.3, 12, 0.45, 0.45, "#b9814d");
  b.hang("Art Gallery", "", -21, 2.9, 17.2, 2.8, "x", "#2b3036", "#f4f2ee", F2 - 0.5);
  for (const [x, z] of [[-24.6, 19.4], [-17.2, 19.4]]) {
    b.box("plaster", "#fafaf7", x, 0, z, 4, 3, 0.25);
    for (const o of [-1.1, 1.1]) {
      b.panel(x < -20 ? 4 + (o > 0 ? 1 : 0) : 8 + (o > 0 ? 1 : 0), x + o, 1.0, z - 0.125, 1.3, 1.3, 1);
      b.panel(x < -20 ? 6 + (o > 0 ? 1 : 0) : 10 + (o > 0 ? 1 : 0), x + o, 1.0, z + 0.125, 1.3, 1.3, 0);
    }
  }
  b.sofa(-21, 23.5, 3, 1, "#3c4148");
  b.sofa(-17.5, 25.5, 2.4, 3, "#b5532c");
  b.rtable(-21, 25.4, 0.6, 0.42, "#c89a66");
  b.potted(-12.2, 33.4, 1.3);
  b.potted(-25.6, 26.6, 1.3);
  // ---- far right back: Kulas Music Collection
  b.hang("Kulas Music Collection", "", -20, 2.9, 29.4, 4, "x", "#ffffff", "#5a3d7a", F2 - 0.5);
  for (let z = 31.5; z < d - 2; z += 2.5) b.shelfX(-21, z, 11, 2.1);
  // ---- straight ahead behind the stair: lifts, restrooms, collaboration rooms
  b.box("plaster", "#dcd8d0", 3.2, 0, 38, 8, H, 3);
  for (const x of [1.2, 3.2]) b.lift(x, 36.5, 1);
  b.sign("Elevators", "", "#ffffff", "#51606b", 2.2, 2.5, 36.5, 1.8, 1);
  for (const x of [1.2, 3.2]) b.lift(x, 36.5, 1, F2);
  b.sign("Restrooms", "", "#ffffff", "#51606b", 5.6, 2.3, 36.5, 1.5, 1);
  b.woodDoor(5.6, 36.5, 1, 1);
  for (let i = 0; i < 3; i++) {
    const xa = -13.5 + i * 4;
    b.partZ(xa, 39.5, d, [], "#e7e4dd", "plaster", F2 - 0.5);
    b.rectV("glass", "#cfe4ea", xa + 2.6, 0.05, 39.5, 2.4, 2.5, 1);
    b.collide(xa + 1.4, xa + 3.9, 0, 2.6, 39.45, 39.55);
    b.m("metal", "#3c4248").box(xa + 2, 2.55, 39.5, 4, 0.1, 0.1);
    b.m("metal", "#3c4248").box(xa + 1.35, 0, 39.5, 0.08, 2.6, 0.08);
    b.sign(`M0${i + 1}`, "", "#ffffff", "#51606b", xa + 0.75, 2.7, 39.5, 0.9, 1);
    b.table(xa + 2.1, 42, 1.8, 1, 0.74, "#c08a55", "furn");
    b.chair(xa + 1.6, 41.1, 0, "#2b2e33");
    b.chair(xa + 2.6, 41.1, 0, "#2b2e33");
    b.panel(0, xa + 2.1, 1, d, 2, 1.2, 1, "#9aa0a5");
  }
  b.partZ(-1.5, 39.5, d, [], "#e7e4dd", "plaster", F2 - 0.5);
  // ---- back left: Knowledge + Creativity Commons, and the Freedman Center beyond
  b.hang("Knowledge + Creativity Commons", "", 12.5, 2.8, 31.5, 5, "x", "#ffffff", "#2b3036", F2 - 0.5);
  for (const z of [34.2, 37.4, 40.6])
    for (const x of [11, 14.4]) {
      b.table(x, z, 3, 1.5, 0.75, "#c08a55", "furn");
      b.m("fabric", "#85898c").box(x, 0.75, z, 3, 0.42, 0.05);
      for (const o of [-0.75, 0.75]) {
        pc(b, x + o, z - 0.2, 1);
        pc(b, x + o, z + 0.2, 0);
        b.chair(x + o, z - 1.05, 0, "#26292d");
        b.chair(x + o, z + 1.05, 1, "#26292d");
      }
      if (b.r() < 0.6) b.npc(x - 0.75, z + 1.05 - 0.3, 1, student(b), true, 0, ["Three exams this week. Send help.", "These computers have all the engineering software.", "I've been here since 9 AM."]);
    }
  b.hang("Freedman Center for Digital Scholarship", "", 22.5, 2.8, 30.2, 6, "x", "#ffffff", "#1c5f9e", F2 - 0.5);
  b.art(13, 34, 1.3, x1, 2.2, 1.3, 3, "#1d2023");
  b.art(13, 40, 1.3, x1, 2.2, 1.3, 3, "#1d2023");
  for (const z of [33.5, 37, 40.5]) {
    b.table(22.4, z, 4, 1.2, 0.75, "#c08a55", "furn");
    for (const o of [-1.3, 0, 1.3]) {
      pc(b, 22.4 + o, z - 0.1, 0);
      b.chair(22.4 + o, z + 0.95, 1, "#26292d");
    }
  }
  // ---- left side: study tables along the windows
  for (const z of [5, 9, 13, 24.5, 28])
    for (const x of [16.5, 22.5]) {
      if (z < 6 && x < 18) continue;
      b.table(x, z, 2.8, 1.3, 0.75, "#c08a55", "furn");
      for (const o of [-0.8, 0.8]) {
        b.chair(x + o, z - 0.95, 0, "#26292d");
        b.chair(x + o, z + 0.95, 1, "#26292d");
      }
      if (b.r() < 0.35) b.npc(x - 0.8, z - 0.65, 0, student(b), true, 0, ["Finals week, the whole floor is full.", "Cramelot run? I'm buying.", "Try the second floor. Best views."]);
    }
  b.potted(6.8, 5.2, 1.2);
  // ---- second floor
  b.hang("Hatch Reading Room", "Special Collections", -20, F2 + 2.8, 20, 3.6, "z", "#ffffff", "#51606b", H);
  b.rectV("glass", "#cfe4ea", 22.5, F2 + 0.05, -15, 18, 2.8, 2);
  b.collide(-15.05, -14.95, F2, F2 + 3, 13.5, 31.5);
  for (let z = 13.5; z < 32; z += 3) b.m("wood", "#8a5f3c").box(-15, F2, z, 0.12, 2.9, 0.12);
  b.m("wood", "#8a5f3c").box(-15, F2 + 2.85, 22.5, 0.14, 0.14, 18);
  b.shelfZ(x0 + 0.4, 22, 16, F2, 2);
  for (const z of [16, 20, 24, 28]) {
    b.m("wood", "#9a6a40").box(-21.5, F2 + 0.7, z, 3.4, 0.06, 1.2);
    b.m("wood", "#7a5232").box(-21.5, F2, z, 2.6, 0.7, 0.2);
    b.collide(-23.2, -19.8, F2, F2 + 0.75, z - 0.6, z + 0.6);
    for (const o of [-0.9, 0.9]) b.chair(-21.5 + o, z - 0.95, 0, "#6b2f25", F2);
  }
  for (const z of [15, 18, 21, 24, 27, 30]) {
    b.m("furn", "#6b5a4a").box(22, F2, z, 7, 2.1, 0.6);
    for (const s of [0, 1] as const) b.rectV("books", "#ffffff", 22, F2 + 0.05, z + (s ? -0.305 : 0.305), 6.9, 1.95, s, [0, 0, 7, 1]);
    b.collide(18.5, 25.5, F2, F2 + 2.1, z - 0.3, z + 0.3);
  }
  for (const x of [-22, -17, -12, 8, 13, 18, 23])
    for (const z of [4, 9]) {
      b.m("furn", "#c08a55").box(x, F2 + 0.7, z, 2.4, 0.06, 1.2);
      b.m("metal", "#5a5f66").box(x, F2, z, 1.6, 0.7, 0.08);
      b.collide(x - 1.2, x + 1.2, F2, F2 + 0.75, z - 0.6, z + 0.6);
      b.chair(x - 0.5, z + 0.95, 1, "#26292d", F2);
      b.chair(x + 0.5, z - 0.95, 0, "#26292d", F2);
    }
  for (const [x, z] of [[-18, 35.5], [-12, 35.5], [14, 35.5], [20, 35.5]]) {
    b.m("fabric", "#4c6a88").box(x, F2, z, 2.4, 0.42, 0.9);
    b.m("fabric", "#4c6a88", 0.85).box(x, F2 + 0.42, z + 0.4, 2.4, 0.45, 0.14);
    b.collide(x - 1.2, x + 1.2, F2, F2 + 0.42, z - 0.45, z + 0.45);
    b.stations.push({ kind: "sit", x, z: z - 0.5, y: F2, r: 0.9, label: "Sit", yaw: 0 });
  }
  b.sign("Classroom 215", "", "#ffffff", "#51606b", 12, F2 + 2.4, d, 2, 1);
  b.woodDoor(12, d, 1, 1.1, 2.15, F2);
  b.sign("KSL Administration", "", "#ffffff", "#51606b", -14, F2 + 2.4, d, 2.4, 1);
  b.woodDoor(-14, d, 1, 1.1, 2.15, F2);
  b.sign("Quiet study", "", "#ffffff", "#51606b", 0, F2 + 2.4, d, 2, 1);
  b.about("Kelvin Smith Library opened in 1996. Its Freedman Center helps with digital scholarship, from scanning film to making maps.", 2.9);
}

export const KSL: Plan = { rect: { x0: -28, x1: 27, d: 44 }, H: 9.2, sub: "Library", build };
