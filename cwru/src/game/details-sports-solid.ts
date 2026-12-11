// What stands up on the ball fields and courts (see details-sports.ts): goals, hoops, nets, bleachers, dugouts,
// floodlights and the scoreboard, all stamped into the details meshes.

import * as THREE from "three";
import type { XZ } from "./contracts";
import { B_BUILD, block, yawTo, type Site } from "./details-kit";
import { HOOPS_CARLTON, HOOPS_NORTH, OVAL } from "./sports-data";
import { face } from "./type";
import { Kit } from "./world-kit";

const C = (hex: number) => new THREE.Color(hex);
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const WHITE = 0xe8e9e6, ALU = 0xbfc5c9, STEEL = 0x8f969b;

/** Prototypes; local -z = the field in front of it. */
function protos(): Record<string, THREE.BufferGeometry> {
  const made: Record<string, THREE.BufferGeometry> = {};
  const proto = (name: string, f: (k: Kit) => void) => {
    const k = new Kit();
    f(k);
    made[name] = k.build();
  };
  proto("uprights", (k) => {
    const Y = 0xd9bf3f;
    k.cyl(0.09, 0.09, 2.3, 10, 0, 0, 1.6, Y);
    k.limb(v3(0, 2.25, 1.6), v3(0, 2.95, 1.1), 0.09, 0.09, 8, Y).limb(v3(0, 2.92, 1.15), v3(0, 3.05, 0), 0.09, 0.09, 8, Y);
    k.box(5.64, 0.12, 0.12, 0, 3.05, 0, Y);
    for (const x of [-2.82, 2.82]) k.cyl(0.045, 0.05, 7.6, 6, x, 3.05, 0, Y);
    k.cyl(0.24, 0.24, 1.7, 10, 0, 0.05, 1.6, 0x17284d); // pad
  });
  proto("goal", (k) => {
    const w = 3.66, h = 2.44, dt = 0.9, db = 2;
    for (const x of [-w, w]) {
      k.box(0.12, h, 0.12, x, h / 2, 0, WHITE);
      k.limb(v3(x, h, 0), v3(x, h, dt), 0.03, 0.03, 5, WHITE).limb(v3(x, h, dt), v3(x, 0.05, db), 0.03, 0.03, 5, WHITE).limb(v3(x, 0.05, 0), v3(x, 0.05, db), 0.03, 0.03, 5, WHITE);
      for (let i = 1; i < 6; i++) k.limb(v3(x, (h * i) / 6, 0), v3(x, (h * i) / 6, db - ((db - dt) * i) / 6), 0.008, 0.008, 3, WHITE);
    }
    k.box(w * 2 + 0.12, 0.12, 0.12, 0, h, 0, WHITE);
    k.box(w * 2, 0.06, 0.06, 0, 0.05, db, WHITE);
    for (let i = 1; i < 18; i++) k.limb(v3(-w + (i * 2 * w) / 18, h, dt), v3(-w + (i * 2 * w) / 18, 0.05, db), 0.008, 0.008, 3, WHITE);
    for (let i = 0; i < 6; i++) k.box(w * 2, 0.014, 0.014, 0, (h * (i + 1)) / 6, db - ((db - dt) * (i + 1)) / 6, WHITE);
  });
  proto("hoop", (k) => {
    k.limb(v3(0, -0.2, 1.4), v3(0, 3.2, 1.2), 0.08, 0.07, 8, 0x2a2d30).limb(v3(0, 3.15, 1.22), v3(0, 3.35, 0.05), 0.06, 0.05, 6, 0x2a2d30);
    k.box(1.8, 1.06, 0.04, 0, 3.4, 0, 0xe4e6e6);
    k.box(0.6, 0.45, 0.045, 0, 3.22, -0.004, 0xb8402e);
    k.box(0.5, 0.36, 0.05, 0, 3.22, -0.004, 0xe4e6e6);
    const t = new THREE.TorusGeometry(0.23, 0.014, 5, 14);
    t.rotateX(Math.PI / 2).translate(0, 3.05, -0.3);
    k.add(t, 0xd2552b);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      k.limb(v3(Math.cos(a) * 0.23, 3.04, -0.3 + Math.sin(a) * 0.23), v3(Math.cos(a + 0.4) * 0.14, 2.62, -0.3 + Math.sin(a + 0.4) * 0.14), 0.007, 0.007, 3, 0xe4e6e6);
    }
  });
  proto("volley", (k) => {
    for (const x of [-4.9, 4.9]) k.cyl(0.05, 0.05, 2.6, 8, x, 0, 0, 0x3a3d40);
    for (const y of [1.45, 2.42]) k.box(9.8, 0.07, 0.02, 0, y, 0, 0xe4e2da);
    for (let i = 1; i < 60; i++) k.box(0.012, 0.95, 0.012, -4.9 + (i * 9.8) / 60, 1.93, 0, 0x2c2e30);
    for (let i = 1; i < 6; i++) k.box(9.8, 0.012, 0.012, 0, 1.45 + i * 0.162, 0, 0x2c2e30);
  });
  for (const [n, h] of [["flood20", 20], ["flood25", 25], ["flood9", 9]] as const)
    proto(n, (k) => {
      k.cyl(0.13, 0.26, h, 10, 0, 0, 0, STEEL);
      for (const y of h > 10 ? [h - 0.2, h - 1.2] : [h - 0.2]) {
        k.box(h > 10 ? 3.4 : 1.6, 0.12, 0.12, 0, y, 0, STEEL);
        for (const x of h > 10 ? [-1.4, -0.47, 0.47, 1.4] : [-0.6, 0.6]) k.box(0.55, 0.5, 0.3, x, y + 0.1, -0.2, 0xd4d8da, 0, -0.5);
      }
    });
  proto("pole", (k) => k.box(1, 1, 1, 0, 0.5, 0, 0xffffff));
  // a short aluminium bleacher, five rows
  proto("bleacher", (k) => {
    for (let i = 0; i < 5; i++) {
      k.box(5.6, 0.05, 0.28, 0, 0.45 + i * 0.28, -1.5 + i * 0.75, ALU);
      k.box(5.6, 0.04, 0.3, 0, 0.12 + i * 0.28, -1.75 + i * 0.75, ALU);
      for (const x of [-2.5, 0, 2.5]) k.box(0.06, 0.45 + i * 0.28, 0.06, x, (0.45 + i * 0.28) / 2, -1.5 + i * 0.75, STEEL);
    }
    for (const x of [-2.8, 2.8]) k.box(0.04, 0.04, 3.4, x, 1.75, 0, STEEL, 0, -0.35);
    k.box(5.6, 0.05, 0.05, 0, 2.5, 1.7, STEEL);
  });
  proto("dugout", (k) => {
    k.box(15.6, 2.3, 0.2, 0, 1.15, 1.4, 0x7d786e);
    for (const x of [-7.7, 7.7]) k.box(0.2, 2.3, 2.8, x, 1.15, 0, 0x7d786e);
    for (let i = 0; i < 5; i++) k.box(0.12, 2.35, 0.12, -7.6 + i * 3.8, 1.17, -1.35, 0x3a3f44);
    k.box(16.2, 0.1, 3.5, 0, 2.5, -0.05, 0xa8aaa6, 0, 0.06);
    k.box(15, 0.06, 0.4, 0, 0.5, 1.0, 0x6d5136);
    k.box(15, 0.3, 0.05, 0, 0.9, 1.25, 0x6d5136);
    for (let i = 0; i < 14; i++) k.box(0.04, 1.0, 0.04, -7.2 + i * 1.1, 0.5, -1.3, 0x3a3f44);
    k.box(15.4, 0.05, 0.05, 0, 1.0, -1.3, 0x3a3f44);
  });
  // a six-row grandstand with a dark press box behind it
  const grand = (name: string, w: number, box: number) =>
    proto(name, (k) => {
      const n = Math.floor(w / 0.56);
      for (let i = 0; i < 6; i++) {
        k.box(w, 0.9 + i * 0.34, 0.8, 0, (0.9 + i * 0.34) / 2, 0.4 + i * 0.8, 0x97948c);
        for (let j = 0; j < n; j++)
          if (Math.abs(j - n / 2) > 1) k.box(0.46, 0.42, 0.08, -w / 2 + (j + 0.5) * (w / n), 1.2 + i * 0.34, 0.75 + i * 0.8, 0x24407a).box(0.46, 0.06, 0.36, -w / 2 + (j + 0.5) * (w / n), 1.1 + i * 0.34, 0.55 + i * 0.8, 0x24407a);
      }
      for (const y of [1.4, 1.9]) k.box(w, 0.05, 0.05, 0, y, 0.03, STEEL);
      for (let i = 0; i <= 8; i++) k.box(0.05, 1.05, 0.05, -w / 2 + (i * w) / 8, 1.42, 0.03, STEEL);
      k.box(box, 5.6, 4, 0, 2.8, 6.9, 0x8f5a48);
      k.box(box - 0.6, 1.5, 0.1, 0, 4.2, 4.88, 0x191e23);
      for (let i = 1; i < 6; i++) k.box(0.08, 1.5, 0.14, -box / 2 + 0.3 + (i * (box - 0.6)) / 6, 4.2, 4.86, 0xd5d6d2);
      k.box(box + 0.4, 0.25, 4.6, 0, 5.7, 6.7, 0x2a2c2f);
    });
  grand("grandstand", 14.5, 8.4);
  grand("grandstand2", 10.4, 7);
  return made;
}

