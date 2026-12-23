// Host side of one client's movement. The client moves itself; the host only corrects a real violation, like Java.
// Teleport ids work like Java's awaitingPositionFromClient: after the host sends a teleport it ignores the client's
// moves until one acks that id, so moves already in flight cannot drag the player back or trigger more corrections.
import type { Dim } from "../contracts";
import { moveOk } from "./host-rules";
import { OFFSET_CREEP } from "./interp";
import type { HostMsg } from "./protocol";

export const TP_RESEND_TICKS = 20;
// The client's clock stopped against the host's (a sleeping computer): start the offset again.
const CLOCK_JUMP_MS = 1000;

type Tp = Extract<HostMsg, { t: "tp" }>;
interface Pos {
  x: number;
  y: number;
  z: number;
  set(x: number, y: number, z: number): unknown;
}

export interface MoveResult {
  ok: boolean;
  send: Tp | null; // a teleport to send back, if any
  ticks: number; // host ticks since the last accepted move
}

export function createMover(pos: Pos, tick: number) {
  let at = tick;
  let free = false;
  let seq = 0;
  let wait: { msg: Tp; at: number } | null = null;
  let offset: number | null = null; // host clock minus client clock, from the fastest arrival
  let stamped: { x: number; y: number; z: number; at: number } | null = null;

  function teleport(x: number, y: number, z: number, dim: Dim, now: number): Tp {
    pos.set(x, y, z);
    const msg: Tp = { t: "tp", id: ++seq, dim, x, y, z };
    wait = { msg, at: now };
    return msg;
  }

  return {
    teleport,
    get waiting() {
      return wait?.msg.id ?? 0;
    },
    // The host's ticks drift against the client's, so a snapshot can hold 0, 1 or 2 new moves. Timed by the host's
    // tick, a steady walk then plays back fast and slow. sentAt: the client's tick time, null from an older client.
    stamp(sentAt: number | null, now: number) {
      let at = now;
      if (sentAt !== null) {
        const off = now - sentAt;
        offset = offset === null || off < offset || off - offset > CLOCK_JUMP_MS ? off : offset + (off - offset) * OFFSET_CREEP;
        at = sentAt + offset;
      }
      stamped = { x: pos.x, y: pos.y, z: pos.z, at };
    },
    // When the client was at the current position, on the host's clock. Nothing if the host has placed it since.
    at(): number | undefined {
      return stamped && stamped.x === pos.x && stamped.y === pos.y && stamped.z === pos.z ? stamped.at : undefined;
    },
    // A dimension change the host accepted: the first move there sets the position, and a teleport for the old one is moot.
    arrive(now: number) {
      free = true;
      wait = null;
      at = now;
    },
    // Takes a client move, or says why not. excused: the host saw a cause for a long move, such as an end gateway.
    move(x: number, y: number, z: number, dim: Dim, ack: unknown, now: number, fast: boolean, excused: () => boolean): MoveResult {
      if (wait) {
        if (!(typeof ack === "number" && ack >= wait.msg.id)) {
          if (now - wait.at < TP_RESEND_TICKS) return { ok: false, send: null, ticks: 0 };
          wait.at = now;
          return { ok: false, send: wait.msg, ticks: 0 };
        }
        wait = null;
        at = now - 1;
      }
      const ticks = Math.max(1, now - at);
      if (!free && !moveOk(x - pos.x, y - pos.y, z - pos.z, ticks, fast) && !excused()) return { ok: false, send: teleport(pos.x, pos.y, pos.z, dim, now), ticks };
      pos.set(x, y, z);
      free = false;
      at = now;
      return { ok: true, send: null, ticks };
    },
  };
}

export type Mover = ReturnType<typeof createMover>;

// Client side: applies each host teleport once, in order, and only in the dimension it was meant for.
// Position only: like Java's relative-rotation teleport, a correction never turns the camera.
export function createTpApplier() {
  let seen = 0;
  return {
    get ack() {
      return seen;
    },
    take(m: { id: number; dim: Dim }, dim: Dim): boolean {
      if (!(m.id > seen)) return false;
      seen = m.id;
      return m.dim === dim;
    },
  };
}
