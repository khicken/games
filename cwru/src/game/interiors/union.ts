// Student life and Weatherhead: Tinkham Veale University Center, Thwing Center, the Peter B. Lewis Building.
// References: the 2026 campus tour panoramas (youvisit.com/tour/case) and the Student Centers room photos
// (case.edu/studentlife/studentcenters). Remember: coming in, right is -x.
import type { Builder } from "./kit";
import { student } from "./kit";
import type { Plan } from "./plans";


// ---- Tinkham Veale ------------------------------------------------------------------------------

function tink(b: Builder) {
  const { x0, x1, d, H } = b;
  const M = 4.2; // mezzanine
  b.base = 0.58;
  b.shell("terrazzo", "#f0ebe0", "plaster", "#f6f5f2", "plaster", "#fbfaf8");
  // cobalt terrazzo along the glass, dark diagonal bands in the cream
  b.rectH("terrazzo", "#2f58b4", x0, 0, x0 + 4.6, d, 0.004);
  for (let k = 0; k < 4; k++) {
    const z = 10 + k * 4;
    b.m("terrazzo", "#5b5f66").quad([x0 + 4.6, 0.006, z], [x0 + 4.6, 0.006, z + 0.7], [8, 0.006, z - 5.3], [8, 0.006, z - 6], [0, 0, 0, 1, 12, 1, 12, 0]);
  }
  // the field side is all glass
  b.curtain(0.4, d - 0.4, x0, 2, 0.1, H - 0.3, 1.7, "#f2f4f5", 2.9);
  b.curtain(x0 + 0.5, -1.7, 0, 0, 0.1, H - 0.3, 1.7, "#f2f4f5", 2.9);
  b.curtain(1.7, 8, 0, 0, 0.1, 4, 1.6, "#f2f4f5", 2);
  for (let z = 3; z < d; z += 5.2) b.cyl("plaster", "#f7f6f4", x0 + 5, 0, z, 0.36, H, 0.36, 16);
  // sculpted ceiling: stepped white trays
  for (const [k, y] of [[0, H - 0.35], [1, H - 0.7]] as [number, number][]) {
    const w = 3 - k;
    b.arc("plaster", "#f4f3f0", -3, 12, 9 + k * 3.2, 0, Math.PI * 2, y, H, w * 0.5, false, 36);
    b.arc("light", "#eaf2ff", -3, 12, 9 + k * 3.2 - w * 0.28, 0, Math.PI * 2, y + 0.06, y + 0.1, 0.06, false, 36);
  }
  for (let x = x0 + 3; x < 8; x += 3.4) for (let z = 2.5; z < d - 7; z += 3.4) b.light(x, z, 5, 0.22, false), b.m("light", "#fffaf0").box(x, H - 0.03, z, 0.28, 0.02, 0.28);
  // ---- Koch lobby
  b.doors(0, 0, 0, 3.4, 2.6, "#50565c");
  b.disc("carpet", "#2f5f9e", -5.6, 5.6, 2.9, 0.008);
  b.arc("fabric", "#8f9499", -5.6, 5.6, 2.2, Math.PI * 0.05, Math.PI * 0.95, 0, 0.42, 0.8);
  b.arc("fabric", "#7f8489", -5.6, 5.6, 2.55, Math.PI * 0.05, Math.PI * 0.95, 0.42, 0.85, 0.16, false);
  b.rtable(-5.6, 5.4, 0.6, 0.42, "#f4f3ef");
  for (const [x, z, f] of [[-7.4, 4.2, 2], [-3.8, 4.2, 3]] as [number, number, 2 | 3][]) b.easy(x, z, f, "#9cc23a");
  // the video wall on its grey stone pier, left of the doors
  b.box("concrete", "#9a9b9c", 6.2, 0, 9.2, 4.4, H, 0.8);
  b.art(1, 6.2, 1.3, 8.8, 3.6, 2.5, 1, "#15181b");
  b.sign("Tinkham Veale University Center", "", "#ffffff", "#0a304e", 6.2, 4.3, 8.79, 3.8, 1);
  b.npc(3.2, 8.2, 1, "Welcome desk", false, 0, ["Food's at the back, under the mezzanine.", "Sit on the big steps. Everybody does.", "That mural is called Cavern. It's two storeys tall.", "Student orgs are upstairs."]);
  b.box("plaster", "#f6f5f2", 3.2, 0, 7.3, 2.2, 1.05, 0.6);
  b.m("wood", "#d0a26a").box(3.2, 1.05, 7.3, 2.4, 0.06, 0.8);
  // Koch stair along the glass, white with a solid side
  b.stairs(x0 + 0.5, x0 + 2.9, d - 18.5, d - 8, 0, M, 0, "plaster", "#f2f1ee", "wall", "#fafaf8");
  b.sign("Bud & Katie Koch Lobby", "", "#51606b", "#fafaf8", d - 16.2, 0.5, x0 + 2.97, 2.6, 2);
  // ---- mezzanine: along the back and the left
  b.slab("stripe", "#c8c2ba", x0, d - 8, x1, d, M, 0.6, "#fafaf8", "#f6f5f2");
  b.slab("stripe", "#c8c2ba", 12, 8, x1, d - 8, M, 0.6, "#fafaf8", "#f6f5f2");
  b.rail(x0 + 3, d - 8, 12, d - 8, M, "glass", "#e8eaec");
  b.rail(12, 8, 12, 13, M, "glass", "#e8eaec");
  b.rail(12, 18.4, 12, d - 8, M, "glass", "#e8eaec");
  b.rail(12, 8, x1, 8, M, "glass", "#e8eaec");
  b.sign("Kent H. & Thelma G. Smith Commons", "", "#51606b", "#fafaf8", -4, M - 0.68, d - 8, 6.4, 1);
  b.m("light", "#dfeaff").box(-5, M - 0.66, d - 8.1, 30, 0.05, 0.1);
  // ---- forum steps: blond seating tiers with a stair beside them, climbing left to the mezzanine
  const n = 10, sx0 = 2.4, tw = (12 - sx0) / n;
  for (let i = 0; i < n; i++) {
    const h = ((i + 1) * M) / n;
    const x = sx0 + i * tw;
    b.box("wood", "#e6c79a", x + tw / 2, 0, 13.0 + 2.7, tw, h, 5.4);
    b.m("furn", "#c09868").box(x + 0.03, h - 0.05, 15.7, 0.06, 0.05, 5.4);
    if (i > 0) for (const z of [13.07, 18.33]) b.rail(x, z, x + tw, z, h, "wall", "#fafaf8", 0.85);
    if (i > 0 && i < 9) for (const z of [14, 15.4, 16.8, 18]) b.stations.push({ kind: "sit", x: x + 0.3, z, y: h, r: 0.8, label: "Sit", yaw: Math.PI / 2 });
  }
  b.npc(sx0 + 2.4 * tw, 14.2, 3, student(b), true, (2 * M) / n + 0.02, ["The steps are the best seat on campus.", "Waiting for my Choolaah order.", "You can see the whole field from here."]);
  b.npc(sx0 + 4.4 * tw, 17, 3, student(b), true, (4 * M) / n + 0.02, ["I have class in ten minutes. I'm not moving.", "Study group's on its way."]);
  b.rail(sx0, 13, 12, 13, 0, "wall", "#fafaf8", 0.5);
  // ---- Cavern, the zigzag mural, two storeys of the end wall
  b.rectV("art", "#ffffff", 14, M, x1 - 0.05, 12, H - M, 3, [0.004, 0.754, 0.246, 0.996]);
  b.rectV("art", "#ffffff", 5.5, 0, x1 - 0.05, 8, H, 3, [0.004, 0.754, 0.246, 0.996]);
  // ---- food under the mezzanine
  const stalls: [string, string, string][] = [["PK@CWRU", "#2f3f8f", "A plate of everything. Worth the line."], ["Med23", "#2f7f8a", "A grain bowl with extra hummus."], ["Choolaah", "#b5472c", "Chicken tikka and warm naan."], ["Dunkin'", "#d8662c", "An iced coffee and a munchkin for the road."]];
  stalls.forEach(([nm, c, txt], i) => {
    const x = x0 + 6.5 + i * 7.6;
    b.box("tile", c, x, 0, d - 2.8, 5, 1.0, 0.8);
    b.box("marble", "#f7f5f1", x, 1.0, d - 2.8, 5.2, 0.06, 1, false);
    b.box("light", "#ffe9c4", x + 1, 1.06, d - 2.8, 2, 0.3, 0.5, false);
    b.box("plaster", c, x, 2.5, d - 3.2, 5.6, 0.8, 0.3, false);
    b.sign(nm, "", "#ffffff", c, x, 2.56, d - 3.35, 4.6, 1);
    b.rectV("tile", "#e9e6df", x, 0, d - 0.04, 5.8, 3.4, 1);
    b.art(3, x, 1.9, d - 0.04, 3.4, 1.1, 1);
    b.npc(x - 0.8, d - 1.6, 1, `Cook · ${nm}`);
    b.light(x, d - 3.2, 4, 0.35, true, M - 0.6);
    b.stations.push({ kind: "toast", x, z: d - 3.9, y: 0, r: 1.7, label: "Order food", text: txt, icon: "🍽️" });
  });
  for (let x = x0 + 4; x < x1 - 1; x += 5) b.light(x, d - 6, 4.5, 0.3, true, M - 0.6);
  for (let z = 10; z < d - 8; z += 4) b.light(16, z, 4.5, 0.3, true, M - 0.6);
  // ---- tables
  for (const [x, z] of [[-13, 9.5], [-9.2, 11.2], [-13.4, 13.6], [-9.4, 15.6], [-5, 13.2], [-5.4, 17], [-1.4, 11.5], [-1.2, 15.8], [-13, 17.6]]) {
    b.cafe(x, z, b.r() < 0.5 ? "#e9ebec" : "#8d9297", "#f7f6f3", 4, true);
    if (b.r() < 0.5) b.npc(x - 0.6, z, 2, student(b), true, 0, ["Tink at noon is chaos.", "Meeting my lab group here.", "Is that seat taken? Kidding, sit."]);
  }
  // under the left mezzanine: soft seating and club posters
  b.sofa(16, 11, 3, 0, "#3c6aa8");
  b.sofa(18.4, 14, 3, 3, "#9cc23a");
  b.rtable(16, 13, 0.6, 0.42, "#f4f3ef");
  b.art(6, 20, 1.2, x1, 2, 2, 3, "#3a3f45");
  b.potted(10.4, 8.6, 1.3);
  b.potted(x0 + 6, 2, 1.3);
  // upstairs: lounge chairs and meeting rooms
  for (const x of [-15, -9, -3, 3]) {
    b.m("fabric", "#3c6aa8").box(x, M, d - 5.5, 1.8, 0.42, 0.85);
    b.m("fabric", "#3c6aa8", 0.85).box(x, M + 0.42, d - 5.1, 1.8, 0.45, 0.14);
    b.collide(x - 0.9, x + 0.9, M, M + 0.45, d - 5.9, d - 5);
    b.stations.push({ kind: "sit", x, z: d - 6, y: M, r: 0.9, label: "Sit", yaw: 0 });
  }
  for (const [x, t] of [[-12, "Student Organizations"], [-2, "Meeting Rooms"], [8, "Media Board"]] as [number, string][]) {
    b.woodDoor(x, d, 1, 1.1, 2.15, M);
    b.sign(t, "", "#ffffff", "#51606b", x, M + 2.35, d, 2.2, 1);
  }
  b.lightGrid(6, 6.5, 0.3, d - 8, d, x0, x1, H);
  b.about("The Tinkham Veale University Center opened in 2014, between KSL and Severance. The stripes over the steps are Natalie Lanese's mural Cavern.", 3.1);
}

