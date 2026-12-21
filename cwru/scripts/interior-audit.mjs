// Walk every interior without a player: flood fill from the doors on the real colliders, then look for places that just
// stop. interior-test.mjs runs it; alone: node scripts/interior-audit.mjs http://localhost:PORT/cwru [name filter]
// What it lists, per building:
//   end    a corridor that ends in a bare wall (no window, board, door or turn)
//   door   a door, lift or glass doors drawn with no way out and no "locked" note by it, or a side door into a closed-off room
//   gap    a doorway with nothing to walk into on one side
//   fall   an edge you can step off and drop more than 1.3 m
//   stair  stairs without a floor to step off onto, or that lead to less than 6 m2
//   shut   floor you can see but not reach; Builder.offLimits() marks the ones that are meant to be (a stage, a balcony)
//   void   a spot where you look out of the model into nothing
import { pathToFileURL } from "node:url";

/** Runs in the page. Returns { title, plan, issues: [kind, x, z, y, note][] } or null. */
export function auditRoom(bid) {
  const it = window.__cwru.interiors.audit(bid);
  if (!it) return null;
  const issues = [];
  const { x0, x1, d, H, boxes, marks, exits, stations } = it;
  const wet = (x, z) => (it.water ?? []).some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1); // a drop into a pool is a way in
  const S = 0.25, R = 0.28, TALL = 1.7, UP = 0.45;
  const nx = Math.round((x1 - x0) / S), nz = Math.round(d / S);
  const X = (i) => x0 + (i + 0.5) * S, Z = (j) => (j + 0.5) * S;
  // ---- colliders in 2 m bins
  const bins = new Map(), bk = (a, b) => a * 512 + b;
  for (const c of boxes) {
    if (c.y1 - c.y0 > 60) continue;
    for (let a = Math.floor((Math.max(c.x0, x0 - 2) - 0.5) / 2); a <= Math.floor((Math.min(c.x1, x1 + 2) + 0.5) / 2); a++)
      for (let b = Math.floor((Math.max(c.z0, -2) - 0.5) / 2); b <= Math.floor((Math.min(c.z1, d + 2) + 0.5) / 2); b++) {
        const k = bk(a + 200, b + 200);
        if (!bins.has(k)) bins.set(k, []);
        bins.get(k).push(c);
      }
  }
  const none = [];
  const at = (x, z) => bins.get(bk(Math.floor(x / 2) + 200, Math.floor(z / 2) + 200)) ?? none;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const top = (c, x, z) => {
    if (!c.ramp) return c.y1;
    const t = c.ramp.axis === "x" ? (x - c.x0) / (c.x1 - c.x0) : (z - c.z0) / (c.z1 - c.z0);
    return c.ramp.a + (c.ramp.b - c.ramp.a) * clamp(t, 0, 1);
  };
  const floorAt = (x, z, y) => {
    let f = -99;
    for (const c of at(x, z)) {
      const t = top(c, x, z);
      if (t > y + UP || t <= f) continue;
      const dx = x - clamp(x, c.x0, c.x1), dz = z - clamp(z, c.z0, c.z1);
      if (dx * dx + dz * dz > 0.0081) continue;
      f = t;
    }
    return f;
  };
  const blocked = (x, z, y, r = R) => {
    for (const c of at(x, z)) {
      if (y + TALL <= c.y0 || y >= top(c, x, z) - UP) continue;
      const dx = x - clamp(x, c.x0, c.x1), dz = z - clamp(z, c.z0, c.z1);
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  };
  // ---- flood fill on foot
  const seen = new Map(); // cell -> floor heights reached
  const falls = [];
  const q = [];
  const had = (i, j, y, tol = 0.3) => (seen.get(i * 4096 + j) ?? none).some((v) => Math.abs(v - y) < tol);
  const push = (i, j, y) => {
    if (i < 0 || j < 0 || i >= nx || j >= nz || had(i, j, y, 0.12)) return;
    const k = i * 4096 + j;
    if (!seen.has(k)) seen.set(k, []);
    seen.get(k).push(y);
    q.push([i, j, y]);
  };
  // from the main door first; a side door that only reaches a room of its own is a fault
  let n = 0;
  const lost = [];
  exits.forEach((e, k) => {
    const x = e.x + e.nx * 1.2, z = e.z + e.nz * 1.2, i = Math.floor((x - x0) / S), j = Math.floor(z / S), y = floorAt(x, z, e.y + 0.1);
    if (k && !had(i, j, y)) lost.push([e, q.length]);
    push(i, j, y);
    fill();
    if (lost.length && lost[lost.length - 1][0] === e) lost[lost.length - 1][1] = q.length - lost[lost.length - 1][1];
  });
  function fill() { for (; n < q.length && n < 400000; n++) {
    const [i, j, y] = q[n];
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const I = i + a, J = j + b;
      if (I < 0 || J < 0 || I >= nx || J >= nz) continue;
      const x = X(I), z = Z(J);
      if (blocked(x, z, y)) continue;
      const f = floorAt(x, z, y);
      if (y - f > 1.3) {
        if (!wet(x, z)) falls.push([x, z, y, f]);
        continue;
      }
      if (blocked(x, z, f)) continue;
      push(I, J, f);
    }
  } }
  const reached = (x, z, y, tol = 0.35, near = 2) => {
    const i = Math.floor((x - x0) / S), j = Math.floor(z / S);
    for (let a = -near; a <= near; a++) for (let b = -near; b <= near; b++) if (had(i + a, j + b, y, tol)) return true;
    return false;
  };
  // ---- fall: one line per 3 m
  const said = new Set();
  const once = (kind, x, z, y, note, g = 3) => {
    const k = `${kind}${Math.round(x / g)},${Math.round(z / g)},${Math.round(y / 2)}`;
    if (said.has(k)) return;
    said.add(k);
    issues.push([kind, +x.toFixed(1), +z.toFixed(1), +y.toFixed(1), note]);
  };
  for (const [e, c] of lost) issues.push(["door", +e.x.toFixed(1), +e.z.toFixed(1), e.y, `side door opens on ${(c * S * S).toFixed(0)} m2 cut off from the rest`]);
  for (const [x, z, y, f] of falls) once("fall", x, z, y, `drops ${(y - f).toFixed(1)} m`);
  // ---- stairs
  for (const c of boxes) {
    if (!c.ramp || c.y1 - c.y0 < 0.8 || wet((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2)) continue; // a pool's sloped bottom is no stair
    const ax = c.ramp.axis === "x", upHi = c.ramp.b > c.ramp.a, mx = (c.x0 + c.x1) / 2, mz = (c.z0 + c.z1) / 2;
    const end = (hi, o) => (ax ? [hi ? c.x1 + o : c.x0 - o, mz] : [mx, hi ? c.z1 + o : c.z0 - o]);
    const [tx, tz] = end(upHi, 0.6), [lx, lz] = end(!upHi, 0.6), yt = Math.max(c.ramp.a, c.ramp.b);
    if (!reached(lx, lz, c.y0, 0.4)) issues.push(["stair", +lx.toFixed(1), +lz.toFixed(1), c.y0, "cannot get on at the bottom"]);
    if (!reached(tx, tz, yt, 0.4)) issues.push(["stair", +tx.toFixed(1), +tz.toFixed(1), yt, "no floor at the top"]);
    else {
      let n = 0;
      for (const v of seen.values()) if (v.some((y) => Math.abs(y - yt) < 0.4)) n++;
      if (n * S * S < 6) issues.push(["stair", +tx.toFixed(1), +tz.toFixed(1), yt, `leads to ${(n * S * S).toFixed(1)} m2`]);
    }
  }
  // ---- drawn doors and doorways
  const N = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  for (const m of marks) {
    const [ux, uz] = N[m.dir], x = m.x + ux * 0.8, z = m.z + uz * 0.8;
    if (m.k === "door" || m.k === "lift" || m.k === "glass") {
      if (exits.some((e) => Math.hypot(e.x - m.x, e.z - m.z) < 1.6 && Math.abs(e.y - m.y) < 1)) continue;
      if (!reached(x, z, m.y, 0.5, 3)) continue; // out of reach: scenery
      if (stations.some((s) => s.door && Math.hypot(s.x - m.x, s.z - m.z) < 1.8 && Math.abs(s.y - m.y) < 1)) continue;
      issues.push(["door", +m.x.toFixed(1), +m.z.toFixed(1), m.y, `${m.k} does nothing`]);
    } else if (m.k === "gap") {
      const a = reached(m.x + ux * 0.8, m.z + uz * 0.8, m.y, 0.6), b = reached(m.x - ux * 0.8, m.z - uz * 0.8, m.y, 0.6);
      if (!a || !b) issues.push(["gap", +m.x.toFixed(1), +m.z.toFixed(1), m.y, a || b ? "nothing behind" : "cannot reach it"]);
    }
  }
  const shut = [];
  // ---- floor nobody can reach, 5 m2 and up
  const tops = [...new Set(boxes.filter((c) => !c.ramp && c.y1 - c.y0 < 60 && c.y1 < H - 1.7 && c.x1 - c.x0 > 1.4 && c.z1 - c.z0 > 1.4 && (c.x1 - c.x0) * (c.z1 - c.z0) >= (c.y1 > 0.02 && c.y1 < 1.4 ? 20 : 5)).map((c) => +c.y1.toFixed(2)))].filter((y) => y > -0.01);
  if (!tops.includes(0)) tops.push(0);
  for (const y of tops) {
    const open = new Uint8Array(nx * nz);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const x = X(i), z = Z(j);
        if (Math.abs(floorAt(x, z, y - UP + 0.02) - y) < 0.03 && !blocked(x, z, y, 0.2) && !boxes.some((c) => c.y1 > y + 0.02 && c.y0 < y + 0.4 && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && c.y1 - c.y0 < 60)) open[i * nz + j] = 1;
      }
    for (let s = 0; s < open.length; s++) {
      if (open[s] !== 1) continue;
      const st = [s];
      open[s] = 2;
      let n = 0, got = 0, sx = 0, sz = 0;
      const cells = [];
      while (st.length) {
        const c = st.pop(), i = Math.floor(c / nz), j = c % nz;
        n++;
        cells.push([i, j]);
        sx += X(i);
        sz += Z(j);
        if (had(i, j, y, 0.4)) got++;
        for (const [a, b] of N) {
          const I = i + a, J = j + b;
          if (I >= 0 && J >= 0 && I < nx && J < nz && open[I * nz + J] === 1) {
            open[I * nz + J] = 2;
            st.push(I * nz + J);
          }
        }
      }
      if (!got && n * S * S >= 5) shut.push([cells, +(sx / n).toFixed(1), +(sz / n).toFixed(1), y, n * S * S]);
    }
  }
  // ---- corridors: walls only (furniture does not make a corridor)
  const levels = [...new Set([0, ...tops.filter((y) => y > 2)])];
  for (const y of levels) {
    const wall = new Uint8Array(nx * nz);
    for (const c of boxes) {
      if (c.ramp || c.y1 - c.y0 > 60 || c.y1 < y + 2.35 || c.y0 > y + 0.6) continue;
      for (let i = Math.max(0, Math.floor((c.x0 - x0) / S)); i < Math.min(nx, Math.ceil((c.x1 - x0) / S)); i++)
        for (let j = Math.max(0, Math.floor(c.z0 / S)); j < Math.min(nz, Math.ceil(c.z1 / S)); j++) wall[i * nz + j] = 1;
    }
    const W = (i, j) => i < 0 || j < 0 || i >= nx || j >= nz || wall[i * nz + j] === 1;
    for (const ax of [0, 1]) { // 0: corridor runs along z, 1: along x
      const nu = ax ? nz : nx, nv = ax ? nx : nz;
      const w = (u, v) => (ax ? W(v, u) : W(u, v));
      const run = (u, v) => {
        let a = u, b = u;
        while (!w(a - 1, v) && u - a < 24) a--;
        while (!w(b + 1, v) && b - u < 24) b++;
        return b - a + 1;
      };
      for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) {
        if (w(u, v)) continue;
        for (const s of [1, -1]) {
          if (!w(u, v + s)) continue;
          let narrow = 0, k = 0;
          for (; k < 24; k++) {
            if (w(u, v - s * k)) break;
            if (run(u, v - s * k) <= 3.6 / S) narrow++;
            else if (k < 6) break;
          }
          if (k < 24 || narrow < 17) continue;
          let a = u, b = u, wide = 0; // a column in the way is not an end: the wall goes right across
          while (!w(a - 1, v)) a--;
          while (!w(b + 1, v)) b++;
          for (let m = a; m <= b; m++) if (w(m, v + s) || w(m, v + 2 * s)) wide++;
          if (wide < (b - a + 1) * 0.8) continue;
          const x = ax ? X(v) : X(u), z = ax ? Z(u) : Z(v);
          if (!reached(ax ? x - s * S * 2 : x, ax ? z : z - s * S * 2, y, 0.4, 1)) continue;
          const ex = ax ? x + s * S * 0.5 : x, ez = ax ? z : z + s * S * 0.5;
          if (marks.some((m) => m.dir < 2 === !ax && Math.abs((ax ? m.x : m.z) - (ax ? ex : ez)) < 0.8 && Math.abs((ax ? m.z : m.x) - (ax ? ez : ex)) < m.w / 2 + 2.2 && m.y > y - 0.5 && m.y < y + 3)) continue;
          if (stations.some((t) => Math.hypot(t.x - ex, t.z - ez) < 2.2 && Math.abs(t.y - y) < 1)) continue;
          once("end", ex, ez, y, "corridor ends in a bare wall", 4);
        }
      }
    }
  }
  // ---- look around: rays from a sample of reached spots against the drawn triangles
  const tris = [];
  it.group.traverse((o) => {
    if (!o.isMesh || o.name === "int-glass") return;
    const p = o.geometry.attributes.position.array, ix = o.geometry.index?.array;
    const n = ix ? ix.length : p.length / 3;
    const two = o.material.side === 2;
    for (let i = 0; i < n; i += 3) {
      const t = [];
      for (let k = 0; k < 3; k++) { const v = (ix ? ix[i + k] : i + k) * 3; t.push(p[v], p[v + 1], p[v + 2]); }
      t.push(two ? 1 : 0);
      tris.push(t);
    }
  });
  const tb = new Map();
  tris.forEach((t, n) => {
    const ax = Math.min(t[0], t[3], t[6]), bx = Math.max(t[0], t[3], t[6]), az = Math.min(t[2], t[5], t[8]), bz = Math.max(t[2], t[5], t[8]);
    for (let a = Math.floor(ax / 2); a <= Math.floor(bx / 2); a++) for (let b = Math.floor(az / 2); b <= Math.floor(bz / 2); b++) {
      const k = bk(a + 200, b + 200);
      if (!tb.has(k)) tb.set(k, []);
      tb.get(k).push(n);
    }
  });
  const stamp = new Int32Array(tris.length);
  let rn = 0;
  // -> [front distance, back distance before it]
  const ray = (ox, oy, oz, dx, dy, dz) => {
    rn++;
    let best = Infinity, back = Infinity;
    for (let s = 0; s < 110; s += 0.3) {
      const px = ox + dx * s, pz = oz + dz * s;
      if (best < s - 3 || px < x0 - 4 || px > x1 + 4 || pz < -4 || pz > d + 4) break;
      const ca = Math.floor(px / 2) + 200, cb = Math.floor(pz / 2) + 200, pa = Math.floor((px - dx * 0.3) / 2) + 200, pb = Math.floor((pz - dz * 0.3) / 2) + 200;
      if (s > 0 && ca === pa && cb === pb) continue;
      const keys = ca !== pa && cb !== pb ? [bk(ca, cb), bk(pa, cb), bk(ca, pb)] : [bk(ca, cb)];
      for (const key of keys) for (const n of tb.get(key) ?? none) {
        if (stamp[n] === rn) continue;
        stamp[n] = rn;
        const t = tris[n];
        const e1x = t[3] - t[0], e1y = t[4] - t[1], e1z = t[5] - t[2], e2x = t[6] - t[0], e2y = t[7] - t[1], e2z = t[8] - t[2];
        const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hzz = dx * e2y - dy * e2x;
        const det = e1x * hx + e1y * hy + e1z * hzz;
        if (Math.abs(det) < 1e-9) continue;
        const f = 1 / det, sx = ox - t[0], sy = oy - t[1], sz = oz - t[2];
        const u = f * (sx * hx + sy * hy + sz * hzz);
        if (u < -1e-4 || u > 1.0001) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const v = f * (dx * qx + dy * qy + dz * qz);
        if (v < -1e-4 || u + v > 1.0001) continue;
        const D = f * (e2x * qx + e2y * qy + e2z * qz);
        if (D < 0.02) continue;
        if (det > 0 || t[9]) best = Math.min(best, D);
        else back = Math.min(back, D);
      }
    }
    return [best, back];
  };
  // can you see it from anywhere you can stand?
  const eyes = q.filter((_, n) => n % Math.max(1, Math.floor(q.length / 150)) === 0);
  for (const [cells, x, z, y, m2] of shut) {
    const has = new Set(cells.map(([i, j]) => i * 4096 + j));
    if (cells.filter(([i, j]) => has.has((i + 2) * 4096 + j) && has.has((i - 2) * 4096 + j) && has.has(i * 4096 + j + 2) && has.has(i * 4096 + j - 2)).length < 30) continue; // the top of a wall
    if (marks.some((m) => m.k === "off" && Math.abs(m.x - x) < m.w && Math.abs(m.z - z) < m.w && Math.abs(m.y - y) < 1)) continue;
    let saw = 0;
    for (let n = 0; n < cells.length && saw < 4; n += Math.max(1, Math.floor(cells.length / 10))) {
      const px = X(cells[n][0]), pz = Z(cells[n][1]), py = y + 0.8;
      for (const [i, j, ey] of eyes) {
        const vx = px - X(i), vy = py - ey - 1.6, vz = pz - Z(j), L = Math.hypot(vx, vy, vz);
        if (L > 30 || L < 1) continue;
        if (ray(X(i), ey + 1.6, Z(j), vx / L, vy / L, vz / L)[0] > L) { saw++; break; }
      }
    }
    if (saw >= 2) issues.push(["shut", x, z, y, `${m2.toFixed(0)} m2 you can see but not reach`]);
  }
  const spots = [];
  const every = Math.max(40, Math.floor(q.length / 70));
  for (let n = 0; n < q.length; n += every) spots.push(q[n]);
  const holes = new Map();
  for (const [i, j, y] of spots) {
    const ox = X(i), oy = y + 1.6, oz = Z(j);
    for (let a = 0; a < 28; a++) for (const p of [0.03, 0.5, -0.35, 1.1]) {
      const A = (a / 28) * Math.PI * 2 + i * 0.37, dx = Math.cos(A) * Math.cos(p), dz = Math.sin(A) * Math.cos(p), dy = Math.sin(p);
      const [f, bk2] = ray(ox, oy, oz, dx, dy, dz);
      if (f === Infinity) once("void", ox + dx * 3, oz + dz * 3, oy, `sees nothing from ${ox.toFixed(1)}, ${oz.toFixed(1)} toward ${dx.toFixed(1)}, ${dy.toFixed(1)}, ${dz.toFixed(1)}`, 8);
      else if (bk2 < f - 0.8) {
        // looking through the back of something
        const hx = ox + dx * bk2, hz = oz + dz * bk2, hy = oy + dy * bk2, k = `${Math.round(hx / 3)},${Math.round(hz / 3)},${Math.round(hy / 2)}`;
        const h = holes.get(k) ?? { n: 0, from: new Set(), x: hx, z: hz, y: hy };
        h.n++;
        h.from.add(i * 4096 + j);
        holes.set(k, h);
      }
    }
  }
  for (const h of holes.values()) if (h.n >= 6 && h.from.size > 2) issues.push(["back", +h.x.toFixed(1), +h.z.toFixed(1), +h.y.toFixed(1), `seen through from behind, ${h.n} rays`]);
  it.dispose();
  return { title: it.title, own: it.own, theme: it.theme, size: `${x0}..${x1} x ${d}`, cells: seen.size, issues };
}

