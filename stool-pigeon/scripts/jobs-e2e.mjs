// Plays every job once with real mouse events (desktop) and real touch events (phone).
// npx tsx scripts/jobs-e2e.mjs [kind ...]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { freeLock, launch, takeLock } from "./shot.mjs";
import * as P from "../src/jobs/puzzles.ts";
import { JOB_KINDS } from "../src/shared/contracts.ts";

const BASE = "http://localhost:3400/stool-pigeon/lab/jobs";
const SEED = Number(process.env.SEED ?? 3);
const kinds = process.argv.slice(2).length ? process.argv.slice(2) : [...JOB_KINDS];
const MODES = [
  { name: "desktop", suffix: "", opts: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 } },
  { name: "touch", suffix: "-phone", opts: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 } },
];

function hands(page, cdp) {
  const client = async (p) => {
    const r = await page.locator("[data-stage]").boundingBox();
    return { x: r.x + (p.x / 360) * r.width, y: r.y + (p.y / 300) * r.height };
  };
  const send = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [p] : [] });
  const down = async (p) => {
    const c = await client(p);
    if (cdp) return send("touchStart", c);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
  };
  const move = async (p) => {
    const c = await client(p);
    if (cdp) return send("touchMove", c);
    await page.mouse.move(c.x, c.y);
  };
  const up = async () => (cdp ? send("touchEnd") : page.mouse.up());
  const rest = (ms = 250) => page.waitForTimeout(ms);
  const tap = async (p) => { await down(p); await up(); await rest(); };
  const drag = async (a, b, steps = 12) => {
    await down(a);
    for (let i = 1; i <= steps; i++) { await move({ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }); await rest(16); }
    await up();
    await rest();
  };
  return { down, up, tap, drag, rest };
}

const clockTip = (deg, r) => ({ x: 232 + Math.sin((deg * Math.PI) / 180) * r, y: 150 - Math.cos((deg * Math.PI) / 180) * r });

const PLAY = {
  async clock(h) {
    const { start, target } = P.genClock(SEED);
    await h.drag(clockTip(start.m * 6, 94), clockTip(target.m * 6, 94));
    await h.drag(clockTip(start.h * 30 + target.m / 2, 60), clockTip(target.h * 30 + target.m / 2, 60));
  },
  async coffee(h) {
    const { line } = P.genCoffee(SEED);
    await h.down({ x: 180, y: 200 });
    await h.rest((line / P.POUR_PER_S) * 1000);
    await h.up();
  },
  async crumbs(h) {
    const { items, bowl } = P.genCrumbs(SEED);
    for (const it of items) {
      // crumbs are carried to the bowl, pebbles get a quick flick down off the table
      if (it.crumb) await h.drag(it, bowl);
      else await h.drag(it, { x: it.x, y: 296 }, 4);
    }
  },
  async grip(h, page) {
    for (let i = 0; i < 3; i++) {
      const { zones } = P.genGrip(SEED);
      await page.waitForFunction((z) => Math.abs(Number(document.querySelector("[data-angle]")?.getAttribute("data-angle")) - z) < 9, zones[i], { polling: "raf" });
      await h.down({ x: 180, y: 250 });
      await h.up();
      await h.rest(150);
    }
  },
  async kite(h) {
    const { start, answer } = P.genKite(SEED);
    const at = start.map((p) => ({ ...p }));
    // the strings can come apart before every knot is home
    const go = async (i, to) => { if (await h.done()) return; await h.drag(at[i], to); at[i] = to; };
    let parked = 0;
    for (let i = 0; i < at.length; i++) {
      const j = at.findIndex((p, k) => k !== i && P.dist(p, answer[i]) < 30);
      if (j >= 0) await go(j, { x: 150 + 60 * (parked++ % 2), y: 150 });
      if (P.dist(at[i], answer[i]) > 1) await go(i, answer[i]);
    }
  },
  async marquee(h) {
    const { start } = P.genMarquee(SEED);
    for (const [i, k] of start.entries()) for (let n = 0; n < Math.abs(k); n++) await h.tap({ x: 57 + i * 82, y: 153 });
  },
  async photo(h) {
    const { startX, target } = P.genPhoto(SEED);
    await h.drag({ x: startX, y: 180 }, { x: P.slotX(target) + 9, y: 180 });
    await h.tap({ x: 180, y: 268 });
  },
  async pipes(h) {
    const { start, answer, path } = P.genPipes(SEED);
    for (const i of path) {
      const n = (answer[i].rot - start[i].rot + 4) % (start[i].bend ? 4 : 2);
      for (let k = 0; k < n; k++) {
        if (await h.done()) return;
        await h.tap({ x: 100 + (i % 3) * 80, y: 70 + Math.floor(i / 3) * 80 });
      }
    }
  },
  async post(h) {
    const { slots, letters } = P.genPost(SEED);
    // one wrong drop first: it has to bounce back
    const wrong = slots.findIndex((s) => !P.sameStamp(s, letters[0]));
    await h.drag({ x: 48, y: 240 }, { x: 48 + wrong * 88, y: 80 });
    for (const [i, l] of letters.entries()) await h.drag({ x: 48 + i * 88, y: 240 }, { x: 48 + slots.findIndex((s) => P.sameStamp(s, l)) * 88, y: 80 });
  },
  async scale(h) {
    let left = P.genScale(SEED).target;
    while (left) { const w = Math.min(3, left); await h.tap({ x: 90 * w, y: 264 }); left -= w; }
  },
};

mkdirSync("shots", { recursive: true });
const results = [];
for (const mode of MODES) {
  for (const kind of kinds) {
    await takeLock();
    let b;
    try {
      b = await launch();
      const page = await (await b.newContext(mode.opts)).newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && !m.location().url.endsWith("favicon.ico") && errors.push(`${m.text().slice(0, 200)} ${m.location().url}`));
      const cdp = mode.opts.hasTouch ? await page.context().newCDPSession(page) : null;
      const open = async () => {
        await page.goto(`${BASE}?k=${kind}&seed=${SEED}`);
        await page.locator("[data-stage]").waitFor({ timeout: 60000 });
        await page.waitForTimeout(300);
      };
      await open();
      await page.screenshot({ path: `shots/job-${kind}${mode.suffix}.png` });
      const done = () => page.evaluate(() => window.__job?.done ?? 0);
      const h = { ...hands(page, cdp), done: async () => (await page.locator(".job-stamp").count()) > 0 || (await done()) > 0 };
      const t0 = Date.now();
      await PLAY[kind](h, page);
      await page.waitForFunction(() => window.__job?.done === 1, null, { timeout: 4000 }).catch(async (e) => {
        await page.screenshot({ path: `shots/fail-${kind}${mode.suffix}.png` });
        throw e;
      });
      const secs = (Date.now() - t0) / 1000;
      await page.waitForTimeout(600);
      assert.equal(await done(), 1, "onDone once");
      // Esc on desktop, the X button on touch
      await open();
      if (cdp) await page.locator(".job-x").tap();
      else await page.keyboard.press("Escape");
      await page.waitForFunction(() => window.__job?.closed === 1, null, { timeout: 2000 });
      assert.ok(!errors.length, errors.join(" | "));
      results.push(`${mode.name.padEnd(8)}${kind.padEnd(9)}ok  ${secs.toFixed(1)} s`);
    } catch (e) {
      results.push(`${mode.name.padEnd(8)}${kind.padEnd(9)}FAIL ${e.message.split("\n")[0]}`);
      process.exitCode = 1;
    } finally {
      await b?.close();
      freeLock();
    }
    console.log(results.at(-1));
  }
}