export function sportSolids(s: Site) {
  const gy = (x: number, z: number) => s.terrain.at(x, z);
  const made = protos();
  const put = (name: string, x: number, z: number, yaw: number) => s.solid.put(made[name], x, gy(x, z), z, yaw);

  // ---- DiSanto
  const f = OVAL;
  for (const k of [-1, 1]) {
    const [x, z] = f.to(0, k * 54.86), [px, pz] = f.to(0, k * 56.46);
    put("uprights", x, z, f.yaw + (k < 0 ? Math.PI : 0));
    block(s, px, pz, f.yaw, 0.25, 0.25, 3);
  }
  for (const [x, z, yx, yz] of [[409.8, -1125.2, 0, 1], [418.2, -1124.4, 0, 1], [420.6, -984.6, -1, 0], [417.4, -974.6, 0, -1]]) {
    put("goal", x, z, yawTo(yx, yz));
    block(s, x - yx, z - yz, yawTo(yx, yz), 3.7, 1.1, 2.4);
  }
  const flood = (n: string, x: number, z: number, dx: number, dz: number) => {
    const at = s.map.spot(x, z, 0.5, 63, 4) ?? [x, z];
    put(n, at[0], at[1], yawTo(dx, dz));
    block(s, at[0], at[1], 0, 0.28, 0.28, 8);
  };
  for (const z of [-1087.5, -1063.5, -1023.5, -1000]) flood("flood25", 332.2, z, 1, 0);
  stands(s);
  scoreboard(s);

  // ---- Van Horn, Freiberger
  for (const [x, z, dx, dz] of [[164.6, 190.6, 0.3, 1], [113.2, 229.4, 0.9, 0.5], [204.8, 233.6, -0.9, 0.5], [165.2, 299.2, -0.4, -1]]) flood("flood20", x, z, dx, dz);
  for (const [x, z] of [[-135.9, -453.6], [-133.4, -428.4]]) flood("flood9", x, z, -1, 0.2);

  // ---- the ball parks
  for (const [x, z, dx, dz] of [[307.4, -1223.1, 1, 0], [345.7, -1186.1, 0, -1], [121.4, -1214.5, 1, 0], [145.9, -1190.8, 0, -1]]) {
    put("dugout", x, z, yawTo(dx, dz));
    block(s, x - dx * 1.4, z - dz * 1.4, yawTo(dx, dz), 7.8, 0.15, 2.4);
    s.map.line([[x - dz * 7, z - dx * 7], [x + dz * 7, z + dx * 7]], 2, B_BUILD);
  }
  for (const [n, x, z, dx, dz, w, box] of [["grandstand", 312.1, -1190.4, 0.67, -0.74, 14.5, 8.4], ["grandstand2", 123.2, -1193, 0.68, -0.73, 10.4, 7]] as const) {
    const yaw = yawTo(dx, dz);
    put(n, x, z, yaw);
    for (let i = 0; i < 6; i++) block(s, x - dx * (0.4 + i * 0.8), z - dz * (0.4 + i * 0.8), yaw, w / 2, 0.4, 0.9 + i * 0.34);
    block(s, x - dx * 6.9, z - dz * 6.9, yaw, box / 2, 2, 5.7);
    s.map.disc(x - dx * 4, z - dz * 4, 7, B_BUILD);
  }
  for (const [x, z, dx, dz] of [[304.8, -1203.4, 1, 0], [325.5, -1183.6, 0, -1], [119, -1200.4, 1, 0], [131.8, -1188.3, 0, -1]]) {
    put("bleacher", x, z, yawTo(dx, dz));
    block(s, x, z, yawTo(dx, dz), 2.8, 1.8, 1.2);
  }
  // Nobby's blue outfield wall pads, on the fence
  const blue = C(0x2a559f), one = made.pole;
  const wall = (px: number[], h: number) => {
    for (let i = 2; i < px.length; i += 2) {
      const ax = 296 + px[i - 2] * 0.1309, az = -1320 + px[i - 1] * 0.1309, bx = 296 + px[i] * 0.1309, bz = -1320 + px[i + 1] * 0.1309;
      const x = (ax + bx) / 2, z = (az + bz) / 2;
      s.solid.put(one, x, Math.min(gy(ax, az), gy(bx, bz)) - 0.1, z, Math.atan2(-(bz - az), bx - ax), Math.hypot(bx - ax, bz - az), h, 0.06, blue);
      s.keep.push([x, z]);
    }
  };
  wall([757, 91, 640, 88, 520, 86, 400, 85, 335, 88], 2.3);
  wall([941, 275, 963, 350, 983, 420, 1003, 490, 1018, 545, 1033, 600, 1053, 680, 1053, 720, 1033, 816, 990, 865, 950, 895], 2.3);

  // ---- courts
  for (const [fr, u] of [[HOOPS_NORTH, 13], [HOOPS_CARLTON, 8.5]] as const)
    for (const k of [-1, 1]) {
      const [x, z] = fr.to(k * u, 0), yaw = yawTo(-k * fr.ux, -k * fr.uz), p = fr.to(k * (u + 1.3), 0);
      put("hoop", x, z, yaw);
      block(s, p[0], p[1], yaw, 0.12, 0.12, 3);
    }
  put("volley", 104.45, -1010.05, yawTo(-0.28, 0.96));
  put("volley", 621.8, 339.5, yawTo(0.947, 0.32));
  // bocce: low boards round each court
  for (const x of [1017.9, 1022.7])
    for (const [cx, cz, w, l] of [[x + 0.1, -496, 0.15, 18.6], [x + 3.8, -496, 0.15, 18.6], [x + 1.95, -505.4, 3.8, 0.15], [x + 1.95, -486.8, 3.8, 0.15]]) {
      s.solid.put(one, cx, gy(cx, cz) - 0.05, cz, 0, w, 0.35, l, C(0xb9b2a4));
      block(s, cx, cz, 0, w / 2, l / 2, 0.3);
    }
  for (const g of Object.values(made)) g.dispose();
}

