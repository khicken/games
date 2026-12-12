// Bikes, scooters and skateboards on the ground: every docked vehicle's two wheels, both wheels of a ride standing on
// every spot of the map, and your own and another player's ride crossing slopes, kerbs and lawns. All measured against
// the surface that is really drawn (drawn-surface.mjs), not world.heightAt(). Fails when a wheel is more than 2 cm in
// the ground or 4 cm over it. Screenshots: shots/wheels/ (not committed).
// usage: node scripts/wheels-test.mjs [baseUrl]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { DRAWN } from "./drawn-surface.mjs";

const BASE = process.argv[2] || "http://localhost:3204/cwru";
const OUT = "shots/wheels";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, info = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  " + info : ""}`);
};
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"],
});
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${BASE}?offline=1&t=13&w=clear&season=fall`);
await page.waitForTimeout(2500);
await page.locator("input").first().fill("Wheels").catch(() => {});
await page.getByRole("button", { name: /play/i }).first().click();
await page.waitForFunction(() => !!window.__cwru, null, { timeout: 90000 });
await page.waitForTimeout(2000);
const W = (f, arg) => page.evaluate(f, arg);
const BASES = { bike: [0.76, 0.3, 0.34], scooter: [0.58, 0.36, 0.1], skate: [0.24, 0.24, 0.028] };
const LOW = -0.02, HIGH = 0.04;
await W(DRAWN);

// ---- the models ----
// (the bottom of the tires is the model's y = 0; it was 1.2 cm under it)
const models = await W(() => {
  const out = [];
  window.__cwru.world.group.parent.traverse((o) => {
    if (!o.name.startsWith("parked-") || o.name.length > 14 || !/bike|scooter/.test(o.name)) return;
    const p = o.geometry.getAttribute("position");
    let lo = 9;
    if (p.array?.length) for (let i = 0; i < p.count; i++) lo = Math.min(lo, p.getY(i));
    else { o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); lo = o.geometry.boundingBox.min.y; }
    out.push([o.name, lo]);
  });
  return out;
});
check("the tires end at the model's ground line", models.length === 2 && models.every((m) => Math.abs(m[1]) < 0.006), JSON.stringify(models));

// ---- docks ----
const docks = await W((BASES) => {
  const { world, bikes } = window.__cwru;
  const out = [];
  const meshes = {};
  world.group.parent.traverse((o) => /^parked-(bike|scooter)$/.test(o.name) && (meshes[o.name.slice(7)] = o));
  const n = { bike: 0, scooter: 0 };
  for (const r of bikes.racks.list) {
    const src = meshes[r.kind].userData.cullSource.src, at = window.drawn(r.x, r.z, 16, 1024);
    let lo = 9, hi = -9, pitch = 0;
    r.slots.forEach((s, i) => {
      const id = n[r.kind]++ * 16;
      if (!r.full[i]) return;
      const [f, b, R] = BASES[r.kind];
      for (const lz of [-f, b]) {
        // row-major point = M * (0, R, lz), then straight down to the rim
        const p = [0, 1, 2].map((a) => src[id + 4 + a] * R + src[id + 8 + a] * lz + src[id + 12 + a]);
        const d = window.wheelGap(at, p[0], p[1] - R, p[2], -Math.sin(r.yaw), -Math.cos(r.yaw), R);
        if (!(d >= lo)) lo = d;
        if (!(d <= hi)) hi = d;
      }
      pitch = Math.max(pitch, Math.abs(s.pitch));
    });
    out.push({ name: r.name, kind: r.kind, x: r.x, y: r.y, z: r.z, yaw: r.yaw, lo, hi, pitch, sc: r.slots[0] });
  }
  return out;
}, BASES);
docks.sort((a, b) => Math.max(b.hi, -b.lo) - Math.max(a.hi, -a.lo));
const bad = docks.filter((d) => !(d.lo >= LOW && d.hi <= HIGH));
console.log(docks.slice(0, 6).map((d) => `      ${d.kind} ${d.name} (${d.x.toFixed(0)}, ${d.z.toFixed(0)}): wheels ${(d.lo * 100).toFixed(1)} to ${(d.hi * 100).toFixed(1)} cm, pitch ${((d.pitch * 180) / Math.PI).toFixed(1)} deg`).join("\n"));
check(`all ${docks.length} docks: wheels at most 2 cm in or 4 cm over what is drawn`, docks.length >= 30 && bad.length === 0, bad.map((d) => d.name).join(", "));
const spawnAt = await W(() => window.__cwru.world.data.spawn);
check("no rack within 14 m of where you start", docks.every((d) => Math.hypot(d.x - spawnAt.x, d.z - spawnAt.z) >= 14));
const steep = [...docks].sort((a, b) => b.pitch - a.pitch);
let k = 0;
for (const d of [docks[0], steep[0], docks.find((d) => d.kind === "bike"), docks.find((d) => d.kind === "scooter")]) {
  await W((d) => {
    const c = window.__cwru;
    const s = Math.sin(d.yaw), co = Math.cos(d.yaw);
    c.player.teleport(d.x + s * 6 + co * 4, d.z + co * 6 - s * 4, d.yaw);
    c.__up ??= c.cam.update;
    c.cam.update = () => {
      const cam = c.render.camera;
      cam.position.set(d.x + s * 1.6 + co * 3.2, d.y + 0.9, d.z + co * 1.6 - s * 3.2);
      cam.lookAt(d.x, d.y + 0.3, d.z);
    };
  }, d);
  await sleep(1800);
  await page.screenshot({ path: `${OUT}/dock-${k++}-${d.kind}.png` });
}
await W(() => (window.__cwru.cam.update = window.__cwru.__up));

// ---- everywhere ----
// a bike and a scooter put down every few meters all over the map, pointing two ways
const map = await W(([BASES, LOW, HIGH]) => {
  const c = window.__cwru, w = c.world, B = w.data.bounds, S = 32, p = { x: 0, y: 0, z: 0 };
  let n = 0, far = 0;
  const bad = [];
  const tile = (x, z) => {
    const at = window.drawn(x, z, S, 1024);
    for (let i = 2; i < S; i += 3) for (let j = 2; j < S; j += 3) {
      const px = x - S / 2 + i, pz = z - S / 2 + j, h = w.heightAt(px, pz);
      p.x = px; p.y = h + 0.05; p.z = pz;
      if (w.surfaceAt(px, pz) === "water" || w.collide(p, 0.36, 1.8)) continue;
      const d0 = at(px, pz);
      if (Number.isNaN(d0)) continue;
      if (Math.abs(d0 - h) > 0.6) { far++; continue; } // under a bridge, in a tunnel
      for (const yaw of [(px * 7.3 + pz) % 6.28, (px + pz * 5.1) % 6.28]) for (const kind of ["bike", "scooter"]) {
        const [f, b, R] = BASES[kind], s = c.wheelStance(w, kind, px, h, pz, yaw);
        const y = h + s.dy, sp = Math.sin(s.pitch), cp = Math.cos(s.pitch), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        for (const lz of [-f, b]) {
          const u = -(lz * cp + R * sp), wx = px + fx * u, wz = pz + fz * u;
          if (Math.abs(wx - x) > S / 2 - 0.4 || Math.abs(wz - z) > S / 2 - 0.4 || Math.abs(w.heightAt(wx, wz) - h) > 0.3 || Math.abs(w.floorAt(wx, wz, h - 0.15, 0.04) - w.heightAt(wx, wz)) > 0.01 || w.surfaceAt(wx, wz) === "water") continue;
          if (at(wx, wz) - w.heightAt(wx, wz) > 0.6) { far++; continue; } // this wheel is under a bridge (seen from above: the deck)
          const g = window.wheelGap(at, wx, y + R * cp - lz * sp - R, wz, fx, fz, R);
          if (Number.isNaN(g)) continue;
          n++;
          if (g < LOW || g > HIGH) bad.push([+wx.toFixed(1), +wz.toFixed(1), +(g * 100).toFixed(1), kind, w.surfaceAt(wx, wz)]);
        }
      }
    }
  };
  for (let x = B.minX + S / 2; x < B.maxX; x += S) for (let z = B.minZ + S / 2; z < B.maxZ; z += S) tile(x, z);
  bad.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2]));
  // where they are: 20 m cells with the most
  const cells = new Map();
  for (const [x, z, g] of bad) {
    const k = `${Math.round(x / 20) * 20},${Math.round(z / 20) * 20}`, e = cells.get(k) ?? [0, 0];
    e[0]++;
    e[1] = Math.min(e[1], g);
    cells.set(k, e);
  }
  const where = [...cells].sort((a, b) => b[1][0] - a[1][0]).slice(0, 12).map(([k, [m, g]]) => `(${k}) ${m}x ${g}cm`);
  return { n, far, nb: bad.length, low: bad.filter((b) => b[2] < 0).length, worst: bad.slice(0, 8), where };
}, [BASES, LOW, HIGH]);
console.log("      worst [x, z, cm over the ground, kind, surface] " + JSON.stringify(map.worst) + "\n      most (x,z) count, deepest: " + map.where.join("; "));
check("both wheels on the drawn ground everywhere (99.8 %)", map.n > 100000 && map.nb / map.n < 0.002, `${map.n} wheels, ${map.nb} off (${map.low} of them in the ground), ${map.far} spots under bridges left out`);

// ---- riding ----
// the steepest open ground in reach, downhill
const slopes = await W(() => {
  const w = window.__cwru.world, c = [];
  for (let x = -420; x <= 420; x += 12) for (let z = -420; z <= 420; z += 12) {
    const s = w.surfaceAt(x, z);
    if (s === "water" || (w.onStairs && w.onStairs(x, z))) continue;
    const h = w.heightAt(x, z), gx = (w.heightAt(x + 6, z) - w.heightAt(x - 6, z)) / 12, gz = (w.heightAt(x, z + 6) - w.heightAt(x, z - 6)) / 12;
    const g = Math.hypot(gx, gz);
    if (g < 0.08 || g > 0.3) continue;
    let ok = true;
    for (let d = -3; d <= 18 && ok; d += 1) {
      const px = x - (gx / g) * d, pz = z - (gz / g) * d, p = { x: px, y: w.heightAt(px, pz) + 0.05, z: pz };
      w.collide(p, 0.6, 1.8);
      if (Math.hypot(p.x - px, p.z - pz) > 0.001 || Math.abs(w.floorAt(px, pz, p.y, 0.3) - w.heightAt(px, pz)) > 0.02) ok = false;
    }
    if (ok) c.push({ x, z, g, yaw: Math.atan2(gx / g, gz / g) });
  }
  c.sort((a, b) => b.g - a.g);
  const pick = [];
  for (const q of c) if (pick.every((p) => Math.hypot(p.x - q.x, p.z - q.z) > 60)) pick.push(q);
  return pick.slice(0, 3);
});
const flat = await W(() => { const s = window.__cwru.world.data.spawn ?? { x: 0, z: 0 }; return { x: s.x, z: s.z, yaw: 0.5, g: 0 }; });
for (const kind of ["bike", "scooter", "skate"]) {
  for (const [i, s] of [...slopes, flat].entries()) {
    const up = i === 1;
    await W(([s, kind, up]) => {
      const c = window.__cwru;
      c.player.teleport(s.x, s.z, s.yaw + (up ? Math.PI : 0));
      c.cam.snap(s.yaw + (up ? Math.PI : 0), 0.25);
    }, [s, kind, up]);
    await sleep(400);
      if (kind === "bike") await W(() => window.__cwru.game.act({ t: "bike" }));
      else if (kind === "skate") await W(() => window.__cwru.game.act({ t: "board" }));
      else {
        // take a scooter from its dock, then carry it here
        await W(() => {
          const r = window.__cwru.bikes.racks.list.filter((r) => r.kind === "scooter" && r.full[1])[0], q = r.slots[1];
          window.__cwru.player.teleport(q.x + Math.sin(q.yaw) * 1.6, q.z + Math.cos(q.yaw) * 1.6, q.yaw);
        });
        await sleep(600);
        await page.keyboard.press("e");
        await sleep(400);
        await W(([s, up]) => { const c = window.__cwru; c.player.teleport(s.x, s.z, s.yaw + (up ? Math.PI : 0)); c.cam.snap(s.yaw + (up ? Math.PI : 0), 0.25); }, [s, up]);
      }
    await sleep(kind === "bike" ? 1800 : 500);
    await W((base) => {
      const c = window.__cwru;
      const rec = (c.rec = { n: 0, off: 0, stop: false, x0: c.player.state.x, z0: c.player.state.z, w: [] });
      let g = null;
      let top = c.world.group;
      while (top.parent) top = top.parent;
      g = top.getObjectByName("bikes");
      const tick = () => {
        if (rec.stop) return;
        const A = c.player.avatar.root.position; // (others ride too: yours is the one under you)
        const m = g.children.find((o) => o.visible && ["bike", "scooter", "skateboard"].includes(o.name) && Math.hypot(o.position.x - A.x, o.position.z - A.z) < 1);
        if (m && c.player.riding) {
          m.updateWorldMatrix(true, false);
          const e = m.matrixWorld.elements;
          // the way it rolls, level and of unit length (pitched, the model's axis is shorter seen from above: on a 40 deg
          // bank the ground was read 26 % too near the wheel and a wheel on it showed 5 cm over it)
          const q = Math.hypot(e[8], e[10]) || 1;
          for (const lz of [-base[0], base[1]]) {
            const R = base[2];
            rec.w.push([e[4] * R + e[8] * lz + e[12], e[5] * R + e[9] * lz + e[13] - R, e[6] * R + e[10] * lz + e[14], -e[8] / q, -e[10] / q, R]);
          }
          rec.off = Math.max(rec.off, Math.hypot(A.x - e[12], A.y - e[13], A.z - e[14]));
          rec.n++;
        }
        requestAnimationFrame(tick);
      };
      tick();
    }, BASES[kind]);
    await page.keyboard.down("w");
    await sleep(1600);
    if (i === 0) {
      await W(() => window.__cwru.cam.snap(window.__cwru.player.state.yaw + Math.PI / 2, 0.1));
      await sleep(120);
      await page.screenshot({ path: `${OUT}/ride-${kind}.png` });
    }
    await sleep(700);
    if (!s.g) await page.keyboard.down("d"), await sleep(900), await page.keyboard.up("d"); // and a turn
    await page.keyboard.up("w");
    await sleep(500); // (and it stops)
    const r = await W(() => {
      const r = window.__cwru.rec, s = window.__cwru.player.state;
      r.stop = true;
      const at = window.drawn((r.x0 + s.x) / 2, (r.z0 + s.z) / 2, Math.max(8, Math.hypot(s.x - r.x0, s.z - r.z0) + 8), 2048);
      r.d = r.w.map((p) => window.wheelGap(at, ...p)).filter((d) => !Number.isNaN(d));
      r.d.sort((a, b) => a - b);
      const q = (p) => r.d[Math.min(r.d.length - 1, Math.floor(r.d.length * p))];
      return { n: r.n, lo: q(0.02), hi: q(0.98), off: r.off, far: Math.hypot(s.x - r.x0, s.z - r.z0), kind: window.__cwru.player.vehicle };
    });
    check(`${kind} on ${s.g ? `a ${(s.g * 100).toFixed(0)}% ${up ? "climb" : "descent"}` : "the flat"}`, r.n > 60 && (r.far > 2 || (up && kind === "skate")) && r.lo > LOW && r.hi < HIGH && r.off < 0.02, `${r.far.toFixed(1)} m, ${r.n} frames, wheels ${(r.lo * 100).toFixed(1)} to ${(r.hi * 100).toFixed(1)} cm over the ground, mesh ${(r.off * 100).toFixed(1)} cm off the rider`);
    if (await W(() => window.__cwru.player.riding)) await page.keyboard.press("e"); // off again
    await sleep(500);
  }
}
// another player's bike, its position in steps ten times a second as the net sends it
const remote = await W(([BASES, slopes]) => {
  const c = window.__cwru, out = [];
  const g = c.bikes.group ?? c.world.group.parent.getObjectByName("bikes");
  for (const s of slopes) for (const dir of [-1, 1]) {
    const p = { id: "wheels-test", veh: "bike", speed: 6, yaw: s.yaw + (dir > 0 ? 0 : Math.PI), x: s.x, y: 0, z: s.z }, m = new Map([[p.id, p]]);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), x0 = dir > 0 ? s.x : s.x + Math.sin(s.yaw) * -14, z0 = dir > 0 ? s.z : s.z + Math.cos(s.yaw) * -14;
    const before = new Set(g.children), at = window.drawn(s.x, s.z, 48, 2048);
    const key = (t) => { const x = x0 + fx * 6 * t, z = z0 + fz * 6 * t; return [x, c.world.heightAt(x, z), z]; };
    for (let t = 0; t < 2.2; t += 1 / 60) {
      const a = Math.floor(t * 10) / 10, A = key(a), Bq = key(a + 0.1), k = (t - a) * 10;
      p.x = A[0] + (Bq[0] - A[0]) * k; p.y = A[1] + (Bq[1] - A[1]) * k; p.z = A[2] + (Bq[2] - A[2]) * k;
      c.bikes.syncRemotes(1 / 60, m, () => {});
      const o = g.children.find((q) => !before.has(q));
      if (!o || t < 0.3) continue;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements, [f, b, R] = BASES.bike;
      for (const lz of [-f, b]) out.push(window.wheelGap(at, e[4] * R + e[8] * lz + e[12], e[5] * R + e[9] * lz + e[13] - R, e[6] * R + e[10] * lz + e[14], fx, fz, R));
    }
    c.bikes.syncRemotes(1 / 60, new Map(), () => {});
  }
  const d = out.filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
  return { n: d.length, lo: d[Math.floor(d.length * 0.02)], hi: d[Math.floor(d.length * 0.98)] };
}, [BASES, slopes]);
check("another player's bike on the same slopes", remote.n > 200 && remote.lo > LOW && remote.hi < HIGH, `${remote.n} wheels, ${(remote.lo * 100).toFixed(1)} to ${(remote.hi * 100).toFixed(1)} cm`);
check("page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
