// Pure checks the host runs on remote players: what a block edit costs, two-part blocks, moves, dimension changes.
import type { BlockEntityData, BlockState, Dim, ItemStack } from "../contracts";
import type { HostMsg } from "./protocol";
import { MAX_Y, MIN_Y, idOf, metaOf } from "../contracts";
import { BLOCKS, blockByName } from "../blocks/registry";
import { itemDef } from "../items/registry";
import { guarded } from "./inv-guard";

const HX = [0, -1, 0, 1];
const HZ = [1, 0, -1, 0];
const WATER = ["water_bucket", "cod_bucket", "salmon_bucket", "pufferfish_bucket", "tropical_fish_bucket", "axolotl_bucket", "tadpole_bucket"];

// null: free. item: one item from the ledger or the cheap budget. take: one of these from the ledger only.
// fire: flint and steel or a fire charge. portal: only while building an arrival portal. never: no client may.
export type Cost = null | { item: string } | { take: string[] } | "fire" | "portal" | "never";

// The item a block comes from, for blocks that have none of their own: wall variants, upper halves, potted plants.
export function itemFor(b: string, from = ""): string | null {
  const def = blockByName(b);
  if (!def) return null;
  if (def.item !== null) return def.item ?? def.name;
  if (b.endsWith("_upper")) return itemFor(b.slice(0, -6), from);
  let n: string | null = null;
  if (b.startsWith("potted_")) n = from === "flower_pot" ? b.slice(7).replace("azalea_bush", "azalea") : "flower_pot";
  else if (b.endsWith("candle_cake")) n = from === "cake" ? b.slice(0, -5) : "cake";
  else if (b.includes("wall_")) n = b.replace(/^unlit_/, "").replace(/(^|_)wall_/, "$1");
  else if (b === "bamboo_sapling") n = "bamboo";
  else if (b === "big_dripleaf_stem") n = "big_dripleaf";
  else if (b.endsWith("_vines_plant")) n = b.slice(0, -6);
  return n && itemDef(n) ? n : null;
}

const TILL: Record<string, string[]> = {
  grass_block: ["farmland", "dirt_path"], dirt: ["farmland", "dirt_path", "mud"], dirt_path: ["farmland", "dirt"], farmland: ["dirt"],
  coarse_dirt: ["dirt", "dirt_path", "mud"], rooted_dirt: ["dirt", "dirt_path", "mud"], podzol: ["dirt_path"], mycelium: ["dirt_path"],
};
const STAGES = ["exposed_", "weathered_", "oxidized_"];
const COPPER_CHEST = /^(waxed_)?(exposed_|weathered_|oxidized_)?copper_chest$/;
const unlit = (n: string) => n.replace(/^lit_/, "");

function copperStage(n: string): [string, number] | null {
  if (!n.includes("copper") || n.includes("waxed") || n.includes("ore") || n.startsWith("raw_")) return null;
  for (let i = STAGES.length - 1; i >= 0; i--) if (unlit(n).startsWith(STAGES[i])) return [n.replace(STAGES[i], ""), i + 1];
  return [n === "copper_block" ? "copper" : n, 0];
}

// Block changes in place that a client makes with a tool or by hand, which yield nothing new.
export function freeSwap(a: string, b: string): boolean {
  if (b === `stripped_${a}` || TILL[a]?.includes(b)) return true;
  if ((a === "pumpkin" && b === "carved_pumpkin") || (a === "sponge" && b === "wet_sponge") || (a === "wet_sponge" && b === "sponge")) return true;
  if ((a.startsWith("potted_") && b === "flower_pot") || (a.endsWith("candle_cake") && b === "cake")) return true;
  if (a.endsWith("_concrete_powder") && b === a.slice(0, -7)) return true;
  if (b === `${a}_plant` || b === `${a}_stem`) return true;
  // Pairing a copper chest can jump several oxidation stages (the pair takes the less oxidized one).
  if (COPPER_CHEST.test(a) && COPPER_CHEST.test(b)) return true;
  if (a.startsWith("lit_") === b.startsWith("lit_") && (unlit(b) === `waxed_${unlit(a)}` || unlit(a) === `waxed_${unlit(b)}`)) return true;
  const ca = copperStage(a), cb = copperStage(b);
  return !!ca && !!cb && ca[0] === cb[0] && Math.abs(ca[1] - cb[1]) === 1;
}

