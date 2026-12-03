// What other players' avatars need beyond item names: leather dye, armor trim, enchantment glint, and what the
// player is doing with an item (drawing a bow, blocking, gliding). Senders cut it to this; hosts clean it again.
import type { ItemStack } from "../contracts";
import { F, type Extra } from "./protocol";

type Slots = (ItemStack | null | undefined)[];
type Using = { hand: "main" | "off"; kind: string } | null | undefined;

const TRIM_WORD = /^[a-z0-9_:]{1,32}$/;

// Held, off hand, then armor head to feet: the order of Equip.x.
export function gearOf(held: ItemStack | null | undefined, slots: Slots): (Extra | null)[] {
  return [held, slots[40], slots[36], slots[37], slots[38], slots[39]].map(extraOf);
}

function extraOf(s: ItemStack | null | undefined): Extra | null {
  if (!s) return null;
  const x: Extra = {};
  if (typeof s.data?.color === "number") x.c = s.data.color as number;
  if (s.ench && Object.keys(s.ench).length) x.g = 1;
  const t = s.data?.trim as { pattern?: unknown; material?: unknown } | undefined;
  if (t && typeof t.pattern === "string" && typeof t.material === "string") x.t = [t.pattern, t.material];
  return x.c !== undefined || x.g || x.t ? x : null;
}

// A client's claim cut to what the avatar can draw: nothing here changes what the host or anyone else owns.
export function cleanGear(v: unknown): (Extra | null)[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return [0, 1, 2, 3, 4, 5].map((i) => {
    const e = v[i] as Record<string, unknown> | null | undefined;
    if (!e || typeof e !== "object") return null;
    const x: Extra = {};
    if (typeof e.c === "number" && Number.isInteger(e.c) && e.c >= 0 && e.c <= 0xffffff) x.c = e.c;
    if (e.g === 1) x.g = 1;
    const t = e.t;
    if (Array.isArray(t) && typeof t[0] === "string" && typeof t[1] === "string" && TRIM_WORD.test(t[0]) && TRIM_WORD.test(t[1])) x.t = [t[0], t[1]];
    return x.c !== undefined || x.g || x.t ? x : null;
  });
}

// An equipped item as the armor layer and held slot read it.
export function stackOf(name: string | null | undefined, x: Extra | null | undefined): ItemStack | null {
  if (!name) return null;
  const s: ItemStack = { item: name, count: 1 };
  if (x?.c !== undefined) (s.data ??= {}).color = x.c;
  if (x?.t) (s.data ??= {}).trim = { pattern: x.t[0], material: x.t[1] };
  if (x?.g) s.ench = { glint: 1 };
  return s;
}

// Flags for what the player is using: the hand that holds it, and whether it is gliding.
export function useFlags(using: Using, gliding: boolean): number {
  const kind = using?.kind;
  const hold = kind === "bow" || kind === "crossbow" || kind === "trident" || kind === "shield" || kind === "spyglass";
  return (hold ? F.use | (using!.hand === "off" ? F.useOff : 0) : 0) | (gliding ? F.glide : 0);
}

export type UseKind = "bow" | "crossbow" | "trident" | "shield" | "spyglass";

// What the held item in the using hand says the player is doing; null when the flag is not set.
export function useKindOf(f: number, held: string | null | undefined, off: string | null | undefined): { hand: "main" | "off"; kind: UseKind } | null {
  if (!(f & F.use)) return null;
  const hand = f & F.useOff ? "off" : "main";
  const item = hand === "off" ? off : held;
  if (!item) return null;
  const kind = item === "bow" || item === "crossbow" || item === "trident" || item === "spyglass" ? item : item === "shield" ? "shield" : null;
  return kind ? { hand, kind } : null;
}
