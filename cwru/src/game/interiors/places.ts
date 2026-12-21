// Interiors for the buildings around campus that are not the university's: shops and restaurants, houses,
// garages and plant rooms. Picked by themeFor from the name and the OSM use (uses.ts).
import type { Builder, Dir } from "./kit";
import { student } from "./kit";

const pick = <T>(b: Builder, a: T[]) => a[Math.floor(b.r() * a.length)];

/** Upright shelving unit along x with rows of products (coloured boxes), both faces stocked. */
function gondola(b: Builder, x: number, z: number, len: number, h = 1.6) {
  b.box("metal", "#d6d8da", x, 0, z, len, h, 0.9);
  const cols = ["#c0392b", "#2e86c1", "#f1c40f", "#27ae60", "#e67e22", "#8e44ad", "#ecf0f1", "#34495e"];
  for (let y = 0.15; y < h - 0.2; y += 0.42)
    for (let t = -len / 2 + 0.15; t < len / 2 - 0.1; t += 0.24 + b.rc() * 0.12) {
      const c = cols[Math.floor(b.rc() * cols.length)], hh = 0.18 + b.rc() * 0.16;
      for (const s of [-1, 1]) b.m("plaster", c).box(x + t, y, z + s * 0.47, 0.18, hh, 0.06, 0, false);
    }
}

