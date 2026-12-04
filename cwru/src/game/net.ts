// Serverless multiplayer for CWRU Simulator: a WebRTC mesh found through public nostr relays (trystero),
// with an MQTT relay fallback for peers WebRTC cannot reach. Adapted from ../cars and ../minecraft.
//
// Rooms: public shards "campus-1", "campus-2", ... of up to MAX_PER_SHARD players, or a private word code.
// Channels: hello (profile, reliable), state (28-byte pose, unordered latest-wins), event (reliable),
// ping, bye. Everything received is validated in net-wire.ts.

import {
  MAX_PER_SHARD,
  type AvatarLook,
  type Net,
  type NetEvent,
  type NetPlayerSnap,
  type RemotePlayer,
} from "./contracts";
import { createInterp, type InterpBuffer } from "./net-interp";
import { createRelay, type Relay } from "./net-relay";
import { createVoice, type MediaRoom } from "./net-voice";
import {
  PROTOCOL,
  STATE_BYTES,
  cleanChat,
  cleanEvent,
  cleanHello,
  cleanLook,
  cleanName,
  cleanRoomCode,
  createLimiter,
  median,
  newFrame,
  packState,
  toView,
  unpackState,
  validId,
  type Hello,
} from "./net-wire";

export { cleanName, cleanChat, cleanRoomCode, newRoomCode, filterText } from "./net-wire";
export { VOICE_RANGE } from "./net-voice";

const APP_ID = "kalebkim-cwru";
// Probed live by the cars game (publish + echo of an ephemeral event). Large, long-lived relays first.
const RELAYS = [
  "wss://nos.lol",
  "wss://relay.damus.io",
  "wss://relay.primal.net",
  "wss://nostr.mom",
  "wss://offchain.pub",
  "wss://relay.snort.social",
  "wss://bucket.coracle.social",
  "wss://nostr-01.yakihonne.com",
];
const STUN = ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"];

const SEND_MS = 1000 / 15; // pose rate
const RELAY_SEND_MS = 1000 / 8; // pose rate to relay-only peers (MQTT brokers throttle)
const KEEPALIVE_MS = 1000; // pose resend while standing still
const TICK_MS = 500;
const HELLO_MS = 2000;
const PING_MS = 2000;
const SILENT_MS = 5000; // trystero takes ~12 s to notice a closed tab; we notice silence
const SETTLE_MS = 4000; // hellos from a full shard arrive within this
const TIE_MS = 600; // joins closer than this tie, then the id decides
const ARRIVE_MS = 15000; // a peer first seen this long after I joined cannot claim it was first
const MAX_AGO = 24 * 3600e3;
const OFFLINE_MS = 9000; // no relay of any kind by then: offline, single player
const MAX_PEERS = 40; // strangers past this are ignored (a shard holds 16; overflow moves on)
const MAX_SHARD = 99;
const FAST_ID = 77; // negotiated unordered channel next to trystero's reliable one (which uses 0/1)
const FAST_BUF = 32 * 1024;

const K = { state: 1, hello: 2, event: 3, ping: 4, bye: 5 } as const;
type Kind = (typeof K)[keyof typeof K];
const NAMES: Record<Kind, string> = { 1: "s", 2: "h", 3: "e", 4: "p", 5: "b" };

type Act = { send: (d: never, o?: { target?: string }) => Promise<void> };
type TRoom = {
  makeAction: (ns: string) => unknown;
  leave: () => Promise<void> | void;
  getPeers: () => Record<string, RTCPeerConnection>;
  addStream: MediaRoom["addStream"];
  removeStream: MediaRoom["removeStream"];
  onPeerJoin: ((id: string) => void) | null;
  onPeerLeave: ((id: string) => void) | null;
  onPeerStream: ((s: MediaStream, id: string) => void) | null;
};

type Peer = {
  id: string;
  name: string;
  look: AvatarLook;
  joined: number; // my clock, estimated join time to this room
  first: number;
  seen: number;
  buf: InterpBuffer;
  rp: RemotePlayer;
  rtts: number[];
  chat: ReturnType<typeof createLimiter>;
  events: ReturnType<typeof createLimiter>;
};

type Session = {
  room: string; // shown name: "campus-2" or the private code
  t0: number;
  tr: TRoom | null;
  relay: Relay;
  acts: Map<Kind, Act>;
  rtc: Set<string>;
  chans: Map<string, RTCDataChannel>;
  closed: boolean;
};

