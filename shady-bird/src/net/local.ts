// Practice mode: the room runs in this tab. Load with `await import("./local")`.
import { MAPS } from "../maps/index";
import { decodeSnap, encodePos, TICK_HZ } from "../shared/contracts";
import type { Hello, LinkHandlers, ServerMsg } from "../shared/contracts";
import { Room } from "../shared/room";
import type { NetLink } from "./link";

export function connectLocal(hello: Hello, h: LinkHandlers): NetLink {
  const me = "local";
  let closed = false;
  // Delivery is a microtask later, as over a socket, so handlers can use the returned link.
  const later = (fn: () => void) => queueMicrotask(() => { if (!closed) fn(); });
  const room = new Room(
    {
      send(_, msg) {
        if (msg instanceof ArrayBuffer) {
          const s = decodeSnap(msg);
          if (s) later(() => h.snap(s.now, s.poses));
          return;
        }
        // A copy, because the room keeps changing its own objects.
        const copy = JSON.parse(JSON.stringify(msg)) as ServerMsg;
        later(() => h.msg(copy));
      },
      close: () => later(close),
      now: () => Date.now(),
      random: Math.random,
    },
    hello.code,
    MAPS,
  );
  const timer = setInterval(() => room.tick(), 1000 / TICK_HZ);

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    room.leave(me);
    h.status("closed");
  }

  h.status("connecting");
  later(() => h.status("open"));
  room.join(me, { name: hello.name, look: hello.look, create: true });
  room.message(me, { t: "settings", settings: { bots: 5 } });

  return {
    send(msg) { if (!closed) room.message(me, JSON.parse(JSON.stringify(msg))); },
    pos(x, z, yaw, flags) { if (!closed) room.message(me, encodePos(x, z, yaw, flags)); },
    close,
    rtt: () => 0,
    serverNow: () => Date.now(),
  };
}
