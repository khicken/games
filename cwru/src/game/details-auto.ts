// Small things placed by rule from the map: manholes, storm grates and patched asphalt along the streets, stop signs and
// green street blades at corners without signals, warning pads at the kerbs, meters, signal cabinets, overhead wires,
// mulch rings and fallen leaves under trees, transformers behind buildings. Because positions come from the streets,
// walks, trees and walls, they move along when those are corrected.

import type { Path, XZ } from "./contracts";
import { STREET } from "./data/campus-street";
import { B_BUILD, B_PATH, B_ROAD, B_THING, B_WATER, B_WOOD, M_LAWN, nearPath, yawTo, type Site } from "./details-kit";
import { nearRoad, wirePairs } from "./details-lamps";
import { thing, type Protos } from "./details-props";
import { currentSeason } from "./render-env";
import { face } from "./type";
import { rot } from "./world-art";
import { rng } from "./world-geom";
import { inJunctionFill } from "./world-junctions";

/** Cells of the ground decal atlas. */
export const D = { manhole: 0, grate: 1, cap: 2, pad: 3, mulch: 4, mulch2: 5, leaves: 6, leaves2: 7, oil: 8, crack: 9, patch: 10, chalk: 11, chalk2: 12, box: 13, mat: 14, bare: 15, treegrate: 16, gum: 17, crack2: 18, salt: 19, cobble: 20, dismount: 21 };

