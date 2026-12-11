// Bikes, scooters and skateboards on the ground: every docked vehicle's two wheels, every dock's posts, and a ridden and
// then parked vehicle's wheels while it crosses slopes, kerbs and lawns, all measured against the surface you can see.
// Fails if a wheel sinks or hangs by more than a few centimeters. Screenshots of the worst: shots/wheels/ (not committed).
// usage: node scripts/wheels-test.mjs [baseUrl]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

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
const BASES = { bike: [0.76, 0.3], scooter: [0.58, 0.36], skate: [0.24, 0.24] };

// ---- docks ----
const docks = await W((BASES) => {
  const { world, bikes } = window.__cwru;
  const out = [];
  const meshes = {};
  world.group.parent.traverse((o) => o.name.startsWith("parked-") && (meshes[o.name.slice(7)] = o));
  const n = { bike: 0, scooter: 0 };
  for (const r of bikes.racks.list) {
    const src = meshes[r.kind].userData.cullSource.src;
    let lo = 9, hi = -9, pitch = 0;
    r.slots.forEach((s, i) => {
      const id = n[r.kind]++ * 16;
      if (!r.full[i]) return;
      const [f, b] = BASES[r.kind];
      for (const lz of [-f, b]) {
        // row-major point = M * (0,0,lz)
        const x = src[id + 8] * lz + src[id + 12], y = src[id + 9] * lz + src[id + 13], z = src[id + 10] * lz + src[id + 14];
        const d = y - world.heightAt(x, z);
        lo = Math.min(lo, d);
        // (a scooter's front wheel stands on the dock's base plate, above the ground at its low end)
        if (r.kind === "bike" || lz > 0) hi = Math.max(hi, d);
        else if (d > 0.12) hi = d;
      }
      pitch = Math.max(pitch, Math.abs(s.pitch));
    });
    out.push({ name: r.name, kind: r.kind, x: r.x, y: r.y, z: r.z, yaw: r.yaw, lo, hi, pitch, sc: r.slots[0] });
  }
  return out;
}, BASES);
docks.sort((a, b) => Math.max(b.hi, -b.lo) - Math.max(a.hi, -a.lo));
const bad = docks.filter((d) => d.lo < -0.025 || d.hi > 0.025);
console.log(docks.slice(0, 6).map((d) => `      ${d.kind} ${d.name} (${d.x.toFixed(0)}, ${d.z.toFixed(0)}): wheels ${(d.lo * 100).toFixed(1)} to ${(d.hi * 100).toFixed(1)} cm, pitch ${((d.pitch * 180) / Math.PI).toFixed(1)} deg`).join("\n"));
check(`all ${docks.length} docks: wheels within 2.5 cm under / 2.5 cm over the ground`, docks.length >= 30 && bad.length === 0, bad.map((d) => d.name).join(", "));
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
      const rec = (c.rec = { n: 0, off: 0, stop: false, x0: c.player.state.x, z0: c.player.state.z, d: [] });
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
          for (const lz of [-base[0], base[1]]) {
            const x = e[8] * lz + e[12], y = e[9] * lz + e[13], z = e[10] * lz + e[14];
            const d = y - c.world.heightAt(x, z);
            rec.d.push(d);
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
    await page.keyboard.up("w");
    const r = await W(() => {
      const r = window.__cwru.rec, s = window.__cwru.player.state;
      r.stop = true;
      r.d.sort((a, b) => a - b);
      const q = (p) => r.d[Math.min(r.d.length - 1, Math.floor(r.d.length * p))];
      return { n: r.n, lo: q(0.02), hi: q(0.98), off: r.off, far: Math.hypot(s.x - r.x0, s.z - r.z0), kind: window.__cwru.player.vehicle };
    });
    check(`${kind} on ${s.g ? `a ${(s.g * 100).toFixed(0)}% ${up ? "climb" : "descent"}` : "the flat"}`, r.n > 60 && (r.far > 2 || (up && kind === "skate")) && r.lo > -0.05 && r.hi < 0.1 && r.off < 0.02, `${r.far.toFixed(1)} m, ${r.n} frames, wheels ${(r.lo * 100).toFixed(1)} to ${(r.hi * 100).toFixed(1)} cm over the ground, mesh ${(r.off * 100).toFixed(1)} cm off the rider`);
    if (await W(() => window.__cwru.player.riding)) await page.keyboard.press("e"); // off again
    await sleep(500);
  }
}
check("page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