export const TINK: Plan = { rect: { x0: -20, x1: 20, d: 28 }, H: 8.6, sub: "Student center", build: tink };

// ---- Thwing -------------------------------------------------------------------------------------

function thwing(b: Builder) {
  const { x0, x1, d, H } = b;
  const L = 8, R = -8; // the atrium lies between the two old houses
  b.shell("brick", "#c9a48c", "plaster", "#f4f1ea", "plaster", "#dcebf6");
  b.base = 0.54;
  // ---- glass roof and ends of the atrium, cream steel
  b.rectH("view", "#ffffff", R, 0, L, d, H - 0.02, false);
  const g = b.g.view; // the roof shows sky only
  for (let i = g.count - 1, n = 0; n < 6 * Math.ceil((L - R) / 1.5) * Math.ceil(d / 1.5); n++, i--) g.u[i * 2 + 1] = 0.93;
  for (let z = 0; z <= d; z += 2.2) b.m("metal", "#efe6cf").box(0, H - 0.4, z, L - R, 0.3, 0.16);
  for (let x = R + 2; x < L; x += 2) b.m("metal", "#efe6cf").box(x, H - 0.25, d / 2, 0.1, 0.16, d);
  b.curtain(R, -1.6, 0, 0, 0.1, H - 0.4, 1.6, "#efe6cf", 2);
  b.curtain(1.6, L, 0, 0, 0.1, H - 0.4, 1.6, "#efe6cf", 2);
  b.rectV("view", "#ffffff", 0, 2.9, 0.03, 3.2, H - 3.3, 0, [0, 0.45, 0.14, 0.95]);
  b.curtain(R, L, d, 1, 0.1, H - 0.4, 1.6, "#efe6cf", 2);
  for (const x of [R + 1.6, L - 1.6]) for (const z of [5, 11, 17]) {
    b.m("metal", "#efe6cf").box(x, 0, z, 0.22, H, 0.22);
    b.collide(x - 0.14, x + 0.14, 0, H, z - 0.14, z + 0.14);
  }
  for (const z of [5, 11, 17]) b.m("metal", "#efe6cf").box(0, 4.2, z, L - R, 0.24, 0.2);
  // checkerboard by the doors
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) b.m("tile", (i + j) % 2 ? "#33373c" : "#ece8e0").box(-3.6 + i * 0.6 + 0.3, 0, 3.4 + j * 0.6, 0.6, 0.012, 0.6);
  // the old houses' outside walls are the atrium's sides
  const dR: [number, number][] = [[8, 3]], dL: [number, number][] = [[6, 2.2], [17, 2.2]];
  b.partZ(R, 0, d, dR, "#c98f74", "brick");
  b.partZ(L, 0, d, dL, "#c98f74", "brick");
  for (const z of [2.6, 13.5, 18.5]) {
    b.rectV("plaster", "#e6dfd2", z, 1.0, R + 0.115, 1.7, 2.6, 2);
    b.rectV("plaster", "#54606a", z, 1.15, R + 0.125, 1.4, 2.3, 2);
    b.rectV("plaster", "#e6dfd2", z, 5.2, R + 0.115, 1.5, 2.2, 2);
    b.rectV("plaster", "#54606a", z, 5.35, R + 0.125, 1.2, 1.9, 2);
  }
  for (const z of [2.4, 11.5, 20.5]) {
    b.rectV("plaster", "#e6dfd2", z, 1.0, L - 0.115, 1.7, 2.3, 3);
    b.rectV("plaster", "#54606a", z, 1.15, L - 0.125, 1.4, 2.0, 3);
    b.rectV("plaster", "#e6dfd2", z, 5.2, L - 0.115, 1.5, 2.2, 3);
    b.rectV("plaster", "#54606a", z, 5.35, L - 0.125, 1.2, 1.9, 3);
  }
  // raised brick planters, navy modular sofas, white tables
  for (const [x, z, w] of [[-4.6, 9.2, 5], [4.6, 13.4, 5]] as [number, number, number][]) {
    b.box("brick", "#b98468", x, 0, z, w, 0.75, 0.9);
    for (let i = 0; i < 9; i++) b.beam("fabric", i % 2 ? "#4b8a43" : "#86a04a", [x - w / 2 + 0.4 + (i * (w - 0.8)) / 8, 0.75, z], [x - w / 2 + 0.4 + (i * (w - 0.8)) / 8 + 0.08, 1.4, z + (i % 3) * 0.1 - 0.1], 0.14, 0.04);
  }
  b.sofa(-4.6, 11, 4, 0, "#24335c");
  b.sofa(-6.4, 13.6, 3, 2, "#24335c");
  b.rtable(-4, 13.4, 0.6, 0.42, "#f4f2ec");
  b.sofa(4.6, 15.4, 4, 0, "#24335c");
  b.sofa(4.4, 19.4, 3, 1, "#24335c");
  b.rtable(4.5, 17.4, 0.6, 0.42, "#f4f2ec");
  for (const [x, z] of [[4.6, 4.4], [4.4, 8.6], [-4.8, 5.6], [-4.4, 17.6], [-1.4, 19.8]]) b.cafe(x, z, "#24335c", "#f7f6f2", 4, true);
  b.npc(4.6 - 0.6, 4.4, 2, student(b), true, 0, ["Free food Tuesday is today, right?", "The ballroom used to be a men's club."]);
  for (const [x, z] of [[-1.9, 10.8], [2.2, 14.6]]) {
    b.cyl("metal", "#24335c", x, 0, z, 0.07, 3, 0.07, 8);
    for (const [ox, oy] of [[0, 3.3], [-0.35, 3.05], [0.35, 3.05]]) b.ball("light", "#fffdf4", x + ox, oy, z, 0.2);
    b.light(x, z, 5, 0.3, false, 3.2);
  }
  for (let z = 3; z < d; z += 4) b.light(0, z, 8, 0.28, false, H);
  b.doors(0, 0, 0, 2.6, 2.6, "#efe6cf");
  b.sign("Thwing Center", "", "#ffffff", "#24335c", 0, 4.25, 4.88, 4.4, 1);
  // inside faces of the two old walls: plaster
  const inside = (x: number, dir: 2 | 3, gaps: [number, number][], col: string) => {
    let a = 0;
    for (const [c, w] of [...gaps, [d + 0.001, 0] as [number, number]]) {
      b.wallV("plaster", col, a, Math.min(d, c - w / 2), 0, H, x, dir);
      if (w) b.wallV("plaster", col, c - w / 2, c + w / 2, 2.4, H, x, dir);
      a = c + w / 2;
    }
  };
  inside(R - 0.12, 3, dR, "#f7f4ec");
  inside(L + 0.12, 2, dL, "#efe9d8");
  // ---- right: the Excelsior Ballroom
  b.rectH("wood", "#d9a868", x0, 0, R - 0.1, d, 0.004);
  b.rectH("carpet", "#33548f", x0 + 8, 2.5, R - 2.5, d - 2.5, 0.01);
  b.vault("plaster", "#f7f4ec", x0, R, 0, d, 6.2, H - 6.3, false, 10);
  b.sign("Excelsior Ballroom", "", "#ffffff", "#24335c", 8, 2.6, R + 0.1, 2.6, 2);
  for (const x of [x0 + 10, x0 + 14, x0 + 18]) {
    b.rectV("window", "#ffffff", x, 1.2, d - 0.03, 1.7, 3.4, 1, [0, 0, 0.498, 1]);
    for (const o of [-0.95, 0.95]) b.m("fabric", "#cfc6b4").box(x + o, 0.9, d - 0.1, 0.32, 3.9, 0.14);
    b.rectV("window", "#ffffff", x, 1.2, 0.03, 1.7, 3.4, 0, [0, 0, 0.498, 1]);
    b.m("plaster", "#fdfbf6").box(x + 2, 0, d - 0.1, 0.5, 6, 0.2);
    b.m("plaster", "#fdfbf6").box(x + 2, 0, 0.1, 0.5, 6, 0.2);
  }
  b.m("plaster", "#fdfbf6").box((x0 + R) / 2, 5.9, d - 0.15, R - x0, 0.35, 0.3);
  b.m("plaster", "#fdfbf6").box((x0 + R) / 2, 5.9, 0.15, R - x0, 0.35, 0.3);
  // stage with its black curtain
  b.box("plaster", "#f7f4ec", x0 + 2.2, 0, d / 2, 4.4, 1.0, 11);
  b.rectH("wood", "#c08a50", x0, d / 2 - 5.5, x0 + 4.4, d / 2 + 5.5, 1.01);
  b.rectV("fabric", "#141518", d / 2, 1.0, x0 + 0.1, 9, 4.4, 2);
  b.m("plaster", "#fdfbf6").box(x0 + 3.6, 1, d / 2 - 5.2, 0.5, 4.6, 0.7);
  b.m("plaster", "#fdfbf6").box(x0 + 3.6, 1, d / 2 + 5.2, 0.5, 4.6, 0.7);
  b.m("plaster", "#fdfbf6").box(x0 + 3.6, 5.5, d / 2, 0.5, 1.2, 11);
  for (const s of [-1, 1]) b.stairs(x0 + 2.4, x0 + 4.4, s < 0 ? d / 2 - 8 : d / 2 + 5.5, s < 0 ? d / 2 - 5.5 : d / 2 + 8, 0, 1, s < 0 ? 0 : 1, "wood", "#c08a50", "");
  for (const [x, z] of [[x0 + 8, 6], [x0 + 8, 16], [x0 + 15, 6], [x0 + 15, 16], [x0 + 12, 11], [x0 + 18, 12]]) {
    b.box("metal", "#c9a654", x, 4.9, z, 0.04, 2, 0.04, false);
    b.ball("light", "#fff2cf", x, 4.7, z, 0.4, 0.28);
    b.light(x, z, 7, 0.3, false, 5);
  }
  for (const [x, z] of [[-13, 5], [-13, 16], [-18, 8], [-18, 14]]) {
    b.rtable(x, z, 0.85, 0.75, "#ffffff");
    for (const [ox, oz, f] of [[-1.2, 0, 2], [1.2, 0, 3], [0, -1.2, 0], [0, 1.2, 1]] as [number, number, 0 | 1 | 2 | 3][]) b.chair(x + ox, z + oz, f, "#24335c");
  }
  // brass sconces on the pilasters, portraits of the old club on the atrium wall, a lectern, a buffet line by the door
  for (const x of [x0 + 12, x0 + 16, x0 + 20]) for (const [c, dir] of [[d - 0.2, 1], [0.2, 0]] as [number, 0 | 1][]) b.sconce(x, 3.3, c, dir);
  b.panel(4 + Math.floor(b.rc() * 8), 15.8, 2.2, R - 0.12, 1.6, 2.0, 3, "#8a6a2a");
  b.panel(4 + Math.floor(b.rc() * 8), 19.8, 2.2, R - 0.12, 1.6, 2.0, 3, "#8a6a2a");
  for (const z of [15.8, 19.8]) b.sconce(z, 4.6, R - 0.12, 3);
  b.box("wood", "#5a3a24", x0 + 3.2, 1.0, d / 2 + 2.8, 0.5, 1.15, 0.6);
  b.m("wood", "#6b4a2e").box(x0 + 3.1, 2.15, d / 2 + 2.8, 0.6, 0.05, 0.7);
  b.box("fabric", "#f4f1ea", R - 1.0, 0, 3.6, 0.9, 0.76, 4.2);
  for (const [z, col] of [[2.2, "#b8bcc0"], [3.2, "#c9a654"], [4.1, "#b8bcc0"], [5.0, "#b8bcc0"]] as [number, string][]) b.m("metal", col).box(R - 1.0, 0.76, z, 0.5, 0.12, 0.6);
  b.plant(R - 0.7, 0.8);
  b.plant(x0 + 0.8, 1.0);
  b.plant(x0 + 0.8, d - 1.0);
  b.stations.push({ kind: "toast", x: x0 + 2.2, z: d / 2, y: 1, r: 2, label: "Take a bow", text: "The ballroom applauds. All four tables of it.", icon: "🎭" });
  // ---- left: Spartan Room, then the Hart Crane Reading Room
  b.partX(11.5, L, x1, [], "#f2efe6", "plaster", H);
  b.rectH("stripe", "#b7a894", L + 0.1, 0, x1, 11.4, 0.004);
  b.rectH("wood", "#d9a868", L + 0.1, 11.6, x1, d, 0.004);
  b.rectH("ceiling", "#ffffff", L + 0.1, 0, x1, d, 3.8, false);
  b.collide(L, x1, 3.8, 4, 0, d);
  b.wallV("plaster", "#24335c", L + 0.1, x1, 0, 3.8, 0.02, 0);
  b.art(11, 10.4, 1.6, 0.02, 1.4, 1.0, 0, "#c9ced3");
  b.sign("Spartan Room", "", "#ffffff", "#24335c", 6, 2.6, L - 0.1, 1.8, 3);
  b.box("wood", "#a5682f", x1 - 0.4, 0, 5, 0.8, 1.4, 3);
  b.box("wood", "#8f5726", x1 - 0.25, 1.4, 5, 0.5, 2.2, 2.6, false);
  b.rectV("plaster", "#1c1a19", 5, 0.1, x1 - 0.81, 1.3, 0.9, 3);
  b.sofa(13.6, 5, 2.6, 2, "#26355f");
  b.sofa(15, 8.4, 2.6, 1, "#26355f");
  b.table(15.6, 5.4, 0.8, 1.1, 0.42, "#8a5f3c", "wood");
  b.sofa(12, 1.8, 2.6, 0, "#26355f");
  b.light(13, 4, 7, 0.3, true, 3.8);
  b.light(13, 8.5, 7, 0.3, true, 3.8);
  // a rug, lamps and the club's pictures, so it reads as a lounge and not an empty office
  b.rectH("carpet", "#7a2f2f", 10.6, 2.6, 16.2, 9.0, 0.012);
  b.floorLamp(11.0, 8.6);
  b.floorLamp(16.4, 1.0);
  b.panel(4 + Math.floor(b.rc() * 8), 1.7, 1.5, x1 - 0.02, 1.2, 0.9, 3, "#8a6a2a");
  b.panel(4 + Math.floor(b.rc() * 8), 8.5, 1.5, x1 - 0.02, 1.2, 0.9, 3, "#8a6a2a");
  b.panel(4 + Math.floor(b.rc() * 8), 13.6, 1.4, 11.4, 1.6, 1.1, 1, "#8a6a2a");
  b.plant(9.0, 10.6);
  b.sign("Hart Crane Reading Room", "", "#ffffff", "#24335c", 17, 2.6, L - 0.1, 2.2, 3);
  b.wallV("plaster", "#ecd792", 11.6, d, 0, 3.8, x1 - 0.02, 3);
  b.wallV("plaster", "#ecd792", L + 0.1, x1, 0, 3.8, d - 0.02, 1);
  for (const x of [L + 2, x1 - 2]) b.m("plaster", "#fdfbf6").box(x, 0, d - 0.15, 0.5, 3.5, 0.3);
  b.box("wood", "#a3502d", 13, 0, 17.2, 3, 1.0, 0.7);
  for (let i = 0; i < 8; i++) b.beam("fabric", "#4b8a43", [11.7 + i * 0.37, 1, 17.2], [11.75 + i * 0.37, 1.6, 17.2 + (i % 3) * 0.1 - 0.1], 0.13, 0.04);
  for (const [x, z, f] of [[10.6, 14.4, 2], [15.4, 14.4, 3], [10.6, 19.6, 2], [15.4, 19.6, 3]] as [number, number, 2 | 3][]) b.easy(x, z, f, "#6f7350");
  b.rtable(13, 14.4, 0.6, 0.45, "#4a2f22");
  b.rtable(13, 19.6, 0.6, 0.45, "#4a2f22");
  b.windows(12, 15.6, x1, 3, 0.9, 2.2, 1.5, 3.6);
  b.light(13, 14.4, 7, 0.3, true, 3.8);
  b.light(13, 19, 7, 0.3, true, 3.8);
  // it is a reading room: books along the end wall, a rug under the chairs, reading lamps
  b.shelfX(12.5, d - 0.5, 4.3, 2.2);
  b.rectH("carpet", "#4a5a3a", 9.4, 12.6, 16.6, 21.4, 0.012);
  b.floorLamp(9.4, 12.4);
  b.floorLamp(16.5, 21.6);
  b.plant(16.4, 12.3);
  b.about("Thwing Center joins two old clubhouses with a glass atrium. The ballroom is in the Excelsior Club, and the building is named for Charles Franklin Thwing.", 2.9);
}

