// Shared types, constants and the wire protocol. No three.js, no DOM and no Node imports here.

export type MapId = "sf" | "ny" | "sr";
export type Phase = "lobby" | "reveal" | "play" | "meeting" | "result" | "over";
export type Role = "flock" | "cuckoo";
export type Team = Role;

export const MAX_PLAYERS = 10;
export const MIN_PLAYERS = 4;
export const TICK_HZ = 20;
export const PLAYER_R = 0.35;
export const REACH = 1.8; // m, for every use, bag and report action
export const INTERP_MS = 100;

export type Settings = {
  map: MapId;
  cuckoos: 1 | 2;
  speed: number; // m/s
  jobs: number; // for each player
  bagCooldown: number; // s
  discuss: number; // s
  vote: number; // s
  bots: number; // bots that the host added
};
export const DEFAULT_SETTINGS: Settings = { map: "sf", cuckoos: 1, speed: 5.2, jobs: 6, bagCooldown: 30, discuss: 12, vote: 40, bots: 0 };

export const VISION = { flock: 9, cuckoo: 12, dim: 3.6, cullMargin: 5 } as const;
export const TIMES = {
  reveal: 4, // s
  result: 6,
  mimic: 12,
  mimicCooldown: 28,
  troubleCooldown: 30,
  crisis: 60,
  firstTrouble: 30, // after the start
  missing: 40, // after a bag, the town calls a meeting if nobody found the feathers
  fixHold: 2.5, // s that a player holds a fix panel
  hatchHop: 0.5,
  bellCooldown: 15, // after a meeting, before the bell works again
  jobMin: 1.2, // s, the server refuses a job that finishes faster
} as const;

// ---------- birds ----------
export const COLORS = [
  { name: "Slate", body: "#7d8ba1", accent: "#46d19a" },
  { name: "Rust", body: "#c8623a", accent: "#ffd166" },
  { name: "Cream", body: "#ead9b5", accent: "#b5654a" },
  { name: "Teal", body: "#2a9d8f", accent: "#e9c46a" },
  { name: "Plum", body: "#7b4b94", accent: "#f4a6c0" },
  { name: "Mustard", body: "#e0a526", accent: "#3d405b" },
  { name: "Rose", body: "#e07a8b", accent: "#fff1e6" },
  { name: "Ink", body: "#343a52", accent: "#7bdff2" },
  { name: "Moss", body: "#6a994e", accent: "#f2e8cf" },
  { name: "Snow", body: "#f4f6f8", accent: "#ef476f" },
] as const;
export const HATS = ["none", "beanie", "cap", "beret", "hardhat", "bucket", "headphones", "sunhat", "bow", "scarf"] as const;
export type Hat = (typeof HATS)[number];
export type Look = { color: number; hat: Hat };

// ---------- maps (pure data, used by the server and the client) ----------
export type Vec = { x: number; z: number };
// Axis-aligned box. h is the height in m. A box with h >= 1.6 blocks sight. Every box blocks movement.
export type Box = { x0: number; z0: number; x1: number; z1: number; h: number };
export type Zone = { id: string; name: string; x0: number; z0: number; x1: number; z1: number; indoor: boolean };
export const JOB_KINDS = ["clock", "coffee", "crumbs", "grip", "kite", "marquee", "photo", "pipes", "post", "scale"] as const;
export type JobKind = (typeof JOB_KINDS)[number];
export type Station = Vec & { id: string; kind: JobKind; label: string; zone: string; prop?: string }; // label: "Pour the coffee", prop: what the job draws or spells
export type Hatch = Vec & { id: string; links: string[] };
export type TroubleKind = "dim" | "crisis";
export type Panel = Vec & { id: string; label: string };
// dim has 1 panel. crisis has 2 panels; fix both before the time ends or the cuckoo wins.
export type TroubleDef = { name: string; alert: string; panels: Panel[] };
export type MapDef = {
  id: MapId;
  name: string;
  tagline: string;
  bounds: { x0: number; z0: number; x1: number; z1: number };
  zones: Zone[];
  boxes: Box[];
  spawns: Vec[]; // MAX_PLAYERS spots in a ring around the bell, also used for meetings
  bell: Vec;
  stations: Station[]; // 16 or more, at least one of each JobKind
  hatches: Hatch[];
  troubles: Record<TroubleKind, TroubleDef>;
};

