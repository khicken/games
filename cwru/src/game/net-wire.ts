// Wire formats and validation for net.ts. Everything from the wire is untrusted: any peer, or anyone
// on a public relay, can send anything. Every value is clamped, every string capped, every enum whitelisted.

import type {
  AnimState,
  AvatarLook,
  BottomStyle,
  EmoteId,
  HairStyle,
  HatStyle,
  Held,
  NetEvent,
  NetPlayerSnap,
  TopStyle,
  Vehicle,
} from "./contracts";
import { ROOM_WORDS } from "./net-words";

export const EMOTES: readonly EmoteId[] = ["wave", "dance", "cheer", "sit", "clap", "point", "laugh", "flex"];
// Index on the wire: append only, never reorder.
export const ANIMS: readonly AnimState[] = [
  "idle", "walk", "run", "jump", "fall", "crouch", "crawl", "sit", "jab", "guard", "throw", "hit", "knocked", "talk",
  ...EMOTES,
  "ride",
  "scoot",
  "skate",
  "push",
];
export const HELDS: readonly Held[] = ["none", "frisbee", "snowball", "coffee", "book", "phone"];
const HAIRS: readonly HairStyle[] = ["buzz", "short", "curly", "afro", "long", "bun", "ponytail", "bald"];
const TOPS: readonly TopStyle[] = ["hoodie", "tee", "jersey", "jacket", "puffer", "sweater", "labcoat"];
const BOTTOMS: readonly BottomStyle[] = ["jeans", "joggers", "shorts", "skirt"];
const HATS: readonly HatStyle[] = ["none", "beanie", "cap", "earmuffs", "grad"];
const PRINTS: readonly AvatarLook["topPrint"][] = ["none", "case", "cwru", "spartans", "thinkbox", "number"];

export const NAME_MAX = 20;
export const CHAT_MAX = 200;
export const WORLD_MAX = 5000; // meters from origin; campus is about 2 km across
const pick = <T>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);
const hex = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : d);
const num = (v: unknown, lo: number, hi: number, d = 0) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;

export const validId = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9]{1,40}$/.test(s);
const validRid = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9]{1,24}$/.test(s);
export const TAG_MAX = 8; // players in one tag round

// ---------------------------------------------------------------------------------------------
// Text: control chars out, whitespace collapsed, light profanity filter.
// ---------------------------------------------------------------------------------------------

// Stems matched after leetspeak folding. Light on purpose: catches the obvious, not every variant.
const BAD = [
  "fuck", "shit", "bitch", "cunt", "dick", "cock", "pussy", "asshole", "bastard", "whore", "slut", "fag",
  "nigger", "nigga", "retard", "rape", "porn", "penis", "vagina", "twat", "wank", "kys", "nazi", "hitler",
  "chink", "spic", "kike", "tranny", "dyke", "jizz", "cum",
];
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };
// Short stems only match a whole word, so "cumulus", "scrape", "dickens" and "class" stay readable.
const WHOLE = new Set(["cum", "kys", "fag", "spic", "rape", "dick", "cock", "twat", "nigger", "nigga"]);

function fold(w: string): string {
  let o = "";
  for (const ch of w.toLowerCase()) o += LEET[ch] ?? ch;
  return o.replace(/[^a-z]/g, "").replace(/(.)\1+/g, "$1");
}
const FOLDED = BAD.map((b) => ({ stem: b.replace(/(.)\1+/g, "$1"), whole: WHOLE.has(b) }));

function bad(word: string): boolean {
  const f = fold(word);
  if (!f) return false;
  for (const b of FOLDED) if (b.whole ? f === b.stem || f === b.stem + "s" : f.includes(b.stem)) return true;
  return false;
}

export function filterText(s: string): string {
  return s.replace(/[^\s]+/g, (w) => (bad(w) ? "*".repeat(Math.min(w.length, 8)) : w));
}

