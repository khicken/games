// Wire protocol between the host (runs the world) and clients. JSON messages carry a `t` tag.
// Binary messages start with one kind byte (BIN). The host is authoritative; clients send requests.
import type { BlockEntityData, BlockState, ClickKind, ContainerKind, ContainerView, DamageSource, Dim, GameMode, HostAction, ItemStack, Rules } from "../contracts";
import type { Look } from "./skins";
import { ROOM_WORDS } from "./room-words";

export const PROTOCOL = 3;
export const MAX_PLAYERS = 8;

export const BIN = { chunk: 1, ents: 2 } as const;

export const DIMS: Dim[] = ["overworld", "nether", "end"];

// Player flag bits in move and player snapshots.
export const F = { sneak: 1, sprint: 2, ground: 4, sleep: 8, dead: 16, fly: 32, swim: 64, hurt: 128, use: 256, useOff: 512, glide: 1024 } as const;

// c: leather dye, g: enchanted, t: armor trim [pattern, material]. For avatars only.
export interface Extra {
  c?: number;
  g?: 1;
  t?: [string, string];
}

export interface Equip {
  held: string | null;
  off: string | null;
  armor: (string | null)[]; // head, chest, legs, feet
  x?: (Extra | null)[]; // held, off, then the armor slots
}

export interface PlayerSnap {
  id: number; // stable per session; 0 is the host
  name: string;
  dim: Dim;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  f: number; // F bits
  sw: number; // swing counter, a change starts a swing
  eq: Equip;
  skin: 0 | 1; // 0 Steve, 1 Alex
  at?: number; // host clock in ms when this pose was true; without it, the message's `at`
}

export interface PlayerListEntry {
  id: number;
  name: string;
  ping: number;
}

export interface WelcomeMsg {
  t: "welcome";
  v: number;
  you: number;
  hostName: string;
  worldName: string;
  seed: number;
  rules: Rules;
  cheats: boolean;
  gameMode: GameMode;
  spawn: { x: number; y: number; z: number }; // the world spawn
  at?: { x: number; y: number; z: number }; // where this player starts, spread around the world spawn
  time: TimeMsg;
  save?: PlayerRecord; // this name played here before
}

export interface PlayerRecord {
  dim: Dim;
  player: unknown; // player.save()
  inventory: unknown; // inventory.save()
  adv?: unknown; // advancement progress for this name
}

export interface TimeMsg {
  t: "time";
  tick: number;
  dayTime: number;
  day: number;
  rain: number;
  thunder: number;
}

export interface EntSpawn {
  id: number;
  type: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  data: Record<string, unknown>;
}

// Client to host.
export type ClientMsg =
  | { t: "hello"; v: number; name: string; rd: number; tok?: string }
  | { t: "move"; x: number; y: number; z: number; yaw: number; pitch: number; f: number; sw: number; dim: Dim; tp: number; at?: number } // tp: last host teleport id applied; at: sender's tick time in ms
  | { t: "equip"; eq: Equip }
  | { t: "center"; dim: Dim; cx: number; cz: number; r: number }
  | { t: "req"; dim: Dim; cx: number; cz: number }
  | { t: "set"; dim: Dim; x: number; y: number; z: number; s: BlockState; f: number }
  | { t: "be"; dim: Dim; x: number; y: number; z: number; be: BlockEntityData | null }
  | { t: "wl"; dim: Dim; x: number; y: number; z: number; on: boolean }
  | { t: "act"; dim: Dim; kind: HostAction; x: number; y: number; z: number; inv?: unknown; seq?: number; face?: number }
  | { t: "skin"; look: Look }
  | { t: "spawn"; type: string; x: number; y: number; z: number; vel: [number, number, number]; yaw: number; pitch: number; data: Record<string, unknown> }
  | { t: "drop"; stack: ItemStack; x: number; y: number; z: number; vel?: [number, number, number] }
  | { t: "dropxp"; n: number; x: number; y: number; z: number }
  | { t: "hit"; id: number; amount: number; source: DamageSource }
  | { t: "kb"; id: number; dx: number; dz: number; s: number }
  | { t: "pvp"; id: number; s: number; crit: boolean } // melee swing at another player
  | { t: "psweep"; id: number; s: number } // sword sweep around the mob (host id) the client hit
  | { t: "interact"; id: number; inv: unknown; seq?: number }
  | { t: "explode"; x: number; y: number; z: number; power: number; fire: boolean }
  | { t: "open"; kind: ContainerKind; at: { x: number; y: number; z: number; entityId?: number }; inv: unknown; seq?: number }
  | { t: "click"; i: number; c: ClickKind }
  | { t: "opt"; id: string }
  | { t: "close" }
  | { t: "inv"; inv: unknown; player: unknown; adv?: unknown; seq?: number } // seq: the last host inventory event the client applied
  | { t: "adv"; text: string }
  | { t: "chat"; text: string }
  | { t: "died"; msg: string }
  | { t: "dmg"; amount: number; source: DamageSource }
  | { t: "delta"; hp: number; food: number; sat: number }
  | { t: "exh"; v: number }
  | { t: "pst"; eff: [string, number][]; abs: number; max: number; block: boolean; gm: GameMode }
  | { t: "respawn"; ask?: boolean } // ask: the host picks where to respawn
  | { t: "cmd"; line: string }
  | { t: "steer"; forward: number; strafe: number; jump: boolean; sprint: boolean; yaw: number; pitch: number; jumpCharge: number } // while riding
  | { t: "dismount" }
  | { t: "bye" };