// ---------- public and private state ----------
export type PublicPlayer = {
  slot: number; // 0..MAX_PLAYERS-1, stable for the room
  name: string;
  look: Look;
  bot: boolean;
  online: boolean;
  alive: boolean; // only updated for others when a meeting starts or the game ends
  gone: "bagged" | "voted" | null; // how the bird went out, told together with alive
  waiting: boolean; // joined during a game, plays from the next lobby
  voted: boolean;
  voice: boolean; // microphone on
};
// by is null when the town calls the meeting. where: the place name of the feathers. ago: seconds from the bag to the meeting.
export type Meeting = { by: number | null; body: number | null; where: string; ago: number; voteAt: number; endAt: number }; // server ms
export type Result = { out: number | null; role: Role | null; tally: Record<string, number[]> }; // tally: slot or "skip" -> voters
// by is null when the players voted the bird out.
export type Lost = { slot: number; by: number | null; where: string; at: number };
export type Over = { winner: Team; why: "jobs" | "votes" | "numbers" | "crisis" | "left"; cuckoos: number[]; lost: Lost[]; unfixed: string[] };
export type Trouble = { kind: TroubleKind; fixed: string[]; endAt: number | null };
export type PublicState = {
  code: string;
  phase: Phase;
  phaseEnd: number | null; // server ms
  host: number;
  settings: Settings;
  players: PublicPlayer[];
  jobsDone: number; // of the full flock
  jobsTotal: number;
  trouble: Trouble | null;
  fixedBy: number[]; // who fixed the last emergency, as the others saw them
  meeting: Meeting | null;
  result: Result | null;
  over: Over | null;
};
export type PrivateState = {
  role: Role;
  alive: boolean;
  waiting: boolean;
  mates: number[]; // the other cuckoos, only for a cuckoo
  jobs: { station: string; done: boolean }[]; // a cuckoo gets decoy jobs
  bagAt: number; // server ms when the action is ready
  mimicAt: number;
  troubleAt: number;
  bellLeft: number;
  bellAt: number;
  hatch: string | null;
};
export type Body = Vec & { slot: number };

// ---------- wire ----------
export type ClientMsg =
  | { t: "look"; name: string; look: Look }
  | { t: "settings"; settings: Partial<Settings> } // host only
  | { t: "start" } // host only
  | { t: "again" } // host only, from "over" to "lobby"
  | { t: "kick"; slot: number } // host only
  | { t: "jobStart"; station: string }
  | { t: "jobDone"; station: string }
  | { t: "bag"; slot: number }
  | { t: "report" }
  | { t: "bell" }
  | { t: "mimic"; slot: number }
  | { t: "trouble"; kind: TroubleKind }
  | { t: "fix"; panel: string; on: boolean } // hold starts and stops
  | { t: "hatch"; to: string | null } // enter or hop; null leaves
  | { t: "vote"; slot: number | "skip" }
  | { t: "chat"; text: string }
  | { t: "voice"; on: boolean }
  | { t: "signal"; to: number; data: unknown } // WebRTC
  | { t: "ping"; c: number }
  | { t: "leave" }; // for good, so the seat is free at once

export type GameEvent =
  | { e: "bagged"; by: number | null; slot: number; x: number; z: number } // only to players who can see it; by is null when the cuckoo is out of sight
  | { e: "body"; body: Body } // a feather pile that this player can see now
  | { e: "clearBodies" }
  | { e: "place"; x: number; z: number } // the server moved you
  // A pigeon that is fooled gets a slot of MAX_PLAYERS or more here and in the snapshots, not the real one.
  | { e: "disguise"; slot: number; as: number | null }
  | { e: "hatch"; x: number; z: number } // a hatch flap moved near you
  | { e: "jobOk"; station: string }
  | { e: "refused"; why: string }; // short plain text

export type ServerMsg =
  | { t: "welcome"; you: number; token: string; now: number; state: PublicState }
  | { t: "state"; state: PublicState }
  | { t: "me"; me: PrivateState }
  | { t: "ev"; ev: GameEvent }
  | { t: "chat"; slot: number; text: string; ghost: boolean }
  | { t: "signal"; from: number; data: unknown }
  | { t: "pong"; c: number; now: number }
  | { t: "bye"; why: string };

