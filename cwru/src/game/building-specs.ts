// What each building really is: one row per footprint (OSM id). building-from-spec.ts draws it. Add a row, not a file.
// Anything a row leaves out comes from its `kind`'s preset. Sources and what is still a guess: memory/cwru-buildings-system.md.
import type { Spec } from "./building-from-spec";

export const SPECS: Record<string, Spec> = {
};