// Host to client.
export type HostMsg =
  | WelcomeMsg
  | TimeMsg
  | { t: "rules"; rules: Rules } // /gamerule and /difficulty after the welcome
  | { t: "full"; reason: string }
  | { t: "nochunk"; dim: Dim; cx: number; cz: number }
  | { t: "blocks"; dim: Dim; list: number[]; be?: { x: number; y: number; z: number; be: BlockEntityData | null }[] }
  | { t: "ents"; spawn?: EntSpawn[]; gone?: number[]; data?: [number, Record<string, unknown>][]; clear?: boolean }
  | { t: "players"; list: PlayerSnap[]; at?: number } // at: host clock in ms, for interpolation
  | { t: "skins"; list: { id: number; look: Look }[] }
  | { t: "list"; list: PlayerListEntry[] }
  | { t: "chat"; text: string; color?: string }
  | { t: "sound"; name: string; x?: number; y?: number; z?: number; volume?: number; pitch?: number }
  | { t: "fx"; e: Record<string, unknown> }
  | { t: "view"; view: ContainerView | null; inv?: unknown; seq?: number }
  | { t: "setinv"; inv: unknown; seq: number }
  | { t: "gm"; mode: GameMode }
  | { t: "give"; stack: ItemStack; seq?: number }
  | { t: "xp"; n: number; orb?: 1 } // orb: from an XP orb, so mending gear takes its share
  | { t: "stats"; xpLevel?: number; xpTotal?: number; xpProgress?: number; food?: number; health?: number; saturation?: number; absorption?: number }
  | { t: "hurt"; amount: number; source: DamageSource; armor?: number; ax?: number; az?: number; blocked?: 1 | 2 }
  | { t: "armor"; slots: number[]; n: number }
  | { t: "totem" }
  | { t: "die"; source: DamageSource; attacker?: string }
  | { t: "push"; x: number; y: number; z: number }
  | { t: "cmdres"; lines: string[] }
  | { t: "advt"; trig: unknown }
  | { t: "advcmd"; give: boolean; ids: string[] } // /advancement grant or revoke from the host; old clients ignore it
  | { t: "ride"; id: number | null } // the host entity the client now sits on, or null when it no longer does
  | { t: "tp"; id: number; dim: Dim; x: number; y: number; z: number } // id: the client applies each one once and acks it in its moves
  | { t: "respawned"; dim: Dim; x: number; y: number; z: number; msg?: string; spawn?: { x: number; y: number; z: number; bed?: boolean; set?: boolean } | null }
  | { t: "effect"; id: string; amp: number; ticks: number }
  | { t: "fire"; ticks: number } // set on fire for at least this many ticks; 0 puts the fire out
  | { t: "wake" }
  | { t: "host" }
  | { t: "bye"; reason: string };

