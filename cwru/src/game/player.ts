import * as THREE from "three";
import type { AnimState, AvatarLook, EmoteId, GameEvent, Held, InputState, Player, PlayerState, Surface, Vehicle, World } from "./contracts";
import { settle, wheelStance } from "./life-wheels";
import { createAvatar, stepLength } from "./avatar";
import { SKATE_PUSH } from "./avatar-anim";
import type { AvatarX } from "./avatar";
import { CLIMB_MAX, CLIMB_T, RIDE_WET, SWIM, SWIM_ACC, SWIM_DRAG, SWIM_FAST, SWIM_IN, SWIM_OUT, SWIM_SINK, wadeSlow } from "./player-swim";

// Local player: camera-relative movement with eased acceleration, stamina run, coyote + buffered jump,
// step-up via world.floorAt, wall sliding via world.collide, substeps, knock-back and stun, emote overrides.

export const WALK = 1.8;
export const RUN = 5;
export const CRAWL = 0.8;
const GUARD_SPEED = 1.1;
const ACCEL = 16; // m/s^2 speeding up
const DECEL = 20;
const AIR_ACCEL = 5;
const TURN = 13; // 1/s turn smoothing
const MAX_TURN = 11; // rad/s
const G_UP = 22;
const G_DOWN = 30;
const JUMP_H = 1.1;
const JUMP_V = Math.sqrt(2 * G_UP * JUMP_H);
const COYOTE = 0.15;
const BUFFER = 0.15;
const STEP = 0.45; // step-up height
const RADIUS = 0.3;
const HEIGHT = 1.7;
const CRAWL_HEIGHT = 0.8;
const STAMINA_DRAIN = 1 / 20; // 20 s of running
const STAMINA_REGEN = 1 / 6;
const JAB_T = 0.4;
const THROW_T = 0.55;
const HIT_T = 0.4;
const GETUP_T = 0.55;

// Riding (life-bike.ts owns the meshes, summon, rack and mount rules; the riding physics live here with the collision
// code). One model for all three: speed along the heading, the heading turns toward the stick, lean into turns.
export interface RideSpec {
  readonly cruise: number; // m/s top speed
  readonly sprint: number; // m/s with run held
  readonly acc: number; // m/s^2
  readonly sprintAcc: number;
  readonly brake: number; // m/s^2
  readonly drag: number; // m/s^2 rolling resistance while coasting
  readonly air: number; // per (m/s)^2 air drag
  readonly reverse: number; // m/s walking it backwards
  readonly rMin: number; // m tightest turn radius at speed
  readonly turnLow: number; // rad/s turn rate at walking pace
  readonly turnMax: number;
  readonly step: number; // m: curbs yes, stairs and ledges no
  readonly radius: number;
  readonly crash: number; // m/s head-on into a wall throws you off
  readonly hop: number; // m/s hop / ollie
  readonly leanK: number; // lean per (rad/s * m/s)
  readonly leanMax: number;
}
export const BIKE: RideSpec = {
  cruise: 9, // m/s pedaling (run is 5)
  sprint: 12.5, // m/s with run held
  acc: 4.2, // m/s^2 pedaling
  sprintAcc: 5.5,
  brake: 11, // m/s^2
  drag: 0.28, // m/s^2 rolling resistance while coasting
  air: 0.011, // per (m/s)^2 air drag
  reverse: 1.4, // m/s walking it backwards
  rMin: 4.2, // m tightest turn radius at speed
  turnLow: 1.6, // rad/s turn rate at walking pace
  turnMax: 2.3,
  step: 0.2, // m: curbs yes, stairs and ledges no
  radius: 0.42,
  crash: 7.5, // m/s head-on into a wall throws you off
  hop: 4.2, // m/s bunny hop
  leanK: 0.055,
  leanMax: 0.42,
};
// E-scooter: quick to speed, capped near 7 m/s (faster than running, slower than a bike), tight turns, small wheels
// that bump up kerbs.
export const SCOOTER: RideSpec = {
  cruise: 7, sprint: 7.6, acc: 7.5, sprintAcc: 8, brake: 9, drag: 0.45, air: 0.012, reverse: 1.2,
  rMin: 2.2, turnLow: 2.4, turnMax: 3.3, step: 0.17, radius: 0.36, crash: 6.5, hop: 2.6, leanK: 0.05, leanMax: 0.3,
};
// Skateboard: speed only from push-kicks (acc is the average while pushing), long coasts, carve with lean, ollie.
export const SKATE: RideSpec = {
  cruise: 6.8, sprint: 8, acc: 3.4, sprintAcc: 4, brake: 5, drag: 0.2, air: 0.01, reverse: 1.0,
  rMin: 2.6, turnLow: 2.2, turnMax: 3.0, step: 0.1, radius: 0.34, crash: 5.5, hop: 4.6, leanK: 0.07, leanMax: 0.34,
};
export const RIDE_SPECS: Record<Exclude<Vehicle, "none">, RideSpec> = { bike: BIKE, scooter: SCOOTER, skate: SKATE };

/** On foot: speed factor for a grade (rise / run) along the way you walk. Uphill ~-25% at a 30% grade (capped at
 *  -40%), downhill a touch quicker (+8% at most). */
export function walkSlope(grade: number): number {
  if (grade > 0) return 1 - Math.min(0.4, grade * 0.85);
  return 1 + Math.min(0.08, -grade * 0.3);
}

/** Riding: top pedal / push / motor speed factor uphill (gravity adds the rest, see rideUpdate). */
const RIDE_CLIMB: Record<Exclude<Vehicle, "none">, number> = { bike: 1.5, scooter: 0.9, skate: 2.2 };

const EMOTE_LEN: Partial<Record<AnimState, number>> = { wave: 2.6, cheer: 2.6, clap: 2.8, point: 2.2, laugh: 2.4, flex: 2.6 };

/** Where a driver sits (life-cars.ts writes it every frame): the avatar root, and the car's pitch / yaw / roll. */
export interface Seat {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}
const SEAT_H = 0.28; // seat over the car floor (the avatar's sit pose: thighs on the seat, feet on the floor)