/** A storefront, café, restaurant, bar, bank, laundromat or barber: counter at the back, the trade in front. */
export function shop(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  const n = name.toLowerCase();
  const kind = /bank/.test(n) ? "bank" : /wash|laund/.test(n) ? "wash" : /barber|salon|hair/.test(n) ? "barber"
    : /pizza|pub|bar\b|club|tavern|jolly/.test(n) ? "bar" : /coffee|caf|bakery|presti/.test(n) ? "cafe"
    : /market|smoke|shop|store|orchid|gallery|uptown/.test(n) ? "retail" : "food";
  b.trueColor = true;
  const warm = kind === "bar" || kind === "food";
  b.base = warm ? 0.46 : 0.55;
  b.shell(kind === "food" || kind === "bar" ? "wood" : "tile", kind === "bar" ? "#6a4a30" : kind === "food" ? "#9a6a44" : "#d9d4c8", "plaster",
    pick(b, warm ? ["#e8d8bc", "#d9c4a0", "#c9b59a", "#efe4cc"] : ["#f2f0ea", "#e8ecef", "#f4efe6"]), "ceiling", "#ffffff");
  b.doors(0, 0, 0, 2, 2.3, "#2d3136");
  for (const [a0, a1] of [[x0 + 0.8, -1.6], [1.6, x1 - 0.8]]) if (a1 - a0 > 1.6) b.windows(a0, a1, 0, 0, 0.5, 2.1, 1.8, 2.2);
  if (kind === "food" || kind === "bar") {
    // a plaster ceiling with pendants over the tables, not office tiles
    b.rectH("plaster", "#f6f1e6", x0, 0, x1, d, H - 0.01, false);
    for (let z = 2.2; z < d - 2.5; z += 2.2) for (let x = x0 + 1.6; x < x1 - 1.4; x += 2.4) {
      b.cyl("metal", "#2a2a2a", x, H - 0.9, z, 0.008, 0.9, 0.008, 4, false);
      b.cyl("light", "#ffd9a0", x, H - 1.05, z, 0.12, 0.18, 0.22, 10, false);
      b.light(x, z, 3, 0.26, false, H - 1);
    }
  } else b.lightGrid(3, 4, warm ? 0.3 : 0.42);
  // the counter across the back, a menu or a sign over it
  const cz = d - 2.2, cw = Math.min(b.W - 2.4, 6);
  const cx = Math.max(x0 + cw / 2 + 0.6, Math.min(x1 - cw / 2 - 0.6, x1 > -x0 ? 1 : -1));
  if (kind !== "wash" && kind !== "barber") {
    b.box("wood", kind === "bank" ? "#e6e2da" : "#4a3626", cx, 0, cz, cw, 1.05, 0.7);
    b.m("marble", kind === "bar" ? "#2a2420" : "#efece4").box(cx, 1.05, cz, cw + 0.1, 0.05, 0.8);
    b.npc(cx, cz + 0.8, 1, kind === "bank" ? "Teller" : kind === "retail" ? "Clerk" : kind === "bar" ? "Bartender" : "Server", false, 0,
      kind === "bank" ? ["Next in line, please.", "The ATM is outside."] : kind === "retail" ? ["Let me know if you need help finding anything.", "Cash or card?"] : ["Table for one?", "Today's special is on the board.", "Kitchen closes at ten."]);
    b.panel(kind === "cafe" || kind === "food" ? 1 : 14, cx, 1.7, d - 0.02, Math.min(cw, 3.2), 1.1, 1, "#2a2420");
  }
  b.sign(name, "", "#ffffff", warm ? "#5a2a1a" : "#24335c", cx, H - 0.75, d - 0.04, Math.min(cw, 4), 1);
  // back wall: bottles, shelves, the espresso machine, the safe
  if (kind === "bar" || kind === "cafe" || kind === "food") {
    b.m("wood", "#3a2a1e").box(cx, 1.3, d - 0.2, cw, 0.03, 0.3);
    for (let t = -cw / 2 + 0.2; t < cw / 2 - 0.1; t += 0.14) b.m("glass", pick(b, ["#3d6b3a", "#7a4a20", "#c9c0a8", "#2a3a5a"])).box(cx + t, 1.33, d - 0.2, 0.07, 0.24 + b.rc() * 0.1, 0.07, 0, false);
    b.box("metal", "#b8bcc0", cx - cw / 2 + 0.6, 1.1, cz, 0.6, 0.42, 0.45);
    if (kind === "cafe") b.m("glass", "#dfeef2").box(cx + cw / 4, 1.1, cz, 1.4, 0.45, 0.55, 0, false);
  }
  const front = cz - 1.2;
  if (kind === "bar") for (let t = -cw / 2 + 0.4; t < cw / 2 - 0.2; t += 0.65) b.cyl("fabric", "#2a1a14", cx + t, 0, cz - 0.7, 0.2, 0.76, 0.2, 10);
  if (kind === "food" || kind === "cafe" || kind === "bar") {
    // tables in a grid, two-tops near the windows, booths along a side wall
    const top = kind === "cafe" ? "#e8e2d4" : "#f4f2ec";
    for (let z = 2.2; z < front - 0.6; z += 2.2)
      for (let x = x0 + 1.6; x < x1 - 1.4; x += 2.4) {
        if (Math.abs(x) < 1.6 && z < 3.4) continue;
        if (kind === "food") {
          b.table(x, z, 0.9, 0.9, 0.75, top, "plaster");
          b.m("fabric", "#f6f3ec").box(x, 0.71, z, 0.98, 0.02, 0.98, 0, false);
        } else b.rtable(x, z, 0.4, 0.75, top);
        b.chair(x - 0.62, z, 2, warm ? "#5a3a26" : "#2d3136");
        b.chair(x + 0.62, z, 3, warm ? "#5a3a26" : "#2d3136");
        if (b.r() < 0.3) b.npc(x - 0.62 + 0.36, z, 2, student(b), true, 0, ["Best place near campus.", "I come here after every exam."]);
      }
  } else if (kind === "retail") {
    for (let z = 2.4; z < front - 1; z += 2.1) {
      const l = Math.min(b.W - 3.2, 5);
      gondola(b, x0 + 1.6 + l / 2 > -0.2 ? (x0 + x1) / 2 : x0 + 1.6 + l / 2, z, l);
    }
  } else if (kind === "bank") {
    b.m("glass", "#e4eef2").box(cx, 1.1, cz - 0.3, cw, 0.9, 0.03, 0, false);
    for (const t of [-1.8, -0.6, 0.6, 1.8]) b.cyl("metal", "#c9a654", cx + t, 0, cz - 1.6, 0.05, 0.95, 0.05, 8);
    b.m("fabric", "#7a1e24").box(cx, 0.82, cz - 1.6, 3.6, 0.05, 0.05, 0, false);
    b.table(x0 + 1.6, 2.6, 1.4, 0.7, 0.75, "#5a4030", "wood");
    b.chair(x0 + 1.6, 3.3, 1, "#2d3136");
  } else if (kind === "wash") {
    for (let x = x0 + 0.8; x < x1 - 0.6; x += 0.75) {
      b.box("metal", "#f0f0ee", x, 0, d - 0.5, 0.7, 0.95, 0.7);
      b.box("metal", "#f0f0ee", x, 0.95, d - 0.5, 0.7, 0.85, 0.7);
      for (const y of [0.5, 1.4]) b.m("glass", "#3a4048").box(x, y - 0.18, d - 0.86, 0.42, 0.36, 0.02, 0, false);
    }
    b.table((x0 + x1) / 2, d / 2, Math.min(3, b.W - 3), 0.8, 0.9, "#d8d4cc", "plaster");
    for (let x = x0 + 1; x < x0 + 4; x += 0.6) b.chair(x, 1.2, 0, "#2e5a8a");
  } else {
    // barber: chairs facing a mirror wall
    b.rectV("glass", "#cfdde4", d / 2, 0.9, x1 - 0.02, d - 3, 1.3, 3);
    for (let z = 2.4; z < d - 1.5; z += 1.8) {
      b.cyl("metal", "#c9ccd0", x1 - 1.4, 0, z, 0.28, 0.12, 0.28, 12);
      b.box("fabric", "#1d1d1f", x1 - 1.4, 0.12, z, 0.62, 0.52, 0.6);
      b.m("fabric", "#1d1d1f").box(x1 - 1.1, 0.64, z, 0.12, 0.62, 0.58);
      b.m("marble", "#e8e4da").box(x1 - 0.3, 0.85, z, 0.5, 0.05, 0.9);
    }
    b.box("fabric", "#2e5a8a", x0 + 0.6, 0, d / 2, 0.6, 0.45, Math.min(4, d - 3));
    b.npc(x1 - 1.9, 3.2, 2, "Barber", false, 0, ["Just a trim?", "Take a seat, five minutes."]);
  }
  b.plant(x0 + 0.6, 0.6);
  b.bins(x1 - 0.8, 0.45, 0, 0);
  b.about(`${name}: one of the shops and restaurants around campus. Inside is a guess from the kind of place it is.`, 2.6);
}