// A second slab, snow layer or candle in the same block, or a new lava source.
function stacked(was: BlockState, now: BlockState): Cost {
  const d = BLOCKS[idOf(now)]!;
  const m0 = metaOf(was), m1 = metaOf(now);
  const item = itemFor(d.name);
  if (d.name === "lava") return m1 === 0 && m0 !== 0 ? { take: ["lava_bucket"] } : null;
  if (!item) return null;
  const up = d.shape === "slab" ? (m1 === 2 && m0 !== 2 ? 1 : 0) : d.shape === "snow_layer" ? m1 - m0 : d.tags?.includes("candles") ? (m1 & 3) - (m0 & 3) : 0;
  if (up > 1) return "never";
  return up === 1 ? { item } : null;
}

// What a client edit from `was` to `now` costs. wet: `was` holds water, so breaking it leaves a source.
export function placeCost(was: BlockState, now: BlockState, wet = false): Cost {
  const from = BLOCKS[idOf(was)], to = BLOCKS[idOf(now)];
  if (!to) return "never";
  if (idOf(now) === 0) return null;
  if (idOf(now) === idOf(was)) return stacked(was, now);
  const a = from?.name ?? "air", b = to.name;
  if (b === "water") return wet || a === "ice" || a === "frosted_ice" ? null : { take: WATER };
  if (b === "lava") return { take: ["lava_bucket"] };
  if (b === "powder_snow") return { take: ["powder_snow_bucket"] };
  if (b === "fire" || b === "soul_fire") return "fire";
  if (b === "nether_portal") return "portal";
  const item = itemFor(b, a);
  if (!item) return "never";
  if (idOf(was) === 0 || from?.replaceable || guarded(item)) return { item };
  return freeSwap(a, b) || itemFor(a) === item ? null : { item };
}

export interface Pair {
  x: number;
  y: number;
  z: number;
  id: number;
  mask: number;
  meta: number;
  tick: number;
}

// The other half that placing this half sets right after it: door halves, bed foot and head, a tall plant's halves.
export function partnerOf(s: BlockState, x: number, y: number, z: number, tick: number): Pair | null {
  const d = BLOCKS[idOf(s)];
  if (!d) return null;
  const id = idOf(s), m = metaOf(s);
  if (d.shape === "door") return { x, y: m & 8 ? y - 1 : y + 1, z, id, mask: 8, meta: m & 8 ? 0 : 8, tick };
  if (d.shape === "bed") {
    const h = m & 3, k = m & 4 ? -1 : 1;
    return { x: x + k * HX[h], y, z: z + k * HZ[h], id, mask: 7, meta: m ^ 4, tick };
  }
  const other = d.name.endsWith("_upper") ? blockByName(d.name.slice(0, -6)) : blockByName(`${d.name}_upper`);
  return other ? { x, y: d.name.endsWith("_upper") ? y - 1 : y + 1, z, id: other.id, mask: 0, meta: 0, tick } : null;
}

export function isPartner(p: Pair | null, s: BlockState, x: number, y: number, z: number, tick: number): boolean {
  return !!p && tick - p.tick <= 2 && p.x === x && p.y === y && p.z === z && p.id === idOf(s) && (metaOf(s) & p.mask) === p.meta;
}

// Horizontal and vertical distance a remote may cover between two moves.
// Java ServerGamePacketListenerImpl "moved too quickly": over 100 blocks squared per tick (300 when gliding).
// One spare tick covers a move that lands in the same host tick as the last one, and a short client-side hop like chorus fruit.
export const MOVE_SQ_PER_TICK = 100;
export function moveOk(dx: number, dy: number, dz: number, ticks: number, fast: boolean): boolean {
  const n = Math.max(1, ticks) + 1;
  return dx * dx + dy * dy + dz * dz <= (fast ? 3 : 1) * MOVE_SQ_PER_TICK * n * n;
}