/** createPlayer returns these extras on top of the contracts Player. */
export interface PlayerX extends Player {
  readonly avatar: AvatarX;
  readonly crawling: boolean;
  /** Current anim override (emote / sit / talk), or null. */
  readonly override: AnimState | null;
  /** World position of the feet (same object every call). */
  readonly position: THREE.Vector3;
  /** On a bike, scooter or skateboard: riding physics instead of walking. */
  readonly riding: boolean;
  /** What is ridden ("none" on foot). */
  readonly vehicle: Vehicle;
  /** In the water: on = swimming (player-swim.ts), wade = water depth at the feet (0 dry), level = its surface. */
  readonly swim: { readonly on: boolean; readonly wade: number; readonly level: number; canClimb(): boolean; canDive(): boolean };
  /** Riding: signed forward speed m/s, lean (rad, + = left), true while braking, skateboard push-kicking, ollie pitch. */
  readonly bike: { readonly v: number; readonly lean: number; readonly braking: boolean; readonly crashed: boolean; readonly pushing: boolean; readonly grounded: boolean; readonly airT: number };
  /** In a car's driver seat (life-cars.ts moves the seat; nothing else moves the player). */
  readonly seated: boolean;
  /** Sit in (a seat object kept up to date by its owner) or leave the seat (then teleport to where you get out). */
  seat(s: Seat | null): void;
  /** Get on (at the current spot, facing yaw) or off. Off steps to the left side. */
  ride(on: boolean, yaw?: number, kind?: Exclude<Vehicle, "none">): void;
  setLook(look: AvatarLook): void;
  /** With `y`, the feet go to the floor at or just below y (building interiors) instead of onto the terrain. */
  teleport(x: number, z: number, yaw: number, y?: number): void;
  /** Driven into deep water (life-cars.ts): out at (x, z) on the bank, flying on along yaw into it at about sp m/s. */
  throwIn(x: number, z: number, yaw: number, sp: number): void;
}

/** Seat height of a bench / ledge just behind (x, z) facing yaw, relative to feet y; 0 if none (sit on the ground). */
export function sitHeightAt(world: World, x: number, z: number, y: number, yaw: number): number {
  const bx = x + Math.sin(yaw) * 0.35, bz = z + Math.cos(yaw) * 0.35;
  const top = world.floorAt(bx, bz, y + 0.7, 0.05);
  const h = top - y;
  return h > 0.25 && h < 0.7 ? h : 0;
}

const SURF: Record<string, Surface> = { grass: "grass", path: "path", road: "road", water: "water", snow: "snow", stone: "stone" };

