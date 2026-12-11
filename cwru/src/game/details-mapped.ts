// Small things OpenStreetMap has surveyed one by one, at their real spots: HealthLine and shuttle stops, parking gate
// arms, plate-reader cameras, campus map and notice boards, bike repair stands, grills, little libraries, lockers.
// Read from OSM December 2026 ((c) OpenStreetMap contributors). Look: the usual model of each.

import * as THREE from "three";
import { B_BUILD, B_PATH, B_ROAD, B_WATER, nearPath, yawTo, type Site } from "./details-kit";
import { buildStation, thing, type Protos } from "./details-props";
import { face } from "./type";
import { Kit } from "./world-kit";

/** HealthLine kerb stations: [x, z, name on the sign]. */
const STATIONS: [number, number, string][] = [
  [1.3, -281.3, "Adelbert"], [13.2, -327, "Adelbert"], [150.3, -438.5, "Cornell"], [124, -443.8, "Cornell"], [346.8, -678.7, ""], [409.5, -713.4, ""], [517.2, -857.5, ""], [582.2, -894, ""],
];
const GATES: [number, number][] = [[84.2, 365.8], [30.5, -89.9], [0.3, -1082.2], [-171.8, -1083.8], [-169.4, -1077.9], [489.3, -766.1], [224.3, -600.7], [452.3, -854], [411.9, -821.6], [346.6, -472.4], [484.6, -630.9], [8.9, -150.9], [12.6, -147.7], [-32.2, -186.1], [67.1, -56], [72, -55.6], [313.1, -774]];
/** Plate readers: [x, z, compass direction it looks]. */
const READERS: [number, number, number][] = [
  [246.5, -545.8, 50], [209.9, -527.7, 220], [-69.2, -840.2, 215], [-196.6, -417.8, 215], [119.3, -1292.7, 240], [115.8, -45.5, 10], [291.9, 98.7, 150], [228.6, -841.6, 205], [265.1, -380.9, 70], [183.6, 15.5, 340], [9.9, -198.4, 25],
  [86.6, -353.4, 115], [226, -553.8, 275], [485.6, -463.7, 215], [305.2, -492.4, 155], [375.6, -715, 300], [428.1, -1278.6, 140], [293.6, -1265.2, 220], [-127.8, -127.7, 10], [17.4, 288.9, 328], [418.8, 467.8, 0], [-66.3, -742.8, 0], [238.3, 75.4, 14], [518.6, -220.2, 340], [64.6, -273.2, 145],
];
const NOTICE: [number, number][] = [[18.5, -478.3], [58.2, -635.9], [186.6, -1090.3], [486, 322.1], [542.3, 385], [208.2, -984.2], [-64.5, -24.8], [-51.4, -411.3], [239.2, 101.7], [292.6, 143.8], [237.2, -494.7], [287.1, 419.7], [262.1, 438.5], [294.4, -581.5]];
const MAPS: [number, number][] = [[228.9, 138], [193, -888.3], [-42.7, -799.5], [-72.6, -831.9], [-138, -644.8], [-176.6, -325.7], [-168.9, -142.6], [-199.5, -491.2], [152.9, -476.3]];
const REST: [string, number, number][] = [
  ["fixit", 350.2, -109.3], ["fixit", 210.2, -987.2], ["fixit", 339.8, -51.5], ["fixit", -84.6, -374.9],
  ["grill", 118.5, -1007.7], ["grill", 337.8, -1126.3], ["grill", 329.6, -974.6], ["grill", 383.4, -922.2], ["grill", 640.1, 272.2], ["grill", 559.9, 398.1], ["grill", 612.4, 328.2], ["grill", 190.4, -1150], ["grill", 333.5, -1124.4],
  ["library", 462.7, -765.5], ["library", -222.1, -814.4], ["locker", 466.7, 322.3], ["locker", 224.6, -569],
];
/** The big blue "CWRU" boxes at two ways in: [x, z, compass direction it faces]. */
const BLUE: [number, number, number][] = [[77.6, 338.6, 270], [-70.5, -152.4, 330]];