/** Audit every building you can enter (or those whose name or id matches). Same room shape and name: told once. */
export async function auditAll(page, filter) {
  const doors = await page.evaluate(() => window.__cwru.interiors.doors().filter((x) => x.main && x.open !== false).map((x) => [x.bid, x.name, x.landmark]));
  const re = filter ? new RegExp(filter, "i") : null;
  const out = [];
  for (const [bid, name, lm] of doors) {
    if (re && !re.test(`${name} ${bid} ${lm}`)) continue;
    const r = await page.evaluate(auditRoom, bid);
    if (r) out.push({ bid, name, ...r });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--enable-gpu", "--use-angle=d3d11"] });
  const page = await browser.newPage();
  await page.goto(`${process.argv[2] || "http://localhost:3204/cwru"}?room=audit${Math.random().toString(36).slice(2, 6)}&t=13&w=clear`, { timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.locator("input").first().fill("Cam").catch(() => {});
  await page.getByRole("button", { name: /play/i }).first().click();
  await page.waitForFunction(() => !!window.__cwru?.interiors, null, { timeout: 120000 });
  const t0 = Date.now();
  const res = await auditAll(page, process.argv[3]);
  await browser.close();
  if (process.argv[4]) (await import("node:fs")).writeFileSync(process.argv[4], JSON.stringify(res));
  const kinds = {};
  for (const r of res) {
    if (r.issues.length) console.log(`\n${r.name || r.bid} (${r.bid}) ${r.theme} ${r.size}`);
    for (const [k, x, z, y, note] of r.issues) {
      kinds[k] = (kinds[k] ?? 0) + 1;
      console.log(`  ${k.padEnd(6)} ${x}, ${z}  y ${y}  ${note}`);
    }
  }
  console.log(`\n${res.length} rooms, ${res.filter((r) => r.issues.length).length} with something to fix, ${((Date.now() - t0) / 1000).toFixed(0)} s`, JSON.stringify(kinds));
}
