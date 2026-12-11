// Which buildings have their own interior. Everything else gets a themed room (interiors-build.ts).
import type { Building } from "../contracts";
import type { Builder } from "./kit";
import { AMASA, COVENANT, HARKNESS, ROCKEFELLER, SCHMITT, SEVERANCE, STROSACKER } from "./halls";
import { KSL } from "./ksl";
import { PBL, THWING, TINK } from "./union";

export interface Plan {
  rect: { x0: number; x1: number; d: number };
  H: number;
  title?: string;
  sub?: string;
  build(b: Builder, name: string, bd: Building): void;
}

const BY_LANDMARK: Record<string, Plan> = { ksl: KSL, tink: TINK, thwing: THWING, pbl: PBL, severance: SEVERANCE, strosacker: STROSACKER, amasa: AMASA };
const BY_ID: Record<string, Plan> = {};
const BY_NAME: [RegExp, Plan][] = [
  [/^rockefeller/i, ROCKEFELLER],
  [/^harkness chapel/i, HARKNESS],
  [/church of the covenant/i, COVENANT],
  [/schmitt|^millis science/i, SCHMITT],
];

export function planFor(b: Building): Plan | null {
  if (b.landmark && BY_LANDMARK[b.landmark]) return BY_LANDMARK[b.landmark];
  if (BY_ID[b.id]) return BY_ID[b.id];
  const n = b.name;
  if (n) for (const [re, p] of BY_NAME) if (re.test(n)) return p;
  return null;
}
