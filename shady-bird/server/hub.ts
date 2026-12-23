// The part of a room server that the Worker and the Node server share.
import type { Hat, RoomIO, RoomLike } from "../src/shared/contracts";
import { TICK_HZ } from "../src/shared/contracts";

export type Sock = { send(data: string | ArrayBuffer): void; close(): void; slow?(): boolean };

export function allowedOrigin(origin: string | null | undefined): boolean {
  // Only browsers send Origin. Tools such as latency.mjs do not, and could fake it anyway.
  if (!origin) return true;
  let host: string;
  try { host = new URL(origin).hostname; } catch { return false; }
  return (
    host === "kalebkim.com" || host === "www.kalebkim.com" ||
    (host.startsWith("kalebkim-shady-bird") && host.endsWith(".vercel.app")) ||
    host === "localhost" || host === "127.0.0.1" || host === "[::1]"
  );
}

const SILENT_MS = 90_000; // a hidden tab still sends a ping each minute
const IDLE_GAME_MS = 10 * 60_000;
const FLOOD = 200; // messages in a second. A client sends about 25, and more for a moment when voice connects.
const NOT_PLAY = new Set(["ping", "signal", "voice"]);

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export function createHub(make: (io: RoomIO) => RoomLike, opts: { idleMs?: number; idleGameMs?: number; onIdle?: () => void } = {}) {
  const conns = new Map<string, Sock & { heard: number }>();
  let played = 0; // the last time that a person did something
  let room: RoomLike | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let emptySince = 0;
  let n = 0;

  const drop = (id: string) => {
    if (conns.delete(id)) room?.leave(id);
  };
  const io: RoomIO = {
    send(id, msg) {
      const s = conns.get(id);
      if (!s) return;
      // A snapshot is stale by the time a full socket drains, so skip it. JSON messages must arrive.
      if (msg instanceof ArrayBuffer) { if (!s.slow?.()) s.send(msg); }
      else s.send(JSON.stringify(msg));
    },
    close(id) {
      conns.get(id)?.close();
      // Later, because the room can call close() while it loops over its players.
      queueMicrotask(() => drop(id));
    },
    now: () => Date.now(),
    random,
  };
  // A room that stays awake costs money.
  const end = (why?: string) => {
    clearInterval(timer!);
    timer = null;
    room = null;
    for (const s of conns.values()) {
      if (why) s.send(JSON.stringify({ t: "bye", why }));
      s.close();
    }
    conns.clear();
    opts.onIdle?.();
  };
  const tick = () => {
    room!.tick();
    const now = Date.now();
    for (const [id, s] of conns) if (now - s.heard > SILENT_MS) { s.close(); drop(id); }
    if (now - played > (opts.idleGameMs ?? IDLE_GAME_MS)) return end("The room closed because nobody played for 10 minutes");
    if (!room!.empty) return void (emptySince = 0);
    emptySince ||= now;
    if (now - emptySince >= (opts.idleMs ?? 60_000)) end();
  };

  return {
    open(sock: Sock, q: URLSearchParams) {
      const id = String(++n);
      const me = Object.assign(sock, { heard: Date.now() });
      conns.set(id, me);
      const fresh = !room;
      room ??= make(io);
      if (fresh) played = me.heard;
      emptySince = 0;
      timer ??= setInterval(tick, 1000 / TICK_HZ);
      room.join(id, {
        name: q.get("name") ?? "",
        look: { color: Number(q.get("color")) || 0, hat: (q.get("hat") ?? "none") as Hat },
        token: q.get("token") || undefined,
        create: q.get("create") === "1",
      });
      // A wrong code must not keep a room awake.
      if (fresh && room.empty) end();
      let count = 0;
      let since = me.heard;
      let last = "";
      return {
        message(data: string | ArrayBuffer) {
          if (!conns.has(id)) return;
          const now = (me.heard = Date.now());
          if (now - since > 1000) { since = now; count = 0; }
          if (++count > FLOOD) { sock.close(); return drop(id); }
          if (typeof data !== "string") {
            if (data.byteLength > 64) return;
            const pos = String.fromCharCode(...new Uint8Array(data));
            if (pos !== last) { last = pos; played = now; }
            room?.message(id, data);
            return;
          }
          if (data.length > 32_768) return;
          let msg: unknown;
          try { msg = JSON.parse(data); } catch { return; }
          if (!NOT_PLAY.has((msg as { t: string } | null)?.t ?? "ping")) played = now;
          room?.message(id, msg);
        },
        close: () => drop(id),
      };
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      room = null;
      conns.clear();
    },
  };
}
