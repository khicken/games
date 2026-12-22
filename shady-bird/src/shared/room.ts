import { Bot } from "./bots";
import {
  COLORS, DEFAULT_SETTINGS, FLAG, HATS, MAX_PLAYERS, MIN_PLAYERS, REACH, TIMES, VISION, decodePos, encodePos, encodeSnap,
  type Body, type ClientMsg, type GameEvent, type Look, type Lost, type MapDef, type MapId, type Meeting, type Over, type Phase, type Pose,
  type PrivateState, type PublicState, type Result, type Role, type RoomIO, type RoomLike, type ServerMsg, type Settings,
  type Trouble, type TroubleKind, type Vec,
} from "./contracts";
import { findPath } from "./nav";
import { blocked, dist, sees, solidOf } from "./physics";

const RECONNECT_MS = 60_000;
const HOST_GRACE_MS = 5_000;
const JITTER_S = 1; // a network stall this long does not pull the bird back
const PLACE_RETRY_MS = 1000;
const TRAIL_MS = 300; // how far in the past another player can see a bird
const ALIASES = 2; // one for each cuckoo
const REACH_SLACK = 0.25; // the client draws other birds 100 ms in the past
const IDLE_SNAP_MS = 250;
const BOT_THINK_MS = 200;
const SIGNAL_BYTES = 16 * 1024;
const BOT_NAMES = ["Biscuit", "Pickle", "Waffle", "Nutmeg", "Pebble", "Crouton", "Mango", "Dumpling", "Sprout", "Toffee"];

type Bucket = { n: number; at: number };
const bucket = (n: number): Bucket => ({ n, at: -1 });
function take(b: Bucket, now: number, cap: number, perSec: number): boolean {
  if (b.at >= 0) b.n = Math.min(cap, b.n + ((now - b.at) / 1000) * perSec);
  b.at = now;
  if (b.n < 1) return false;
  b.n--;
  return true;
}

type Player = {
  slot: number;
  name: string;
  look: Look;
  brain: Bot | null;
  conn: string | null;
  token: string;
  offlineAt: number;
  waiting: boolean; // joined during a game
  gone: boolean; // left a running game for good; the slot stays until the next lobby
  x: number;
  z: number;
  yaw: number;
  flags: number;
  budget: number; // m that the bird may still move
  posAt: number;
  placedAt: number | null; // the server moved the bird and the client has not confirmed it
  trail: { x: number; z: number; at: number }[];
  role: Role;
  alive: boolean;
  shownAlive: boolean;
  jobs: { station: string; done: boolean }[];
  working: { station: string; at: number } | null;
  fixing: { panel: string; at: number } | null;
  bagAt: number;
  mimicAt: number;
  troubleAt: number;
  bellLeft: number;
  bellAt: number;
  hatch: string | null;
  hopAt: number;
  disguise: { as: number; until: number; alias: number } | null;
  vote: number | "skip" | null;
  voice: boolean;
  // what this connection was last told
  sentState: string;
  sentMe: string;
  sentBodies: Set<number>;
  sentDisguise: (number | null)[];
  lastSeen: Map<number, Pose>; // by real slot
  sentSnap: string;
  snapAt: number;
  rate: { msg: Bucket; pos: Bucket; signal: Bucket; chat: Bucket };
  thinkAt: number;
};

export class Room implements RoomLike {
  private players: (Player | null)[] = new Array(MAX_PLAYERS).fill(null);
  private conns = new Map<string, Player>();
  private phase: Phase = "lobby";
  private phaseEnd: number | null = null;
  private host = 0;
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private trouble: Trouble | null = null;
  private lost: Lost[] = [];
  private fixedBy: number[] = [];
  private missingAt: number | null = null;
  private meeting: Meeting | null = null;
  private result: Result | null = null;
  private over: Over | null = null;
  private bodies: Body[] = [];
  private banned = new Set<string>();
  private dirty = true;
  private lastTick = -1;
  private paths = new Map<string, Vec[] | null>();
  private pathBudget = 1;

  constructor(private io: RoomIO, private code: string, private maps: Record<MapId, MapDef>) {}

  get empty(): boolean {
    return !this.list().some((p) => !p.brain && p.conn !== null);
  }

  private get map(): MapDef {
    return this.maps[this.settings.map];
  }
  private list(): Player[] {
    return this.players.filter((p): p is Player => p !== null);
  }
  private get inGame(): boolean {
    return this.phase === "reveal" || this.phase === "play" || this.phase === "meeting" || this.phase === "result";
  }

