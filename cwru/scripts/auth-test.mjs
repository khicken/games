// Case sign-in and CaseCard doors, end to end. Never uses a real Google account: it signs fake ID tokens with a local
// RSA key and points the dev server at that key through AUTH_TEST_JWKS_FILE (honored only when NODE_ENV !== production).
//
// usage:
//   off: sign-in not set up (no NEXT_PUBLIC_GOOGLE_CLIENT_ID): no sign-in UI, every door opens, routes refuse.
//     npx next dev -p 3314            ->  node scripts/auth-test.mjs http://localhost:3314/cwru off
//   on: a fake client id and a local test key (the script writes the key file before it calls the server):
//     NEXT_PUBLIC_GOOGLE_CLIENT_ID=test-client.apps.googleusercontent.com AUTH_SECRET=<32+ chars> \
//     AUTH_TEST_JWKS_FILE=<tmp>/cwru-auth-test-jwks.json npx next dev -p 3315
//                                     ->  node scripts/auth-test.mjs http://localhost:3315/cwru on [jwksFile]
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

const BASE = process.argv[2] || "http://localhost:3315/cwru";
const MODE = process.argv[3] || "on";
const JWKS_FILE = process.argv[4] || join(tmpdir(), "cwru-auth-test-jwks.json");
const CLIENT = "test-client.apps.googleusercontent.com";
const OUT = "shots/auth";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = "") => {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  " + info : ""}`);
};
const API = BASE + "/api/auth";
const H = { "Content-Type": "application/json", "X-CWRU-Auth": "1" };
const postGoogle = (credential, headers = H) => fetch(`${API}/google`, { method: "POST", headers, body: JSON.stringify({ credential }) });

// ---------------------------------------------------------------------------------------------
// Route checks

let key = null, otherKey = null;
const now = () => Math.floor(Date.now() / 1000);
async function idToken(over = {}, k = key) {
  const claims = { email: "abc123@case.edu", email_verified: true, hd: "case.edu", name: "Alex Spartan", picture: "https://lh3.googleusercontent.com/a/test", ...over.claims };
  for (const [c, v] of Object.entries(claims)) if (v === undefined) delete claims[c];
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: k.kid })
    .setIssuer(over.iss ?? "https://accounts.google.com")
    .setAudience(over.aud ?? CLIENT)
    .setSubject("1234567890")
    .setIssuedAt(over.iat ?? now() - 10)
    .setExpirationTime(over.exp ?? now() + 3600)
    .sign(k.privateKey);
}
const cookieOf = (r) => r.headers.getSetCookie?.().find((c) => c.startsWith("cwru_session=")) ?? "";

if (MODE === "off") {
  const me = await fetch(`${API}/me`).then((r) => r.json());
  check("off: /me is null", me.user === null, JSON.stringify(me));
  const r = await postGoogle("a.b.c");
  check("off: sign-in route refuses (503)", r.status === 503, String(r.status));
} else {
  const mk = async (kid) => {
    const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
    return { kid, privateKey, jwk: { ...(await exportJWK(publicKey)), kid, alg: "RS256", use: "sig" } };
  };
  key = await mk("test-1");
  otherKey = await mk("test-2"); // not in the JWKS
  writeFileSync(JWKS_FILE, JSON.stringify({ keys: [key.jwk] }));

  const ok = await postGoogle(await idToken());
  const body = await ok.json();
  const sc = cookieOf(ok);
  check("valid case.edu token -> 200", ok.status === 200, String(ok.status) + " " + JSON.stringify(body));
  check("returns name, Case ID, picture (no email)", body.user?.name === "Alex Spartan" && body.user?.caseId === "abc123" && body.user?.picture && !JSON.stringify(body).includes("@"), JSON.stringify(body.user));
  check("session cookie: HttpOnly, SameSite=Lax, Path=/cwru", /HttpOnly/i.test(sc) && /SameSite=Lax/i.test(sc) && /Path=\/cwru/i.test(sc), sc.replace(/=[^;]{20,}/, "=…"));
  const cookie = sc.split(";")[0];
  const me = await fetch(`${API}/me`, { headers: { cookie } }).then((r) => r.json());
  check("/me with the cookie -> the user", me.user?.caseId === "abc123", JSON.stringify(me));
  const bad = cookie.slice(0, -3) + (cookie.endsWith("aaa") ? "bbb" : "aaa");
  const me2 = await fetch(`${API}/me`, { headers: { cookie: bad } }).then((r) => r.json());
  check("/me with a tampered cookie -> null", me2.user === null);
  const so = await fetch(`${API}/signout`, { method: "POST", headers: { ...H, cookie }, body: "{}" });
  check("signout clears the cookie", so.status === 200 && /Max-Age=0/i.test(cookieOf(so)), cookieOf(so));

  const cases = [
    ["wrong audience", { aud: "someone-else.apps.googleusercontent.com" }, 401],
    ["wrong issuer", { iss: "https://evil.example.com" }, 401],
    ["expired", { iat: now() - 7200, exp: now() - 3600 }, 401],
    ["unverified email", { claims: { email_verified: false } }, 403],
    ["gmail account", { claims: { email: "abc123@gmail.com", hd: undefined } }, 403],
    ["case.edu look-alike domain", { claims: { email: "abc123@case.edu.evil.com", hd: undefined } }, 403],
    ["other Workspace hd", { claims: { hd: "evil.edu" } }, 403],
  ];
  for (const [name, over, want] of cases) {
    const r = await postGoogle(await idToken(over));
    check(`rejects ${name} (${want})`, r.status === want, String(r.status));
  }
  const forged = await postGoogle(await idToken({}, otherKey));
  check("rejects a token signed by an unknown key", forged.status === 401, String(forged.status));
  const noHd = await postGoogle(await idToken({ claims: { hd: undefined, email: "xyz9@case.edu" } }));
  check("accepts a verified @case.edu email without hd", noHd.status === 200, String(noHd.status));
  const csrf = await postGoogle(await idToken(), { "Content-Type": "text/plain" });
  check("rejects a POST without the JSON + X-CWRU-Auth header (CSRF)", csrf.status === 400, String(csrf.status));
  const junk = await postGoogle("not-a-token");
  check("rejects junk", junk.status === 400, String(junk.status));
}

