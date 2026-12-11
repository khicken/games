// Halls: Severance (The Cleveland Orchestra), Strosacker and Schmitt auditoriums, Rockefeller 301, and the chapels.
// References: Wikimedia Commons photos of Severance's Grand Foyer and hall, UTech's classroom photos
// (case.edu/utech ... technology-enhanced-classroom-tec), scalar.case.edu/archives/stone-chapel for Amasa Stone.
import type { Builder } from "./kit";
import { student } from "./kit";
import type { Plan } from "./plans";
import type { V3 } from "../buildings-geo";

const LATTICE: [number, number, number, number] = [0.754, 0.004, 0.996, 0.246]; // art cell 15

/** A flared chandelier bowl. */
function bowl(b: Builder, x: number, y: number, z: number, r: number, top: number) {
  b.cyl("metal", "#c9a24a", x, y + r * 0.5, z, 0.04, top - y - r * 0.5, 0.04, 6, false);
  b.cyl("light", "#ffe9b8", x, y, z, r * 0.35, r * 0.5, r, 14, false);
  b.ball("light", "#fff6dc", x, y, z, r * 0.35, r * 0.2);
}

// ---- Severance ----------------------------------------------------------------------------------

function severance(b: Builder) {
  const { x0, x1, d, H } = b;
  const F = 13, FH = 8.6; // the grand foyer, its ceiling
  const GOLD = "#e0b04a", CREAM = "#e6d6b0";
  b.base = 0.5;
  b.shell("wood", "#a9764a", "plaster", "#d9c79c", "plaster", "#cfc9b8");
  // ---- Grand Foyer: an oval of red marble columns under a gold ceiling, stairs at both ends
  b.rectH("marble", "#f0dcc0", x0, 0, x1, F, 0.004);
  const cz = 6.6, rx = 10.6, rz = 4.9;
  const ring = (k: "marble" | "plaster" | "metal", col: string, q: number, w: number, y: number, up = true) => {
    const n = 40;
    for (let i = 0; i < n; i++) {
      const P = (a: number, o: number): V3 => [Math.cos(a) * (rx * q + o), y, cz + Math.sin(a) * (rz * q + o)];
      const a = (i / n) * Math.PI * 2, c = ((i + 1) / n) * Math.PI * 2;
      const u = [P(a, 0)[0], P(a, 0)[2], P(c, 0)[0], P(c, 0)[2], P(c, w)[0], P(c, w)[2], P(a, w)[0], P(a, w)[2]];
      b.m(k, col).quadOut(P(a, 0), P(c, 0), P(c, w), P(a, w), 0, up ? 1 : -1, 0, u);
    }
  };
  ring("marble", "#a8604a", 0.92, 0.35, 0.012);
  ring("marble", "#b98a5c", 0.55, 0.25, 0.012);
  ring("marble", "#8f5a4a", 0.25, 0.5, 0.012);
  b.rectH("plaster", "#c9942e", x0, 0, x1, F, FH, false);
  ring("plaster", "#efd187", 1.0, 1.1, FH - 0.02, false);
  ring("metal", "#f2d27c", 0.62, 0.3, FH - 0.03, false);
  ring("metal", "#f2d27c", 0.3, 0.25, FH - 0.03, false);
  for (let i = 0; i < 36; i++) {
    // glowing cove round the oval
    const a = (i / 36) * Math.PI * 2, c = ((i + 0.7) / 36) * Math.PI * 2;
    b.beam("light", "#ffdf92", [Math.cos(a) * rx, FH - 0.08, cz + Math.sin(a) * rz], [Math.cos(c) * rx, FH - 0.08, cz + Math.sin(c) * rz], 0.16, 0.06);
  }
  for (const x of [-4.6, 4.6]) {
    bowl(b, x, 5.6, cz, 1.5, FH);
    b.light(x, cz, 8, 0.5, false, 6);
  }
  for (let i = 0; i < 18; i++) {
    const a = ((i + 0.5) / 18) * Math.PI * 2;
    const x = Math.cos(a) * rx, z = cz + Math.sin(a) * rz;
    if (Math.abs(x) < 2.1 && z < cz) continue; // the way in
    if (Math.abs(x) > 8.6) continue; // the stairs
    b.cyl("marble", "#9c4a3c", x, 0.5, z, 0.34, 5.6, 0.32, 14);
    b.cyl("marble", "#6f3a30", x, 0, z, 0.46, 0.5, 0.42, 14);
    b.cyl("metal", GOLD, x, 6.1, z, 0.34, 0.6, 0.56, 12, false);
    b.box("plaster", "#e2b860", x, 6.7, z, 1.1, 0.35, 1.1, false);
  }
  // painted lunettes and bronze doors on the hall side
  b.partX(F, x0, x1, [[-5.2, 2.4], [0, 2.6], [5.2, 2.4]], "#d8b478", "marble", H);
  for (const x of [-9.4, -2.6, 2.6, 9.4]) {
    b.rectV("art", "#ffffff", x, 3.4, F - 0.12, 1.9, 1.3, 1, LATTICE);
    b.rectV("art", "#f2e2b8", x, 0, F - 0.12, 1.9, 2.5, 1, LATTICE);
    b.box("metal", GOLD, x, 2.5, F - 0.14, 2.1, 0.14, 0.1, false);
  }
  b.sign("Concert Hall", "", "#3a2410", "#e6c476", 0, 2.75, F - 0.12, 2.2, 1);
  // stairs at each end up to a gilded niche
  for (const s of [-1, 1]) {
    const xa = s < 0 ? x0 + 1.4 : x1 - 4.4;
    b.stairs(xa, xa + 3, cz - 1.9, cz + 1.9, 0, 1.5, s < 0 ? 3 : 2, "marble", "#e8b48c", "bars", GOLD);
    b.box("marble", "#e0a87c", s < 0 ? x0 + 0.7 : x1 - 0.7, 0, cz, 1.4, 1.5, 3.8);
    for (const o of [-1.85, 1.85]) b.rail(s < 0 ? x0 : x1 - 1.4, cz + o, s < 0 ? x0 + 1.4 : x1, cz + o, 1.5, "bars", GOLD);
    b.stations.push({ kind: "toast", x: s * 13.9, z: cz, y: 1.5, r: 1.1, label: "Look at the vase", text: "The boxes upstairs open half an hour before the concert.", icon: "🏺" });
    const wx = s < 0 ? x0 : x1, dir = s < 0 ? 2 : 3;
    b.rectV("light", "#f3c14a", cz, 2.4, wx - s * 0.03, 1.7, 2.6, dir);
    b.archZ("metal", GOLD, cz - 1.1, cz + 1.1, wx - s * 0.12, 4.6, 1.2, 0.3);
    for (const o of [-1.1, 1.1]) b.m("metal", GOLD).box(wx - s * 0.12, 2.2, cz + o, 0.3, 2.5, 0.3);
    b.cyl("plaster", "#8e2f2a", wx - s * 0.5, 2.4, cz, 0.25, 0.6, 0.34, 10, false);
    b.ball("fabric", "#5f8f4a", wx - s * 0.5, 3.4, cz, 0.45, 0.5);
  }
  b.doors(0, 0, 0, 3.4, 2.7, "#8a6a34", "#5b2430");
  for (const x of [-7, -4, 4, 7]) {
    b.rectV("view", "#ffffff", x, 0.1, 0.03, 1.8, 3.2, 0, [x / 22, 0.02, (x + 1.8) / 22, 0.55]);
    b.box("metal", "#8a6a34", x, 1.6, 0.05, 1.8, 0.08, 0.06, false);
    b.box("metal", "#8a6a34", x, 0, 0.05, 0.08, 3.3, 0.06, false);
  }
  b.npc(3.4, 9.4, 1, "Usher", false, 0, ["The hall's straight through those doors.", "Look up in the hall. They say the ceiling copies the lace of Mrs. Severance's wedding dress.", "Please silence your phones.", "Severance opened in 1931."]);
  b.cyl("plaster", "#e6dfd0", -4.2, 0, 2.6, 0.2, 0.95, 0.3, 16);
  for (let i = 0; i < 9; i++) b.ball("fabric", ["#f1e7e0", "#d98aa0", "#5d7a4a"][i % 3], -4.2 + Math.cos(i * 2.4) * 0.24, 1 + (i % 4) * 0.1, 2.6 + Math.sin(i * 2.4) * 0.24, 0.13);
  b.about("Severance Music Center opened in 1931 as the home of The Cleveland Orchestra. This oval room is the Grand Foyer.", 2.9);
  // ---- the hall
  b.rectH("carpet", "#5a4a3e", x0, F, x1, d - 12, 0.004);
  const sz = d - 12; // stage edge
  // silver-leaf ceiling
  b.vault("plaster", "#cbc6b6", x0, x1, F + 0.2, sz - 2, H - 4.2, 3.9, false, 12, 3);
  for (let z = F + 3; z < sz - 2; z += 4) b.archX("metal", "#d9c48c", x0 + 0.2, x1 - 0.2, z, H - 4.3, 3.85, 0.2, false, 12);
  for (const x of [x0 + 3.6, x1 - 3.6]) for (let z = F + 2; z < sz - 4; z += 4) b.rectV("art", "#efe9da", z + 1, H - 7, x < 0 ? x0 + 0.05 : x1 - 0.05, 3.6, 2.6, x < 0 ? 2 : 3, LATTICE);
  for (let z = F + 4; z < sz; z += 5) for (const x of [-9, 0, 9]) b.light(x, z, 8, 0.26, false, H - 2);
  // rows, dark blue-green, two aisles and a centre path
  let i = 0;
  for (let z = sz - 3; z > F + 2.6; z -= 1.12, i++) {
    const w = 12.4 - Math.max(0, 3 - i) * 0.5;
    for (const s of [-1, 1]) {
      b.row(s < 0 ? -5.6 : 1.1, s < 0 ? -1.1 : 5.6, z, 0, 0, "#24414a", 0.56, 2);
      b.row(s < 0 ? -w : 6.8, s < 0 ? -6.8 : w, z, 0, 0, "#24414a", 0.56, 2);
    }
    if (b.r() < 0.6) b.npc((b.r() < 0.5 ? -1 : 1) * (1.7 + Math.floor(b.r() * 6) * 0.56), z + 0.34, 0, "Concertgoer", true);
  }
  // box tier and balcony wrapping the back: gold and cream fronts
  for (const [y, z1, c] of [[3.6, F + 6.5, "#d9b86a"], [7.2, F + 9, "#e0c88e"]] as [number, number, string][]) {
    b.rectH("plaster", "#b99a64", x0, F + 0.1, x1, z1, y, false);
    b.rectH("carpet", "#5a4a3e", x0, F + 0.1, x1, z1, y + 0.5);
    b.arc("plaster", c, 0, z1 - 21.5, 21.6, Math.PI * 0.5 - 0.72, Math.PI * 0.5 + 0.72, y - 0.1, y + 1.15, 0.3, false, 16);
    b.arc("metal", "#f2dc9c", 0, z1 - 21.5, 21.8, Math.PI * 0.5 - 0.72, Math.PI * 0.5 + 0.72, y + 1.1, y + 1.2, 0.36, false, 16);
    for (let x = -12; x <= 12; x += 3) b.ball("light", "#fff0c4", x, y - 0.06, z1 - 2.4, 0.16, 0.08);
    for (let zz = F + 1.2; zz < z1 - 1; zz += 1.1) for (let x = -13; x < 13; x += 0.8) b.m("fabric", "#24414a").box(x, y + 0.5 + (zz - F) * 0.0, zz, 0.6, 0.85, 0.4);
  }
  // side walls: gold grilles, box seats, wall lights
  for (const s of [-1, 1]) {
    const wx = s < 0 ? x0 : x1, dir = s < 0 ? 2 : 3;
    for (let z = F + 8; z < sz; z += 4) {
      b.rectV("art", "#f2e6c6", z, 1.6, wx - s * 0.05, 1.8, 5.4, dir, LATTICE);
      b.m("plaster", CREAM).box(wx - s * 0.15, 0, z + 2, 0.4, H - 4, 0.5);
      b.ball("light", "#ffe6b0", wx - s * 0.35, 2.6, z + 2, 0.22, 0.3);
      b.light(wx - s * 1.4, z + 2, 4, 0.3, false, 3);
    }
    // the stage surround: a fluted gold pylon
    for (let k = 0; k < 4; k++) b.m("plaster", k % 2 ? "#cdb075" : "#e8d7a8").box(wx - s * (0.9 + k * 0.55), 0, sz - 0.6 + k * 0.5, 0.6, H - 2.4, 0.7);
    b.collide(wx - s * 3, wx, 0, 6, sz - 1, sz + 1.6);
  }
  // proscenium arch
  b.archX("plaster", "#ddc893", x0 + 2.4, x1 - 2.4, sz - 0.3, H - 4.4, 3.4, 1.0, false, 14);
  // ---- the stage: oak floor, splayed walls with grilles, the organ
  b.box("wood", "#c08f5c", 0, 0, sz + 6, x1 - x0, 1.0, 12);
  b.m("wood", "#7d5330").box(0, 0, sz + 0.02, x1 - x0 - 4, 1.0, 0.05);
  for (const s of [-1, 1]) {
    const a: V3 = [s * 11.6, 1, sz + 0.8], e: V3 = [s * 7.2, 1, d - 0.8];
    b.m("plaster", "#d9c59a").quadOut(a, e, [e[0], H - 3, e[2]], [a[0], H - 3, a[2]], -s, 0, -0.4, [0, 0, 11, 0, 11, 9, 0, 9]);
    for (let k = 0; k < 12; k++) {
      const w = a[0] + ((e[0] - a[0]) * (k + 0.5)) / 12, z0 = a[2] + ((e[2] - a[2]) * k) / 12;
      b.collide(Math.min(w, s * x1), Math.max(w, s * x1), 1, 5, z0, z0 + (e[2] - a[2]) / 12);
    }
    b.stairs(s < 0 ? -11.4 : 9.8, s < 0 ? -9.8 : 11.4, sz - 1.5, sz, 0, 1, 0, "wood", "#c08f5c", "");
    for (let k = 0; k < 5; k++) {
      const t0 = 0.06 + k * 0.19, t1 = t0 + 0.11;
      const q = (t: number, y: number): V3 => [a[0] + (e[0] - a[0]) * t - s * 0.06, y, a[2] + (e[2] - a[2]) * t - 0.02];
      const u = [LATTICE[0], LATTICE[1], LATTICE[2], LATTICE[1], LATTICE[2], LATTICE[3], LATTICE[0], LATTICE[3]];
      b.m("art", "#b9a678").quadOut(q(t0, 3), q(t1, 3), q(t1, 8), q(t0, 8), -s, 0, -0.4, u);
      const m = q((t0 + t1) / 2 + 0.095, 2.6);
      b.ball("light", "#ffe6b0", m[0] - s * 0.1, m[1], m[2], 0.2, 0.26);
    }
  }
  b.rectH("plaster", "#d8d0bc", -11.6, sz, 11.6, d, H - 3, false);
  b.rectV("plaster", "#d9c59a", 0, 1, d - 0.3, 14.6, H - 4, 1);
  for (let k = 0; k < 41; k++) {
    const x = (k - 20) * 0.27;
    if (Math.abs(Math.abs(x) - 1.75) < 0.16) continue;
    b.cyl("metal", "#cfd3d6", x, 3.4, d - 0.55, 0.1, 5.4 + (Math.abs(x) < 1.6 ? 0.9 : 0) - Math.abs(x) * 0.06, 0.1, 7, false);
  }
  for (const x of [-5.6, -1.75, 1.75, 5.6]) b.box("wood", "#5c2a1a", x, 1, d - 0.5, 0.34, 8.8, 0.3, false);
  b.box("wood", "#5c2a1a", 0, 3.1, d - 0.5, 11.4, 0.4, 0.4, false);
  b.light(0, sz + 5, 11, 0.55, false, H - 3);
  // chairs and stands in arcs round the podium
  for (let row = 0; row < 4; row++) {
    const r = 2.6 + row * 1.5, n = 6 + row * 3;
    for (let k = 0; k < n; k++) {
      const a = Math.PI * (0.06 + (0.88 * k) / (n - 1));
      const x = Math.cos(a) * r * 1.25, z = sz + 2.2 + Math.sin(a) * r * 0.95;
      b.m("fabric", "#1d1f22").box(x, 1.42, z, 0.44, 0.07, 0.44, a);
      b.m("fabric", "#1d1f22").box(x + Math.cos(a) * 0.2, 1.5, z + Math.sin(a) * 0.2, 0.44, 0.42, 0.06, Math.PI / 2 - a);
      b.m("metal", "#3a3d42").box(x, 1, z, 0.06, 0.42, 0.06);
      b.m("metal", "#222").box(x - Math.cos(a) * 0.62, 1, z - Math.sin(a) * 0.62, 0.03, 1.1, 0.03);
      b.m("plaster", "#f2f0ea").box(x - Math.cos(a) * 0.62, 2.05, z - Math.sin(a) * 0.62, 0.42, 0.3, 0.03, Math.PI / 2 - a);
      if ((k + row) % 4 === 1) b.npc(x, z - 0.1, 1, "Musician", true, 1.02);
    }
  }
  b.offLimits(-13.4, 42.4, 6, 2);
  b.offLimits(13.4, 42.4, 6, 2);
  b.box("wood", "#5c3a22", 0, 1, sz + 1.6, 1.3, 0.22, 1.1, false);
  b.npc(0, sz + 1.6, 0, "Conductor", false, 1.22);
  b.stations.push({ kind: "toast", x: 0, z: sz - 1.2, y: 0, r: 2, label: "Applaud", text: "Bravo! The orchestra takes a bow.", icon: "👏" });
}