function protos(P: Protos) {
  const add = (name: string, hx: number, hz: number, h: number, f: (k: Kit) => void, near = false) => {
    const k = new Kit();
    f(k);
    P[name] = { g: k.build(), hx, hz, h, near };
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // gate arm: cabinet at x 0, striped arm out to +x
  add("gatearm", 0.25, 0.2, 1.1, (k) => {
    k.box(0.36, 1.05, 0.32, 0, 0.55, 0, 0xd9a520).box(0.4, 0.08, 0.36, 0, 1.1, 0, 0x2a2c2e).box(0.5, 0.08, 0.46, 0, 0.02, 0, 0x8f8c85);
    for (let i = 0; i < 8; i++) k.box(0.42, 0.09, 0.04, 0.35 + i * 0.42, 0.95, -0.2, i % 2 ? 0xc22420 : 0xf0f0ec);
  });
  // ticket / card post a car pulls up to
  add("gatepost", 0.18, 0.18, 1.2, (k) => {
    k.box(0.1, 1.0, 0.1, 0, 0.5, 0, 0x2a2c2e).box(0.28, 0.36, 0.22, 0, 1.1, 0, 0x33383d).box(0.16, 0.1, 0.01, 0, 1.17, -0.112, 0x86b7d6);
  });
  // solar plate-reader camera on a thin black pole
  add("platecam", 0.08, 0.08, 2, (k) => {
    k.cyl(0.04, 0.05, 3.7, 8, 0, 0, 0, 0x16181a).cyl(0.13, 0.13, 0.03, 10, 0, 0, 0, 0x2a2c2e);
    k.box(0.13, 0.13, 0.26, 0, 3.05, -0.16, 0x1c1f22).box(0.08, 0.08, 0.01, 0, 3.05, -0.295, 0x3a4650);
    k.box(0.62, 0.03, 0.42, 0, 3.78, 0, 0x1a2a44, 0, 0.5);
  });
  // glass-fronted notice case on two posts
  add("notice", 0.75, 0.1, 1.9, (k) => {
    for (const x of [-0.68, 0.68]) k.box(0.08, 2.0, 0.08, x, 1.0, 0, 0x22262a);
    k.box(1.36, 1.0, 0.1, 0, 1.4, 0, 0x22262a).box(1.5, 0.06, 0.2, 0, 2.02, 0, 0x22262a);
  });
  // slanted area map on two legs
  add("mapstand", 0.6, 0.25, 1.1, (k) => {
    for (const x of [-0.45, 0.45]) k.box(0.07, 0.95, 0.07, x, 0.48, 0.08, 0x3b4046);
    k.box(1.2, 0.04, 0.82, 0, 1.0, 0, 0x3b4046, 0, 0.6);
  });
  // bike repair stand: steel column, hanging arms, tools on cables, pump
  add("fixit", 0.25, 0.2, 1.5, (k) => {
    k.box(0.22, 1.35, 0.14, 0, 0.68, 0, 0x0a3a86).box(0.4, 0.02, 0.34, 0, 0.01, 0, 0x8d9296).box(0.2, 0.3, 0.02, 0, 1.0, -0.08, 0xe8eaec);
    for (const x of [-0.16, 0.16]) k.limb(v(x * 0.6, 1.36, 0), v(x * 1.4, 1.46, -0.55), 0.025, 0.025, 6, 0x9aa0a6);
    for (let i = 0; i < 5; i++) k.cyl(0.008, 0.008, 0.35, 4, -0.08 + i * 0.04, 0.45 + (i % 2) * 0.1, -0.09, 0x1a1a1a);
    k.cyl(0.035, 0.035, 0.75, 8, 0.42, 0, 0.05, 0x9aa0a6).box(0.26, 0.04, 0.04, 0.42, 0.8, 0.05, 0x1a1a1a);
  });
  // charcoal grill on a post
  add("grill", 0.3, 0.25, 1.0, (k) => {
    k.cyl(0.04, 0.04, 0.75, 8, 0, 0, 0, 0x2a2b2c).box(0.6, 0.02, 0.42, 0, 0.76, 0, 0x1c1c1c);
    k.box(0.6, 0.22, 0.02, 0, 0.87, 0.2, 0x1c1c1c).box(0.02, 0.22, 0.42, -0.29, 0.87, 0, 0x1c1c1c).box(0.02, 0.22, 0.42, 0.29, 0.87, 0, 0x1c1c1c).box(0.56, 0.015, 0.36, 0, 0.94, 0, 0x5a5a58);
  });
  add("library", 0.25, 0.2, 1.5, (k) => {
    k.box(0.1, 1.0, 0.1, 0, 0.5, 0, 0x7a5a3a).box(0.5, 0.52, 0.36, 0, 1.25, 0, 0x2f6f8f).box(0.4, 0.4, 0.01, 0, 1.24, -0.185, 0x9fb7bd);
    for (let i = 0; i < 6; i++) k.box(0.045, 0.22, 0.006, -0.14 + i * 0.055, 1.16, -0.192, [0xb33a2a, 0x2a4a8a, 0xe0c060, 0x3a7a4a, 0x8a3a7a, 0xe8e4da][i]);
    for (const s of [-1, 1]) k.box(0.36, 0.03, 0.46, s * 0.14, 1.6, 0, 0x5a4632, 0, 0, s * -0.5);
  });
  add("locker", 1.5, 0.35, 2.0, (k) => {
    k.box(3.0, 2.0, 0.6, 0, 1.0, 0, 0x2b5a8c).box(3.05, 0.06, 0.66, 0, 2.02, 0, 0x22262a);
    for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) if (c !== 2 || r > 3 || r < 2) k.box(0.46, 0.36, 0.015, -1.25 + c * 0.5, 0.25 + r * 0.38, -0.305, 0xd5d9dc);
    k.box(0.3, 0.24, 0.02, -0.25, 1.35, -0.31, 0x182430);
  });
  add("bluebox", 1.5, 0.45, 1.7, (k) => {
    k.box(3.2, 0.14, 1.1, 0, 0.05, 0, 0x9b968b).box(3.0, 1.6, 0.9, 0, 0.92, 0, 0x0536a0);
  });
}

