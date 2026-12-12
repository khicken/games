// Street furniture and public art from OSM point features, for src/game/data/campus-street.ts.
// Called at the end of build-campus.mjs with its placement helpers. Everything here is optional dressing: the game
// draws it in world-street.ts (signals, cars, phones, fences, banners, storefronts) and world-art.ts (sculptures).
//
// Sources: OSM tourism=artwork / historic=memorial|monument, highway=traffic_signals, emergency=phone,
// amenity=parking (surface lots), barrier=fence|wall|hedge|bollard, leisure=picnic_table|outdoor_seating,
// amenity=post_box|clock, emergency=fire_hydrant, man_made=flagpole, shop / food amenities with a name.

import { writeFileSync } from "node:fs";
import { overpass } from "./campus-net.mjs";

export async function buildStreet(ctx) {
  const { BOX, xz, inB, paths, inBuilding, pathClear, nearestPath, treeNear, props, buildings, OUT, segDist, pip, hash01 } = ctx;
  const F = `${BOX.s - 0.001},${BOX.w - 0.001},${BOX.n + 0.001},${BOX.e + 0.001}`;
  const Q = `[out:json][timeout:180];(node["highway"~"traffic_signals"](${F});node["tourism"="artwork"](${F});node["historic"](${F});node["barrier"~"bollard"](${F});node["man_made"="flagpole"](${F});node["emergency"~"phone|fire_hydrant"](${F});node["amenity"~"post_box|clock|restaurant|cafe|fast_food|bar|bank|ice_cream|pharmacy|pub"](${F});node["shop"](${F});node["leisure"~"picnic_table|outdoor_seating"](${F});way["amenity"="parking"](${F});way["barrier"~"^(fence|wall|hedge|bollard)$"](${F}););out body;>;out skel qt;`;
  const osm = await overpass(Q);
  const nodes = new Map(), ways = [];
  for (const e of osm.elements) {
    if (e.type === "node") { if (!nodes.get(e.id)?.tags) nodes.set(e.id, e); }
    else if (e.type === "way" && e.tags) ways.push(e);
  }
  const wayXZ = (w) => w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => xz(n.lat, n.lon));
  const faceYaw = (dx, dz) => Math.atan2(-dx, -dz); // local -z points along (dx, dz)
  const r2 = (v) => Math.round(v * 100) / 100;
  const r1 = (v) => Math.round(v * 10) / 10;
  const isRoad = (p) => p.kind === "major" || p.kind === "road";
  const notRail = (p) => p.kind !== "rail";

  // ---------------------------------------------------------------------------------------------
  // Public art: one archetype per piece, chosen from its name and tags.
  const ZOD = /^(Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces)$/;
  function artKind(t) {
    const n = t.name || "";
    if (t.artwork_type === "mural" || /^(yes|district)$/.test(t.historic || "")) return null;
    if (/^(face|bench)$/.test(t.memorial || "") || /Sculpture (Park|Garden)/.test(n)) return null; // on a wall / a real bench / an area label
    if (/Thinker/.test(n)) return "thinker";
    if (/Steggie/.test(n)) return "stego";
    if (/Painted Rock|Forever in Our Hearts/.test(n)) return "painted";
    if (/Judy's Hand/.test(n)) return "hand";
    if (/Acrobats/.test(n)) return "acrobats";
    if (/Alphabet/.test(n)) return "letters";
    if (/Spitball|^Source$/.test(n)) return "smith";
    if (/Whale Tail/.test(n)) return "whale";
    if (/Sundial/.test(n)) return "sundial";
    if (/^Lion$/.test(n)) return "lion";
    if (ZOD.test(n)) return "zodiac";
    if (/Rock Carvings/.test(n)) return "carving";
    if (/^(stone|rock)$/.test(t.memorial || "") || /Rocks?\b/.test(n)) return "boulder";
    if (/^(plaque|stele)$/.test(t.memorial || "") || /^(Army|Navy|Air Force|Marine Corps|Coast Guard)$/.test(n) || /Memorial Monument|Alumni Wall|McDog|Family$/.test(n)) return "stele";
    if (t.artwork_type === "statue" || t.memorial === "statue" || /Statue|Columbus|Colavito|Kosciuszko|Confucius|Night Passing|Mermaids/.test(n)) return "figure";
    if (t.historic === "memorial" || t.historic === "monument") return t.memorial === "sculpture" ? "abstract" : "stele";
    if (t.tourism === "artwork") return "abstract";
    return null;
  }
  const art = [];
  for (const n of nodes.values()) {
    const t = n.tags;
    if (!t || !(t.tourism === "artwork" || t.historic)) continue;
    const k = artKind(t);
    if (!k) continue;
    let [x, z] = xz(n.lat, n.lon);
    if (!inB(x, z, -2)) continue;
    if (inBuilding(x, z, 0) && k !== "painted") continue; // indoor pieces (lobby sculptures)
    let yaw;
    if (k === "thinker") yaw = faceYaw(0, 1); // on the south steps of the 1916 building, looking out over Wade Lagoon
    else {
      const np = nearestPath(x, z, 30, notRail);
      yaw = np && np.d > 0.3 ? faceYaw(np.qx - x, np.qz - z) : 0;
      // sitting on a walk: step it off to the side the node leans toward
      if (np && np.d < np.p.width / 2 + 0.8 && !/zodiac|stele/.test(k)) {
        const L = Math.hypot(np.dx, np.dz) || 1;
        let nx = -np.dz / L, nz = np.dx / L;
        if ((x - np.qx) * nx + (z - np.qz) * nz < 0) (nx = -nx), (nz = -nz);
        const off = np.p.width / 2 + (k === "hand" ? 4 : k === "stego" ? 3.5 : 1.6);
        x = np.qx + nx * off;
        z = np.qz + nz * off;
        yaw = faceYaw(-nx, -nz);
      }
    }
    art.push({ k, x: r1(x), z: r1(z), y: r2(yaw), n: t.name, v: Math.floor(hash01(n.id % 1e9) * 4), m: t.material });
  }
  // OSM keeps a second "Painted Rock" node at the old spot (2014-2018); the class-gift memorial rock between them is
  // the one students paint. Keep the painted rocks apart by 60 m at least.
  for (let i = art.length - 1; i >= 0; i--) if (art[i].k === "painted" && art.some((a, j) => j < i && a.k === "painted" && Math.hypot(a.x - art[i].x, a.z - art[i].z) < 60)) art.splice(i, 1);

  // CWRU letters (2025): 8 ft blue C-W-R-U on a 38 ft base by the Euclid / Adelbert end of the Binary Walkway, on the
  // lawn behind Euclid's sidewalk, parallel to the street and facing it. Placed by hand: sources say "along the Binary
  // Walkway" and "on a busy part of Euclid" and no aerial shows them yet, so the exact spot on the corner is a guess.
  art.push({ k: "cwru", x: -83.4, z: -182.8, y: 0.85, n: "CWRU" });
  const ac = {};
  for (const a of art) ac[a.k] = (ac[a.k] || 0) + 1;
  console.log("  art", ac);

  // ---------------------------------------------------------------------------------------------
  // Traffic signals: cluster the OSM signal nodes per intersection, find the road legs, and put a mast-arm pole on the
  // far right corner of every approach, the arm reaching over the lanes, with the cross street's name sign.
  function segX(a, b, c, d) {
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    return t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02 ? [[a[0] + r[0] * t, a[1] + r[1] * t], 0] : null;
  }
  // how far (x, z) lies inside a carriageway (> 0 inside), on the fitted kerb widths (p.w: left, right per point)
  const carriage = paths.filter((p) => (isRoad(p) || p.kind === "service") && !(p._f & 4));
  const inRoad = (x, z) => {
    let m = -Infinity;
    for (const p of carriage)
      for (let k = 1; k < p.pts.length; k++) {
        const [ax, az] = p.pts[k - 1], ex = p.pts[k][0] - ax, ez = p.pts[k][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(ax + ex * t - x, az + ez * t - z);
        if (d > 30) continue;
        const hw = p.w ? Math.max(p.w[k * 2 - 2], p.w[k * 2 - 1]) * (1 - t) + Math.max(p.w[k * 2], p.w[k * 2 + 1]) * t : p.width / 2;
        m = Math.max(m, hw - d);
      }
    return m;
  };
  const onWalk = (x, z) => { const w = nearestPath(x, z, 8, (p) => p.kind !== "rail" && !isRoad(p) && p.kind !== "service"); return !!w && w.d < w.p.width / 2 + 0.3; };
  let pushed = 0, dropped = 0;
  const sig = [];
  for (const n of nodes.values()) if (n.tags?.highway === "traffic_signals") { const p = xz(n.lat, n.lon); if (inB(p[0], p[1], -5)) sig.push(p); }
  const clusters = [];
  for (const p of sig) {
    const c = clusters.find((c) => Math.hypot(c.x - p[0], c.z - p[1]) < 35);
    if (c) { c.n++; c.x += (p[0] - c.x) / c.n; c.z += (p[1] - c.z) / c.n; } else clusters.push({ x: p[0], z: p[1], n: 1 });
  }
  const roads = paths.filter((p) => isRoad(p) || (p.kind === "service" && p.width >= 5));
  const poles = [];
  for (const cl of clusters) {
    // centre: the road crossing nearest the cluster
    let c = null, cd = 30;
    const near = roads.filter((p) => p.pts.some((q, i) => i && segDist(cl.x, cl.z, p.pts[i - 1][0], p.pts[i - 1][1], q[0], q[1])[0] < 30));
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      const A = near[i], B = near[j];
      if (A.name && A.name === B.name) continue;
      for (let a = 1; a < A.pts.length; a++) for (let b = 1; b < B.pts.length; b++) {
        const X = segX(A.pts[a - 1], A.pts[a], B.pts[b - 1], B.pts[b]);
        if (!X) continue;
        const d = Math.hypot(X[0][0] - cl.x, X[0][1] - cl.z);
        if (d < cd) (cd = d), (c = X[0]);
      }
    }
    if (!c) continue;
    // legs: walk each nearby road 16 m out from the centre in both directions
    const legs = [];
    for (const p of near) {
      let bi = -1, bt = 0, bd = 4;
      for (let i = 1; i < p.pts.length; i++) {
        const [d, qx, qz] = segDist(c[0], c[1], p.pts[i - 1][0], p.pts[i - 1][1], p.pts[i][0], p.pts[i][1]);
        if (d < bd) { bd = d; bi = i; const L = Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]) || 1; bt = Math.hypot(qx - p.pts[i - 1][0], qz - p.pts[i - 1][1]) / L; }
      }
      if (bi < 0) continue;
      for (const dir of [1, -1]) {
        // point 16 m along the polyline
        let rem = 16, i = bi, x = p.pts[bi - 1][0] + (p.pts[bi][0] - p.pts[bi - 1][0]) * bt, z = p.pts[bi - 1][1] + (p.pts[bi][1] - p.pts[bi - 1][1]) * bt;
        let k = dir > 0 ? bi : bi - 1;
        while (rem > 0 && k >= 0 && k < p.pts.length) {
          const [nx, nz] = p.pts[k], L = Math.hypot(nx - x, nz - z);
          if (L >= rem) { x += ((nx - x) * rem) / L; z += ((nz - z) * rem) / L; rem = 0; break; }
          rem -= L; x = nx; z = nz; k += dir;
        }
        void i;
        const L = Math.hypot(x - c[0], z - c[1]);
        if (L < 8) continue;
        const u = [(x - c[0]) / L, (z - c[1]) / L];
        const dup = legs.find((l) => l.u[0] * u[0] + l.u[1] * u[1] > 0.85);
        if (dup) { if (p.width > dup.w) Object.assign(dup, { u, w: p.width, name: p.name, p }); continue; }
        legs.push({ u, w: p.width, name: p.name, p });
      }
    }
    if (legs.length < 2) continue;
    for (const l of legs) {
      // the street being crossed: the widest leg that is not this road
      const cross = legs.filter((o) => o !== l && o.name !== l.name && Math.abs(o.u[0] * l.u[0] + o.u[1] * l.u[1]) < 0.7).sort((a, b) => b.w - a.w)[0];
      const hc = cross ? cross.w / 2 : 5;
      // traffic arrives along -u; its right is (uz, -ux); the far-side pole sits across the intersection on that right
      const rx = l.u[1], rz = -l.u[0];
      let x = c[0] - l.u[0] * (hc + 2.2) + rx * (l.w / 2 + 1.3), z = c[1] - l.u[1] * (hc + 2.2) + rz * (l.w / 2 + 1.3);
      // a split or flared junction is wider than the two legs: step out to the right, back off the carriageway (a
      // metre past the kerb) and off the walks, and lengthen the arm to match; dropped if 8 m does not do it
      let best = null;
      for (let back = 0; back <= 10; back += 0.5)
        for (let side = 0; side <= 8; side += 0.5) {
          if (best && back + side >= best[0] + best[1]) break;
          const px = x - l.u[0] * back + rx * side, pz = z - l.u[1] * back + rz * side;
          if (inRoad(px, pz) <= -1 && !onWalk(px, pz) && !inBuilding(px, pz, 0.6)) best = [back, side];
        }
      if (!best) { dropped++; continue; }
      const push = best[1];
      if (best[0] || push) pushed++;
      x += -l.u[0] * best[0] + rx * push;
      z += -l.u[1] * best[0] + rz * push;
      if (inBuilding(x, z, 0.6)) continue;
      const arm = Math.max(3.5, Math.min(13, l.w * 0.62 + push));
      poles.push({ x: r1(x), z: r1(z), y: r2(faceYaw(l.u[0], l.u[1])), a: r1(arm), h: Math.max(1, Math.min(3, Math.round(l.w / 4.5))), n: cross?.name });
    }
  }
  // poles sharing a corner: keep one
  for (let i = poles.length - 1; i >= 0; i--) if (poles.some((p, j) => j < i && Math.hypot(p.x - poles[i].x, p.z - poles[i].z) < 2.5)) poles.splice(i, 1);
  console.log(`  signals: ${sig.length} OSM nodes -> ${clusters.length} intersections, ${poles.length} mast-arm poles (${pushed} stepped off the carriageway or a walk, ${dropped} with no room)`);

  // ---------------------------------------------------------------------------------------------
  // Point furniture
  const pts = { phone: [], table: [], cafe: [], postbox: [], hydrant: [], flag: [], clock: [], bollard: [] };
  for (const n of nodes.values()) {
    const t = n.tags;
    if (!t) continue;
    const [x, z] = xz(n.lat, n.lon);
    if (!inB(x, z, -2)) continue;
    const kind = t.emergency === "phone" ? "phone" : t.leisure === "picnic_table" ? "table" : t.leisure === "outdoor_seating" ? "cafe" : t.amenity === "post_box" ? "postbox" : t.emergency === "fire_hydrant" ? "hydrant" : t.man_made === "flagpole" ? "flag" : t.amenity === "clock" && t.support !== "wall_mounted" ? "clock" : t.barrier === "bollard" ? "bollard" : null;
    if (!kind) continue;
    if (inBuilding(x, z, kind === "phone" ? 0.4 : 0.1)) continue; // wall-mounted call boxes and indoor seating
    if (!pathClear(x, z, kind === "bollard" ? -0.6 : 0.2) && kind !== "bollard") {
      // nudge off the walk / road
      const np = nearestPath(x, z, 20, notRail);
      if (!np) continue;
      const L = Math.hypot(np.dx, np.dz) || 1;
      let nx = -np.dz / L, nz = np.dx / L;
      if ((x - np.qx) * nx + (z - np.qz) * nz < 0) (nx = -nx), (nz = -nz);
      const X = np.qx + nx * (np.p.width / 2 + 0.7), Z = np.qz + nz * (np.p.width / 2 + 0.7);
      if (inBuilding(X, Z, 0.2) || !pathClear(X, Z, 0.1)) continue;
      pts[kind].push([r1(X), r1(Z), r2(faceYaw(-nx, -nz))]);
      continue;
    }
    const np = nearestPath(x, z, 20, notRail);
    pts[kind].push([r1(x), r1(z), r2(np && np.d > 0.2 ? faceYaw(np.qx - x, np.qz - z) : 0)]);
  }
  // fire hydrants every ~90 m along streets (OSM maps a handful); Cleveland's are on the curb line
  {
    const have = pts.hydrant.slice();
    for (const p of paths) {
      if (!isRoad(p) || p._f & 8) continue;
      let acc = 40;
      for (let i = 1; i < p.pts.length; i++) {
        const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.01) continue;
        const nx = -(bz - az) / L, nz = (bx - ax) / L;
        for (let s = acc; s < L; s += 90) {
          const side = hash01(Math.round(ax * 7 + s * 3)) < 0.5 ? 1 : -1;
          const x = ax + ((bx - ax) * s) / L + nx * side * (p.width / 2 + 0.6), z = az + ((bz - az) * s) / L + nz * side * (p.width / 2 + 0.6);
          if (!inB(x, z, -5) || inBuilding(x, z, 0.5) || !pathClear(x, z, 0.15) || have.some((h) => Math.hypot(h[0] - x, h[1] - z) < 50)) continue;
          const h = [r1(x), r1(z), r2(faceYaw(-nx * side, -nz * side))];
          pts.hydrant.push(h);
          have.push(h);
        }
        acc = ((acc - L) % 90 + 90) % 90;
      }
    }
  }
  console.log("  points", Object.fromEntries(Object.entries(pts).map(([k, v]) => [k, v.length])));

  // ---------------------------------------------------------------------------------------------
  // Fences, garden walls, hedges, bollard lines: 2 m pieces along the OSM line, with gaps where a walk or road crosses.
  const seg = [];
  const BK = ["iron", "chain", "wood", "wall", "hedge", "bollard"];
  for (const w of ways) {
    const t = w.tags;
    if (!t.barrier || !/^(fence|wall|hedge|bollard)$/.test(t.barrier)) continue;
    const ft = `${t.fence_type || ""} ${t.material || ""}`;
    const k = t.barrier === "hedge" ? 4 : t.barrier === "bollard" ? 5 : t.barrier === "wall" ? 3 : /chain/.test(ft) ? 1 : /wood/.test(ft) ? 2 : 0;
    if (/construction/.test(ft)) continue;
    if (w.id === 1345169722) continue; // chain link round the 2025-26 works by the Michelson-Morley fountain: gone in the Fall 2026 county aerial
    let h = parseFloat(t.height);
    if (!(h > 0.3 && h < 5)) h = [1.5, 2.0, 1.5, 1.0, 1.3, 0.9][k];
    const r = wayXZ(w);
    for (let i = 1; i < r.length; i++) {
      const [ax, az] = r[i - 1], [bx, bz] = r[i], L = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(L / 2));
      for (let j = 0; j < n; j++) {
        const x0 = ax + ((bx - ax) * j) / n, z0 = az + ((bz - az) * j) / n, x1 = ax + ((bx - ax) * (j + 1)) / n, z1 = az + ((bz - az) * (j + 1)) / n;
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
        if (!inB(mx, mz, -1) || inBuilding(mx, mz, 0.15)) continue;
        if (k !== 5 && !pathClear(mx, mz, 0.4)) continue; // a walk or road runs through: leave the gap
        seg.push(r2(x0), r2(z0), r2(x1), r2(z1), k, r1(h));
      }
    }
  }
  // Building sites fenced off in December 2026 (OSM landuse=construction): chain link, gates left where a walk crosses.
  for (const ring of ctx.sites || []) for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2));
    for (let j = 0; j < n; j++) {
      const x0 = ax + ((bx - ax) * j) / n, z0 = az + ((bz - az) * j) / n, x1 = ax + ((bx - ax) * (j + 1)) / n, z1 = az + ((bz - az) * (j + 1)) / n;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (!inB(mx, mz, -1) || inBuilding(mx, mz, 0.15) || !pathClear(mx, mz, 0.4)) continue;
      seg.push(r2(x0), r2(z0), r2(x1), r2(z1), 1, 2.4);
    }
  }
  console.log(`  barriers: ${seg.length / 6} pieces`);

  // ---------------------------------------------------------------------------------------------
  // Parked cars in surface lots: stalls 2.6 x 5.3 m in back-to-back rows with 6.5 m aisles, aligned to the lot's
  // longest edge, kept clear of aisles mapped as service ways, trees and buildings. About two thirds full.
  const cars = [];
  for (const w of ways) {
    const t = w.tags;
    if (t.amenity !== "parking" || /multi-storey|underground|rooftop|street_side|lane/.test(t.parking || "")) continue;
    const ring = wayXZ(w);
    if (ring.length < 4) continue;
    let le = 0, ang = 0;
    for (let i = 1; i < ring.length; i++) { const L = Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]); if (L > le) (le = L), (ang = Math.atan2(ring[i][1] - ring[i - 1][1], ring[i][0] - ring[i - 1][0])); }
    const ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const [x, z] of ring) { const s = x * ux + z * uz, tt = x * vx + z * vz; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, tt); t1 = Math.max(t1, tt); }
    if ((s1 - s0) * (t1 - t0) > 60000) continue;
    const full = /private|permit|customers/.test(t.access || "") ? 0.78 : 0.62;
    const inside = (x, z) => pip(x, z, ring);
    const PERIOD = 5.3 * 2 + 6.5;
    for (let tt = t0 + 1.2 + 2.65; tt < t1 - 2.6; tt += PERIOD) {
      for (const [dt, nose] of [[0, -1], [5.3, 1]]) {
        const tc = tt + dt;
        if (tc > t1 - 2.6) continue;
        for (let s = s0 + 1.5 + 1.3; s < s1 - 1.3; s += 2.6) {
          const x = ux * s + vx * tc, z = uz * s + vz * tc;
          // all four corners of the car inside the lot
          let ok = true;
          for (const [a, b] of [[-1, -2.5], [1, -2.5], [1, 2.5], [-1, 2.5]]) if (!inside(x + ux * a + vx * b, z + uz * a + vz * b)) { ok = false; break; }
          if (!ok || inBuilding(x, z, 2.2) || !pathClear(x, z, 2.2) || treeNear(x, z, 1.8)) continue;
          const hsh = hash01(Math.round(x * 31 + z * 17));
          if (hsh > full) continue;
          const nose2 = hash01(Math.round(x * 13 - z * 29)) < 0.2 ? -nose : nose;
          const yaw = faceYaw(vx * nose2, vz * nose2);
          cars.push(r1(x), r1(z), r2(yaw), Math.floor(hash01(Math.round(x * 5 + z * 11)) * 1000));
        }
      }
    }
  }
  console.log(`  parked cars: ${cars.length / 4}`);

  // ---------------------------------------------------------------------------------------------
  // CWRU light-pole banners on the street lamps along campus roads (the 2025 "CWRU Blue" banners on major routes).
  const banners = [];
  const core = (x, z) => x > -480 && x < 420 && z > -1080 && z < 520;
  for (const p of props) {
    if (p.kind !== "lamp" || !core(p.x, p.z)) continue;
    const np = nearestPath(p.x, p.z, 7, isRoad);
    if (!np || !np.p.name || np.p._f & 8) continue;
    banners.push(r1(p.x), r1(p.z), r2(Math.atan2(-(np.qz - p.z), np.qx - p.x)));
  }
  console.log(`  banners: ${banners.length / 3}`);

  // ---------------------------------------------------------------------------------------------
  // Storefront signs and awnings: named shops, cafes and restaurants, on the nearest wall facing open ground.
  const shops = [];
  const bAll = buildings.filter((b) => !b.minHeight);
  for (const n of nodes.values()) {
    const t = n.tags;
    if (!t?.name || !(t.shop || /^(restaurant|cafe|fast_food|bar|bank|ice_cream|pharmacy|pub)$/.test(t.amenity || ""))) continue;
    const [x, z] = xz(n.lat, n.lon);
    if (!inB(x, z, -5)) continue;
    let best = null;
    for (const b of bAll) {
      const r = b.poly;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const L = Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]);
        if (L < 4) continue;
        const [d, qx, qz] = segDist(x, z, r[j][0], r[j][1], r[i][0], r[i][1]);
        if (d > 25 || (best && d >= best.d)) continue;
        // outward normal: the side away from the footprint
        let nx = -(r[i][1] - r[j][1]) / L, nz = (r[i][0] - r[j][0]) / L;
        if (pip(qx + nx * 0.5, qz + nz * 0.5, r)) (nx = -nx), (nz = -nz);
        if (inBuilding(qx + nx * 2.5, qz + nz * 2.5, 0)) continue;
        // keep the sign on the wall segment, away from the corners
        const tq = Math.hypot(qx - r[j][0], qz - r[j][1]);
        const tc = Math.max(2.2, Math.min(L - 2.2, tq));
        const X = r[j][0] + ((r[i][0] - r[j][0]) * tc) / L, Z = r[j][1] + ((r[i][1] - r[j][1]) * tc) / L;
        // the face must look at a street or walk within 20 m
        if (!nearestPath(X + nx * 6, Z + nz * 6, 20, notRail)) continue;
        best = { d, x: X, z: Z, nx, nz, h: b.height };
      }
    }
    if (!best || best.h < 3.5) continue;
    if (shops.some((s) => Math.hypot(s.x - best.x, s.z - best.z) < 6)) continue;
    shops.push({ x: r2(best.x + best.nx * 0.05), z: r2(best.z + best.nz * 0.05), y: r2(faceYaw(best.nx, best.nz)), n: t.name.slice(0, 28), c: Math.floor(hash01(n.id % 1e9) * 6) });
  }
  console.log(`  storefronts: ${shops.length}`);

  // ---------------------------------------------------------------------------------------------
  const RAW = { art, poles, pts, seg, bk: BK, cars, banners, shops };
  const src = `// GENERATED by scripts/build-campus.mjs (campus-street.mjs) from OpenStreetMap (© OpenStreetMap contributors, ODbL).
// Do not edit by hand. Street furniture and public art; drawn by world-street.ts and world-art.ts.

/* eslint-disable */
export type ArtKind = "thinker" | "stego" | "painted" | "hand" | "acrobats" | "letters" | "smith" | "whale" | "sundial" | "lion" | "zodiac" | "carving" | "boulder" | "stele" | "figure" | "abstract" | "cwru";
export interface StreetData {
  /** Sculptures, statues and memorials. y = yaw (local -z faces the viewer), v = variant 0..3. */
  art: { k: ArtKind; x: number; z: number; y: number; n?: string; v?: number; m?: string }[];
  /** Mast-arm signal poles: arm length a (along local +x), h signal heads facing local -z, n = cross street name. */
  poles: { x: number; z: number; y: number; a: number; h: number; n?: string }[];
  /** Point furniture [x, z, yaw]. */
  pts: Record<"phone" | "table" | "cafe" | "postbox" | "hydrant" | "flag" | "clock" | "bollard", [number, number, number][]>;
  /** Barrier pieces, flat [x0, z0, x1, z1, kind, height] with kind an index of bk. */
  seg: number[];
  bk: string[];
  /** Parked cars, flat [x, z, yaw, seed 0..999]. */
  cars: number[];
  /** Lamp posts carrying CWRU banners, flat [x, z, yaw] (local +x points at the road). */
  banners: number[];
  /** Storefront signs on walls: y = yaw (local -z out of the wall), c = color seed. */
  shops: { x: number; z: number; y: number; n: string; c: number }[];
}
export const STREET: StreetData = JSON.parse(${JSON.stringify(JSON.stringify(RAW))});
`;
  writeFileSync(OUT, src);
  console.log(`wrote ${OUT} (${(src.length / 1024).toFixed(0)} KB)`);
}
