import assert from "node:assert/strict";
import { test } from "node:test";
import { LOADS, SUBJECTS } from "../src/jobs/art";
import * as P from "../src/jobs/puzzles";
import { ny } from "../src/maps/ny";
import { sf } from "../src/maps/sf";
import { sr } from "../src/maps/sr";
import { JOB_KINDS, type JobKind } from "../src/shared/contracts";

// Each check: the start is not a win, and a legal sequence of moves reaches one.
const CHECKS: Record<JobKind, (seed: number) => void> = {
  clock(s) {
    const p = P.genClock(s);
    assert.ok(!P.clockSolved(p.start, p.target));
    const t = P.setHour(P.setMinute(p.start, p.target.m * 6), p.target.h * 30 + p.target.m / 2);
    assert.ok(P.clockSolved(t, p.target));
  },
  coffee(s) {
    const p = P.genCoffee(s);
    assert.ok(!P.coffeeSolved(p.start, p.line));
    assert.ok(P.coffeeSolved(p.line, p.line) && !P.overPoured(p.line, p.line));
    assert.ok(p.line + P.POUR_BAND < 1, "band inside the cup");
  },
  crumbs(s) {
    const p = P.genCrumbs(s);
    assert.equal(p.items.length, 6);
    assert.ok(!P.crumbsSolved(p.items, p.items.map(() => "table")));
    for (const [i, a] of p.items.entries()) {
      assert.ok(!P.offTable(a) && P.dist(a, p.bowl) > P.BOWL_R + 20);
      for (const b of p.items.slice(i + 1)) assert.ok(P.dist(a, b) > 44, "items apart");
    }
    const where = p.items.map((it) => {
      const to = it.crumb ? p.bowl : { x: it.x, y: 290 };
      return P.flick(it.crumb, it, to, { x: 0, y: 0 }, p.bowl).where;
    });
    assert.ok(P.crumbsSolved(p.items, where));
  },
  grip(s) {
    const p = P.genGrip(s);
    assert.ok(!P.gripSolved(0));
    for (const z of p.zones) {
      let open = 0;
      for (let ms = 0; ms < 2300; ms += 10) if (P.gripHit(P.gripAngle(ms, p.phase), z)) open += 10;
      assert.ok(open >= 500, "each zone is open long enough per swing");
    }
  },
  kite(s) {
    const p = P.genKite(s);
    assert.ok(p.start.length === 4 || p.start.length === 5);
    assert.ok(!P.kiteSolved(p.start, p.edges));
    assert.ok(P.kiteSolved(p.answer, p.edges));
  },
  marquee(s) {
    const p = P.genMarquee(s);
    assert.ok(p.start.filter(Boolean).length >= 3, "3 or 4 taps");
    assert.ok(!P.marqueeSolved(p.start));
    let t = p.start;
    t = t.map(P.straighten);
    assert.ok(P.marqueeSolved(t));
  },
  photo(s) {
    const p = P.genPhoto(s);
    assert.ok(!P.photoSolved(p.startX, p.target));
    assert.ok(P.photoSolved(P.slotX(p.target), p.target));
  },
  pipes(s) {
    const p = P.genPipes(s);
    assert.ok(!P.pipesSolved(p.start, p.inRow, p.outRow));
    assert.ok(P.pipesSolved(p.answer, p.inRow, p.outRow));
    assert.ok(p.start.every((t, i) => t.bend === p.answer[i].bend), "turns alone solve it");
  },
  post(s) {
    const p = P.genPost(s);
    assert.ok(!P.postSolved([false, false, false, false]));
    for (const l of p.letters) assert.equal(p.slots.filter((x) => P.sameStamp(x, l)).length, 1);
  },
  scale(s) {
    const p = P.genScale(s);
    assert.ok(!P.scaleSolved(p.start, p.target));
    const loaves = [...Array(Math.floor(p.target / 3)).fill(3), ...(p.target % 3 ? [p.target % 3] : [])];
    assert.ok(loaves.length <= P.PAN_MAX && P.scaleSolved(loaves, p.target));
  },
};

for (const kind of JOB_KINDS)
  test(`job ${kind}: 500 seeds`, () => {
    for (let s = 0; s < 500; s++) CHECKS[kind](s);
  });

test("same seed, same puzzle", () => {
  for (const g of [P.genClock, P.genCoffee, P.genCrumbs, P.genGrip, P.genKite, P.genMarquee, P.genPhoto, P.genPipes, P.genPost, P.genScale])
    assert.deepEqual(g(7), g(7));
});

test("every station names what its job draws or spells", () => {
  for (const k of [sf, ny, sr].flatMap((m) => m.stations)) {
    assert.ok(k.label.length <= 26, k.label);
    if (k.kind === "marquee") assert.match(k.prop ?? "", /^[A-Z]{4}$/, k.label);
    if (k.kind === "photo") assert.ok(SUBJECTS[k.prop ?? ""], k.label);
    if (k.kind === "scale") assert.ok(LOADS[k.prop ?? ""], k.label);
  }
});