/** Paint the 1024 px decal atlas (8 x 8 cells). */
export function decalCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d")!, rnd = rng(77);
  const cell = (i: number, f: () => void) => {
    g.save();
    g.beginPath();
    g.rect((i % 8) * 128, Math.floor(i / 8) * 128, 128, 128);
    g.clip();
    g.translate((i % 8) * 128 + 64, Math.floor(i / 8) * 128 + 64);
    f();
    g.restore();
  };
  const disc = (r: number, col: string) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.fill();
  };
  cell(D.manhole, () => {
    disc(61, "#57554f");
    disc(54, "#34322f");
    g.strokeStyle = "#48463f";
    g.lineWidth = 5;
    for (let i = -48; i <= 48; i += 12) {
      const r = Math.sqrt(50 * 50 - i * i);
      g.beginPath();
      g.moveTo(-r, i);
      g.lineTo(r, i);
      g.moveTo(i, -r);
      g.lineTo(i, r);
      g.stroke();
    }
    g.fillStyle = "#141312";
    for (const a of [0, 1.57, 3.14, 4.71]) g.fillRect(Math.cos(a) * 40 - 4, Math.sin(a) * 40 - 4, 8, 8);
  });
  cell(D.grate, () => {
    g.fillStyle = "#55534e";
    g.fillRect(-62, -62, 124, 124);
    g.fillStyle = "#0b0b0b";
    for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) g.fillRect(-54 + i * 14, -54 + j * 56, 8, 50);
  });
  cell(D.cap, () => {
    disc(60, "#6a675f");
    disc(48, "#2f4d7a");
    disc(12, "#22201d");
  });
  cell(D.pad, () => {
    g.fillStyle = "#8e3f31";
    g.fillRect(-63, -63, 126, 126);
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 9; j++) {
        g.fillStyle = "#70301f";
        g.beginPath();
        g.arc(-55 + i * 13.8 + 1, -55 + j * 13.8 + 1.5, 4.6, 0, 7);
        g.fill();
        g.fillStyle = "#b0604c";
        g.beginPath();
        g.arc(-55 + i * 13.8, -55 + j * 13.8, 3.8, 0, 7);
        g.fill();
      }
  });
  for (const id of [D.mulch, D.mulch2])
    cell(id, () => {
      for (let i = 0; i < 900; i++) {
        const a = rnd() * 6.283, r = 57 * Math.sqrt(rnd()) * (0.94 + 0.06 * Math.sin(a * 3 + id)), l = 4 + rnd() * 9;
        g.save();
        g.translate(Math.cos(a) * r, Math.sin(a) * r);
        g.rotate(rnd() * 3.14);
        g.fillStyle = ["#3b2417", "#4a2f1e", "#2d1b11", "#5a3d28", "#332015"][(rnd() * 5) | 0];
        g.fillRect(-l / 2, -1.5, l, 3);
        g.restore();
      }
    });
  for (const id of [D.leaves, D.leaves2])
    cell(id, () => {
      for (let i = 0; i < 120; i++) {
        const a = rnd() * 6.283, r = 60 * Math.pow(rnd(), 0.6);
        g.save();
        g.translate(Math.cos(a) * r, Math.sin(a) * r);
        g.rotate(rnd() * 6.28);
        g.fillStyle = ["#6f4a26", "#8a6232", "#5a3b20", "#9a7a44", "#7a3f22", "#4b3623"][(rnd() * 6) | 0];
        g.beginPath();
        g.ellipse(0, 0, 3.4, 1.8, 0, 0, 7);
        g.fill();
        g.restore();
      }
    });
  cell(D.oil, () => {
    for (let i = 0; i < 9; i++) {
      g.fillStyle = "rgba(14,13,12,0.12)";
      g.beginPath();
      g.ellipse((rnd() - 0.5) * 46, (rnd() - 0.5) * 60, 8 + rnd() * 22, 10 + rnd() * 24, rnd() * 3, 0, 7);
      g.fill();
    }
  });
  for (const id of [D.crack, D.crack2])
    cell(id, () => {
      g.strokeStyle = "rgba(20,19,18,0.85)";
      g.lineCap = g.lineJoin = "round";
      const line = (x: number, y: number, a: number, n: number, w: number) => {
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(x, y);
        for (let i = 0; i < n; i++) {
          a += (rnd() - 0.5) * 0.9;
          x += Math.cos(a) * 11;
          y += Math.sin(a) * 11;
          g.lineTo(x, y);
          if (w > 2 && rnd() < 0.18) {
            g.stroke();
            line(x, y, a + (rnd() < 0.5 ? 1 : -1), 4, 2);
            g.lineWidth = w;
            g.beginPath();
            g.moveTo(x, y);
          }
        }
        g.stroke();
      };
      line(id === D.crack ? 0 : -20, -62, 1.57, 11, 3);
    });
  cell(D.patch, () => {
    g.fillStyle = "rgba(30,30,31,0.55)";
    g.fillRect(-58, -58, 116, 116);
    g.strokeStyle = "rgba(12,12,12,0.8)";
    g.lineWidth = 3;
    g.strokeRect(-58, -58, 116, 116);
    for (let i = 0; i < 240; i++) {
      g.fillStyle = rnd() < 0.5 ? "rgba(70,70,70,0.5)" : "rgba(15,15,15,0.5)";
      g.fillRect(-57 + rnd() * 113, -57 + rnd() * 113, 1.6, 1.6);
    }
  });
  const chalk = (rows: [string, string, number][]) => {
    g.textAlign = "center";
    rows.forEach(([t, col, y]) => {
      g.fillStyle = col;
      g.font = "700 25px 'Comic Sans MS', 'Segoe Print', cursive";
      g.fillText(t, 0, y, 122);
    });
    // streaky chalk: knock thin gaps out
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 420; i++) {
      g.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.5})`;
      g.fillRect(-64 + rnd() * 128, -64 + rnd() * 128, 4, 1.2);
    }
    g.globalCompositeOperation = "source-over";
  };
  cell(D.chalk, () => chalk([["GOOD LUCK", "rgba(255,255,255,0.8)", -22], ["ON FINALS", "rgba(150,205,255,0.8)", 8], ["* * *", "rgba(255,205,120,0.8)", 42]]));
  cell(D.chalk2, () => chalk([["COME TO", "rgba(255,190,215,0.8)", -22], ["TRIVIA", "rgba(255,255,255,0.8)", 8], ["FRI 8 PM", "rgba(180,240,170,0.8)", 40]]));
  cell(D.dismount, () => {
    disc(60, "rgba(240,240,236,0.92)");
    disc(54, "rgba(0,48,113,0.95)");
    g.strokeStyle = "#f4f4f0";
    g.lineWidth = 4;
    for (const x of [-17, 17]) g.beginPath(), g.arc(x, -6, 12, 0, 7), g.stroke();
    g.beginPath(), g.moveTo(-17, -6), g.lineTo(-6, -24), g.lineTo(10, -24), g.lineTo(0, -6), g.lineTo(-17, -6), g.moveTo(17, -6), g.lineTo(9, -30), g.lineTo(16, -32), g.stroke();
    g.fillStyle = "#f4f4f0";
    g.textAlign = "center";
    g.font = "800 13px Arial, sans-serif";
    g.fillText("WALK YOUR", 0, 26);
    g.fillText("BIKE", 0, 41);
  });
  cell(D.box, () => {
    g.fillStyle = "#31472f";
    g.fillRect(-60, -42, 120, 84);
    g.strokeStyle = "#20301f";
    g.lineWidth = 6;
    g.strokeRect(-56, -38, 112, 76);
  });
  cell(D.mat, () => {
    g.fillStyle = "#1c1d1e";
    g.fillRect(-63, -63, 126, 126);
    g.fillStyle = "#2e3032";
    for (let i = 0; i < 16; i++) g.fillRect(-60, -60 + i * 7.6, 120, 3);
  });
  cell(D.bare, () => {
    const gr = g.createRadialGradient(0, 0, 6, 0, 0, 62);
    gr.addColorStop(0, "rgba(104,86,60,0.75)");
    gr.addColorStop(0.6, "rgba(104,88,60,0.4)");
    gr.addColorStop(1, "rgba(104,88,60,0)");
    disc(63, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(-64, -64, 128, 128);
  });
  cell(D.treegrate, () => {
    g.fillStyle = "#3a3733";
    g.fillRect(-62, -62, 124, 124);
    g.strokeStyle = "#15130f";
    g.lineWidth = 4;
    for (let r = 26; r < 60; r += 10) {
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.stroke();
    }
    disc(20, "#241912");
  });
  cell(D.gum, () => {
    for (let i = 0; i < 22; i++) {
      g.fillStyle = "rgba(40,38,36,0.4)";
      g.beginPath();
      g.arc((rnd() - 0.5) * 118, (rnd() - 0.5) * 118, 1.2 + rnd() * 1.8, 0, 7);
      g.fill();
    }
  });
  cell(D.salt, () => {
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(235,235,232,${0.15 + rnd() * 0.35})`;
      const a = rnd() * 6.283, r = 60 * Math.pow(rnd(), 0.7);
      g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 2, 2);
    }
  });
  cell(D.cobble, () => {
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < 6; i++) {
        const s = 148 + ((i * 7 + j * 13) % 5) * 9;
        g.fillStyle = "#6e6c68";
        g.fillRect(-64 + i * 21.3, -64 + j * 21.3, 21.4, 21.4);
        g.fillStyle = `rgb(${s},${s - 2},${s - 6})`;
        g.fillRect(-62.5 + i * 21.3, -62.5 + j * 21.3, 18.4, 18.4);
      }
  });
  return c;
}

