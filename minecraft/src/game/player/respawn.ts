import type { GameCtx } from "../contracts";
import { MAX_Y, MIN_Y } from "../contracts";
import { blockDef } from "../blocks/registry";
import { bedStandSpot } from "../mechanics/interact";

// Vanilla respawn rules, pure over a world, so the LAN host and the single player game share one decision.
export type Spot = [number, number, number];
// bed: a home bed. set: a /spawnpoint. Neither: no personal spawn, so the world spawn applies.
export type Personal = { x: number; y: number; z: number; bed?: boolean; set?: boolean };
export type SpawnWorld = Pick<GameCtx["world"], "getBlock" | "topY" | "ready" | "isWaterlogged">;

export const OBSTRUCTED = "You have no home bed or charged respawn anchor, or it was obstructed";

const HURTS = new Set(["magma_block", "cactus", "fire", "soul_fire", "campfire", "soul_campfire", "sweet_berry_bush", "wither_rose", "powder_snow", "bedrock_void"]);
const isLiquid = (w: SpawnWorld, x: number, y: number, z: number) => {
  const n = blockDef(w.getBlock(x, y, z)).name;
  return n === "water" || n === "lava" || !!w.isWaterlogged?.(x, y, z);
};
const free = (w: SpawnWorld, x: number, y: number, z: number) => !blockDef(w.getBlock(x, y, z)).solid && !isLiquid(w, x, y, z) && !HURTS.has(blockDef(w.getBlock(x, y, z)).name);

// The feet height of a safe spot on this column, or null: a solid full block under two air blocks, no fluid on top, loaded terrain only.
export function columnSpot(w: SpawnWorld, x: number, z: number): number | null {
  if (!w.ready(x, z)) return null;
  let y = w.topY(x, z);
  for (let i = 0; i < 80 && y > MIN_Y + 1; i++, y--) {
    if (isLiquid(w, x, y, z)) return null;
    const def = blockDef(w.getBlock(x, y, z));
    if (!def.solid) continue;
    if (def.shape !== "cube" || def.tags?.includes("leaves") || HURTS.has(def.name)) return null;
    if (y + 3 > MAX_Y || !free(w, x, y + 1, z) || !free(w, x, y + 2, z)) return null;
    return y + 1;
  }
  return null;
}

export interface Choice {
  spot: Spot | null;
  // Chunk the answer needs and is not ready yet.
  wait?: { x: number; z: number };
  // The personal spawn to keep afterwards: null clears it.
  spawn?: Personal | null;
  msg?: string;
}

export interface RespawnOpts {
  radius: number;
  spread: boolean;
  // A /spawnpoint is honoured only where cheats exist.
  allowSet: boolean;
  rand: () => number;
}

// Vanilla ServerPlayer.fudgeSpawnLocation: a random column within spawnRadius, else the nearest safe one.
export function worldSpot(w: SpawnWorld, ws: { x: number; z: number }, o: RespawnOpts): Choice {
  const cx = Math.floor(ws.x), cz = Math.floor(ws.z);
  const r = o.spread ? Math.max(0, Math.floor(o.radius)) : 0;
  let unready = false;
  const tryAt = (x: number, z: number): Spot | null => {
    if (!w.ready(x, z)) {
      unready = true;
      return null;
    }
    const y = columnSpot(w, x, z);
    return y === null ? null : [x + 0.5, y, z + 0.5];
  };
  if (r > 0) {
    for (let i = 0; i < 24; i++) {
      const s = tryAt(cx + Math.floor(o.rand() * (2 * r + 1)) - r, cz + Math.floor(o.rand() * (2 * r + 1)) - r);
      if (s) return { spot: s };
    }
  }
  for (let ring = 0; ring <= 32; ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dz = -ring; dz <= ring; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        const s = tryAt(cx + dx, cz + dz);
        if (s) return { spot: s };
      }
    }
    if (unready && ring >= 2) break;
  }
  return unready ? { spot: null, wait: { x: cx, z: cz } } : { spot: null };
}

// Where a player respawns in the overworld. A bed that is gone or blocked is forgotten and the world spawn takes over.
export function chooseRespawn(ctx: Pick<GameCtx, "world">, sp: Personal | null | undefined, ws: { x: number; z: number }, o: RespawnOpts): Choice {
  const w = ctx.world;
  let out: Pick<Choice, "spawn" | "msg"> = {};
  if (sp?.bed) {
    const bx = Math.floor(sp.x), by = Math.floor(sp.y), bz = Math.floor(sp.z);
    if (!w.ready(bx, bz)) return { spot: null, wait: { x: bx, z: bz } };
    const stand = bedStandSpot(ctx as GameCtx, bx, by, bz);
    if (stand) return { spot: stand };
    out = { spawn: null, msg: OBSTRUCTED };
  } else if (sp?.set && o.allowSet) {
    return { spot: [Math.floor(sp.x) + 0.5, Math.floor(sp.y), Math.floor(sp.z) + 0.5] };
  }
  return { ...worldSpot(w, ws, o), ...out };
}