function strip(s: string): string {
  // control chars, bidi overrides and zero-width tricks out; whitespace collapsed
  return s
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanName(s: string): string {
  if (typeof s !== "string") return "Spartan";
  const t = filterText(strip(s)).slice(0, NAME_MAX).trim();
  return t && !/^\**$/.test(t) ? t : "Spartan";
}

export function cleanChat(s: string): string {
  if (typeof s !== "string") return "";
  return filterText(strip(s).slice(0, CHAT_MAX));
}

// ---------------------------------------------------------------------------------------------
// Room codes: three short words, easy to read out loud. "maple-otter-lagoon"
// ---------------------------------------------------------------------------------------------

export function newRoomCode(): string {
  const b = new Uint16Array(3);
  crypto.getRandomValues(b);
  return Array.from(b, (v) => ROOM_WORDS[v % ROOM_WORDS.length]).join("-");
}

export function cleanRoomCode(s: string): string {
  if (typeof s !== "string") return "";
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

// ---------------------------------------------------------------------------------------------
// Looks, hellos, events
// ---------------------------------------------------------------------------------------------

export const FALLBACK_LOOK: AvatarLook = {
  skin: "#c68863", hair: "short", hairColor: "#2b1d14", top: "hoodie", topColor: "#0a304e", topPrint: "cwru",
  bottom: "jeans", bottomColor: "#2d3a55", shoes: "#f2f2f2", hat: "none", hatColor: "#0a304e", backpack: true, glasses: false,
};

export function cleanLook(raw: unknown): AvatarLook {
  const l = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = FALLBACK_LOOK;
  return {
    skin: hex(l.skin, d.skin),
    hair: pick(HAIRS, l.hair, d.hair),
    hairColor: hex(l.hairColor, d.hairColor),
    top: pick(TOPS, l.top, d.top),
    topColor: hex(l.topColor, d.topColor),
    topPrint: pick(PRINTS, l.topPrint, d.topPrint),
    bottom: pick(BOTTOMS, l.bottom, d.bottom),
    bottomColor: hex(l.bottomColor, d.bottomColor),
    shoes: hex(l.shoes, d.shoes),
    hat: pick(HATS, l.hat, d.hat),
    hatColor: hex(l.hatColor, d.hatColor),
    backpack: l.backpack === true,
    glasses: l.glasses === true,
  };
}

export const sameLook = (a: AvatarLook, b: AvatarLook) => {
  for (const k in a) if (a[k as keyof AvatarLook] !== b[k as keyof AvatarLook]) return false;
  return true;
};

// v: protocol version. ago: ms since I joined this room (for shard overflow order).
// cv: "Case-verified" badge. Self-reported: anyone can send true, so it is cosmetic only and never gates anything.
export type Hello = { v: number; name: string; look: AvatarLook; ago: number; cv?: boolean };
export const PROTOCOL = 1;

export function cleanHello(raw: unknown, maxAgo: number): Hello | null {
  if (!raw || typeof raw !== "object") return null;
  const h = raw as Record<string, unknown>;
  return {
    v: num(h.v, 0, 1000, 0) | 0,
    name: cleanName(typeof h.name === "string" ? h.name : ""),
    look: cleanLook(h.look),
    ago: num(h.ago, 0, maxAgo, 0),
    cv: h.cv === true,
  };
}

export function cleanEvent(raw: unknown): NetEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  const W = WORLD_MAX;
  switch (e.t) {
    case "chat": {
      const text = cleanChat(typeof e.text === "string" ? e.text : "");
      return text ? { t: "chat", text } : null;
    }
    case "emote":
      return EMOTES.includes(e.emote as EmoteId) ? { t: "emote", emote: e.emote as EmoteId } : null;
    case "throw": {
      if (e.kind !== "frisbee" && e.kind !== "snowball") return null;
      const seq = num(e.seq, 0, 2 ** 31, -1);
      if (seq < 0 || !Number.isInteger(seq)) return null;
      return {
        t: "throw", kind: e.kind, seq,
        x: num(e.x, -W, W), y: num(e.y, -100, 500), z: num(e.z, -W, W),
        vx: num(e.vx, -60, 60), vy: num(e.vy, -60, 60), vz: num(e.vz, -60, 60),
      };
    }
    case "jab":
      if (!validId(e.target)) return null;
      return { t: "jab", target: e.target, x: num(e.x, -W, W), z: num(e.z, -W, W) };
    case "catch": {
      const seq = num(e.seq, 0, 2 ** 31, -1);
      if (seq < 0 || !Number.isInteger(seq) || !validId(e.owner)) return null;
      return { t: "catch", seq, owner: e.owner };
    }
    case "look":
      return { t: "look", look: cleanLook(e.look), name: cleanName(typeof e.name === "string" ? e.name : ""), cv: e.cv === true };
    case "near": {
      const text = cleanChat(typeof e.text === "string" ? e.text : "");
      return text ? { t: "near", text } : null;
    }
    case "bell":
      return { t: "bell", x: num(e.x, -W, W), z: num(e.z, -W, W) };
    case "rack": {
      const i = num(e.i, 0, 63, -1), full = num(e.full, 0, 65535, -1);
      return Number.isInteger(i) && Number.isInteger(full) && i >= 0 && full >= 0 ? { t: "rack", i, full } : null;
    }
    case "dash": {
      const ms = num(e.ms, 0, 3600e3, -1);
      // a run under 20 s is not possible on foot or bike: drop it
      if (ms < 20000) return null;
      const mode = e.mode === "foot" || e.mode === "skate" || e.mode === "scooter" || e.mode === "bike" ? e.mode : e.bike === true ? "bike" : "foot";
      return { t: "dash", ms: Math.round(ms), bike: mode === "bike", mode };
    }
    case "tagInvite":
      return validId(e.to) && validRid(e.rid) ? { t: "tagInvite", to: e.to, rid: e.rid } : null;
    case "tagReply":
      return validId(e.to) && validRid(e.rid) ? { t: "tagReply", to: e.to, rid: e.rid, ok: e.ok === true } : null;
    case "tagJoin":
      return validRid(e.rid) ? { t: "tagJoin", rid: e.rid } : null;
    case "tagLeave":
      return validRid(e.rid) ? { t: "tagLeave", rid: e.rid } : null;
    case "tagState": {
      if (!validRid(e.rid) || !validId(e.it) || !Array.isArray(e.ids)) return null;
      const ids = [...new Set(e.ids.filter(validId))].slice(0, TAG_MAX);
      if (ids.length < 2 || !ids.includes(e.it)) return null;
      return { t: "tagState", rid: e.rid, ids, it: e.it, n: num(e.n, 0, 1e6, 0) | 0, left: num(e.left, 0, 120, 0) };
    }
    case "tagHit":
      return validRid(e.rid) && validId(e.target) ? { t: "tagHit", rid: e.rid, target: e.target, n: num(e.n, 0, 1e6, 0) | 0 } : null;
    case "tagEnd":
      return validRid(e.rid) && validId(e.it) ? { t: "tagEnd", rid: e.rid, it: e.it } : null;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Position snapshot: 28 bytes, latest wins. Byte 27 is the vehicle: bit 0 = bike (what older clients read), bits 1-2 =
// 1 scooter / 2 skateboard (older clients see those players on foot). Older 27-byte frames read as on foot.
// t is the sender's own clock (ms), only compared to itself.
// ---------------------------------------------------------------------------------------------

const VER_STATE = 1;
export const STATE_BYTES = 28;
const MIN_STATE_BYTES = 27;
const YAW_Q = 32767 / Math.PI;

export type StateFrame = NetPlayerSnap & { t: number };

export const newFrame = (): StateFrame => ({ t: 0, x: 0, y: 0, z: 0, yaw: 0, speed: 0, anim: "idle", held: "none", veh: "none" });

export function vehByte(v: Vehicle | undefined): number {
  return v === "bike" ? 1 : v === "scooter" ? 2 : v === "skate" ? 4 : 0;
}
export function byteVeh(b: number): Vehicle {
  if (b & 1) return "bike";
  const k = (b >> 1) & 3;
  return k === 1 ? "scooter" : k === 2 ? "skate" : "none";
}

export function wrapAngle(a: number): number {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

export function packState(out: DataView, t: number, s: NetPlayerSnap): void {
  out.setUint8(0, VER_STATE);
  out.setFloat64(1, t);
  out.setFloat32(9, num(s.x, -WORLD_MAX, WORLD_MAX));
  out.setFloat32(13, num(s.y, -100, 500));
  out.setFloat32(17, num(s.z, -WORLD_MAX, WORLD_MAX));
  out.setInt16(21, Math.round(wrapAngle(num(s.yaw, -1e4, 1e4)) * YAW_Q));
  out.setUint16(23, Math.round(num(s.speed, 0, 60) * 1000));
  out.setUint8(25, Math.max(0, ANIMS.indexOf(s.anim)));
  out.setUint8(26, Math.max(0, HELDS.indexOf(s.held)));
  if (out.byteLength > 27) out.setUint8(27, vehByte(s.veh));
}

export function unpackState(v: DataView, f: StateFrame): boolean {
  if (v.byteLength < MIN_STATE_BYTES || v.getUint8(0) !== VER_STATE) return false;
  const t = v.getFloat64(1);
  const x = v.getFloat32(9), y = v.getFloat32(13), z = v.getFloat32(17);
  if (!Number.isFinite(t) || !(Math.abs(x) <= WORLD_MAX) || !(y >= -100 && y <= 500) || !(Math.abs(z) <= WORLD_MAX)) return false;
  f.t = t;
  f.x = x;
  f.y = y;
  f.z = z;
  f.yaw = v.getInt16(21) / YAW_Q;
  f.speed = Math.min(60, v.getUint16(23) / 1000);
  f.anim = ANIMS[v.getUint8(25)] ?? "idle";
  f.held = HELDS[v.getUint8(26)] ?? "none";
  f.veh = v.byteLength > 27 ? byteVeh(v.getUint8(27)) : "none";
  return true;
}

export const toView = (d: ArrayBuffer | Uint8Array) =>
  d instanceof ArrayBuffer ? new DataView(d) : new DataView(d.buffer, d.byteOffset, d.byteLength);

export function median(a: readonly number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Sliding-window limiter: at most n hits per ms window.
export function createLimiter(n: number, ms: number) {
  const hits: number[] = [];
  return {
    take(now: number): boolean {
      while (hits.length && now - hits[0] > ms) hits.shift();
      if (hits.length >= n) return false;
      hits.push(now);
      return true;
    },
    wait(now: number): number {
      while (hits.length && now - hits[0] > ms) hits.shift();
      return hits.length < n ? 0 : ms - (now - hits[0]);
    },
  };
}