// Binary position packets, little-endian.
// client -> server: u8 1, i16 x*100, i16 z*100, u8 yaw, u8 flags                       (7 bytes, 20 Hz)
// server -> client: u8 2, f64 server ms, u8 n, then n x (u8 slot, i16 x, i16 z, u8 yaw, u8 flags)
export const POS = 1;
export const SNAP = 2;
export const FLAG = { moving: 1, ghost: 2, hidden: 4, busy: 8 } as const;
export type Pose = Vec & { slot: number; yaw: number; flags: number };

const yawByte = (y: number) => Math.round((((y / (Math.PI * 2)) % 1) + 1) * 256) & 255;
export function encodePos(x: number, z: number, yaw: number, flags: number): ArrayBuffer {
  const d = new DataView(new ArrayBuffer(7));
  d.setUint8(0, POS);
  d.setInt16(1, Math.round(x * 100), true);
  d.setInt16(3, Math.round(z * 100), true);
  d.setUint8(5, yawByte(yaw));
  d.setUint8(6, flags);
  return d.buffer as ArrayBuffer;
}
export function decodePos(b: ArrayBuffer): Omit<Pose, "slot"> | null {
  if (b.byteLength !== 7) return null;
  const d = new DataView(b);
  if (d.getUint8(0) !== POS) return null;
  return { x: d.getInt16(1, true) / 100, z: d.getInt16(3, true) / 100, yaw: (d.getUint8(5) / 256) * Math.PI * 2, flags: d.getUint8(6) };
}
export function encodeSnap(now: number, ps: Pose[]): ArrayBuffer {
  const d = new DataView(new ArrayBuffer(10 + ps.length * 7));
  d.setUint8(0, SNAP);
  d.setFloat64(1, now, true);
  d.setUint8(9, ps.length);
  ps.forEach((p, i) => {
    const o = 10 + i * 7;
    d.setUint8(o, p.slot);
    d.setInt16(o + 1, Math.round(p.x * 100), true);
    d.setInt16(o + 3, Math.round(p.z * 100), true);
    d.setUint8(o + 5, yawByte(p.yaw));
    d.setUint8(o + 6, p.flags);
  });
  return d.buffer as ArrayBuffer;
}
export function decodeSnap(b: ArrayBuffer): { now: number; poses: Pose[] } | null {
  const d = new DataView(b);
  if (b.byteLength < 10 || d.getUint8(0) !== SNAP || b.byteLength !== 10 + d.getUint8(9) * 7) return null;
  const poses: Pose[] = [];
  for (let o = 10; o < b.byteLength; o += 7)
    poses.push({ slot: d.getUint8(o), x: d.getInt16(o + 1, true) / 100, z: d.getInt16(o + 3, true) / 100, yaw: (d.getUint8(o + 5) / 256) * Math.PI * 2, flags: d.getUint8(o + 6) });
  return { now: d.getFloat64(1, true), poses };
}

// ---------- engine and transports ----------
// One Room class runs in the Durable Object, in the Node dev server, and in the browser for practice.
export type RoomIO = { send(conn: string, msg: ServerMsg | ArrayBuffer): void; close(conn: string): void; now(): number; random(): number };
export interface RoomLike {
  join(conn: string, hello: { name: string; look: Look; token?: string; create: boolean }): void;
  leave(conn: string): void;
  message(conn: string, msg: unknown): void; // parsed JSON or an ArrayBuffer; validate all of it
  tick(): void; // call at TICK_HZ
  readonly empty: boolean; // no humans online
}
// Socket URL: <NEXT_PUBLIC_ROOM_HOST>/room/<CODE>?create=1&name=..&color=..&hat=..&token=..
export interface Link {
  send(msg: ClientMsg): void;
  pos(x: number, z: number, yaw: number, flags: number): void; // the caller sends at 20 Hz
  close(): void;
}
export type LinkHandlers = { msg(m: ServerMsg): void; snap(now: number, poses: Pose[]): void; status(s: "connecting" | "open" | "retry" | "closed"): void };
export type Hello = { code: string; create: boolean; name: string; look: Look };

// Bots drive the same Room as humans, with the same checks.
export interface BotBrain { think(now: number): void }

// ---------- UI ----------
export type JobProps = { seed: number; label: string; onDone(): void; onClose(): void };