// ---------------------------------------------------------------------------------------------
// In the game

const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: false,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--autoplay-policy=no-user-gesture-required", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const room = "auth-" + Math.random().toString(36).slice(2, 7);
async function open(cookie) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  if (cookie) {
    const u = new URL(BASE);
    await ctx.addCookies([{ name: "cwru_session", value: cookie.split("=").slice(1).join("="), domain: u.hostname, path: "/cwru", httpOnly: true, sameSite: "Lax" }]);
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/WebSocket|relay|ERR_|404|gsi|accounts\.google|GSI_LOGGER|403/.test(m.text()) && errors.push(m.text()));
  await page.goto(`${BASE}?room=${room}&t=13&w=clear`);
  await page.waitForTimeout(2500);
  return { ctx, page, errors };
}
const play = async (p) => {
  await p.page.getByRole("button", { name: /^play$/i }).first().click();
  await p.page.waitForFunction(() => !!window.__cwru, null, { timeout: 90000 });
  await p.page.waitForTimeout(1500);
};
const W = (p, f, arg) => p.page.evaluate(f, arg);
const atDoor = (p, d, back = 1.6) =>
  W(p, ([d, back]) => {
    const yaw = Math.atan2(d.nx, d.nz);
    window.__cwru.player.teleport(d.x + d.nx * back, d.z + d.nz * back, yaw);
    window.__cwru.cam.snap(yaw, 0.2);
  }, [d, back]);
const tapE = async (p) => {
  await p.page.keyboard.down("e");
  await sleep(90);
  await p.page.keyboard.up("e");
};
const insideSoon = async (p) => {
  for (let i = 0; i < 20; i++) {
    if (await W(p, () => window.__cwru.interiors.inside)) return true;
    await sleep(100);
  }
  return false;
};