// Room codes are three words like amber-river-fox: 3 x 1024 words = 30 bits, short to say and type. Each guess still
// costs a PBKDF2 run (room-crypto.ts). Four-word codes from the previous format still join.
// The relay topic and key come from the letters only (see roomKeys), so dashes and case never matter.
// Old codes (7KQX-M3ZP-A9TD, 60 bits) still join.
export const ROOM_CODE_WORDS = 3;
export const ROOM_CODE_BITS = ROOM_CODE_WORDS * 10;
const WORD_SET = new Set(ROOM_WORDS);
const OLD_CODE = /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;

export function newRoomCode(): string {
  const b = new Uint16Array(ROOM_CODE_WORDS);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => ROOM_WORDS[x & 1023]).join("-");
}

// Splits "amberriverfox" back into exactly `left` list words.
function segment(letters: string, left: number): string[] | null {
  if (!left) return letters ? null : [];
  for (let n = Math.min(6, letters.length); n >= 3; n--) {
    const w = letters.slice(0, n);
    if (!WORD_SET.has(w)) continue;
    const rest = segment(letters.slice(n), left - 1);
    if (rest) return [w, ...rest];
  }
  return null;
}

// Pulls the code out of an invite link (?code=, ?room=, ?join= or the #fragment); any other text is returned as is.
function fromLink(s: string): string {
  const t = s.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return s;
  try {
    const u = new URL(t);
    const q = u.searchParams.get("code") ?? u.searchParams.get("room") ?? u.searchParams.get("join");
    if (q) return q;
    if (u.hash.length > 1) return decodeURIComponent(u.hash.slice(1).replace(/^(code|room|join)=/, ""));
  } catch {}
  return t;
}

export function cleanRoomCode(s: string): string {
  const raw = fromLink(s);
  const flat = raw.replace(/[\s_-]+/g, "");
  // Keep the word breaks already given: "gear-bee-chant" also splits as gear-beech-ant.
  const given = raw.toLowerCase().split(/[\s_-]+/).filter(Boolean);
  if ((given.length === 3 || given.length === 4) && given.every((w) => WORD_SET.has(w))) return given.join("-");
  if (/^[a-z]+$/i.test(flat)) {
    const w = segment(flat.toLowerCase(), 3) ?? segment(flat.toLowerCase(), 4);
    if (w) return w.join("-");
  }
  if (/^[2-9A-HJ-NP-Z]{12}$/i.test(flat)) return flat.toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
  return raw;
}

// Live filter for the join field: a space or underscore becomes a dash, a pasted invite link becomes its code.
export function typeRoomCode(s: string): string {
  const t = fromLink(s).toLowerCase().replace(/[\s_]+/g, "-").replace(/-{2,}/g, "-").replace(/^-/, "").slice(0, 40);
  return t.includes("-") ? t : cleanRoomCode(t).toLowerCase();
}

export const validCode = (s: string) => OLD_CODE.test(s) || (/^[a-z]+(-[a-z]+){2,3}$/.test(s) && s.split("-").every((w) => WORD_SET.has(w)));

export function cleanName(s: string): string {
  const n = s.replace(/[^A-Za-z0-9_]/g, "").slice(0, 16);
  // Names key plain objects (saved players, advancements); "__proto__" would reach Object.prototype.
  return n in Object.prototype ? "" : n;
}

// Vanilla StringUtil.isAllowedChatCharacter: no section sign (formatting), no control characters (newlines fake other players' lines).
export const cleanChat = (s: unknown, max: number): string => String(s).replace(/[\u0000-\u001f\u007f\u00a7]/g, "").slice(0, max);

// Block uses the host runs for clients, so items going in or out stay on the host's ledger.
const HOST_USES = new Set([
  "flower_pot", "cauldron", "water_cauldron", "lava_cauldron", "powder_snow_cauldron", "composter", "decorated_pot", "lectern", "chiseled_bookshelf", "jukebox",
  "sweet_berry_bush", "cave_vines", "cave_vines_plant", "pumpkin",
]);
// Fences: tying a lead changes host mobs.
export const hostUse = (block: string) => HOST_USES.has(block) || block.startsWith("potted_") || block.endsWith("_fence");

export const isDim = (v: unknown): v is Dim => typeof v === "string" && (DIMS as string[]).includes(v);
export const int = (v: unknown, lo = -3e7, hi = 3e7): number | null => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);

export const num = (v: unknown, lo = -3e7, hi = 3e7): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
