import type { MapDef } from "../shared/contracts";

// Placeholder. The map agent replaces it.
const ring = Array.from({ length: 10 }, (_, i) => ({ x: Math.sin((i / 10) * Math.PI * 2) * 2.6, z: Math.cos((i / 10) * Math.PI * 2) * 2.6 }));
export const sf: MapDef = { id: "sf", name: "San Francisco", tagline: "", bounds: { x0: -10, z0: -10, x1: 10, z1: 10 }, zones: [], boxes: [], spawns: ring, bell: { x: 0, z: 0 }, stations: [], hatches: [], troubles: { dim: { name: "", alert: "", panels: [] }, crisis: { name: "", alert: "", panels: [] } } };
