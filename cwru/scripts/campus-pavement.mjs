// Pavement that fits: real widths, and no street, walk or drive drawn through a wall.
//   1. fitWidths(): curb-to-curb width and sideways offset of every street, drive and walk, measured on the Cuyahoga
//      County 2017 land cover (0.3 m, from LiDAR + ortho + county planimetric curb lines; placement-ref.mjs). Results are
//      kept in campus-pavement.json, so the build needs no download. Re-measure: MEASURE=1 node scripts/build-campus.mjs
//   2. fitPavement(): priority rules, applied in this order at build time
//        a. a surveyed building always stays; pavement gives way to it (cut at the wall, or narrowed and slid off it)
//        b. the carriageway beats the sidewalk: a walk running along a street is moved outside the curb
//        c. a walk that crosses a street stops at the curb; only OSM crossings are drawn on the asphalt
//      Let through: bridges, tunnels and building passages, covered walks, skywalks, parts of buildings above 2.5 m.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const FILE = join(HERE, "campus-pavement.json"), SOLIDS = join(HERE, "campus-solids.json");
const WALL = 0.4; // m between a wall and the paving beside it: room for the base course, downspouts and door frames
const CURB = 0.33; // m: the drawn curb strip outside the asphalt
const r1 = (v) => Math.round(v * 10) / 10;
const isStreet = (p) => p.kind === "major" || p.kind === "road";
const isWalk = (p) => p.kind === "footway" || p.kind === "cycleway";
const bridge = (p) => !!(p._f & (4 | 64));
const through = (p) => bridge(p) || !!(p._f & 32);

function* walkLine(pts, step) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    const n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) yield [ax + ((bx - ax) * (k + 0.5)) / n, az + ((bz - az) * (k + 0.5)) / n, (bx - ax) / L, (bz - az) / L, i];
  }
}
function segGrid(cell = 16) {
  const m = new Map();
  return {
    add(s, pad) {
      for (let i = Math.floor((Math.min(s.ax, s.bx) - pad) / cell); i <= Math.floor((Math.max(s.ax, s.bx) + pad) / cell); i++)
        for (let j = Math.floor((Math.min(s.az, s.bz) - pad) / cell); j <= Math.floor((Math.max(s.az, s.bz) + pad) / cell); j++) {
          const k = i * 8192 + j, l = m.get(k);
          l ? l.push(s) : m.set(k, [s]);
        }
    },
    near: (x, z) => m.get(Math.floor(x / cell) * 8192 + Math.floor(z / cell)) || [],
  };
}
const dSeg = (x, z, s) => {
  const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L)) : 0;
  return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
};
const pct = (a, q) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];