const CAMPUS_BOX = (x: number, z: number) => x > -280 && x < 660 && z > -1320 && z < 570;
const hash = (x: number, z: number) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** Call f every `step` metres along a path: position, direction, running count. */
function along(p: Path, step: number, f: (x: number, z: number, tx: number, tz: number, i: number) => void) {
  let left = step * (0.3 + 0.5 * hash(p.pts[0][0], p.pts[0][1])), n = 0;
  for (let i = 0; i + 1 < p.pts.length; i++) {
    const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-3) continue;
    let d = left;
    for (; d <= L; d += step) f(ax + ((bx - ax) * d) / L, az + ((bz - az) * d) / L, (bx - ax) / L, (bz - az) / L, n++);
    left = d - L;
  }
}

const abbrev = (n: string) =>
  n
    .replace(/Martin Luther King,? (Junior )?Drive/i, "MLK Jr Dr")
    .replace(/\bEast (\d+)(st|nd|rd|th) Street\b/i, "E $1 St")
    .replace(/\bAvenue\b/, "Ave")
    .replace(/\bRoad\b/, "Rd")
    .replace(/\bStreet\b/, "St")
    .replace(/\bBoulevard\b/, "Blvd")
    .replace(/\bDrive\b/, "Dr")
    .replace(/\bCourt\b/, "Ct");

function blade(s: Site, name: string, x: number, y: number, z: number, yaw: number, h: number) {
  const t = abbrev(name), w = Math.min(1.1, Math.max(0.6, t.length * 0.085 + 0.18));
  const b = s.boards.board("st:" + t, w, 0.2, (g, W, H) => {
    g.fillStyle = "#1d6b3c";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 0.6;
    g.strokeRect(0.9, 0.9, W - 1.8, H - 1.8);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.font = `600 12px ${face("ui")}`;
    g.fillText(t, W / 2, 14.4, W - 6);
  }, 180);
  for (const side of [-1, 1] as const) s.boards.face(b, x, y, z, yaw, 0, h, side * 0.008, side);
}

/** A little rectangular road sign on its own post. */
function roadSign(s: Site, P: Protos, kind: "speed" | "nopark" | "ped", x: number, z: number, yaw: number) {
  if (!s.map.free(x, z, 0.2, B_BUILD | B_ROAD | B_WATER | B_THING)) return;
  thing(s, P, "signpost", x, z, yaw);
  const y = s.terrain.at(x, z);
  if (kind === "ped") {
    const b = s.boards.board("ped", 0.62, 0.62, (g, w) => {
      const c = w / 2;
      g.translate(c, c);
      g.rotate(Math.PI / 4);
      g.fillStyle = "#c8e020";
      g.fillRect(-22, -22, 44, 44);
      g.strokeStyle = "#1c1c1c";
      g.lineWidth = 1.2;
      g.strokeRect(-20, -20, 40, 40);
      g.rotate(-Math.PI / 4);
      g.fillStyle = "#1c1c1c";
      g.beginPath();
      g.arc(1, -13, 3.6, 0, 7);
      g.fill();
      g.strokeStyle = "#1c1c1c";
      g.lineWidth = 4;
      g.lineCap = "round";
      for (const [x0, y0, x1, y1] of [[0, -8, -1, 3], [-1, 3, -7, 14], [-1, 3, 6, 14], [0, -7, 8, 0], [0, -7, -8, 1]]) {
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      }
    });
    s.boards.face(b, x, y, z, yaw, 0, 2.45, -0.025, -1);
    return;
  }
  const b = s.boards.board(kind, kind === "speed" ? 0.5 : 0.36, kind === "speed" ? 0.64 : 0.5, (g, w, h) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = g.fillStyle = kind === "speed" ? "#151515" : "#b3140f";
    g.lineWidth = 1;
    g.strokeRect(1.5, 1.5, w - 3, h - 3);
    g.textAlign = "center";
    if (kind === "speed") {
      g.font = `700 11px ${face("ui")}`;
      g.fillText("SPEED", w / 2, 15);
      g.fillText("LIMIT", w / 2, 27);
      g.font = `700 28px ${face("ui")}`;
      g.fillText("25", w / 2, 54);
    } else {
      g.font = `700 8px ${face("ui")}`;
      g.fillText("NO", w / 2, 13);
      g.fillText("PARKING", w / 2, 24, w - 5);
      g.fillText("ANY", w / 2, 35);
      g.fillText("TIME", w / 2, 45);
    }
  });
  s.boards.face(b, x, y, z, yaw, 0, 2.35, -0.025, -1);
}

const CALM = /Adelbert|Bellflower|Ford Drive|East 115th|Juniper|Murray Hill|Magnolia|East Boulevard|Cornell|Circle Drive|Hazel|Carlton|Hessler/i;