export const SEVERANCE: Plan = { rect: { x0: -15, x1: 15, d: 54 }, H: 13.6, sub: "Concert hall", build: severance };

// ---- Strosacker ---------------------------------------------------------------------------------

function strosacker(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.46;
  b.shell("carpet", "#8f4a32", "slat", "#a8552c", "plaster", "#efe6d4");
  // you come in under the balcony, at the back; the stage is straight ahead
  b.doors(0, 0, 0, 3, 2.4, "#4a2c1c", "#5b2c1e");
  const bz = 7.2, by = 3.1, top = by + 0.5, S0 = 5.6, S1 = 12; // the balcony, and its stairs behind the booth walls
  for (const [xa, xb, za, zb] of [[x0, x1, 1.6, bz], [-S0, S0, 0, 1.6], [x0, -S1, 0, 1.6], [S1, x1, 0, 1.6]]) b.slab("carpet", "#8f4a32", xa, za, xb, zb, top, 0.5, "#e9dec8");
  b.box("wood", "#d8ad74", 0, by - 0.1, bz, b.W, 1.6, 0.24);
  for (const s of [-1, 1]) {
    b.stairs(s < 0 ? -S1 : S0, s < 0 ? -S0 : S1, 0.12, 1.5, 0, top, s < 0 ? 3 : 2, "carpet", "#a05a3e", "");
    b.rail(s * S0, 1.55, s * S1, 1.55, top, "bars", "#3c2a20");
    b.light(s * 9, 1, 5, 0.3, false, 3);
    b.sign(s < 0 ? "← Balcony" : "Balcony →", "", "#ffffff", "#4a2c1c", s * 4.4, 2.2, 0.03, 1.4, 0);
  }
  for (let i = 0; i < 4; i++) {
    // balcony rows step down to the front; the side aisles stay level
    const z = 2.6 + i * 1.05, y = top + (3 - i) * 0.3;
    if (i < 3) b.box("carpet", "#7d4029", 0, top, (1.9 + z + 0.5) / 2, 22.4, y - top, z + 0.5 - 1.9);
    b.row(-11, -0.7, z, 0, y, "#3f5a6c", 0.58, 2);
    b.row(0.7, 11, z, 0, y, "#3f5a6c", 0.58, 2);
  }
  b.npc(4.2, 5.75, 0, student(b), true, top, ["Best seats for a movie. Nobody comes up here.", "I can see everyone who's asleep."]);
  for (let x = -9; x <= 9; x += 3) {
    b.ball("light", "#ffdca0", x, by - 0.05, bz - 0.8, 0.18, 0.07);
    b.light(x, bz - 1, 4, 0.34, false, by);
  }
  // the booth wall at the back
  b.box("slat", "#8a4323", x0 + 3.7, 0, 1.6, 7.4, by, 0.2);
  b.box("slat", "#8a4323", x1 - 3.7, 0, 1.6, 7.4, by, 0.2);
  // the projection booth up behind the balcony
  b.box("slat", "#8a4323", 0, top, 0.8, S0 * 2, 2.8, 1.6);
  for (const x of [-2, 2]) b.rectV("light", "#cfe0ff", x, top + 1.9, 1.62, 0.5, 0.35, 0);
  b.rail(-11.2, 1.96, 11.2, 1.96, top + 0.9, "wall", "#8a4323", 0.8);
  b.sign("Strosacker Auditorium", "", "#ffffff", "#4a2c1c", x1 - 4.6, 1.9, 1.7, 2.8, 0);
  // pendant cans and downlights
  for (const [x, z] of [[-8, 10], [-3, 11.4], [3, 11.4], [8, 10], [-6, 15], [6, 15]]) {
    b.box("metal", "#8b8f93", x, H - 2, z, 0.03, 2, 0.03, false);
    b.cyl("metal", "#d8d4cc", x, H - 2.5, z, 0.26, 0.6, 0.26, 12, false);
    b.disc("light", "#ffe9bc", x, z, 0.22, H - 2.51, 0, false, 12);
    b.light(x, z, 6.5, 0.36, false, H - 2.5);
  }
  // seats face the stage (+z): blue-grey shells, a centre aisle and two side aisles
  const sz = d - 6.5;
  for (let z = 3.4, i = 0; z < sz - 2.6; z += 1.08, i++) {
    for (const s of [-1, 1]) {
      b.row(s < 0 ? -6.3 : 1.1, s < 0 ? -1.1 : 6.3, z, 0, 0, i < 4 ? "#33495c" : "#5c7284", 0.58, 2);
      b.row(s < 0 ? x0 + 1 : 7.6, s < 0 ? -7.6 : x1 - 1, z, 0, 0, i < 4 ? "#33495c" : "#5c7284", 0.58, 2);
    }
    if (b.r() < 0.55) b.npc((b.r() < 0.5 ? -1 : 1) * (1.7 + Math.floor(b.r() * 7) * 0.6), z + 0.3, 0, student(b), true, 0, ["Film Society showed a 24-hour sci-fi marathon here.", "CHEM 105 in an hour. Two hundred of us.", "Sit closer, the screen's huge."]);
  }
  // stage: blond boards, chalkboard, two screens, mahogany wings
  b.box("wood", "#d39a5a", 0, 0, sz + 3.2, x1 - x0, 0.9, 6.6);
  b.m("slat", "#7a3a1e").box(0, 0, sz - 0.12, x1 - x0, 0.9, 0.05);
  b.stairs(x0 + 1.2, x0 + 2.8, sz - 1.5, sz - 0.1, 0, 0.9, 0, "wood", "#d39a5a", "");
  b.stairs(x1 - 2.8, x1 - 1.2, sz - 1.5, sz - 0.1, 0, 0.9, 0, "wood", "#d39a5a", "");
  b.rectV("plaster", "#2d5a3c", 0, 1.7, d - 0.04, 9.4, 1.5, 1);
  b.m("wood", "#a8552c").box(0, 1.62, d - 0.1, 9.6, 0.08, 0.16);
  for (const x of [-2.5, 2.5]) {
    b.rectV("art", "#ffffff", x, 3.3, d - 0.08, 4.4, 2.6, 1, [0.254, 0.004, 0.496, 0.246]);
    b.box("metal", "#e6e2da", x, 5.9, d - 0.12, 4.6, 0.12, 0.14, false);
  }
  for (const s of [-1, 1]) {
    const a: V3 = [s * x1, 0.9, sz], e: V3 = [s * 5.6, 0.9, d - 0.1];
    b.m("slat", "#8f4522").quadOut(a, e, [e[0], H, e[2]], [a[0], H, a[2]], -s, 0, -0.4, [0, 0, 9, 0, 9, 7, 0, 7]);
    b.collide(Math.min(s * 8.4, s * x1), Math.max(s * 8.4, s * x1), 0.9, H, sz + 2, d);
    b.box("metal", "#202326", s * 5.4, 3.4, d - 0.4, 0.4, 1.1, 0.3, false);
  }
  b.m("plaster", "#f4ead6").quadOut([x0, H - 0.02, sz - 4], [x1, H - 0.02, sz - 4], [x1 - 6, H - 1.1, d], [x0 + 6, H - 1.1, d], 0, -1, 0);
  b.box("wood", "#3c2a20", 5, 0.9, sz + 1.6, 1.6, 1.1, 0.8);
  b.npc(5, sz + 2.5, 1, "Professor", false, 0.92, ["Welcome to CHEM 105. Look left, look right...", "Clickers out, please.", "This will be on the exam. Probably.", "Office hours are Tuesday at four."]);
  b.light(0, sz + 3, 9, 0.5, false, H);
  b.about("Strosacker Auditorium opened in 1958. Big lectures by day; the Film Society's movies, and its science fiction marathon, by night.", 2.9);
}

