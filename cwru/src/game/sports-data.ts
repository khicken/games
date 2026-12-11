// Where the ball fields, courts and track really are: outlines read off the county's Fall 2026 aerial photo. Shared by
// the ground painter (what surface is underneath), the street fences and the painted lines (details-sports.ts).

import type { XZ } from "./contracts";

/** A frame on the ground: u = across, v = along, in metres from (x, z). */
export class Frame {
  readonly vx: number;
  readonly vz: number;
  constructor(readonly x: number, readonly z: number, readonly ux: number, readonly uz: number) {
    this.vx = -uz;
    this.vz = ux;
  }
  to(u: number, v: number): XZ {
    return [this.x + this.ux * u + this.vx * v, this.z + this.uz * u + this.vz * v];
  }
  /** Yaw of something that stands squarely on this frame (its local +x along u, +z along v). */
  get yaw() {
    return Math.atan2(-this.uz, this.ux);
  }
}
/** Aerial pixels to map metres: top left corner (x0, z0), k metres a pixel. */
const px = (x0: number, z0: number, k: number, list: number[], kz = k): XZ[] => {
  const out: XZ[] = [];
  for (let i = 0; i < list.length; i += 2) out.push([x0 + list[i] * k, z0 + list[i + 1] * kz]);
  return out;
};
const at = (f: Frame, list: number[]): XZ[] => {
  const out: XZ[] = [];
  for (let i = 0; i < list.length; i += 2) out.push(f.to(list[i], list[i + 1]));
  return out;
};

// ---- DiSanto Field and the Bill Sudeck Track (by Wyant): a standard 400 m oval, eight lanes, straights 84.39 m
export const OVAL = new Frame(378.155, -1046.5, 0.99989, -0.01483);
export const TRACK = { A: 42.2, R: 36.5, lane: 1.067, out: 36.5 + 8 * 1.067 + 0.15 };
/** An oval of radius r round the track's two centres; `n` points an end. */
export function oval(r: number, n = 40): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i <= n; i++) out.push(OVAL.to(-r * Math.cos((i / n) * Math.PI), -TRACK.A - r * Math.sin((i / n) * Math.PI)));
  for (let i = 0; i <= n; i++) out.push(OVAL.to(r * Math.cos((i / n) * Math.PI), TRACK.A + r * Math.sin((i / n) * Math.PI)));
  return out;
}
/** The red surface: the oval with its D-shaped ends, and the sprint straight running past it on the stands' side. */
export const TRACK_RED: XZ[] = (() => {
  const { A, out: R } = TRACK, pts: XZ[] = [], n = 40, e = 35.3, a1 = Math.acos(-e / R);
  for (let i = 0; i <= n; i++) pts.push(OVAL.to(-R * Math.cos((i / n) * a1), -A - R * Math.sin((i / n) * a1)));
  pts.push(...at(OVAL, [e, -80.8, R, -80.8, R, 74.4, e + 0.6, 74.4]));
  const a0 = Math.acos((e + 0.6) / R);
  for (let i = 0; i <= n; i++) {
    const a = a0 + (i / n) * (Math.PI - a0);
    pts.push(OVAL.to(R * Math.cos(a), A + R * Math.sin(a)));
  }
  return pts;
})();
export const TURF: XZ[] = (() => {
  const { A } = TRACK, R = 36.25, S = 57.4, pts: XZ[] = [], a1 = Math.asin((S - A) / R), n = 8;
  for (let i = 0; i <= n; i++) pts.push(OVAL.to(-R * Math.cos((i / n) * a1), -A - R * Math.sin((i / n) * a1)));
  for (let i = n; i >= 0; i--) pts.push(OVAL.to(R * Math.cos((i / n) * a1), -A - R * Math.sin((i / n) * a1)));
  for (let i = 0; i <= n; i++) pts.push(OVAL.to(R * Math.cos((i / n) * a1), A + R * Math.sin((i / n) * a1)));
  for (let i = n; i >= 0; i--) pts.push(OVAL.to(-R * Math.cos((i / n) * a1), A + R * Math.sin((i / n) * a1)));
  return pts;
})();