function streets(s: Site, P: Protos) {
  const roads = s.data.paths.filter((p) => p.kind === "road" || p.kind === "major");
  const near = (list: { x: number; z: number }[], x: number, z: number, d: number) => list.some((q) => Math.hypot(q.x - x, q.z - z) < d);
  const DEC = B_BUILD | B_WATER;
  for (const p of roads) {
    const hw = p.width / 2;
    along(p, 41, (x, z, tx, tz, i) => {
      if (s.map.at(x, z) & DEC) return;
      const o = (hash(x, z) < 0.5 ? -1 : 1) * hw * 0.28;
      s.decals.put(i % 4 === 3 ? D.cap : D.manhole, x - tz * o, z + tx * o, hash(z, x) * 6, i % 4 === 3 ? 0.4 : 0.72, undefined, 0.06);
    });
    along(p, 47, (x, z, tx, tz) => {
      if (!CAMPUS_BOX(x, z)) return;
      for (const sd of [-1, 1]) {
        const gx = x - tz * sd * (hw - 0.34), gz = z + tx * sd * (hw - 0.34);
        // a grate sits in the gutter: none where a junction fill has taken the kerb away (world-junctions.ts)
        if (!inJunctionFill(gx, gz)) s.decals.put(D.grate, gx, gz, Math.atan2(-tz, tx), 0.75, 0.55, 0.06);
      }
    });
    along(p, 17, (x, z, tx, tz, i) => {
      if (!CAMPUS_BOX(x, z)) return;
      const q = hash(x + 3, z), o = (q - 0.5) * hw * 1.5;
      if (i % 4 === 1) s.decals.put(D.patch, x - tz * o, z + tx * o, Math.atan2(-tz, tx), 1.4 + q * 2.2, 1 + q, 0.05);
      else if (i % 4 === 3) s.decals.put(D.oil, x - tz * hw * 0.5, z + tx * hw * 0.5, q * 6, 1.6, 1.6, 0.05);
      else s.decals.put(i % 2 ? D.crack : D.crack2, x - tz * o, z + tx * o, q * 6, 2.6, 4.4, 0.055, 1);
    });
    if (p.width >= 6)
      along(p, 120, (x, z, tx, tz, i) => {
        if (!CAMPUS_BOX(x, z)) return;
        // right-hand side of traffic running along (tx, tz): right = (-tz, tx)
        const sd = i % 2 ? 1 : -1, dx = tx * sd, dz = tz * sd, X = x - dz * (hw + 0.9), Z = z + dx * (hw + 0.9);
        roadSign(s, P, i % 3 === 0 && /Adelbert|Bellflower|115th|Ford|Euclid|Murray/i.test(p.name ?? "") ? "speed" : "nopark", X, Z, yawTo(-dx, -dz));
      });
    if (/^East Boulevard$/.test(p.name ?? ""))
      along(p, 13.5, (x, z, tx, tz) => {
        for (const sd of [-1, 1]) {
          const X = x - tz * sd * (hw + 0.55), Z = z + tx * sd * (hw + 0.55);
          if (s.map.free(X, Z, 0.2, B_BUILD | B_ROAD | B_WATER | B_THING) && CAMPUS_BOX(X, Z)) thing(s, P, "meter", X, Z, yawTo(tx, tz));
        }
      });
  }
  for (const p of s.data.paths)
    if (p.kind === "service" && p.width >= 3)
      along(p, 55, (x, z, _tx, _tz, i) => {
        if (!CAMPUS_BOX(x, z) || s.map.at(x, z) & DEC) return;
        s.decals.put(i % 2 ? D.grate : D.manhole, x, z, hash(x, z) * 6, 0.6, 0.6, 0.05);
      });
    else if (p.kind === "footway" && p.width >= 1.4)
      along(p, 34, (x, z, _tx, _tz, i) => {
        if (!CAMPUS_BOX(x, z) || s.map.at(x, z) & (DEC | B_ROAD)) return;
        s.decals.put(i % 3 === 0 ? D.cap : D.gum, x, z, hash(x, z) * 6, i % 3 === 0 ? 0.24 : 1.6, undefined, 0.07);
      });

  // corners without signals: stop sign on the lesser street, both street names above it
  const nodes = new Map<string, { x: number; z: number; arms: { p: Path; dx: number; dz: number }[] }>();
  for (const p of roads) {
    if (!p.name) continue;
    p.pts.forEach(([x, z], i) => {
      const k = Math.round(x * 2) + "," + Math.round(z * 2);
      const n = nodes.get(k) ?? nodes.set(k, { x, z, arms: [] }).get(k)!;
      for (const j of [i - 1, i + 1]) {
        const q = p.pts[j];
        if (!q) continue;
        const l = Math.hypot(q[0] - x, q[1] - z) || 1;
        n.arms.push({ p, dx: (q[0] - x) / l, dz: (q[1] - z) / l });
      }
    });
  }
  const stops: { x: number; z: number }[] = [];
  for (const n of nodes.values()) {
    const names = [...new Set(n.arms.map((a) => a.p.name!))];
    if (names.length < 2 || near(STREET.poles, n.x, n.z, 26) || near(stops, n.x, n.z, 14)) continue;
    const rank = (name: string) => Math.max(...n.arms.filter((a) => a.p.name === name).map((a) => a.p.width + (a.p.kind === "major" ? 10 : 0))) + n.arms.filter((a) => a.p.name === name).length * 0.5;
    const sorted = names.sort((a, b) => rank(b) - rank(a)), main = sorted[0];
    const mainArm = n.arms.find((a) => a.p.name === main)!;
    stops.push(n);
    let first = true;
    for (const a of n.arms) {
      if (a.p.name === main) continue;
      // traffic comes in along (-dx, -dz); its right hand is (dz, -dx)
      const out = mainArm.p.width / 2 + 2.2, sd = a.p.width / 2 + 0.9, x = n.x + a.dx * out + a.dz * sd, z = n.z + a.dz * out - a.dx * sd;
      if (!s.map.free(x, z, 0.3, B_BUILD | B_ROAD | B_WATER)) continue;
      thing(s, P, "stop", x, z, yawTo(a.dx, a.dz));
      const y = s.terrain.at(x, z);
      if (first) {
        first = false;
        blade(s, main, x, y, z, Math.atan2(-mainArm.dz, mainArm.dx), 3.22);
        blade(s, a.p.name!, x, y, z, Math.atan2(-a.dz, a.dx), 3.02);
      }
    }
  }

  // where a walk crosses a street: red warning pads at both kerbs, yellow-green sign at unsignalled crossings
  const segs: { a: XZ; b: XZ; p: Path }[] = [];
  for (const p of roads) if (p.width >= 5) for (let i = 0; i + 1 < p.pts.length; i++) segs.push({ a: p.pts[i], b: p.pts[i + 1], p });
  const signed: { x: number; z: number }[] = [], pads: { x: number; z: number }[] = [];
  for (const f of s.data.paths) {
    if (f.kind !== "footway" && f.kind !== "cycleway") continue;
    for (let i = 0; i + 1 < f.pts.length; i++) {
      const [ax, az] = f.pts[i], [bx, bz] = f.pts[i + 1], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
      if (L < 1 || !CAMPUS_BOX(ax, az)) continue;
      for (const q of segs) {
        const dx = q.b[0] - q.a[0], dz = q.b[1] - q.a[1], den = ex * dz - ez * dx;
        if (Math.abs(den) < 1e-6) continue;
        const t = ((q.a[0] - ax) * dz - (q.a[1] - az) * dx) / den, u = ((q.a[0] - ax) * ez - (q.a[1] - az) * ex) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = ax + ex * t, z = az + ez * t, sin = Math.abs(den) / (L * Math.hypot(dx, dz));
        if (sin < 0.6) continue;
        const ux = ex / L, uz = ez / L, r = (q.p.width / 2 + 0.95) / sin;
        for (const sd of [-1, 1]) {
          const X = x + ux * sd * r, Z = z + uz * sd * r;
          // a divided street's other half is right there: no pad in the traffic
          if (pads.some((k) => Math.hypot(k.x - X, k.z - Z) < 1.2) || segs.some((o) => o !== q && o.p !== q.p && segDist(X, Z, o.a, o.b) < o.p.width / 2 + 0.3)) continue;
          if ([0, 0.8, 1.6, 2.6].some((e) => s.map.at(X + ux * sd * e, Z + uz * sd * e) & B_ROAD)) continue;
          pads.push({ x: X, z: Z });
          s.decals.put(D.pad, X, Z, Math.atan2(-uz, ux) + Math.PI / 2, 1.35, 0.62, 0.09);
        }
        if (CALM.test(q.p.name ?? "") && q.p.width >= 6 && !near(STREET.poles, x, z, 24) && !near(signed, x, z, 18)) {
          signed.push({ x, z });
          const l = Math.hypot(dx, dz), tx = dx / l, tz = dz / l, hw = q.p.width / 2 + 0.8;
          for (const sd of [-1, 1]) roadSign(s, P, "ped", x - tx * sd * 2.4 - tz * sd * hw, z - tz * sd * 2.4 + tx * sd * hw, yawTo(-tx * sd, -tz * sd));
        }
      }
    }
  }
  s.counts.pads = pads.length;

  // signal controller cabinets, one per signalled corner
  const cab: { x: number; z: number }[] = [];
  for (const q of STREET.poles) {
    if (near(cab, q.x, q.z, 45)) continue;
    const at = s.map.spot(q.x, q.z, 0.9, M_LAWN, 12);
    cab.push(q);
    if (!at) continue;
    const r = nearRoad(at[0], at[1]);
    thing(s, P, "cabinet", at[0], at[1], r ? yawTo(at[0] - r.x, at[1] - r.z) : 0);
  }
  for (const [x, z] of STREET.pts.hydrant) s.decals.put(D.cap, x + 0.7, z + 0.5, 0, 0.26, 0.26, 0.05);
}