/** The aluminium stands along the track's east straight, against the garage, with the press box over them. */
function stands(s: Site) {
  const cx = 425.35, cz = -1047.3, yaw = Math.atan2(0.9999, -0.01385), L = 137.2, N = 10, RISE = 0.38, RUN = 0.78, DECK = 1.75, SEC = 12;
  const c = Math.cos(yaw), q = Math.sin(yaw), to = (x: number, z: number): XZ => [cx + x * c + z * q, cz - x * q + z * c];
  const y0 = s.terrain.at(cx - 1, cz), ALUM = 0xc3c9cd, TREAD = 0x8b9196, CONC = 0x9d968a, k = new Kit(), pitch = L / SEC;
  k.box(L, DECK + 0.8, 0.2, 0, (DECK - 0.8) / 2, 0.1, CONC);
  for (let i = 0; i < N; i++) {
    const t = DECK + i * RISE, z = 0.3 + i * RUN;
    k.box(L, RISE, RUN, 0, t - RISE / 2, z + RUN / 2, TREAD);
    for (const e of [-1, 1]) k.box(0.15, t + 0.6, RUN, (e * L) / 2, (t - 0.6) / 2, z + RUN / 2, CONC);
    for (let j = 0; j < SEC; j++) k.box(pitch - 1.2, 0.05, 0.28, -L / 2 + (j + 0.5) * pitch, t + 0.42, z + 0.6, ALUM).box(pitch - 1.2, 0.16, 0.03, -L / 2 + (j + 0.5) * pitch, t + 0.3, z + 0.72, 0x70767b);
  }
  for (let j = 0; j < SEC; j++) {
    const x = -L / 2 + j * pitch + (j ? 0 : 0.8);
    k.box(1.2, 1.3, 2.2, x, DECK + 1.45, 3.2, 0x15181b); // the way up from below
    for (const e of [-0.65, 0.65]) k.box(0.05, 0.9, 2.3, x + e, DECK + 2.6, 3.2, 0x9aa1a6);
    k.box(1.1, 1.5, 0.04, x + pitch / 2, 0.75, -0.02, j % 3 ? 0x3a3f44 : 0x24407a); // doors under the stands
  }
  for (const y of [0.5, 0.8, 1.1]) k.box(L, 0.05, 0.05, 0, DECK + y, 0.1, 0xb3babf);
  for (let i = 0; i <= 48; i++) k.box(0.05, 1.1, 0.05, -L / 2 + (i * L) / 48, DECK + 0.55, 0.1, 0xb3babf);
  const top = DECK + N * RISE;
  for (const y of [0.6, 1.1]) k.box(L, 0.05, 0.05, 0, top + y, 0.3 + N * RUN, 0xb3babf);
  // press box
  k.box(32, 4.3, 2.4, 0.5, top + 2.7, 8.4, 0x1a1f24);
  for (let i = 0; i <= 20; i++) k.box(0.08, 4.1, 0.1, -15.5 + i * 1.6, top + 2.7, 7.18, 0x3f464c);
  for (const y of [0.6, 2.7]) k.box(32, 0.16, 0.12, 0.5, top + y, 7.17, 0x4b5258);
  k.box(33.5, 0.3, 4, 0.5, top + 5, 7.9, 0xb9bcba);
  k.box(11, 2.4, 2.2, 0.5, top + 6.3, 8.6, 0x23282d);
  k.box(11.8, 0.2, 3, 0.5, top + 7.6, 8.4, 0xb9bcba);
  // a flight at each end, up to the front row: it runs back beside the end wall (0.25 m risers), not out past the
  // end, where the walk passes the north end (placement-test section 4)
  for (const e of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const h = DECK - 0.25 * (i + 1), x = e * (L / 2 + 0.6), z = 0.45 + i * 0.3, [wx, wz] = to(x, z);
      k.box(0.9, h + 0.6, 0.3, x, (h - 0.6) / 2, z, 0xa59f93);
      s.colliders.push({ minX: wx - 0.15, maxX: wx + 0.15, minZ: wz - 0.45, maxZ: wz + 0.45, minY: y0 - 1, maxY: y0 + h });
    }
  const g = k.build();
  s.solid.put(g, cx, y0, cz, yaw);
  g.dispose();
  s.keep.push([cx, cz]);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < 8; j++) {
      const [x, z] = to(-L / 2 + ((j + 0.5) * L) / 8, 0.3 + (i + 0.5) * RUN);
      s.colliders.push({ minX: x - RUN / 2 - 0.1, maxX: x + RUN / 2 + 0.1, minZ: z - L / 16, maxZ: z + L / 16, minY: y0 - 1, maxY: y0 + DECK + i * RISE });
    }
  s.map.line([to(-L / 2, 4.5), to(L / 2, 4.5)], 6, B_BUILD);
}