export type NetStats = {
  direct: number; // peers on WebRTC
  relayed: number; // peers reached only through the MQTT relay
  nostr: number; // signaling relays connected
  mqtt: number; // fallback brokers connected
  sent: number;
  recv: number;
  shard: number; // 0 in a private room
};

export interface NetPlus extends Net {
  readonly isPrivate: boolean;
  stats(): NetStats;
  // ms until another chat line may be sent (0 = now)
  chatWait(): number;
  link(id: string): { ping: number; direct: boolean } | null;
  // Send an event to some peers only (nearby chat goes only to players in range). Chat lines share the chat limit.
  sendTo(ids: readonly string[], ev: NetEvent): void;
  readonly voiceHearing: number;
}

function iceServers() {
  const s: RTCIceServer[] = STUN.map((urls) => ({ urls }));
  const url = process.env.NEXT_PUBLIC_TURN_URL;
  if (url) s.push({ urls: url.split(","), username: process.env.NEXT_PUBLIC_TURN_USER, credential: process.env.NEXT_PUBLIC_TURN_PASS });
  return s;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const safe = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => {
  try { f(...a); } catch (e) { console.warn("net:", e); }
};
const fire = (p: Promise<unknown> | undefined) => { p?.catch?.(() => {}); };

// test: lab/test hooks only. cap overrides MAX_PER_SHARD, ns isolates the public shards from real players.
export function createNet(opts: { name: string; look: AvatarLook; room?: string; verified?: boolean; test?: { cap?: number; ns?: string } }): NetPlus {
  const cap = Math.max(1, Math.min(MAX_PER_SHARD, opts.test?.cap ?? MAX_PER_SHARD));
  const ns = opts.test?.ns ? cleanRoomCode(opts.test.ns) : "";
  const code = opts.room ? cleanRoomCode(opts.room) : "";
  const isPrivate = code.length > 0;
  const started = performance.now();
  const forced = typeof location !== "undefined" && new URLSearchParams(location.search).get("relay") === "1";
  let id = "";
  let name = cleanName(opts.name);
  let look = cleanLook(opts.look);
  let cv = opts.verified === true; // Case badge; never the email, just this flag
  let shard = 1;
  let status: Net["status"] = "connecting";
  let left = false;
  let session: Session | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let tick = 0;
  let nostrUp: (() => number) | null = null;
  let importFailed = false;
  let joinRoomFn: ((cfg: object, roomId: string, cb?: object) => TRoom) | null = null;

  const peers = new Map<string, Peer>();
  const players = new Map<string, RemotePlayer>();
  const chatOut = createLimiter(5, 5000);
  const stats = { sent: 0, recv: 0 };

  // pose sending
  const sendBuf = new Uint8Array(STATE_BYTES);
  const sendView = new DataView(sendBuf.buffer);
  const preBuf = new Uint8Array(STATE_BYTES);
  const preView = new DataView(preBuf.buffer);
  const last: NetPlayerSnap = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, anim: "idle", held: "none", veh: "none" };
  const cur: NetPlayerSnap = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, anim: "idle", held: "none", veh: "none" };
  let haveState = false;
  let lastSent = -1e9; // when a pose last went out
  let lastTick = -1e9; // when the throttle last let a pose through (sent or skipped as unchanged)
  let skipped = false;
  let lastRelaySend = -1e9;
  let force = false;
  const frame = newFrame();

  const voice = createVoice(() => players);

  // ---------------------------------------------------------------------------------------------
  // transport
  // ---------------------------------------------------------------------------------------------

  const relayOnly = (s: Session) => {
    for (const pid of peers.keys()) if (!s.rtc.has(pid)) return true;
    return false;
  };

  function out(k: Kind, data: unknown, to?: string) {
    const s = session;
    if (!s || s.closed) return;
    const a = s.acts.get(k);
    if (a && (to ? s.rtc.has(to) : s.rtc.size > 0)) fire(a.send(data as never, to ? { target: to } : undefined));
    if (!s.relay.up) return;
    // hello and bye always go to the relay too: that is how relay-only peers find us
    if (to ? s.rtc.has(to) : !relayOnly(s) && k !== K.hello && k !== K.bye) return;
    s.relay.publish(k, k === K.state ? (data as Uint8Array) : enc.encode(JSON.stringify(data)), false, to);
  }

  function sendPose(buf: Uint8Array, now: number) {
    const s = session;
    if (!s || s.closed) return;
    stats.sent++;
    const a = s.acts.get(K.state);
    for (const pid of s.rtc) {
      const ch = s.chans.get(pid);
      if (ch && ch.readyState === "open") {
        // a congested link drops poses rather than queueing stale ones
        if (ch.bufferedAmount < FAST_BUF) try { ch.send(buf as Uint8Array<ArrayBuffer>); } catch {}
      } else if (a) fire(a.send(buf.slice() as never, { target: pid }));
    }
    if (s.relay.up && relayOnly(s) && now - lastRelaySend >= RELAY_SEND_MS * 0.9) {
      lastRelaySend = now;
      s.relay.publish(K.state, buf, true);
    }
  }

  function openFast(s: Session, pid: string) {
    if (s.chans.has(pid) || !s.tr) return;
    try {
      const pc = s.tr.getPeers()[pid];
      if (!pc) return;
      const ch = pc.createDataChannel("cw-fast", { negotiated: true, id: FAST_ID, ordered: false, maxRetransmits: 0 });
      ch.binaryType = "arraybuffer";
      ch.onmessage = (e) => {
        if (s.closed || !(e.data instanceof ArrayBuffer)) return;
        recv(K.state, new Uint8Array(e.data), pid, false);
      };
      ch.onclose = () => { if (s.chans.get(pid) === ch) s.chans.delete(pid); };
      s.chans.set(pid, ch);
    } catch (e) {
      console.warn("net: no fast channel:", e);
    }
  }

  function closeFast(s: Session, pid: string) {
    const ch = s.chans.get(pid);
    s.chans.delete(pid);
    try { ch?.close(); } catch {}
  }

  // ---------------------------------------------------------------------------------------------
  // peers
  // ---------------------------------------------------------------------------------------------

  function hello(): Hello {
    return { v: PROTOCOL, name, look, ago: session ? performance.now() - session.t0 : 0, ...(cv ? { cv } : {}) };
  }

  function emitJoin(pid: string, n: string, joined: boolean) {
    try { api.onJoin?.(pid, n, joined); } catch (e) { console.warn("net onJoin:", e); }
  }
  function emitEvent(from: string, n: string, ev: NetEvent) {
    try { api.onEvent?.(from, n, ev); } catch (e) { console.warn("net onEvent:", e); }
  }

  function drop(pid: string) {
    const p = peers.get(pid);
    if (!p) return;
    peers.delete(pid);
    players.delete(pid);
    voice.drop(pid);
    if (session) {
      session.rtc.delete(pid);
      closeFast(session, pid);
    }
    emitJoin(pid, p.name, false);
  }

  function onHello(raw: unknown, pid: string) {
    const s = session;
    if (!s) return;
    const now = performance.now();
    let p = peers.get(pid);
    if (!p && peers.size >= MAX_PEERS) return;
    const h = cleanHello(raw, MAX_AGO);
    if (!h) return;
    let joined = now - h.ago;
    const first = p?.first ?? now;
    if (first - s.t0 > ARRIVE_MS) joined = Math.max(joined, first - ARRIVE_MS);
    if (!p) {
      p = {
        id: pid, name: h.name, look: h.look, joined, first: now, seen: now, buf: createInterp(), rtts: [],
        rp: { id: pid, name: h.name, look: h.look, verified: !!h.cv, talking: false, ping: -1, x: 0, y: 0, z: 0, yaw: 0, speed: 0, anim: "idle", held: "none", veh: "none" },
        chat: createLimiter(6, 5000),
        events: createLimiter(40, 1000),
      };
      peers.set(pid, p);
      out(K.hello, hello(), pid);
      force = true;
      emitJoin(pid, p.name, true);
    } else {
      p.joined = Math.min(p.joined, joined);
      setPeerProfile(p, h.name, h.look, !!h.cv);
    }
  }

  function setPeerProfile(p: Peer, n: string, l: AvatarLook, verified: boolean) {
    p.name = n;
    p.rp.name = n;
    p.rp.verified = verified;
    // keep the look object stable unless it changed, so the game can compare by reference
    if (JSON.stringify(p.look) !== JSON.stringify(l)) {
      p.look = l;
      p.rp.look = l;
    }
  }

  function onEventMsg(raw: unknown, p: Peer) {
    const now = performance.now();
    if (!p.events.take(now)) return;
    const ev = cleanEvent(raw);
    if (!ev) return;
    if ((ev.t === "chat" || ev.t === "near") && !p.chat.take(now)) return;
    if (ev.t === "look") setPeerProfile(p, ev.name, ev.look, !!ev.cv);
    emitEvent(p.id, p.name, ev);
  }

  function onPing(m: unknown, p: Peer) {
    if (!Array.isArray(m) || typeof m[1] !== "number" || !Number.isFinite(m[1])) return;
    if (m[0] === 0) return out(K.ping, [1, m[1]], p.id);
    const rtt = performance.now() - m[1];
    if (!(rtt >= 0 && rtt < 10000)) return;
    p.rtts.push(rtt);
    if (p.rtts.length > 5) p.rtts.shift();
    p.rp.ping = Math.round(median(p.rtts));
  }

  function recv(k: Kind, data: unknown, pid: string, viaRelay: boolean) {
    const s = session;
    if (!s || left || pid === id || !validId(pid)) return;
    // relay senders name themselves: a relay claim to be a peer we reach directly is forged or stale
    if (viaRelay && s.rtc.has(pid)) return;
    stats.recv++;
    if (k === K.hello) return onHello(data, pid);
    const p = peers.get(pid);
    if (!p) {
      // a direct peer whose hello was lost or not yet sent: ask for it
      if (!viaRelay && k !== K.bye) out(K.hello, hello(), pid);
      return;
    }
    const now = performance.now();
    p.seen = now;
    if (k === K.state) {
      if (!(data instanceof Uint8Array || data instanceof ArrayBuffer)) return;
      if (!unpackState(toView(data), frame)) return;
      if (p.buf.push(frame, now) && !players.has(pid)) {
        Object.assign(p.rp, { x: frame.x, y: frame.y, z: frame.z, yaw: frame.yaw, speed: frame.speed, anim: frame.anim, held: frame.held, veh: frame.veh });
        players.set(pid, p.rp);
      }
    } else if (k === K.event) onEventMsg(data, p);
    else if (k === K.ping) onPing(data, p);
    else if (k === K.bye) drop(pid);
  }

  // ---------------------------------------------------------------------------------------------
  // rooms
  // ---------------------------------------------------------------------------------------------

  const roomName = () => (isPrivate ? code : `campus-${shard}`);

  function open() {
    if (left) return;
    const room = roomName();
    const topic = (ns ? ns + "-" : "") + (isPrivate ? "p-" + code : room);
    const s: Session = {
      room, t0: performance.now(), tr: null, acts: new Map(), rtc: new Set(), chans: new Map(), closed: false,
      relay: createRelay(topic, id, (from, kind, body) => {
        if (s.closed || !(kind in NAMES)) return;
        try {
          recv(kind as Kind, kind === K.state ? body.slice() : JSON.parse(dec.decode(body)), from, true);
        } catch (e) { console.warn("net relay:", e); }
      }),
    };
    session = s;
    if (!forced && joinRoomFn) {
      try {
        const cfg: Record<string, unknown> = {
          appId: APP_ID,
          relayConfig: { urls: RELAYS, warnOnRelayFailure: false },
          rtcConfig: { iceServers: iceServers() },
        };
        if (isPrivate) cfg.password = "cwru:" + code;
        const tr = joinRoomFn(cfg, "cwru-" + topic, { onJoinError: (d: { error: string }) => console.warn("net join:", d.error) });
        s.tr = tr;
        for (const k of Object.keys(NAMES).map(Number) as Kind[]) {
          const a = tr.makeAction(NAMES[k]) as Act & { onMessage: unknown };
          s.acts.set(k, a);
          a.onMessage = safe((d: unknown, ctx: { peerId: string } | string) => {
            if (s.closed) return;
            const pid = typeof ctx === "string" ? ctx : ctx.peerId;
            recv(k, d, pid, false);
          });
        }
        tr.onPeerJoin = safe((pid: string) => {
          if (s.closed) return;
          s.rtc.add(pid);
          openFast(s, pid);
          out(K.hello, hello(), pid);
          voice.peerJoined(pid);
          force = true;
        });
        tr.onPeerLeave = safe((pid: string) => {
          if (s.closed) return;
          s.rtc.delete(pid);
          closeFast(s, pid);
          voice.drop(pid);
          const p = peers.get(pid);
          if (!p) return;
          // the relay may still reach it: give it a moment to say hello there
          if (s.relay.up) p.seen = Math.min(p.seen, performance.now() - SILENT_MS + 2500);
          else drop(pid);
        });
        tr.onPeerStream = safe((stream: MediaStream, pid: string) => {
          if (!s.closed) voice.stream(stream, pid);
        });
        voice.attach(tr);
      } catch (e) {
        console.warn("net: WebRTC unavailable, relay only:", e);
      }
    }
    out(K.hello, hello());
  }

  function close(sayBye: boolean) {
    const s = session;
    if (!s) return;
    if (sayBye) try { out(K.bye, 1); } catch {}
    s.closed = true;
    session = null;
    voice.attach(null);
    voice.dropAll();
    for (const pid of [...s.chans.keys()]) closeFast(s, pid);
    try { void Promise.resolve(s.tr?.leave()).catch(() => {}); } catch {}
    s.relay.close();
    for (const pid of [...peers.keys()]) drop(pid);
  }

  function rank(a: { joined: number; id: string }, b: { joined: number; id: string }) {
    if (Math.abs(a.joined - b.joined) > TIE_MS) return a.joined - b.joined;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  // Deterministic overflow: everyone ranks the shard by join time; whoever ranks past the cap moves up.
  function checkShard(now: number) {
    const s = session;
    if (isPrivate || !s || now - s.t0 < SETTLE_MS || peers.size < cap || shard >= MAX_SHARD) return;
    const me = { joined: s.t0, id };
    let ahead = 0;
    for (const p of peers.values()) if (rank(p, me) < 0) ahead++;
    if (ahead < cap) return;
    console.info(`net: ${roomName()} is full, moving to campus-${shard + 1}`);
    close(true);
    shard++;
    open();
  }

  function updateStatus(now: number) {
    const s = session;
    const n = nostrUp ? nostrUp() : 0;
    const up = n > 0 || (s?.relay.up ?? 0) > 0 || peers.size > 0;
    if (up) status = "online";
    else if (importFailed || now - started > OFFLINE_MS || (s?.relay.failed && (forced || !nostrUp))) status = "offline";
    else if (status !== "offline") status = "connecting";
  }

  function onTick() {
    if (left) return;
    tick++;
    const now = performance.now();
    const s = session;
    if (s) {
      if (tick % (HELLO_MS / TICK_MS) === 0) out(K.hello, hello());
      if (tick % (PING_MS / TICK_MS) === 1) for (const pid of peers.keys()) out(K.ping, [0, now], pid);
      // keepalive from the timer too: a hidden tab stops calling sendState but still ticks
      if (haveState && peers.size && now - lastSent > KEEPALIVE_MS) {
        packState(sendView, now, cur);
        lastSent = lastTick = now;
        skipped = false;
        sendPose(sendBuf, now);
      }
      for (const [pid, p] of peers) if (now - p.seen > SILENT_MS) drop(pid);
      checkShard(now);
    }
    updateStatus(now);
  }

  async function connect() {
    try {
      const t = await import("trystero");
      if (left) return;
      id = t.selfId;
      joinRoomFn = t.joinRoom as unknown as typeof joinRoomFn;
      const get = t.getRelaySockets as (() => Record<string, WebSocket>) | undefined;
      if (typeof get === "function") {
        nostrUp = () => {
          let k = 0;
          try { for (const ws of Object.values(get())) if (ws && ws.readyState === 1) k++; } catch {}
          return k;
        };
      }
    } catch (e) {
      console.warn("net: trystero failed to load, relay only:", e);
      importFailed = true;
      id = "r" + Math.random().toString(36).slice(2, 14);
    }
    if (left) return;
    open();
    timer = setInterval(safe(onTick), TICK_MS);
  }

  const bye = () => { try { out(K.bye, 1); } catch {} };
  if (typeof window !== "undefined") window.addEventListener("pagehide", bye);
  void connect();

  // ---------------------------------------------------------------------------------------------
  // API
  // ---------------------------------------------------------------------------------------------

  function changed(a: NetPlayerSnap, b: NetPlayerSnap) {
    return (
      Math.abs(a.x - b.x) > 0.01 || Math.abs(a.y - b.y) > 0.01 || Math.abs(a.z - b.z) > 0.01 ||
      Math.abs(a.yaw - b.yaw) > 0.004 || Math.abs(a.speed - b.speed) > 0.05 || a.anim !== b.anim || a.held !== b.held || (a.veh ?? "none") !== (b.veh ?? "none")
    );
  }

  function setProfile(n: string, l: AvatarLook, verified?: boolean) {
    name = cleanName(n);
    look = cleanLook(l);
    if (verified !== undefined) cv = verified;
    out(K.event, { t: "look", look, name, ...(cv ? { cv } : {}) });
  }

  const api: NetPlus = {
    get selfId() { return id; },
    get room() { return roomName(); },
    get status() { return status; },
    isPrivate,
    onEvent: null,
    onJoin: null,
    online() { return peers.size + 1; },
    players() {
      if (!players.size) return players;
      const now = performance.now();
      const s = session;
      for (const [pid, rp] of players) {
        const p = peers.get(pid);
        if (!p) continue;
        try { p.buf.sample(now, !!s?.rtc.has(pid), rp); } catch {}
        rp.talking = voice.talking(pid);
      }
      return players;
    },
    sendState(snap) {
      try {
        cur.x = snap.x; cur.y = snap.y; cur.z = snap.z; cur.yaw = snap.yaw; cur.speed = snap.speed; cur.anim = snap.anim; cur.held = snap.held; cur.veh = snap.veh ?? "none";
        haveState = true;
        if (!session || peers.size === 0) return;
        const now = performance.now();
        if (now - lastTick < SEND_MS * 0.85) return;
        const moved = changed(cur, last);
        if (!moved && !force && now - lastSent < KEEPALIVE_MS) {
          if (!skipped) skipped = true;
          lastTick = now;
          return;
        }
        // Resuming after standing still: first restate the old pose at the last tick, so receivers
        // interpolate from there instead of sliding over the whole idle gap.
        if (skipped && moved) {
          packState(preView, lastTick, last);
          sendPose(preBuf, now);
        }
        packState(sendView, now, cur);
        last.x = cur.x; last.y = cur.y; last.z = cur.z; last.yaw = cur.yaw; last.speed = cur.speed; last.anim = cur.anim; last.held = cur.held; last.veh = cur.veh;
        lastSent = lastTick = now;
        skipped = false;
        force = false;
        sendPose(sendBuf, now);
      } catch (e) {
        console.warn("net sendState:", e);
      }
    },
    send(ev) {
      try {
        if (ev.t === "look") return setProfile(ev.name, ev.look, ev.cv);
        const now = performance.now();
        if (ev.t === "chat") {
          const text = cleanChat(ev.text);
          if (!text) return;
          if (!chatOut.take(now)) {
            const wait = Math.ceil(chatOut.wait(now) / 1000);
            emitEvent("system", "System", { t: "chat", text: `Slow down: you can chat again in ${wait}s.` });
            return;
          }
          out(K.event, { t: "chat", text });
          return;
        }
        const clean = cleanEvent(ev);
        if (clean) out(K.event, clean);
      } catch (e) {
        console.warn("net send:", e);
      }
    },
    setProfile,
    voice: {
      enable: () => voice.enable(),
      disable: () => voice.disable(),
      get on() { return voice.on; },
      setListener: (x, y, z, yaw) => voice.setListener(x, y, z, yaw),
      selfLevel: () => voice.selfLevel(),
    },
    get voiceHearing() { return voice.hearing; },
    stats() {
      const s = session;
      let direct = 0;
      for (const pid of peers.keys()) if (s?.rtc.has(pid)) direct++;
      return {
        direct, relayed: peers.size - direct, nostr: nostrUp ? nostrUp() : 0, mqtt: s?.relay.up ?? 0,
        sent: stats.sent, recv: stats.recv, shard: isPrivate ? 0 : shard,
      };
    },
    chatWait() { return chatOut.wait(performance.now()); },
    sendTo(ids, ev) {
      try {
        const clean = cleanEvent(ev);
        if (!clean) return;
        if (clean.t === "near" && !chatOut.take(performance.now())) return;
        for (const pid of ids) if (peers.has(pid)) out(K.event, clean, pid);
      } catch (e) {
        console.warn("net sendTo:", e);
      }
    },
    link(pid) {
      const p = peers.get(pid);
      if (!p) return null;
      return { ping: p.rp.ping, direct: !!session?.rtc.has(pid) };
    },
    leave() {
      if (left) return;
      close(true);
      left = true;
      if (timer) clearInterval(timer);
      timer = null;
      if (typeof window !== "undefined") window.removeEventListener("pagehide", bye);
      voice.dispose();
      peers.clear();
      players.clear();
      api.onEvent = null;
      api.onJoin = null;
      status = "offline";
    },
  };
  return api;
}