/** A house or small flat: living room and dining at the front, kitchen at the back, a stair going up. */
export function home(b: Builder, name: string) {
  const { x0, x1, d, H } = b;
  b.trueColor = true;
  b.base = 0.5;
  b.shell("wood", pick(b, ["#a87a50", "#8f6440", "#b98d5e", "#7a5434"]), "plaster", pick(b, ["#efe6d2", "#e4e6dc", "#f2e9dc", "#dfe4e6", "#ebe0cc"]), "plaster", "#fbfaf6");
  b.doors(0, 0, 0, 1.1, 2.1, "#f4f1ea", "#5a4a3a");
  const zk = Math.max(4.4, d - 4); // kitchen wall: the kitchen is 4 m deep, a room and not a corridor
  b.partX(zk, x0, x1, [[(x0 + x1) / 2 + 1, 2.2]], "#f1ece2", "plaster", H);
  // the stair to the bedrooms, against the right wall, and closed at the top
  const sx = x0 + 0.55;
  for (let i = 0; i < 13; i++) b.box("wood", "#8a5e38", sx, 0, 1.4 + i * 0.26, 0.95, (i + 1) * 0.2, 0.26);
  // painted stringer, a handrail on spindles, the newel post at the bottom
  b.beam("wood", "#f4f1ea", [sx + 0.5, 0.1, 1.27], [sx + 0.5, 2.7, 1.27 + 13 * 0.26], 0.06, 0.28);
  b.beam("wood", "#6a4628", [sx + 0.5, 1.05, 1.3], [sx + 0.5, 3.6, 1.3 + 13 * 0.26], 0.07, 0.07);
  for (let i = 0; i < 13; i += 1) b.m("wood", "#f4f1ea").box(sx + 0.5, (i + 1) * 0.2, 1.4 + i * 0.26, 0.03, 0.9, 0.03, 0, false);
  b.box("wood", "#6a4628", sx + 0.5, 0, 1.25, 0.12, 1.15, 0.12);
  b.offLimits(sx, 3.1, 1.3, 1.2);
  // living room: sofa facing a TV on the left wall, armchair, rug, lamp, coffee table
  const lz = Math.min(zk - 2.2, 3.4);
  b.rectH("carpet", pick(b, ["#7a5a4a", "#5a6a7a", "#8a7a5a", "#6a4a4a"]), x1 - 4.2, lz - 1.3, x1 - 0.6, lz + 1.3, 0.008);
  b.sofa(x1 - 3.6, lz, 2.2, 2, pick(b, ["#5a6a5a", "#6a5040", "#3e4a5e", "#8a8070"]));
  b.box("wood", "#4a3424", x1 - 0.3, 0, lz, 0.45, 0.5, 1.6);
  b.panel(3, lz, 0.75, x1 - 0.55, 1.2, 0.7, 3, "#111");
  b.table(x1 - 2.2, lz, 0.6, 1.0, 0.42, "#6a4a30", "wood");
  b.easy(x1 - 2.2, lz + 1.6, 1, "#9a6a4a");
  b.floorLamp(x1 - 3.6, lz + 1.4);
  b.panel(4 + Math.floor(b.rc() * 8), x1 - 2.5, 1.5, zk - 0.12, 1.1, 0.8, 1, "#5a4030");
  // dining table under a pendant
  const dx = Math.min(-0.8, x1 - 5.6), dz = Math.min(zk - 1.6, 3.6);
  if (dx - 1 > sx + 0.8) {
    b.table(dx, dz, 1.5, 0.9, 0.76, "#7a5434", "wood");
    for (const [ox, oz, f] of [[-0.45, -0.7, 0], [0.45, -0.7, 0], [-0.45, 0.7, 1], [0.45, 0.7, 1]] as [number, number, Dir][]) b.chair(dx + ox, dz + oz, f, "#6a4a30");
    b.cyl("light", "#fbe9c6", dx, H - 0.75, dz, 0.18, 0.22, 0.08, 12, false);
    b.lights.push({ x: dx, z: dz, y: H - 0.8, r: 2.6, k: 0.2 });
  }
  // kitchen along the back wall
  const kx0 = x0 + 1.6, kx1 = x1 - 0.4;
  b.box("wood", "#e8e2d4", (kx0 + kx1) / 2, 0, d - 0.32, kx1 - kx0, 0.88, 0.62);
  b.m("marble", pick(b, ["#3a3a3a", "#e8e4dc", "#8a8478"])).box((kx0 + kx1) / 2, 0.88, d - 0.33, kx1 - kx0 + 0.04, 0.04, 0.66);
  b.rectV("tile", "#f2f2ee", (kx0 + kx1) / 2, 0.92, d - 0.02, kx1 - kx0, 0.55, 1);
  b.m("wood", "#e8e2d4").box((kx0 + kx1) / 2, 1.48, d - 0.18, kx1 - kx0, 0.72, 0.34);
  b.box("metal", "#d8dadc", x0 + 0.75, 0, d - 0.4, 0.8, 1.8, 0.75); // fridge
  b.m("metal", "#2a2c2e").box(kx1 - 0.6, 0.92, d - 0.33, 0.6, 0.02, 0.55); // hob
  b.m("metal", "#b8bcc0").box((kx0 + kx1) / 2, 0.86, d - 0.33, 0.6, 0.05, 0.4); // sink
  if (zk + 1.6 < d - 0.8) b.table((x0 + x1) / 2 + 1, (zk + d - 0.7) / 2, 1.0, 0.6, 0.9, "#c9b08a", "wood");
  b.light((x0 + x1) / 2, (zk + d) / 2, 3.2, 0.25, true, H);
  b.light(x1 - 2.4, lz, 3.4, 0.2, false, H);
  b.lights.push({ x: 0, z: 1, y: 2.2, r: 2.2, k: 0.15 });
  b.rectH("carpet", "#4a3a30", -0.8, 0.1, 0.8, 1.3, 0.01); // the mat
  b.cyl("plaster", "#5a6066", 1.0, 0, 0.5, 0.15, 0.5, 0.15, 10); // umbrella stand
  b.plant(x1 - 0.5, 0.6, 0.9);
  b.windows(1, zk - 0.6, x1, 3, 0.9, 1.4, 1.1, 2.2);
  b.npc(x1 - 3.6 + 0.4, lz, 2, "Neighbor", true, 0, ["Oh, hi. Are you one of the students from up the street?", "Mind the stairs, they creak.", "Rent near campus, don't get me started."]);
  b.about(`${name}: a house near campus. The rooms are a typical Cleveland double or single, not this one's real plan.`, 2.0);
}

