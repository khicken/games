// What the booths at the fair are made of: vertex-colored parts that club-fair.ts merges into one mesh.

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BoothProp } from "./club-list";

const col = new THREE.Color();

export class Parts {
  private list: THREE.BufferGeometry[] = [];
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);
  private e = new THREE.Euler();
  private q = new THREE.Quaternion();
  /** The booth being built: everything added is in its local space. */
  base = new THREE.Matrix4();
  add(g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    g.deleteAttribute("uv");
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), this.s);
    g.applyMatrix4(this.m).applyMatrix4(this.base);
    col.set(color);
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.toArray(c, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    this.list.push(g);
  }
  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
  }
  cyl(r0: number, r1: number, h: number, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 10) {
    this.add(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z, rx, ry, rz);
  }
  ball(r: number, color: string, x: number, y: number, z: number) {
    this.add(new THREE.SphereGeometry(r, 9, 6), color, x, y, z);
  }
  ring(r: number, t: number, color: string, x: number, y: number, z: number, rx = 0, ry = 0) {
    this.add(new THREE.TorusGeometry(r, t, 7, 16), color, x, y, z, rx, ry);
  }
  /** A thin square bar from one point to another. */
  beam(t: number, color: string, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const d = new THREE.Vector3(bx - ax, by - ay, bz - az), L = d.length();
    const g = new THREE.BoxGeometry(t, t, L);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.divideScalar(L)));
    this.add(g, color, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  }
  merge(): THREE.BufferGeometry {
    const g = mergeGeometries(this.list)!;
    for (const p of this.list) p.dispose();
    this.list = [];
    return g;
  }
}

export const STEEL = "#9aa3ab", DARK = "#23262b", PAPER = "#f3f1ea", WOOD = "#8a5a35", GOLD = "#d9a82a";
const H = Math.PI / 2;

