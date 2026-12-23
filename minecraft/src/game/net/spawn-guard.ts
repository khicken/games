// What a survival guest's client may spawn besides mobs and shots: only what a real use of an item or block makes.
// The host builds the data itself, so a client cannot put contents, loot or sizes into the entity.
import type { Guard } from "./host-guard";

export interface Spawner {
  guard: Pick<Guard, "owns" | "place" | "takeBreak">;
  holds(item: string): boolean; // in the main or off hand, as the client last said
  inventory: unknown; // the host's copy of the save
  tick: number;
}

export interface SpawnClaim {
  type: string;
  x: number;
  y: number;
  z: number;
  data?: Record<string, unknown> | null;
}

const THROWN: Record<string, string> = { snowball: "snowball", egg: "egg", ender_pearl: "ender_pearl", wind_charge: "wind_charge", experience_bottle: "experience_bottle", eye_of_ender: "ender_eye" };
const PLACED = new Set(["armor_stand", "item_frame", "glow_item_frame", "painting", "end_crystal"]);
const MAX_STARS = 7; // vanilla firework recipe

const clamp = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 32) : "");

const loadedCrossbow = (save: unknown) => {
  const slots = (save as { slots?: ({ item?: string; data?: { charged?: boolean; projectile?: string } } | null)[] } | null)?.slots;
  return !!slots?.some((s) => s?.item === "crossbow" && s.data?.charged === true && s.data.projectile === "firework_rocket");
};

// The data to spawn with, or null when nothing the guest did makes this entity.
export function checkSpawn(s: Spawner, c: SpawnClaim): Record<string, unknown> | null {
  const d = c.data ?? {};
  const g = s.guard;
  const type = c.type;
  if (Object.hasOwn(THROWN, type)) {
    const item = THROWN[type];
    return g.place(item) ? { owner: "player", item: { item, count: 1 } } : null;
  }
  if (type === "potion") {
    const item = d.lingering ? "lingering_potion" : "splash_potion";
    const potion = str((d.item as { data?: { potion?: unknown } } | undefined)?.data?.potion) || undefined;
    if (!g.place(`${item}:${potion ?? "water"}`)) return null;
    return { owner: "player", item: { item, count: 1, ...(potion ? { data: { potion } } : {}) }, potion, lingering: d.lingering ? true : undefined };
  }
  if (type === "fishing_bobber") return g.owns("fishing_rod") ? { owner: "player", lure: clamp(d.lure, 0, 3), luck: clamp(d.luck, 0, 4) } : null;
  if (type === "boat" || type === "chest_boat") {
    const wood = str(d.wood);
    const kind = type === "boat" ? "" : "chest_";
    return g.place(`${wood}_${kind}boat`) || g.place(`${wood}_${kind}raft`) ? { wood } : null;
  }
  if (type === "minecart" || type.endsWith("_minecart")) return g.place(type) ? {} : null;
  if (PLACED.has(type)) {
    const cell = [d.x, d.y, d.z];
    if (!cell.every((v, i) => Number.isInteger(v) && Math.abs((v as number) - [c.x, c.y, c.z][i]) <= 1) || !g.place(type)) return null;
    return { face: clamp(d.face, 0, 5), x: d.x, y: d.y, z: d.z };
  }
  if (type === "firework_rocket") {
    // A crossbow rocket left the inventory when it was loaded.
    if (!(d.shotAtAngle && s.holds("crossbow") && loadedCrossbow(s.inventory)) && !g.place("firework_rocket")) return null;
    return {
      ...(Array.isArray(d.explosions) ? { explosions: d.explosions.slice(0, MAX_STARS) } : {}),
      ...(typeof d.flight === "number" ? { flight: clamp(d.flight, 1, 3) } : {}),
      ...(d.shotAtAngle ? { shotAtAngle: true, owner: "player" } : {}),
      ...(d.attached === "player" ? { attached: "player", owner: "player" } : {}),
    };
  }
  // Both of these follow the client removing the block: the lit TNT, the statue an axe woke.
  if (type === "tnt") return g.takeBreak("tnt", c.x, c.y, c.z, s.tick) ? { fuse: 80 } : null;
  if (type === "copper_golem" && g.takeBreak("copper_golem_statue", c.x, c.y, c.z, s.tick)) return { oxidation: 0, waxed: false, persistent: true };
  return g.place(`${type}_spawn_egg`) ? {} : null;
}