// ---- Nobby's Ballpark: turf infield, dirt, tan warning track, grass outfield
const NB = (l: number[]) => px(296, -1320, 0.1309, l);
export const NOBBY = {
  dirt: NB([125, 640, 133, 600, 215, 595, 250, 577, 335, 565, 384, 567, 430, 595, 473, 630, 504, 672, 530, 715, 543, 780, 537, 825, 522, 887, 522, 1008, 180, 1010, 100, 940, 105, 690]),
  foul: NB([163, 598, 215, 597, 215, 872, 228, 890, 522, 891, 522, 978, 190, 978, 133, 900, 133, 660]),
  diamond: NB([230, 705, 250, 685, 405, 685, 428, 710, 428, 860, 408, 880, 245, 880, 230, 858]),
  plate: NB([197, 875, 215, 853, 238, 860, 260, 885, 240, 913, 200, 915]),
  warning: NB([183, 165, 200, 128, 255, 100, 330, 90, 470, 85, 755, 92, 800, 150, 938, 275, 960, 350, 1000, 490, 1030, 600, 1050, 680, 1050, 720, 1030, 815, 990, 862, 950, 893, 885, 910, 700, 955, 523, 1008, 523, 968, 640, 935, 880, 875, 930, 855, 985, 810, 1012, 760, 1015, 680, 1000, 620, 960, 490, 925, 380, 905, 300, 718, 130, 290, 130, 225, 150, 197, 190, 197, 540, 187, 540]),
  cage: NB([45, 300, 92, 215, 125, 232, 178, 255, 183, 540, 133, 628, 105, 670, 48, 670]),
  home: NB([225, 887])[0],
  mound: NB([322, 790])[0],
  letters: NB([180, 934])[0],
};
// ---- Mather Park softball: all-dirt infield, orange warning track
const SB = (l: number[]) => px(108, -1262, 0.07455, l);
export const SOFTBALL = {
  dirt: SB([205, 560, 240, 545, 300, 497, 360, 470, 430, 463, 500, 475, 560, 505, 620, 560, 660, 630, 673, 700, 665, 780, 640, 840, 600, 893, 600, 938, 262, 942, 205, 880]),
  warning: SB([197, 560, 193, 72, 290, 60, 430, 50, 520, 62, 610, 90, 720, 140, 820, 205, 900, 285, 970, 370, 1030, 470, 1070, 580, 1088, 700, 1085, 820, 1070, 890, 1045, 925, 975, 932, 600, 938, 600, 895, 1000, 893, 1040, 875, 1050, 820, 1050, 680, 1030, 590, 985, 470, 930, 370, 860, 290, 760, 205, 650, 140, 560, 107, 430, 87, 300, 95, 245, 110, 228, 130, 232, 548]),
  cage: px(110, -1265, 0.0643, [860, 1130, 1125, 1130, 1172, 1215, 1172, 1395, 1155, 1440, 860, 1440]),
  pens: [px(110, -1265, 0.0643, [868, 1440, 975, 1440, 975, 1550, 868, 1550]), px(110, -1265, 0.0643, [1085, 1440, 1137, 1440, 1137, 1550, 1085, 1550])],
  home: SB([303, 832])[0],
  pitch: SB([427, 710])[0],
  left: SB([295, 60])[0],
  right: SB([1088, 825])[0],
};
// ---- courts
export const HOOPS_NORTH = new Frame(160.65, -902.3, 0.728, -0.686); // beside Leutner: u along the court
export const HOOPS_CARLTON = new Frame(597.75, 354.8, 0.0593, 0.9982); // u along the court
export const CARLTON_TENNIS: XZ[] = px(580, 225, 0.17857, [843, 10, 1335, 12, 1333, 220, 843, 217]);
export const PARK_TENNIS: XZ[] = [[-698.5, -955.6], [-663.7, -959.4], [-654.3, -886.9], [-698.5, -882.2]];
export const SAND: XZ[] = [[107, -1021.8], [110.2, -1019.4], [113.1, -1018.2], [111.8, -1012.8], [110.4, -1007], [108.4, -999.6], [104, -998.8], [96.9, -1001.4], [99.8, -1007.7], [100.5, -1013.7], [103.7, -1016.6], [105, -1020.8]];
export const SAND_CARLTON: XZ[] = [[613.5, 340.6], [627.7, 345.4], [630.1, 338.4], [615.9, 333.6]];
// ---- the throwing field: javelin strip, the concrete pad inside the cage, the gravel sector
export const JAVELIN: XZ[] = [[-8.2, -912], [-4.5, -910.5], [-9.5, -884.6], [-13.7, -885.5]];
export const THROW_PAD: XZ[] = [[5, -901.8], [9.5, -896.7], [4, -887.5], [-3, -891.6]];
export const GRAVEL: XZ[] = [[24.5, -871.3], [20, -868.8], [6.5, -861.7], [16, -853.5], [18, -859]];