function segDist(x: number, z: number, a: XZ, b: XZ) {
  const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z);
}

function wires(s: Site, P: Protos) {
  for (const { a, b } of wirePairs(s.data.props.filter((p) => p.kind === "lamp"))) {
    const ya = s.terrain.at(a.x, a.z), yb = s.terrain.at(b.x, b.z), L = Math.hypot(a.x - b.x, a.z - b.z);
    // the two crossarms may face each other's way round: keep each wire on one side of the line
    const flip = Math.cos(a.yaw - b.yaw) < 0 ? -1 : 1;
    for (const [lx, h, lz, sag, r] of [[-1.05, 10.1, -0.14, 0.02, 0.012], [0.45, 10.1, -0.14, 0.02, 0.012], [1.05, 10.1, -0.14, 0.02, 0.012], [0, 7.3, 0.12, 0.03, 0.028], [0, 6.95, 0.12, 0.034, 0.02]]) {
      const [ox, oz] = rot(lx, lz, a.yaw), [px, pz] = rot(lx * flip, lz * flip, b.yaw);
      const A = [a.x + ox, ya + h, a.z + oz], B = [b.x + px, yb + h, b.z + pz], n = 5;
      let prev = A;
      for (let i = 1; i <= n; i++) {
        const t = i / n, q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - 4 * sag * L * t * (1 - t), A[2] + (B[2] - A[2]) * t];
        s.near.wire(prev, q, r, 0x151617);
        prev = q;
      }
    }
    if (hash(a.x, a.z) < 0.3) {
      const [cx, cz] = rot(0.42, 0.1, a.yaw);
      thing(s, P, "polecan", a.x + cx, a.z + cz, a.yaw, { y: ya + 8.3, mark: false });
    }
    s.counts.wires = (s.counts.wires ?? 0) + 1;
  }
}