export function buildMapped(s: Site, P: Protos) {
  protos(P);
  for (const [x, z, name] of STATIONS) buildStation(s, P, x, z, name);
  const street = (x: number, z: number) => nearPath(s.data, x, z, (p) => p.kind === "road" || p.kind === "major" || p.kind === "service");
  const any = (x: number, z: number) => nearPath(s.data, x, z, (p) => p.kind === "footway" || p.kind === "cycleway" || p.kind === "road" || p.kind === "major");
  const walk = (x: number, z: number) => {
    const n = any(x, z);
    return n && n.d > 0.2 ? yawTo(n.x - x, n.z - z) : 0;
  };
  for (const [x, z] of GATES) {
    const r = street(x, z);
    if (!r || r.d > 8) continue;
    // cabinet just off the right-hand kerb, arm over the lane
    const off = Math.min(r.w / 2, 3.4) + 0.3, X = r.x + r.tz * off, Z = r.z - r.tx * off, yaw = Math.atan2(-r.tx, -r.tz);
    if (s.map.at(X, Z) & B_BUILD) continue;
    // local +x must point back over the road
    const px = Math.cos(yaw), pz = -Math.sin(yaw), turn = px * (r.x - X) + pz * (r.z - Z) > 0 ? yaw : yaw + Math.PI;
    thing(s, P, "gatearm", X, Z, turn, { y: s.terrain.at(X, Z) });
    s.keep.push([X, Z]); // the arm lies across the lane
    thing(s, P, "gatepost", X - r.tx * 2.6, Z - r.tz * 2.6, turn);
  }
  const deg = (d: number) => {
    const a = (d * Math.PI) / 180;
    return yawTo(Math.sin(a), -Math.cos(a));
  };
  for (const [x, z, d] of READERS) {
    const at = s.map.spot(x, z, 0.2, B_ROAD | B_BUILD, 5);
    if (at) thing(s, P, "platecam", at[0], at[1], deg(d));
  }
  const spot = (x: number, z: number, r: number) => s.map.spot(x, z, r, B_ROAD | B_BUILD | B_PATH | B_WATER, 5);
  for (const [x, z] of NOTICE) {
    const at = spot(x, z, 0.75);
    if (!at) continue;
    const yaw = walk(at[0], at[1]), y = s.terrain.at(at[0], at[1]);
    thing(s, P, "notice", at[0], at[1], yaw);
    for (const side of [-1, 1] as const) s.boards.face(noticeBoard(s, (Math.abs(Math.round(x)) + (side > 0 ? 1 : 0)) % 3), at[0], y, at[1], yaw, 0, 1.4, side * 0.055, side);
  }
  for (const [x, z] of MAPS) {
    const at = spot(x, z, 0.6);
    if (!at) continue;
    thing(s, P, "mapstand", at[0], at[1], walk(at[0], at[1]));
  }
  for (const [name, x, z] of REST) {
    const at = spot(x, z, name === "locker" ? 1.4 : 0.4);
    if (at) thing(s, P, name, at[0], at[1], walk(at[0], at[1]));
  }
  for (const [x, z, d] of BLUE) {
    const at = spot(x, z, 1.6);
    if (!at) continue;
    const yaw = deg(d), y = s.terrain.at(at[0], at[1]);
    thing(s, P, "bluebox", at[0], at[1], yaw);
    const big = s.boards.board("bluebox", 2.9, 1.5, (g, w, h) => {
      g.fillStyle = "#0536a0";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff";
      g.textAlign = "center";
      g.font = `800 82px ${face("ui")}`;
      g.fillText("CWRU", w / 2, 96);
      g.font = `600 15px ${face("ui")}`;
      g.fillText("Case Western Reserve University", w / 2, 126);
    });
    for (const side of [-1, 1] as const) s.boards.face(big, at[0], y, at[1], yaw, 0, 0.92, side * 0.455, side);
  }
}

