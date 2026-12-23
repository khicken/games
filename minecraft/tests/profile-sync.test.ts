// Run: npx tsx --test tests/profile-sync.test.ts
// Graphics settings stay per device when settings sync to a profile.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeSettings } from "../src/game/ui/settings";
import { account } from "../src/game/cloud/account";
import { pullProfile } from "../src/game/cloud/profile-sync";

const local = new Map<string, string>();
let phone = false;
let remote: { settings: Record<string, unknown> | null; packs: string[]; playerName: string; updatedAt: number } | null = null;

Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => void local.set(k, v), removeItem: (k: string) => void local.delete(k) },
  window: { matchMedia: (q: string) => ({ matches: phone && q === "(pointer: coarse)" }) },
});
Object.defineProperty(globalThis, "navigator", { configurable: true, get: () => ({ maxTouchPoints: phone ? 5 : 0 }) });
globalThis.fetch = (async (_url: unknown, init?: { method?: string; body?: string }) => {
  if (init?.method === "PUT") {
    const next = JSON.parse(init.body!);
    if (!remote || next.updatedAt >= remote.updatedAt) remote = next;
  }
  return new Response(JSON.stringify({ profile: remote }), { headers: { "content-type": "application/json" } });
}) as typeof fetch;
account().user = "tester";

const DESKTOP = { renderDistance: 24, graphics: "fancy", clouds: true, maxFps: 260, fov: 90, autoQuality: false };
const PHONE = { renderDistance: 5, graphics: "fast", clouds: false, maxFps: 60, fov: 70, autoQuality: false };

function device(isPhone: boolean, settings: object | null, at: number) {
  phone = isPhone;
  local.clear();
  if (settings) local.set("mc-settings", JSON.stringify(settings));
  if (at) local.set("mc-profile-at", String(at));
}
const settings = () => mergeSettings(JSON.parse(local.get("mc-settings")!));
const profile = (s: object | null, updatedAt: number) => (remote = { settings: s as Record<string, unknown>, packs: [], playerName: "", updatedAt });

test("a phone takes the desktop's other settings but keeps its own graphics", async () => {
  profile(DESKTOP, 100);
  device(true, PHONE, 0);
  await pullProfile();
  const s = settings();
  assert.equal(s.fov, 90);
  assert.deepEqual([s.renderDistance, s.graphics, s.clouds, s.maxFps], [5, "fast", false, 60]);
});

test("a phone with no settings yet keeps the phone defaults", async () => {
  profile(DESKTOP, 100);
  device(true, null, 0);
  await pullProfile();
  const s = settings();
  assert.deepEqual([s.fov, s.renderDistance, s.graphics, s.clouds, s.autoQuality], [90, 6, "fast", false, true]);
});

test("a phone's upload does not change the desktop's graphics", async () => {
  profile(DESKTOP, 100);
  device(true, PHONE, 0);
  await pullProfile();
  local.set("mc-settings", JSON.stringify({ ...settings(), fov: 50, renderDistance: 4, graphics: "fast" }));
  local.set("mc-profile-at", "200");
  await pullProfile();
  assert.equal(remote!.settings!.fov, 50);
  assert.equal(remote!.settings!.renderDistance, 24);
  assert.equal(remote!.settings!.graphics, "fancy");

  device(false, DESKTOP, 100);
  await pullProfile();
  const s = settings();
  assert.deepEqual([s.fov, s.renderDistance, s.graphics, s.maxFps], [50, 24, "fancy", 260]);
});

test("a phone with newer settings than the profile leaves the desktop's graphics in it", async () => {
  profile(DESKTOP, 100);
  device(true, PHONE, 200);
  await pullProfile();
  assert.deepEqual([remote!.settings!.fov, remote!.settings!.renderDistance, remote!.settings!.maxFps], [70, 24, 260]);
});

test("a phone with nothing from a desktop uploads no graphics, and a desktop keeps its own", async () => {
  remote = null;
  device(true, PHONE, 200);
  await pullProfile();
  assert.ok(!("renderDistance" in remote!.settings!) && !("graphics" in remote!.settings!));
  device(false, DESKTOP, 100);
  await pullProfile();
  assert.equal(settings().renderDistance, 24);
});

test("desktops still share graphics, and old or empty profiles load", async () => {
  profile(DESKTOP, 100);
  device(false, null, 0);
  await pullProfile();
  assert.equal(settings().renderDistance, 24);
  profile({ fov: 80 }, 300);
  await pullProfile();
  assert.deepEqual([settings().fov, settings().renderDistance], [80, 24]);
  profile(null, 400);
  await pullProfile();
  assert.equal(settings().fov, 80);
});
