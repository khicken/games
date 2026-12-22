import { CODE_RE } from "../src/net/code";
import { MAPS } from "../src/maps/index";
import { Room } from "../src/shared/room";
import { allowedOrigin, createHub } from "./hub";

// Declared here because @cloudflare/workers-types clashes with the DOM types of the rest of the project.
type CfSocket = WebSocket & { accept(): void };
declare const WebSocketPair: new () => { 0: CfSocket; 1: CfSocket };
type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> };
type Namespace = { idFromName(name: string): unknown; get(id: unknown): { fetch(req: Request): Promise<Response> } };

export class RoomDO {
  private hub: ReturnType<typeof createHub> | null = null;

  // Nothing is read from storage, so a join does not wait for the disk.
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const code = url.pathname.slice("/room/".length);
    this.hub ??= createHub((io) => new Room(io, code, MAPS));

    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    server.binaryType = "arraybuffer";
    // Workers do not expose bufferedAmount, so there is no slow() here.
    const conn = this.hub.open(
      {
        send: (d) => { try { server.send(d); } catch {} },
        close: () => { try { server.close(1000); } catch {} },
      },
      url.searchParams,
    );
    server.addEventListener("message", (e) => conn.message(e.data));
    const gone = () => {
      conn.close();
      try { server.close(1000); } catch {}
    };
    server.addEventListener("close", gone);
    server.addEventListener("error", gone);
    return new Response(null, { status: 101, webSocket: client } as ResponseInit);
  }
}

const worker = {
  async fetch(req: Request, env: { ROOMS: Namespace; JOINS?: Limiter }): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (path === "/health") return new Response("ok", { headers: { "Access-Control-Allow-Origin": "*" } });
    const code = /^\/room\/([^/]+)$/.exec(path)?.[1];
    if (!code || !CODE_RE.test(code)) return new Response("not found", { status: 404 });
    if (!allowedOrigin(req.headers.get("Origin"))) return new Response("forbidden", { status: 403 });
    if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("expected websocket", { status: 426 });
    const ip = req.headers.get("CF-Connecting-IP") ?? "";
    if (env.JOINS && !(await env.JOINS.limit({ key: ip })).success) return new Response("slow down", { status: 429 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
};
export default worker;