export const STROSACKER: Plan = { rect: { x0: -13, x1: 13, d: 29 }, H: 7.8, sub: "Lecture hall", build: strosacker };

// ---- Schmitt (Millis Science Center) --------------------------------------------------------------

function schmitt(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.5;
  b.shell("carpet", "#7a4a32", "brick", "#c8ab90", "plaster", "#f2ecdf");
  b.doors(0, 0, 0, 2.6, 2.4, "#5a3a24");
  // you come in at the front corner: the boards are on your right, the seats climb away on your left
  const bx = x0;
  b.rectV("slat", "#d08a4c", 3.2, 0, bx + 0.05, 5.4, H, 2);
  b.rectV("slat", "#d08a4c", d - 3.2, 0, bx + 0.05, 5.4, H, 2);
  for (const [z, y] of [[d / 2 - 3.6, 1.0], [d / 2 + 3.6, 1.0], [d / 2 - 3.6, 2.5], [d / 2 + 3.6, 2.5], [d / 2, 1.0]]) {
    b.rectV("plaster", "#3f8a68", z, y, bx + 0.1, 3.5, 1.4, 2);
    b.m("metal", "#c9ccd0").box(bx + 0.12, y - 0.05, z, 0.08, 0.05, 3.5);
  }
  b.rectV("art", "#ffffff", d / 2, 2.7, bx + 0.2, 6, 3.6, 2, [0.254, 0.004, 0.496, 0.246]);
  b.m("metal", "#e8e6e0").box(bx + 0.25, 6.3, d / 2, 0.16, 0.14, 6.2);
  b.box("wood", "#4a3626", bx + 2.6, 0, d / 2, 0.8, 1.0, 5);
  b.box("metal", "#22262a", bx + 2.6, 1.0, d / 2 + 1.6, 0.5, 0.4, 0.06, false);
  b.npc(bx + 1.6, d / 2 - 1.4, 2, "Professor", false, 0, ["And that's why entropy always wins.", "Exam two is in here. Bring a pencil.", "Yes, it's recorded. No, that's not an excuse."]);
  b.sign("Schmitt Auditorium", "", "#ffffff", "#51606b", -4.6, 3, 0.03, 2.8, 0);
  b.woodDoor(d - 3.2, bx + 0.06, 2, 1.1);
  // tiers
  const n = 14, w = 1.0, sx = 2.4;
  for (let i = 0; i < n; i++) {
    const x = sx + i * w, y = Math.round(i * 0.2 * 100) / 100;
    if (y > 0) {
      b.box("concrete", "#b9aa96", (x - 0.5 + x1) / 2, y - 0.2, (3.2 + d) / 2, x1 - (x - 0.5), 0.2, d - 3.2, false);
      b.collide(x - 0.5, x1, 0, y, 3.2, d);
      b.rectV("carpet", "#7a4a32", d / 2 + 0.4, y + 0.004 - 0.2, x - 0.505, 1.5, 0.2, 3);
      b.rectH("carpet", "#7a4a32", x - 0.5, d / 2 - 0.35, x + 0.5, d / 2 + 1.15, y + 0.004);
    }
    b.row(4, d / 2 - 0.5, x + 0.1, 3, y, "#1f4a50", 0.58, 2);
    b.row(d / 2 + 1.3, d - 0.8, x + 0.1, 3, y, "#1f4a50", 0.58, 2);
    if (b.r() < 0.6) b.npc(x - 0.25, 4.3 + Math.floor(b.r() * 8) * 0.58, 3, student(b), true, y, ["Is this seat taken?", "Did you do the reading?", "It's only week three."]);
  }
  for (let i = 3; i < n; i++) b.rail(sx + i * w - 0.5, 3.2, i < n - 1 ? sx + i * w + 0.5 : x1, 3.2, Math.round(i * 0.2 * 100) / 100, "bars", "#3a3d40", 0.95);
  b.late.push(() => {
    if (!b.doorNear(1.6, x1, 3, 1.6)) b.woodDoor(1.6, x1, 3, 1.1, 2.2, 0, "Locked. It goes up to the projection booth.");
  });
  // the side of the raked floor, brick
  for (let i = 1; i < n; i++) b.rectV("brick", "#b98f74", sx + i * w, 0, 3.2 - 0.005, w, i * 0.2, 1);
  for (let x = -6; x < x1; x += 3.6) for (const z of [4, 9, 14, 19]) {
    b.disc("light", "#fff0cc", x, z, 0.2, H - 0.03, 0, false, 12);
    b.light(x, z, 6, 0.3, false, H);
  }
  // sloped ceiling clouds
  for (let x = -3; x < x1 - 2; x += 5) b.m("plaster", "#f8f3e8").quadOut([x, H - 0.9, 0.6], [x + 3.6, H - 0.25, 0.6], [x + 3.6, H - 0.25, d - 0.6], [x, H - 0.9, d - 0.6], 0, -1, 0);
  b.about("Schmitt Auditorium is the big lecture hall of the Millis Science Center: chemistry, biology and physics classes of a few hundred meet here.", 2.9);
}

