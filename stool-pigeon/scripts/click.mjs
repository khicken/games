// Click-to-lobby and click-to-joined time. node scripts/click.mjs [base url] [cpu slowdown]
import { takeLock, freeLock, launch } from "./shot.mjs";
const base = process.argv[2] ?? "http://localhost:3401/stool-pigeon";
const cpu = Number(process.argv[3] ?? 1);
await takeLock(); let b;
try {
  b = await launch();
  for (const idle of [3000, 3000, 600]) { // 600: a player who clicks at once
    const c = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await c.newPage();
    p.on("pageerror", (e) => console.log("[pageerror]", e.message));
    await p.addInitScript(() => sessionStorage.setItem("stool-pigeon-test", "1"));
    if (cpu > 1) await (await c.newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: cpu });
    await p.goto(base); await p.waitForTimeout(idle);
    const load = await p.evaluate(() => { const n = performance.getEntriesByType("paint").find((x) => x.name === "first-contentful-paint"); const js = performance.getEntriesByType("resource").filter((r) => r.name.endsWith(".js")); return { fcp: Math.round(n?.startTime ?? 0), jsKB: Math.round(js.reduce((a, r) => a + r.encodedBodySize, 0) / 1024) }; });
    await p.evaluate(() => {
      window.long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.long.push([Math.round(e.startTime - (window.t0 ?? 0)), Math.round(e.duration)]); }).observe({ entryTypes: ["longtask"] });
      const b = [...document.querySelectorAll("button")].find((x) => x.textContent === "Create room");
      window.res = new Promise((r) => b.addEventListener("pointerdown", (e) => {
        const t0 = (window.t0 = e.timeStamp); const o = {};
        const f = () => { const n = Math.round(performance.now() - t0); if (!o.lobbyPainted && document.querySelector(".sp-lobby")) o.lobbyPainted = n; const s = window.sp; if (!o.joined && s?.session.hud.you >= 0) o.joined = n; if (!o.world && s?.view?.stats.ready) o.world = n; if (o.world && o.joined) { return setTimeout(() => r({ ...o, long: window.long }), 200); } if (n > 8000) return r({ ...o, fail: 1 }); requestAnimationFrame(f); };
        requestAnimationFrame(f);
      }, { capture: true }));
    });
    await p.getByRole("button", { name: "Create room" }).click();
    console.log(JSON.stringify({ idle, ...load, ...(await p.evaluate(() => window.res)) }));
    await c.close();
  }
} catch (e) { console.log(e.message); } finally { await b?.close(); freeLock(); }