/** Surfaces painted into the ground map on top of the mapped areas (so no grass grows there). */
export const SPORT_GROUND: { k: "track" | "turf" | "parking" | "grass"; poly: XZ[] }[] = [
  { k: "track", poly: TRACK_RED },
  { k: "turf", poly: TURF },
  { k: "track", poly: NOBBY.warning },
  { k: "track", poly: NOBBY.dirt },
  { k: "turf", poly: NOBBY.foul },
  { k: "turf", poly: NOBBY.diamond },
  { k: "turf", poly: NOBBY.cage },
  { k: "track", poly: SOFTBALL.warning },
  { k: "track", poly: SOFTBALL.dirt },
  { k: "track", poly: SOFTBALL.cage },
  ...SOFTBALL.pens.map((poly) => ({ k: "track" as const, poly })),
  { k: "parking", poly: at(HOOPS_NORTH, [-15.4, -7.9, 15.4, -7.9, 15.4, 7.9, -15.4, 7.9]) },
  { k: "parking", poly: at(HOOPS_CARLTON, [-10.1, -7.25, 10.1, -7.25, 10.1, 7.25, -10.1, 7.25]) },
  { k: "parking", poly: CARLTON_TENNIS },
  { k: "parking", poly: PARK_TENNIS },
  { k: "track", poly: SAND },
  { k: "track", poly: SAND_CARLTON },
  { k: "parking", poly: JAVELIN },
  { k: "parking", poly: THROW_PAD },
  { k: "track", poly: GRAVEL },
];

/** Mapped "buildings" that are really bleachers, dugouts and a netted batting cage: details-sports.ts draws those. */
export const SPORT_STANDS = new Set(["w1422526825", "w983735013", "w988877999", "w988878000", "w988878001", "w988878003"]);

