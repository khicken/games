// Host side of a client riding a vehicle. Entities tick on the host, so the client sends its steering and the host
// feeds it to the vehicle's own rider code. The client's moves are ignored while it sits in the seat, so no
// position check can snap it back. The host relays the vehicle's position to everyone like any other entity.
import type { Entity, GameCtx } from "../contracts";
import { mobDef } from "../entities/registry";
import { playerSeat, type RideInput } from "../entities/riding";
import { num } from "./protocol";

const unit = (v: unknown) => Math.max(-1, Math.min(1, num(v, -1, 1) ?? 0));

export function rideInput(m: Record<string, unknown>): RideInput {
  return {
    forward: unit(m.forward),
    strafe: unit(m.strafe),
    jump: m.jump === true,
    sneak: false,
    sprint: m.sprint === true,
    yaw: num(m.yaw, -1e4, 1e4) ?? 0,
    pitch: num(m.pitch, -2, 2) ?? 0,
    jumpCharge: Math.max(0, Math.min(1, num(m.jumpCharge, 0, 1) ?? 0)),
  };
}

export function createRide() {
  let id: number | null = null;
  let pulse = 0; // a jump release not yet seen by a host tick
  return {
    get id() {
      return id;
    },
    board(v: Entity, who: number, hostRides: number | null | undefined): boolean {
      if (id !== null || v.dead || v.data._remove || hostRides === v.id) return false;
      if (v.data._netRider !== undefined && v.data._netRider !== who) return false;
      v.data._netRider = who;
      v.data._ctl = undefined;
      v.data._eject = undefined;
      id = v.id;
      return true;
    },
    // The jump release is a one-tick pulse on the client. Two steers can land between host ticks, so keep it until a tick has used it.
    steer(v: Entity, input: RideInput) {
      pulse = Math.max(pulse, input.jumpCharge);
      input.jumpCharge = pulse;
      v.data._ctl = input;
    },
    // After the vehicle ticked: the pulse is spent.
    spend(v: Entity) {
      pulse = 0;
      const c = v.data._ctl as RideInput | undefined;
      if (c) c.jumpCharge = 0;
    },
    // Vehicle gone, killed or throwing its rider off (rearing horse, sunk boat, activator rail).
    lost(v: Entity | undefined) {
      return !v || v.dead || v.data._remove === true || v.data._eject === true;
    },
    leave(v: Entity | undefined) {
      id = null;
      pulse = 0;
      if (!v) return;
      v.data._netRider = undefined;
      v.data._ctl = undefined;
      v.data._eject = undefined;
    },
    seat(ctx: GameCtx, v: Entity, out: { set(x: number, y: number, z: number): unknown }) {
      const [h, fwd] = playerSeat(ctx, v, mobDef(v.type)?.seat ?? 0);
      out.set(v.body.pos.x - Math.sin(v.yaw) * fwd, v.body.pos.y + h, v.body.pos.z - Math.cos(v.yaw) * fwd);
    },
  };
}

export type Ride = ReturnType<typeof createRide>;
