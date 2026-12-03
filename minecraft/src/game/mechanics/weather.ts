import type { GameCtx } from "../contracts";
import { AIR, MIN_Y, MAX_Y, SET_NOTIFY, idOf, metaOf, stateOf } from "../contracts";
import { warmEnoughToRain } from "../entities/light";
import { fluidState } from "../blocks/waterlog";
import { canSurviveAt } from "./support";
import { idn } from "./util";

const WATER = idn("water");
const SNOW = idn("snow");
const ICE = idn("ice");

const isWaterAt = (ctx: GameCtx, x: number, y: number, z: number) => idOf(fluidState(ctx.world, x, y, z)) === WATER;

function shouldFreeze(ctx: GameCtx, x: number, y: number, z: number): boolean {
  const w = ctx.world;
  if (warmEnoughToRain(w.getBiome(x, z).temperature, y) || y < MIN_Y || y >= MAX_Y) return false;
  if (w.getBlockLight(x, y, z) >= 10) return false;
  if (idOf(w.getBlock(x, y, z)) !== WATER) return false;
  return !(isWaterAt(ctx, x - 1, y, z) && isWaterAt(ctx, x + 1, y, z) && isWaterAt(ctx, x, y, z - 1) && isWaterAt(ctx, x, y, z + 1));
}

function shouldSnow(ctx: GameCtx, x: number, y: number, z: number): boolean {
  const w = ctx.world;
  if (warmEnoughToRain(w.getBiome(x, z).temperature, y) || y < MIN_Y || y >= MAX_Y) return false;
  if (w.getBlockLight(x, y, z) >= 10) return false;
  const s = w.getBlock(x, y, z);
  if (s !== AIR && idOf(s) !== SNOW) return false;
  return canSurviveAt(ctx, x, y, z, stateOf(SNOW, 0));
}

export function tickIceAndSnow(ctx: GameCtx, x: number, z: number) {
  const w = ctx.world;
  if (w.dim !== "overworld" || SNOW < 0 || ICE < 0) return;
  const top = w.topY(x, z);
  if (top < MIN_Y) return;
  const topState = w.getBlock(x, top, z);
  // Vanilla's heightmap ignores snow layers, so a layer at the top is the spot itself and the block under it is the ground.
  const onLayer = idOf(topState) === SNOW;
  const y = onLayer ? top : top + 1;
  const below = y - 1;

  if (shouldFreeze(ctx, x, below, z)) w.setBlock(x, below, z, stateOf(ICE, 0), SET_NOTIFY);

  if (ctx.time.rain < 0.2) return;
  const max = Math.min(ctx.rules?.snowAccumulationHeight ?? 1, 8);
  if (max <= 0 || !shouldSnow(ctx, x, y, z)) return;
  const s = w.getBlock(x, y, z);
  if (idOf(s) === SNOW) {
    if (metaOf(s) + 1 < max) w.setBlock(x, y, z, stateOf(SNOW, metaOf(s) + 1), SET_NOTIFY);
  } else {
    w.setBlock(x, y, z, stateOf(SNOW, 0), SET_NOTIFY);
  }
}