/** Tennis nets, post to post (filled in below). */
const NETS: [XZ, XZ][] = [];
// ---- chain-link: fence line, height
const FENCES: [XZ[], number][] = [
  // DiSanto: along the houses, and round the north end behind the goal line
  [at(OVAL, [-46.6, 38, -46.6, -42]), 1.2],
  [at(OVAL, [-26, -82.5, -10, -89.2, 6, -90.2, 18, -86.5]), 1.2],
  // Nobby's: backstop, the sides, the outfield, the cages
  [NB([104, 800, 102, 935, 180, 1015, 262, 1016]), 5],
  [NB([109, 682, 104, 800]), 1.3],
  [NB([262, 1016, 525, 1010, 700, 958, 885, 913, 950, 897]), 1.4],
  [NB([950, 897, 990, 866, 1034, 817, 1054, 720, 1054, 680, 1034, 600, 1004, 490, 964, 350, 942, 272, 800, 146, 757, 88, 470, 81, 330, 86, 255, 96, 196, 125, 179, 165, 179, 540]), 2.4],
  [NB([133, 628, 105, 670, 48, 670, 45, 300, 92, 215, 125, 232, 176, 258]), 3.6],
  [NB([45, 300, 178, 300]), 3.6],
  [NB([45, 398, 178, 398]), 3.6],
  [NB([45, 503, 178, 503]), 3.6],
  [NB([90, 300, 90, 503]), 3.6],
  // softball
  [SB([203, 785, 203, 870, 258, 938, 385, 940]), 4.5],
  [SB([193, 530, 189, 70]), 1.3],
  [SB([189, 70, 290, 56, 430, 46, 522, 58, 612, 86, 723, 136, 823, 201, 904, 281, 974, 366, 1034, 468, 1074, 580, 1092, 700, 1089, 820, 1074, 893, 1049, 929, 620, 940]), 2],
  [[...SOFTBALL.cage, SOFTBALL.cage[0]], 3.6],
  // courts
  [at(HOOPS_NORTH, [-13, -7.9, 15.4, -7.9, 15.4, 5.5]), 3],
  [at(HOOPS_NORTH, [13, 7.9, -15.4, 7.9, -15.4, -5.5]), 3],
  [[PARK_TENNIS[0], PARK_TENNIS[1], PARK_TENNIS[2], PARK_TENNIS[3]].slice(0, 2), 3],
  [[PARK_TENNIS[1], [-657.3, -910]], 3],
  [[[-656.8, -906], PARK_TENNIS[2], PARK_TENNIS[3]], 3],
  [[[-698.5, -922.2], [-659.6, -926.6]], 3],
  // Van Horn: the rail along the walk behind Bingham, and the little backstop
  [[[107, 231.4], [125, 220.5], [145, 206.6], [160, 195.6], [168, 189.4], [172, 184]], 1.1],
  [[[111, 241], [112, 245.5], [114.5, 249.5]], 3],
];
/** Fence pieces about 2 m long, flat [x0, z0, x1, z1, 1 (chain-link), height], leaving out those on a walk. */
export function sportFences(onWalk: (x: number, z: number) => boolean): number[] {
  const out: number[] = [];
  for (const [line, h] of FENCES)
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.2));
      for (let k = 0; k < n; k++) {
        const p = [k / n, (k + 1) / n].map((t) => [ax + (bx - ax) * t, az + (bz - az) * t]);
        if ([0, 0.5, 1].some((t) => onWalk(p[0][0] + (p[1][0] - p[0][0]) * t, p[0][1] + (p[1][1] - p[0][1]) * t))) continue;
        out.push(p[0][0], p[0][1], p[1][0], p[1][1], 1, h);
      }
    }
  for (const [a, b] of NETS) out.push(a[0], a[1], b[0], b[1], 1, 1.0);
  return out;
}
/** Tennis courts (the outer doubles lines): Carlton Road, then Rockefeller Park. */
export const TENNIS: XZ[][] = [
  [[734.1, 257.1], [745.1, 257.2], [745.4, 233.4], [734.4, 233.3]],
  [[748.3, 257.2], [759.3, 257.4], [759.5, 233.5], [748.5, 233.4]],
  [[762.4, 257.3], [773.4, 257.5], [773.7, 233.7], [762.7, 233.6]],
  [[776.6, 257.5], [787.6, 257.7], [787.9, 233.9], [776.9, 233.8]],
  [[790.7, 257.7], [801.7, 257.8], [802, 234], [791, 233.9]],
  [[804.9, 257.9], [815.9, 258], [816.2, 234.3], [805.2, 234.1]],
  ...[[-665.45, -903.8], [-679.9, -901.3], [-669.4, -940.3], [-685.3, -938.3]].map(([x, z]): XZ[] => {
    const f = new Frame(x, z, 0.9945, -0.1045); // measured on the aerial: 10.97 x 23.77 m, turned 6 degrees
    return [f.to(-5.49, 11.9), f.to(5.49, 11.9), f.to(5.49, -11.9), f.to(-5.49, -11.9)];
  }),
];
for (const q of TENNIS) {
  const a: XZ = [(q[0][0] + q[3][0]) / 2, (q[0][1] + q[3][1]) / 2], b: XZ = [(q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2], k = 0.9 / Math.hypot(b[0] - a[0], b[1] - a[1]);
  NETS.push([[a[0] - (b[0] - a[0]) * k, a[1] - (b[1] - a[1]) * k], [b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k]]);
}
