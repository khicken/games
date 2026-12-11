// CWRU's own signs, after the university's Exterior Sign Guidelines (January 2026): navy post-and-panel building signs
// (silver ones for residence halls), tall silver pedestrian totems with a coloured neighbourhood band, lot signs, lamp
// post blades, and the gateway walls. Drawn plainly in our own lettering; the official logo is not copied.
// Facts and sources: memory/cwru-details.md.

import type { Building, XZ } from "./contracts";
import { B_BUILD, B_PATH, B_ROAD, B_WATER, block, M_LAWN, nearPath, yawTo, type Site } from "./details-kit";
import { face } from "./type";
import { Kit } from "./world-kit";

export const NAVY = "#003071";
const SILVER = 0xb9bcbf;
/** Pedestrian neighbourhood band colours from the sign guide. */
const BAND = { quad: "#5ea53c", mather: "#6a2c8f", srv: "#0c80bf", nrv: "#c65a2b", uptown: "#e0a21f" };

type G = CanvasRenderingContext2D;
/** Word-wrap into lines no wider than w. */
function wrap(g: G, text: string, w: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const t = line ? line + " " + word : word;
    if (line && g.measureText(t).width > w) {
      out.push(line);
      line = word;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/** Bold name, top left, as big as fits. Returns the y under the last line. */
function name(g: G, text: string, x: number, y: number, w: number, maxLines: number, size: number): number {
  let lines: string[] = [];
  for (let s = size; s >= 5; s -= 0.5) {
    g.font = `700 ${s}px ${face("ui")}`;
    lines = wrap(g, text, w);
    size = s;
    if (lines.length <= maxLines && lines.every((l) => g.measureText(l).width <= w)) break;
  }
  lines.forEach((l, i) => g.fillText(l, x, y + size * (0.82 + i * 1.08)));
  return y + size * 1.08 * lines.length;
}

/** "11038 Bellflower Rd", the number in bold. */
function address(g: G, text: string, x: number, y: number, s: number, w: number) {
  const m = /^(\d+) (.*)$/.exec(text);
  g.font = `700 ${s}px ${face("ui")}`;
  if (!m) return g.fillText(text, x, y, w);
  g.fillText(m[1], x, y);
  const n = g.measureText(m[1] + " ").width;
  g.font = `500 ${s}px ${face("ui")}`;
  g.fillText(m[2], x + n, y, w - n);
}

type Entry = { name: string; addr?: string };
/** A building sign: `list` has one building (E1.1) or several (E1.2 / E1.3). */
function panelBoard(s: Site, head: string, sub: string | undefined, list: Entry[], res: boolean) {
  const multi = list.length > 1, h = multi ? 0.95 + list.length * 0.2 : 0.92;
  return s.boards.board("e1:" + head, 0.98, h, (g, w, hh) => {
    g.fillStyle = res ? "#c5c9cc" : NAVY;
    g.fillRect(0, 0, w, hh);
    g.fillStyle = res ? NAVY : "#ffffff";
    let y = 8;
    if (sub) {
      g.font = `600 5.2px ${face("ui")}`;
      g.fillText(sub, 7, y + 4.4, w - 14);
      y += 8;
    }
    y = name(g, head, 7, y, w - 14, 3, multi ? 11 : 13.5);
    if (!multi) {
      if (list[0]?.addr) address(g, list[0].addr, 7, hh - 8, 7, w - 14);
      return;
    }
    y += 6;
    g.globalAlpha = 0.5;
    g.fillRect(7, y, w - 14, 0.6);
    g.globalAlpha = 1;
    y += 9;
    for (const e of list) {
      g.font = `700 6.4px ${face("ui")}`;
      g.fillText(e.name, 7, y, w - 14);
      y += 7.4;
      if (e.addr) {
        address(g, e.addr, 7, y, 5.4, w - 14);
        y += 7;
      }
      y += 4;
    }
  });
}

const tab = (s: Site, res: boolean) =>
  s.boards.board("tab" + res, 0.24, 0.08, (g, w, h) => {
    g.fillStyle = res ? NAVY : "#c5c9cc";
    g.fillRect(0, 0, w, h);
    g.fillStyle = res ? "#ffffff" : NAVY;
    g.textAlign = "center";
    g.font = `700 6.4px ${face("ui")}`;
    g.fillText("CWRU", w / 2, 6.3);
  });

const bump = (s: Site, k: string, n = 1) => (s.counts[k] = (s.counts[k] ?? 0) + n);

/** The post-and-panel sign, double sided, local -z / +z faces. */
function buildPanel(s: Site, x: number, z: number, yaw: number, head: string, sub: string | undefined, list: Entry[], res: boolean) {
  const y = s.terrain.at(x, z), b = panelBoard(s, head, sub, list, res), top = 0.62 + b.h, k = new Kit();
  for (const sx of [-0.53, 0.53]) {
    k.box(0.057, top + 0.12, 0.057, sx, (top - 0.04) / 2, 0, SILVER);
    k.box(0.16, 0.06, 0.16, sx, 0.0, 0, 0x9a978f);
  }
  k.box(1.0, b.h, 0.05, 0, 0.62 + b.h / 2, 0, res ? 0xbfc3c6 : 0x03295e);
  k.box(0.26, 0.09, 0.04, 0, top + 0.045, 0, res ? 0x03295e : 0xc5c9cc);
  const g = k.build();
  s.solid.put(g, x, y, z, yaw);
  g.dispose();
  for (const side of [-1, 1] as const) {
    s.boards.face(b, x, y, z, yaw, 0, 0.62 + b.h / 2, side * 0.028, side);
    s.boards.face(tab(s, res), x, y, z, yaw, 0, top + 0.045, side * 0.023, side);
  }
  block(s, x, z, yaw, 0.56, 0.08, top);
  bump(s, "buildingSigns");
}

// [building name in the map (exact or regex), sign name, address, small donor line above]
type SignRow = [string | RegExp, string, string?, string?];
const MLK = "Martin Luther King Jr Dr", V = "THE VILLAGE AT 115";
const ACADEMIC: SignRow[] = [
  ["Adelbert Hall", "Adelbert Hall", "2040 Adelbert Rd"],
  ["Amasa Stone Chapel", "Amasa Stone Chapel", "10940 Euclid Ave"],
  ["Eldred Hall", "Eldred Hall", "2070 Adelbert Rd"],
  ["Tomlinson Hall", "Tomlinson Hall"],
  ["Crawford Hall", "Crawford Hall", "10900 Euclid Ave"],
  ["Rockefeller Building", "Rockefeller Building", "2076 Adelbert Rd"],
  ["Morley Chemical Laboratory", "Morley Chemical Laboratory"],
  ["Strosacker Auditorium", "Strosacker Auditorium"],
  ["A. W. Smith Building", "A. W. Smith Building", "2102 Adelbert Rd"],
  ["Bingham Building", "Bingham Building", "2104 Adelbert Rd"],
  ["Kent Hale Smith Building", "Kent Hale Smith Building", "2100 Adelbert Rd"],
  ["Nord Hall", "Nord Hall", "2095 " + MLK],
  ["Sears Library Building", "Sears Library Building", "2083 " + MLK],
  ["Wickenden Building", "Wickenden Building", "2071 " + MLK],
  ["White Building", "White Building", "2111 " + MLK, "CHARLES M."],
  ["Olin Building", "Olin Building"],
  ["Glennan Building", "Glennan Building", undefined, "T. KEITH"],
  [/^Roger E\. Susi/, "Interdisciplinary Science and Engineering Building"],
  [/^Veale Convocation/, "Veale Center", "2138 Adelbert Rd"],
  ["Adelbert Gymnasium", "Adelbert Gym"],
  ["One to One Fitness Center", "1-2-1 Fitness Center"],
  ["Sears think[box]", "Sears think[box]", undefined, "RICHEY MIXON BUILDING"],
  ["Allen Memorial Medical Library", "Allen Memorial Medical Library", "11000 Euclid Ave"],
  ["Kelvin Smith Library", "Kelvin Smith Library", "11055 Euclid Ave"],
  ["Tinkham Veale University Center", "University Center", "11038 Bellflower Rd", "TINKHAM VEALE"],
  ["Thwing Center", "Thwing Center", "11111 Euclid Ave"],
  ["Mather House", "Mather House", "11201 Euclid Ave"],
  ["Mather Dance Center", "Mather Dance Center"],
  ["Haydn Hall", "Haydn Hall", "11118 Bellflower Rd"],
  ["Clark Hall", "Clark Hall", "11130 Bellflower Rd"],
  ["Guilford House", "Guilford House", "11112 Bellflower Rd"],
  [/Harkness Memorial Chapel/, "Harkness Chapel", "11200 Bellflower Rd"],
  ["Mather Memorial Building", "Mather Memorial Building", "11220 Bellflower Rd"],
  ["George Gund Hall (School of Law)", "School of Law", "11075 East Blvd", "GEORGE GUND HALL"],
  ["Peter B. Lewis Building", "Peter B. Lewis Building", "11119 Bellflower Rd"],
  ["Dively Building", "Dively Building", "11240 Bellflower Rd", "GEORGE S."],
  [/^Mandel School/, "School of Applied Social Sciences", "11235 Bellflower Rd", "JACK, JOSEPH AND MORTON MANDEL"],
  ["Undergraduate Admission Welcome Center", "Welcome Center", "11402 Bellflower Rd", "UNDERGRADUATE ADMISSION"],
  ["Wolstein Hall", "Wolstein Hall", "11318 Bellflower Rd"],
  [/^Linsalata/, "Linsalata Alumni Center", "11310 Juniper Rd"],
  ["[U]Tech", "[U]Tech"],
  ["CWRU Public Safety", "Division of Public Safety"],
  ["CWRU Health Services", "University Health and Counseling Services", "2145 Adelbert Rd"],
  ["Robbins Building", "Robbins Building", "2210 Circle Dr"],
  ["Harland Goff Wood Building", "Harland Goff Wood Building"],
  [/^Wolstein Research/, "Wolstein Research Building", "2103 Cornell Rd"],
  ["Leutner Commons", "Leutner Commons"],
  ["Wade Commons", "Wade Commons"],
  ["Fribley Commons", "Fribley Commons"],
  ["Carlton Commons", "Carlton Commons"],
  ["Stone Commons", "Stone Commons"],
  [/^Wyant Athletic/, "Wyant Athletic and Wellness Center"],
  ["Case EMS", "CWRU EMS"],
  ["Art Studio", "Art Studio"],
  ["Bellflower House", "Bellflower House"],
];
const HALLS: SignRow[] = [
  ...["Taft", "Taplin", "Smith", "Cutter", "Tyler", "Norton", "Sherman", "Raymond", "Pierce", "Cutler", "Hitchcock", "Storrs", "Fayette", "Tippit", "Howe", "Staley", "Alumni", "Michelson", "Kusch", "Glaser", "Steiner"].map((n): SignRow => [n + " House", n + " House"]),
  ["Clarke Tower", "Clarke Tower"],
  [/^Stephanie Tubbs Jones/, "Stephanie Tubbs Jones Hall", "1576 E. 115th St"],
  ["Noyes House", "Mary Chilton Noyes House"],
  ...[1, 2, 3, 4, 5, 6, 7].map((n): SignRow => [new RegExp(`^Village.*House ${n}$`), `House ${n}`, undefined, V]),
];

/** Where the sign goes: on the lawn beside the walk to the main door, else beside the nearest walk on the street side. */
function signSpot(s: Site, b: Building, door: XZ | null, street: string | undefined): { x: number; z: number; tx: number; tz: number } | null {
  let cx = 0, cz = 0;
  for (const p of b.poly) (cx += p[0] / b.poly.length), (cz += p[1] / b.poly.length);
  let aim: XZ;
  if (door) {
    const dx = door[0] - cx, dz = door[1] - cz, l = Math.hypot(dx, dz) || 1;
    aim = [door[0] + (dx / l) * 6, door[1] + (dz / l) * 6];
  } else {
    const to = (street ? nearPath(s.data, cx, cz, (p) => p.name === street) : null) ?? nearPath(s.data, cx, cz, (p) => p.kind === "footway");
    if (!to) return null;
    // the wall nearest the street, pushed out
    let best: XZ = [cx, cz], bd = Infinity;
    for (let i = 0; i < b.poly.length; i++) {
      const p = b.poly[i], q = b.poly[(i + 1) % b.poly.length], m: XZ = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const d = Math.hypot(m[0] - to.x, m[1] - to.z);
      if (d < bd) (bd = d), (best = m);
    }
    const dx = to.x - best[0], dz = to.z - best[1], l = Math.hypot(dx, dz) || 1;
    aim = [best[0] + (dx / l) * Math.min(5, l * 0.5), best[1] + (dz / l) * Math.min(5, l * 0.5)];
  }
  let pick: XZ | null = null, score = Infinity;
  for (let r = 0; r <= 16; r += 1)
    for (let i = 0; i < (r ? 20 : 1); i++) {
      const a = (i / 20) * 6.283, x = aim[0] + Math.cos(a) * r, z = aim[1] + Math.sin(a) * r;
      if (r > score || !s.map.free(x, z, 0.9, M_LAWN)) continue;
      const w = s.map.near(x, z, 6, B_PATH);
      const sc = r + Math.abs(Math.min(w, 8) - 1.6) * 2 + (s.map.near(x, z, 2.2, B_BUILD) < 2.2 ? 8 : 0);
      if (sc < score) (score = sc), (pick = [x, z]);
    }
  if (!pick) return null;
  const n = nearPath(s.data, pick[0], pick[1], (p) => p.kind !== "rail" && p.kind !== "steps");
  return { x: pick[0], z: pick[1], tx: n?.tx ?? 1, tz: n?.tz ?? 0 };
}

const STREET_LONG = (addr: string) => addr.replace(/^\d+ /, "").replace(/\bRd$/, "Road").replace(/\bAve$/, "Avenue").replace(/\bBlvd$/, "Boulevard").replace(/^E\. 115th St$/, "East 115th Street");

function buildingSigns(s: Site, doors: (b: Building) => XZ | null) {
  for (const [rows, res] of [[ACADEMIC, false], [HALLS, true]] as const)
    for (const [pat, head, addr, sub] of rows) {
      const b = s.data.buildings.find((q) => q.name && (typeof pat === "string" ? q.name === pat : pat.test(q.name)));
      if (!b) {
        bump(s, "signsNoBuilding");
        continue;
      }
      // street number on a small plate beside the main door
      const num = addr && /^\d+/.exec(addr)?.[0], dr = num ? s.doors.find((q) => q.b === b && q.main && q.kind !== "model") : undefined;
      if (num && dr) {
        const tx = -dr.nz, tz = dr.nx, k = -(dr.w / 2 + 0.55), plate = s.boards.board("num" + num, 0.46, 0.18, (g, w, h) => {
          g.fillStyle = NAVY;
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#ffffff";
          g.textAlign = "center";
          g.font = `700 13px ${face("ui")}`;
          g.fillText(num, w / 2, 14, w - 4);
        }, 200);
        s.boards.face(plate, dr.x + tx * k + dr.nx * 0.05, s.terrain.at(dr.x + dr.nx * 1.2, dr.z + dr.nz * 1.2) + dr.rise, dr.z + tz * k + dr.nz * 0.05, yawTo(dr.nx, dr.nz), 0, 2.2, 0);
        bump(s, "plates");
      }
      const at = signSpot(s, b, doors(b), addr ? STREET_LONG(addr) : undefined);
      if (!at) continue;
      buildPanel(s, at.x, at.z, yawTo(at.tx, at.tz), head, sub, [{ name: head, addr }], res);
    }
}

/** Cluster signs named in the sign guide. [x, z] is where to look for a free patch of lawn. */
const CLUSTERS: { x: number; z: number; head: string; sub?: string; list: Entry[] }[] = [
  { x: 92, z: -42, head: "Center for Science Education", sub: "AGNAR PYTTE", list: [{ name: "Hovorka Atrium" }, { name: "Clapp Hall", addr: "2080 Adelbert Rd" }, { name: "DeGrace Hall", addr: "2074 Adelbert Rd" }, { name: "Millis Hall" }] },
  { x: 352, z: -112, head: "Health Sciences Plaza", list: [{ name: "Nursing Research Building", addr: "2120 Cornell Rd" }, { name: "Dental Research Building", addr: "2124 Cornell Rd" }, { name: "Robbins Building", addr: "2210 Circle Dr" }, { name: "Biomedical Research Building", addr: "2109 Adelbert Rd" }] },
];

// ------------------------------------------------------------------------------------------------
// Pedestrian totems: silver pylon, navy head, coloured band, arrows, little map
type Totem = { x: number; z: number; face: [number, number]; area: string; band: string; map?: boolean; to: [string, string][] };
const TOTEMS: Totem[] = [
  { x: 2, z: 26, face: [1, 1], area: "CASE QUAD", band: BAND.quad, map: true, to: [["↑", "Nord Hall"], ["↑", "Sears think[box]"], ["←", "Strosacker"], ["→", "Wickenden"], ["↓", "Adelbert Hall"]] },
  { x: 60, z: 150, face: [-1, -1], area: "CASE QUAD", band: BAND.quad, to: [["↑", "Adelbert Hall"], ["←", "Veale Center"], ["→", "Bingham"], ["↓", "Glennan"]] },
  { x: -62, z: -168, face: [-1, -1], area: "SOUTH CAMPUS", band: BAND.quad, map: true, to: [["↑", "Case Quad"], ["↑", "Adelbert Hall"], ["←", "Allen Library"], ["→", "Crawford Hall"]] },
  { x: -84, z: -400, face: [0, 1], area: "CENTRAL CAMPUS", band: BAND.mather, map: true, to: [["↑", "University Center"], ["→", "Mather Quad"], ["↓", "KSL Oval"]] },
  { x: 20, z: -560, face: [1, 0], area: "MATHER QUAD", band: BAND.mather, to: [["↑", "Harkness Chapel"], ["←", "Clark Hall"], ["→", "Peter B. Lewis"], ["↓", "Thwing Center"]] },
  { x: 232, z: -842, face: [0, -1], area: "NORTH CAMPUS", band: BAND.nrv, map: true, to: [["↑", "Wade Commons"], ["→", "Village at 115"], ["↓", "Uptown"]] },
  { x: 186, z: -1066, face: [1, 1], area: "NORTH CAMPUS", band: BAND.nrv, to: [["↑", "Leutner Commons"], ["→", "Wyant Center"], ["↓", "Wade Commons"]] },
  { x: 410, z: 320, face: [-1, 0], area: "SOUTH RESIDENTIAL VILLAGE", band: BAND.srv, map: true, to: [["↑", "Fribley Commons"], ["↑", "Elephant Steps"], ["←", "Case Quad"]] },
  { x: 160, z: 225, face: [0, -1], area: "SOUTH CAMPUS", band: BAND.quad, to: [["↑", "Veale Center"], ["→", "Case Quad"], ["←", "South Village"]] },
  { x: 262, z: -600, face: [0, 1], area: "UPTOWN", band: BAND.uptown, to: [["↑", "Uptown"], ["←", "Mather Quad"], ["→", "Little Italy"]] },
];

function totem(s: Site, t: Totem) {
  const at = s.map.spot(t.x, t.z, 0.7, M_LAWN, 14);
  if (!at) return;
  const [x, z] = at, y = s.terrain.at(x, z), yaw = yawTo(t.face[0], t.face[1]), H = t.map ? 3.1 : 2.2, navyH = t.map ? 2.05 : 1.45, k = new Kit();
  k.box(0.57, H, 0.14, 0, H / 2, 0, 0xb4b8bb);
  k.box(0.59, navyH, 0.16, 0, H - navyH / 2, 0, 0x03295e);
  k.box(0.75, 0.12, 0.34, 0, 0.0, 0, 0x8f8c85);
  const g = k.build();
  s.solid.put(g, x, y, z, yaw);
  g.dispose();
  const b = s.boards.board("totem:" + t.area + t.to.map((a) => a.join("")).join("|"), 0.57, navyH, (c, w, h) => {
    c.fillStyle = NAVY;
    c.fillRect(0, 0, w, h);
    // plain name tile on top (the real sign has the university's mark here)
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    c.font = `700 15px ${face("ui")}`;
    c.fillText("CWRU", w / 2, 23);
    c.fillStyle = t.band;
    c.fillRect(0, 36, w, 13);
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    const fit = (text: string, size: number, weight: number, room: number) => {
      c.font = `${weight} ${size}px ${face("ui")}`;
      const m = c.measureText(text).width;
      if (m > room) c.font = `${weight} ${(size * room) / m}px ${face("ui")}`;
    };
    fit(t.area, 7, 700, w - 6);
    c.fillText(t.area, w / 2, 44.8);
    c.textAlign = "left";
    t.to.forEach(([arrow, label], i) => {
      const yy = 63 + i * 14;
      c.font = "700 8.5px Arial, sans-serif";
      c.fillText(arrow, 5, yy);
      fit(label, 6.4, 600, w - 20);
      c.fillText(label, 16, yy - 0.5);
    });
    if (!t.map) return;
    const y0 = 63 + t.to.length * 14 - 4, mh = Math.max(20, h - y0 - 5);
    c.beginPath();
    c.rect(4, y0, w - 8, mh);
    c.clip();
    c.fillStyle = "#dfe6ea";
    c.fillRect(4, y0, w - 8, mh);
    c.fillStyle = "#c2d3b5";
    for (const [a, d, e, f] of [[8, 4, 16, 14], [30, 8, 14, 22], [10, 34, 20, 12], [34, 40, 12, 14]]) c.fillRect(4 + a, y0 + d, e, f);
    c.fillStyle = "#8fa0b3";
    for (let i = 0; i < 14; i++) c.fillRect(7 + ((i * 17) % 40), y0 + 3 + ((i * 23) % Math.max(8, mh - 8)), 5, 4);
    c.strokeStyle = "#ffffff";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(4, y0 + mh * 0.75);
    c.lineTo(w - 4, y0 + mh * 0.2);
    c.stroke();
    c.fillStyle = "#c4271c";
    c.beginPath();
    c.arc(w / 2, y0 + mh / 2, 2, 0, 7);
    c.fill();
  }, 180);
  const low = s.boards.board("totem-cwru" + H, 0.4, Math.max(0.5, (H - navyH) * 0.85), (c, w, h) => {
    c.fillStyle = "#b4b8bb";
    c.fillRect(0, 0, w, h);
    c.fillStyle = NAVY;
    c.translate(w / 2, h / 2);
    c.rotate(-Math.PI / 2);
    c.textAlign = "center";
    c.font = `700 ${Math.min(26, h * 0.36)}px ${face("ui")}`;
    c.fillText("CWRU", 0, Math.min(26, h * 0.36) * 0.36);
  });
  for (const side of [-1, 1] as const) {
    s.boards.face(b, x, y, z, yaw, 0, H - navyH / 2, side * 0.083, side);
    s.boards.face(low, x, y, z, yaw, 0, (H - navyH) / 2 + 0.02, side * 0.073, side);
  }
  block(s, x, z, yaw, 0.3, 0.1, H);
  bump(s, "totems");
}

// ------------------------------------------------------------------------------------------------
// Lamp post blades
const BLADES: { x: number; z: number; r: number; n: number; text: string; band: string }[] = [
  { x: 30, z: 95, r: 85, n: 6, text: "CASE QUAD", band: BAND.quad },
  { x: -72, z: -372, r: 60, n: 4, text: "KSL OVAL", band: BAND.mather },
  { x: 20, z: -540, r: 70, n: 4, text: "MATHER QUAD", band: BAND.mather },
  { x: 480, z: 330, r: 110, n: 5, text: "SOUTH VILLAGE", band: BAND.srv },
  { x: 190, z: -1010, r: 110, n: 5, text: "NORTH VILLAGE", band: BAND.nrv },
];
function blades(s: Site) {
  const busy = new Set<string>();
  for (const bl of BLADES) {
    const near = s.data.props.filter((p) => p.kind === "lamp" && Math.hypot(p.x - bl.x, p.z - bl.z) < bl.r).sort((a, b) => Math.hypot(a.x - bl.x, a.z - bl.z) - Math.hypot(b.x - bl.x, b.z - bl.z));
    const used: XZ[] = [];
    for (const p of near) {
      if (used.length >= bl.n) break;
      if (busy.has(p.x + "," + p.z) || used.some((u) => Math.hypot(u[0] - p.x, u[1] - p.z) < 18)) continue;
      const path = nearPath(s.data, p.x, p.z, (q) => q.kind === "footway" || q.kind === "service" || q.kind === "road");
      const yaw = path ? yawTo(path.tx, path.tz) : 0, y = s.terrain.at(p.x, p.z), top = 3.3;
      const b = s.boards.board("blade:" + bl.text, 0.46, 1.22, (g, w, h) => {
        g.fillStyle = NAVY;
        g.fillRect(0, 0, w, h);
        g.fillStyle = bl.band;
        g.fillRect(0, h - 14, w, 14);
        g.fillStyle = "#ffffff";
        g.translate(w / 2, (h - 14) / 2);
        g.rotate(-Math.PI / 2);
        g.textAlign = "center";
        g.font = `700 17px ${face("ui")}`;
        const m = g.measureText(bl.text).width;
        if (m > h - 24) g.font = `700 ${(17 * (h - 24)) / m}px ${face("ui")}`;
        g.fillText(bl.text, 0, 6);
      });
      const k = new Kit();
      k.box(0.46, 1.22, 0.025, 0.36, top - 0.61, 0, 0x03295e);
      for (const yy of [top - 0.05, top - 1.17]) k.box(0.16, 0.04, 0.04, 0.1, yy, 0, 0x1e2224);
      const g = k.build();
      s.solid.put(g, p.x, y, p.z, yaw);
      g.dispose();
      for (const side of [-1, 1] as const) s.boards.face(b, p.x, y, p.z, yaw, 0.36, top - 0.61, side * 0.015, side);
      used.push([p.x, p.z]);
      busy.add(p.x + "," + p.z);
    }
    bump(s, "blades", used.length);
  }
}

// ------------------------------------------------------------------------------------------------
// Parking lot signs, and the visitor pylons at the garages the sign guide names
const LOTS: { x: number; z: number; lot: string; text: string; sub: string }[] = [
  { x: -30, z: -350, lot: "Lot S-29", text: "VISITORS", sub: "Central Campus|Severance Music Center" },
  { x: 430, z: -1040, lot: "Lot S-46", text: "VISITORS", sub: "North Campus" },
  { x: 262, z: 175, lot: "Veale Garage", text: "VISITORS", sub: "South Campus" },
  { x: -135, z: -131, lot: "Lot S-63", text: "VISITORS", sub: "Crawford Hall" },
  { x: 165, z: 10, lot: "Garages", text: "PARKING", sub: "Veale Garage|Health Sciences" },
];
function lots(s: Site) {
  const taken: XZ[] = [];
  const put = (x: number, z: number, lot: string, text: string, sub?: string) => {
    const at = s.map.spot(x, z, 0.8, M_LAWN, 18);
    if (!at) return;
    const vis = !!sub, [px, pz] = at, y = s.terrain.at(px, pz), w = vis ? 1.05 : 0.56, h = vis ? 2.9 : 2.1;
    const road = nearPath(s.data, px, pz, (p) => p.kind === "road" || p.kind === "major" || p.kind === "service"), yaw = road ? yawTo(road.tx, road.tz) : 0;
    const k = new Kit();
    k.box(w, h, 0.14, 0, h / 2, 0, 0x03295e);
    k.box(w + 0.16, 0.12, 0.34, 0, 0, 0, 0x8f8c85);
    k.box(w + 0.02, 0.06, 0.16, 0, h + 0.03, 0, 0xb4b8bb);
    const g = k.build();
    s.solid.put(g, px, y, pz, yaw);
    g.dispose();
    const b = s.boards.board("lot:" + lot + text, w, h, (c, W, H) => {
      c.fillStyle = NAVY;
      c.fillRect(0, 0, W, H);
      const r = W * 0.22;
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.arc(W / 2, 16 + r, r, 0, 7);
      c.fill();
      c.fillStyle = NAVY;
      c.textAlign = "center";
      c.font = `800 ${r * 1.5}px ${face("ui")}`;
      c.fillText("P", W / 2, 16 + r * 1.52);
      c.fillStyle = "#ffffff";
      let y2 = 34 + r * 2;
      for (const l of (sub ?? "").split("|").filter(Boolean)) {
        c.font = `600 ${W * 0.088}px ${face("ui")}`;
        c.fillText(l, W / 2, y2, W - 8);
        y2 += W * 0.12;
      }
      c.font = `700 ${W * 0.2}px ${face("ui")}`;
      c.fillText(lot, W / 2, y2 + W * 0.12, W - 8);
      const by = y2 + W * 0.28;
      c.fillStyle = vis ? "#a0dbee" : "#ffffff";
      c.fillRect(0, by, W, W * 0.26);
      c.fillStyle = NAVY;
      c.font = `700 ${W * 0.13}px ${face("ui")}`;
      c.fillText(text, W / 2, by + W * 0.175, W - 6);
      if (vis) return;
      c.fillStyle = "#ffffff";
      c.font = `600 ${W * 0.11}px ${face("ui")}`;
      c.fillText("Tow zone", W / 2, by + W * 0.48);
    }, 110);
    for (const side of [-1, 1] as const) s.boards.face(b, px, y, pz, yaw, 0, h / 2, side * 0.073, side);
    block(s, px, pz, yaw, w / 2, 0.1, h);
    taken.push([px, pz]);
    bump(s, "lotSigns");
  };
  for (const l of LOTS) put(l.x, l.z, l.lot, l.text, l.sub);
  // every other campus surface lot gets the plain permit sign at the side nearest its street
  for (const a of s.data.areas) {
    if (a.kind !== "parking") continue;
    let cx = 0, cz = 0;
    for (const p of a.poly) (cx += p[0] / a.poly.length), (cz += p[1] / a.poly.length);
    if (cx < -200 || cx > 520 || cz < -1200 || cz > 460 || (cx > 180 && cz < -420 && cz > -700) || taken.some((t) => Math.hypot(t[0] - cx, t[1] - cz) < 60)) continue;
    const m = /Lot\s*([\w-]+)/i.exec(a.name ?? ""), e = nearPath(s.data, cx, cz, (p) => p.kind === "road" || p.kind === "major");
    if (!e || e.d > 90) continue;
    let best: XZ = [cx, cz], bd = Infinity;
    for (const p of a.poly) {
      const d = Math.hypot(p[0] - e.x, p[1] - e.z);
      if (d < bd) (bd = d), (best = p);
    }
    put(best[0], best[1], m ? `Lot ${m[1]}` : "Permit", "PERMIT ONLY");
  }
}

// ------------------------------------------------------------------------------------------------
// Gateways: the long bright blue panel on the limestone wall at Euclid and Adelbert, its twin by Crawford at Euclid and
// MLK, and the one at Cornell and Circle. (x, z) wall centre; `to` = the point it looks at.
const GATES: { x: number; z: number; to: XZ; w: number }[] = [
  { x: -49, z: -216, to: [-75, -235], w: 8.6 },
  { x: -168, z: -92, to: [-205, -105], w: 7.6 },
  { x: 392, z: -235, to: [420, -235], w: 5.2 },
];
function gateways(s: Site) {
  for (const gt of GATES) {
    const at = s.map.spot(gt.x, gt.z, gt.w < 6 ? gt.w * 0.5 + 0.9 : gt.w * 0.42, B_BUILD | B_ROAD | B_PATH | B_WATER, 26);
    if (!at) continue;
    const [x, z] = at, yaw = yawTo(gt.to[0] - x, gt.to[1] - z), y = s.terrain.at(x, z), W = gt.w, k = new Kit();
    const STONE = 0xd9d2c0, CAP = 0xe6e0d1;
    k.box(W + 1.2, 2.3, 0.55, 0, 0.75, 0.2, STONE);
    k.box(W + 1.35, 0.16, 0.7, 0, 1.95, 0.2, CAP);
    for (let i = 0; i < 3; i++) k.box(W + 1.21, 0.012, 0.56, 0, 0.35 + i * 0.45, 0.2, 0xb9b1a0); // course joints
    k.box(W, 1.25, 0.08, 0, 1.12, -0.12, 0x0536a0);
    // planting bed behind a low bowed stone kerb
    k.box(W + 1.2, 0.5, 2.0, 0, 0.0, -1.1, 0x3a2c22);
    const n = 9, half = W / 2 + 0.6;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * 2 - 1, r = Math.sqrt(Math.max(0.1, 1 - t * t));
      k.box((half * 2) / n + 0.14, 0.75, 0.36, t * half, 0.1, -2.0 - r * 0.6, STONE, -Math.atan((t * 0.6) / r / half));
    }
    for (let i = 0; i < 26; i++) k.sphere(0.2 + ((i * 7) % 5) * 0.03, (((i * 0.618) % 1) - 0.5) * (W + 0.6), 0.36, -0.6 - ((i * 0.377) % 1) * 1.2, [0x5c6f3a, 0x8a7a4a, 0x46562c, 0x9c8a5c][i % 4], 0, 1, 0.8, 1);
    const g = k.build();
    s.solid.put(g, x, y, z, yaw);
    g.dispose();
    const f = new Kit();
    for (let i = -1; i <= 1; i++) f.box(0.24, 0.1, 0.14, i * W * 0.3, 0.42, -1.75, 0x2b2d30, 0, -0.6);
    const fg = f.build();
    s.near.put(fg, x, y, z, yaw);
    fg.dispose();
    const b = s.boards.board("gate" + W, W, 1.25, (c, w, h) => {
      c.fillStyle = "#0536a0";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffffff";
      const tx = h * 0.45, room = w - tx - h * 0.4;
      let z1 = h * 0.34;
      c.font = `700 ${z1}px ${face("head")}`;
      z1 = Math.min(z1, (z1 * room) / c.measureText("CASE WESTERN RESERVE").width);
      c.font = `700 ${z1}px ${face("head")}`;
      c.fillText("CASE WESTERN RESERVE", tx, h * 0.48);
      c.font = `600 ${z1 * 0.66}px ${face("head")}`;
      let cx = tx;
      for (const ch of "UNIVERSITY") {
        c.fillText(ch, cx, h * 0.48 + z1 * 0.92);
        cx += c.measureText(ch).width + z1 * 0.3;
      }
    }, 110);
    s.boards.face(b, x, y, z, yaw, 0, 1.12, -0.165, -1);
    block(s, x, z, yaw, W / 2 + 0.6, 0.5, 2.1);
    bump(s, "gateways");
  }
}

export function buildSigns(s: Site, doors: (b: Building) => XZ | null) {
  gateways(s);
  for (const t of TOTEMS) totem(s, t);
  buildingSigns(s, doors);
  for (const c of CLUSTERS) {
    const at = s.map.spot(c.x, c.z, 0.9, M_LAWN, 20);
    if (!at) continue;
    const n = nearPath(s.data, at[0], at[1], (p) => p.kind !== "rail" && p.kind !== "steps");
    buildPanel(s, at[0], at[1], yawTo(n?.tx ?? 1, n?.tz ?? 0), c.head, c.sub, c.list, false);
  }
  blades(s);
  lots(s);
}