export function createPlayer(scene: THREE.Scene, world: World, look: AvatarLook): PlayerX {
  const avatar = createAvatar(look);
  avatar.root.name = "player";
  scene.add(avatar.root);

  const pos = new THREE.Vector3();
  const before = new THREE.Vector3();
  let vx = 0, vz = 0, vy = 0;
  let yaw = 0, yawGoal = 0;
  let grounded = true, coyote = 0, jumpBuf = 0, airT = 0;
  let stamina = 1, exhausted = false, sinceRun = 10;
  let crawling = false, prevCrawlIn = false;
  let override: AnimState | null = null, overrideT = 0;
  let oneShot: "jab" | "throw" | "hit" | null = null, oneT = 0;
  let stunned = 0;
  let held: Held = "none";
  let stepDist = 0;
  let visOff = 0;
  let pendingShake = 0;
  let anim: AnimState = "idle";
  const events: GameEvent[] = [];
  let riding = false;
  let seatP: Seat | null = null;
  let veh: Vehicle = "none";
  let S: RideSpec = BIKE;
  let bikeV = 0, lean = 0, braking = false, crashed = false;
  let pushing = false, pushT = 0, bumpCd = 0;
  let slope = 0, rideY = NaN; // ridden: pitch with the ground under the two wheels, and the height they are drawn at
  // Just got on: the camera is still swinging round behind the new heading, so a stick pointing "backwards" is the
  // old camera, not a wish to brake and back up.
  let mountT = 0;
  const bikeInfo = {
    get v() { return bikeV; },
    get lean() { return lean; },
    get braking() { return braking; },
    get crashed() { return crashed; },
    get pushing() { return pushing; },
    get grounded() { return grounded; },
    get airT() { return airT; },
  };

  const state: PlayerState = {
    x: 0, y: 0, z: 0, yaw: 0, vy: 0, speed: 0, anim: "idle", grounded: true, held: "none", stamina: 1, stunned: 0,
  };

  // Water: world.heightAt stands everyone 0.3 m under the surface of a pond; the player goes down to the real bottom.
  const WH = { level: NaN, bed: NaN }, WF = { level: NaN, bed: NaN };
  let swimming = false, wade = 0, climbCd = 0, strokeT = 0, plunge = 0, diving = false;
  // Space at a board's end (or a deck edge): deep water 1.2 m ahead, below the feet, nothing to stand on over it: a dive
  const WD = { level: NaN, bed: NaN };
  const diveAhead = () => {
    const x = pos.x - Math.sin(yaw) * 1.2, z = pos.z - Math.cos(yaw) * 1.2;
    return !!world.swimAt && world.swimAt(x, z, pos.y - 3.5, WD) && WD.level < pos.y - 0.25 && WD.level > pos.y - 6 && WD.level - WD.bed > 1.8 && footFloor(x, z, pos.y + 0.2, 0.15) < WD.level;
  };
  const climb = { t: -1, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0 };
  const probe = new THREE.Vector3();
  const footFloor = (x: number, z: number, y: number, r: number) => {
    const f = world.floorAt(x, z, y, r);
    if (!world.swimAt || !world.swimAt(x, z, y, WF)) return f;
    return Math.abs(f - (WF.level - 0.3)) < 0.015 && WF.bed < f ? WF.bed : f; // heightAt's clamp over a lake
  };
  const swimInfo = {
    get on() { return swimming; },
    get wade() { return wade; },
    get level() { return WH.level; },
    /** Would Space haul out here (a low bank or pool edge ahead)? For the hint bar, 10 Hz. */
    canClimb: () => swimming && climbAt(WH.level) > -1e8,
    /** Would Space dive here? For the hint bar, 10 Hz. */
    canDive: () => !swimming && !riding && !seatP && grounded && wade <= 0 && diveAhead(),
  };
  const floorAt = (x: number, z: number, y: number) => footFloor(x, z, y, RADIUS * 0.6);

  const place = (x: number, z: number, y?: number) => {
    const g = y ?? world.heightAt(x, z);
    pos.set(x, g, z);
    pos.y = floorAt(x, z, g + STEP);
  };
  place(0, 0);

  // Terrain grade (rise / run) along the unit direction (dx, dz) at the feet; 0 off the ground or on a
  // building / stair / bench (anything standing above the terrain).
  const gradeAt = (dx: number, dz: number) => {
    if (!grounded) return 0;
    const g = world.heightAt(pos.x, pos.z);
    if (pos.y - g > 0.25) return 0;
    return (world.heightAt(pos.x + dx * 0.9, pos.z + dz * 0.9) - world.heightAt(pos.x - dx * 0.9, pos.z - dz * 0.9)) / 1.8;
  };

  const angDiff = (a: number, b: number) => {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };

  const setOverride = (a: AnimState | null) => {
    override = a;
    overrideT = 0;
    if (a === "sit") avatar.setSitHeight(sitHeightAt(world, pos.x, pos.z, pos.y, yaw));
  };

  const getOff = () => {
    if (!riding) return;
    riding = false;
    veh = "none";
    braking = false;
    pushing = false;
    // step off to the left of the bike
    const lx = -Math.cos(yaw), lz = Math.sin(yaw);
    pos.x += lx * 0.55;
    pos.z += lz * 0.55;
    world.collide(pos, RADIUS, HEIGHT);
    const f = floorAt(pos.x, pos.z, pos.y + STEP);
    if (f > pos.y - 1) pos.y = f;
    vx = -Math.sin(yaw) * bikeV * 0.3;
    vz = -Math.cos(yaw) * bikeV * 0.3;
    bikeV = 0;
    lean = slope = 0;
    yawGoal = yaw;
    avatar.root.rotation.x = avatar.root.rotation.z = 0;
  };

  // Riding: speed along the heading, the heading turns toward the camera-relative stick, lean into turns,
  // coast, brake, hop; curbs yes, stairs and walls no (world collision with a small step-up).
  const rideUpdate = (dt: number, input: InputState, camYaw: number) => {
    crashed = false;
    let mx = input.moveX, my = input.moveY;
    let mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
      mag = 1;
    }
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    const wx = -sy * my + cy * mx, wz = -cy * my - sy * mx;
    let yawRate = 0;
    braking = false;
    const spd = Math.abs(bikeV);
    const skate = veh === "skate";
    let wantPush = false;
    // hills: grade along the heading (+ = uphill). Climbing caps the pedal / push / motor speed, descending lifts it.
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const grade = gradeAt(fx, fz) * Math.sign(bikeV || 1);
    const climb = grade > 0 ? 1 - Math.min(0.65, grade * RIDE_CLIMB[veh === "none" ? "bike" : veh]) : 1 + Math.min(0.3, -grade * 1.5);
    if (mag > 0.1) {
      const wish = Math.atan2(-wx, -wz);
      const d = angDiff(wish, yaw);
      if (Math.abs(d) > 2.3 && mountT > 0) {
        // ignore it until the camera is behind
      } else if (Math.abs(d) > 2.3) {
        // pulling back: brake, then walk it backwards
        if (bikeV > 0.3) {
          braking = true;
          bikeV = Math.max(0, bikeV - S.brake * dt);
        } else bikeV += (-S.reverse * mag - bikeV) * Math.min(1, dt * 3);
      } else {
        const maxRate = Math.min(S.turnMax, Math.max(S.turnLow, spd / S.rMin));
        yawRate = Math.max(-maxRate, Math.min(maxRate, d * 4));
        const top = (input.run ? S.sprint : S.cruise) * mag * climb;
        const push = mag * Math.max(0.35, Math.cos(d));
        if (skate) {
          // skateboard: speed only comes from push-kicks; start one below the top speed, finish each kick
          wantPush = bikeV < top * 0.93 && grounded && Math.cos(d) > 0.2;
          if (bikeV > top) bikeV -= (S.drag + S.air * bikeV * bikeV) * dt;
        } else if (bikeV < top) bikeV = Math.min(top, bikeV + (input.run ? S.sprintAcc : S.acc) * push * dt * (bikeV < 0 ? 3 : 1));
        else bikeV -= (S.drag + S.air * bikeV * bikeV) * dt; // over the top (downhill): coast down to it
      }
    }
    if (skate && (pushing || wantPush)) {
      // one kick = SKATE_PUSH.period s: the foot is on the ground (driving) for the first `contact` share of it
      if (!pushing) {
        pushing = true;
        pushT = 0;
      }
      const u = pushT / SKATE_PUSH.period;
      if (u < SKATE_PUSH.contact && grounded) {
        const k = Math.sin((Math.PI * u) / SKATE_PUSH.contact);
        bikeV += (input.run ? S.sprintAcc : S.acc) * 2.2 * k * dt;
      }
      pushT += dt;
      if (pushT >= SKATE_PUSH.period) {
        pushT -= SKATE_PUSH.period;
        if (!wantPush) pushing = false;
      }
    }
    if (skate || mag <= 0.1) {
      if (bikeV !== 0 && (mag <= 0.1 || !pushing || bikeV < 0)) {
        // coasting
        const dec = (S.drag + S.air * bikeV * bikeV) * dt;
        bikeV = Math.abs(bikeV) <= dec ? 0 : bikeV - Math.sign(bikeV) * dec;
      }
    }
    if (input.guard && bikeV > 0.3) {
      braking = true;
      bikeV = Math.max(0, bikeV - S.brake * dt);
    }
    // hills: gravity along the heading (rolling losses folded into the 0.7). A bike or scooter standing still
    // with no input has a foot down; a skateboard just rolls away downhill.
    const g = gradeAt(fx, fz);
    if (g !== 0 && (skate || mag > 0.1 || Math.abs(bikeV) > 0.6)) {
      bikeV -= 9.8 * Math.max(-0.35, Math.min(0.35, g)) * 0.7 * dt;
      const vmax = S.sprint * 1.35;
      if (bikeV > vmax) bikeV = vmax;
    }
    if (grounded && world.brushAt && Math.abs(bikeV) > 1) bikeV *= 1 - Math.min(0.5, world.brushAt(pos.x, pos.y, pos.z) * 1.5 * dt); // branches and hedges drag
    yaw += yawRate * dt * (bikeV < 0 ? -0.6 : 1);
    if (yaw > Math.PI) yaw -= Math.PI * 2;
    if (yaw < -Math.PI) yaw += Math.PI * 2;
    yawGoal = yaw;
    const leanGoal = Math.max(-S.leanMax, Math.min(S.leanMax, yawRate * Math.max(0, bikeV) * S.leanK));
    lean += (leanGoal - lean) * (1 - Math.exp(-dt * (skate ? 9 : 7)));

    // hop (skateboard: ollie, the board pops up with you)
    if (input.jump && grounded) {
      vy = S.hop;
      grounded = false;
      if (skate) events.push({ t: "ride", kind: "pop", veh, x: pos.x, z: pos.z });
      else events.push({ t: "jump" });
    }
    bumpCd -= dt;
    mountT -= dt;

    // integrate
    vx = -Math.sin(yaw) * bikeV;
    vz = -Math.cos(yaw) * bikeV;
    const travel = Math.max(Math.abs(bikeV), Math.abs(vy)) * dt;
    const n = Math.min(10, Math.max(1, Math.ceil(travel / 0.1)));
    const sdt = dt / n;
    let landed = 0;
    for (let i = 0; i < n; i++) {
      before.copy(pos);
      pos.x += vx * sdt;
      pos.z += vz * sdt;
      // deep water ahead: you go in, the ride stays at the edge
      if (world.swimAt && world.swimAt(pos.x, pos.z, pos.y, WH) && WH.level - footFloor(pos.x, pos.z, pos.y + 0.3, S.radius) > RIDE_WET) {
        pos.copy(before);
        plunge = Math.max(1.5, Math.abs(bikeV));
        break;
      }
      if (grounded) {
        const f = world.floorAt(pos.x, pos.z, pos.y + S.step, S.radius + 0.03);
        if (f > pos.y && f - pos.y <= S.step) {
          if (veh !== "bike" && f - pos.y > 0.09 && bumpCd <= 0 && Math.abs(bikeV) > 1.5) {
            // small wheels: a kerb is a jolt
            bumpCd = 0.35;
            events.push({ t: "ride", kind: "bump", veh, x: pos.x, z: pos.z });
            pendingShake = Math.max(pendingShake, 0.08 + 0.02 * Math.abs(bikeV));
          }
          visOff -= f - pos.y;
          pos.y = f;
        }
      }
      // outdoor stairs: wheels stop at the first step (get off and walk it up); too fast and you go over the bars
      if (world.onStairs) {
        const dl = Math.hypot(vx, vz) || 1, px = pos.x + (vx / dl) * 0.55, pz = pos.z + (vz / dl) * 0.55;
        if (world.onStairs(px, pz) && !world.onStairs(before.x, before.z)) {
          pos.copy(before);
          if (Math.abs(bikeV) > S.crash) {
            crashed = true;
            break;
          }
          if (Math.abs(bikeV) > 1.2 && bumpCd <= 0) {
            bumpCd = 0.35;
            events.push({ t: "ride", kind: "bump", veh, x: pos.x, z: pos.z });
            pendingShake = Math.max(pendingShake, 0.1);
          }
          bikeV = 0;
          vx = vz = 0;
        }
      }
      const py = pos.y;
      if (world.collide(pos, S.radius, HEIGHT)) {
        pos.y = py;
        const nx = pos.x - (before.x + vx * sdt), nz = pos.z - (before.z + vz * sdt);
        const nl = Math.hypot(nx, nz);
        if (nl > 1e-6) {
          const ux = nx / nl, uz = nz / nl;
          const vn = vx * ux + vz * uz;
          if (vn < 0) {
            if (-vn > S.crash) {
              crashed = true;
              break;
            }
            // slide along the wall, losing the speed that went into it, and turn with it
            vx -= ux * vn;
            vz -= uz * vn;
            const sp = Math.hypot(vx, vz);
            bikeV = Math.sign(bikeV) * sp * 0.97;
            if (sp > 0.5 && bikeV > 0) {
              const slide = Math.atan2(-vx, -vz);
              yaw += Math.max(-0.08, Math.min(0.08, angDiff(slide, yaw)));
            }
          }
        }
      }
      vy -= (vy > 0 ? G_UP : G_DOWN) * sdt;
      if (vy < -40) vy = -40;
      pos.y += vy * sdt;
      const f = floorAt(pos.x, pos.z, Math.max(pos.y, py) + 0.02);
      if (pos.y <= f) {
        if (!grounded && vy < -1) landed = Math.max(landed, -vy);
        pos.y = f;
        vy = 0;
        grounded = true;
      } else if (grounded && vy <= 0 && pos.y - f <= 0.35) {
        visOff += pos.y - f;
        pos.y = f;
        vy = 0;
      } else grounded = false;
    }
    if (landed > 0) {
      if (skate) events.push({ t: "ride", kind: "clack", veh, x: pos.x, z: pos.z });
      else events.push({ t: "land", speed: landed * 0.6 });
    }
    if (grounded) {
      coyote = COYOTE;
      airT = 0;
    } else {
      coyote -= dt;
      airT += dt;
    }
    if (crashed) {
      const sp = Math.abs(bikeV);
      const was = veh;
      getOff();
      player.knock(pos.x + fx * 2, pos.z + fz * 2, Math.min(1.4, sp / 8));
      events.push({ t: "bike", kind: "crash", x: pos.x, z: pos.z, veh: was });
    }
    if (plunge > 0 && riding) {
      // off at the edge this frame (life-bike.ts leaves the ride where you were), flying on into the water
      const ex = pos.x, ey = pos.y, ez = pos.z, sp = plunge;
      getOff();
      pos.set(ex, ey, ez);
      vx = fx * Math.min(4, Math.max(2.2, sp * 0.45));
      vz = fz * Math.min(4, Math.max(2.2, sp * 0.45));
      vy = 3.2;
      grounded = false;
    }
    plunge = 0;
    stamina = Math.min(1, stamina + STAMINA_REGEN * dt);
  };

  const startSwim = () => {
    swimming = true;
    crawling = false;
    setOverride(null);
    oneShot = null;
    grounded = false;
    stunned = 0;
    events.push({ t: "splash", x: pos.x, z: pos.z, k: Math.min(1, 0.3 + Math.max(0, -vy) / 7) });
    vy *= diving ? 0.7 : 0.35; // a dive goes deeper before you bob up
    diving = false;
    strokeT = 0;
  };

  // Writes the avatar and the state at the end of a swimming / climbing frame.
  const swimOut = (dt: number, a: AnimState, speed: number) => {
    anim = a;
    visOff *= Math.exp(-dt * 14);
    if (Math.abs(visOff) < 1e-3) visOff = 0;
    avatar.root.position.set(pos.x, pos.y + visOff, pos.z);
    avatar.root.rotation.y = yaw;
    avatar.setAir(0);
    avatar.update(dt, a, speed);
    state.x = pos.x;
    state.y = pos.y;
    state.z = pos.z;
    state.yaw = yaw;
    state.vy = vy;
    state.speed = speed;
    state.anim = a;
    state.grounded = climb.t < 0 && !swimming;
    state.held = held;
    state.stamina = stamina;
    state.stunned = stunned;
  };

  // A low bank or pool edge ahead to haul out onto: its floor height (probe holds the spot), or -1e9.
  const climbAt = (level: number) => {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (const d of [0.5, 0.8]) {
      const ax = pos.x + fx * d, az = pos.z + fz * d;
      const f = footFloor(ax, az, level + CLIMB_MAX, RADIUS * 0.6);
      if (f <= level - 0.4 || f > level + CLIMB_MAX) continue;
      probe.set(ax + fx * 0.15, f + 0.02, az + fz * 0.15);
      if (!world.collide(probe, RADIUS, HEIGHT)) return f;
    }
    return -1e9;
  };
  // Space at a low bank or pool edge ahead: haul out onto it.
  const tryClimb = (level: number) => {
    const f = climbAt(level);
    if (f > -1e8) {
      climb.t = 0;
      climb.x0 = pos.x;
      climb.y0 = pos.y;
      climb.z0 = pos.z;
      climb.x1 = probe.x;
      climb.y1 = f;
      climb.z1 = probe.z;
      vx = vz = vy = 0;
      swimming = false;
      events.push({ t: "splash", x: pos.x, z: pos.z, k: 0.3 });
      return true;
    }
    return false;
  };

  const climbFrame = (dt: number) => {
    climb.t = Math.min(1, climb.t + dt / CLIMB_T);
    const u = climb.t, up = u < 0.6 ? u / 0.6 : 1, fw = u < 0.3 ? 0 : (u - 0.3) / 0.7;
    const sm = (v: number) => v * v * (3 - 2 * v);
    pos.x = climb.x0 + (climb.x1 - climb.x0) * sm(fw);
    pos.z = climb.z0 + (climb.z1 - climb.z0) * sm(fw);
    pos.y = climb.y0 + (climb.y1 - climb.y0) * sm(up) + 0.12 * Math.sin(Math.PI * u);
    if (climb.t >= 1) {
      climb.t = -1;
      pos.y = climb.y1;
      grounded = true;
      climbCd = 0.5;
      vy = 0;
    }
    swimOut(dt, "crouch", 0);
  };

  // In deep water: slow strokes (Shift for crawl), buoyancy at the surface, walls and banks stop you, Space climbs
  // out where the bank is low. No drowning. False = you touched bottom and stand up (walk on this frame).
  const swimUpdate = (dt: number, input: InputState, camYaw: number): boolean => {
    if (!world.swimAt || !world.swimAt(pos.x, pos.z, pos.y, WH) || WH.level - WH.bed < SWIM_OUT) {
      swimming = false;
      const f = floorAt(pos.x, pos.z, pos.y + STEP);
      if (f > pos.y - 1) {
        visOff += pos.y - f;
        pos.y = f;
        vy = 0;
        grounded = true;
      }
      return false;
    }
    const level = WH.level, bed = WH.bed;
    if (stunned > 0) stunned = Math.max(0, stunned - dt);
    if (oneShot) {
      oneT -= dt;
      if (oneT <= 0) oneShot = null;
    }
    let mx = input.moveX, my = input.moveY;
    let mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
      mag = 1;
    }
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    let wx = -sy * my + cy * mx, wz = -cy * my - sy * mx;
    const wl = Math.hypot(wx, wz);
    if (wl > 1e-4) {
      wx /= wl;
      wz /= wl;
    }
    if (exhausted && stamina > 0.3) exhausted = false;
    const fast = input.run && mag > 0.5 && !exhausted;
    const top = mag > 0.05 ? (fast ? SWIM_FAST : SWIM * Math.min(1, mag / 0.85)) : 0;
    const cur = Math.hypot(vx, vz);
    if (fast && cur > 1.4) {
      stamina = Math.max(0, stamina - STAMINA_DRAIN * 0.8 * dt);
      if (stamina <= 0) exhausted = true;
    } else stamina = Math.min(1, stamina + STAMINA_REGEN * dt);
    const tvx = wx * top, tvz = wz * top, dvx = tvx - vx, dvz = tvz - vz, dl = Math.hypot(dvx, dvz);
    if (dl > 1e-5) {
      const a = tvx * vx + tvz * vz >= 0 && top >= cur ? SWIM_ACC : SWIM_DRAG;
      const s = Math.min(dl, a * dt);
      vx += (dvx / dl) * s;
      vz += (dvz / dl) * s;
    }
    if (mag > 0.1 && wl > 1e-4) yawGoal = Math.atan2(-wx, -wz);
    {
      const d = angDiff(yawGoal, yaw);
      yaw += Math.max(-MAX_TURN * 0.35 * dt, Math.min(MAX_TURN * 0.35 * dt, d * (1 - Math.exp(-TURN * 0.45 * dt))));
      if (yaw > Math.PI) yaw -= Math.PI * 2;
      if (yaw < -Math.PI) yaw += Math.PI * 2;
    }
    if (input.jump) jumpBuf = BUFFER;
    else jumpBuf -= dt;
    const goal = level - SWIM_SINK;
    if (jumpBuf > 0 && pos.y > goal - 0.35 && tryClimb(level)) {
      jumpBuf = 0;
      climbFrame(dt);
      return true;
    }
    // buoyancy: a damped spring to the floating height, a slow bob; Space kicks up from under the surface
    vy += ((goal + 0.025 * Math.sin(avatar.phase * 0.5) - pos.y) * 16 - vy * 5.5 + (jumpBuf > 0 && pos.y < goal - 0.12 ? 9 : 0)) * dt;
    pos.y += vy * dt;
    if (pos.y < bed) {
      pos.y = bed;
      if (vy < 0) vy = 0;
    }
    // across: banks higher than the waterline stop you like walls (slide along them), colliders too
    const bank = (x: number, z: number) => footFloor(x, z, level + 0.5, RADIUS * 0.6) > level - 0.4;
    const n = Math.min(4, Math.max(1, Math.ceil((Math.hypot(vx, vz) * dt) / 0.1)));
    const sdt = dt / n;
    for (let i = 0; i < n; i++) {
      before.copy(pos);
      pos.x += vx * sdt;
      pos.z += vz * sdt;
      if (bank(pos.x, pos.z)) {
        if (!bank(pos.x, before.z)) {
          pos.z = before.z;
          vz = 0;
        } else if (!bank(before.x, pos.z)) {
          pos.x = before.x;
          vx = 0;
        } else {
          pos.x = before.x;
          pos.z = before.z;
          vx = vz = 0;
        }
      }
      const py = pos.y;
      if (world.collide(pos, RADIUS, 1.6)) {
        pos.y = py;
        const nx = pos.x - (before.x + vx * sdt), nz = pos.z - (before.z + vz * sdt), nl = Math.hypot(nx, nz);
        if (nl > 1e-6) {
          const ux = nx / nl, uz = nz / nl, vn = vx * ux + vz * uz;
          if (vn < 0) {
            vx -= ux * vn;
            vz -= uz * vn;
          }
        }
      }
    }
    const speed = Math.hypot(vx, vz);
    // a stroke sound per arm (the water footstep), now and then while treading
    strokeT += dt * (speed > 0.25 ? 2 * (0.42 + 0.22 * speed) : 0.6);
    if (strokeT >= 1) {
      strokeT -= 1;
      events.push({ t: "step", x: pos.x, z: pos.z, surface: "water", run: fast });
    }
    grounded = false;
    coyote = 0;
    airT = 0;
    swimOut(dt, stunned > 0.3 ? "hit" : speed > 0.25 ? "swim" : "tread", speed);
    return true;
  };

  const player: PlayerX = {
    state,
    avatar,
    get riding() {
      return riding;
    },
    get vehicle() {
      return veh;
    },
    get seated() {
      return seatP !== null;
    },
    seat(s) {
      if (s) {
        if (riding) getOff();
        swimming = false;
        climb.t = -1;
        wade = 0;
        crawling = false;
        setOverride(null);
        oneShot = null;
        vx = vz = vy = 0;
        avatar.setSitHeight(SEAT_H);
      } else if (seatP) {
        avatar.setSitHeight(0);
        avatar.root.rotation.x = avatar.root.rotation.z = 0;
      }
      seatP = s;
    },
    bike: bikeInfo,
    swim: swimInfo,
    ride(on, yw, kind = "bike") {
      if (on === riding && (!on || kind === veh)) return;
      if (!on) return getOff();
      riding = true;
      swimming = false;
      climb.t = -1;
      veh = kind;
      rideY = NaN;
      S = RIDE_SPECS[kind];
      pushing = false;
      pushT = 0;
      mountT = 0.35;
      crawling = false;
      setOverride(null);
      oneShot = null;
      if (yw !== undefined) yaw = yawGoal = yw;
      bikeV = Math.max(0, (vx * -Math.sin(yaw) + vz * -Math.cos(yaw)) * 0.5);
      lean = 0;
    },
    get crawling() {
      return crawling;
    },
    get override() {
      return override;
    },
    position: pos,
    setLook(l) {
      avatar.setLook(l);
    },
    update(dtIn, input, camYaw) {
      events.length = 0;
      const dt = Math.min(Math.max(dtIn, 0), 1 / 30);
      if (pendingShake > 0) {
        events.push({ t: "shake", amount: pendingShake });
        pendingShake = 0;
      }

      if (seatP) {
        // driving: the car moves; the avatar sits in it
        const s = seatP;
        pos.set(s.x, s.y, s.z);
        yaw = yawGoal = s.yaw;
        anim = "sit";
        grounded = true;
        visOff = 0;
        avatar.root.position.copy(pos);
        avatar.root.rotation.set(s.pitch, s.yaw, s.roll, "YXZ");
        avatar.update(dt, anim, 0);
        state.x = pos.x;
        state.y = pos.y;
        state.z = pos.z;
        state.yaw = yaw;
        state.vy = 0;
        state.speed = 0;
        state.anim = anim;
        state.grounded = true;
        state.held = held;
        state.stamina = stamina;
        state.stunned = 0;
        return events;
      }

      if (riding) {
        prevCrawlIn = input.crawl;
        if (oneShot) {
          oneT -= dt;
          if (oneT <= 0) oneShot = null;
        }
        if (input.primary && (held === "frisbee" || held === "snowball")) {
          oneShot = "throw";
          oneT = THROW_T;
        }
        rideUpdate(dt, input, camYaw);
      }
      if (riding) {
        const speed = Math.abs(bikeV);
        anim = veh === "scooter" ? "scoot" : veh === "skate" ? (pushing ? "push" : "skate") : "ride";
        {
          // both wheels on the ground: kerbs are smoothed, but along a slope the height keeps pace with the speed
          // (plain smoothing lags 15 cm at 7 m/s on a 30 % hill: the wheels sink going up and hang going down)
          const w = grounded && veh !== "none" ? wheelStance(world, veh, pos.x, pos.y, pos.z, yaw) : null;
          const e = 1 - Math.exp(-dt * 14);
          const y = pos.y + (w ? w.dy : 0);
          if (!(Math.abs(y - rideY) < 0.6)) rideY = y;
          else {
            rideY += (w ? bikeV * Math.tan(w.pitch) : vy) * dt;
            rideY += (y - rideY) * e;
          }
          slope += ((w ? w.pitch : 0) - slope) * e;
          if (w && veh !== "none" && Math.abs(y - rideY) < 0.6) {
            const s = settle(veh, rideY - pos.y, slope, w);
            rideY = pos.y + s.dy;
            slope = s.pitch;
          }
          visOff = rideY - pos.y; // (walking on from here eases the rest out)
        }
        avatar.root.position.set(pos.x, rideY, pos.z);
        avatar.root.rotation.set(slope, yaw, lean, "YXZ");
        avatar.update(dt, anim, speed);
        state.x = pos.x;
        state.y = pos.y;
        state.z = pos.z;
        state.yaw = yaw;
        state.vy = vy;
        state.speed = speed;
        state.anim = anim;
        state.grounded = grounded;
        state.held = held;
        state.stamina = stamina;
        state.stunned = stunned;
        return events;
      }
      if (crashed) {
        // just thrown off this frame: finish as a normal (knocked) frame below
        crashed = false;
      }

      // water: wading slows you; past chest depth you swim (player-swim.ts)
      climbCd -= dt;
      if (climb.t >= 0) {
        prevCrawlIn = input.crawl;
        climbFrame(dt);
        return events;
      }
      const wet = !!world.swimAt && world.swimAt(pos.x, pos.z, pos.y, WH);
      wade = wet && pos.y < WH.level ? WH.level - pos.y : 0;
      if (!swimming && wet && WH.level - WH.bed > SWIM_IN && pos.y < WH.level - SWIM_SINK + 0.25 && climbCd <= 0) startSwim();
      if (swimming) {
        prevCrawlIn = input.crawl;
        if (swimUpdate(dt, input, camYaw)) {
          wade = swimming ? WH.level - pos.y : 0;
          return events;
        }
      }

      // crawl toggles on every change of the input's crawl flag
      if (input.crawl !== prevCrawlIn) {
        prevCrawlIn = input.crawl;
        if (stunned <= 0) {
          crawling = !crawling;
          if (crawling) setOverride(null);
        }
      }

      // wish direction, relative to the camera
      let mx = input.moveX, my = input.moveY;
      let mag = Math.hypot(mx, my);
      if (mag > 1) {
        mx /= mag;
        my /= mag;
        mag = 1;
      }
      if (stunned > 0) mx = my = mag = 0;
      const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
      let wx = -sy * my + cy * mx;
      let wz = -cy * my - sy * mx;
      const wl = Math.hypot(wx, wz);
      if (wl > 1e-4) {
        wx /= wl;
        wz /= wl;
      }

      // emotes from the number keys / d-pad; moving or jumping cancels them
      if (input.emote && stunned <= 0 && grounded && !crawling) setOverride(input.emote as EmoteId);
      if (override) {
        overrideT += dt;
        const len = EMOTE_LEN[override];
        if (mag > 0.15 || input.jump || (len !== undefined && overrideT > len)) setOverride(null);
      }
      if (override === "sit") mx = my = mag = 0;

      // one-shots
      if (oneShot) {
        oneT -= dt;
        if (oneT <= 0) oneShot = null;
      }
      if (input.primary && stunned <= 0 && !crawling) {
        setOverride(null);
        if (held === "frisbee" || held === "snowball") {
          oneShot = "throw";
          oneT = THROW_T;
          if (mag < 0.1) yawGoal = camYaw;
          events.push({ t: "whoosh", x: pos.x, y: pos.y + 1.6, z: pos.z });
        } else if (oneShot !== "jab" || oneT < JAB_T - 0.22) {
          if (oneShot === "jab") avatar.trigger();
          oneShot = "jab";
          oneT = JAB_T;
          if (mag < 0.1) yawGoal = camYaw;
          events.push({ t: "primary" }, { t: "whoosh", x: pos.x, y: pos.y + 1.3, z: pos.z });
        }
      }

      // speed + stamina
      const guarding = input.guard && stunned <= 0 && !crawling && grounded;
      const wantRun = input.run && mag > 0.5 && !crawling && !guarding;
      if (exhausted && stamina > 0.3) exhausted = false;
      const running = wantRun && !exhausted;
      let top = crawling ? CRAWL : guarding ? GUARD_SPEED : running ? RUN : WALK;
      if (!running && !crawling && !guarding) top = WALK * Math.min(1, mag / 0.85);
      if (oneShot && grounded) top *= 0.85; // a punch or throw on the move costs a little speed, the legs keep going
      if (mag > 0.05 && wl > 1e-4) top *= walkSlope(gradeAt(wx, wz));
      if (grounded && world.brushAt) top *= 1 - world.brushAt(pos.x, pos.y, pos.z) * (running ? 0.22 : 0.12); // branches and hedges drag a little
      top *= wadeSlow(wade);
      const curSpeed = Math.hypot(vx, vz);
      if (running && curSpeed > 2.5) {
        stamina = Math.max(0, stamina - STAMINA_DRAIN * dt);
        sinceRun = 0;
        if (stamina <= 0) exhausted = true;
      } else {
        sinceRun += dt;
        if (sinceRun > 0.6) stamina = Math.min(1, stamina + STAMINA_REGEN * dt * (curSpeed < 0.2 ? 1.5 : 1));
      }

      // horizontal velocity: eased toward the wish
      const tvx = wx * top * (mag > 0.05 ? 1 : 0), tvz = wz * top * (mag > 0.05 ? 1 : 0);
      const dvx = tvx - vx, dvz = tvz - vz;
      const dl = Math.hypot(dvx, dvz);
      if (dl > 1e-5) {
        const speeding = tvx * vx + tvz * vz >= 0 && Math.hypot(tvx, tvz) >= curSpeed;
        const a = stunned > 0 ? 6 : !grounded ? (diving ? 0.6 : AIR_ACCEL) : speeding ? ACCEL : DECEL;
        const stepv = Math.min(dl, a * dt);
        vx += (dvx / dl) * stepv;
        vz += (dvz / dl) * stepv;
      }

      // facing
      if (stunned <= 0) {
        if (guarding) yawGoal = camYaw;
        else if (mag > 0.1 && wl > 1e-4) yawGoal = Math.atan2(-wx, -wz);
        const d = angDiff(yawGoal, yaw);
        const turn = Math.max(-MAX_TURN * dt, Math.min(MAX_TURN * dt, d * (1 - Math.exp(-TURN * dt))));
        yaw += turn;
        if (yaw > Math.PI) yaw -= Math.PI * 2;
        if (yaw < -Math.PI) yaw += Math.PI * 2;
      }

      // jump: buffered press + coyote time
      if (input.jump) jumpBuf = BUFFER;
      else jumpBuf -= dt;
      if (jumpBuf > 0 && coyote > 0 && stunned <= 0 && override !== "sit") {
        diving = wade <= 0 && diveAhead();
        vy = JUMP_V * (diving ? 1.08 : wade > 0.3 ? 0.8 : 1);
        if (diving) {
          const s = Math.max(Math.hypot(vx, vz), 2.6);
          vx = -Math.sin(yaw) * s;
          vz = -Math.cos(yaw) * s;
        }
        grounded = false;
        coyote = 0;
        jumpBuf = 0;
        crawling = false;
        setOverride(null);
        events.push({ t: "jump" });
      }

      // integrate with substeps
      const h = crawling ? CRAWL_HEIGHT : HEIGHT;
      const travel = Math.max(Math.hypot(vx, vz), Math.abs(vy)) * dt;
      const n = Math.min(8, Math.max(1, Math.ceil(travel / 0.1)));
      const sdt = dt / n;
      let landed = 0;
      for (let i = 0; i < n; i++) {
        before.copy(pos);
        pos.x += vx * sdt;
        pos.z += vz * sdt;
        // step up onto low things before resolving walls
        if (grounded) {
          const f = footFloor(pos.x, pos.z, pos.y + STEP, RADIUS + 0.03); // probe at the capsule edge: walls stop us at RADIUS
          if (f > pos.y && f - pos.y <= STEP) {
            visOff -= f - pos.y;
            pos.y = f;
          }
        } else if (vy < 2.5) {
          // forgiving ledge catch: near the top of a jump, hop onto edges up to 0.4 m above the feet
          const f = footFloor(pos.x, pos.z, pos.y + 0.4, RADIUS + 0.03);
          if (f > pos.y && f - pos.y <= 0.4) {
            visOff -= f - pos.y;
            pos.y = f;
            vy = 0;
            grounded = true;
            landed = Math.max(landed, 2);
          }
        }
        const py = pos.y;
        if (world.collide(pos, RADIUS, h)) {
          pos.y = py;
          const nx = pos.x - (before.x + vx * sdt), nz = pos.z - (before.z + vz * sdt);
          const nl = Math.hypot(nx, nz);
          if (nl > 1e-6) {
            const ux = nx / nl, uz = nz / nl;
            const vn = vx * ux + vz * uz;
            if (vn < 0) {
              vx -= ux * vn;
              vz -= uz * vn;
            }
          }
        }
        // vertical
        vy -= (vy > 0 ? G_UP : G_DOWN) * sdt;
        if (vy < -40) vy = -40;
        pos.y += vy * sdt;
        const f = floorAt(pos.x, pos.z, Math.max(pos.y, py) + 0.02);
        if (pos.y <= f) {
          if (!grounded && vy < -1) landed = Math.max(landed, -vy);
          pos.y = f;
          vy = 0;
          grounded = true;
        } else if (grounded && vy <= 0 && pos.y - f <= STEP * 0.75) {
          // walking down a step: stay glued
          visOff += pos.y - f;
          pos.y = f;
          vy = 0;
        } else grounded = false;
      }
      if (landed > 0) {
        events.push({ t: "land", speed: landed });
        if (landed > 9) pendingShake = Math.min(0.6, (landed - 9) * 0.06);
      }
      if (grounded) {
        coyote = COYOTE;
        diving = false;
        airT = 0;
      } else {
        coyote -= dt;
        airT += dt;
      }

      // stun / knock
      if (stunned > 0) {
        stunned = Math.max(0, stunned - dt);
      }

      // anim
      const speed = Math.hypot(vx, vz);
      if (stunned > GETUP_T) anim = "knocked";
      else if (stunned > 0) anim = "crouch";
      else if (oneShot) anim = oneShot;
      else if (!grounded && diving) anim = "dive";
      else if (!grounded && (vy > 0.5 || airT > 0.18)) anim = vy > 0 ? "jump" : "fall";
      else if (crawling) anim = "crawl";
      else if (guarding) anim = "guard";
      else if (override) anim = override;
      else anim = speed > 3.2 ? "run" : speed > 0.15 ? "walk" : "idle";

      // footsteps
      if (grounded && speed > 0.3 && stunned <= 0) {
        stepDist += speed * dt;
        const sl = crawling ? 0.28 : stepLength(speed);
        if (stepDist >= sl) {
          stepDist -= sl;
          const g = world.heightAt(pos.x, pos.z);
          const surf: Surface = wade > 0.04 ? "water" : pos.y > g + 0.15 ? "stone" : SURF[world.surfaceAt(pos.x, pos.z)] ?? "path";
          events.push({ t: "step", x: pos.x, z: pos.z, surface: surf, run: speed > 3.2 });
        }
      } else stepDist = Math.min(stepDist, 0.3);

      // visuals
      visOff *= Math.exp(-dt * 14);
      if (Math.abs(visOff) < 1e-3) visOff = 0;
      avatar.root.position.set(pos.x, pos.y + visOff, pos.z);
      avatar.root.rotation.y = yaw;
      avatar.setAir(grounded || stunned > 0 ? 0 : vy > 0 ? 1 : 2);
      avatar.update(dt, anim, crawling ? speed : speed);

      state.x = pos.x;
      state.y = pos.y;
      state.z = pos.z;
      state.yaw = yaw;
      state.vy = vy;
      state.speed = speed;
      state.anim = anim;
      state.grounded = grounded;
      state.held = held;
      state.stamina = stamina;
      state.stunned = stunned;
      return events;
    },
    setHeld(hh) {
      held = hh;
      state.held = hh;
      avatar.setHeld(hh);
    },
    setAnimOverride(a) {
      setOverride(a);
      if (a) crawling = false;
    },
    knock(fromX, fromZ, power) {
      if (riding) {
        getOff(); // knocked off the bike
        power = Math.max(power, 0.7);
      }
      let dx = pos.x - fromX, dz = pos.z - fromZ;
      const d = Math.hypot(dx, dz);
      if (d < 1e-4) {
        dx = Math.sin(yaw);
        dz = Math.cos(yaw);
      } else {
        dx /= d;
        dz /= d;
      }
      if (swimming || climb.t >= 0) {
        // in the water a hit only shoves you
        vx = dx * 2;
        vz = dz * 2;
        pendingShake = Math.max(pendingShake, 0.12);
        return;
      }
      let p = Math.max(0, power);
      // guarding while facing the hit soaks most of it
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const facing = -(fx * dx + fz * dz);
      if (state.anim === "guard" && facing > 0.3) p *= 0.3;
      setOverride(null);
      crawling = false;
      yaw = yawGoal = Math.atan2(dx, dz); // face the attacker, fall away from them
      const push = 2.5 + 4 * p;
      vx = dx * push;
      vz = dz * push;
      if (p >= 0.6) {
        stunned = Math.max(stunned, 1.3 + 0.5 * Math.min(p, 2));
        vy = Math.max(vy, 2.5 + 1.5 * Math.min(p, 2));
        grounded = false;
        oneShot = null;
        pendingShake = Math.max(pendingShake, 0.35 + 0.2 * Math.min(p, 2));
      } else {
        oneShot = "hit";
        oneT = HIT_T;
        vx *= 0.6;
        vz *= 0.6;
        pendingShake = Math.max(pendingShake, 0.15 + 0.3 * p);
      }
    },
    throwIn(x, z, yw, sp) {
      player.teleport(x, z, yw);
      const k = Math.min(4, Math.max(2.2, sp * 0.45));
      vx = -Math.sin(yw) * k;
      vz = -Math.cos(yw) * k;
      vy = 3.2;
      grounded = false;
    },
    teleport(x, z, yw, y) {
      if (y !== undefined && riding) getOff();
      swimming = false;
      climb.t = -1;
      wade = 0;
      if (seatP) player.seat(null); // (the car notices: life-cars.ts parks it)
      place(x, z, y);
      vx = vz = vy = 0;
      bikeV = 0;
      lean = 0;
      yaw = yawGoal = yw;
      grounded = true;
      stunned = 0;
      oneShot = null;
      setOverride(null);
      visOff = 0;
      avatar.root.position.copy(pos);
      avatar.root.rotation.y = yaw;
      state.x = pos.x;
      state.y = pos.y;
      state.z = pos.z;
      state.yaw = yaw;
    },
    dispose() {
      avatar.dispose();
    },
  };
  return player;
}
