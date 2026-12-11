// What each real building is: one row per footprint id. The rows are grouped by neighbourhood; a row here wins over the
// generic box, and a hand-built landmark wins over a row. How to add one: memory/cwru-buildings-system.md.
import type { Spec } from "./building-from-spec";
import { CAMPUS_SPECS } from "./building-specs-campus";
import { UPTOWN_SPECS } from "./building-specs-uptown";
import { TOWN_SPECS } from "./building-specs-town";

export const SPECS: Record<string, Spec> = { ...CAMPUS_SPECS, ...UPTOWN_SPECS, ...TOWN_SPECS };