// An end gateway next to (x, y, z): the client teleports itself through one, far past any move limit.
export function gatewayNear(get: (x: number, y: number, z: number) => BlockState, x: number, y: number, z: number): boolean {
  const gw = blockByName("end_gateway")?.id;
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  for (let dy = -2; dy <= 3; dy++)
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++) if (idOf(get(bx + dx, by + dy, bz + dz)) === gw) return true;
  return false;
}

export type Portal = "nether_portal" | "end_portal" | null;

// The portal block a player at (x, y, z) stands in, allowing for a move or two of lag.
export function portalNear(get: (x: number, y: number, z: number) => BlockState, x: number, y: number, z: number): Portal {
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  for (let dy = -1; dy <= 3; dy++)
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++) {
        const n = BLOCKS[idOf(get(bx + dx, by + dy, bz + dz))]?.name;
        if (n === "nether_portal" || n === "end_portal") return n;
      }
  return null;
}

// Blocks a client may set for free right after it arrives: its arrival portal or the End platform.
export interface Arrival {
  tick: number;
  box: [number, number, number, number, number, number] | null;
  obsidian: number;
  portal: number;
  air: number;
}

// Where the portal leads, as the chunk the client may centre on (r chunks of slack) and the blocks it may build there.
// "any": the destination is the player's spawn, which the host does not track. null: this portal does not lead to `to`.
export function portalExit(from: Dim, to: Dim, portal: Portal, x: number, z: number, tick: number): { cx: number; cz: number; r: number; arrival: Arrival } | "any" | null {
  if (portal === "end_portal") {
    if (from === "end" && to === "overworld") return "any";
    if (from !== "overworld" || to !== "end") return null;
    return { cx: 6, cz: 0, r: 1, arrival: { tick, box: [98, 48, -2, 102, 51, 2], obsidian: 25, portal: 0, air: 75 } };
  }
  if (portal !== "nether_portal") return null;
  const scale = from === "overworld" && to === "nether" ? 1 / 8 : from === "nether" && to === "overworld" ? 8 : 0;
  if (!scale) return null;
  const tx = Math.floor(x * scale), tz = Math.floor(z * scale);
  const [y0, y1] = to === "nether" ? [31, 122] : [MIN_Y, MAX_Y];
  return { cx: tx >> 4, cz: tz >> 4, r: 2, arrival: { tick, box: [tx - 18, y0, tz - 18, tx + 18, y1, tz + 18], obsidian: 20, portal: 6, air: 18 } };
}

export function takeArrival(a: Arrival | null, s: BlockState, x: number, y: number, z: number, tick: number): boolean {
  if (!a?.box || tick - a.tick >= 200) return false;
  const [x0, y0, z0, x1, y1, z1] = a.box;
  if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) return false;
  const n = BLOCKS[idOf(s)]?.name;
  const k = idOf(s) === 0 ? "air" : n === "obsidian" ? "obsidian" : n === "nether_portal" ? "portal" : null;
  if (!k || a[k] <= 0) return false;
  a[k]--;
  return true;
}

// Runs fn with the off-hand stack in the selected slot, so held(), removeHeld() and damageHeld() act on the hand used.
export function withOffHand<T>(inv: { slots: (ItemStack | null)[]; selected: number }, fn: () => T): T {
  const s = inv.selected;
  [inv.slots[s], inv.slots[40]] = [inv.slots[40], inv.slots[s]];
  try {
    return fn();
  } finally {
    [inv.slots[s], inv.slots[40]] = [inv.slots[40], inv.slots[s]];
  }
}

// A same-name hello while the old session has been silent this long is that player reconnecting.
export const STALE_MS = 8000;

export const validToken = (t: unknown): t is string => typeof t === "string" && t.length >= 16 && t.length <= 64;

// Sessions a hello with this name replaces: same name, case-insensitive, and either the same rejoin token or
// silent past STALE_MS. Silent means no accepted move and no frame at all, pings included, so a live player who
// is loading, respawning or getting moves rejected cannot be kicked by someone who only knows their name.
export function staleSessions(
  remotes: Map<string, { name: string; lastMove: number; token?: string | null }>, name: string, now: number, heardAt: (peer: string) => number, token?: unknown,
): string[] {
  const out: string[] = [];
  for (const [peer, r] of remotes) {
    if (r.name.toLowerCase() !== name.toLowerCase()) continue;
    const heard = heardAt(peer);
    const silent = now - r.lastMove > STALE_MS && (heard < 0 || now - heard > STALE_MS);
    if (silent || (validToken(token) && r.token === token)) out.push(peer);
  }
  return out;
}

