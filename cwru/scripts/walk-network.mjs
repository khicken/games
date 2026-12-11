// The walk network: where does a walk stop that should go on? Used by placement-test.mjs (section 5) and, for the
// gaps worth paving, by campus-walks.mjs. Works on the paths as drawn (campus.ts), data only.
const isWalk = (p) => p.kind === "footway" || p.kind === "cycleway";
const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const box = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
const C = 8, key = (i, j) => i * 8192 + j;
function grid() {
  const m = new Map();
  return {
    add(o, x0, z0, x1, z1) { for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const k = key(i, j), l = m.get(k); l ? l.push(o) : m.set(k, [o]); } },
    near: (x, z) => m.get(key(Math.floor(x / C), Math.floor(z / C))) || [],
  };
}

/** data: CampusData-like { paths, areas, buildings, bounds }, flags per path, doors [[x, z, ...]], surface: walkSurface() (the walks as drawn). */
export function walkNetwork(data, flags, doors = [], surface = null) {
  const { paths, areas, buildings, bounds: B } = data;
  const S = grid(), A = grid(), H = grid(), D = grid(), P = grid();
  for (const p of surface ? Object.values(surface).flat() : []) P.add(p, ...box(p[0]));
  paths.forEach((p, i) => {
    const f = flags[i] || 0;
    if (p.kind === "rail" || f & 64) return;
    const h = p.width / 2, w = p.sides;
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], s = { ax, az, bx, bz, i, p, f, l0: w ? w[k * 2 - 2] : h, r0: w ? w[k * 2 - 1] : h, l1: w ? w[k * 2] : h, r1: w ? w[k * 2 + 1] : h }, m = h + 1.5;
      S.add(s, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m);
    }
  });
  for (const a of areas) if (/^(plaza|parking|sports)$/.test(a.kind)) A.add(a, ...box(a.poly));
  for (const b of buildings) if (!(b.minHeight >= 2.5)) { const q = box(b.poly); H.add({ b, q }, q[0] - 2, q[1] - 2, q[2] + 2, q[3] + 2); }
  for (const d of doors) D.add(d, d[0] - 3, d[1] - 3, d[0] + 3, d[1] + 3);
  /** What is drawn at (x, z) besides path `own`: "walk", "cross", "steps", "drive", "street", "plaza" or "". tol: m outside its edge that still counts. */
  const what = (x, z, own, tol = 0.3) => {
    let r = "";
    const rank = { walk: 6, steps: 5, cross: 4, plaza: 3, drive: 2, street: 1, "": 0 };
    const take = (k) => { if (rank[k] > rank[r]) r = k; };
    for (const s of S.near(x, z)) {
      if (s.i === own) continue;
      const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz);
      if (L < 1e-6) continue;
      const t = ((x - s.ax) * dx + (z - s.az) * dz) / L, o = (-(x - s.ax) * dz + (z - s.az) * dx) / L, k = Math.max(0, Math.min(1, t / L));
      if (t < -tol || t > L + tol || Math.abs(o) > (o >= 0 ? s.r0 + (s.r1 - s.r0) * k : s.l0 + (s.l1 - s.l0) * k) + tol) continue;
      take(s.p.kind === "steps" ? "steps" : isWalk(s.p) ? (s.f & 2 ? "cross" : "walk") : s.p.kind === "service" ? "drive" : "street");
    }
    if (r !== "walk") for (const p of P.near(x, z)) if (inRing(x, z, p[0]) && !p.slice(1).some((h) => inRing(x, z, h))) return "walk";
    if (rank[r] < 3) for (const a of A.near(x, z)) if (inRing(x, z, a.poly) && !(a.holes || []).some((h) => inRing(x, z, h))) take(a.kind === "parking" ? "drive" : "plaza");
    return r;
  };
  const wall = (x, z, d) => H.near(x, z).some(({ b, q }) => {
    if (x < q[0] - d || x > q[2] + d || z < q[1] - d || z > q[3] + d) return false;
    if (inRing(x, z, b.poly) && !(b.holes || []).some((h) => inRing(x, z, h))) return true;
    for (const r of [b.poly, ...(b.holes || [])]) for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length], dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < d) return true;
    }
    return false;
  });
  const gaps = [], dead = [], pinched = [], notches = [];
  let ends = 0;
  const dirAt = (p, end) => { const e = end ? p.pts.at(-1) : p.pts[0], b = end ? p.pts.at(-2) : p.pts[1], l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1; return [(e[0] - b[0]) / l, (e[1] - b[1]) / l]; };
  const tips = paths.flatMap((p, i) => (isWalk(p) && !((flags[i] || 0) & (2 | 4 | 32 | 64)) ? [0, 1].map((end) => ({ i, end, e: end ? p.pts.at(-1) : p.pts[0], u: dirAt(p, end) })) : []));
  paths.forEach((p, i) => {
    const f = flags[i] || 0;
    if (!isWalk(p) || f & (4 | 64)) return;
    const n = p.pts.length;
    if (p.pts[0][0] === p.pts[n - 1][0] && p.pts[0][1] === p.pts[n - 1][1] && n > 3) return;
    for (const end of [0, 1]) {
      const e = end ? p.pts[n - 1] : p.pts[0];
      if (e[0] < B.minX + 4 || e[0] > B.maxX - 4 || e[1] < B.minZ + 4 || e[1] > B.maxZ - 4) continue;
      // direction over the last metre or so
      let b = end ? p.pts[n - 2] : p.pts[1];
      const l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, u = [(e[0] - b[0]) / l, (e[1] - b[1]) / l];
      ends++;
      // two ends that face each other: the line between them should be paved
      const joined = (q, k) => tips.some((t) => t.i !== k && Math.hypot(t.e[0] - q[0], t.e[1] - q[1]) < 0.3);
      const mate = !(f & 2) && !joined(e, i) && tips.find((t) => { const dx = t.e[0] - e[0], dz = t.e[1] - e[1], d = Math.hypot(dx, dz); return (t.i !== i || t.end !== end) && d > 0.5 && d < 6 && dx * u[0] + dz * u[1] > d * 0.95 && -(dx * t.u[0] + dz * t.u[1]) > d * 0.95 && !joined(t.e, t.i); });
      if (mate) {
        const q = mate.e, d = Math.hypot(q[0] - e[0], q[1] - e[1]), bare = [0.2, 0.35, 0.5, 0.65, 0.8].some((t) => { const x = e[0] + (q[0] - e[0]) * t, z = e[1] + (q[1] - e[1]) * t; return !what(x, z, -1, 0) && !wall(x, z, 0.1); });
        if (bare) { gaps.push({ i, end, x: e[0], z: e[1], u, cross: false, name: p.name || "", w: p.width, to: "walk", d, tx: q[0], tz: q[1] }); continue; }
      }
      let r = "";
      for (const s of surface && !(f & 2) ? [0, 0.15, 0.3] : [0, 0.35, 0.7]) { const k = what(e[0] + u[0] * s, e[1] + u[1] * s, i); if (k && (!r || k === "walk")) r = k; }
      if (f & 2 ? r === "walk" || r === "cross" || r === "steps" || r === "plaza" || r === "drive" : r) continue;
      if (D.near(...e).some((d) => Math.hypot(d[0] - e[0], d[1] - e[1]) < 2.2) || wall(e[0] + u[0] * 0.5, e[1] + u[1] * 0.5, 0.9)) continue;
      let hit = null;
      for (let d = surface ? 0.4 : 0.8; d <= 6 && !hit; d += 0.2) for (let a = 0; a <= 8 && !hit; a++) {
        const th = (a % 2 ? 1 : -1) * Math.ceil(a / 2) * 0.35, cx = u[0] * Math.cos(th) - u[1] * Math.sin(th), cz = u[0] * Math.sin(th) + u[1] * Math.cos(th), x = e[0] + cx * d, z = e[1] + cz * d;
        const k = what(x, z, i, 0);
        if (k && !(f & 2 && k === "street")) hit = [k, d, x, z];
        else if (D.near(x, z).some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.6)) hit = ["door", d, x, z];
        else if (wall(x, z, 0.05)) { if (a === 0) break; }
      }
      const row = { i, end, x: e[0], z: e[1], u, cross: !!(f & 2), name: p.name || "", w: p.width };
      if (hit && !wall((e[0] + hit[2]) / 2, (e[1] + hit[3]) / 2, 0.2)) gaps.push({ ...row, to: hit[0], d: hit[1], tx: hit[2], tz: hit[3] });
      else dead.push(row);
    }
    if (p.sides && p.width >= 1.2 && !(f & 2)) {
      let run = null;
      const ends2 = [p.pts[0], p.pts[n - 1]];
      for (let k = 0; k < n; k++) {
        // (the taper in the last 2 m before a wall is the wall's own, and no bottleneck)
        const w = ends2.some((e) => Math.hypot(e[0] - p.pts[k][0], e[1] - p.pts[k][1]) < 2) ? 9 : p.sides[k * 2] + p.sides[k * 2 + 1];
        if (w < 0.995) { run ||= { i, x: p.pts[k][0], z: p.pts[k][1], w, name: p.name || "" }; if (w < run.w) Object.assign(run, { w, x: p.pts[k][0], z: p.pts[k][1] }); }
        if (run && (w >= 0.995 || k === n - 1)) { if (!["walk", "plaza", "steps"].includes(what(run.x, run.z, i, 0))) pinched.push(run); run = null; }
      }
    }
  });
  // notches: where two walks meet end to end at an angle, the outside corner between them (to within 12 cm)
  const at = new Map();
  paths.forEach((p, i) => { if (isWalk(p) && !((flags[i] || 0) & (2 | 4 | 64))) for (const end of [0, 1]) { const e = end ? p.pts.at(-1) : p.pts[0], k = e.map((v) => v.toFixed(1)).join(); (at.get(k) || at.set(k, []).get(k)).push([p, end, i]); } });
  for (const l of at.values()) if (l.length === 2 && l[0][2] !== l[1][2]) {
    const dir = l.map(([p, end]) => { const e = end ? p.pts.at(-1) : p.pts[0], b = end ? p.pts.at(-2) : p.pts[1], n = Math.hypot(b[0] - e[0], b[1] - e[1]) || 1; return [(b[0] - e[0]) / n, (b[1] - e[1]) / n]; });
    const e = l[0][1] ? l[0][0].pts.at(-1) : l[0][0].pts[0], ox = -dir[0][0] - dir[1][0], oz = -dir[0][1] - dir[1][1], m = Math.hypot(ox, oz);
    if (m < 0.35) continue; // nearly straight
    const h = Math.min(l[0][0].width, l[1][0].width) / 2 * 0.88, x = e[0] + (ox / m) * h, z = e[1] + (oz / m) * h;
    if (!what(x, z, -1, 0.02) && !wall(x, z, 0.6)) notches.push({ x, z, i: l[0][2] });
  }
  return { gaps, dead, pinched, notches, ends, what, wall };
}
