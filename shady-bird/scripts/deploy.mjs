// npm run deploy: puts the room server on Cloudflare and checks it. A merge to main deploys the page on Vercel.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
  if (i === 20) throw new Error("The room server does not answer.");
  await new Promise((r) => setTimeout(r, 10_000));
}

console.log(`\nThe rooms are live at ${host}.\nVercel deploys the page after each merge to main. It reads this address from NEXT_PUBLIC_ROOM_HOST in the project kalebkim-shady-bird.`);