/** A detached garage or shed, or a plant room for the bigger service buildings. */
export function garage(b: Builder, name: string, plant: boolean) {
  const { x0, x1, d, H } = b;
  b.trueColor = true;
  b.base = 0.42;
  b.shell("concrete", "#a9a8a2", plant ? "plaster" : "concrete", plant ? "#d8dcd8" : "#b9b6ae", "concrete", "#c8c6c0");
  b.doors(0, 0, 0, 1.2, 2.1, "#5a6066", "#3a3d40");
  for (let x = x0 + 1.5; x < x1; x += 3) b.light(x, d / 2, 4, 0.36, true, H);
  if (plant) {
    // pipes along the walls, two tanks, a pump, a panel, yellow floor lines
    for (const [y, col] of [[2.3, "#2e6aa8"], [2.55, "#2e8a4a"], [2.8, "#b8bcc0"]] as [number, string][]) {
      b.beam("metal", col, [x0 + 0.3, y, d - 0.35], [x1 - 0.3, y, d - 0.35], 0.16);
      b.beam("metal", col, [x1 - 0.35, y, 0.6], [x1 - 0.35, y, d - 0.3], 0.16);
    }
    for (const [x, z] of [[x0 + 1.6, d - 1.8], [x0 + 3.6, d - 1.8]]) if (x < x1 - 1.4) b.cyl("metal", "#9aa0a6", x, 0, z, 0.8, 2.4, 0.8, 16);
    b.box("metal", "#3a6aa0", x1 - 1.6, 0, d / 2, 1.0, 0.8, 0.7);
    b.box("metal", "#8a9096", x0 + 0.25, 0.4, d / 2, 0.3, 1.6, 1.2);
    b.rectH("stripe", "#e8c020", x0 + 0.2, 1.0, x1 - 0.2, 1.12, 0.006);
    b.sign("Authorized personnel only", "", "#ffffff", "#9a1e1e", 0, 2.4, d - 0.06, 2.6, 1);
  } else {
    // a car, a workbench under a pegboard, shelves of boxes, a mower, a bike
    const cx = x1 - 2.2 > x0 + 3 ? x1 - 2.4 : (x0 + x1) / 2;
    const col = pick(b, ["#7a1e24", "#2a3a5a", "#c8c8c4", "#1e1e20", "#5a6a5a"]);
    b.box("metal", col, cx, 0.3, d / 2 + 0.6, 1.8, 0.7, 4.4);
    b.box("glass", "#3a4650", cx, 1.0, d / 2 + 0.4, 1.6, 0.55, 2.2);
    b.m("metal", col).box(cx, 1.55, d / 2 + 0.4, 1.6, 0.04, 2.0);
    for (const [ox, oz] of [[-0.85, -1.4], [0.85, -1.4], [-0.85, 1.4], [0.85, 1.4]]) b.cyl("furn", "#141414", cx + ox, 0, d / 2 + 0.6 + oz, 0.32, 0.6, 0.32, 12, false);
    b.box("wood", "#8a6a48", x0 + 0.5, 0, d / 2, 0.7, 0.9, Math.min(2.4, d - 2));
    b.panel(13, d / 2, 1.2, x0 + 0.02, Math.min(2.2, d - 2), 1.0, 2, "#5a4a3a");
    for (let y = 0.1; y < 2; y += 0.6) b.m("metal", "#7a7e84").box(x0 + 0.3, y, d - 0.35, 0.5, 0.03, 1.6);
    for (let y = 0.13; y < 2; y += 0.6) for (let t = 0; t < 3; t++) b.m("plaster", pick(b, ["#b08a5a", "#9a7a50", "#3a6a9a", "#c8b088"])).box(x0 + 0.3, y, d - 0.85 + t * 0.5, 0.4, 0.3 + b.rc() * 0.2, 0.42, 0, false);
    b.box("metal", "#2e7a3a", x0 + 1.2, 0, 1.2, 0.55, 0.45, 0.9);
  }
  b.bins(x0 + 0.9, 0.45, 0, 0);
  b.about(`${name || "A garage"}: nothing much to see. Most of the small buildings round campus are garages and sheds.`, 1.8);
}