export const SCHMITT: Plan = { rect: { x0: -9, x1: 17, d: 22 }, H: 8.4, title: "Schmitt Auditorium", sub: "Millis Science Center", build: schmitt };

// ---- Rockefeller 301 ----------------------------------------------------------------------------

function rockefeller(b: Builder) {
  const { x0, x1, d, H } = b;
  b.base = 0.52;
  b.wain = { k: "wood", col: "#5b4532", h: 1.0 };
  b.shell("wood", "#b98a55", "plaster", "#efe9dc", "plaster", "#f6f3ea");
  b.doors(0, 0, 0, 2.4, 2.4, "#4a3626");
  const L = 6;
  b.partX(L, x0, x1, [[0, 2.6]], "#efe9dc", "plaster", H);
  b.sign("301", "Physics lecture hall", "#ffffff", "#4a3626", 0, 2.6, L - 0.12, 1.8, 1);
  b.rectH("tile", "#c9b79a", x0, 0, x1, L, 0.004);
  for (const x of [x0 + 2.5, x1 - 2.5]) {
    b.box("wood", "#6b4a32", x, 0, L - 0.4, 2.6, 2.1, 0.5);
    b.rectV("glass", "#cfe4ea", x, 0.7, L - 0.66, 2.4, 1.3, 1);
    b.m("metal", "#b8862e").box(x - 0.6, 0.9, L - 0.6, 0.4, 0.4, 0.1);
    b.ball("metal", "#c9ccd0", x + 0.5, 1.2, L - 0.55, 0.2);
  }
  b.sign("Michelson and Morley, 1887", "", "#f0e2bf", "#4a3626", x0 + 2.5, 2.3, L - 0.12, 2.6, 1);
  b.panel(14, x1 - 4, 1.2, 0, 2, 1.3, 0);
  b.box("wood", "#8a6a44", x0 + 0.5, 0, 2.6, 0.6, 0.45, 2.4);
  b.lightGrid(5, 5.5, 0.35, 0, L, x0, x1, H);
  // the hall: seats rake up toward the door, a level aisle cuts through to the benches and boards
  const z1 = d - 5.4, n = 10;
  for (let i = 0; i < n; i++) {
    const z = z1 - 0.6 - i * 1.15, y = Math.round(i * 0.22 * 100) / 100;
    for (const s of [-1, 1]) {
      const a = s < 0 ? x0 : 1.3, e = s < 0 ? -1.3 : x1;
      if (y > 0) {
        b.box("wood", "#b98a55", (a + e) / 2, y - 0.22, (L + 0.1 + z + 0.6) / 2, e - a, 0.22, z + 0.6 - L - 0.1, false);
        b.collide(a, e, 0, y, L + 0.1, z + 0.6);
        b.rectV("plaster", "#8a6a44", (L + z) / 2 + 0.3, 0, s < 0 ? -1.295 : 1.295, z + 0.6 - L, y, s < 0 ? 2 : 3);
      }
      if (y > 0.6) b.rail(s * 1.36, i === n - 1 ? L + 0.1 : z - 0.575, s * 1.36, z + 0.575, y, "bars", "#4a3626", 0.95);
      b.row(s < 0 ? x0 + 1.4 : 1.75, s < 0 ? -1.75 : x1 - 1.4, z, 0, y, "#5d6468", 0.58, 2);
    }
    if (b.r() < 0.5) b.npc((b.r() < 0.5 ? -1 : 1) * (2.2 + Math.floor(b.r() * 6) * 0.58), z + 0.3, 0, student(b), true, y, ["Physics 121 at 9 AM. Why.", "Einstein's whole thing started with an experiment right here.", "Can I borrow a pencil?"]);
  }
  b.windows(L + 2, d - 2, x0, 2, 2.6, 2.6, 1.5, 3.2);
  b.windows(L + 2, d - 2, x1, 3, 2.6, 2.6, 1.5, 3.2);
  for (const x of [x0, x1]) b.m("furn", "#3f2f22").box(x + (x < 0 ? 0.06 : -0.06), 5.5, (L + d) / 2, 0.1, 0.14, d - L);
  // dark timber surround, blue-black boards, the screen, oak demonstration benches
  for (const x of [-5.6, -2.5, 2.5, 5.6]) b.box("furn", "#33261c", x, 0, d - 0.25, 0.5, 4.6, 0.4, false);
  b.box("furn", "#33261c", 0, 4.5, d - 0.3, 12.2, 0.6, 0.5, false);
  for (const x of [-4, 0, 4]) {
    b.rectV("plaster", "#2b3440", x, 1, d - 0.06, 2.6, 1.6, 1);
    b.rectV("plaster", "#cfc9b8", x, 2.8, d - 0.06, 2.6, 1.5, 1);
  }
  b.rectV("art", "#ffffff", 0, 2.1, d - 0.32, 4, 2.8, 1, [0.254, 0.004, 0.496, 0.246]);
  for (const x of [-3, 3]) b.box("wood", "#9a7038", x, 0, d - 2.6, 4, 0.95, 0.9);
  b.npc(-2, d - 1.6, 1, "Professor", false, 0, ["Two physicists proved there was no ether a short walk from here.", "Drop the ball. Now tell me why.", "F equals m a. Write that down."]);
  b.rectV("art", "#ffffff", d - 3.6, 2.6, x0 + 0.1, 1.0, 1.3, 2, [0.004, 0.004, 0.246, 0.246]);
  b.lightGrid(5, 6, 0.36, L, d, x0, x1, H);
  b.about("Rockefeller Building is home to Physics. Michelson and Morley's 1887 experiment, which Einstein built on, was done near here.", 2.9);
}

