// Room server for development and tests.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";
import { WebSocketServer } from "ws";
import { CODE_RE } from "../src/net/code";
import type { RoomIO, RoomLike } from "../src/shared/contracts";
import { allowedOrigin, createHub } from "./hub";

export type ServerOpts = {
  port?: number;
  lagMs?: number; // one way
  jitterMs?: number;
  idleMs?: number;
  makeRoom?: (io: RoomIO, code: string) => RoomLike;
};

export async function startServer(opts: ServerOpts = {}) {
  const { port = 1999, lagMs = 0, jitterMs = 0, idleMs } = opts;
  let makeRoom = opts.makeRoom;
  if (!makeRoom) {
    const { Room } = await import("../src/shared/room");
    const { MAPS } = await import("../src/maps/index");
    makeRoom = (io, code) => new Room(io, code, MAPS);
  }

  // Each timer runs the oldest entry, so jitter never changes the order.
  const delayer = () => {
    if (!lagMs && !jitterMs) return (fn: () => void) => fn();
    const queue: (() => void)[] = [];
    let last = 0;
    return (fn: () => void) => {
      const now = performance.now();
      last = Math.max(last, now + lagMs + Math.random() * jitterMs);
      queue.push(fn);
      setTimeout(() => queue.shift()!(), last - now);
    };
  };

  const hubs = new Map<string, ReturnType<typeof createHub>>();
  const http = createServer((req, res) => {
    const ok = req.url === "/health";
    res.writeHead(ok ? 200 : 404, { "Access-Control-Allow-Origin": "*" }).end(ok ? "ok" : "not found");
  });
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 64 * 1024 });

  http.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://x");
    const code = /^\/room\/([^/]+)$/.exec(url.pathname)?.[1];
    const status = !code || !CODE_RE.test(code) ? "404 Not Found" : !allowedOrigin(req.headers.origin) ? "403 Forbidden" : "";
    if (status) return void socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    req.socket.setNoDelay(true);
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.binaryType = "arraybuffer";
      let hub = hubs.get(code!);
      if (!hub) {
        hub = createHub((io) => makeRoom(io, code!), { idleMs, onIdle: () => hubs.delete(code!) });
        hubs.set(code!, hub);
      }
      const inbound = delayer();
      const outbound = delayer();
      let conn: ReturnType<NonNullable<typeof hub>["open"]>;
      inbound(() => {
        conn = hub.open(
          {
            send: (d) => outbound(() => { if (ws.readyState === ws.OPEN) ws.send(d); }),
            close: () => outbound(() => ws.close(1000)),
            slow: () => ws.bufferedAmount > 1024,
          },
          url.searchParams,
        );
      });
      ws.on("message", (data, isBinary) => inbound(() => conn.message(isBinary ? (data as ArrayBuffer) : data.toString())));
      ws.on("close", () => inbound(() => conn.close()));
      ws.on("error", () => ws.terminate());
    });
  });

  await new Promise<void>((ok, fail) => http.once("error", fail).listen(port, ok));
  return {
    port: (http.address() as AddressInfo).port,
    close() {
      for (const h of hubs.values()) h.stop();
      for (const ws of wss.clients) ws.terminate();
      http.closeAllConnections();
      return new Promise<void>((ok) => http.close(() => ok()));
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await startServer({
    port: Number(process.env.PORT) || 1999,
    lagMs: Number(process.env.LAG_MS) || 0,
    jitterMs: Number(process.env.JITTER_MS) || 0,
  });
  console.log(`rooms on ws://localhost:${s.port}`);
}