/** The scoreboard between Village House 7 and Wyant, facing the field. */
function scoreboard(s: Site) {
  const x = 370.2, z = -1138.6, y = s.terrain.at(x, z), k = new Kit(), yaw = yawTo(0, 1);
  for (const e of [-3.6, 0, 3.6]) k.box(0.3, 3.2, 0.3, e, 1.6, 0.2, 0x2b2f33);
  k.box(9.2, 4.6, 0.4, 0, 5.1, 0.2, 0x101c36);
  const g = k.build();
  s.solid.put(g, x, y, z, yaw);
  g.dispose();
  s.keep.push([x, z]);
  const b = s.boards.board("disanto-score", 9, 4.4, (c, w, h) => {
    c.fillStyle = "#0d1b3a";
    c.fillRect(0, 0, w, h);
    c.textAlign = "center";
    const t = (str: string, px: number, py: number, size: number, col: string, font = face("ui")) => {
      c.fillStyle = col;
      c.font = `700 ${size}px ${font}`;
      c.fillText(str, px, py);
    };
    t("SPARTANS", w / 2, 74, 62, "#f2f3f0");
    t("DISANTO FIELD", w / 2, 108, 24, "#b9c4d6");
    c.fillStyle = "#05080f";
    for (const [bx, bw] of [[40, 220], [w - 260, 220], [w / 2 - 150, 300]]) c.fillRect(bx, 160, bw, 120);
    for (let i = 0; i < 4; i++) c.fillRect(60 + i * 205, 330, 165, 80);
    t("HOME", 150, 148, 28, "#f2f3f0");
    t("VISITOR", w - 150, 148, 28, "#f2f3f0");
    t("00", 150, 258, 104, "#ffb52e", "monospace");
    t("00", w - 150, 258, 104, "#ffb52e", "monospace");
    t("12:00", w / 2, 255, 94, "#ffb52e", "monospace");
    ["DOWN", "TO GO", "BALL ON", "QTR"].forEach((v, i) => t(v, 142 + i * 205, 322, 22, "#f2f3f0"));
    ["1", "10", "35", "1"].forEach((v, i) => t(v, 142 + i * 205, 396, 70, "#ffb52e", "monospace"));
  }, 70);
  s.boards.face(b, x, y, z, yaw, 0, 5.1, -0.02, -1);
  for (const e of [-3.6, 0, 3.6]) block(s, x + e, z - 0.2, 0, 0.18, 0.18, 3.2);
}