function trees(s: Site) {
  const season = currentSeason();
  for (const t of s.data.trees) {
    if (!CAMPUS_BOX(t.x, t.z)) continue;
    const at = s.map.at(t.x, t.z);
    if (at & (B_WOOD | B_BUILD | B_WATER | B_ROAD)) continue;
    const h = hash(t.x, t.z);
    // only trees somebody looks after: within reach of a walk
    if (s.map.near(t.x, t.z, 11, B_PATH | B_ROAD) === Infinity) continue;
    const paved = [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]].every(([a, b]) => s.map.at(t.x + a, t.z + b) & B_PATH);
    if (at & B_PATH && !paved) continue;
    if (paved) s.decals.put(D.treegrate, t.x, t.z, 0, 1.3, 1.3, 0.08);
    else {
      const w = 1.7 + Math.min(1.3, t.h * 0.07) + h * 0.5;
      s.decals.put(h < 0.5 ? D.mulch : D.mulch2, t.x, t.z, h * 6, w, w, 0.07, 0.85 + h * 0.3);
    }
    if (t.kind === "conifer" || season === "summer" || season === "spring") continue;
    const n = season === "fall" ? 3 : h < 0.45 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const a = h * 20 + i * 2.1, r = 1.2 + i * 0.9, w = 2.2 + h * 1.6;
      s.decals.put(i % 2 ? D.leaves2 : D.leaves, t.x + Math.cos(a) * r, t.z + Math.sin(a) * r, a, w, w, 0.075);
    }
  }
}

/** Green pad transformer behind the bigger campus buildings: on the side farthest from a walk, clear of everything. */
const YARDS = /Nord Hall|Olin|Glennan|White Building|Strosacker|Clapp|Millis|Sears Library|Crawford|Tinkham|Kelvin Smith|Thwing|Peter B|Gund|Mandel School|Wade Commons|Leutner Commons|Fribley|Veale Conv|think\[box\]|Village House [1-7]$|Howe House|Michelson|Glaser|Noyes|Clarke Tower|Wyant|Severance|Allen Memorial|Wolstein Res/;
function yards(s: Site, P: Protos) {
  for (const b of s.data.buildings) {
    if (!b.name || !YARDS.test(b.name)) continue;
    let best: { x: number; z: number; nx: number; nz: number } | null = null, score = 0;
    const n = b.poly.length;
    let area = 0;
    for (let i = 0; i < n; i++) area += b.poly[i][0] * b.poly[(i + 1) % n][1] - b.poly[(i + 1) % n][0] * b.poly[i][1];
    const w = area > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const p = b.poly[i], q = b.poly[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 5) continue;
      const nx = ((q[1] - p[1]) / L) * w, nz = (-(q[0] - p[0]) / L) * w;
      for (const t of [0.2, 0.5, 0.8]) {
        const x = p[0] + (q[0] - p[0]) * t + nx * 3.2, z = p[1] + (q[1] - p[1]) * t + nz * 3.2;
        if (!s.map.free(x, z, 1.7, M_LAWN)) continue;
        const d = Math.min(18, s.map.near(x, z, 18, B_PATH)) + (s.map.near(x, z, 14, B_ROAD) < 14 ? 4 : 0);
        if (d > score) (score = d), (best = { x, z, nx, nz });
      }
    }
    if (!best) continue;
    thing(s, P, "transformer", best.x, best.z, yawTo(best.nx, best.nz));
    // gas meter on the wall behind it
    thing(s, P, "gasmeter", best.x - best.nx * 3.17, best.z - best.nz * 3.17, yawTo(best.nx, best.nz), { mark: false });
  }
}

