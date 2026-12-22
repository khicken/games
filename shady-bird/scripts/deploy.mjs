// npm run deploy: puts the room server on Cloudflare and the game on Vercel, then checks both.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PROJECT = "kalebkim-shady-bird";
const show = (cmd, args, env) => execFileSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } });
const step = (text) => console.log(`\n== ${text}`);

const who = spawnSync("npx", ["wrangler", "whoami"], { encoding: "utf8" });
if (/not authenticated/i.test(who.stdout + who.stderr)) {
  step("Sign in to Cloudflare in the browser window that opens");
  show("npx", ["wrangler", "login"]);
}

step("Room server");
const out = join(mkdtempSync(join(tmpdir(), "shady-bird-")), "out.ndjson");
show("npx", ["wrangler", "deploy"], { WRANGLER_OUTPUT_FILE_PATH: out });
const done = readFileSync(out, "utf8").trim().split("\n").map((l) => JSON.parse(l)).find((e) => e.type === "deploy");
const target = done?.targets?.find((t) => t.includes(".workers.dev"));
if (!target) throw new Error("Cloudflare gave no workers.dev address.");
const host = target.replace(/^\w+:\/\/|\/+$/g, "");

step(`Check the rooms at ${host} (a new address can take some minutes)`);
for (let i = 1; ; i++) {
  if (spawnSync("node", ["scripts/latency.mjs", `wss://${host}`, "4", "5"], { stdio: i < 20 ? ["ignore", "inherit", "ignore"] : "inherit" }).status === 0) break;
  if (i === 20) throw new Error("The room server does not answer. The game was not deployed.");
  await new Promise((r) => setTimeout(r, 10_000));
}

step("Game");
show("npx", ["vercel", "link", "--yes", "--project", PROJECT]);
show("npx", ["vercel", "deploy", "--prod", "--yes", "--build-env", `NEXT_PUBLIC_ROOM_HOST=${host}`]);
const page = await fetch(`https://${PROJECT}.vercel.app/shady-bird`);
if (!page.ok || !(await page.text()).includes("Shady Bird")) throw new Error(`The game page is not correct: ${page.status}`);
console.log(`\nLive: https://${PROJECT}.vercel.app/shady-bird`);
