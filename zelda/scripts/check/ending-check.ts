// Run: node --experimental-strip-types --import ./scripts/trials/register.mjs scripts/check/ending-check.ts
// The two endings: different words and mark, a held evening sky, a silent Tallow, and saves from before still load.
import * as THREE from "three";
import { createEnvSim } from "../../src/app/render-env";
import { createCompanion } from "../../src/app/companion";
import { migrate } from "../../src/app/save";
import { newProgress } from "../../src/app/state";
import { ENDINGS, markEnding, readEndings } from "../../src/app/ui-store";
import type { EnvState, FrameCtx, GameEvent } from "../../src/app/contracts";

let fails = 0;
const ok = (c: boolean, msg: string) => {
  if (!c) fails++;
  console.log(c ? "ok  " : "FAIL", msg);
};

ok(ENDINGS.keeper.title !== ENDINGS.sky.title && ENDINGS.keeper.lines.every((l) => !ENDINGS.sky.lines.includes(l)), "the two endings share no title or line");
ok([...ENDINGS.keeper.lines, ...ENDINGS.sky.lines].every((l) => l.length <= 75), "closing lines are short (75 characters or fewer)");

const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
ok(readEndings().length === 0, "no ending seen at first");
markEnding("sky");
ok(String(markEnding("sky")) === "sky" && String(markEnding("keeper")) === "keeper,sky", "seen endings add up, without doubles");
mem.set("hollowmere.endings.v1", "{bad");
ok(readEndings().length === 0, "a corrupt mark reads as none");

const env: EnvState = { timeOfDay: 8, daylight: 1, sunDir: new THREE.Vector3(), weather: "clear", rain: 0, wind: new THREE.Vector2(1, 0), wet: 0 } as EnvState;
const sim = createEnvSim(env);
sim.setWeather("storm", true);
sim.hold(17);
const seen: GameEvent[] = [];
for (let i = 0; i < 60 * 3600; i++) sim.update(1 / 60, 1 / 60, 0, 0, seen);
ok(env.timeOfDay === 17 && env.weather === "clear" && env.rain === 0 && seen.length === 0, `held sky after 1 h: ${env.timeOfDay} h, ${env.weather}, ${seen.length} events`);
sim.hold(null);
for (let i = 0; i < 60 * 60; i++) sim.update(1 / 60, 1 / 60, 0, 0, seen);
ok(env.timeOfDay > 17, `released clock runs again: ${env.timeOfDay.toFixed(2)} h`);

function says(choice: "keeper" | "sky" | null): string[] {
  const c = createCompanion(newProgress());
  const ctx = { realDt: 0.1, player: { pos: { x: 0, y: 0, z: 0 }, hp: 20, maxHp: 20 }, input: { move: { x: 0, y: 0 } }, enemies: [], quest: { endingChoice: choice } } as unknown as FrameCtx;
  const who: string[] = [];
  c.handle([{ type: "parry" } as unknown as GameEvent, { type: "waystone", id: "ws-glade", first: true } as unknown as GameEvent]);
  for (let i = 0; i < 1500; i++) for (const e of c.update(ctx)) if (e.type === "say") who.push(e.who);
  return who;
}
ok(says("keeper").includes("tallow"), "Keep Tallow: the lantern still talks");
const after = says("sky");
ok(!after.includes("tallow") && after.includes("oriel"), `Return Tallow: only Oriel speaks (${[...new Set(after)].join(",")})`);

const old = { v: 2, quest: { stage: "free", beacons: [true, true, true, true], barrierDown: true, wardenDefeated: true } };
const a = migrate(old)!;
ok(!!a && a.quest.stage === "free" && a.quest.endingChoice === null, "a free-roam save with no choice loads");
ok(migrate({ ...old, quest: { ...old.quest, endingChoice: "sky" } })!.quest.endingChoice === "sky", "a save with a choice keeps it");

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