/** Clumps of ornamental grass down the Euclid median in Uptown, and the in-street crossing paddle on Adelbert. */
function median(s: Site, P: Protos) {
  for (const p of s.data.paths) {
    if (p.name !== "Euclid Avenue" || p.kind !== "major") continue;
    along(p, 2.6, (x, z, tx, tz, i) => {
      if (x < 60 || x > 470 || i % 9 === 8) return;
      for (const sd of [-1, 1]) {
        const X = x - tz * sd * (p.width / 2 + 1.1), Z = z + tx * sd * (p.width / 2 + 1.1);
        if (!s.map.free(X, Z, 0.5, B_ROAD | B_BUILD | B_PATH | B_THING)) continue;
        const o = nearPath(s.data, X, Z, (q) => q !== p && q.name === "Euclid Avenue");
        // between the two halves of the street, not on the outer lawns
        if (!o || o.d > 6 || (o.x - X) * -tz * sd + (o.z - Z) * tx * sd < 0) continue;
        thing(s, P, "grassclump", X, Z, hash(X, Z) * 6, { sy: 0.8 + hash(Z, X) * 0.5 });
      }
    });
  }
  const r = nearRoad(170, 30);
  if (r) thing(s, P, "yieldpaddle", r.x, r.z, yawTo(r.tx, r.tz), { mark: false });
}

/** Blue barrels and worn gum along Euclid in Uptown. */
function uptown(s: Site, P: Protos) {
  for (const p of s.data.paths) {
    if (p.name !== "Euclid Avenue") continue;
    along(p, 38, (x, z, tx, tz, i) => {
      if (x < 150 || x > 460) return;
      const sd = i % 2 ? 1 : -1;
      const at = s.map.spot(x - tz * sd * (p.width / 2 + 1.1), z + tx * sd * (p.width / 2 + 1.1), 0.35, B_BUILD | B_ROAD | B_THING | B_WATER, 3);
      if (!at) return;
      const r = nearPath(s.data, at[0], at[1], (q) => q.kind === "major");
      if (r && r.d < r.w / 2 + 0.4) return;
      thing(s, P, "bluebin", at[0], at[1], 0);
    });
  }
}

/** What hangs beside a door: card reader, push-to-open button, mat, camera, key box, and a bin by the walk. */
function doorItems(s: Site, P: Protos) {
  for (const d of s.doors) {
    if (!CAMPUS_BOX(d.x, d.z) || !d.b.name || d.kind === "model" || d.b.kind === "house" || d.b.kind === "garage") continue;
    const tx = -d.nz, tz = d.nx, yaw = yawTo(d.nx, d.nz), fx = d.x + d.nx * 1.2, fz = d.z + d.nz * 1.2;
    const y = s.terrain.at(fx, fz) + d.rise, off = d.w / 2 + 0.42, wall = (k: number, out = 0.03): XZ => [d.x + tx * k + d.nx * out, d.z + tz * k + d.nz * out];
    const hang = (name: string, k: number, Y: number) => {
      const [x, z] = wall(k);
      thing(s, P, name, x, z, yaw, { y: Y, mark: false });
    };
    if (!d.exitOnly) hang("reader", off, y);
    if (d.accessible) hang("adabutton", -off, y);
    if (d.main || hash(d.x, d.z) < 0.4) hang("camera", off + 0.5, y + 3.05);
    if (d.main) hang("knox", off + 0.25, y);
    if (!d.exitOnly && d.rise < 0.05) s.decals.put(D.mat, d.x + d.nx * 0.75, d.z + d.nz * 0.75, yaw, Math.min(2.2, d.w + 0.2), 1.1, 0.1);
    if (!d.main) continue;
    // paper notices taped up beside the door
    if (YARDS.test(d.b.name) && d.rise < 0.2) {
      const i = Math.floor(hash(d.z, d.x) * POSTERS.length);
      for (let q = 0; q < 2; q++) {
        const [x, z] = wall(-off - 0.45 - q * 0.36, 0.035), [head, line, bg, ink] = POSTERS[(i + q) % POSTERS.length];
        if (!d.b.poly.some((p, j) => segDist(x, z, p, d.b.poly[(j + 1) % d.b.poly.length]) < 0.08)) break;
        s.boards.face(poster(s, head, line, bg, ink), x, y, z, yaw, 0, 1.52 - q * 0.09, 0);
        s.counts.posters = (s.counts.posters ?? 0) + 1;
      }
    }
    // fire hose connection further along the same wall, where the wall goes on that far
    const n = d.b.poly.length;
    for (const sd of [1, -1]) {
      const [x, z] = wall(sd * (d.w / 2 + 3.4), 0);
      if (!d.b.poly.some((p, j) => segDist(x, z, p, d.b.poly[(j + 1) % n]) < 0.06)) continue;
      if (s.map.near(d.x, d.z, 2, B_BUILD) < 2 && YARDS.test(d.b.name)) thing(s, P, "siamese", x + d.nx * 0.03, z + d.nz * 0.03, yaw, { mark: false });
      break;
    }
    for (const sd of [1, -1]) {
      const k = sd * (d.w / 2 + 2.6), x = d.x + tx * k + d.nx * 2.4, z = d.z + tz * k + d.nz * 2.4;
      if (!s.map.free(x, z, 0.5, M_LAWN) || s.data.props.some((p) => p.kind === "bin" && Math.hypot(p.x - x, p.z - z) < 12)) continue;
      thing(s, P, "domebin", x, z, yaw);
      break;
    }
  }
}