function noticeBoard(s: Site, i: number) {
  return s.boards.board("notice" + i, 1.22, 0.86, (g, w, h) => {
    g.fillStyle = "#b08a5c";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#003071";
    g.fillRect(0, 0, w, 12);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.font = `700 8px ${face("ui")}`;
    g.fillText("CAMPUS NOTICES", w / 2, 9);
    const paper = ["#ffffff", "#f6e58a", "#cfe6ff", "#ffd2d8", "#d8f3d0", "#ffffff", "#ffe0b0"];
    const heads = ["FINALS STUDY", "ROOM FOR RENT", "OPEN MIC", "TUTORING", "SHUTTLE TIMES", "CLUB FAIR", "LAB VOLUNTEERS", "BIKE FOR SALE"];
    for (let n = 0; n < 8; n++) {
      const x = 4 + (n % 4) * 29.4 + ((n * 7 + i * 3) % 4), y = 16 + Math.floor(n / 4) * 35 + ((n * 5 + i) % 4), pw = 24, ph = 31;
      g.fillStyle = paper[(n + i * 2) % paper.length];
      g.fillRect(x, y, pw, ph);
      g.fillStyle = "#1d2733";
      g.font = `700 3.1px ${face("ui")}`;
      g.fillText(heads[(n + i * 3) % heads.length], x + pw / 2, y + 5.5, pw - 2);
      g.fillStyle = "rgba(30,40,50,0.45)";
      for (let l = 0; l < 5; l++) g.fillRect(x + 3, y + 10 + l * 3.6, pw - 6 - ((l * 5 + n) % 7), 1.1);
      g.fillStyle = "#c22420";
      g.beginPath();
      g.arc(x + pw / 2, y + 1.6, 1, 0, 7);
      g.fill();
    }
  }, 220);
}