export const ROCKEFELLER: Plan = { rect: { x0: -10, x1: 10, d: 25 }, H: 6.6, sub: "Physics", build: rockefeller };

// ---- chapels ------------------------------------------------------------------------------------

interface ChapelLook { wall: string; stone: "concrete" | "plaster" | "brick"; roof: string; floor: string; aisles: boolean; sign: string; glass: boolean; about: string; organ: boolean; toast: string }

/** A Gothic nave: pointed arcades and side aisles, stained glass, timber roof, pews, a raised choir. */
function chapel(o: ChapelLook): Plan["build"] {
  return (b) => {
    const { x0, x1, d, H } = b;
    const G: [number, number, number, number] = [0.254, 0.504, 0.496, 0.746]; // art cell 5
    b.base = 0.44;
    b.shell(o.floor === "stone" ? "tile" : "wood", o.floor === "stone" ? "#bdb3a2" : "#9a6a40", o.stone, o.wall, "plaster", o.roof);
    const nx = o.aisles ? x1 - 3.4 : x1 - 0.2; // nave half width
    const ys = H * 0.56, cz = d - 9; // springing; choir step
    // roof: a pointed timber vault over the nave
    b.vault("slat", o.roof, -nx, nx, 0, d, ys, H - ys - 0.15, true, 12, 3.2);
    b.lunette(o.stone, o.wall, -nx, nx, d - 0.02, 1, ys, H - ys, true);
    b.lunette(o.stone, o.wall, -nx, nx, 0.02, 0, ys, H - ys, true);
    const bay = 4;
    for (let z = 1.2; z < d; z += bay) {
      b.archX("wood", "#4a2f1d", -nx + 0.1, nx - 0.1, z, ys, H - ys - 0.3, 0.34, true, 12);
      for (const s of [-1, 1]) {
        b.cyl(o.stone, o.wall, s * nx, 0, z, 0.42, ys, 0.36, 10);
        b.cyl(o.stone, o.wall, s * nx, 0, z, 0.6, 0.5, 0.5, 10, false);
        b.cyl(o.stone, o.wall, s * nx, ys - 0.4, z, 0.36, 0.4, 0.6, 10, false);
        if (o.aisles && z + bay < d) {
          // arcade: pointed arch between piers with wall above
          b.archZ(o.stone, o.wall, z, z + bay, s * nx, ys * 0.62, ys * 0.3, 0.5, true, 8);
          const top = ys + 0.1;
          const m = 8;
          for (let k = 0; k < m; k++) {
            const t0 = k / m, t1 = (k + 1) / m;
            const f = (t: number) => ys * 0.62 + ys * 0.3 * Math.sqrt(Math.max(0, 1 - ((Math.abs(t * 2 - 1) + 0.35) / 1.35) ** 2));
            for (const e of [-1, 1]) {
              const X = s * nx + e * 0.2;
              b.m(o.stone, o.wall).quadOut([X, f(t0), z + t0 * bay], [X, f(t1), z + t1 * bay], [X, top, z + t1 * bay], [X, top, z + t0 * bay], e, 0, 0, [z + t0 * bay, f(t0), z + t1 * bay, f(t1), z + t1 * bay, top, z + t0 * bay, top]);
            }
          }
        }
      }
      // lanterns
      if (z > 3 && z < cz) {
        b.box("metal", "#2d2722", 0, H * 0.5, z + 2, 0.03, H * 0.42, 0.03, false);
        b.cyl("light", "#ffdf9c", 0, H * 0.5 - 0.7, z + 2, 0.22, 0.7, 0.3, 8, false);
        b.light(0, z + 2, 8, 0.34, false, H * 0.5);
      }
    }
    if (o.aisles)
      for (const s of [-1, 1]) {
        const xa = s < 0 ? x0 : nx, xb = s < 0 ? -nx : x1;
        b.rectH("slat", "#6b4a30", xa, 0, xb, d, ys * 0.98, false);
        for (let z = 3; z < d; z += 5) b.light((xa + xb) / 2, z, 4, 0.24, false, 4);
      }
    // stained glass down both sides and over the ends
    for (const s of [-1, 1])
      for (let z = 1.2 + bay / 2; z < d - 1; z += bay) {
        const wx = s < 0 ? x0 + 0.04 : x1 - 0.04, dir = s < 0 ? 2 : 3;
        if (o.glass) b.rectV("art", "#ffffff", z, 2.1, wx, 1.6, ys * 0.5, dir, G);
        else b.rectV("window", "#ffffff", z, 2.1, wx, 1.6, ys * 0.5, dir, [0, 0.4, 0.498, 1]);
        b.archZ(o.stone, "#d9cdb8", z - 0.95, z + 0.95, wx - s * 0.05, 2.1 + ys * 0.5, 0.9, 0.2, true, 6);
        b.light(wx - s * 1.5, z, 3.4, 0.22, false, 3);
      }
    b.rectV("art", "#ffffff", 0, ys * 0.42, d - 0.06, nx * 0.9, ys * 0.85, 1, G);
    for (const x of [-nx * 0.45, -nx * 0.15, nx * 0.15, nx * 0.45]) b.box(o.stone, "#e2d8c6", x, ys * 0.42, d - 0.12, 0.14, ys * 0.85, 0.14, false);
    b.archX(o.stone, "#e2d8c6", -nx * 0.47, nx * 0.47, d - 0.12, ys * 1.27, 1.4, 0.3, true, 8);
    b.rectV("art", "#ffffff", 0, ys * 0.62, 0.06, nx * 0.6, ys * 0.6, 0, G);
    // way in
    b.doors(0, 0, 0, 2.6, 2.5, "#4a2f1d", "#5b1f27");
    b.archX(o.stone, "#e2d8c6", -1.6, 1.6, 0.16, 2.6, 1.3, 0.34, true, 8);
    b.m("carpet", "#6b2230").box(0, 0, cz / 2 + 1, 1.8, 0.014, cz - 3);
    // pews
    for (let z = 4.6; z < cz - 1.6; z += 1.15)
      for (const s of [-1, 1]) {
        const len = nx - 2, x = s * (1.1 + len / 2);
        b.m("wood", "#7a4f2d").box(x, 0.38, z, len, 0.07, 0.44);
        b.m("wood", "#6b4527").box(x, 0.1, z - 0.24, len, 0.85, 0.06);
        for (const e of [-1, 1]) b.m("wood", "#5c3a20").box(x + (e * len) / 2, 0, z - 0.04, 0.08, 0.98, 0.56);
        b.collide(x - len / 2, x + len / 2, 0, 0.46, z - 0.28, z + 0.24);
        for (let q = -len / 2 + 0.5; q < len / 2; q += 0.8) b.stations.push({ kind: "sit", x: x + q, z: z + 0.3, y: 0, r: 0.6, label: "Sit", yaw: Math.PI });
      }
    // choir, organ, table
    b.box("tile", "#c4b8a4", 0, 0, (cz + d) / 2, x1 - x0, 0.36, d - cz);
    b.box("wood", "#6b4527", 0, 0.36, d - 2, 2.6, 1.0, 0.9);
    b.m("fabric", "#f4efe2").box(0, 1.36, d - 2, 2.7, 0.04, 0.95);
    for (const x of [-0.9, 0.9]) {
      b.cyl("metal", "#c9a654", x, 1.4, d - 2, 0.05, 0.35, 0.05, 8, false);
      b.ball("light", "#fff0c0", x, 1.82, d - 2, 0.05, 0.1);
    }
    for (const s of [-1, 1]) {
      b.box("wood", "#6b4527", s * (nx - 0.8), 0.36, cz + 3, 0.5, 1.0, 4.4);
      b.box("wood", "#5c3a20", s * (nx - 0.3), 0.36, cz + 3, 0.2, 1.7, 4.4);
      if (o.organ) {
        b.box("wood", "#5c3a20", s * (nx - 0.35), 2.8, cz + 3, 0.5, 0.4, 4.2, false);
        for (let k = 0; k < 13; k++) b.cyl("metal", "#cdb980", s * (nx - 0.35), 3.2, cz + 1.1 + k * 0.32, 0.12, 2.2 + Math.abs(k - 6) * 0.28, 0.12, 7, false);
      }
    }
    b.box("wood", "#6b4527", -2.8, 0.36, cz + 0.8, 0.8, 1.15, 0.6);
    b.light(0, d - 3, 8, 0.5, false, 5);
    b.stations.push({ kind: "toast", x: 0, z: cz - 0.8, y: 0, r: 2, label: "Reflect", text: o.toast, icon: "🕯️" });
    b.about(o.about, 2.9);
    void o.sign;
  };
}

