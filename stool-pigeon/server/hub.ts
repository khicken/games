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
    (host.startsWith("stool-pigeon") && host.endsWith(".vercel.app")) ||
    host === "localhost" || host === "127.0.0.1" || host === "[::1]"
  );
}

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export function createHub(make: (io: RoomIO) => RoomLike, opts: { idleMs?: number; onIdle?: () => void } = {}) {
  const conns = new Map<string, Sock>();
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
  const tick = () => {
    room!.tick();
    if (!room!.empty) return void (emptySince = 0);
    emptySince ||= Date.now();
    if (Date.now() - emptySince < (opts.idleMs ?? 60_000)) return;
    clearInterval(timer!);
    timer = null;
    room = null;
    for (const s of conns.values()) s.close();
    conns.clear();
    opts.onIdle?.();
  };

  return {
    open(sock: Sock, q: URLSearchParams) {
      const id = String(++n);
      conns.set(id, sock);
      room ??= make(io);
      emptySince = 0;
      timer ??= setInterval(tick, 1000 / TICK_HZ);
      room.join(id, {
        name: q.get("name") ?? "",
        look: { color: Number(q.get("color")) || 0, hat: (q.get("hat") ?? "none") as Hat },
        token: q.get("token") || undefined,
        create: q.get("create") === "1",
      });
      return {
        message(data: string | ArrayBuffer) {
          if (!conns.has(id)) return;
          if (typeof data !== "string") {
            if (data.byteLength <= 64) room?.message(id, data);
            return;
          }
          if (data.length > 32_768) return;
          let msg: unknown;
          try { msg = JSON.parse(data); } catch { return; }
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
