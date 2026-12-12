// Rail beds, bridges, underpasses, station platforms, skywalks and retaining walls for build-campus.mjs.
//
// The DEM (Mapzen Terrarium = USGS 3DEP bare earth here) has every bridge deck removed: under the Red Line / Nickel
// Plate bridges over Cedar, MLK, Mayfield and Euclid it shows the street level, so draped rails dipped 5 m into the
// street. And at 10 m it smears the underpasses half shut (Mayfield and Euclid read as level with the embankment).
// This pass fixes the ground around the rail corridor and bakes heights the renderer can trust:
//  1. A rail-top profile per line (NS, CSX, RTA): the highest ground within 30 m along that line (bridges span the
//     DEM dips), Gaussian smoothed. Every rail and rail-bridge vertex gets that height.
//  2. The terrain is flattened onto that bed (embankments and cuts with 1:1.8 side slopes), except under bridges.
//  3. Streets and paths under rail bridges are carved down to a real clearance (4.5 m roads, 2.7 m walks).
//  4. Road and foot bridges over the rail are raised to 5 m clearance with approach embankments filled in.
//  5. Every other bridge gets a deck line between its abutments; bridges that end up at grade over a street are
//     plain paths again (OSM over-tags culverts and garage ramps), small ones over streams keep a deck.
// Outputs: path._y (deck / rail-top height per vertex), platform, skywalk and retaining-wall lists, and edits to H.

const smooth01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

function densify(pts, d) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / d));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}
function cumLen(pts) {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return s;
}
function segX(a, b, c, d) {
  const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1], den = r0 * s1 - r1 * s0;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null;
}
function pipXZ(x, z, r) {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}

/** Simple point bucket grid. */
function buckets(cell) {
  const m = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  return {
    add(o) { const k = key(Math.floor(o.x / cell), Math.floor(o.z / cell)); (m.get(k) || m.set(k, []).get(k)).push(o); },
    each(x, z, r, f) {
      for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++)
        for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) for (const o of m.get(key(i, j)) || []) f(o);
    },
  };
}

const railLine = (t) => {
  const s = `${t.operator || ""} ${t.owner || ""} ${t.name || ""}`;
  if (/Norfolk|Lake Erie District/.test(s)) return "ns";
  if (/CSX|Short Line/.test(s)) return "csx";
  if (/Transit|RTA/.test(s) || t.railway === "subway") return "rta";
  return "rail";
};