const POSTERS: [string, string, string, string][] = [
  ["FINALS", "Late night|study, KSL|all week", "#ffffff", "#003071"],
  ["WINTER", "Orchestra|concert Fri|Maltz PAC", "#f3e3c2", "#7a1f1f"],
  ["LOST CAT", "Orange, shy|Hessler Rd", "#ffffff", "#1a1a1a"],
  ["HACKATHON", "think[box]|Sat 10 am|free food", "#dff0ff", "#0b3d66"],
  ["IMPROV", "Show tonight|8 pm, free", "#ffe98a", "#5a1f6b"],
  ["BLOOD DRIVE", "Thwing|Tue 10 to 4", "#ffffff", "#b3140f"],
  ["SKI TRIP", "Sign up by|Friday", "#cfeeff", "#17375e"],
];
function poster(s: Site, head: string, line: string, bg: string, ink: string) {
  return s.boards.board("post" + head, 0.28, 0.4, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = ink;
    g.fillRect(0, 0, w, 11);
    g.fillRect(w * 0.2, 14, w * 0.6, 9);
    g.textAlign = "center";
    g.fillStyle = bg;
    g.font = "800 4.4px Arial, sans-serif";
    g.fillText(head, w / 2, 7.4, w - 2);
    g.fillStyle = ink;
    g.font = "600 3.6px Arial, sans-serif";
    line.split("|").forEach((l, i) => g.fillText(l, w / 2, 28 + i * 4.6, w - 2));
  }, 260);
}

/** Corners people cut: a worn muddy patch on the inside of a sharp turn between two walks. */
function shortcuts(s: Site) {
  const ends = new Map<string, XZ[]>();
  for (const p of s.data.paths) {
    if (p.kind !== "footway") continue;
    for (let i = 0; i < p.pts.length; i++) {
      const a = p.pts[i];
      if (!CAMPUS_BOX(a[0], a[1])) continue;
      const key = a[0].toFixed(1) + "," + a[1].toFixed(1);
      let list = ends.get(key);
      if (!list) ends.set(key, (list = []));
      for (const j of [i - 1, i + 1]) {
        const b = p.pts[j];
        if (!b) continue;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l > 2) list.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l]);
      }
    }
  }
  for (const [key, dirs] of ends) {
    if (dirs.length < 3) continue;
    const [x, z] = key.split(",").map(Number);
    for (let i = 0; i < dirs.length; i++)
      for (let j = i + 1; j < dirs.length; j++) {
        const c = dirs[i][0] * dirs[j][0] + dirs[i][1] * dirs[j][1];
        if (c < -0.2 || c > 0.75 || hash(x + i, z + j) > 0.45) continue;
        let bx = dirs[i][0] + dirs[j][0], bz = dirs[i][1] + dirs[j][1];
        const l = Math.hypot(bx, bz);
        bx /= l;
        bz /= l;
        // first lawn along the line between the two walks
        for (let r = 1.2; r < 6; r += 0.3) {
          if (!s.map.free(x + bx * r, z + bz * r, 0.35, M_LAWN)) continue;
          s.decals.put(D.bare, x + bx * (r + 0.1), z + bz * (r + 0.1), yawTo(bx, bz), 2.3, 1.5, 0.05);
          s.counts.shortcuts = (s.counts.shortcuts ?? 0) + 1;
          break;
        }
      }
  }
}

/** Salt buckets at the top of outdoor stairs, in winter only. */
function winter(s: Site, P: Protos) {
  if (currentSeason() !== "winter") return;
  for (const p of s.data.paths) {
    if (p.kind !== "steps") continue;
    for (const e of [p.pts[0], p.pts[p.pts.length - 1]]) {
      if (!CAMPUS_BOX(e[0], e[1])) continue;
      const at = s.map.spot(e[0], e[1], 0.3, M_LAWN, 3);
      if (at && hash(e[0], e[1]) < 0.5) thing(s, P, "saltbucket", at[0], at[1], hash(e[1], e[0]) * 6);
      s.decals.put(D.salt, e[0], e[1], 0, 2.4, 2.4, 0.08);
      break;
    }
  }
}

/** Chalk on the Binary Walkway and the quad paths. */
function chalk(s: Site) {
  for (const [x, z, i, yaw] of [[8, 6, D.dismount, 0], [70, 108, D.dismount, 0], [-24, 60, D.dismount, 0], [96, 150, D.dismount, 0], [-78, -300, D.chalk, 0.2], [-76, -330, D.chalk2, 0], [-70, -240, D.chalk2, 0.4], [4, 30, D.chalk, 0.8], [-58, -408, D.chalk, 0], [26, -530, D.chalk2, 0.9]]) {
    const n = nearPath(s.data, x, z, (p) => p.kind === "footway" && p.width >= 1.8);
    if (n && n.d < 14) s.decals.put(i, n.x, n.z, Math.atan2(-n.tz, n.tx) + yaw * 0.2, 1.7, 1.7, 0.075);
  }
}

export function* buildAuto(s: Site, P: Protos): Generator<void, void, void> {
  streets(s, P);
  yield;
  wires(s, P);
  yards(s, P);
  uptown(s, P);
  median(s, P);
  doorItems(s, P);
  winter(s, P);
  chalk(s);
  shortcuts(s);
  yield;
  trees(s);
}
