// Drives the pause menu and the quests it shows: keys, controller, Show me, Take me there, the tour, old saves, people.
// node scripts/menu-test.mjs [base] [menu,travel,quests,people]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:4008/cwru";
const parts = (process.argv[3] || "menu,travel,quests,people").split(",");
const OUT = "shots/menu-test";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, info = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info !== "" ? "  " + info : ""}`);
};
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--autoplay-policy=no-user-gesture-required", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});

async function join(save, { room = "menutest", offline = true, name = "Tester" } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  await page.addInitScript(
    ([save, name]) => {
      if (save && !localStorage.getItem("cwru-progress")) localStorage.setItem("cwru-progress", JSON.stringify(save));
      // a pretend controller the test can press
      window.__pad = { mapping: "standard", connected: true, id: "test", index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => (window.__padOn ? [window.__pad] : []);
    },
    [save, name],
  );
  await page.goto(`${BASE}?room=${room}&t=13&w=clear${offline ? "&offline=1" : ""}`);
  await page.waitForFunction(() => window.__ui, null, { timeout: 90000 });
  await page.evaluate(() => window.__ui.play());
  await page.waitForFunction(() => window.__cwru, null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  return page;
}
const S = (p) => p.evaluate(() => ({ ...window.__cwru.player.state, quest: window.__cwru.life.quest(), camYaw: window.__cwru.cam.yaw, done: window.__cwru.life.progress().done, lvl: window.__cwru.life.progress().level, inside: !!window.__cwru.interiors.inside }));
const menu = (p) => p.locator("[data-menu]");
const open = async (p) => {
  if (!(await menu(p).count())) await p.evaluate(() => window.__ui.open("pause"));
  await menu(p).waitFor();
  await sleep(350);
};
const focused = (p) => p.evaluate(() => (document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "").trim());
const btn = (p, n) => menu(p).getByRole("button", { name: n }).first();
const pad = async (p, i) => {
  await p.evaluate((i) => (window.__pad.buttons[i] = { pressed: true, value: 1 }), i);
  await sleep(130);
  await p.evaluate((i) => (window.__pad.buttons[i] = { pressed: false, value: 0 }), i);
  await sleep(200);
};

const OLD = { v: 1, xp: 30, level: 4, coins: 120, unlocked: ["hat-cap"], done: ["welcome", "squirrel", "coffee", "class", "spartie", "club:Film Society"], stats: { coffees: 2, dailyIdx: 1 } };

if (parts.includes("menu")) {
  const p = await join(OLD);
  let s = await S(p);
  check("old save keeps level and quests", s.lvl >= 4 && s.done.includes("coffee") && s.quest?.id === "fountain", `level ${s.lvl}, next ${s.quest?.id}`);
  await p.bringToFront();
  await p.keyboard.press("Escape");
  await sleep(600);
  check("Esc opens the menu", await menu(p).count());
  check("Resume has the focus", (await focused(p)) === "Resume", await focused(p));
  const seq = [];
  for (const k of ["ArrowDown", "ArrowDown", "ArrowUp", "ArrowRight", "ArrowDown"]) {
    await p.keyboard.press(k);
    seq.push(await focused(p));
  }
  check("arrows move around", new Set(seq).size >= 3 && !seq.includes(""), seq.join(" > "));
  await btn(p, /^people/i).focus();
  await p.keyboard.press("Enter");
  await sleep(300);
  check("Enter opens People", await menu(p).getByText(/just you|offline/i).count());
  await p.screenshot({ path: `${OUT}/people-empty.png` });
  await p.keyboard.press("Escape");
  await sleep(500);
  check("Esc closes the menu", !(await menu(p).count()));
  // controller
  await p.evaluate(() => (window.__padOn = true));
  await sleep(300);
  await pad(p, 9);
  await sleep(500);
  check("pad Menu opens it", await menu(p).count());
  await pad(p, 13);
  await pad(p, 13);
  const f = await focused(p);
  await pad(p, 0);
  check("pad D-pad and A pick a page", /people/i.test(f) && (await menu(p).locator("[aria-current=page]").textContent()).includes("People"), f);
  await pad(p, 1);
  check("pad B goes back to Campus", (await menu(p).locator("[aria-current=page]").textContent()).includes("Campus"));
  await p.screenshot({ path: `${OUT}/pad.png` });
  await pad(p, 1);
  await sleep(400);
  check("pad B again resumes", !(await menu(p).count()));
  const a0 = (await S(p)).anim;
  check("B did not reach the game", a0 !== "crouch", a0);
  await p.evaluate(() => (window.__padOn = false));
  // Show me
  await open(p);
  await btn(p, "Show me").click();
  await sleep(1400);
  s = await S(p);
  const want = Math.atan2(-(s.quest.target.x - s.x), -(s.quest.target.z - s.z));
  const off = Math.abs(Math.atan2(Math.sin(want - s.camYaw), Math.cos(want - s.camYaw)));
  check("Show me turns the camera to the target", off < 0.25 && !(await menu(p).count()), off.toFixed(2));
  await p.screenshot({ path: `${OUT}/show.png` });
  // guide to a stop and stop
  await open(p);
  await btn(p, /^severance/i).click();
  await sleep(200);
  await btn(p, "Show me").click();
  await sleep(800);
  s = await S(p);
  check("Show me on a tour place guides there", s.quest?.id === "guide", s.quest?.title);
  await open(p);
  await btn(p, "Stop").click();
  await sleep(400);
  s = await S(p);
  check("Stop goes back to the quest", s.quest?.id === "fountain", s.quest?.id);
  // settings
  await btn(p, /settings/i).click();
  await sleep(300);
  check("controls never say K or Ride B", !(await menu(p).locator("kbd").allTextContents()).includes("K"));
  check("no Room wording", !/\broom\b/i.test(await menu(p).innerText()));
  await p.keyboard.press("Escape");
  await sleep(300);
  // clicking outside resumes; the map and wardrobe open from here
  if (!(await menu(p).count())) await open(p);
  await btn(p, "Open the campus map").click();
  await sleep(500);
  check("map opens from the menu", !(await menu(p).count()) && (await p.locator("canvas").count()) > 1);
  await p.screenshot({ path: `${OUT}/map.png` });
  await p.keyboard.press("Escape");
  await sleep(400);
  check("no page errors", !p.errors.length, p.errors.join(" | ").slice(0, 300));
  await p.context().close();
}

const STOPS = ["welcome", "fountain", "adelbert", "strosacker", "amasa", "severance", "lagoon", "cma", "ksl", "tink", "pbl", "thinkbox", "elephant"];
if (parts.includes("travel")) {
  const p = await join(null);
  await p.addStyleTag({ content: ".pointer-events-none.absolute.inset-0.z-10{opacity:0}" });
  for (const id of STOPS) {
    await p.evaluate((id) => window.__cwru.game.goTo(id), id);
    await sleep(1500);
    const r = await p.evaluate((id) => {
      const { player, world, life, game } = window.__cwru;
      const s = player.state;
      return { x: s.x, y: s.y, z: s.z, ground: s.onGround ?? s.grounded, t: life.tourPoint(id), found: life.progress().done.includes("tour:" + id), surf: world.surfaceAt?.(s.x, s.z) };
    }, id);
    check(`tour ${id}`, r.found && r.t, `at ${r.x.toFixed(0)},${r.y.toFixed(1)},${r.z.toFixed(0)} on ${r.surf}`);
    await p.screenshot({ path: `${OUT}/tour-${id}.png` });
  }
  const s = await S(p);
  check("all 13 found", s.done.filter((d) => d.startsWith("tour:")).length >= 13, s.done.length);
  check("graduation cap earned", await p.evaluate(() => window.__cwru.life.progress().unlocked.includes("hat-grad")));
  await open(p);
  await p.screenshot({ path: `${OUT}/tour-done.png` });
  await btn(p, /^resume$/i).click();
  // leaving a ride: travel while on a bike
  await p.evaluate(() => window.__cwru.game.act({ t: "bike" }));
  await sleep(1200);
  await p.evaluate(() => window.__cwru.game.goTo("lagoon"));
  await sleep(1500);
  const b = await p.evaluate(() => ({ riding: window.__cwru.player.riding, x: window.__cwru.player.state.x, z: window.__cwru.player.state.z, t: window.__cwru.life.tourPoint("lagoon") }));
  check("travel works from a ride", Math.hypot(b.x - b.t.x, b.z - b.t.z) < 25, JSON.stringify(b));
  check("no page errors", !p.errors.length, p.errors.join(" | ").slice(0, 300));
  await p.context().close();
}

if (parts.includes("quests")) {
  const p = await join(null);
  await p.bringToFront();
  const E = async () => {
    await p.keyboard.down("e");
    await sleep(70);
    await p.keyboard.up("e");
  };
  const start = { id: null };
  for (let i = 0; i < 14; i++) {
    const s = await S(p);
    const id = s.quest?.id;
    if (!id || id.startsWith("d-")) break;
    const title = s.quest.title, hasT = !!s.quest.target;
    let ok = false;
    for (let k = 0; k < 26 && !ok; k++) {
      const q = (await S(p)).quest;
      if (q?.id !== id) { ok = true; break; }
      if (q.target && k % 4 === 0) {
        if (["welcome", "squirrel", "spartie", "wheels"].includes(id)) await p.evaluate(() => { const c = window.__cwru, t = c.life.quest().target; const dx = c.player.state.x - t.x, dz = c.player.state.z - t.z, d = Math.hypot(dx, dz) || 1; c.player.teleport(t.x + (dx / d) * 1.3, t.z + (dz / d) * 1.3, Math.atan2(dx, dz)); });
        else await p.evaluate(() => { const c = window.__cwru, t = c.life.quest().target; c.player.teleport(t.x, t.z, 0); });
      }
      await sleep(700);
      if (!["fountain", "class", "relays", "lagoon", "gehry", "srv"].includes(id)) await E();
      if (id === "wheels" && k === 8) await p.evaluate(() => window.__cwru.game.act({ t: "bike" }));
      await sleep(350);
    }
    if (id === "wheels") { await E(); await sleep(600); }
    check(`quest ${id}: ${title}`, ok, hasT ? "" : "no target");
    if (!ok) {
      await p.screenshot({ path: `${OUT}/quest-${id}.png` });
      break;
    }
  }
  const e = await S(p);
  check("then a daily", e.quest?.id?.startsWith("d-"), `${e.quest?.id} "${e.quest?.title}"`);
  await open(p);
  await p.screenshot({ path: `${OUT}/daily.png` });
  check("no page errors", !p.errors.length, p.errors.join(" | ").slice(0, 300));
  await p.context().close();
}

if (parts.includes("people")) {
  const room = "menu" + Date.now();
  const a = await join(null, { room, offline: false });
  const b = await join(null, { room, offline: false });
  await b.evaluate(() => window.__cwru.game.goTo("lagoon"));
  await sleep(2500);
  await a.bringToFront();
  await open(a);
  await btn(a, /^people/i).click();
  await sleep(600);
  await a.screenshot({ path: `${OUT}/people.png` });
  const go = btn(a, "Go to");
  if (await go.count()) {
    await go.click();
    await sleep(1500);
    const [x, y] = [await S(a), await S(b)];
    const d = Math.hypot(x.x - y.x, x.z - y.z);
    check("Go to lands beside the other player", d < 15, d.toFixed(1) + " m");
    await a.screenshot({ path: `${OUT}/goto.png` });
  } else check("People lists the other player", false);
}
await browser.close();
console.log(bad ? `${bad} FAILED` : "ALL PASS");
process.exit(bad ? 1 : 0);