// ---------------------------------------------------------------------------------------------
export async function fitWidths(paths, { ll }) {
  let M = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : null;
  if (!M || process.env.MEASURE) M = await measure(paths, ll);
  let n = 0, sum = 0, worst = [];
  for (const p of paths) {
    const m = M[p._k];
    if (!m || bridge(p)) continue;
    const was = p.width;
    p.width = m[0];
    n++;
    sum += Math.abs(m[0] - was);
    if (isStreet(p) && p.name) worst.push([Math.abs(m[0] - was), `${p.name} ${was} -> ${m[0]}`]);
    if (isStreet(p) && Math.abs(m[1]) > 0.3) p._off = m[1];
  }
  // slide street centre lines onto the middle of the real carriageway; ways meeting at a node move together
  const key = (q) => q[0].toFixed(2) + "," + q[1].toFixed(2), node = new Map();
  for (const p of paths) if (isStreet(p) && !bridge(p)) {
    const N = p.pts.length;
    p._n = p.pts.map((_, i) => {
      const a = p.pts[Math.max(0, i - 1)], c = p.pts[Math.min(N - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      return [-(c[1] - a[1]) / l, (c[0] - a[0]) / l];
    });
    for (const i of [0, N - 1]) {
      const k = key(p.pts[i]), v = node.get(k) || [0, 0, 0], o = p._off || 0;
      node.set(k, [v[0] + p._n[i][0] * o * p.width, v[1] + p._n[i][1] * o * p.width, v[2] + p.width]);
    }
  }
  // a point in the middle of a street (a T or X junction, or a street end that meets it there) moves with that street,
  // averaged where two streets cross, so side streets and crossings keep their shared node
  const thru = new Map();
  for (const p of paths) if (p._n) for (let i = 1; i < p.pts.length - 1; i++) {
    const k = key(p.pts[i]), v = thru.get(k) || [0, 0, 0], o = p._off || 0;
    thru.set(k, [v[0] + p._n[i][0] * o, v[1] + p._n[i][1] * o, v[2] + 1]);
  }
  const moved = new Map(), fitted = new Set(); // old street node -> new place, for the drives not measured that end on it (walks keep their place)
  for (const p of paths) if (p._n) {
    fitted.add(p);
    const N = p.pts.length, o = p._off || 0, old = p.pts;
    p.pts = old.map((q, i) => {
      const t = thru.get(key(q)), v = node.get(key(q));
      const r = t ? [q[0] + t[0] / t[2], q[1] + t[1] / t[2]] : [q[0] + v[0] / v[2], q[1] + v[1] / v[2]];
      moved.set(key(q), r);
      return r;
    });
    // an end that went with the street it meets bends in over its last 8 m; the rest keeps its own fitted line
    for (const e of [N - 1, 0]) {
      const i = e ? N - 2 : 1, q = old[e], own = [q[0] + p._n[e][0] * o, q[1] + p._n[e][1] * o];
      if (!thru.has(key(q)) || Math.hypot(p.pts[e][0] - own[0], p.pts[e][1] - own[1]) < 0.1) continue;
      const L = Math.hypot(old[i][0] - q[0], old[i][1] - q[1]), d = Math.min(8, L / 3);
      if (d < 2) continue;
      const nx = -(old[i][1] - q[1]) / L, nz = (old[i][0] - q[0]) / L, sg = e ? -1 : 1, m = [q[0] + ((old[i][0] - q[0]) * d) / L + nx * o * sg, q[1] + ((old[i][1] - q[1]) * d) / L + nz * o * sg];
      p.pts.splice(e ? N - 1 : 1, 0, m);
    }
    delete p._n;
    delete p._off;
  }
  for (const p of paths) if (p.kind === "service" && !bridge(p) && !fitted.has(p)) p.pts = p.pts.map((q) => moved.get(key(q)) || q);
  worst.sort((a, b) => b[0] - a[0]);
  return [`pavement widths: ${n} of ${paths.length} ways measured on the land cover, mean change ${(sum / n).toFixed(2)} m; largest ${worst.slice(0, 6).map((w) => w[1]).join(", ")}`];
}

async function measure(paths, ll) {
  const { readLandcover, LC } = await import("./placement-ref.mjs");
  const lc = await readLandcover();
  const cls = (x, z) => lc.at(...ll(x, z));
  const road = new Set([LC.road, LC.treeRoad]);
  const any = new Set([...road, LC.paved, LC.treePaved]);
  const G = segGrid(), nodes = new Map();
  for (const p of paths) if (isStreet(p) || p.kind === "service") for (let i = 1; i < p.pts.length; i++) G.add({ ax: p.pts[i - 1][0], az: p.pts[i - 1][1], bx: p.pts[i][0], bz: p.pts[i][1], p }, 26);
  for (const p of paths) if (isStreet(p)) for (const q of p.pts) { const k = q[0] + "," + q[1]; (nodes.get(k) || nodes.set(k, new Set()).get(k)).add(p); }
  const junction = [];
  for (const [k, s] of nodes) if (s.size > 2 || (s.size === 2 && new Set([...s].map((p) => p.name)).size > 1)) junction.push(k.split(",").map(Number));
  const out = {};
  for (const p of paths) {
    if (bridge(p) || !p._k || p.kind === "rail" || p.kind === "steps" || p._f & 2) continue;
    const st = isStreet(p), walk = isWalk(p), set = st ? road : walk ? new Set([LC.paved, LC.treePaved]) : any;
    const max = st ? 16 : walk ? 3 : 6, L = [], R = [];
    for (const [x, z, tx, tz] of walkLine(p.pts, st ? 2.5 : 1.5)) {
      if ((st || p.kind === "service") && junction.some(([jx, jz]) => Math.abs(jx - x) < 16 && Math.abs(jz - z) < 16)) continue;
      if (p.kind === "service" && G.near(x, z).some((s) => s.p !== p && dSeg(x, z, s) < s.p.width / 2 + 4)) continue;
      const side = (sg) => {
        let last = 0, miss = 0;
        for (let o = 0.15; o < max; o += 0.3) {
          const qx = x - tz * o * sg, qz = z + tx * o * sg;
          if (st) {
            let own = Infinity, oth = Infinity;
            for (const s of G.near(qx, qz)) if (s.p === p) own = Math.min(own, dSeg(qx, qz, s)); else if (isStreet(s.p) && dSeg(x, z, s) > 3) oth = Math.min(oth, dSeg(qx, qz, s));
            if (oth < own) return o; // past the middle between two carriageways
          }
          if (set.has(cls(qx, qz))) { last = o + 0.15; miss = 0; }
          else if ((miss += 0.3) > (st ? 1.3 : 0.5)) return last;
        }
        return NaN; // no edge: open pavement
      };
      const r = side(1), l = side(-1);
      if (Number.isFinite(r) && Number.isFinite(l) && r + l > 0.6) { R.push(r); L.push(l); }
    }
    const need = st ? 4 : 5;
    if (L.length < need) continue;
    const w = L.map((v, i) => v + R[i]), med = pct(w, 0.5), spread = pct(w, 0.75) - pct(w, 0.25), off = pct(R.map((v, i) => (v - L[i]) / 2), 0.5);
    const d = p.width;
    if (st ? med > Math.max(4, d * 0.55) && med < Math.min(26, d * 1.7) && spread < 3 : walk ? med >= 1.2 && med <= 4.8 && spread < 0.9 : med >= 2.8 && med <= 8.5 && spread < 1.6 && p._t.service !== "parking_aisle") out[p._k] = [r1(med), r1(Math.max(-3, Math.min(3, off)))];
  }
  writeFileSync(FILE, "{\n" + Object.keys(out).sort().map((k) => JSON.stringify(k) + ":" + JSON.stringify(out[k])).join(",\n") + "\n}\n");
  return out;
}

// ---------------------------------------------------------------------------------------------
/** After fitPavement: the same side clearance for one path (a bridge that turned out to lie on the ground). */
export let trimSides = () => {};
/** Mutates `paths` (moves points, splits, adds p.w = [left, right] half-widths per point). Returns log lines. */
export function fitPavement(paths, buildings, { pip, bbox, areas = [] }) {
  const hard = areas.filter((a) => a.kind === "plaza" || a.kind === "parking");
  const open = (x, z) => hard.some((a) => pip(x, z, a.poly) && !(a.holes || []).some((h) => pip(x, z, h)));
  // walls a person would bump into: whole footprints, and not the parts held up in the air
  // (the Cedar rapid station is a canopy over the platform, campus-ground.mjs: Cedar Road's sidewalks pass below)
  const solids = buildings.filter((b) => !(b.minHeight >= 2.5) && !/Rapid Station/.test(b.name || ""));
  const inside = (b, x, z) => pip(x, z, b.poly) && !(b.holes || []).some((h) => pip(x, z, h));
  const W = segGrid(), B = new Map();
  for (const b of solids) {
    for (const ring of [b.poly, ...(b.holes || [])]) ring.forEach((q, i) => { const c = ring[(i + 1) % ring.length]; W.add({ ax: q[0], az: q[1], bx: c[0], bz: c[1], b }, 14); });
    const [x0, z0, x1, z1] = bbox(b.poly);
    for (let i = Math.floor(x0 / 16); i <= Math.floor(x1 / 16); i++) for (let j = Math.floor(z0 / 16); j <= Math.floor(z1 / 16); j++) { const k = i * 8192 + j; (B.get(k) || B.set(k, []).get(k)).push(b); }
  }
  const inBld = (x, z) => (B.get(Math.floor(x / 16) * 8192 + Math.floor(z / 16)) || []).find((b) => inside(b, x, z));
  // terraces and porches of hand-built models that stand outside the footprint (placement-test.mjs --learn)
  const add = existsSync(SOLIDS) ? JSON.parse(readFileSync(SOLIDS, "utf8")).map((s) => s.poly) : [];
  const inAdd = (x, z) => add.some((p) => Math.abs(x - p[0][0]) < 60 && Math.abs(z - p[0][1]) < 60 && pip(x, z, p));
  for (const ring of add) ring.forEach((q, i) => { const c = ring[(i + 1) % ring.length]; W.add({ ax: q[0], az: q[1], bx: c[0], bz: c[1] }, 14); });
  const St = segGrid();
  for (const p of paths) if (isStreet(p) && !bridge(p)) for (let i = 1; i < p.pts.length; i++) St.add({ ax: p.pts[i - 1][0], az: p.pts[i - 1][1], bx: p.pts[i][0], bz: p.pts[i][1], hw: p.width / 2 }, 14);
  const inStreet = (x, z, m = 0) => St.near(x, z).some((s) => dSeg(x, z, s) < s.hw + m);
  // flights of stairs: no walk is drawn over the treads (it may reach the first 0.5 m at either end)
  const Fl = segGrid(8);
  for (const p of paths) if (p.kind === "steps") {
    const L = p.pts.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p.pts[i - 1][0], q[1] - p.pts[i - 1][1]) : 0), 0);
    let s = 0;
    for (let i = 1; i < p.pts.length; i++) { const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], l = Math.hypot(bx - ax, bz - az); Fl.add({ ax, az, bx, bz, hw: p.width / 2, s, l, L }, 3); s += l; }
  }
  const onFlight = (x, z) => Fl.near(x, z).some((f) => {
    const dx = f.bx - f.ax, dz = f.bz - f.az, t = f.l ? ((x - f.ax) * dx + (z - f.az) * dz) / f.l / f.l : 0;
    if (t < 0 || t > 1) return false;
    const s = f.s + t * f.l;
    return s > 0.5 && s < f.L - 0.5 && Math.abs(-(x - f.ax) * dz + (z - f.az) * dx) / f.l < f.hw - 0.1;
  });
  const stat = { cutStairs: 0, cutWall: 0, cutCurb: 0, slid: 0, narrowed: 0, moved: 0, walls: 0 };

  // --- b: walks along a street go outside its curb
  for (const p of paths) {
    if (!isWalk(p) || p._f & 2 || through(p)) continue;
    const hw = p.width / 2;
    let any = false;
    const near = [...walkLine(p.pts, 3)].some(([x, z]) => inStreet(x, z, CURB + hw));
    if (!near) continue;
    const pts = dense(p.pts, 3);
    const moved = pts.map(([x, z], i) => {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, tx = (c[0] - a[0]) / l, tz = (c[1] - a[1]) / l;
      let best = 0, mx = 0, mz = 0;
      for (const s of St.near(x, z)) {
        const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz) || 1, t = ((x - s.ax) * dx + (z - s.az) * dz) / L / L;
        if (t < 0 || t > 1 || Math.abs((dx * tx + dz * tz) / L) < 0.9) continue;
        const nx = -dz / L, nz = dx / L, d = (x - s.ax) * nx + (z - s.az) * nz, need = s.hw + CURB + hw - Math.abs(d);
        if (need > best && need < 3) { best = need; mx = nx * Math.sign(d) * need; mz = nz * Math.sign(d) * need; }
      }
      if (best > 0.15 && !inBld(x + mx, z + mz)) { any = true; return [x + mx, z + mz]; }
      return [x, z];
    });
    if (any) { p.pts = thin(moved); stat.moved++; }
  }

  // --- a, c: cut at walls and curbs
  const out = [];
  for (const p of paths) {
    if (p.kind === "rail" || through(p)) { out.push(p); continue; }
    const street = isStreet(p), cross = isWalk(p) && !!(p._f & 2), walk = isWalk(p) && !cross;
    const pts = dense(p.pts, 0.5);
    // class of each point: 0 gone (inside a wall, or a walk on the street), 1 drawn, 2 crossing on the street
    let hit = false;
    const cl = pts.map(([x, z]) => {
      if (!street && p.kind !== "steps" && (inBld(x, z) || (walk && (inAdd(x, z) || onFlight(x, z))))) { hit = true; return 0; }
      if (walk && inStreet(x, z, 0.1)) { hit = true; return 3; }
      if (cross) { if (inStreet(x, z, 0.1)) return 2; hit = true; }
      return 1;
    });
    if (!hit) { out.push(p); continue; }
    if (cross && !cl.includes(2) && !cl.includes(0)) { out.push(p); continue; } // a crossing of a drive: leave it
    // a walk that only brushes the street (under 1.2 m of it) is not cut
    for (let i = 0; i < cl.length; ) {
      let j = i;
      while (j < cl.length && cl[j] === cl[i]) j++;
      if (cl[i] === 3) { const L = (j - i) * 0.5; for (let k = i; k < j; k++) cl[k] = L < 1.2 ? 1 : 0; if (L >= 1.2) stat.cutCurb++; }
      else if (cl[i] === 0) stat.cutWall++;
      i = j;
    }
    for (let i = 0; i < pts.length; ) {
      let j = i;
      while (j + 1 < pts.length && cl[j + 1] === cl[i]) j++;
      if (cl[i] && (j > i || cl[i] === 2)) {
        // crossings and their approaches share a point, so no hole opens between them
        const a = cross && cl[i] === 1 && cl[i - 1] === 2 ? i - 1 : i, b = cross && cl[i] === 1 && cl[j + 1] === 2 ? j + 1 : j;
        const piece = thin(pts.slice(a, b + 1));
        let len = 0;
        for (let k = 1; k < piece.length; k++) len += Math.hypot(piece[k][0] - piece[k - 1][0], piece[k][1] - piece[k - 1][1]);
        if (piece.length > 1 && len > 0.6) out.push({ ...p, pts: piece, width: cross && cl[i] === 1 ? Math.min(p.width, 2.4) : p.width, _f: cross && cl[i] === 1 ? p._f & ~2 : p._f });
      }
      i = j + 1;
    }
  }
  paths.length = 0;
  paths.push(...out);

  // --- a: side clearance to walls, point by point
  const sideRoom = (p) => {
    if (p.kind === "rail" || bridge(p) || through(p)) return;
    const hw = p.width / 2;
    let close = false;
    for (const [x, z] of walkLine(p.pts, 1.5)) if (W.near(x, z).some((s) => dSeg(x, z, s) < hw + 0.9)) { close = true; break; }
    if (!close) return;
    const loop = p.pts.length > 3 && p.pts[0][0] === p.pts.at(-1)[0] && p.pts[0][1] === p.pts.at(-1)[1];
    const pts = dense(p.pts, 1);
    const w = [];
    let touched = false;
    pts.forEach(([x, z], i) => {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, tx = (c[0] - a[0]) / l, tz = (c[1] - a[1]) / l;
      const s0 = i === 0 && !loop ? -0.05 : -0.75, s1 = i === pts.length - 1 && !loop ? 0.05 : 0.75;
      let lf = Infinity, rt = Infinity; // free room on the left (-n) and right (+n), n = (-tz, tx)
      for (const s of W.near(x, z)) {
        let u0 = (s.ax - x) * tx + (s.az - z) * tz, v0 = -(s.ax - x) * tz + (s.az - z) * tx, u1 = (s.bx - x) * tx + (s.bz - z) * tz, v1 = -(s.bx - x) * tz + (s.bz - z) * tx;
        if (Math.max(u0, u1) < s0 || Math.min(u0, u1) > s1) continue;
        const cut = (u) => v0 + ((v1 - v0) * (u - u0)) / (u1 - u0 || 1e-9);
        const va = u0 < s0 ? cut(s0) : u0 > s1 ? cut(s1) : v0, vb = u1 < s0 ? cut(s0) : u1 > s1 ? cut(s1) : v1;
        const m = (va + vb) / 2;
        if (m >= 0) rt = Math.min(rt, Math.max(0, Math.min(va, vb)));
        else lf = Math.min(lf, Math.max(0, -Math.max(va, vb)));
      }
      let L = Math.min(hw, lf - WALL), R = Math.min(hw, rt - WALL);
      if (L < hw - 0.02 || R < hw - 0.02) {
        touched = true;
        const back = (x - a[0]) * (c[0] - x) + (z - a[1]) * (c[1] - z) < 0; // a hairpin has no free side
        if (isWalk(p) && !back) { // keep its width by sliding to the free side, as far as the curb
          const side = (sg, have, room) => { let o = have; while (o < room && o < hw * 2 && L + R < hw * 2 - 1e-6 && !inStreet(x - tz * sg * (o + 0.1), z + tx * sg * (o + 0.1), CURB)) { o += 0.1; if (sg > 0) R = o; else L = o; } };
          if (L < R) side(1, R, rt - WALL); else side(-1, L, lf - WALL);
          if (L + R > hw * 2 - 0.15) stat.slid++; else stat.narrowed++;
        } else stat.narrowed++;
      }
      // a wall that cuts across at an angle: whatever is inside it is not paved
      for (const sg of [-1, 1]) for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) if (u >= s0 && u <= s1) for (let o = 0.1, m = sg > 0 ? R : L; o < m + 0.05; o += 0.1)
        if (!inBld(x + tx * u, z + tz * u) && inBld(x + tx * u - tz * sg * o, z + tz * u + tx * sg * o)) { if (sg > 0) R = Math.min(R, o - 0.1); else L = Math.min(L, o - 0.1); touched = true; break; }
      w.push(Math.floor(Math.max(0, L) * 10 + 1e-6) / 10, Math.floor(Math.max(0, R) * 10 + 1e-6) / 10);
    });
    if (touched) {
      const keep = thinW(pts, w, hw);
      p.pts = keep.pts;
      p.w = keep.w;
      stat.walls++;
    }
  };
  paths.forEach(sideRoom);
  trimSides = sideRoom;
  // --- stairs: a paved link from each end to the walk it belongs to, where trimming or the map left a gap
  const links = [];
  let lone = [];
  {
    const R = segGrid(8);
    for (const p of paths) if (p.kind !== "rail" && !bridge(p)) for (let i = 1; i < p.pts.length; i++) R.add({ ax: p.pts[i - 1][0], az: p.pts[i - 1][1], bx: p.pts[i][0], bz: p.pts[i][1], p, hw: p.w ? Math.min(p.w[i * 2 - 2], p.w[i * 2 - 1], p.w[i * 2], p.w[i * 2 + 1]) : p.width / 2 }, 8);
    for (const p of paths) if (p.kind === "steps") for (const top of [0, 1]) {
      const e = top ? p.pts.at(-1) : p.pts[0], b = top ? p.pts.at(-2) : p.pts[1], l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, ux = (e[0] - b[0]) / l, uz = (e[1] - b[1]) / l;
      const x = e[0] + ux * 0.5, z = e[1] + uz * 0.5;
      if (R.near(x, z).some((s) => s.p !== p && dSeg(x, z, s) < s.hw) || open(x, z) || inBld(e[0] + ux, e[1] + uz) || inBld(e[0], e[1]) || inAdd(x, z)) continue;
      let best = null, bd = 7.5;
      for (const s of R.near(x, z)) {
        if (s.p === p) continue;
        const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1))), q = [s.ax + dx * t, s.az + dz * t], d = Math.hypot(q[0] - x, q[1] - z) - s.hw;
        const back = (q[0] - e[0]) * ux + (q[1] - e[1]) * uz < -0.3 && Math.abs(-(q[0] - e[0]) * uz + (q[1] - e[1]) * ux) < p.width / 2 + 0.6; // never back under the flight
        if (d < bd && !back) (bd = d), (best = q);
      }
      if (best && !inBld((best[0] + e[0]) / 2, (best[1] + e[1]) / 2)) links.push({ pts: [[e[0], e[1]], best], width: Math.max(1.5, p.width), kind: "footway", _f: 0, _t: {} });
      else lone.push(e.map(Math.round).join(","));
    }
    links.forEach(sideRoom);
    paths.push(...links);
  }

  // --- one street mapped as several ways of different widths: the widths blend over 14 m instead of jumping
  const ends = new Map();
  for (const p of paths) if (isStreet(p) && !bridge(p)) for (const e of [0, 1]) {
    const q = e ? p.pts.at(-1) : p.pts[0], k = q[0].toFixed(1) + "," + q[1].toFixed(1);
    (ends.get(k) || ends.set(k, []).get(k)).push(p);
  }
  let blended = 0;
  for (const p of paths) {
    if (!isStreet(p) || p.w || bridge(p)) continue;
    const hw = p.width / 2, end = (q) => {
      const l = ends.get(q[0].toFixed(1) + "," + q[1].toFixed(1)) || [];
      return l.length === 2 && l[0] !== l[1] && l[0].name === l[1].name ? (l[0].width + l[1].width) / 4 : hw;
    };
    const e0 = end(p.pts[0]), e1 = end(p.pts.at(-1));
    if (Math.abs(e0 - hw) < 0.1 && Math.abs(e1 - hw) < 0.1) continue;
    const pts = dense(p.pts, 2), at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const len = at.at(-1), T = Math.min(14, len / 2), ease = (t) => (t >= 1 ? 1 : t * t * (3 - 2 * t)), w = [];
    pts.forEach((_, i) => { const h = hw + (e0 - hw) * (1 - ease(at[i] / T)) + (e1 - hw) * (1 - ease((len - at[i]) / T)); w.push(h, h); });
    const keep = thinW(pts, w, hw);
    p.pts = keep.pts;
    p.w = keep.w;
    blended++;
  }
  return [`stairs: ${links.length} links paved to the nearest walk; no walk within 7.5 m of ${lone.length} ends: ${lone.join(" ")}`, `pavement: ${blended} street pieces blend into a neighbour of another width`, `pavement fitted: ${stat.moved} walks moved outside a curb, ${stat.cutCurb} walk ends cut at a curb, ${stat.cutWall} pieces cut at walls, ${stat.walls} ways trimmed along walls (${stat.slid} points slid, ${stat.narrowed} narrowed)`];
}

