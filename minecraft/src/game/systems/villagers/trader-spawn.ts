import type { GameCtx } from "../../contracts";
import { MIN_Y } from "../../contracts";
import { blockDef } from "../../blocks/registry";

export interface TraderState {
  delay: number; // ticks until the next daily attempt
  chance: number; // percent, 25..75
}

export const newTraderState = (): TraderState => ({ delay: 24000, chance: 25 });

const CHECK = 1200;

type Player = GameCtx["player"];
const players = (ctx: GameCtx): Player[] => (ctx as GameCtx & { playersAll?: () => Player[] }).playersAll?.() ?? [ctx.player];

// Vanilla WanderingTraderSpawner.spawn: one random player, 1 in 10, then a free spot within 48 blocks.
function spawnNear(ctx: GameCtx): boolean {
  const list = players(ctx).filter((p) => !p.dead);
  if (!list.length) return false;
  const p = list[Math.floor(ctx.random() * list.length)];
  if (Math.floor(ctx.random() * 10) !== 0) return false;
  const w = ctx.world;
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(p.body.pos.x + (ctx.random() * 2 - 1) * 48), z = Math.floor(p.body.pos.z + (ctx.random() * 2 - 1) * 48);
    if (!w.isLoaded(x, z)) continue;
    const y = w.topY(x, z);
    if (y <= MIN_Y) continue;
    const ground = blockDef(w.getBlock(x, y, z));
    if (!ground.solid || ground.shape === "fluid") continue;
    if (ctx.entities.spawn("wandering_trader", x + 0.5, y + 1, z + 0.5, { natural: true })) return true;
  }
  return false;
}

// Vanilla: every 24000 ticks roll the chance (25%, +25 per miss up to 75%, back to 25 on success).
export function tickTrader(ctx: GameCtx, st: TraderState): void {
  if (ctx.time.tick % CHECK !== 0) return;
  st.delay -= CHECK;
  if (st.delay > 0) return;
  st.delay = 24000;
  if (ctx.rules.doTraderSpawning === false) return;
  const chance = st.chance;
  st.chance = Math.max(25, Math.min(75, chance + 25));
  if (Math.floor(ctx.random() * 100) <= chance && spawnNear(ctx)) st.chance = 25;
}
