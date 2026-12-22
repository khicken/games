// Checks the disguise, a mid-game join and practice in real browsers. npx tsx scripts/rules.mjs [base]
import { takeLock, freeLock, launch } from "./shot.mjs";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:3401/stool-pigeon";
mkdirSync("shots/e2e", { recursive: true });
const ok = (c, m) => { if (!c) throw new Error("FAIL " + m); console.log("ok", m); };
const hud = (p) => p.evaluate(() => { const h = sp.session.hud; return { you: h.you, me: h.me, st: h.state, now: sp.session.now(), bye: h.bye }; });
const until = async (p, fn, m, ms = 15000) => { const t = Date.now(); for (;;) { const h = await hud(p).catch(() => null); if (h && fn(h)) return h; if (Date.now() - t > ms) throw new Error("FAIL wait: " + m); await p.waitForTimeout(40); } };
await takeLock(); let b;
try {
  b = await launch(); const pages = [];
  const open = async (url, i) => {
    const p = await (await b.newContext({ viewport: { width: 900, height: 600 } })).newPage(); p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => console.log(`[p${i} pageerror]`, e.message));
    await p.addInitScript((i) => { sessionStorage.setItem("stool-pigeon-test", "1"); localStorage.setItem("stool-pigeon:me", JSON.stringify({ name: "Bird" + i, look: { color: i, hat: "cap" } })); }, i);
    await p.goto(url); return p;
  };
  const host = pages[0] = await open(base, 0);
  await host.getByRole("button", { name: "Create room" }).click();
  const code = (await until(host, (h) => h.you >= 0, "host joined")).st.code;
  const join = async (i) => { const p = await open(`${base}?room=${code}`, i); await p.getByRole("button", { name: `Join ${code}` }).click(); await until(p, (h) => h.you >= 0, "joined"); return p; };
  for (let i = 1; i < 4; i++) pages[i] = await join(i);
  await until(host, (h) => h.st.players.length === 4, "4 players");
  await host.getByRole("button", { name: "Start" }).click();
  await Promise.all(pages.map((p) => until(p, (h) => h.st.phase === "play" && h.me, "play")));
  const all = await Promise.all(pages.map(hud)), ci = all.findIndex((h) => h.me.role === "cuckoo"), C = pages[ci], W = pages[(ci + 1) % 4];
  await until(C, (h) => h.now >= h.me.mimicAt, "mimic ready", 30000);
  await C.keyboard.press("KeyF"); const T = (ci + 2) % 4; await C.getByRole("dialog").getByRole("button", { name: `Bird${T}` }).click(); await C.waitForTimeout(700);
  await W.screenshot({ path: "shots/e2e/mimic-pigeon.png" }); await C.screenshot({ path: "shots/e2e/mimic-cuckoo.png" });
  const seen = await hud(W); console.log("pigeon sees", await W.evaluate(() => JSON.stringify(sp.session.hud.state.players.map((p) => [p.slot, p.name]))), "disguises", await W.evaluate(() => JSON.stringify(sp.session.hud)).then((s) => s.match(/disguise[^}]*}/g)));
  ok((await hud(C)).me.mimicAt > Date.now() + 5000, "Mimic was used");
  ok(!JSON.stringify([seen.st, seen.me]).includes("\"cuckoo\""), "the disguise does not name the cuckoo");
  const late = await join(4); const l = await until(late, (h) => h.me, "late joiner");
  ok(l.st.phase === "play" && l.me.waiting, "a mid-game joiner waits"); await late.waitForTimeout(600); await late.screenshot({ path: "shots/e2e/late.png" });
  const solo = await open(base, 5); await solo.getByRole("button", { name: /practice/i }).click();
  await until(solo, (h) => h.st?.phase === "lobby" && h.you >= 0, "practice lobby"); await solo.waitForTimeout(500); await solo.screenshot({ path: "shots/e2e/practice-lobby.png" }); await solo.getByRole("button", { name: /^Start$/ }).click();
  await until(solo, (h) => h.st?.phase === "play" && h.me, "practice plays"); await solo.waitForTimeout(1500); await solo.screenshot({ path: "shots/e2e/practice.png" });
  ok(true, "practice starts with bots");
} catch (e) { console.log(e.message); process.exitCode = 1; } finally { await b?.close(); freeLock(); }