export function groundStructures(ctx) {
  const { paths, ways, wayLL, toXZ, closed, H, cols, rows, STEP, BOUNDS, gridH, buildings, streams, inB, held } = ctx;
  const log = [];
  const cellXZ = (i, j) => [BOUNDS.minX + i * STEP, BOUNDS.minZ + j * STEP];
  const H0 = H.slice();
  const g0 = (x, z) => {
    const fx = Math.min(cols - 1.001, Math.max(0, (x - BOUNDS.minX) / STEP)), fz = Math.min(rows - 1.001, Math.max(0, (z - BOUNDS.minZ) / STEP));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return (H0[j * cols + i] * (1 - u) + H0[j * cols + i + 1] * u) * (1 - v) + (H0[(j + 1) * cols + i] * (1 - u) + H0[(j + 1) * cols + i + 1] * u) * v;
  };
  const forCells = (x0, z0, x1, z1, f) => {
    for (let j = Math.max(0, Math.floor((z0 - BOUNDS.minZ) / STEP)); j <= Math.min(rows - 1, Math.ceil((z1 - BOUNDS.minZ) / STEP)); j++)
      for (let i = Math.max(0, Math.floor((x0 - BOUNDS.minX) / STEP)); i <= Math.min(cols - 1, Math.ceil((x1 - BOUNDS.minX) / STEP)); i++) f(j * cols + i, ...cellXZ(i, j));
  };

  // ---- 0. densify rail and bridge paths (their heights are baked per vertex) ----
  for (const p of paths) {
    if (p.kind === "rail") { p.pts = densify(p.pts, 5); p._line = railLine(p._t); }
    else if (p._f & 4) p.pts = densify(p.pts, 2);
  }
  const isBridge = (p) => !!(p._f & 4);

  // ---- 1. rail-top profile per line ----
  const RS = buckets(10), samples = [];
  for (const p of paths) {
    if (p.kind !== "rail") continue;
    const s = cumLen(p.pts), L = s.at(-1);
    for (let d = 0; d <= L; d += 2.5) {
      let i = 1;
      while (i < s.length - 1 && s[i] < d) i++;
      const f = (d - s[i - 1]) / (s[i] - s[i - 1] || 1), x = p.pts[i - 1][0] + (p.pts[i][0] - p.pts[i - 1][0]) * f, z = p.pts[i - 1][1] + (p.pts[i][1] - p.pts[i - 1][1]) * f;
      const o = { x, z, g: g0(x, z), line: p._line, br: isBridge(p), m: 0 };
      samples.push(o);
      RS.add(o);
    }
  }
  // The bed level: the upper quartile of the ground within 30 m along the line (a street under an unmapped bridge
  // stays under a quarter of it), leaving out the rail's own bridges (the ground under
  // them is the street or valley). The highest ground there, as before, caught the decks of road bridges over a cut
  // that the 2019 lidar keeps in part: the bed under Cornell Road sat 2.2 m high and its approaches got a 1.4 m fill.
  for (const o of samples) {
    let m = -Infinity;
    const g = [];
    RS.each(o.x, o.z, 30, (q) => { if (q.line === o.line && (q.x - o.x) ** 2 + (q.z - o.z) ** 2 < 900) { m = Math.max(m, q.g); if (!q.br) g.push(q.g); } });
    g.sort((a, b) => a - b);
    o.m = g.length >= 5 ? g[Math.floor(g.length * 0.75)] : m;
  }
  const RAIL_UP = 0.55; // rail top above the DEM ground along the bed (ballast + tie + rail)
  const railY = (x, z, line) => {
    let w = 0, s = 0;
    RS.each(x, z, 30, (q) => { if (q.line !== line) return; const d2 = (q.x - x) ** 2 + (q.z - z) ** 2; if (d2 > 900) return; const k = Math.exp(-d2 / (2 * 12 * 12)); w += k; s += k * q.m; });
    return w ? s / w + RAIL_UP : g0(x, z) + RAIL_UP;
  };
  for (const p of paths) if (p.kind === "rail") p._y = p.pts.map(([x, z]) => railY(x, z, p._line));
  for (const o of samples) o.y = railY(o.x, o.z, o.line);

  // ---- 2. crossings under / over bridges ----
  const segs = buckets(16);
  paths.forEach((p) => { for (let i = 1; i < p.pts.length; i++) segs.add({ x: (p.pts[i][0] + p.pts[i - 1][0]) / 2, z: (p.pts[i][1] + p.pts[i - 1][1]) / 2, p, i }); });
  const carves = [], fills = [];
  const bridgeInfo = new Map(); // path -> { needs: [{s, y, hard}] }
  for (const B of paths) {
    if (!isBridge(B) || B.kind === "steps") continue;
    const sB = cumLen(B.pts), info = { needs: [], crossesStream: false, crossesRoad: false };
    bridgeInfo.set(B, info);
    for (let i = 1; i < B.pts.length; i++) {
      const a = B.pts[i - 1], b = B.pts[i], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, r = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 40;
      const seen = new Set();
      segs.each(mx, mz, r, (o) => {
        const P = o.p;
        if (P === B || isBridge(P) || seen.has(P.pts[o.i - 1]) || P.kind === "steps") return;
        const X = segX(a, b, P.pts[o.i - 1], P.pts[o.i]);
        if (!X) return;
        seen.add(P.pts[o.i - 1]);
        const x = a[0] + (b[0] - a[0]) * X.t, z = a[1] + (b[1] - a[1]) * X.t, s = sB[i - 1] + (sB[i] - sB[i - 1]) * X.t;
        const dx = P.pts[o.i][0] - P.pts[o.i - 1][0], dz = P.pts[o.i][1] - P.pts[o.i - 1][1], dl = Math.hypot(dx, dz) || 1;
        const road = /^(major|road|service)$/.test(P.kind);
        if (road) info.crossesRoad = true;
        if (B.kind === "rail") {
          if (P.kind === "rail") return;
          // rail over street: deck bottom = rail top - 1.75 (ballast, slab, floor beams); carve the street below it
          const bottom = railY(x, z, B._line) - 1.75, target = bottom - (road ? 4.5 : 2.7);
          carves.push({ x, z, ux: dx / dl, uz: dz / dl, hw: P.width / 2 + (road ? 0.8 : 0.4), target, name: P.name || P.kind });
        } else if (P.kind === "rail") {
          // street or walk over the rail: 5 m to the deck soffit (catenary), deck 0.9 deep
          info.needs.push({ s, y: railY(x, z, P._line) + 5.0 + 0.9, hard: true });
        } else {
          const u = g0(x, z);
          info.needs.push({ s, y: u + (road ? 4.6 : 2.6) + 0.8, u, hard: false });
        }
      });
    }
    for (const st of streams) for (let k = 3; k < st.pts.length; k += 3) {
      // streams are sampled every 2.5 m: test sample pairs against the deck
      const A = [st.pts[k - 3][0], st.pts[k - 3][1]], C = [st.pts[k][0], st.pts[k][1]];
      for (let i = 1; i < B.pts.length && !info.crossesStream; i++) if (segX(B.pts[i - 1], B.pts[i], A, C)) info.crossesStream = true;
    }
  }

  // ---- 3. rail bed: embankments and cuts (not under bridges) ----
  const onWay = (x, z) => {
    let on = false;
    segs.each(x, z, 60, (o) => {
      const P = o.p, a = P.pts[o.i - 1], b = P.pts[o.i];
      if (on || P.kind === "rail" || P.kind === "steps" || isBridge(P)) return;
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < P.width / 2 + 1.5) on = true;
    });
    return on;
  };
  let bedCells = 0;
  // the last 2.5 m of bed before a rail bridge is the abutment, level with the deck 0.3 m under the rail top (the bed 0.55 m under it
  // fell away a node before the deck began on the 2.5 m grid: a step of over STEP_UP onto the deck)
  for (const o of samples) if (!o.br) RS.each(o.x, o.z, 3, (q) => { if (q.br && q.line === o.line && Math.hypot(q.x - o.x, q.z - o.z) < 2.6) o.abut = true; });
  {
    const [x0, z0, x1, z1] = samples.reduce((b, o) => [Math.min(b[0], o.x), Math.min(b[1], o.z), Math.max(b[2], o.x), Math.max(b[3], o.z)], [Infinity, Infinity, -Infinity, -Infinity]);
    const HW = 3.4, SH_MAX = 12, SIDE = 1; // side slopes 1:1: the 2019 lidar has steep banks and walls here (1:1.8 put the ground up to 2.5 m high beside the bed)
    forCells(x0 - 16, z0 - 16, x1 + 16, z1 + 16, (k, x, z) => {
      let best = null, bd = Infinity;
      RS.each(x, z, HW + SH_MAX, (q) => { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = q; } });
      if (!best || best.br) return;
      const bed = best.y - (best.abut ? 0.3 : RAIL_UP), sh = Math.min(SH_MAX, Math.max(2, SIDE * Math.abs(H0[k] - bed)));
      if (bd > HW + sh) return;
      // (the side slope stops at a street or walk beside the line: there the bank is a wall, as the lidar shows)
      if (bd > 2 && (onWay(x, z) || held?.[k])) return;
      const v = bd <= HW ? bed : bed + (H0[k] - bed) * smooth01((bd - HW) / sh);
      H[k] = v;
      bedCells++;
    });
  }

  // ---- 4. approach fills for bridges over the rail; final deck lines ----
  // OSM splits one bridge into several ways (Adelbert, Cornell, the Stokes sidewalks): join consecutive bridge ways
  // that share an end node into chains, so the abutments are the chain ends, not the joints.
  const chains = [];
  {
    const kp = ([x, z]) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
    const list = [...bridgeInfo.keys()].filter((B) => B.kind !== "rail"), at = new Map();
    for (const B of list) for (const e of [kp(B.pts[0]), kp(B.pts.at(-1))]) (at.get(e) || at.set(e, []).get(e)).push(B);
    const used = new Set();
    const deg = (k) => (at.get(k) || []).length;
    const order = [...list].sort((a, b) => Math.min(deg(kp(a.pts[0])), deg(kp(a.pts.at(-1)))) - Math.min(deg(kp(b.pts[0])), deg(kp(b.pts.at(-1)))));
    for (const B0 of order) {
      if (used.has(B0)) continue;
      // start from the end with no other bridge way, walk forward through degree-2 joints
      let rev = deg(kp(B0.pts[0])) !== 1 && deg(kp(B0.pts.at(-1))) === 1;
      const mem = [];
      let B = B0;
      while (B && !used.has(B)) {
        used.add(B);
        mem.push({ B, rev });
        const tail = kp(rev ? B.pts[0] : B.pts.at(-1));
        const nx = deg(tail) === 2 ? at.get(tail).find((o) => o !== B && !used.has(o)) : null;
        if (!nx) break;
        rev = kp(nx.pts.at(-1)) === tail;
        B = nx;
      }
      const pts = [], sAt = [];
      let s0 = 0;
      for (const m of mem) {
        const q = m.rev ? m.B.pts.slice().reverse() : m.B.pts, sq = cumLen(q), L = sq.at(-1);
        m.s0 = s0;
        m.L = L;
        q.forEach((p, i) => { if (i || !pts.length) { pts.push(p); sAt.push(s0 + sq[i]); } });
        s0 += L;
      }
      const needs = mem.flatMap((m) => bridgeInfo.get(m.B).needs.map((n) => ({ ...n, s: m.s0 + (m.rev ? m.L - n.s : n.s) })));
      const kinds = mem.map((m) => m.B.kind);
      chains.push({ mem, pts, sAt, L: s0, needs, slope: kinds.every((k) => k === "footway" || k === "cycleway") ? 0.08 : 0.06, width: Math.max(...mem.map((m) => m.B.width)), name: mem.find((m) => m.B.name)?.B.name || kinds[0] });
    }
  }
  const deckAt = (c, s, e0, e1) => {
    let y = e0 + ((e1 - e0) * s) / (c.L || 1);
    for (const n of c.needs) y = Math.max(y, n.y - c.slope * Math.abs(s - n.s));
    return y;
  };
  for (const c of chains) {
    // soft needs (a street under a footbridge) count only where the DEM already shows the deck well above it
    const e0 = g0(...c.pts[0]), e1 = g0(...c.pts.at(-1));
    for (const n of c.needs) if (!n.hard) n.elevated = e0 + ((e1 - e0) * n.s) / (c.L || 1) - n.u >= 2.0;
    c.needs = c.needs.filter((n) => n.hard || n.elevated);
    if (!c.needs.some((n) => n.hard)) continue;
    for (const end of [0, 1]) {
      const pE = end ? c.pts.at(-1) : c.pts[0], pI = end ? c.pts.at(-2) : c.pts[1];
      const need = Math.max(...c.needs.map((n) => n.y - c.slope * Math.abs((end ? c.L : 0) - n.s))), g = g0(...pE);
      if (need - g < 0.1) continue;
      const ux = pE[0] - pI[0], uz = pE[1] - pI[1], ul = Math.hypot(ux, uz) || 1;
      fills.push({ x: pE[0], z: pE[1], ux: ux / ul, uz: uz / ul, top: need, len: (need - g) / 0.06, hw: c.width / 2 + 2.5, name: c.name });
    }
  }
  let fillCells = 0;
  for (const f of fills) {
    const R = f.len + f.hw + 10;
    forCells(f.x - R, f.z - R, f.x + R, f.z + R, (k, x, z) => {
      const a = (x - f.x) * f.ux + (z - f.z) * f.uz, d = Math.abs(-(x - f.x) * f.uz + (z - f.z) * f.ux);
      if (a < -f.hw || a > f.len) return;
      const t = f.top - 0.06 * Math.max(0, a), sh = Math.max(3, 1.8 * Math.max(0, t - H[k]));
      if (d > f.hw + sh || t <= H[k]) return;
      const v = d <= f.hw ? t : t + (H[k] - t) * smooth01((d - f.hw) / sh);
      if (v > H[k]) { H[k] = v; fillCells++; }
    });
  }

  // ---- 5. underpasses: streets and walks under rail bridges ----
  let carveCells = 0;
  for (const c of carves) {
    const depth = g0(c.x, c.z) - c.target;
    if (depth <= 0.05) continue;
    const FLAT = 9, GRADE = 0.07, len = FLAT + depth / GRADE, SH = 3;
    forCells(c.x - len - 10, c.z - len - 10, c.x + len + 10, c.z + len + 10, (k, x, z) => {
      const a = Math.abs((x - c.x) * c.ux + (z - c.z) * c.uz), d = Math.abs(-(x - c.x) * c.uz + (z - c.z) * c.ux);
      if (a > len || d > c.hw + SH) return;
      const t = c.target + GRADE * Math.max(0, a - FLAT);
      const v = d <= c.hw ? t : t + (H[k] - t) * smooth01((d - c.hw) / SH);
      if (v < H[k]) { H[k] = v; carveCells++; }
    });
  }

  // ---- 6. final heights: rail bridges ride the rail profile; other decks between their (now filled) abutments ----
  let built = 0, plain = 0;
  for (const B of bridgeInfo.keys()) {
    if (B.kind !== "rail") continue;
    // a deck only where it spans something (some OSM rail "bridges" sit on level ground over an old spur)
    const gap = B.pts.some(([x, z], i) => B._y[i] - 1.75 - gridH(x, z) > 1.2);
    if (!gap) { B._f &= ~4; B._plain = true; plain++; } else built++;
  }
  for (const c of chains) {
    const e0 = gridH(...c.pts[0]), e1 = gridH(...c.pts.at(-1));
    const lift = Math.max(...c.pts.map(([x, z], i) => deckAt(c, c.sAt[i], e0, e1) - gridH(x, z)));
    const stream = c.mem.some((m) => bridgeInfo.get(m.B).crossesStream), road = c.mem.some((m) => bridgeInfo.get(m.B).crossesRoad);
    const keep = lift >= 2.0 || (stream && !road) || c.needs.some((n) => n.hard);
    for (const m of c.mem) {
      if (!keep) { m.B._f &= ~4; m.B._plain = true; plain++; continue; }
      const sq = cumLen(m.B.pts);
      m.B._y = m.B.pts.map((_, i) => deckAt(c, m.s0 + (m.rev ? m.L - sq[i] : sq[i]), e0, e1));
      built++;
    }
  }
  log.push(`bridges: ${built} decks, ${plain} at grade (plain paths); ${carves.length} underpass crossings (${carveCells} cells), ${fills.length} approach fills (${fillCells} cells); rail bed ${bedCells} cells, ${samples.length} rail samples`);
  for (const c of carves) if (g0(c.x, c.z) - c.target > 0.3) log.push(`  underpass ${c.name} at ${c.x.toFixed(0)},${c.z.toFixed(0)}: lowered ${(g0(c.x, c.z) - c.target).toFixed(1)} m`);
  for (const f of fills) log.push(`  approach fill ${f.name} at ${f.x.toFixed(0)},${f.z.toFixed(0)}: +${(f.top - g0(f.x, f.z)).toFixed(1)} m over ${f.len.toFixed(0)} m`);

  // ---- 7. platforms (railway=platform areas), at the rail top + 0.95 (RTA high-level platforms) ----
  const platforms = [];
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || t.railway !== "platform" || !closed(w)) continue;
    const r = toXZ(wayLL(w)).slice(0, -1);
    const cx = r.reduce((a, p) => a + p[0], 0) / r.length, cz = r.reduce((a, p) => a + p[1], 0) / r.length;
    if (!inB(cx, cz)) continue;
    let near = null, nd = Infinity;
    RS.each(cx, cz, 40, (q) => { const d = Math.hypot(q.x - cx, q.z - cz); if (d < nd) { nd = d; near = q; } });
    if (!near) continue;
    platforms.push({ name: t.name, poly: r, y: near.y + 0.95, covered: t.covered === "yes" ? 2 : t.shelter === "yes" ? 1 : 0 });
  }
  // The Cedar-University station canopy is mapped as a layer=1 building over the platform and Cedar Road: drawn as
  // a roof on posts over the platform here (a solid block from the street would shut the underpass).
  const canopies = [];
  for (let i = buildings.length - 1; i >= 0; i--) {
    const b = buildings[i];
    if (!/Rapid Station/.test(b.name || "")) continue;
    const pf = platforms.find((p) => b.poly.some(([x, z]) => pipXZ(x, z, p.poly)) || p.poly.some(([x, z]) => pipXZ(x, z, b.poly)));
    if (!pf) continue;
    canopies.push({ poly: b.poly, y: pf.y + 3.4 });
    buildings.splice(i, 1);
    log.push(`  station canopy from building ${b.name}`);
  }

  // ---- 8. skywalks: man_made=bridge outlines that are named skywalks / gateways or covered ----
  const skywalks = [];
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || t.man_made !== "bridge" || t.building || !closed(w)) continue;
    if (!(t.bridge === "covered" || /sky|gateway|walk/i.test(t.name || ""))) continue;
    const r = toXZ(wayLL(w)).slice(0, -1);
    const gs = r.map(([x, z]) => gridH(x, z)), lo = Math.min(...gs), hi = Math.max(...gs);
    const y0 = Math.max(hi + 0.2, lo + 5.2);
    skywalks.push({ name: t.name, poly: r, y0, y1: y0 + 3.4 });
    // the walkway mapped inside it is part of the skywalk, not a deck on its own
    for (const p of paths) if (isBridge(p) && p.pts.filter(([x, z]) => pipXZ(x, z, r)).length >= p.pts.length * 0.6) { p._f = (p._f & ~4) | 64; p._y = undefined; }
  }

  // ---- 9. retaining walls: top at the high side + 0.3, foot below the low side ----
  const walls = [];
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || t.barrier !== "retaining_wall") continue;
    let pts = toXZ(wayLL(w));
    if (pts.length < 2 || !pts.some(([x, z]) => inB(x, z, -15))) continue;
    pts = densify(pts, 2.5);
    const top = [], bot = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / dl, nz = (b[0] - a[0]) / dl;
      let hi = -Infinity, lo = Infinity;
      for (const o of [-3, -1.5, 1.5, 3]) { const g = gridH(pts[i][0] + nx * o, pts[i][1] + nz * o); hi = Math.max(hi, g); lo = Math.min(lo, g); }
      top.push(Math.max(hi + 0.3, lo + 0.9));
      bot.push(lo - 0.4);
    }
    walls.push({ pts, top, bot, stone: t.material === "stone" });
  }
  log.push(`  ${platforms.length} platforms, ${canopies.length} station canopies, ${skywalks.length} skywalks, ${walls.length} retaining walls`);
  return { platforms, canopies, skywalks, walls, log };
}
