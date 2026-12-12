// Planting against buildings: clipped yew hedges, round evergreens, hydrangeas and mulch beds along the walls of campus
// buildings, flower beds either side of main doors. Colours and what is in leaf come from season.ts.

import * as THREE from "three";
import { B_PATH, B_THING, M_LAWN, yawTo, type Site } from "./details-kit";
import { D } from "./details-auto";
import { seasonAt } from "./season";
import { addHedge, limp } from "./world-brush";
import { Kit } from "./world-kit";

const hash = (x: number, z: number) => {
  const s = Math.sin(x * 21.17 + z * 47.91) * 24634.6345;
  return s - Math.floor(s);
};
/** Buildings whose bespoke models have terraces, steps or curved walls beyond the outline: planted by hand or not at all. */
const BARE = /Severance|Allen Memorial|Museum|Church|Chapel|Covenant|Epworth|Lewis|Tinkham|Kelvin|Maltz|Botanical|Hospital|Garage|Cleveland Clinic|Station|Pavilion|Institute|MOCA|Wolstein|Hotel|Apartment/i;

/** A leafy lump: a jittered ball, darker underneath, with round normals so it shades soft. */
export function ball(rx: number, ry: number, col: THREE.Color, seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position as THREE.BufferAttribute, N = g.attributes.normal as THREE.BufferAttribute, C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.86 + 0.26 * hash(Math.round(x * 50) + seed, Math.round(y * 50) + Math.round(z * 50) * 1.7), f = 0.5 + 0.5 * (y * 0.5 + 0.5) + (k - 1) * 0.6;
    P.setXYZ(i, x * k * rx, Math.max(-0.05, y * k * ry + ry * 0.8), z * k * rx);
    N.setXYZ(i, x, y, z);
    C.set([col.r * f, col.g * f, col.b * f], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(C, 3));
  return g;
}
/** One metre of clipped hedge: a soft-edged block. */
export function hedgeBlock(h: number, d: number, col: THREE.Color) {
  const g = new THREE.BoxGeometry(1.04, h, d, 2, 2, 1).toNonIndexed(), P = g.attributes.position as THREE.BufferAttribute, C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), j = (hash(Math.round(x * 9) + 3, Math.round(y * 9) + Math.round(z * 9) * 5) - 0.5) * 0.07, top = y > h / 2 - 0.01;
    P.setXYZ(i, x, y + h / 2 + (top ? j : 0), z * (top ? 0.9 : 1) + j);
    const f = 0.55 + 0.45 * (y / h + 0.5) + j;
    C.set([col.r * f, col.g * f, col.b * f], i * 3);
  }
  g.computeVertexNormals();
  g.setAttribute("color", new THREE.BufferAttribute(C, 3));
  return g;
}

