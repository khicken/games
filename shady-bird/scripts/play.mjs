// Lets an agent play like a person: it sees screenshots and sends keys, clicks and text.
// npx tsx scripts/play.mjs serve <url> <shots folder>        starts the browser (port 3410)
// node scripts/play.mjs <player> [--open "phone solo query=?room=X"] "key d 800; click 640 400; type hello; go Coit Tower; wait 500"
// Solo players (practice) have a clock that stops between commands, so thinking takes no game time.
import { createServer } from "node:http";
const a = process.argv.slice(2);
if (a[0] !== "serve") {
  const r = await fetch("http://localhost:3410", { method: "POST", body: JSON.stringify({ who: a[0], open: a[1] === "--open" ? a[2] : null, cmds: a.at(-1) }) });
  console.log(await r.text()); process.exit(r.ok ? 0 : 1);
}
const { launch } = await import("./shot.mjs"); const { mkdirSync } = await import("node:fs");
const { MAPS } = await import("../src/maps/index.ts"); const { findPath } = await import("../src/shared/nav.ts");
const [, base, out] = a; mkdirSync(out, { recursive: true });
const b = await launch(), players = new Map();
const open = async (who, o) => {
  await players.get(who)?.ctx.close();
  const phone = /\bphone\b/.test(o), solo = /\bsolo\b/.test(o), query = /query=(\S+)/.exec(o)?.[1] ?? "";
  const ctx = await b.newContext(phone ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true } : { viewport: { width: 1000, height: 640 } });
  const p = await ctx.newPage(), P = { ctx, p, phone, solo, n: 0, errors: [] }; p.setDefaultTimeout(8000); players.set(who, P);
  p.on("pageerror", (e) => P.errors.push(e.message)); p.on("console", (m) => m.type() === "error" && P.errors.push(m.text().slice(0, 200)));
  await p.addInitScript(() => sessionStorage.setItem("shady-bird-test", "1"));
  if (solo) await p.clock.install();
  await p.goto(base + query); await p.waitForTimeout(2500);
  return P;
};
const go = async (p, name) => {
  const h = await p.evaluate(() => { const s = window.sp?.session, h = s?.hud; return h?.state?.phase === "play" && { x: s.pos.x, z: s.pos.z, map: h.state.settings.map }; });
  if (!h) return "You cannot walk now.";
  const M = MAPS[h.map], q = name.toLowerCase(), has = (t) => t?.toLowerCase().includes(q);
  const spots = [...M.stations, ...M.troubles.crisis.panels, ...M.troubles.dim.panels].filter((s) => has(s.label) || has(s.id));
  const z = M.zones.find((z) => has(z.name)), near = (s) => Math.hypot(s.x - h.x, s.z - h.z);
  const to = spots.sort((l, r) => near(l) - near(r))[0] ?? (q === "bell" ? M.bell : z && { x: (z.x0 + z.x1) / 2, z: (z.z0 + z.z1) / 2 });
  if (!to) return `No place "${name}". Places: ${M.zones.map((z) => z.name).join(", ")}`;
  const path = findPath(M, h, to) ?? [to];
  return p.evaluate((path) => new Promise((done) => {
    const { session: s, input } = window.sp; let i = 0; const t0 = performance.now();
    const f = () => {
      const g = path[i], dx = g.x - s.pos.x, dz = g.z - s.pos.z, d = Math.hypot(dx, dz);
      if (d < (i === path.length - 1 ? 0.8 : 0.4)) i++;
      if (i >= path.length || performance.now() - t0 > 20000 || s.hud.state.phase !== "play") { input.setStick(0, 0); return done(i >= path.length ? "Arrived." : "Stopped before the end."); }
      input.setStick(dx / (d || 1), dz / (d || 1)); requestAnimationFrame(f);
    }; f();
  }), path);
};
const KEYS = { w: "KeyW", a: "KeyA", s: "KeyS", d: "KeyD", enter: "Enter", esc: "Escape", space: "Space" };
const run = async (P, line) => {
  const { p } = P, [c, ...r] = line.trim().split(/\s+/), n = r.map(Number);
  if (c === "key") { const k = KEYS[r[0].toLowerCase()] ?? (/^[a-z]$/i.test(r[0]) ? `Key${r[0].toUpperCase()}` : /^\d$/.test(r[0]) ? `Digit${r[0]}` : r[0]); await p.keyboard.down(k); await p.waitForTimeout(Math.min(n[1] || 80, 6000)); await p.keyboard.up(k); }
  else if (c === "click") P.phone ? await p.touchscreen.tap(n[0], n[1]) : await p.mouse.click(n[0], n[1]);
  else if (c === "drag") {
    const steps = 8, ms = Math.min(n[4] || 400, 6000), at = (i) => [n[0] + ((n[2] - n[0]) * i) / steps, n[1] + ((n[3] - n[1]) * i) / steps];
    if (P.phone) { const t = await P.ctx.newCDPSession(p), ev = (type, q) => t.send("Input.dispatchTouchEvent", { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] }); await ev("touchStart", at(0)); for (let i = 1; i <= steps; i++) { await ev("touchMove", at(i)); await p.waitForTimeout(20); } await p.waitForTimeout(ms); await ev("touchEnd"); }
    else { await p.mouse.move(...at(0)); await p.mouse.down(); for (let i = 1; i <= steps; i++) { await p.mouse.move(...at(i)); await p.waitForTimeout(ms / steps); } await p.mouse.up(); }
  }
  else if (c === "type") await p.keyboard.type(r.join(" "), { delay: 15 });
  else if (c === "wait") await p.waitForTimeout(Math.min(n[0] || 500, 15000));
  else if (c === "go") return go(p, r.join(" "));
  else if (c !== "look") return `Unknown command: ${c}`;
};
createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const notes = [];
  try {
    const { who, open: o, cmds } = JSON.parse(body);
    const P = o !== null ? await open(who, o) : players.get(who); if (!P) throw new Error("Open the page first with --open.");
    if (P.solo && P.stopped) { await P.p.clock.resume(); P.stopped = false; }
    for (const line of cmds.split(";").filter((l) => l.trim())) { const m = await run(P, line); if (m) notes.push(`${line.trim()}: ${m}`); }
    await P.p.waitForTimeout(250);
    if (P.solo) { await P.p.clock.pauseAt(await P.p.evaluate(() => Date.now() + 60)); P.stopped = true; }
    const png = `${out}/${who}-${++P.n}.png`; await P.p.screenshot({ path: png });
    const text = (await P.p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 700);
    res.end([`Screenshot: ${png}`, ...notes, `Text on screen: ${text}`, ...P.errors.splice(0).map((e) => `PAGE ERROR: ${e}`)].join("\n"));
  } catch (e) { res.writeHead(500).end(`ERROR ${e.message.slice(0, 400)}`); }
}).listen(3410, "127.0.0.1", () => console.log("ready"));