  // ---------- join and leave ----------
  join(conn: string, hello: { name: string; look: Look; token?: string; create: boolean }): void {
    if (this.conns.has(conn) || conn.startsWith("bot:")) return;
    hello ??= { name: "", look: { color: 0, hat: "none" }, create: false };
    const now = this.io.now();
    this.expire(now);
    const token = typeof hello?.token === "string" ? hello.token : "";
    if (token && this.banned.has(token)) return this.reject(conn, "The host removed you");
    const back = token ? this.list().find((p) => !p.brain && !p.gone && p.token === token) : undefined;
    if (back) {
      if (back.conn !== null) this.drop(back.conn, "You joined from another window.");
      this.attach(conn, back, now);
      return;
    }
    const humans = this.list().filter((p) => !p.brain && !p.gone);
    if (hello?.create && humans.length) return this.reject(conn, "Code in use");
    if (!hello?.create && !humans.length) return this.reject(conn, "No room with that code");
    if (hello.create) this.reset();
    let slot = this.players.indexOf(null);
    if (slot < 0 && !this.inGame && this.phase === "lobby") {
      const bot = this.list().reverse().find((p) => p.brain);
      if (bot) {
        this.remove(bot);
        this.settings.bots = this.list().filter((p) => p.brain).length;
        slot = bot.slot;
      }
    }
    if (slot < 0) return this.reject(conn, "Room is full");
    const p = this.newPlayer(slot, hello.name, hello.look);
    p.token = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(24)), (b) => (b % 36).toString(36)).join("");
    // Not a spirit. A spirit sees every bird, so a second tab could help a living player.
    if (this.phase !== "lobby") {
      p.waiting = true;
      p.alive = p.shownAlive = false;
    }
    this.players[slot] = p;
    if (!humans.length) this.host = slot;
    this.attach(conn, p, now);
    if (this.phase === "lobby") this.syncBots();
  }

  private attach(conn: string, p: Player, now: number): void {
    p.conn = conn;
    this.conns.set(conn, p);
    p.sentState = p.sentMe = p.sentSnap = "";
    p.sentBodies.clear();
    p.sentDisguise.fill(null);
    p.lastSeen.clear();
    p.voice = false; // a new page has its microphone off, and an old one tells the room again
    p.posAt = p.placedAt = now;
    const state = this.stateFor(p);
    p.sentState = JSON.stringify(state);
    this.send(p, { t: "welcome", you: p.slot, token: p.token, now, state });
    this.ev(p, { e: "place", x: p.x, z: p.z });
    this.sendMe(p);
    this.dirty = true;
  }

  private reject(conn: string, why: string): void {
    this.io.send(conn, { t: "bye", why });
    this.io.close(conn);
  }

  private drop(conn: string, why: string): void {
    const p = this.conns.get(conn);
    this.conns.delete(conn);
    if (p) p.conn = null;
    this.reject(conn, why);
  }

  leave(conn: string): void {
    const p = this.conns.get(conn);
    if (!p || p.brain) return;
    this.conns.delete(conn);
    p.conn = null;
    p.offlineAt = this.io.now();
    p.fixing = null;
    p.working = null;
    p.voice = false;
    this.dirty = true;
  }

  private newPlayer(slot: number, name: unknown, look: Partial<Look> | undefined): Player {
    const s = this.map.spawns[slot];
    return {
      slot, name: cleanName(name, slot), look: this.freeLook(look, slot), brain: null, conn: null, token: "", offlineAt: 0, waiting: false, gone: false,
      x: s.x, z: s.z, yaw: 0, flags: 0, budget: 0, posAt: this.io.now(), placedAt: null, trail: [], role: "flock", alive: true, shownAlive: true,
      jobs: [], working: null, fixing: null, bagAt: 0, mimicAt: 0, troubleAt: 0, bellLeft: 0, bellAt: 0, hatch: null, hopAt: 0,
      disguise: null, vote: null, voice: false, sentState: "", sentMe: "", sentBodies: new Set(),
      sentDisguise: new Array(MAX_PLAYERS + ALIASES).fill(null), lastSeen: new Map(), sentSnap: "", snapAt: 0,
      rate: { msg: bucket(30), pos: bucket(40), signal: bucket(200), chat: bucket(4) }, thinkAt: 0,
    } as Player;
  }

  private freeLook(look: Partial<Look> | undefined, slot: number): Look {
    const n = COLORS.length;
    const c = look?.color;
    const want = Number.isInteger(c) && c! >= 0 && c! < n ? c! : slot % n;
    const used = new Set(this.list().filter((p) => p.slot !== slot).map((p) => p.look.color));
    let color = want;
    for (let d = 0; d <= n / 2; d++) {
      const found = [(want + d) % n, (want - d + n) % n].find((k) => !used.has(k));
      if (found !== undefined) {
        color = found;
        break;
      }
    }
    return { color, hat: HATS.includes(look?.hat as Look["hat"]) ? look!.hat! : "none" };
  }

  private syncBots(): void {
    const bots = this.list().filter((p) => p.brain);
    const want = Math.min(this.settings.bots, MAX_PLAYERS - (this.list().length - bots.length));
    while (bots.length > want) this.remove(bots.pop()!);
    for (let n = bots.length; n < want; n++) this.addBot();
    this.dirty = true;
  }

  private addBot(): void {
    const slot = this.players.indexOf(null);
    if (slot < 0) return;
    const taken = new Set(this.list().map((p) => p.name));
    const free = BOT_NAMES.filter((x) => !taken.has(x));
    const name = free[Math.floor(this.io.random() * free.length)] ?? `Pigeon ${slot + 1}`;
    const p = this.newPlayer(slot, name, { color: Math.floor(this.io.random() * COLORS.length), hat: HATS[Math.floor(this.io.random() * HATS.length)] });
    const conn = `bot:${slot}`;
    p.conn = conn;
    p.brain = new Bot(
      {
        now: () => this.io.now(),
        random: () => this.io.random(),
        send: (m: ClientMsg) => this.message(conn, m),
        pos: (x, z, yaw, flags) => this.message(conn, encodePos(x, z, yaw, flags)),
        path: (a, b) => this.path(a, b),
        see: () => this.visibleTo(p),
      },
      slot,
      this.maps,
    );
    this.players[slot] = p;
    this.conns.set(conn, p);
    p.brain.receive({ t: "welcome", you: slot, token: "", now: this.io.now(), state: this.stateFor(p) });
    p.brain.receive({ t: "ev", ev: { e: "place", x: p.x, z: p.z } });
  }

  private path(a: Vec, b: Vec): Vec[] | null | undefined {
    const k = `${this.settings.map} ${Math.round(a.x * 2)},${Math.round(a.z * 2)} ${Math.round(b.x * 2)},${Math.round(b.z * 2)}`;
    const hit = this.paths.get(k);
    if (hit !== undefined) return hit;
    if (this.pathBudget <= 0) return undefined;
    this.pathBudget--;
    const path = findPath(this.map, a, b);
    if (this.paths.size > 2000) this.paths.clear();
    this.paths.set(k, path);
    return path;
  }

  private remove(p: Player): void {
    if (p.conn !== null) this.conns.delete(p.conn);
    this.players[p.slot] = null;
    this.dirty = true;
  }

  private reset(): void {
    this.players.fill(null);
    this.conns.clear();
    this.settings = { ...DEFAULT_SETTINGS };
    this.banned.clear();
    this.toLobbyFields();
  }

  private toLobbyFields(): void {
    this.phase = "lobby";
    this.phaseEnd = null;
    this.trouble = this.meeting = this.result = this.over = null;
    this.lost = [];
    this.missingAt = null;
    this.bodies = [];
    this.dirty = true;
  }

  // A player who is away too long, or is removed, stops being part of the room.
  private forget(p: Player): void {
    if (this.phase === "lobby") {
      this.remove(p);
      this.syncBots();
      return;
    }
    if (p.conn !== null) this.conns.delete(p.conn);
    p.conn = null;
    p.gone = true;
    p.token = "";
    p.alive = false;
    p.jobs = [];
    p.fixing = p.working = p.disguise = null;
    p.hatch = null;
    this.dirty = true;
    if (this.inGame) this.checkWin(true);
  }

  private expire(now: number): void {
    for (const p of this.list()) if (!p.brain && !p.gone && p.conn === null && now - p.offlineAt > RECONNECT_MS) this.forget(p);
    const humans = this.list().filter((p) => !p.brain && !p.gone);
    if (!humans.length) {
      if (this.list().length) this.reset();
      return;
    }
    const h = this.players[this.host];
    if (h && !h.gone && !h.brain && (h.conn !== null || now - h.offlineAt <= HOST_GRACE_MS)) return;
    for (let i = 1; i <= MAX_PLAYERS; i++) {
      const p = this.players[(this.host + i) % MAX_PLAYERS];
      if (p && !p.brain && !p.gone && p.conn !== null) {
        this.host = p.slot;
        this.dirty = true;
        return;
      }
    }
  }

  // ---------- messages ----------
  message(conn: string, msg: unknown): void {
    const p = this.conns.get(conn);
    if (!p) return;
    const now = this.io.now();
    if (msg instanceof ArrayBuffer) {
      if (take(p.rate.pos, now, 40, 40)) this.onPos(p, msg, now);
      return;
    }
    if (typeof msg !== "object" || msg === null) return;
    const m = msg as Record<string, unknown>;
    if (m.t === "leave") {
      if (p.brain) return;
      this.forget(p);
      this.io.close(conn);
      return;
    }
    const signal = m.t === "signal";
    if (!take(signal ? p.rate.signal : p.rate.msg, now, signal ? 200 : 30, signal ? 50 : 15)) return;
    this.handle(p, m, now);
    // Tell the result of a press now. Without this it waits for the next tick.
    if (m.t !== "ping" && m.t !== "signal" && !p.brain) this.tell(p);
  }

  private handle(p: Player, m: Record<string, unknown>, now: number): void {
    switch (m.t) {
      case "ping":
        if (Number.isFinite(m.c)) this.send(p, { t: "pong", c: m.c as number, now });
        return;
      case "voice":
        if (typeof m.on === "boolean" && p.voice !== m.on) {
          p.voice = m.on;
          this.dirty = true;
        }
        return;
      case "chat":
        return this.onChat(p, m.text, now);
      case "signal":
        return this.onSignal(p, m.to, m.data);
      case "look":
        if (this.phase !== "lobby") return;
        p.name = cleanName(m.name, p.slot);
        p.look = this.freeLook((typeof m.look === "object" && m.look) || p.look, p.slot);
        this.dirty = true;
        return;
      case "settings":
      case "start":
      case "again":
      case "kick":
        if (p.slot !== this.host) return this.refuse(p, "Only the host can do that.");
        if (m.t === "settings") this.onSettings(m.settings);
        else if (m.t === "start") this.onStart(p, now);
        else if (m.t === "again") this.onAgain();
        else this.onKick(p, m.slot);
        return;
      case "vote":
        return this.onVote(p, m.slot, now);
    }
    if (this.phase !== "play" || p.gone || p.waiting) return;
    switch (m.t) {
      case "jobStart":
        return this.onJobStart(p, m.station, now);
      case "jobDone":
        return this.onJobDone(p, m.station, now);
      case "bag":
        return this.onBag(p, m.slot, now);
      case "report":
        return this.onReport(p, now);
      case "bell":
        return this.onBell(p, now);
      case "mimic":
        return this.onMimic(p, m.slot, now);
      case "trouble":
        return this.onTrouble(p, m.kind, now);
      case "fix":
        return this.onFix(p, m.panel, m.on, now);
      case "hatch":
        return this.onHatch(p, m.to, now);
    }
  }

  private onPos(p: Player, buf: ArrayBuffer, now: number): void {
    const d = decodePos(buf);
    if (!d || p.gone) return;
    // Positions from before the client got the last "place" are out of date.
    if (p.placedAt !== null && Math.hypot(d.x - p.x, d.z - p.z) > 0.6) return this.correct(p, now);
    const speed = this.settings.speed;
    p.budget = Math.min(speed * JITTER_S, p.budget + (speed * 1.1 * Math.max(0, now - p.posAt)) / 1000);
    p.posAt = now;
    const far = Math.hypot(d.x - p.x, d.z - p.z);
    const locked = p.hatch !== null || this.phase === "reveal" || this.phase === "meeting" || this.phase === "result";
    if (locked) {
      p.flags = 0;
      if (far > 0.2) this.correct(p, now);
      else {
        p.yaw = d.yaw;
        p.placedAt = null;
      }
      return;
    }
    if (far > p.budget + 0.03 || !this.clear(p, d, p.alive)) return this.correct(p, now);
    p.placedAt = null;
    p.budget = Math.max(0, p.budget - far);
    p.x = d.x;
    p.z = d.z;
    p.yaw = d.yaw;
    p.flags = d.flags & FLAG.moving;
    p.trail.push({ x: p.x, z: p.z, at: now });
    while (now - p.trail[0].at > TRAIL_MS) p.trail.shift();
  }

  // One "place" for each stall. More of them would pull the bird back again and again.
  private correct(p: Player, now: number): void {
    if (p.placedAt !== null && now - p.placedAt < PLACE_RETRY_MS) return;
    p.placedAt = now;
    this.ev(p, { e: "place", x: p.x, z: p.z });
  }

  // Spirits pass walls but stay inside the map.
  private clear(a: Vec, b: Vec, solid: boolean): boolean {
    const s = solidOf(this.map);
    if (!solid) {
      const k = this.map.bounds;
      return b.x >= k.x0 && b.x <= k.x1 && b.z >= k.z0 && b.z <= k.z1;
    }
    // A thinner body than the client's, so that sliding round a corner passes.
    const n = Math.max(1, Math.ceil(dist(a, b) / 0.15));
    for (let i = 1; i <= n; i++) if (blocked(s, a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, 0.27)) return false;
    return true;
  }

  private onChat(p: Player, text: unknown, now: number): void {
    if (typeof text !== "string") return;
    const clean = [...text.slice(0, 500).replace(/\p{C}/gu, "").trim()].slice(0, 120).join("");
    if (!clean || this.phase === "reveal") return;
    const open = this.phase === "lobby" || this.phase === "over";
    const ghost = !open && !p.alive;
    if (p.waiting && !open) return this.refuse(p, "You play in the next game.");
    if (this.phase === "play" && !ghost) return this.refuse(p, "Talk at the next roost.");
    if (!p.brain && !take(p.rate.chat, now, 4, 1)) return this.refuse(p, "Wait a moment.");
    for (const o of this.list()) if (!ghost || this.spirit(o)) this.send(o, { t: "chat", slot: p.slot, text: clean, ghost });
  }

  private onSignal(p: Player, to: unknown, data: unknown): void {
    if (!Number.isInteger(to) || p.brain) return;
    const o = this.players[to as number];
    if (!o || o === p || o.brain || o.conn === null) return;
    // The living and the dead stay connected: a lost connection would tell that a bird was bagged. Voice sends no sound there.
    if (this.phase === "play" && (p.waiting || o.waiting)) return;
    let text: string | undefined;
    try {
      text = JSON.stringify(data);
    } catch {
      return;
    }
    if (text === undefined || text.length > SIGNAL_BYTES || new TextEncoder().encode(text).length > SIGNAL_BYTES) return;
    this.send(o, { t: "signal", from: p.slot, data });
  }

  private onSettings(input: unknown): void {
    if (this.phase !== "lobby" || typeof input !== "object" || input === null) return;
    const i = input as Record<string, unknown>;
    const s = this.settings;
    const num = (key: "speed" | "jobs" | "bagCooldown" | "discuss" | "vote" | "bots", lo: number, hi: number, int = true) => {
      const v = i[key];
      if (typeof v === "number" && Number.isFinite(v)) s[key] = Math.max(lo, Math.min(hi, int ? Math.round(v) : v));
    };
    num("speed", 3.5, 7, false);
    num("jobs", 1, 8);
    num("bagCooldown", 10, 60);
    num("discuss", 0, 60);
    num("vote", 15, 120);
    num("bots", 0, MAX_PLAYERS - 1);
    if (i.cuckoos === 1 || i.cuckoos === 2) s.cuckoos = i.cuckoos;
    const moved = typeof i.map === "string" && Object.prototype.hasOwnProperty.call(this.maps, i.map) && i.map !== s.map;
    if (moved) s.map = i.map as MapId;
    this.syncBots();
    if (moved) {
      this.tell();
      this.placeAll();
    }
  }

  private place(p: Player, at: Vec): void {
    p.x = at.x;
    p.z = at.z;
    p.flags = 0;
    p.budget = 0;
    p.trail = [];
    p.placedAt = this.io.now();
    this.ev(p, { e: "place", x: at.x, z: at.z });
  }
  private placeAll(): void {
    for (const p of this.list()) this.place(p, this.map.spawns[p.slot]);
  }

  private onKick(host: Player, slot: unknown): void {
    if (!Number.isInteger(slot)) return;
    const o = this.players[slot as number];
    if (!o || o === host || o.gone) return;
    if (o.brain) {
      if (this.phase !== "lobby") return;
      this.settings.bots = this.list().filter((p) => p.brain).length - 1;
      this.remove(o);
      this.syncBots();
      return;
    }
    this.banned.add(o.token);
    if (o.conn !== null) this.drop(o.conn, "The host removed you");
    this.forget(o);
  }

  private onStart(host: Player, now: number): void {
    if (this.phase !== "lobby") return;
    // A bird with no player could become the cuckoo.
    for (const p of this.list()) if (p.conn === null) this.remove(p);
    this.syncBots();
    const all = this.list();
    if (all.length < MIN_PLAYERS) return this.refuse(host, `You need ${MIN_PLAYERS} players. Add bots.`);
    if (this.settings.cuckoos === 2 && all.length < 7) return this.refuse(host, "Two cuckoos need 7 or more players.");
    const cuckoos = new Set(this.shuffle(all.slice()).slice(0, this.settings.cuckoos));
    const playAt = now + TIMES.reveal * 1000;
    this.phase = "reveal";
    this.phaseEnd = playAt;
    this.trouble = this.meeting = this.result = this.over = null;
    this.lost = [];
    this.missingAt = null;
    this.bodies = [];
    for (const p of all) {
      p.role = cuckoos.has(p) ? "cuckoo" : "flock";
      p.alive = p.shownAlive = true;
      p.jobs = this.pickJobs().map((station) => ({ station, done: false }));
      p.working = p.fixing = p.disguise = null;
      p.hatch = null;
      p.vote = null;
      p.bagAt = playAt + this.settings.bagCooldown * 1000;
      p.mimicAt = playAt + 15_000;
      p.troubleAt = playAt + TIMES.firstTrouble * 1000;
      p.bellLeft = 1;
      p.bellAt = playAt + TIMES.bellCooldown * 1000;
      p.lastSeen.clear();
    }
    this.dirty = true;
    this.tell();
    this.placeAll();
  }

  // One station of each kind first, so that a list has variety.
  private pickJobs(): string[] {
    const pool = this.shuffle(this.map.stations.slice());
    const kinds = new Set<string>();
    const first = pool.filter((s) => !kinds.has(s.kind) && !!kinds.add(s.kind));
    return [...first, ...pool.filter((s) => !first.includes(s))].slice(0, this.settings.jobs).map((s) => s.id);
  }

  private shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.io.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  private onAgain(): void {
    if (this.phase !== "over") return;
    this.toLobbyFields();
    for (const p of this.list()) {
      if (p.gone) {
        this.players[p.slot] = null;
        continue;
      }
      p.alive = p.shownAlive = true;
      p.waiting = false;
      p.role = "flock";
      p.jobs = [];
      p.sentMe = "";
    }
    this.syncBots();
    this.tell();
    this.placeAll();
  }

  private near(p: Vec, at: Vec): boolean {
    return dist(p, at) <= REACH + REACH_SLACK;
  }

  // All players see who works at a station. A cuckoo can pretend there, and looks the same.
  private busy(p: Player, now: number): boolean {
    const at = p.working && now - p.working.at < 20_000 && !(p.flags & FLAG.moving) && this.map.stations.find((s) => s.id === p.working!.station);
    return !!at && this.near(p, at);
  }

  private onJobStart(p: Player, station: unknown, now: number): void {
    const job = p.jobs.find((j) => j.station === station && !j.done);
    const at = job && this.map.stations.find((s) => s.id === job.station);
    if (!at || p.hatch !== null || !this.near(p, at)) return this.refuse(p, "Get closer to your job.");
    p.working = { station: at.id, at: now };
  }

  private onJobDone(p: Player, station: unknown, now: number): void {
    const w = p.working;
    if (!w || w.station !== station) return this.refuse(p, "Start the job again.");
    const at = this.map.stations.find((s) => s.id === w.station)!;
    if (!this.near(p, at)) return this.refuse(p, "Get closer to your job.");
    if (now - w.at < TIMES.jobMin * 1000) return this.refuse(p, "Too fast. Try the job again.");
    p.working = null;
    const job = p.jobs.find((j) => j.station === w.station && !j.done);
    if (!job) return;
    job.done = true;
    this.ev(p, { e: "jobOk", station: w.station });
    this.dirty = true;
    if (p.role === "flock") this.checkWin();
  }

  private onBag(p: Player, slot: unknown, now: number): void {
    if (p.role !== "cuckoo" || !p.alive || p.hatch !== null || now < p.bagAt || !Number.isInteger(slot)) return;
    const o = this.players[slot as number];
    if (!o || !o.alive || o.role === "cuckoo") return;
    // The cuckoo sees the pigeon where it was a moment ago.
    const s = solidOf(this.map);
    const spots = [o, ...o.trail.filter((q) => now - q.at <= TRAIL_MS)];
    if (!spots.some((q) => this.near(p, q) && sees(s, p, q))) return this.refuse(p, "Get closer.");
    p.bagAt = now + this.settings.bagCooldown * 1000;
    o.alive = false;
    o.fixing = o.working = null;
    const body = { slot: o.slot, x: o.x, z: o.z };
    this.bodies.push(body);
    this.lost.push({ slot: o.slot, by: p.slot, where: this.placeName(body), at: now });
    this.missingAt ??= now + TIMES.missing * 1000;
    for (const v of this.list()) {
      if (v.waiting) continue;
      const truth = v === p || v === o || !this.fooled(v);
      if (truth || this.canSee(v, body))
        this.ev(v, { e: "bagged", by: truth || this.canSee(v, p) ? (v === o ? p.slot : this.shownSlot(v, p)) : null, slot: o.slot, x: body.x, z: body.z });
    }
    this.dirty = true;
    this.checkWin();
  }

  private onReport(p: Player, now: number): void {
    if (!p.alive || p.hatch !== null) return;
    const s = solidOf(this.map);
    const b = this.bodies.find((b) => this.near(p, b) && sees(s, p, b));
    if (!b) return this.refuse(p, "No feathers in reach.");
    this.startMeeting(p, b.slot, now);
  }

  private onBell(p: Player, now: number): void {
    if (!p.alive || p.hatch !== null) return;
    if (!this.near(p, this.map.bell)) return this.refuse(p, "Get closer to the bell.");
    if (p.bellLeft < 1) return this.refuse(p, "You already used your bell.");
    if (this.trouble?.kind === "crisis") return this.refuse(p, "Fix the emergency first.");
    if (now < p.bellAt) return this.refuse(p, "The bell is not ready yet.");
    p.bellLeft--;
    this.startMeeting(p, null, now);
  }

  private onMimic(p: Player, slot: unknown, now: number): void {
    if (p.role !== "cuckoo" || !p.alive || p.hatch !== null || now < p.mimicAt || !Number.isInteger(slot)) return;
    const o = this.players[slot as number];
    if (!o || o === p || !o.shownAlive || o.gone) return;
    const used = new Set(this.list().map((q) => q.disguise?.alias));
    const alias = Array.from({ length: ALIASES }, (_, i) => MAX_PLAYERS + i).find((a) => !used.has(a))!;
    p.disguise = { as: o.slot, until: now + TIMES.mimic * 1000, alias };
    p.mimicAt = p.disguise.until + TIMES.mimicCooldown * 1000;
  }

  private onTrouble(p: Player, kind: unknown, now: number): void {
    if (p.role !== "cuckoo" || !p.alive || this.trouble || now < p.troubleAt) return;
    if (kind !== "dim" && kind !== "crisis") return;
    this.fixedBy = [];
    this.trouble = { kind: kind as TroubleKind, fixed: [], endAt: kind === "crisis" ? now + TIMES.crisis * 1000 : null };
    this.cooldownTrouble(now);
    this.dirty = true;
  }

  private cooldownTrouble(now: number): void {
    for (const o of this.list()) if (o.role === "cuckoo") o.troubleAt = now + TIMES.troubleCooldown * 1000;
  }

  private onFix(p: Player, panel: unknown, on: unknown, now: number): void {
    if (on === false) {
      p.fixing = null;
      return;
    }
    const t = this.trouble;
    if (on !== true || !t || !p.alive || p.hatch !== null) return;
    const at = this.map.troubles[t.kind].panels.find((q) => q.id === panel);
    if (!at || t.fixed.includes(at.id)) return;
    if (!this.near(p, at)) return this.refuse(p, "Get closer to the panel.");
    if (p.fixing?.panel !== at.id) p.fixing = { panel: at.id, at: now };
  }

  private onHatch(p: Player, to: unknown, now: number): void {
    if (p.role !== "cuckoo" || !p.alive || now < p.hopAt) return;
    const from = this.map.hatches.find((h) => h.id === p.hatch);
    if (to === null) {
      if (!from) return;
      p.hatch = null;
      p.budget = 0;
      this.flap(p, from);
    } else {
      const h = this.map.hatches.find((h) => h.id === to);
      if (!h || (from ? !from.links.includes(h.id) : !this.near(p, h))) return;
      p.hatch = h.id;
      p.working = p.fixing = null;
      this.sendMe(p); // before the move, so that the camera knows it is a hatch
      this.place(p, h);
      if (from) this.flap(p, from);
      this.flap(p, h);
    }
    p.hopAt = now + TIMES.hatchHop * 1000;
  }

  private flap(by: Player, at: Vec): void {
    for (const v of this.list()) if (v === by || this.spirit(v) || (!v.waiting && this.canSee(v, at))) this.ev(v, { e: "hatch", x: at.x, z: at.z });
  }

  private onVote(p: Player, slot: unknown, now: number): void {
    if (this.phase !== "meeting" || !this.meeting || now < this.meeting.voteAt || !p.alive || p.vote !== null) return;
    if (slot !== "skip" && !(Number.isInteger(slot) && this.players[slot as number]?.alive)) return;
    p.vote = slot as number | "skip";
    this.dirty = true;
  }

  // ---------- game flow ----------
  private placeName(at: Vec): string {
    return this.map.zones.find((z) => at.x >= z.x0 && at.x <= z.x1 && at.z >= z.z0 && at.z <= z.z1)?.name ?? "a street corner";
  }

  private startMeeting(by: Player | null, body: number | null, now: number): void {
    const voteAt = now + this.settings.discuss * 1000;
    const endAt = voteAt + this.settings.vote * 1000;
    this.phase = "meeting";
    this.phaseEnd = endAt;
    const bag = this.lost.find((l) => l.slot === body);
    this.meeting = { by: by?.slot ?? null, body, where: bag?.where ?? "", ago: bag ? Math.round((now - bag.at) / 1000) : 0, voteAt, endAt };
    this.missingAt = null;
    this.result = null;
    this.clearBodies();
    if (this.trouble?.kind === "crisis") {
      this.trouble = null;
      this.cooldownTrouble(now);
    }
    for (const p of this.list()) {
      p.shownAlive = p.alive;
      p.vote = null;
      p.working = p.fixing = p.disguise = null;
      p.hatch = null;
      p.lastSeen.clear();
    }
    this.dirty = true;
    this.tell();
    this.placeAll();
  }

  private clearBodies(): void {
    this.bodies = [];
    for (const p of this.list()) {
      p.sentBodies.clear();
      this.ev(p, { e: "clearBodies" });
    }
  }

  private endVote(now: number): void {
    const tally: Record<string, number[]> = {};
    for (const p of this.list()) if (p.alive && p.vote !== null) (tally[p.vote] ??= []).push(p.slot);
    let best = "skip", n = tally.skip?.length ?? 0, tie = false;
    for (const [k, v] of Object.entries(tally)) {
      if (k === "skip") continue;
      if (v.length > n) {
        best = k;
        n = v.length;
        tie = false;
      } else if (v.length === n) tie = true;
    }
    const out = best !== "skip" && !tie ? this.players[Number(best)] : null;
    if (out) {
      out.alive = out.shownAlive = false;
      this.lost.push({ slot: out.slot, by: null, where: "", at: now });
    }
    this.result = { out: out?.slot ?? null, role: out?.role ?? null, tally };
    this.phase = "result";
    this.phaseEnd = now + TIMES.result * 1000;
    this.dirty = true;
  }

  private resume(now: number): void {
    this.phase = "play";
    this.phaseEnd = null;
    this.meeting = this.result = null;
    for (const p of this.list()) {
      p.bagAt = now + this.settings.bagCooldown * 1000;
      p.bellAt = now + TIMES.bellCooldown * 1000;
      p.vote = null;
    }
    this.dirty = true;
  }

  private jobCounts(): [number, number] {
    let done = 0, total = 0;
    for (const p of this.list())
      if (p.role === "flock")
        for (const j of p.jobs) {
          total++;
          if (j.done) done++;
        }
    return [done, total];
  }

  private checkWin(left = false): void {
    let cuckoos = 0, others = 0;
    for (const p of this.list()) if (p.alive) p.role === "cuckoo" ? cuckoos++ : others++;
    const [done, total] = this.jobCounts();
    if (!cuckoos) this.end("flock", left ? "left" : "votes");
    else if (cuckoos >= others) this.end("cuckoo", left ? "left" : "numbers");
    else if (total > 0 && done >= total) this.end("flock", "jobs");
  }

  private end(winner: Role, why: Over["why"]): void {
    const t = this.trouble;
    const unfixed = why === "crisis" && t ? this.map.troubles[t.kind].panels.filter((p) => !t.fixed.includes(p.id)).map((p) => `${p.label} (${this.placeName(p)})`) : [];
    this.phase = "over";
    this.phaseEnd = null;
    this.over = { winner, why, cuckoos: this.list().filter((p) => p.role === "cuckoo").map((p) => p.slot), lost: this.lost, unfixed };
    this.trouble = this.meeting = null;
    this.clearBodies();
    for (const p of this.list()) {
      p.shownAlive = p.alive;
      p.working = p.fixing = p.disguise = null;
      p.hatch = null;
    }
    this.dirty = true;
  }

  tick(): void {
    const now = this.io.now();
    const dt = this.lastTick < 0 ? 0 : Math.min(0.25, (now - this.lastTick) / 1000);
    this.lastTick = now;
    this.expire(now);
    if (this.phase === "reveal" && now >= this.phaseEnd!) {
      this.phase = "play";
      this.phaseEnd = null;
      this.dirty = true;
    } else if (this.phase === "play") this.tickPlay(now);
    else if (this.phase === "meeting") {
      const living = this.list().filter((p) => p.alive && p.conn !== null);
      if (now >= this.meeting!.endAt || (now >= this.meeting!.voteAt && living.length && living.every((p) => p.vote !== null))) this.endVote(now);
    } else if (this.phase === "result" && now >= this.phaseEnd!) {
      this.checkWin();
      if (this.phase === "result") this.resume(now);
    }
    this.pathBudget = 1;
    this.flush(now);
    // Rotate who goes first, so that every bot gets the one path search.
    const bots = this.list().filter((p) => p.brain);
    const first = bots.length ? Math.floor(now / 50) % bots.length : 0;
    for (let i = 0; i < bots.length; i++) {
      const p = bots[(first + i) % bots.length];
      if (now >= p.thinkAt) {
        p.thinkAt = now + BOT_THINK_MS;
        p.brain!.think(now);
      }
      p.brain!.step(dt);
    }
  }

  private tickPlay(now: number): void {
    const t = this.trouble;
    if (t?.endAt != null && now >= t.endAt) return this.end("cuckoo", "crisis");
    if (this.missingAt !== null && now >= this.missingAt && t?.kind !== "crisis") return this.startMeeting(null, this.bodies[0]?.slot ?? null, now);
    for (const p of this.list()) {
      if (p.disguise && now >= p.disguise.until) p.disguise = null;
      const f = p.fixing;
      if (!f) continue;
      const at = this.trouble && this.map.troubles[this.trouble.kind].panels.find((q) => q.id === f.panel);
      if (!at || !p.alive || !this.near(p, at) || this.trouble!.fixed.includes(at.id)) p.fixing = null;
      else if (now - f.at >= TIMES.fixHold * 1000) {
        p.fixing = null;
        this.trouble!.fixed.push(at.id);
        const seen = p.disguise?.as ?? p.slot;
        if (!this.fixedBy.includes(seen)) this.fixedBy.push(seen);
        if (this.trouble!.fixed.length >= this.map.troubles[this.trouble!.kind].panels.length) {
          this.trouble = null;
          this.cooldownTrouble(now);
        }
        this.dirty = true;
      }
    }
  }

  // ---------- what each player is told ----------
  private send(p: Player, msg: ServerMsg): void {
    if (p.brain) p.brain.receive(msg);
    else if (p.conn !== null) this.io.send(p.conn, msg);
  }
  private ev(p: Player, ev: GameEvent): void {
    this.send(p, { t: "ev", ev });
  }
  private refuse(p: Player, why: string): void {
    this.ev(p, { e: "refused", why });
  }

  // State first, then events, so that a client never moves its bird under old state. Bots wait for the tick.
  private tell(only?: Player): void {
    for (const v of this.list()) {
      if (v.brain || v.conn === null) continue;
      if (this.dirty) this.sendState(v);
      if (this.dirty || v === only) this.sendMe(v);
    }
  }

  // Dead birds of this game see all. A player who waits for the next game sees nothing.
  private spirit(p: Player): boolean {
    return !p.alive && !p.waiting;
  }
  private fooled(v: Player): boolean {
    return v.alive && v.role !== "cuckoo";
  }
  private shownSlot(v: Player, p: Player): number {
    return p.disguise && v !== p && this.fooled(v) ? p.disguise.alias : p.slot;
  }

  private vision(p: Player): number {
    if (p.role === "cuckoo" && this.inGame) return VISION.cuckoo;
    return this.trouble?.kind === "dim" ? VISION.dim : VISION.flock;
  }
  private canSee(v: Player, at: Vec): boolean {
    return dist(v, at) <= this.vision(v) && sees(solidOf(this.map), v, at);
  }

  private howOut(p: Player, alive: boolean): "bagged" | "voted" | null {
    const l = alive ? undefined : this.lost.find((q) => q.slot === p.slot);
    return !l ? null : l.by === null ? "voted" : "bagged";
  }

  private stateFor(v: Player): PublicState {
    const [done, total] = this.jobCounts();
    const spirit = this.spirit(v);
    return {
      code: this.code,
      phase: this.phase,
      phaseEnd: this.phaseEnd,
      host: this.host,
      settings: { ...this.settings },
      players: this.list().map((p) => ({
        slot: p.slot,
        name: p.name,
        look: { ...p.look },
        bot: !!p.brain,
        online: p.conn !== null,
        alive: spirit || p === v ? p.alive : p.shownAlive,
        gone: this.howOut(p, spirit || p === v ? p.alive : p.shownAlive),
        waiting: p.waiting,
        voted: p.vote !== null,
        voice: p.voice,
      })),
      jobsDone: done,
      jobsTotal: total,
      trouble: this.trouble && { ...this.trouble, fixed: this.trouble.fixed.slice() },
      fixedBy: this.fixedBy.slice(),
      meeting: this.meeting && { ...this.meeting },
      result: this.result && { ...this.result, tally: Object.fromEntries(Object.entries(this.result.tally).map(([k, v]) => [k, v.slice()])) },
      over: this.over && { ...this.over, cuckoos: this.over.cuckoos.slice(), lost: this.over.lost.slice() },
    };
  }

  private sendMe(p: Player): void {
    if (this.phase === "lobby") return;
    const me: PrivateState = {
      role: p.role,
      alive: p.alive,
      waiting: p.waiting,
      mates: p.role === "cuckoo" ? this.list().filter((o) => o !== p && o.role === "cuckoo").map((o) => o.slot) : [],
      jobs: p.jobs.map((j) => ({ ...j })),
      bagAt: p.bagAt,
      mimicAt: p.mimicAt,
      troubleAt: p.troubleAt,
      bellLeft: p.bellLeft,
      bellAt: p.bellAt,
      hatch: p.hatch,
    };
    const key = JSON.stringify(me);
    if (key === p.sentMe) return;
    p.sentMe = key;
    this.send(p, { t: "me", me });
  }

  private visibleTo(v: Player): Pose[] {
    const out: Pose[] = [];
    if (v.waiting) return out;
    const range = this.vision(v) + VISION.cullMargin;
    for (const p of this.players) {
      if (!p || p === v || p.gone || p.waiting) continue;
      const slot = this.shownSlot(v, p);
      if (v.alive && (!p.alive || p.hatch !== null)) {
        // A bird that is gone behind a wall must not vanish from the data, because that tells where it happened.
        // Keep its last pose until this player looks at that spot or goes away.
        const old = v.lastSeen.get(p.slot);
        if (old && old.slot === slot && dist(v, old) <= range && !this.canSee(v, old)) out.push(old);
        else v.lastSeen.delete(p.slot);
        continue;
      }
      if (v.alive && dist(v, p) > range) {
        v.lastSeen.delete(p.slot);
        continue;
      }
      const pose = { slot, x: p.x, z: p.z, yaw: p.yaw, flags: p.flags | (p.alive ? 0 : FLAG.ghost) | (p.hatch !== null ? FLAG.hidden : 0) | (this.busy(p, this.io.now()) ? FLAG.busy : 0) };
      if (v.alive) v.lastSeen.set(p.slot, { ...pose, flags: 0 });
      out.push(pose);
    }
    return out;
  }

  private sendState(v: Player): void {
    const state = this.stateFor(v);
    const key = JSON.stringify(state);
    if (key === v.sentState) return;
    v.sentState = key;
    this.send(v, { t: "state", state });
  }

  private flush(now: number): void {
    const dirty = this.dirty;
    this.dirty = false;
    for (const v of this.players) {
      if (!v || v.conn === null) continue;
      if (dirty) this.sendState(v);
      this.sendMe(v);
      if (this.phase === "play")
        for (const b of this.bodies)
          if (!v.sentBodies.has(b.slot) && !v.waiting && (this.spirit(v) || this.canSee(v, b))) {
            v.sentBodies.add(b.slot);
            this.ev(v, { e: "body", body: { ...b } });
          }
      // A disguise is told only to those who have the bird in range.
      const poses = this.visibleTo(v);
      const looks: (number | null)[] = new Array(MAX_PLAYERS + ALIASES).fill(null);
      for (const p of this.players) {
        if (!p?.disguise) continue;
        const slot = this.shownSlot(v, p);
        if (p === v || poses.some((q) => q.slot === slot)) looks[slot] = p.disguise.as;
      }
      looks.forEach((as, slot) => {
        if (as === v.sentDisguise[slot]) return;
        v.sentDisguise[slot] = as;
        this.ev(v, { e: "disguise", slot, as });
      });
      if (v.brain) continue; // bots look when they think
      let key = "";
      for (const q of poses) key += `${q.slot},${q.x},${q.z},${q.yaw},${q.flags};`;
      if (key === v.sentSnap && now - v.snapAt < IDLE_SNAP_MS) continue;
      v.sentSnap = key;
      v.snapAt = now;
      this.io.send(v.conn, encodeSnap(now, poses));
    }
  }
}

function cleanName(name: unknown, slot: number): string {
  const s = typeof name === "string" ? [...name.slice(0, 200).replace(/\p{C}/gu, "").trim()].slice(0, 12).join("").trim() : "";
  return s || `Pigeon ${slot + 1}`;
}
