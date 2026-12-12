// Streets that sit side by side: the two carriageways of a divided avenue, a busway beside the general lanes, the two
// ribbons where a two-way street splits. OSM draws each as a centre line with a width, so their ribbons overlap
// wherever the median is narrower than the half-widths add up to: double asphalt, two sets of lane lines over each other.
// fitCarriageways() pulls in the facing edges of every such pair to the line between them, in proportion to each
// side's half-width, so the asphalt stays continuous and nothing is drawn twice. Runs after fitPavement (p.w = per-point
// [left, right] half-widths) and writes p.w. scripts/street-test.mjs section 1 checks the result.
// OSM street tags checked on the county 2026 fall aerial (merged into build-campus.mjs OSM_FIX)
export const STREET_FIX = {
  // East 105th Street, Euclid Ave to Chester Ave (-604,-645 to -602,-224): no lanes tag (read as 2); 2 + 2 lanes and a
  // double yellow line, about 13.5 m kerb to kerb
  w651621886: { lanes: "4" },
};
const STREET = (p) => p.kind === "major" || p.kind === "road";
const DECK = (p) => !!((p._f || 0) & (4 | 32 | 64));
const key = (q) => q[0].toFixed(2) + "," + q[1].toFixed(2);

export function fitCarriageways(paths) {
  const list = paths.filter((p) => STREET(p) && !DECK(p) && p.pts.length > 1);
  for (const p of list) if (!p.w) p.w = p.pts.flatMap(() => [p.width / 2, p.width / 2]);
  // half-widths change only at points: first find the pairs, give their pieces a point every 4 m, then fit
  const first = pass(list, false);
  for (const p of list) if (first.has(p)) densify(p, 4);
  const [n, pts] = pass(list, true);
  return [`carriageways: ${n} pairs of side-by-side streets overlapped; ${pts} edge points pulled in to the line between them`];
}

function densify(p, step) {
  const P = [], W = [];
  for (let k = 0; k < p.pts.length; k++) {
    if (k) {
      const a = p.pts[k - 1], b = p.pts[k], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        P.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        W.push(p.w[k * 2 - 2] + (p.w[k * 2] - p.w[k * 2 - 2]) * t, p.w[k * 2 - 1] + (p.w[k * 2 + 1] - p.w[k * 2 - 1]) * t);
      }
    }
    P.push(p.pts[k]);
    W.push(p.w[k * 2], p.w[k * 2 + 1]);
  }
  p.pts = P;
  p.w = W;
}