// A saved or reported player record that is on the death screen: the dead flag, or no health left.
export function savedDead(pl: unknown): boolean {
  if (!pl || typeof pl !== "object") return false;
  const p = pl as { dead?: unknown; health?: unknown };
  return p.dead === true || (typeof p.health === "number" && p.health <= 0);
}

export const RESPAWN_RETRY_MS = 3000;
export const RESPAWN_TRIES = 4;

// The client asked the host where to respawn. Ask again if no answer came, and give up after a few tries:
// the player is already alive where it stands, so a lost answer must never leave it waiting.
export function respawnRetry(asked: { at: number; tries: number }, now: number): "wait" | "send" | "drop" {
  if (now - asked.at < RESPAWN_RETRY_MS) return "wait";
  return asked.tries < RESPAWN_TRIES ? "send" : "drop";
}

// Whether the host picks a respawn spot for this request. Only a dead player may ask (a live one would teleport
// for free); a repeated ask while the spot is still loading keeps its place in line, so retries cannot stall it.
export function respawnWanted(ask: unknown, wasDead: boolean, want: { join: boolean } | null): boolean {
  return ask === true && (wasDead || (want !== null && !want.join));
}

// An orb a remote player picked up. Its XP must raise the guard's cap, or the next inventory sync is clamped back and the XP is lost.
export function collectOrb(guard: { grantXp(n: number): void }, send: (m: { t: "xp"; n: number; orb: 1 }) => void, value: number) {
  guard.grantXp(value);
  send({ t: "xp", n: value, orb: 1 });
}

// The host's own health and hunger for a remote player go into its saved record, since the client's copy is only as new as its last inventory send.
export function vitalsInto(player: Record<string, unknown>, h: { health: number; food: number; saturation: number; dead: boolean }) {
  if (h.dead) return;
  player.health = h.health;
  player.food = h.food;
  player.saturation = h.saturation;
}

// With cheats a player keeps the game mode it chose with /gamemode; otherwise the host setting decides.
export function joinMode<M extends string>(cheats: boolean, saved: unknown, hostMode: M): M {
  return cheats && (saved === "survival" || saved === "creative" || saved === "adventure" || saved === "spectator") ? (saved as M) : hostMode;
}

export interface Candidate<T> {
  who: T;
  pos: { distanceToSquared(o: { x: number; y: number; z: number }): number };
  ok: boolean; // alive and not creative or spectator
}

// The player a mob goes for: the nearest one it can target. Nobody targetable gives null, so the mob keeps its default.
export function nearestTargetable<T>(list: Candidate<T>[], at: { x: number; y: number; z: number }): T | null {
  let best: T | null = null;
  let bd = Infinity;
  for (const c of list) {
    if (!c.ok) continue;
    const d = c.pos.distanceToSquared(at);
    if (d < bd) {
      bd = d;
      best = c.who;
    }
  }
  return best;
}

// Vanilla AbstractContainerMenu.stillValid. block: the block id there now (furnaces and anvils change id while open, so only air counts as gone).
// ent: the container mob, if the screen was opened on one.
export function containerGone(entityId: number | undefined, block: number, ent: { dead?: boolean } | undefined, near: boolean): boolean {
  if (entityId !== undefined) return !ent || ent.dead === true;
  return block === 0 || !near;
}

// Vanilla Player.tick stops a sleeper once it is bright outside. True when this time of day is night (the same band bed use checks).
export const isNightTime = (dayTime: number) => {
  const t = ((dayTime % 24000) + 24000) % 24000;
  return t >= 12542 && t <= 23459;
};

// Puts a rejected edit back on the client: its own setBlock already dropped the block entity (sign text, chest items).
export function correction(dim: Dim, x: number, y: number, z: number, state: number, be: BlockEntityData | null | undefined): HostMsg {
  return { t: "blocks", dim, list: [x, y, z, state], be: [{ x, y, z, be: be ?? null }] };
}