/** Moves street furniture off the streets, walks and stairs it stands on (to the nearest clear spot within 4 m). */
export function clearProps(props, paths, free) {
  const R = { lamp: 0.3, bench: 0.95, bin: 0.65, statue: 0.8, bikerack: 1.3, sign: 0.75, table: 1.0 };
  const G = segGrid(8);
  for (const p of paths) if (p.kind !== "rail" && !bridge(p)) for (let i = 1; i < p.pts.length; i++) {
    const h = p.width / 2, w = p.w;
    G.add({ ax: p.pts[i - 1][0], az: p.pts[i - 1][1], bx: p.pts[i][0], bz: p.pts[i][1], l0: w ? w[i * 2 - 2] : h, r0: w ? w[i * 2 - 1] : h, l1: w ? w[i * 2] : h, r1: w ? w[i * 2 + 1] : h }, h + 1.5);
  }
  const on = (x, z, r) => G.near(x, z).some((s) => {
    const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz) || 1, t = ((x - s.ax) * dx + (z - s.az) * dz) / L / L;
    const o = (-(x - s.ax) * dz + (z - s.az) * dx) / L, k = Math.max(0, Math.min(1, t)), half = o >= 0 ? s.r0 + (s.r1 - s.r0) * k : s.l0 + (s.l1 - s.l0) * k;
    return Math.hypot(Math.max(0, Math.abs(o) - half), Math.abs(t - k) * L) < r; // (rounded at the joints, so the outside of a bend counts)
  });
  let moved = 0;
  const stuck = new Set();
  for (const p of props) {
    const r = R[p.kind];
    if (!r || !on(p.x, p.z, Math.max(0.2, r - 0.15))) continue;
    let hit = null;
    for (let d = 0.25; d <= 6 && !hit; d += 0.25) for (let a = 0; a < 24 && !hit; a++) {
      const x = p.x + Math.cos((a * Math.PI) / 12) * d, z = p.z + Math.sin((a * Math.PI) / 12) * d;
      if (!on(x, z, r) && free(x, z, r + 0.2)) hit = [x, z];
    }
    if (hit) { p.x = hit[0]; p.z = hit[1]; moved++; } else stuck.add(p); // nowhere near to stand: left out
  }
  for (let i = props.length - 1; i >= 0; i--) if (stuck.has(props[i])) props.splice(i, 1);
  return `street furniture: ${moved} moved off pavement, ${stuck.size} left out`;
}

function dense(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}
/** Drops points that lie on the line between their neighbours (2 cm). */
function thin(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1], b = pts[i], c = pts[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / L > 0.02) out.push(b);
  }
  if (pts.length > 1) out.push(pts[pts.length - 1]);
  return out;
}
/** As thin(), but keeps points where a half-width changes too. */
function thinW(pts, w, hw) {
  const P = [], V = [], full = (i) => w[i * 2] >= hw - 0.1 && w[i * 2 + 1] >= hw - 0.1 && w[i * 2] <= hw + 0.05 && w[i * 2 + 1] <= hw + 0.05;
  const orig = new Set(thin(pts));
  for (let i = 0; i < pts.length; i++) {
    const same = i > 0 && i < pts.length - 1 && [i - 1, i + 1].every((j) => w[j * 2] === w[i * 2] && w[j * 2 + 1] === w[i * 2 + 1]);
    if (same && !orig.has(pts[i])) continue;
    P.push(pts[i]);
    V.push(full(i) ? hw : w[i * 2], full(i) ? hw : w[i * 2 + 1]);
  }
  return { pts: P, w: V };
}