export function* buildGarden(s: Site): Generator<void, void, void> {
  const look = seasonAt(), green = look.hedge.clone(), junk: THREE.BufferGeometry[] = [];
  const keep = (g: THREE.BufferGeometry) => (junk.push(g), limp(g)); // all of it gives way to a body
  const yew = keep(hedgeBlock(0.85, 0.8, green)), box = keep(hedgeBlock(0.55, 0.6, green.clone().lerp(new THREE.Color(0x5a7a3c), 0.25)));
  const round = [1, 2, 3].map((i) => keep(ball(0.46 + i * 0.07, 0.42 + i * 0.06, green, i * 13)));
  const juniper = keep(ball(0.8, 0.34, green.clone().lerp(new THREE.Color(0x56704a), 0.3), 71));
  // hydrangea: in leaf when the season says so; in winter bare canes with the old dry heads still on
  const leafy = look.shrub.density > 0.35;
  const k = new Kit();
  if (!leafy)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.16 + (i % 3) * 0.13, h = 0.6 + ((i * 0.37) % 1) * 0.35, c = Math.cos(a), n = Math.sin(a);
      k.limb(new THREE.Vector3(c * 0.07, 0, n * 0.07), new THREE.Vector3(c * r, h, n * r), 0.014, 0.008, 3, 0x6d5640);
      if (i % 3 !== 2) {
        const t = new THREE.TetrahedronGeometry(0.1, 1);
        t.scale(1, 0.75, 1);
        t.translate(c * r, h + 0.03, n * r);
        k.add(t, [0x9c8159, 0x86694a][i % 2]);
      }
    }
  const hyd = keep(leafy ? ball(0.55, 0.5, look.shrub.color, 5) : k.build());
  // flower bed plants
  const petals = look.bed.flowers.map((hex) => {
    const f = new Kit();
    f.limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, look.bed.tall, 0), 0.07, 0.05, 4, look.bed.leaf.getHex());
    const t = new THREE.OctahedronGeometry(0.07);
    t.translate(0, look.bed.tall + 0.03, 0);
    f.add(t, hex);
    return keep(f.build());
  });
  const mark = (x: number, z: number, r: number) => s.map.disc(x, z, r, B_THING);
  let n = 0;
  for (const b of s.data.buildings) {
    if (!b.name || b.kind === "house" || b.kind === "garage" || BARE.test(b.name)) continue;
    const c = b.poly[0];
    if (!(c[0] > -250 && c[0] < 660 && c[1] > -1320 && c[1] < 560)) continue;
    const doors = s.doors.filter((d) => d.b === b), N = b.poly.length;
    let area = 0;
    for (let i = 0; i < N; i++) area += b.poly[i][0] * b.poly[(i + 1) % N][1] - b.poly[(i + 1) % N][0] * b.poly[i][1];
    const w = area > 0 ? 1 : -1, style = Math.floor(hash(c[0], c[1]) * 4); // each building keeps to one look
    for (let i = 0; i < N; i++) {
      const p = b.poly[i], q = b.poly[(i + 1) % N], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 4) continue;
      const tx = (q[0] - p[0]) / L, tz = (q[1] - p[1]) / L, nx = tz * w, nz = -tx * w, yaw = yawTo(nx, nz), off = style === 0 ? 0.95 : 1.15;
      let run: number[] = [];
      const flush = () => {
        // a hedge is one strip you can push through (world-brush.ts)
        if (style === 0 && run.length > 1) {
          const a = run[0], e = run[run.length - 1], m = (a + e) / 2, x = p[0] + tx * m + nx * off, z = p[1] + tz * m + nz * off;
          const hx = (e - a) / 2 + 0.5;
          addHedge({ x, z, tx, tz, hl: hx, hw: 0.4, y: s.terrain.at(x, z), top: 0.85 });
        }
        run = [];
      };
      const step = style === 0 ? 1 : style === 3 ? 2.1 : 1.35;
      for (let t = 1.2; t < L - 1; t += step) {
        const x = p[0] + tx * t + nx * off, z = p[1] + tz * t + nz * off;
        // planted in stretches of 5 to 12 m with gaps, clear of doors and walks
        const stretch = hash(Math.floor(t / 7) + c[0], i + c[1]) < 0.5;
        if (!stretch || doors.some((d) => Math.hypot(d.x - x, d.z - z) < (d.main ? 4.2 : 2.6)) || !s.map.free(x, z, 0.75, M_LAWN) || s.map.near(x, z, 1.5, B_PATH) < 1.1) {
          flush();
          continue;
        }
        const y = s.terrain.at(x, z) - 0.05, v = hash(x, z);
        if (Math.abs(s.terrain.at(x + nx, z + nz) - y) > 0.7) continue;
        run.push(t);
        if (style === 0) s.solid.put(yew, x, y, z, yaw, 1, 0.95 + v * 0.1, 1);
        else if (style === 1) s.solid.put(round[Math.floor(v * 3)], x, y, z, v * 6);
        else if (style === 2) v < 0.55 ? s.solid.put(hyd, x, y, z, v * 12) : s.solid.put(round[0], x, y, z, v * 6);
        else s.solid.put(juniper, x, y, z, v * 6, 0.8 + v * 0.35, 1, 0.8 + v * 0.35);
        if (style !== 0) addHedge({ x, z, tx, tz, hl: 0.35, hw: 0.35, y, top: style === 3 ? 0.35 : 0.8, k: 1 });
        if (style !== 0 || Math.round(t) % 2 === 0) s.decals.put(v < 0.5 ? D.mulch : D.mulch2, x, z, yaw, 2.4, 1.9, 0.045);
        mark(x, z, 0.4);
        n++;
      }
      flush();
    }
    // flower bed and low box hedge either side of the main door
    const d = doors.find((q) => q.main);
    if (d && d.rise < 0.4)
      for (const sd of [-1, 1]) {
        const tx = -d.nz * sd, tz = d.nx * sd;
        for (let j = 0; j < 3; j++) {
          const a = d.w / 2 + 1.9 + j * 1.02, x = d.x + tx * a + d.nx * 1.9, z = d.z + tz * a + d.nz * 1.9;
          if (!s.map.free(x, z, 0.6, M_LAWN)) break;
          const y = s.terrain.at(x, z);
          s.decals.put(D.mulch, x, z, yawTo(d.nx, d.nz), 1.7, 1.9, 0.05);
          s.solid.put(box, x - d.nx * 0.55, y - 0.05, z - d.nz * 0.55, yawTo(d.nx, d.nz));
          for (let m = 0; m < 9 * look.bed.full; m++) {
            const g = petals[m % petals.length];
            s.near.put(g, x + tx * (((m % 3) - 1) * 0.3) + d.nx * (Math.floor(m / 3) * 0.28), y, z + tz * (((m % 3) - 1) * 0.3) + d.nz * (Math.floor(m / 3) * 0.28), m);
          }
          s.counts.beds = (s.counts.beds ?? 0) + 1;
        }
      }
    yield;
  }
  s.counts.planting = n;
  for (const g of junk) g.dispose();
}
