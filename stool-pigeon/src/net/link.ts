import { decodeSnap, encodePos } from "../shared/contracts";
import type { ClientMsg, Hello, Link, LinkHandlers, ServerMsg } from "../shared/contracts";

export type NetLink = Link & { rtt(): number; serverNow(): number };

function origin(secure: string, plain: string): string {
  const host = (process.env.NEXT_PUBLIC_ROOM_HOST || "localhost:1999").replace(/^\w+:\/\/|\/+$/g, "");
  return `${/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host) ? plain : secure}://${host}`;
}

// Call from the menu, so that DNS and TLS are done before the player picks a room.
export function prewarm(): void {
  fetch(`${origin("https", "http")}/health`, { cache: "no-store" }).catch(() => {});
}

// sessionStorage is per tab, so two tabs are two players and a reload is the same player.
const tokenKey = (code: string) => `stool-pigeon:${code}`;
const loadToken = (code: string) => { try { return sessionStorage.getItem(tokenKey(code)) ?? ""; } catch { return ""; } };
const saveToken = (code: string, token: string) => { try { sessionStorage.setItem(tokenKey(code), token); } catch {} };

export function connect(hello: Hello, h: LinkHandlers): NetLink {
  let ws: WebSocket;
  let token = loadToken(hello.code);
  let closed = false;
  let welcomed = false;
  let create = hello.create;
  let delay = 100;
  let lostAt = 0; // when the last good connection ended
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let pingTimer: ReturnType<typeof setTimeout> | undefined;
  const waiting: string[] = []; // sent before the first welcome
  let lastPos = "";
  let lastPosAt = 0;

  let offset = Date.now() - performance.now();
  let rtt = 0;
  let samples: { rtt: number; offset: number }[] = [];
  let sent = 0;
  let pinged = 0; // time of the unanswered ping
  let heard = 0;

  const ping = () => {
    clearTimeout(pingTimer);
    const now = performance.now();
    // A socket can die without a close event, for example after a network change.
    if (pinged && now - pinged > 6000 && now - heard > 6000) return retry();
    pinged ||= now;
    ws.send(JSON.stringify({ t: "ping", c: now } satisfies ClientMsg));
    sent++;
    pingTimer = setTimeout(ping, 2000);
  };

  const pong = (c: number, server: number) => {
    const now = performance.now();
    pinged = 0;
    rtt = now - c;
    samples.push({ rtt, offset: server + rtt / 2 - now });
    // A window, not an all-time minimum, so the clock recovers after a sleeping laptop wakes.
    if (samples.length > 16) samples.shift();
    offset = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)).offset;
    if (sent < 6) ping();
  };

  const detach = () => {
    clearTimeout(pingTimer);
    ws.onopen = ws.onmessage = ws.onclose = null;
    ws.close();
  };

  function retry() {
    detach();
    if (closed) return;
    lostAt ||= performance.now();
    h.status("retry");
    retryTimer = setTimeout(open, delay);
    delay = Math.min(delay * 2, 3000);
  }

  function open() {
    const q = new URLSearchParams({ create: create ? "1" : "0", name: hello.name, color: String(hello.look.color), hat: hello.look.hat });
    if (token) q.set("token", token);
    ws = new WebSocket(`${origin("wss", "ws")}/room/${hello.code}?${q}`);
    ws.binaryType = "arraybuffer";
    ws.onopen = () => {
      samples = [];
      sent = pinged = 0;
      lastPos = "";
      heard = performance.now();
      h.status("open");
      ping();
    };
    ws.onclose = retry;
    ws.onmessage = (e) => {
      heard = performance.now();
      if (typeof e.data !== "string") {
        const s = decodeSnap(e.data as ArrayBuffer);
        if (s) h.snap(s.now, s.poses);
        return;
      }
      const m = JSON.parse(e.data) as ServerMsg;
      if (m.t === "pong") return pong(m.c, m.now);
      if (m.t === "welcome") {
        token = m.token;
        saveToken(hello.code, token);
        delay = 100;
        if (!samples.length) offset = m.now - performance.now();
        welcomed = true;
        lostAt = 0;
        for (const w of waiting.splice(0)) ws.send(w);
      }
      if (m.t === "bye") {
        // The room forgot this player but others are still in it, so come back as a joiner.
        if (create && token && m.why === "Code in use") {
          create = false;
          return retry();
        }
        // After a server restart the host makes the room again, so give the host some time.
        if (welcomed && lostAt && m.why === "No room with that code" && performance.now() - lostAt < 10_000) return retry();
        closed = true;
        detach();
        h.msg(m);
        h.status("closed");
        return;
      }
      h.msg(m);
    };
  }

  h.status("connecting");
  open();

  return {
    send(msg) {
      if (closed) return;
      const text = JSON.stringify(msg);
      // Only the first connect queues. After a drop, an old press must not fire late.
      if (!welcomed) waiting.push(text);
      else if (ws.readyState === WebSocket.OPEN) ws.send(text);
    },
    pos(x, z, yaw, flags) {
      // A queued position is out of date, so drop it and send a newer one later.
      if (closed || !welcomed || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 1024) return;
      const packet = encodePos(x, z, yaw, flags);
      const key = String.fromCharCode(...new Uint8Array(packet));
      const now = performance.now();
      if (key === lastPos && now - lastPosAt < 500) return;
      lastPos = key;
      lastPosAt = now;
      ws.send(packet);
    },
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(retryTimer);
      if (welcomed && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: "leave" } satisfies ClientMsg));
      try { sessionStorage.removeItem(tokenKey(hello.code)); } catch {}
      detach();
      h.status("closed");
    },
    rtt: () => rtt,
    serverNow: () => performance.now() + offset,
  };
}