export const AMASA: Plan = {
  rect: { x0: -9.5, x1: 9.5, d: 38 }, H: 14.5, sub: "Chapel",
  build: chapel({ wall: "#e2d6bf", stone: "concrete", roof: "#6b4628", floor: "stone", aisles: true, sign: "Amasa Stone Chapel", glass: true, organ: true, toast: "A quiet moment. The stained glass glows.", about: "Amasa Stone Chapel, 1911, was designed by Henry Vaughan and given by Flora Stone Mather and Clara Stone Hay in memory of their father." }),
};
export const HARKNESS: Plan = {
  rect: { x0: -8, x1: 8, d: 27 }, H: 11, sub: "Chapel and concert hall",
  build: chapel({ wall: "#efe6d2", stone: "plaster", roof: "#7a4f2d", floor: "wood", aisles: false, sign: "Harkness Chapel", glass: true, organ: true, toast: "Somebody is warming up on the harpsichord.", about: "Harkness Chapel opened in 1902 for the women's college. Today the Department of Music plays its concerts here." }),
};
export const COVENANT: Plan = {
  rect: { x0: -11, x1: 11, d: 44 }, H: 17, sub: "Church",
  build: chapel({ wall: "#d9cbb0", stone: "concrete", roof: "#5c3d24", floor: "stone", aisles: true, sign: "Church of the Covenant", glass: true, organ: true, toast: "The organ hums under your feet.", about: "The Church of the Covenant was finished in 1911 to a design by Ralph Adams Cram." }),
};