/** What is on the table (top at y 0.78, its middle at z -0.7, the visitor toward -z), or standing beside it. */
function addProp(p: Parts, kind: BoothProp, color: string) {
  const T = 0.78, z = -0.72;
  switch (kind) {
    case "rocket":
      p.cyl(0.11, 0.11, 1.5, "#f4f4f2", 1.2, 0.95, -0.9);
      p.cyl(0, 0.11, 0.4, color, 1.2, 1.9, -0.9);
      p.cyl(0.115, 0.115, 0.12, color, 1.2, 1.35, -0.9);
      for (let k = 0; k < 3; k++) p.box(0.02, 0.36, 0.3, color, 1.2 + Math.sin(k * 2.094) * 0.2, 0.3, -0.9 + Math.cos(k * 2.094) * 0.2, 0, k * 2.094);
      p.cyl(0.06, 0.1, 0.2, DARK, 1.2, 0.1, -0.9);
      break;
    case "robot":
      p.box(0.5, 0.16, 0.36, "#ffb300", 0.3, T + 0.15, z);
      for (const sx of [0.06, 0.54]) for (const sz of [-0.12, 0.12]) p.cyl(0.08, 0.08, 0.07, DARK, sx, T + 0.08, z + sz, 0, 0, H);
      p.box(0.06, 0.34, 0.06, STEEL, 0.36, T + 0.4, z);
      p.box(0.05, 0.26, 0.05, STEEL, 0.36, T + 0.58, z - 0.1, 0.8);
      p.box(0.16, 0.09, 0.09, DARK, 0.2, T + 0.28, z);
      for (const x of [0.16, 0.24]) p.ball(0.025, "#4fc3f7", x, T + 0.28, z - 0.05);
      break;
    case "mic":
      p.cyl(0.015, 0.015, 1.45, DARK, 1.15, 0.72, -1.1);
      p.cyl(0.16, 0.18, 0.03, DARK, 1.15, 0.02, -1.1);
      p.ball(0.06, "#555a60", 1.15, 1.5, -1.1);
      p.box(0.34, 0.5, 0.3, DARK, -1.2, 0.25, -0.9);
      p.cyl(0.11, 0.11, 0.02, "#555a60", -1.2, 0.28, -1.06, H);
      break;
    case "car": // the Baja buggy and its trophy
      for (const x of [-0.28, 0.28]) for (const d of [-0.2, 0.18]) p.cyl(0.11, 0.11, 0.1, DARK, x, T + 0.11, z + d, 0, 0, H);
      p.box(0.34, 0.06, 0.5, "#c0392b", 0, T + 0.15, z);
      for (const s of [-0.15, 0.15]) {
        p.box(0.025, 0.3, 0.025, GOLD, s, T + 0.3, z + 0.1);
        p.box(0.025, 0.025, 0.28, GOLD, s, T + 0.44, z - 0.03);
        p.box(0.025, 0.34, 0.025, GOLD, s, T + 0.31, z - 0.2, 0.35);
      }
      p.cyl(0.09, 0.04, 0.16, GOLD, 0.65, T + 0.26, z);
      p.cyl(0.02, 0.02, 0.1, GOLD, 0.65, T + 0.14, z);
      p.box(0.16, 0.09, 0.16, DARK, 0.65, T + 0.045, z);
      break;
    case "flags":
      // Ghana, Nigeria, Ethiopia, Kenya, Senegal, Cote d'Ivoire, simplified to their bands
      [["#ce1126", "#fcd116", "#006b3f"], ["#008751", "#ffffff", "#008751"], ["#078930", "#fcdd09", "#da121a"], ["#111111", "#bb0000", "#006600"], ["#00853f", "#fdef42", "#e31b23"], ["#f77f00", "#ffffff", "#009e60"]].forEach((c, k) => {
        const x = 0.75 - k * 0.3, upright = k === 1 || k > 3;
        p.cyl(0.008, 0.008, 0.5, STEEL, x, T + 0.25, z + 0.16);
        c.forEach((band, b) => (upright ? p.box(0.07, 0.15, 0.01, band, x - 0.04 - b * 0.07, T + 0.42, z + 0.16) : p.box(0.21, 0.05, 0.01, band, x - 0.11, T + 0.47 - b * 0.05, z + 0.16)));
      });
      break;
    case "oar":
      p.cyl(0.025, 0.025, 2.1, "#e8dcc2", 1.2, 1.05, -1.05, 0, 0, -0.05);
      p.box(0.2, 0.5, 0.03, "#0a304e", 1.26, 2.0, -1.05, 0, 0, -0.05);
      p.box(0.205, 0.12, 0.034, "#ffffff", 1.265, 2.08, -1.05, 0, 0, -0.05);
      p.cyl(0.07, 0.07, 0.015, "#cd7f32", 0.4, T + 0.1, z, H);
      p.box(0.2, 0.06, 0.1, DARK, 0.4, T + 0.02, z);
      break;
    case "laptop":
      for (const x of [-0.05, 0.5]) {
        p.box(0.36, 0.02, 0.25, "#3a3f46", x, T + 0.01, z + 0.05);
        p.box(0.36, 0.24, 0.015, "#3a3f46", x, T + 0.13, z - 0.1, 0.2);
        p.box(0.1, 0.1, 0.004, "#ffffff", x, T + 0.13, z - 0.112, 0.2);
      }
      break;
    case "antenna":
      p.cyl(0.02, 0.02, 2, STEEL, 1.2, 1, -1);
      for (let k = 0; k < 5; k++) p.box(0.75 - k * 0.12, 0.02, 0.02, STEEL, 1.2, 1.9, -1.35 + k * 0.17);
      p.box(0.02, 0.02, 0.8, STEEL, 1.2, 1.9, -1);
      p.box(0.42, 0.18, 0.3, DARK, 0.2, T + 0.09, z);
      p.box(0.18, 0.07, 0.01, "#8bd6a8", 0.12, T + 0.12, z - 0.155);
      p.cyl(0.03, 0.03, 0.03, PAPER, 0.33, T + 0.1, z - 0.16, H);
      break;
    case "bridge":
      for (const s of [-0.12, 0.12]) {
        p.box(1.1, 0.03, 0.03, STEEL, 0.1, T + 0.1, z + s);
        p.box(0.7, 0.03, 0.03, STEEL, 0.1, T + 0.34, z + s);
        for (let k = 0; k < 4; k++) p.box(0.025, 0.31, 0.025, "#37474f", -0.33 + k * 0.29, T + 0.22, z + s, 0, 0, k % 2 ? 0.62 : -0.62);
      }
      p.box(1.1, 0.015, 0.22, "#78828a", 0.1, T + 0.12, z);
      for (const x of [-0.42, 0.62]) p.box(0.06, 0.1, 0.3, WOOD, x, T + 0.05, z);
      break;
    case "marshmallow":
      p.box(0.34, 0.05, 0.22, WOOD, 0.35, T + 0.025, z);
      for (let k = 0; k < 6; k++) p.cyl(0.035, 0.035, 0.05, "#fffaf2", 0.22 + (k % 3) * 0.12, T + 0.08, z - 0.05 + Math.floor(k / 3) * 0.1);
      for (let k = 0; k < 4; k++) p.box(0.14, 0.02, 0.14, "#c68642", -0.2, T + 0.015 + k * 0.025, z);
      break;
    case "crate":
      for (const x of [0.15, 0.62]) {
        p.box(0.42, 0.2, 0.3, WOOD, x, T + 0.1, z);
        for (let k = 0; k < 6; k++) p.ball(0.06, x < 0.4 ? "#c62828" : "#f57f17", x - 0.12 + (k % 3) * 0.12, T + 0.23, z - 0.07 + Math.floor(k / 3) * 0.14);
      }
      break;
    case "flask":
      ["#42a5f5", "#66bb6a", "#ef5350"].forEach((c, k) => {
        p.cyl(0.025, 0.11, 0.18, c, k * 0.25, T + 0.09, z);
        p.cyl(0.025, 0.025, 0.1, "#dfe8ee", k * 0.25, T + 0.23, z);
      });
      break;
    case "popcorn":
      p.box(0.4, 0.06, 0.34, "#c62828", 0.3, T + 0.03, z);
      p.box(0.36, 0.34, 0.3, "#f5d77a", 0.3, T + 0.2, z);
      p.box(0.42, 0.1, 0.36, "#c62828", 0.3, T + 0.44, z);
      for (const [x, d] of [[-0.35, 0], [-0.15, 0.1]]) {
        p.cyl(0.07, 0.05, 0.16, "#ffffff", x, T + 0.08, z + d);
        p.ball(0.065, "#f7e6a6", x, T + 0.17, z + d);
      }
      break;
    case "camera":
      for (let k = 0; k < 3; k++) p.cyl(0.018, 0.018, 1.45, DARK, 1.2 + Math.sin(k * 2.094) * 0.17, 0.68, -1 + Math.cos(k * 2.094) * 0.17, -Math.cos(k * 2.094) * 0.24, 0, Math.sin(k * 2.094) * 0.24);
      p.box(0.18, 0.2, 0.34, DARK, 1.2, 1.5, -1);
      p.cyl(0.07, 0.07, 0.16, "#3a3f46", 1.2, 1.5, -1.24, H);
      p.box(0.34, 0.24, 0.02, "#f4f4f2", 0.1, T + 0.13, z, 0.2);
      p.box(0.34, 0.05, 0.02, DARK, 0.1, T + 0.28, z - 0.02, 0.2, 0, 0.18);
      break;
    case "masks":
      for (const [x, c, ink] of [[-0.05, "#f5f0e1", DARK], [0.4, "#37323e", PAPER]] as const) {
        p.cyl(0.15, 0.1, 0.04, c, x, T + 0.2, z, H - 0.25);
        for (const e of [-0.055, 0.055]) p.box(0.06, 0.025, 0.03, ink, x + e, T + 0.24, z - 0.04);
        p.box(0.13, 0.025, 0.03, ink, x, T + 0.14, z - 0.025);
        p.box(0.04, 0.12, 0.04, WOOD, x, T + 0.05, z + 0.03);
      }
      break;
    case "spotlight":
      p.cyl(0.02, 0.02, 1.7, DARK, 1.2, 0.85, -0.9);
      p.cyl(0.14, 0.09, 0.3, DARK, 1.2, 1.78, -0.98, -H - 0.4);
      p.cyl(0.125, 0.125, 0.02, "#fff3c4", 1.2, 1.72, -1.13, -H - 0.4);
      p.cyl(0.1, 0.1, 0.16, DARK, 0.35, T + 0.1, z);
      p.cyl(0.2, 0.2, 0.02, DARK, 0.35, T + 0.02, z);
      break;
    case "speaker":
      p.box(0.4, 0.8, 0.34, DARK, 1.2, 0.4, -0.95);
      p.cyl(0.13, 0.13, 0.02, "#5b6168", 1.2, 0.3, -1.13, H);
      p.cyl(0.07, 0.07, 0.02, "#5b6168", 1.2, 0.6, -1.13, H);
      for (const x of [0.2, 0.34]) p.box(0.09, 0.07, 0.24, "#c62828", x, T + 0.035, z);
      break;
    case "papers":
      for (let k = 0; k < 3; k++) {
        const x = 0.65 - k * 0.4, h = 0.08 + k * 0.03;
        p.box(0.3, h, 0.4, PAPER, x, T + h / 2, z);
        p.box(0.26, 0.004, 0.06, DARK, x, T + h + 0.003, z + 0.14);
        p.box(0.11, 0.004, 0.2, "#8a9299", x + 0.07, T + h + 0.003, z - 0.04);
      }
      break;
    case "ring":
      p.ring(0.28, 0.08, "#e53935", 1.15, 0.38, -1.1, 0.15);
      for (let k = 0; k < 4; k++) p.box(0.09, 0.19, 0.18, "#ffffff", 1.15 + Math.cos(k * H) * 0.28, 0.38 + Math.sin(k * H) * 0.28, -1.1, 0.15, 0, k * H);
      p.box(0.4, 0.06, 0.26, "#ffffff", 0.2, T + 0.03, z);
      p.box(0.36, 0.06, 0.24, "#4dd0e1", 0.2, T + 0.09, z);
      break;
    case "tiles":
      for (let k = 0; k < 9; k++) {
        p.box(0.06, 0.09, 0.03, "#f6f1e0", -0.25 + k * 0.07, T + 0.045, z - 0.2);
        p.box(0.06, 0.09, 0.02, "#2e9d62", -0.25 + k * 0.07, T + 0.045, z - 0.175);
      }
      for (let k = 0; k < 10; k++) p.box(0.06, 0.045, 0.09, k % 3 ? "#f6f1e0" : "#2e9d62", -0.2 + ((k * 37) % 11) * 0.06, T + 0.025, z + 0.02 + ((k * 17) % 5) * 0.05, 0, k);
      break;
    case "bandana":
      for (let k = 0; k < 5; k++) p.box(0.22, 0.02, 0.22, k % 2 ? "#fb8c00" : "#ef6c00", 0.1, T + 0.01 + k * 0.022, z, 0, k * 0.12);
      p.box(0.3, 0.07, 0.05, "#1e88e5", 0.55, T + 0.05, z);
      p.box(0.06, 0.12, 0.05, "#fb8c00", 0.64, T + 0.02, z);
      p.cyl(0.02, 0.02, 0.1, "#fb8c00", 0.36, T + 0.06, z, 0, 0, H);
      break;
  }
}

