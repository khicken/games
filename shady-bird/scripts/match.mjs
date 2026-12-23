// A full match in N browsers against the running room server. Real UI for lobby, votes and actions; the test hook only steers.
// node scripts/match.mjs [--base url] [--map sf|ny|sr] [--end vote|bag|jobs|crisis] [--shots]
import { takeLock, freeLock, launch } from "./shot.mjs";
import { readFileSync, mkdirSync } from "node:fs";
const a = process.argv.slice(2), opt = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const base = opt("--base", "http://localhost:3401/shady-bird"), map = opt("--map", "sf"), end = opt("--end", "vote"), N = Number(opt("--n", 5));
const T0 = Date.now(), say = (...x) => console.log(`${((Date.now() - T0) / 1000).toFixed(1)}s`, ...x);
const ok = (c, m) => { if (!c) throw new Error("FAIL " + m); say("ok", m); };
mkdirSync("shots/e2e", { recursive: true });
const { MAPS } = await import("../src/maps/index.ts"); const { findPath } = await import("../src/shared/nav.ts");
const M = MAPS[map];
if (!a.includes("--nolock")) await takeLock(); let b; const pages = [];
const hud = (p) => p.evaluate(() => { const { session: s, view } = sp; const h = s.hud; return { you: h.you, me: h.me, st: h.state, ctx: h.ctx, target: h.bagTarget, x: s.pos.x, z: s.pos.z, now: s.now(), chat: h.chat, status: h.status, bye: h.bye, toast: h.toast, fps: view?.fps }; });
const until = async (p, fn, m, ms = 12000) => { const t = Date.now(); for (;;) { const h = await hud(p); if (fn(h)) return h; if (Date.now() - t > ms) throw new Error(`FAIL wait: ${m} ${JSON.stringify({ ph: h.st?.phase, x: h.x, z: h.z, ctx: h.ctx?.kind, toast: h.toast })}`); await p.waitForTimeout(40); } };
// Walks with the input stick, along the path that the bots use.
const walk = async (p, to, near = 0.7) => {
  const h = await hud(p); const path = findPath(M, { x: h.x, z: h.z }, to) ?? [to];
  await p.evaluate(({ path, near }) => new Promise((done) => { const { session: s, input } = sp; let i = 0; const t0 = performance.now(); const f = () => { const g = path[i], dx = g.x - s.pos.x, dz = g.z - s.pos.z, d = Math.hypot(dx, dz); if (d < (i === path.length - 1 ? near : 0.4)) i++; if (i >= path.length || performance.now() - t0 > 25000 || s.hud.state.phase !== "play") { input.setStick(0, 0); return done(); } input.setStick(dx / (d || 1), dz / (d || 1)); requestAnimationFrame(f); }; f(); }), { path, near });
};
const shot = (p, n) => a.includes("--shots") && p.screenshot({ path: `shots/e2e/${map}-${end}-${n}.png` });
try {
  b = await launch();
  const open = async (url, i) => {
    const c = await b.newContext({ viewport: i ? { width: 640, height: 480 } : { width: 1280, height: 800 } }); const p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => console.log(`[p${i} pageerror]`, e.message)); p.on("console", (m) => m.type() === "error" && !/404/.test(m.text()) && console.log(`[p${i}]`, m.text().slice(0, 200)));
    await p.addInitScript((i) => { sessionStorage.setItem("shady-bird-test", "1"); localStorage.setItem("shady-bird:me", JSON.stringify({ name: "Bird" + i, look: { color: i, hat: "cap" } })); }, i);
    await p.goto(url); pages[i] = p; return p;
  };
  const host = await open(base, 0);
  await host.getByRole("button", { name: "Create room" }).click();
  await host.waitForFunction(() => window.sp, null, { timeout: 20000 }); // the 3D code loads after the click
  const code = (await until(host, (h) => h.you >= 0, "host joined")).st.code;
  await Promise.all(Array.from({ length: N - 1 }, async (_, k) => { const p = await open(`${base}?room=${code}`, k + 1); await p.getByRole("button", { name: `Join ${code}` }).click(); await p.waitForFunction(() => window.sp?.session.hud.you >= 0); }));
  let h = await until(host, (h) => h.st.players.length === N, "all joined"); ok(true, `${N} browsers in room ${code}`);
  if (map !== "sf") await host.getByRole("button", { name: M.name }).click();
  await host.evaluate((jobs) => sp.session.send({ t: "settings", settings: { bagCooldown: 10, discuss: 5, vote: 20, jobs } }), end === "jobs" ? 1 : 3);
  await until(host, (h) => h.st.settings.map === map, "map chosen");
  await host.waitForTimeout(700); await shot(host, "lobby");
  await host.getByRole("button", { name: "Start" }).click();
  await Promise.all(pages.map((p) => until(p, (h) => h.st.phase === "play" && h.me, "play")));
  const all = await Promise.all(pages.map(hud));
  const ci = all.findIndex((h) => h.me.role === "cuckoo"), flock = pages.map((_, i) => i).filter((i) => i !== ci);
  ok(ci >= 0 && all.filter((h) => h.me.role === "cuckoo").length === 1, `one cuckoo (p${ci}); no page got another role`);
  ok(flock.every((i) => !JSON.stringify(all[i].st).includes("cuckoo\"")), "public state has no roles");
  const C = pages[ci];
  const vote = async (who, target) => {
    await until(who[0], (h) => h.st.phase === "meeting" && h.now >= h.st.meeting.voteAt + 50, "voting open", 15000);
    await Promise.all(who.map(async (i) => { const name = target === "skip" ? "Skip" : new RegExp(`^${target}`); await i.getByRole("button", { name }).first().click(); await i.getByRole("button", { name: "Confirm" }).click(); }));
  };
  if (end === "vote" || end === "bag") {
    await until(C, (h) => h.now >= h.me.bagAt, "bag ready", 15000);
    // The victim stays at its place. The other pigeons walk away.
    const [v, ...rest] = flock;
    const corner = M.stations.map((s) => ({ s, d: Math.hypot(s.x - M.bell.x, s.z - M.bell.z) })).sort((q, r) => r.d - q.d)[0].s;
    await Promise.all(rest.map((i) => walk(pages[i], corner, 1.2)));
    const vh = await hud(pages[v]); await walk(C, vh, 1.2);
    await until(C, (h) => h.target === all[v].you, "victim in reach"); await shot(C, "target");
    await C.keyboard.press("KeyQ");
    const dead = await until(pages[v], (h) => h.me.alive === false, "victim bagged"); ok(true, "Q bags the pigeon"); await pages[v].waitForTimeout(200); await shot(pages[v], "spirit"); await shot(C, "bagged");
    const far = await hud(pages[rest[0]]); ok(far.st.players.find((p) => p.slot === dead.you).alive, "far players do not learn it");
    const w = pages[rest[0]]; await walk(w, vh, 1.2);
    await until(w, (h) => h.ctx?.kind === "report", "report offered"); await shot(w, "report"); await w.keyboard.press("KeyE");
    await Promise.all(pages.map((p) => until(p, (h) => h.st.phase === "meeting", "meeting"))); ok(true, "report opens the roost in all browsers");
    await w.locator(".sp-roost input").fill("It was near the bell"); await w.keyboard.press("Enter");
    await until(host, (h) => h.chat.some((c) => c.text === "It was near the bell"), "chat"); ok(true, "chat reaches the others");
    await shot(host, "roost");
    const living = pages.filter((_, i) => i !== v);
    await Promise.all([vote(living.filter((p) => p !== C), `Bird${ci}`), vote([C], "skip")]); await until(host, (h) => h.st.phase === "result", "result"); await host.waitForTimeout(500); await shot(host, "result");
    h = await until(host, (h) => h.st.phase === "over", "over", 10000); ok(h.st.over.winner === "flock" && h.st.over.why === "votes", "flock wins by vote");
  } else if (end === "jobs") {
    await Promise.all(flock.map(async (i) => { const p = pages[i], me = all[i].me;
      for (const j of me.jobs) { const s = M.stations.find((q) => q.id === j.station); await walk(p, s, 0.9); await until(p, (h) => h.ctx?.kind === "job", "job offered"); await p.keyboard.press("KeyE"); await p.locator(".job-card").waitFor(); if (i === flock[0]) { await p.waitForTimeout(500); await shot(p, "job"); } await p.evaluate(() => sp.session.finishJob()); await p.waitForTimeout(1400); } }));
    h = await until(host, (h) => h.st.phase === "over", "over", 10000); ok(h.st.over.winner === "flock" && h.st.over.why === "jobs", "flock wins by jobs");
  } else if (end === "crisis") {
    await until(C, (h) => h.now >= h.me.troubleAt, "trouble ready", 40000);
    await C.keyboard.press("KeyR"); await C.waitForTimeout(200); await shot(C, "menu"); await C.keyboard.press("Digit2");
    await until(host, (h) => h.st.trouble?.kind === "crisis", "crisis"); ok(true, "crisis starts"); await host.waitForTimeout(600); await shot(host, "crisis");
    await Promise.all(M.troubles.crisis.panels.map(async (q, k) => { const p = pages[flock[k]]; await walk(p, q, 0.9); await until(p, (h) => h.ctx?.kind === "fix", "fix offered"); await p.keyboard.down("KeyE"); await p.waitForTimeout(1200); if (!k) await shot(p, "fix"); await p.waitForTimeout(1700); await p.keyboard.up("KeyE"); }));
    await until(host, (h) => !h.st.trouble && h.st.phase === "play", "crisis fixed"); ok(true, "two panels fix the crisis");
    // Reload in play: the same bird comes back to the same place.
    const p = pages[flock[2]], was = await hud(p); await p.reload(); await p.waitForFunction(() => window.sp?.session.hud.me); const back = await hud(p);
    ok(back.you === was.you && back.me.role === was.me.role && Math.hypot(back.x - was.x, back.z - was.z) < 0.5, "reload keeps the seat, role and place");
    for (const i of flock) await pages[i].close();
    h = await until(C, (h) => h.st.phase === "over" || h.st.players.filter((p) => !p.online).length >= 4, "others left", 8000); ok(true, `others offline; phase ${h.st.phase}`);
    throw { done: 1 };
  }
  await Promise.all(pages.map((p) => until(p, (h) => h.st.phase === "over", "over for all"))); await shot(host, "over");
  say("fps", (await Promise.all(pages.map(hud))).map((h) => Math.round(h.fps)).join(" "));
  await host.getByRole("button", { name: "Play again" }).click();
  await Promise.all(pages.map((p) => until(p, (h) => h.st.phase === "lobby" && h.st.players.every((q) => q.alive), "lobby again"))); ok(true, "play again returns all to the lobby");
} catch (e) { if (!e.done) { console.log(e.message); process.exitCode = 1; for (const [i, p] of pages.entries()) await p?.screenshot({ path: `shots/e2e/fail-${i}.png` }).catch(() => {}); } } finally { await b?.close(); if (!a.includes("--nolock")) freeLock(); }
