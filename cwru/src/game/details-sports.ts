// The ball fields, courts and track: paint (lines, numerals, court colours) into the ground decal mesh, and what
// stands on them (goals, hoops, nets, bleachers, dugouts, floodlights, the scoreboard: details-sports-solid.ts) into the
// details meshes, so none of it costs a draw call. Outlines: sports-data.ts, from the county's Fall 2026 aerial.
// Fences: world-street.ts.

import * as THREE from "three";
import type { XZ } from "./contracts";
import { yawTo, type Site } from "./details-kit";
import { sportSolids } from "./details-sports-solid";
import { CARLTON_TENNIS, Frame, GRAVEL, HOOPS_CARLTON, HOOPS_NORTH, JAVELIN, NOBBY, OVAL, oval, PARK_TENNIS, SAND, SAND_CARLTON, SOFTBALL, TENNIS, THROW_PAD, TRACK, TRACK_RED, TURF } from "./sports-data";
import { face } from "./type";

// opacity of a coat of paint: which quarter of the atlas cell it is taken from
const SOLID = 0, COAT = 1, LINE = 2, FAINT = 3, ALPHA = [1, 0.9, 0.78, 0.5];
const CELL = 23; // cells 22.. of the decal atlas (details-auto.ts uses 0..21)
const DIGIT: Record<string, number> = { "1": 26, "2": 27, "3": 28, "4": 29, "5": 30, "0": 31, "<": 34, "6": 38, "7": 39, "8": 22 };

const C = (hex: number) => new THREE.Color(hex);
const WHITE = C(0xe9eae6), YELLOW = C(0xd2a93a), BLUE = C(0x8fb3cf);

/** Adds the lettering and paint cells to the ground decal atlas. */
export function paintSportCells(c: HTMLCanvasElement): HTMLCanvasElement {
  const g = c.getContext("2d")!;
  g.save();
  const cx = (CELL % 8) * 128, cy = Math.floor(CELL / 8) * 128;
  ALPHA.forEach((a, i) => {
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.fillRect(cx + (i % 2) * 64, cy + Math.floor(i / 2) * 64, 64, 64);
  });
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const text = (cell: number, w: number, s: string, font: string, stretch: number, fill = "#fff", line?: string) => {
    g.save();
    g.translate((cell % 8) * 128 + w * 64, Math.floor(cell / 8) * 128 + 66);
    g.font = font;
    g.scale(Math.min(stretch, (w * 128 - 12) / g.measureText(s).width), 1);
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = 12;
      g.lineJoin = "round";
      g.strokeText(s, 0, 0);
    }
    g.fillStyle = fill;
    g.fillText(s, 0, 0);
    g.restore();
  };
  for (const [ch, cell] of Object.entries(DIGIT)) if (ch !== "<") text(cell, 1, ch, `800 138px ${face("ui")}`, 1);
  g.beginPath(); // the arrow beside a yard number
  g.moveTo(2 * 128 + 20, 4 * 128 + 64);
  g.lineTo(2 * 128 + 108, 4 * 128 + 30);
  g.lineTo(2 * 128 + 108, 4 * 128 + 98);
  g.fill();
  text(40, 8, "DiSanto Field", `700 112px ${face("ui")}`, 1.4);
  text(48, 8, "CASE WESTERN RESERVE UNIVERSITY", `700 96px ${face("ui")}`, 1);
  text(35, 3, "CWRU", `800 118px ${face("block")}`, 1.2, "#16264a", "#e9eae6");
  // midfield: a plain Spartan helmet (our own drawing), crest to the left, facing right
  g.translate(0, 384);
  g.strokeStyle = g.fillStyle = "#14233f";
  g.lineWidth = 44;
  g.beginPath();
  g.arc(140, 128, 98, 1.95, 4.75);
  g.stroke();
  g.strokeStyle = "#dfe3e6";
  g.lineWidth = 7;
  g.beginPath();
  g.arc(140, 128, 70, 1.95, 4.75);
  g.stroke();
  g.beginPath();
  g.moveTo(126, 72);
  g.quadraticCurveTo(190, 54, 214, 92);
  g.lineTo(246, 122);
  g.lineTo(206, 124);
  g.lineTo(176, 116);
  g.lineTo(168, 134);
  g.lineTo(210, 148);
  g.lineTo(206, 208);
  g.lineTo(168, 196);
  g.lineTo(128, 196);
  g.quadraticCurveTo(74, 132, 126, 72);
  g.fill();
  g.restore();
  return c;
}