export const THWING: Plan = { rect: { x0: -30, x1: 17, d: 23 }, H: 8.8, sub: "Student center", build: thwing };

// ---- Peter B. Lewis -----------------------------------------------------------------------------

function pbl(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.56;
  b.shell("concrete", "#d6d3cc", "plaster", "#faf9f6", "plaster", "#fdfdfb");
  for (let x = x0 + 4; x < x1; x += 6) for (let z = 3; z < d; z += 6) b.light(x, z, 8, 0.24, false, H);
  // daylight: skylights and a ribbon of glass
  b.rectH("view", "#ffffff", -6, 12, 8, 24, H - 0.03, false);
  const g = b.g.view;
  for (let i = 0; i < g.count; i++) g.u[i * 2 + 1] = 0.94;
  for (let x = -6; x <= 8; x += 2) b.m("metal", "#f2f2f0").box(x, H - 0.3, 18, 0.12, 0.3, 12);
  b.curtain(x0 + 1, -1.7, 0, 0, 0.1, 4.2, 1.5, "#d7dadd", 2.1);
  b.curtain(1.7, x1 - 1, 0, 0, 0.1, 4.2, 1.5, "#d7dadd", 2.1);
  b.doors(0, 0, 0, 3, 2.6, "#8f969c");
  // ---- Gehry's plaster: ribbons and sails hanging in the atrium
  const W = "#fbfaf7";
  b.arc("plaster", W, 10, 10, 8.5, Math.PI * 0.75, Math.PI * 1.45, 5.2, 8.4, 0.5, false);
  b.arc("plaster", W, -14, 20, 9, -Math.PI * 0.28, Math.PI * 0.3, 4.6, 9.4, 0.6, false);
  b.arc("plaster", "#f4f2ee", 12, 30, 10, Math.PI * 0.78, Math.PI * 1.3, 6.4, 10.4, 0.6, false);
  b.arc("plaster", W, -4, 36, 11, -Math.PI * 0.75, -Math.PI * 0.3, 7.2, 10.8, 0.5, false);
  // flared white "mushrooms" with cherry soffits
  const mush = (x: number, z: number, r: number, h: number) => {
    b.cyl("plaster", W, x, 0, z, 0.75, h * 0.55, 0.75, 18);
    b.cyl("plaster", W, x, h * 0.55, z, 0.75, h * 0.45, r, 20, false);
    b.disc("slat", "#d1763a", x, z, r * 0.98, h + 0.01, 0, true, 20);
  };
  mush(-9, 9, 2.8, 5.2);
  mush(13, 24, 3, 5.6);
  // leaning cherry columns
  const lean = (x: number, z: number, ox: number, oz: number, w: number) => {
    b.beam("slat", "#c76f35", [x, 0, z], [x + ox, H - 0.1, z + oz], w, w * 0.8);
    b.collide(x - w * 0.5, x + w * 0.5, 0, 3, z - w * 0.45, z + w * 0.45);
  };
  lean(-4.5, 14.5, 1.6, 1, 1.3);
  lean(5.8, 20.5, -1.2, 1.4, 1.2);
  lean(-11.5, 27, 1.4, -0.8, 1.2);
  // ---- reception: curved white desk with a glow under it
  b.arc("plaster", W, 6.5, 12.6, 3.1, Math.PI * 1.02, Math.PI * 1.86, 0.18, 1.05, 0.55);
  b.arc("light", "#dcefff", 6.5, 12.6, 3.3, Math.PI * 1.03, Math.PI * 1.85, 0.05, 0.16, 0.1, false);
  b.arc("marble", "#f4f2ee", 6.5, 12.6, 3.1, Math.PI * 1.01, Math.PI * 1.87, 1.05, 1.1, 0.75, false);
  b.npc(6.2, 11.2, 1, "Reception", false, 0, ["Yes, Frank Gehry. Yes, the walls really do that.", "The classrooms are the ovals upstairs.", "Nobody finds their room on the first day."]);
  b.sign("Weatherhead School of Management", "", "#ffffff", "#2b3036", 6.5, 3.0, 15.7, 4.4, 1);
  b.box("plaster", W, 6.5, 0, 16, 6, 4.4, 0.6);
  // ---- the round parapet with the row of flags (over the lower level in the real one; a sitting circle here)
  const cx = -9, cz = 19.5, r = 4.2;
  b.disc("carpet", "#24335c", cx, cz, r - 0.2, 0.006, 0, true, 30);
  const ga = -Math.PI * 0.43, gb = Math.PI * 1.36; // open toward the doors
  b.arc("plaster", W, cx, cz, r, ga, gb, 0, 1.05, 0.28, true, 22);
  b.arc("fabric", "#b58a5a", cx, cz, r - 0.55, Math.PI * 0.05, Math.PI * 0.95, 0, 0.44, 0.6, true, 14);
  for (const a of [0.25, 0.5, 0.75]) b.stations.push({ kind: "sit", x: cx + Math.cos(Math.PI * a) * 2.9, z: cz + Math.sin(Math.PI * a) * 2.9, y: 0, r: 0.9, label: "Sit", yaw: Math.PI });
  b.rtable(cx, cz + 0.6, 0.6, 0.42, "#f4f2ee");
  b.arc("metal", "#c9ced2", cx, cz, r, ga, gb, 1.12, 1.17, 0.06, false, 30);
  const flags: [string, string, string][] = [["#b22234", "#ffffff", "#3c3b6e"], ["#ff9933", "#ffffff", "#138808"], ["#de2910", "#de2910", "#ffde00"], ["#006847", "#ffffff", "#ce1126"], ["#002395", "#ffffff", "#ed2939"], ["#000000", "#dd0000", "#ffce00"], ["#009b3a", "#fedf00", "#002776"], ["#ffffff", "#bc002d", "#ffffff"], ["#008751", "#ffffff", "#008751"], ["#c60b1e", "#ffc400", "#c60b1e"]];
  flags.forEach((f, i) => {
    const a = -Math.PI * 0.42 + (i / (flags.length - 1)) * Math.PI * 0.84;
    const x = cx + Math.cos(a) * (r - 0.05), z = cz + Math.sin(a) * (r - 0.05);
    b.beam("metal", "#c9a654", [x, 1.05, z], [x + 0.25, 2.6, z], 0.04);
    f.forEach((c, k) => b.m("fabric", c).box(x + 0.3, 2.3 - k * 0.28, z, 0.05, 0.28, 0.62, 0.3));
  });
  // ---- plank-clad curved volume with the stair round it
  b.arc("slat", "#d98b4e", 3.5, 30, 4.6, 0, Math.PI * 2, 0, H, 0.5, true, 28);
  b.sign("Classrooms", "Upper levels", "#ffffff", "#8a4a22", 3.5, 2.5, 25.1, 2.4, 1);
  b.slab("concrete", "#d6d3cc", x0, d - 5, x1, d, 4.4, 0.4, W);
  b.slab("concrete", "#d6d3cc", x0, 30, -13.5, d - 5, 4.4, 0.4, W);
  b.stairs(-10, -7.6, d - 14, d - 5, 0, 4.4, 0, "concrete", "#cfccc5", "wall", W);
  b.rail(-7.6, d - 5, x1, d - 5, 4.4, "wall", W, 1.05);
  b.rail(-13.5, d - 5, -10, d - 5, 4.4, "wall", W, 1.05);
  b.rail(-13.5, 30, -13.5, d - 5, 4.4, "wall", W, 1.05);
  b.rail(x0, 30, -13.5, 30, 4.4, "wall", W, 1.05);
  for (const x of [-16, -3, 9, 16]) {
    b.woodDoor(x, d, 1, 1.1, 2.2, 4.4);
    b.woodDoor(x, d, 1, 1.1, 2.2);
  }
  // ---- cafe lounge, back left: grey patterned carpet, navy and lime egg chairs, orange tables
  b.rectH("stripe", "#c9ccd0", 9.5, 27.5, x1, d - 5.4, 0.006);
  b.arc("plaster", W, 18, 33, 9.4, Math.PI * 0.85, Math.PI * 1.14, 0, 1.2, 0.3);
  for (const [x, z, f, c] of [[12.2, 28.8, 0, "#24335c"], [14.6, 29, 0, "#9cc23a"], [12.2, 31.8, 1, "#9cc23a"], [17.6, 30.4, 3, "#24335c"], [16, 33, 1, "#24335c"]] as [number, number, 0 | 1 | 3, string][]) b.easy(x, z, f, c);
  b.beam("plaster", "#e0702a", [12.4, 0.4, 30.3], [14.4, 0.4, 30.5], 1.0, 0.08);
  b.collide(12.4, 14.4, 0, 0.42, 29.9, 30.9);
  b.sign("Café", "", "#ffffff", "#2b3036", 33, 2.6, x1, 1.8, 3);
  b.box("slat", "#d98b4e", x1 - 1.4, 0, 32.5, 0.8, 1.05, 3.4);
  b.npc(x1 - 0.6, 32.5, 3, "Barista");
  // yellow tables with red chairs, tan bench, right of the doors
  for (const [x, z] of [[-13.5, 4], [-10, 3.4], [-6.4, 4.6]]) b.cafe(x, z, "#c0392b", "#f0c23c", 4);
  b.box("fabric", "#b58a5a", x0 + 1, 0, 8, 0.9, 0.45, 5);
  b.npc(-13.5 - 0.6, 4, 2, student(b), true, 0, ["I have three case studies due.", "The building leaks? That's a rumor. Mostly.", "Marketing group project. Send snacks."]);
  // the open floor right of the doors is where MBA groups camp: square study tables with laptops and papers,
  // a long bench under the glass, plants, bins and the screens that list the day's events
  for (const [x, z] of [[12.4, 4.4], [16.6, 4.4], [14.5, 8.0], [18.2, 8.6]]) b.cafe(x, z, "#2b3036", "#f4f2ee", 2 + Math.floor(b.rc() * 3), true);
  b.box("wood", "#c98a52", x1 - 0.6, 0, 18, 0.7, 0.45, 6);
  for (const z of [15.8, 18, 20.2]) b.stations.push({ kind: "sit", x: x1 - 1.1, z, y: 0, r: 0.8, label: "Sit", yaw: -Math.PI / 2 });
  b.panel(3, 18, 1.5, x1 - 0.02, 1.6, 0.95, 3, "#1b1d20");
  for (const [x, z] of [[-2.6, 1.2], [2.6, 1.2], [x1 - 0.7, 13.4], [x1 - 0.7, 22.6], [x0 + 0.8, 12.2]]) b.plant(x, z, 1.25);
  b.bins(-3.6, 0.45, 0, 0);
  b.bins(x1 - 0.7, 11.4, 0, 0);
  b.wearPath(-1.6, 4.5, 1.6, 26);
  b.m("fabric", "#111316").box(14, 3.4, 26, 5, 0.35, 0.2);
  b.sign("DJIA  ·  S&P 500  ·  NASDAQ", "", "#ffb13b", "#111316", 14, 3.38, 25.88, 2.9, 1);
  b.about("The Peter B. Lewis Building, home of the Weatherhead School of Management, was designed by Frank Gehry and opened in 2002.", 3.1);
}

export const PBL: Plan = { rect: { x0: -18, x1: 20, d: 40 }, H: 11, sub: "Weatherhead School of Management", build: pbl };