export function addBooth(p: Parts, color: string, prop: BoothProp) {
  // tent: four legs (long enough for the slope), a pointed roof, white sides
  for (const x of [-1.42, 1.42]) for (const z of [-1.42, 1.42]) p.box(0.05, 2.9, 0.05, STEEL, x, 1.05, z);
  const roof = new THREE.ConeGeometry(2.16, 0.8, 4, 1, true).toNonIndexed(); // four flat faces
  roof.computeVertexNormals();
  roof.setIndex([...Array(roof.attributes.position.count).keys()]);
  p.add(roof, color, 0, 2.95, 0, 0, Math.PI / 4);
  for (const s of [-1, 1]) p.box(0.03, 0.4, 3.02, color, s * 1.5, 2.45, 0);
  // table with a cloth in the club's color
  p.box(1.9, 0.74, 0.74, color, 0, 0.38, -0.7);
  p.box(1.96, 0.03, 0.8, "#f4f2ec", 0, 0.765, -0.7);
  // sign-up sheet, pen and a bowl of candy
  p.box(0.22, 0.012, 0.3, PAPER, -0.72, 0.787, -0.78, 0, 0.1);
  p.box(0.14, 0.014, 0.02, "#1565c0", -0.6, 0.79, -0.72, 0, 0.7);
  p.cyl(0.12, 0.08, 0.08, GOLD, 0.82, 0.82, -0.88);
  addProp(p, prop, color);
}