export function* buildSports(s: Site): Generator<void, void, void> {
  const d = s.decals;
  const cu = (CELL % 8) / 8, cv = Math.floor(CELL / 8) / 8;
  const coat = (poly: XZ[], col: THREE.Color, q: number, convex = false) => d.paint(poly, col, cu + (q % 2) / 16 + 1 / 32, 1 - cv - Math.floor(q / 2) / 16 - 1 / 32, convex);
  const line = (a: XZ, b: XZ, w: number, col = WHITE, q = LINE) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (-(b[1] - a[1]) / L) * (w / 2), z = ((b[0] - a[0]) / L) * (w / 2);
    coat([[a[0] + x, a[1] + z], [b[0] + x, b[1] + z], [b[0] - x, b[1] - z], [a[0] - x, a[1] - z]], col, q, true);
  };
  const run = (pts: XZ[], w: number, closed = false, col = WHITE, q = LINE) => {
    for (let i = 1; i < pts.length; i++) line(pts[i - 1], pts[i], w, col, q);
    if (closed) line(pts[pts.length - 1], pts[0], w, col, q);
  };
  const arc = (f: Frame, u: number, v: number, r: number, a0: number, a1: number): XZ[] => {
    const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * Math.max(4, Math.sqrt(r) * 4)));
    return Array.from({ length: n + 1 }, (_, i) => f.to(u + r * Math.cos(a0 + ((a1 - a0) * i) / n), v + r * Math.sin(a0 + ((a1 - a0) * i) / n)));
  };
  const rect = (f: Frame, u0: number, v0: number, u1: number, v1: number): XZ[] => [f.to(u0, v0), f.to(u1, v0), f.to(u1, v1), f.to(u0, v1)];
  const cell = (n: number, x: number, z: number, yaw: number, size: number, col = WHITE) => d.picture(n % 8, Math.floor(n / 8), 1, 1, x, z, yaw, size, size, col);

  // ------------------------------------------------------------------ DiSanto Field and the track
  {
    const f = OVAL, { A, R, lane } = TRACK;
    const on = (u0: number, v0: number, u1: number, v1: number, w: number, col = WHITE, q = LINE) => line(f.to(u0, v0), f.to(u1, v1), w, col, q);
    coat(TRACK_RED, C(0x8c4e39), FAINT);
    coat(TURF, C(0x3d6b43), FAINT);
    yield;
    for (let i = 0; i <= 8; i++) run(oval(R + i * lane), i ? 0.06 : 0.1, true, WHITE, i ? FAINT : LINE);
    for (let i = 0; i <= 8; i++) for (const [a, b] of [[-80, -A], [A, 74]]) on(R + i * lane, a, R + i * lane, b, 0.06, WHITE, FAINT);
    on(R, A, R + 8 * lane, A, 0.09);
    for (const v of [-A, -68.2, 67]) on(R, v, R + 8 * lane, v, 0.06);
    for (let i = 0; i < 8; i++) {
      const u = R + (i + 0.5) * lane;
      for (const v of [-70.4, 69.2]) {
        const [x, z] = f.to(u, v);
        cell(DIGIT[String(v < 0 ? 8 - i : i + 1)], x, z, f.yaw + (v < 0 ? Math.PI : 0), 0.95);
      }
      // relay and hurdle marks: small triangles on the lane lines
      for (const [v, col] of [[47, YELLOW], [-52.7, BLUE], [-33, WHITE]] as const) coat([f.to(u - 0.2, v - 0.25), f.to(u + 0.2, v - 0.25), f.to(u, v + 0.3)], col, LINE, true);
    }
    for (let v = -36; v <= 36; v += 12)
      for (let i = 0; i < 8; i += 2) {
        const u = -R - (i + 0.5) * lane;
        coat([f.to(u - 0.2, v - 0.25), f.to(u + 0.2, v - 0.25), f.to(u, v + 0.3)], i % 4 ? WHITE : YELLOW, LINE, true);
      }
    {
      const [x, z] = f.to(40.3, -0.5);
      d.picture(0, 6, 8, 1, x, z, f.yaw + Math.PI / 2, 28.7, 1.6, WHITE);
    }
    // jumping runways and covered sand pits in the D's
    for (const [v0, v1, a, b] of [[-64.8, -63.6, -31, 16.5], [-59.3, -58.4, -33, 20], [58.9, 59.9, -27, 29]]) for (const v of [v0, v1]) on(a, v, b, v, 0.05);
    coat(rect(f, 16.9, -65.9, 24.6, -63), C(0x6a382c), COAT, true);
    coat(rect(f, 20.7, -61.3, 28.2, -58.5), C(0x6a382c), COAT, true);
    coat(rect(f, 1.2, -74, 8, -70.5), C(0x9a5540), LINE, true);
    coat(arc(f, -0.9, -71.8, 1.4, 0, 6.28), C(0xa9998c), LINE);
    yield;
    // football: 120 x 53 1/3 yards
    const Y = 0.9144, E = 60 * Y, W = 24.384, H = W - 18.288;
    coat(rect(f, -W - 1.75, -25 * Y, -W, 25 * Y), WHITE, LINE, true);
    coat(rect(f, W, -25 * Y, W + 1.75, 25 * Y), WHITE, LINE, true);
    run(rect(f, -W, -E, W, E), 0.12, true, WHITE, COAT);
    for (let y = -50; y <= 50; y += 5) on(-W, y * Y, W, y * Y, 0.11, WHITE, COAT);
    for (let y = -49; y < 50; y++) if (y % 5) for (const u of [-W + 0.15, -H - 0.3, H - 0.3, W - 0.75]) on(u, y * Y, u + 0.6, y * Y, 0.1);
    for (const u of [-H, H]) for (let y = -45; y <= 45; y += 5) on(u, y * Y - 0.3, u, y * Y + 0.3, 0.1);
    for (const v of [-47 * Y, 47 * Y]) on(-0.3, v, 0.3, v, 0.1);
    for (const side of [-1, 1]) {
      const up = f.yaw + (side < 0 ? -Math.PI / 2 : Math.PI / 2); // read from the side line: tops towards midfield
      for (let y = -40; y <= 40; y += 10) {
        const tens = String(5 - Math.abs(y) / 10), right = side < 0 ? 1 : -1, u = side * (W - 6.9);
        const a = f.to(u, y * Y - right), b = f.to(u, y * Y + right);
        cell(DIGIT[tens], a[0], a[1], up, 2);
        cell(DIGIT["0"], b[0], b[1], up, 2);
        if (!y) continue;
        const p = f.to(u - side * 0.5, y * Y + Math.sign(y) * 2.2);
        cell(DIGIT["<"], p[0], p[1], f.yaw + (y < 0 ? -Math.PI / 2 : Math.PI / 2), 0.8);
      }
      // coaches' box and the gap in front of the benches
      const o = side * (W + 1.75);
      run([f.to(o, -25 * Y), f.to(side * 31.7, -25 * Y), f.to(side * 31.7, 25 * Y), f.to(o, 25 * Y)], 0.1);
      on(side * 28.1, -25 * Y, side * 28.1, 25 * Y, 0.1);
    }
    // soccer in yellow
    const sw = 32.05, sl = 52.5;
    run(rect(f, -sw, -sl, sw, sl), 0.1, true, YELLOW);
    for (const k of [-1, 1]) {
      on(k * (W + 1.8), 0, k * sw, 0, 0.1, YELLOW);
      run([f.to(-20.15, k * sl), f.to(-20.15, k * (sl - 16.5)), f.to(20.15, k * (sl - 16.5)), f.to(20.15, k * sl)], 0.1, false, YELLOW);
      run([f.to(-9.16, k * sl), f.to(-9.16, k * (sl - 5.5)), f.to(9.16, k * (sl - 5.5)), f.to(9.16, k * sl)], 0.1, false, YELLOW);
      run(arc(f, 0, k * (sl - 11), 9.15, k > 0 ? -2.496 : 0.645, k > 0 ? -0.645 : 2.496), 0.1, false, YELLOW);
    }
    run(arc(f, 0, 0, 9.15, 0, Math.PI * 2), 0.1, false, YELLOW);
    {
      const [x, z] = f.to(0, 0);
      d.picture(0, 3, 2, 2, x, z, f.yaw, 12, 12, WHITE);
    }
    d.picture(0, 5, 8, 1, 350.4, -1008.4, f.yaw - Math.PI / 2, 17, 2.4, WHITE);
    d.picture(0, 5, 8, 1, 405.97, -1084.7, f.yaw + Math.PI / 2, 17, 2.4, WHITE);
  }
  yield;

  // ------------------------------------------------------------------ the lawns that are marked out: Freiberger, Van Horn
  {
    const f = new Frame(-104.35, -447.45, 0.9918, -0.1276), W = 27.4, H = 24.3;
    run(rect(f, -W, -H, W, H), 0.12, true);
    for (let i = 1; i < 12; i++) line(f.to(-W + i * 4.57, -H), f.to(-W + i * 4.57, H), 0.12);
    for (let i = 0; i <= 12; i++) {
      const u = -W + i * 4.57;
      for (const v of [-6.1, 6.1]) line(f.to(u - 0.45, v), f.to(u + 0.45, v), 0.12);
      if (i % 2 === 0 && i % 12) for (const v of [-H + 5.7, -H + 7.5, H - 5.7, H - 7.5]) line(f.to(u - 1.3, v), f.to(u + 1.3, v), 0.12);
    }
    for (const p of [[[-141.5, -470], [-138.2, -470], [-136.5, -457.2], [-139.8, -456.8]], [[-135.6, -429.8], [-132.6, -430.2], [-131.3, -417.4], [-134, -416.8]]] as XZ[][]) coat(p, C(0x8b8884), COAT, true);
    // Van Horn: two flag football fields side by side, and a softball diamond's foul lines
    for (const [x, z, L, w] of [[160, 198, 72.6, 26], [185.4, 212.8, 72.4, 24.6]]) {
      const q = new Frame(x, z, 0.8612, 0.5083);
      run(rect(q, 0, 0, w, L), 0.12, true);
      for (let i = 0; i < 5; i++) line(q.to(0, 9.1 + i * 13.6), q.to(w, 9.1 + i * 13.6), 0.12);
      for (let v = 11; v < L - 10; v += 4.55) for (const u of [w / 3, (2 * w) / 3]) line(q.to(u, v), q.to(u, v + 1.4), 0.1);
    }
    run([[153, 212], [117.5, 246.5], [145, 273]], 0.1, false, WHITE, FAINT);
  }
  yield;

  // ------------------------------------------------------------------ Nobby's Ballpark
  const DIRT = C(0x6a4e3a), INFIELD = C(0x4a6f4d), TAN = C(0xa28d78);
  {
    const N = NOBBY, h = N.home;
    coat(N.warning, TAN, COAT);
    coat(N.dirt, DIRT, COAT);
    coat(N.foul, INFIELD, COAT);
    coat(N.diamond, INFIELD, COAT);
    coat(N.plate, DIRT, SOLID, true);
    coat(N.cage, C(0x436b47), COAT);
    const f = new Frame(h[0], h[1], 1, 0), B = 27.43;
    coat(rect(f, -1, -B - 2.5, 1, -2), DIRT, SOLID, true); // the base paths
    coat(rect(f, 2, -1, B + 2.5, 1), DIRT, SOLID, true);
    coat(arc(new Frame(N.mound[0], N.mound[1], 1, 0), 0, 0, 2.75, 0, 6.28), DIRT, SOLID);
    coat(rect(new Frame(N.mound[0], N.mound[1], 0.707, 0.707), -0.31, -0.08, 0.31, 0.08), WHITE, COAT, true);
    line(f.to(0, -1.5), f.to(0, -38), 0.11, WHITE, COAT);
    line(f.to(1.5, 0), f.to(38.6, 0), 0.11, WHITE, COAT);
    for (const [u, v] of [[B, 0], [B, -B], [0, -B]]) coat(rect(f, u - 0.25, v - 0.25, u + 0.25, v + 0.25), WHITE, SOLID, true);
    coat(rect(f, -0.22, -0.22, 0.22, 0.22), WHITE, SOLID, true);
    run([f.to(8.5, 1.4), f.to(B, 1.4)], 0.07);
    run([f.to(-5, -18), f.to(-4.2, -18), f.to(-4.2, -24.5), f.to(-5, -24.5)], 0.08); // coaches' boxes
    run([f.to(21.5, 5.8), f.to(21.5, 4.4), f.to(27.5, 4.4), f.to(27.5, 5.8)], 0.08);
    d.picture(3, 4, 3, 1, N.letters[0], N.letters[1], yawTo(0.66, -0.75), 7.8, 2.6, C(0xffffff));
  }
  // Mather Park softball
  {
    const N = SOFTBALL, h = N.home, f = new Frame(h[0], h[1], 1, 0), B = 18.29, RED = C(0xa0614a), m = new Frame(N.pitch[0], N.pitch[1], 1, 0);
    coat(N.warning, RED, COAT);
    coat(N.dirt, DIRT, COAT);
    coat(N.cage, RED, COAT);
    for (const p of N.pens) coat(p, RED, COAT, true);
    run(arc(m, 0, 0, 2.44, 0, Math.PI * 2), 0.08);
    coat(rect(new Frame(m.x, m.z, 0.707, 0.707), -0.31, -0.08, 0.31, 0.08), WHITE, COAT, true);
    line(f.to(0, -1.2), N.left, 0.1);
    line(f.to(1.2, 0), N.right, 0.1);
    for (const [u, v] of [[B, 0], [B, -B], [0, -B]]) coat(rect(f, u - 0.22, v - 0.22, u + 0.22, v + 0.22), WHITE, SOLID, true);
    coat(rect(f, -0.22, -0.22, 0.22, 0.22), WHITE, SOLID, true);
  }
  yield;

  // ------------------------------------------------------------------ courts
  const hoops = (f: Frame, hu: number, hv: number, col: THREE.Color, key: THREE.Color | null, hang: number, side: number) => {
    coat(rect(f, -hang, -side, hang, side), col, COAT, true);
    if (key) for (const k of [-1, 1]) coat(rect(f, k * (hu - 10.4), -2.6, k * (hu - 2), 2.6), key, COAT, true);
    run(rect(f, -hu, -hv, hu, hv), 0.06, true);
    line(f.to(0, -hv), f.to(0, hv), 0.06);
    run(arc(f, 0, 0, 1.8, 0, Math.PI * 2), 0.06);
    for (const k of [-1, 1]) {
      const q = k > 0 ? Math.PI / 2 : -Math.PI / 2;
      run([f.to(k * hu, -1.83), f.to(k * (hu - 5.8), -1.83), f.to(k * (hu - 5.8), 1.83), f.to(k * hu, 1.83)], 0.06);
      run(arc(f, k * (hu - 5.8), 0, 1.83, q, q + Math.PI), 0.06);
      const three = arc(f, k * (hu - 1.6), 0, 6.02, q, q + Math.PI);
      run([f.to(k * hu, 6.02), ...(k > 0 ? three : three.reverse()), f.to(k * hu, -6.02)], 0.06);
    }
  };
  hoops(HOOPS_NORTH, 14, 6.9, C(0x7a4d3c), C(0x6f7768), 15.4, 7.9);
  hoops(HOOPS_CARLTON, 9.6, 6.6, C(0x5c625c), null, 10.1, 7.25);
  coat(CARLTON_TENNIS, C(0x56764e), COAT, true);
  coat(PARK_TENNIS, C(0x525c4b), COAT, true);
  const COURT = C(0x37527a);
  for (const q of TENNIS) {
    const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), f = new Frame((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, (q[1][0] - q[0][0]) / L, (q[1][1] - q[0][1]) / L);
    coat(rect(f, -5.49, -11.89, 5.49, 11.89), COURT, SOLID, true);
    run(rect(f, -5.49, -11.89, 5.49, 11.89), 0.07, true, WHITE, COAT);
    for (const u of [-4.11, 4.11]) line(f.to(u, -11.89), f.to(u, 11.89), 0.06, WHITE, COAT);
    for (const v of [-6.4, 6.4]) line(f.to(-4.11, v), f.to(4.11, v), 0.06, WHITE, COAT);
    line(f.to(0, -6.4), f.to(0, 6.4), 0.06, WHITE, COAT);
  }
  // the courts at the edge of the map, cut off by it
  for (const q of [[[-698.5, -887.1], [-687.9, -888.1], [-690.5, -913.5], [-698.5, -912.7]], [[-698.5, -924.4], [-693.5, -924.8], [-696.1, -949.4], [-698.5, -949.2]]] as XZ[][]) coat(q, COURT, SOLID, true);
  const BEACH = C(0xb99f70);
  coat(SAND, BEACH, SOLID);
  coat(SAND_CARLTON, BEACH, COAT, true);
  coat(JAVELIN, C(0x34353a), COAT, true);
  line([-8.2, -911.5], [-13.5, -885.8], 0.07);
  line([-4.7, -910.3], [-9.7, -884.9], 0.07);
  coat(THROW_PAD, C(0xa39a8b), COAT, true);
  run(arc(new Frame(5, -897.2, 1, 0), 0, 0, 1.07, 0, Math.PI * 2), 0.06);
  coat(GRAVEL, C(0x9a9186), COAT);
  // Little Italy's bocce courts, and the flag painted beside them
  for (const x of [1017.9, 1022.7]) coat([[x, -505.4], [x + 3.7, -505.4], [x + 3.9, -486.8], [x + 0.2, -486.8]], C(0x8d8474), COAT, true);
  for (const [x0, x1, col] of [[1012.1, 1019.3, 0x3c7a5c], [1019.3, 1026.6, 0xd8d6cf], [1026.6, 1028.4, 0xa04a44]]) coat([[x0, -486.5], [x1, -486.5], [x1, -483.8], [x0, -483.8]], C(col), COAT, true);
  yield;
  sportSolids(s);
}
