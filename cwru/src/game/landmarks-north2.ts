// Hand-built halls north of Euclid Avenue, keyed by OSM id (buildings.ts draws these in place of the generic
// extrusion). Sources and what is guessed: memory/cwru-buildings-north.md.
import type { Building, XZ } from "./contracts";
import type { Kit } from "./buildings-kit";
import { covenant, thwing } from "./north2-euclid";
import { tinkham } from "./north2-tink";

export const NORTH2: Record<string, ((k: Kit, b: Building) => void) | undefined> = {
  w108358309: thwing,
  w409566395: covenant,
  r13244243: tinkham,
};
export type { XZ };