if (MODE === "off") {
  const A = await open();
  const btn = await A.page.locator("[data-case-account]").count();
  check("off: no sign-in UI on the title", btn === 0);
  await play(A);
  const doors = await W(A, () => window.__cwru.interiors.doors());
  check("off: every door opens", doors.length > 50 && doors.every((d) => d.open), `${doors.filter((d) => d.open).length}/${doors.length}`);
  const dorm = doors.find((d) => !d.landmark && /hall|house|village/i.test(d.name)) ?? doors.find((d) => !d.landmark);
  await atDoor(A, dorm);
  await sleep(500);
  await tapE(A);
  check("off: a non-public building still opens", await insideSoon(A), dorm.name || dorm.bid);
  check("off: no page errors", A.errors.length === 0, A.errors.slice(0, 2).join(" | "));
} else {
  // ---- guest ----
  const A = await open();
  const out = A.page.locator('[data-case-account="out"]');
  check("title: Sign in with Case shown", (await out.count()) === 1);
  await A.page.screenshot({ path: `${OUT}/00-title-guest.png` });
  await out.click();
  await sleep(1200);
  check("title: sign-in sheet opens", (await A.page.locator("[data-case-signin]").count()) === 1);
  await A.page.screenshot({ path: `${OUT}/01-signin-sheet.png` });
  await A.page.keyboard.press("Escape");
  await sleep(400);
  check("title: Esc closes the sheet", (await A.page.locator("[data-case-signin]").count()) === 0);
  await play(A);
  const doors = await W(A, () => window.__cwru.interiors.doors());
  const shut = doors.filter((d) => !d.open);
  const ksl = doors.find((d) => d.landmark === "ksl");
  check("guest: KSL is open to the public", ksl?.open === true);
  check("guest: some buildings need a CaseCard", shut.length > 10, `${shut.length} shut, ${doors.length - shut.length} public`);
  console.log("public:", doors.filter((d) => d.open && d.name).map((d) => d.name).slice(0, 40).join(", "));
  const target = shut.find((d) => /hall|house/i.test(d.name)) ?? shut[0];
  await atDoor(A, target);
  await sleep(500);
  const pr = await W(A, () => window.__cwru.interiors.prompt());
  check("guest: locked prompt at a CaseCard door", pr === "CaseCard required", pr);
  await tapE(A);
  await sleep(700);
  check("guest: the door stays shut", !(await W(A, () => window.__cwru.interiors.inside)));
  const card = A.page.locator("[data-locked]");
  check("guest: locked-door message", (await card.count()) === 1 && /CaseCard required/.test(await card.innerText()), target.name);
  await A.page.screenshot({ path: `${OUT}/02-locked.png` });
  await card.getByRole("button", { name: /sign in/i }).click();
  await sleep(1000);
  check("guest: Sign in opens the sheet in game", (await A.page.locator("[data-case-signin]").count()) === 1);
  await A.page.keyboard.press("Escape");
  await sleep(400);
  await atDoor(A, ksl);
  await sleep(500);
  await tapE(A);
  check("guest: KSL lets you in", await insideSoon(A));
  await W(A, () => window.__cwru.interiors.exit());

  // ---- signed in (the session cookie from a fake token) ----
  const r = await postGoogle(await idToken());
  const B = await open(cookieOf(r).split(";")[0]);
  const inn = B.page.locator('[data-case-account="in"]');
  check("title: signed-in state shown", (await inn.count()) === 1 && /abc123/i.test(await inn.innerText()), (await inn.count()) ? await inn.innerText() : "");
  await B.page.screenshot({ path: `${OUT}/03-title-signed-in.png` });
  await play(B);
  const bd = await W(B, () => window.__cwru.interiors.doors());
  check("Case student: every door opens", bd.every((d) => d.open));
  const t2 = bd.find((d) => d.bid === target.bid);
  await atDoor(B, t2);
  await sleep(500);
  await tapE(B);
  check("Case student: the CaseCard door opens", await insideSoon(B), t2.name);
  await W(B, () => window.__cwru.interiors.exit());
  // the badge reaches the other player (only name + flag on the wire)
  let seen = null;
  for (let i = 0; i < 40 && !seen; i++) {
    await sleep(1000);
    seen = await W(A, () => [...window.__cwru.net.players().values()].find((p) => p.verified) ?? null);
  }
  check("peer sees the Case badge flag", !!seen, seen ? seen.name : "");
  await B.page.bringToFront();
  await B.page.locator("[data-people]").click();
  await sleep(300);
  const list = B.page.locator("[data-people-list]");
  check("people list shows the Case badge", (await list.count()) === 1 && /case/i.test(await list.innerText()), (await list.count()) ? (await list.innerText()).replace(/\s+/g, " ") : "");
  await B.page.screenshot({ path: `${OUT}/04-people.png` });
  // the label over a verified player's head carries the badge (bring them face to face)
  await A.page.bringToFront();
  const bp = await W(A, () => [...window.__cwru.net.players().values()].find((p) => p.verified));
  await W(A, (bp) => {
    window.__cwru.player.teleport(bp.x, bp.z + 4, 0);
    window.__cwru.cam.snap(0, 0.15);
  }, bp);
  await sleep(1500);
  const tagged = await A.page.locator(".cl.cl-ver").count();
  check("name tag over a verified player has the badge", tagged >= 1, String(tagged));
  await A.page.screenshot({ path: `${OUT}/05-badge.png` });
  // pause menu: signed-in row with Sign out
  await B.page.bringToFront();
  await B.page.keyboard.press("Escape");
  await sleep(600);
  const pin = B.page.locator('[data-case-account="in"]');
  check("pause menu shows the Case account", (await pin.count()) === 1);
  await B.page.screenshot({ path: `${OUT}/06-pause.png` });
  await pin.getByRole("button", { name: /sign out/i }).click();
  await sleep(800);
  const bd2 = await W(B, () => window.__cwru.interiors.doors());
  check("after sign-out the CaseCard doors close again", bd2.some((d) => !d.open));
  check("after sign-out /me is null", (await W(B, (u) => fetch(u + "/me").then((r) => r.json()), API)).user === null);
  check("no page errors", A.errors.length + B.errors.length === 0, [...A.errors, ...B.errors].slice(0, 3).join(" | "));
}

await browser.close();
const fail = results.filter((r) => !r.ok);
console.log(`\n${results.length - fail.length}/${results.length} passed`);
process.exit(fail.length ? 1 : 0);