/** Facing half-widths of side-by-side ribbons; apply = false only lists the paths involved. */
function pass(list, apply) {
  const id = new Map(list.map((p, i) => [p, i]));
  // segment grid
  const C = 16, grid = new Map();
  const segs = [];
  for (const p of list)
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const s = { p, k, ax, az, bx, bz, L, tx: (bx - ax) / L, tz: (bz - az) / L };
      segs.push(s);
      const pad = p.width / 2 + 10; // reach of the widest neighbour
      for (let a = Math.floor((Math.min(ax, bx) - pad) / C); a <= Math.floor((Math.max(ax, bx) + pad) / C); a++)
        for (let b = Math.floor((Math.min(az, bz) - pad) / C); b <= Math.floor((Math.max(az, bz) + pad) / C); b++) {
          const g = a * 8192 + b;
          (grid.get(g) || grid.set(g, []).get(g)).push(s);
        }
    }
  // end-to-end continuations (one piece of a street ending where the next begins, in line) are one carriageway
  const ends = new Map();
  for (const p of list) for (const j of [0, p.pts.length - 1]) { const k = key(p.pts[j]); (ends.get(k) || ends.set(k, []).get(k)).push([p, j]); }
  const away = (p, j) => { const a = p.pts[j], b = p.pts[j ? j - 1 : 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  const cont = new Set();
  for (const e of ends.values())
    for (const [p, i] of e) for (const [q, j] of e) {
      if (p === q) continue;
      const u = away(p, i), v = away(q, j);
      if (u[0] * v[0] + u[1] * v[1] < -0.5) cont.add(id.get(p) * 65536 + id.get(q));
    }
  const keys = new Map(list.map((p) => [p, new Set(p.pts.map(key))]));
  // a narrow ramp whose end joins the middle of a wide street: near that node the two are a junction, not neighbours
  const endsOf = (p) => [key(p.pts[0]), key(p.pts.at(-1))];
  const ramp = (r, m) => r.width < 0.6 * m.width && endsOf(r).some((e) => keys.get(m).has(e) && !endsOf(m).includes(e));
  const joinsNear = (p, k, q, x, z) => {
    const r = ramp(p, q) ? p : ramp(q, p) ? q : null;
    if (!r) return false;
    return endsOf(r).some((e) => keys.get(p === r ? q : p).has(e) && Math.hypot(+e.split(",")[0] - x, +e.split(",")[1] - z) < 12 + r.width);
  };
  // facing half-widths: for each point of p, the nearest parallel ribbon on either side
  const want = new Map();
  let pairs = new Set(), pts = 0;
  for (const p of list) {
    const N = p.pts.length, w = want.set(p, p.w.slice()).get(p);
    for (let k = 0; k < N; k++) {
      const [x, z] = p.pts[k], a = p.pts[Math.max(0, k - 1)], b = p.pts[Math.min(N - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
      for (const s of grid.get(Math.floor(x / C) * 8192 + Math.floor(z / C)) || []) {
        const q = s.p;
        if (q === p || cont.has(id.get(p) * 65536 + id.get(q))) continue;
        if (Math.abs(tx * s.tx + tz * s.tz) < 0.87) continue; // a crossing street: a junction, not a neighbour
        if (joinsNear(p, k, q, x, z)) continue; // a ramp meeting q at a node close by: a junction, not a neighbour
        const t0 = ((x - s.ax) * s.tx + (z - s.az) * s.tz) / s.L;
        if (t0 * s.L < -2 || (t0 - 1) * s.L > 2) continue; // (up to 2 m past a segment end: both cut at the map edge)
        const t = Math.max(0, Math.min(1, t0));
        const o = -(x - s.ax) * s.tz + (z - s.az) * s.tx; // + = p lies right of q
        const d = Math.abs(o);
        // which side of p faces q, and q's half-width facing p
        const side = -(s.ax + s.tx * t * s.L - x) * tz + (s.az + s.tz * t * s.L - z) * tx > 0 ? 1 : 0; // 1 = q on p's right
        const qi = o > 0 ? 1 : 0, qh = q.w[(s.k - 1) * 2 + qi] + (q.w[s.k * 2 + qi] - q.w[(s.k - 1) * 2 + qi]) * t;
        const ph = p.w[k * 2 + side];
        if (ph + qh <= d + 0.05) continue;
        const share = Math.max(0, d * (ph / (ph + qh)));
        if (share < w[k * 2 + side]) { w[k * 2 + side] = share; pts++; if (apply) (p._pull ||= new Set()).add(k * 2 + side); pairs.add(Math.min(id.get(p), id.get(q)) * 65536 + Math.max(id.get(p), id.get(q))); }
      }
    }
  }
  if (!apply) return new Set([...pairs].flatMap((k) => [list[Math.floor(k / 65536)], list[k % 65536]]));
  for (const [p, w] of want) p.w = w.map((v) => Math.round(v * 10) / 10);
  return [pairs.size, pts];
}

// Street ends that miss their junction. OSM sometimes ends a street a metre short of the road it meets, lets a slip
// ramp run on inside the main road's carriageway past the centre line, or the map's clip at the edge of the world cuts
// a street off short of the cross street. With no shared node there is no junction: the drive graph, the kerb ramps and
// the paint clip (world-markings.ts) do not know the two roads meet, and the ribbons lie over each other.
// joinStreetEnds() runs before the widths are fitted and moves such an end onto the other road's centre line, adding
// that point to the other road as the junction node: (a) the last 25 m cross another street: cut there, and drop the
// points that ran on inside its carriageway; (b) the end stops within 2.5 m of another street or drive, not running
// alongside it: extend it to the centre line; (c) the end lies on the edge of the map: extend it straight on up to
// 30 m to the next street. street-test.mjs sections 1, 2 and 4 check the result.
export function joinStreetEnds(paths, B) {
  const isS = (p) => (STREET(p) || p.kind === "service") && !DECK(p) && p.pts.length > 1;
  const list = paths.filter(isS);
  const nodes = new Map();
  const addNode = (q, p) => { const k = key(q); (nodes.get(k) || nodes.set(k, new Set()).get(k)).add(p); };
  for (const p of paths) if (p.kind !== "rail") for (const q of p.pts) addNode(q, p);
  const segsOf = (S) => S.pts.slice(1).map((b, k) => { const a = S.pts[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; return { S, k: k + 1, ax: a[0], az: a[1], bx: b[0], bz: b[1], L, tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L }; });
  const proj = (s, x, z) => { const t = Math.max(0, Math.min(s.L, (x - s.ax) * s.tx + (z - s.az) * s.tz)), px = s.ax + s.tx * t, pz = s.az + s.tz * t; return { t, px, pz, d: Math.hypot(x - px, z - pz) }; };
  const distTo = (S, x, z) => Math.min(...segsOf(S).map((s) => proj(s, x, z).d));
  // (0) simplify() (0.3 m) drops a junction node in the middle of a straight street, so a side street ends on the line
  // with nothing to join: put the node back
  const bb = new Map(list.map((S) => [S, [Math.min(...S.pts.map((q) => q[0])), Math.min(...S.pts.map((q) => q[1])), Math.max(...S.pts.map((q) => q[0])), Math.max(...S.pts.map((q) => q[1]))]]));
  const nearBox = (S, x, z, r) => { const b = bb.get(S); return x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r; };
  let restored = 0;
  for (const p of list) for (const E of [p.pts[0], p.pts.at(-1)]) {
    if ([...nodes.get(key(E))].some((q) => q !== p && isS(q))) continue;
    for (const S of list) {
      if (S === p || !nearBox(S, E[0], E[1], 1)) continue;
      const o = segsOf(S).find((s) => { const r = proj(s, E[0], E[1]); return r.d < 0.35 && r.t > 0.05 && r.t < s.L - 0.05; });
      if (!o) continue;
      S.pts.splice(o.k, 0, E);
      addNode(E, S);
      restored++;
      break;
    }
  }
  // (0b) a slip ramp joined to the middle of a street at a shallow angle, its last points already inside that street's
  // carriageway (two ribbons over each other, and fitCarriageways would pull the main road's kerb in to meet it): the
  // ramp runs straight from where it reaches the kerb to the junction node
  let merged = 0;
  for (const p of list) {
    if (!STREET(p)) continue;
    for (const last of [false, true]) {
      const pts = last ? p.pts.slice() : p.pts.slice().reverse(), E = pts.at(-1);
      const S = [...nodes.get(key(E))].find((q) => q !== p && STREET(q) && !DECK(q) && key(q.pts[0]) !== key(E) && key(q.pts.at(-1)) !== key(E));
      if (!S) continue;
      let k = pts.length - 2, run = 0;
      while (k > 0 && nodes.get(key(pts[k])).size === 1 && distTo(S, ...pts[k]) < 0.8 * (S.width / 2) && (run += Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1])) < 25) k--;
      if (k === pts.length - 2) continue;
      const keep = [...pts.slice(0, k + 1), E];
      p.pts = last ? keep : keep.reverse();
      merged++;
    }
  }
  const out = [];
  for (const p of list) {
    if (!STREET(p)) continue;
    for (const last of [false, true]) {
      const pts = last ? p.pts.slice() : p.pts.slice().reverse(); // the end in question is pts.at(-1)
      const E = pts.at(-1);
      if ([...nodes.get(key(E))].some((q) => q !== p && isS(q))) continue;
      const edge = B && (E[0] - B.minX < 3 || B.maxX - E[0] < 3 || E[1] - B.minZ < 3 || B.maxZ - E[1] < 3);
      // metres back from the end, per point
      const back = pts.map(() => 0);
      for (let k = pts.length - 2; k >= 0; k--) back[k] = back[k + 1] + Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
      const mine = new Set(pts.map(key));
      const linked = (S) => S.pts.some((q) => mine.has(key(q)) && Math.hypot(q[0] - E[0], q[1] - E[1]) < 25);
      const cands = list.filter((S) => S !== p && nearBox(S, E[0], E[1], 40) && !linked(S) && segsOf(S).some((s) => proj(s, E[0], E[1]).d < 40));
      let hit = null;
      // (a) the last 25 m cross another street's centre line
      for (let k = 1; k < pts.length && !hit && !edge; k++) {
        if (back[k] > 25) continue;
        const [ax, az] = pts[k - 1], [bx, bz] = pts[k], L = Math.hypot(bx - ax, bz - az) || 1e-9, tx = (bx - ax) / L, tz = (bz - az) / L;
        for (const S of cands) if (STREET(S)) for (const o of segsOf(S)) {
          const den = tx * o.tz - tz * o.tx;
          if (Math.abs(den) < 0.2) continue;
          const dx = o.ax - ax, dz = o.az - az, t = (dx * o.tz - dz * o.tx) / den, u = (dx * tz - dz * tx) / den;
          if (t <= 0 || t > L || u < 0 || u > o.L) continue;
          if (!hit || t < hit.t) hit = { how: "crossed", S, o, k, t, x: ax + tx * t, z: az + tz * t };
        }
      }
      // (b) stops just short of (or just inside) another street or drive it is not running alongside
      if (!hit && !edge) {
        const a = pts.at(-2), L = Math.hypot(E[0] - a[0], E[1] - a[1]) || 1, ux = (E[0] - a[0]) / L, uz = (E[1] - a[1]) / L;
        let best = null;
        for (const S of cands) for (const o of segsOf(S)) {
          const r = proj(o, E[0], E[1]);
          if (r.d < S.width / 2 + 2.5 && Math.abs(ux * o.tx + uz * o.tz) < 0.9 && (!best || r.d < best.d)) best = { how: "short", S, o, k: pts.length, x: r.px, z: r.pz, d: r.d };
        }
        hit = best;
      }
      // (c) cut off by the edge of the map: straight on to the next street
      if (!hit && edge) {
        const a = pts.at(-2), L = Math.hypot(E[0] - a[0], E[1] - a[1]) || 1, ux = (E[0] - a[0]) / L, uz = (E[1] - a[1]) / L;
        for (const S of cands) for (const o of segsOf(S)) {
          const den = ux * o.tz - uz * o.tx;
          if (Math.abs(den) < 0.3) continue;
          const dx = o.ax - E[0], dz = o.az - E[1], t = (dx * o.tz - dz * o.tx) / den, u = (dx * uz - dz * ux) / den;
          if (t <= 0 || t > 30 || u < 0 || u > o.L) continue;
          if (!hit || t < hit.t) hit = { how: "map edge", S, o, k: pts.length, t, x: E[0] + ux * t, z: E[1] + uz * t };
        }
      }
      if (!hit) continue;
      // keep the points before the crossing, minus those that run on inside the other carriageway
      const keep = pts.slice(0, hit.k);
      const hS = hit.S.width / 2;
      while (keep.length > 1 && back[keep.length - 1] < 25 && distTo(hit.S, ...keep.at(-1)) < 0.8 * hS) keep.pop();
      // the junction node: an existing point of S within 1 m, else a new one
      let X = [Math.round(hit.x * 100) / 100, Math.round(hit.z * 100) / 100];
      const near = hit.S.pts.find((q) => Math.hypot(q[0] - X[0], q[1] - X[1]) < 1);
      if (near) X = near;
      else { hit.S.pts.splice(hit.o.k, 0, X); addNode(X, hit.S); }
      const L0 = Math.hypot(X[0] - keep.at(-1)[0], X[1] - keep.at(-1)[1]);
      if (L0 > 0.3) keep.push(X); else keep[keep.length - 1] = X;
      addNode(X, p);
      p.pts = last ? keep : keep.reverse();
      out.push(`${p.name || p.kind} ${hit.how} ${hit.S.name || hit.S.kind} at ${Math.round(X[0])},${Math.round(X[1])} (${pts.length - keep.length + 1} points dropped)`);
    }
  }
  return [`street ends: ${restored} junction nodes simplify() had dropped put back; ${merged} ramp ends straightened; ${out.length} joined to the road they meet: ${out.join("; ")}`];
}

// Split drives. A lot entrance OSM draws as an in lane and an out lane a few metres apart (one way looping round, or two
// ways) leaves a strip of grass a metre wide between two ribbons where the real drive is one sheet of asphalt
// (street-test section 7, service #975 off East 105th Street at -570,275). closeDriveGaps() widens the facing sides of
// side-by-side drives until they meet when the gap between them is under 1.5 m.
export function closeDriveGaps(paths) {
  const list = paths.filter((p) => p.kind === "service" && !DECK(p) && p.pts.length > 1);
  let n = 0;
  for (const p of list) {
    if (!p.w) p.w = p.pts.flatMap(() => [p.width / 2, p.width / 2]);
    const segs = (q) => q.pts.slice(1).map((b, k) => { const a = q.pts[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; return { q, k: k + 1, ax: a[0], az: a[1], L, tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L }; });
    const near = list.filter((q) => q.pts.some((a) => p.pts.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 40)));
    const gapAt = (x, z, tx, tz, k) => {
      const out = [null, null];
      for (const q of near) for (const s of segs(q)) {
        if (q === p && Math.abs(s.k - k) < 3) continue; // its own next segments
        if (Math.abs(tx * s.tx + tz * s.tz) < 0.87) continue;
        const t = ((x - s.ax) * s.tx + (z - s.az) * s.tz) / s.L;
        if (t < 0 || t > 1) continue;
        const px = s.ax + s.tx * t * s.L, pz = s.az + s.tz * t * s.L, d = Math.hypot(px - x, pz - z);
        const side = -(px - x) * tz + (pz - z) * tx > 0 ? 1 : 0, qs = -(x - s.ax) * s.tz + (z - s.az) * s.tx > 0 ? 1 : 0;
        const qh = q.w ? q.w[(s.k - 1) * 2 + qs] : q.width / 2, gap = d - p.w[k * 2 + side] - qh;
        if (gap > 0.05 && gap < 1.5 && (!out[side] || gap < out[side])) out[side] = gap;
      }
      return out;
    };
    const tan = (k) => { const a = p.pts[Math.max(0, k - 1)], b = p.pts[Math.min(p.pts.length - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
    if (!p.pts.some((q, k) => gapAt(q[0], q[1], ...tan(k), k).some((g) => g))) continue;
    densify(p, 3);
    const add = p.pts.map((q, k) => gapAt(q[0], q[1], ...tan(k), k));
    add.forEach((g, k) => { for (const side of [0, 1]) if (g[side]) p.w[k * 2 + side] = Math.round((p.w[k * 2 + side] + g[side] / 2 + 0.1) * 10) / 10; });
    n++;
  }
  return [`split drives: ${n} drives widened to meet the lane beside them`];
}

// Width steps. Where one piece of a street ends and the next begins (no side street), the two pieces can carry
// different measured widths: a kerb that jumps 2-8 m sideways at a node (street-test section 3). Real kerbs taper.
// taperSteps() meets the two halves of the step at the node and blends each piece back to its own width over
// 5 m per metre of step (15-30 m, at most 70 % of the piece). Runs after fitCarriageways (p.w).
export function taperSteps(paths) {
  const list = paths.filter((p) => STREET(p) && !DECK(p) && p.w && p.pts.length > 1);
  const ends = new Map(), through = new Map();
  for (const p of list) p.pts.forEach((q, j) => {
    const k = key(q), m = j === 0 || j === p.pts.length - 1 ? ends : through;
    (m.get(k) || m.set(k, []).get(k)).push([p, j]);
  });
  const out = [];
  const len = (p) => p.pts.reduce((s, q, k) => s + (k ? Math.hypot(q[0] - p.pts[k - 1][0], q[1] - p.pts[k - 1][1]) : 0), 0);
  for (const [k, e] of ends) {
    if (e.length !== 2 || through.has(k)) continue;
    const [[A], [Bp]] = e;
    if (A === Bp) continue;
    const ja = key(A.pts[0]) === k ? 0 : A.pts.length - 1, jb = key(Bp.pts[0]) === k ? 0 : Bp.pts.length - 1; // (a taper at the other end densified the piece)
    const wa = [A.w[ja * 2], A.w[ja * 2 + 1]], wb = [Bp.w[jb * 2], Bp.w[jb * 2 + 1]];
    // same orientation when one piece ends here and the other starts here
    const same = (ja === 0) !== (jb === 0);
    const dir = (p, j) => { const a = p.pts[j], b = p.pts[j ? j - 1 : 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
    const da = dir(A, ja), db = dir(Bp, jb);
    if (da[0] * db[0] + da[1] * db[1] > -0.7) continue; // pieces meeting at an angle: a corner, not one street
    const wb2 = same ? wb : [wb[1], wb[0]];
    const step = Math.abs(wa[0] + wa[1] - wb[0] - wb[1]);
    if (step < 1.2) continue;
    const mid = [(wa[0] + wb2[0]) / 2, (wa[1] + wb2[1]) / 2];
    for (const [p, j, w0, tgt] of [[A, ja, wa, mid], [Bp, jb, wb, same ? mid : [mid[1], mid[0]]]]) {
      densify(p, 4);
      const N = p.pts.length, jj = j === 0 ? 0 : N - 1, T = Math.min(30, Math.max(15, 5 * step), 0.7 * len(p));
      let s = 0;
      for (let i = 0; i < N; i++) {
        const idx = jj === 0 ? i : N - 1 - i;
        if (i) { const a = p.pts[jj === 0 ? idx - 1 : idx + 1], b = p.pts[idx]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
        if (s >= T) break;
        const f = 1 - s / T, g = f * f * (3 - 2 * f);
        for (const side of [0, 1]) p.w[idx * 2 + side] = Math.round((p.w[idx * 2 + side] + (tgt[side] - w0[side]) * g) * 10) / 10;
      }
    }
    out.push(`${A.name || A.kind} ${(wa[0] + wa[1]).toFixed(1)} / ${(wb[0] + wb[1]).toFixed(1)} m at ${k.split(",").map((v) => Math.round(+v)).join(",")}`);
  }
  return [`width steps: ${out.length} tapered (${out.join("; ")})`];
}

// Lane plans that do not fit. fitWidths measures the asphalt on the land cover; under trees, parked cars or a median
// it can come out narrower than the lanes OSM tags (East 105th Street at the Cleveland Clinic: 5 lanes in 12.3 m).
// fitLanePlans() widens such a street to its lanes at 3.0 m (plus bike, parking and gutters), on the sides that
// fitCarriageways did not pull in against a neighbouring carriageway. Runs last on the widths.
export function fitLanePlans(paths) {
  const W = { p: 2.4, b: 1.6, c: 3.3, y: 0 }, out = [];
  for (const p of paths) {
    if (!STREET(p) || DECK(p) || !p.w || !p._ln || p._ln === "|") continue;
    const t = p._ln.split(" "), nl = t.filter((s) => /^[fr]/.test(s)).length, fixed = t.reduce((s, k) => s + (W[k[0]] ?? 0), 0);
    if (!nl) continue;
    const need = fixed + nl * 3.0 + 0.6;
    if (p.width >= need - 0.05 && p.w.every((v, i) => i % 2 || v + p.w[i + 1] >= need - 0.05)) continue;
    let grown = 0;
    const PL = [...(p._pull || [])].some((i) => i % 2 === 0), PR = [...(p._pull || [])].some((i) => i % 2 === 1);
    for (let k = 0; k < p.pts.length; k++) {
      const l = p.w[k * 2], r = p.w[k * 2 + 1], miss = need - l - r;
      if (miss <= 0.05) continue;
      // a side pulled in anywhere along the piece faces a neighbour all along it
      const pl = PL ? (PR ? p._pull.has(k * 2) : true) : false, pr = PR ? (PL ? p._pull.has(k * 2 + 1) : true) : false;
      if (pl && pr) continue;
      const dl = pl ? 0 : pr ? miss : miss / 2;
      p.w[k * 2] = Math.round((l + dl) * 10) / 10;
      p.w[k * 2 + 1] = Math.round((r + miss - dl) * 10) / 10;
      grown = Math.max(grown, miss);
    }
    const was = p.width;
    p.width = Math.max(p.width, Math.round(need * 10) / 10);
    out.push(`${p.name} "${p._ln}" ${was} -> ${p.width} m`);
  }
  return [`lane plans: ${out.length} streets widened to fit their lanes (${out.join("; ")})`];
}

// Street grades. The ground grid is 5 m, fitted to lidar that still carries a few decimetres of noise, kerb-side banks and
// cut slopes; a road draped on it rises and dips every few metres (street-test section 10: 244 kinks of more than 10 %
// in a metre, up to a 1.5 m notch across Cedar Avenue on Cedar Hill). Real streets are graded: a smooth profile along
// the centre line and a small cross slope. smoothStreetGrades() pulls the grid nodes under and beside every street and
// drive toward that (a Gaussian along the centre line, sigma 6 m on main roads, 5 m on streets, 4 m on drives; the
// cross slope from kerb to kerb, at most 4 %), fading back to the ground 2 grid steps past the kerb. Decks, tunnels
// and covered ways keep their ground. Runs on the terrain grid before ground structures (rail beds and underpasses
// set their own heights after).
export function smoothStreetGrades(H, { cols, rows, STEP, minX, minZ, paths }) {
  const H0 = H.slice();
  const gh = (x, z) => {
    const fx = Math.min(cols - 1.001, Math.max(0, (x - minX) / STEP)), fz = Math.min(rows - 1.001, Math.max(0, (z - minZ) / STEP));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return (H0[j * cols + i] * (1 - u) + H0[j * cols + i + 1] * u) * (1 - v) + (H0[(j + 1) * cols + i] * (1 - u) + H0[(j + 1) * cols + i + 1] * u) * v;
  };
  const sum = new Float64Array(H.length), wsum = new Float64Array(H.length), wmax = new Float64Array(H.length);
  const FADE = 2 * STEP, MAXD = 2;
  let nPaths = 0, moved = 0, worst = 0;
  const big = [];
  for (const p of paths) {
    if (!/^(major|road|service)$/.test(p.kind) || p.pts.length < 2) continue;
    const t = p._t || {};
    if (t.bridge || t.tunnel || t.covered === "yes" || (+t.layer || 0) !== 0 || (p._f || 0) & (4 | 32 | 64)) continue;
    nPaths++;
    // stations every metre: position, tangent, kerb half-widths
    const st = [];
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, az] = p.pts[k - 1], [bx, bz] = p.pts[k], L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L, n = Math.max(1, Math.round(L));
      for (let s = k === 1 ? 0 : 1; s <= n; s++) {
        const f = s / n, w = p.w || null;
        const l = w ? w[k * 2 - 2] + (w[k * 2] - w[k * 2 - 2]) * f : p.width / 2, r = w ? w[k * 2 - 1] + (w[k * 2 + 1] - w[k * 2 - 1]) * f : p.width / 2;
        st.push({ x: ax + (bx - ax) * f, z: az + (bz - az) * f, tx, tz, l, r, s: 0 });
      }
    }
    for (let k = 1; k < st.length; k++) st[k].s = st[k - 1].s + Math.hypot(st[k].x - st[k - 1].x, st[k].z - st[k - 1].z);
    // raw centre profile and cross slope (+ toward the right kerb: offset o = -dx*tz + dz*tx)
    const zc = st.map((q) => gh(q.x, q.z));
    const g = st.map((q) => {
      const zl = gh(q.x + q.tz * q.l, q.z - q.tx * q.l), zr = gh(q.x - q.tz * q.r, q.z + q.tx * q.r);
      return Math.max(-0.04, Math.min(0.04, (zr - zl) / Math.max(1, q.l + q.r)));
    });
    const sig = p.kind === "major" ? 6 : p.kind === "road" ? 5 : 4;
    const smooth = (v) => v.map((_, k) => {
      let a = 0, b = 0;
      for (let m = k; m >= 0 && st[k].s - st[m].s < 3 * sig; m--) { const w = Math.exp(-(((st[k].s - st[m].s) / sig) ** 2) / 2); a += v[m] * w; b += w; }
      for (let m = k + 1; m < st.length && st[m].s - st[k].s < 3 * sig; m++) { const w = Math.exp(-(((st[m].s - st[k].s) / sig) ** 2) / 2); a += v[m] * w; b += w; }
      return a / b;
    });
    const zs = smooth(zc), gs = smooth(g);
    // nearest station per grid node
    const best = new Map();
    st.forEach((q, k) => {
      const R = Math.max(q.l, q.r) + 1 + FADE;
      for (let j = Math.max(0, Math.floor((q.z - R - minZ) / STEP)); j <= Math.min(rows - 1, Math.ceil((q.z + R - minZ) / STEP)); j++)
        for (let i = Math.max(0, Math.floor((q.x - R - minX) / STEP)); i <= Math.min(cols - 1, Math.ceil((q.x + R - minX) / STEP)); i++) {
          const dx = minX + i * STEP - q.x, dz = minZ + j * STEP - q.z, d2 = dx * dx + dz * dz;
          if (d2 > R * R) continue;
          const id = j * cols + i, b = best.get(id);
          if (!b || d2 < b.d2) best.set(id, { d2, k, a: dx * q.tx + dz * q.tz, o: -dx * q.tz + dz * q.tx });
        }
    });
    for (const [id, b] of best) {
      const q = st[b.k];
      if (Math.abs(b.a) > 1.5) continue; // beyond an end of the street
      const e = Math.abs(b.o) - (b.o >= 0 ? q.r : q.l);
      const u = Math.min(1, Math.max(0, (e - 1) / FADE)), w = 1 - u * u * (3 - 2 * u);
      if (w <= 0) continue;
      const oc = Math.max(-q.l, Math.min(q.r, b.o)); // past the kerb the street level holds, then fades to the ground
      // under the carriageway and within a grid step of the kerb (nodes of the triangles under the lanes) the street
      // level wins up to 4 m (a bank or wall node beside the kerb tipped the lanes); farther out a step of 1.5 m or more
      // is a real one (a cut, a wall, a garage ramp) and is left as it is
      const dz = zs[b.k] + gs[b.k] * oc - H0[id], lim = e <= 0.8 * STEP ? 2 * MAXD : MAXD;
      const wd = w * Math.min(1, Math.max(0, (lim - Math.abs(dz)) / 0.5));
      if (wd <= 0) continue;
      sum[id] += (H0[id] + dz) * wd;
      wsum[id] += wd;
      wmax[id] = Math.max(wmax[id], wd);
    }
  }
  for (let id = 0; id < H.length; id++) {
    if (!wsum[id]) continue;
    const v = H0[id] + (sum[id] / wsum[id] - H0[id]) * wmax[id];
    if (Math.abs(v - H0[id]) > 0.02) moved++;
    worst = Math.max(worst, Math.abs(v - H0[id]));
    if (Math.abs(v - H0[id]) > 0.6) big.push([Math.abs(v - H0[id]), minX + (id % cols) * STEP, minZ + Math.floor(id / cols) * STEP]);
    H[id] = v;
  }
  return [`street grades: ${nPaths} streets and drives smoothed along their centre lines; ${moved} grid nodes moved over 2 cm, at most ${worst.toFixed(2)} m; ${big.length} over 0.6 m`, ...clusters(big)];
}

// the largest moves, grouped within 25 m (for the build log)
function clusters(big) {
  big.sort((a, b) => b[0] - a[0]);
  const out = [];
  for (const [d, x, z] of big) {
    const c = out.find((q) => Math.hypot(q.x - x, q.z - z) < 25);
    if (c) c.n++;
    else out.push({ d, x, z, n: 1 });
  }
  return out.slice(0, 8).map((c) => `  ${c.d.toFixed(2)} m at ${c.x.toFixed(0)},${c.z.toFixed(0)} (${c.n} nodes over 0.6 m)`);
}
