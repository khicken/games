/**
 * Junctions paved as one. OSM draws a big junction as one-way carriageways and slip lanes that part at the nodes, so the
 * ground between them shows as grass where the street is really one sheet of asphalt with painted gores and a few raised
 * islands. Each fill is traced in world metres along the centre lines of the carriageways that bound it (their own
 * ribbons cover the rest), the islands from the fall 2026 county aerial. Drawn by world-paths.ts under the carriageways
 * (1 cm lower, no z-fighting), kerbs inside a fill dropped (curbCutter), a kerb ring and brick pavers on each island.
 */
import type { XZ } from "./contracts";
import { pointInPoly } from "./world-geom";

export interface JunctionFill {
  name: string;
  ring: XZ[];
  /** raised islands: kerbed, brick on top */
  islands: XZ[][];
}

export const JUNCTION_FILLS: JunctionFill[] = [
  {
    // Euclid Avenue at Martin Luther King Jr Boulevard: the gore north of the junction, between the slip lane from
    // Euclid (north-east) to MLK (north-west), MLK and Euclid's south-west-bound carriageway, is asphalt with lane
    // arrows and one brick triangle (aerial: 17 m along its north side, the signal poles on it)
    name: "Euclid / MLK north gore",
    ring: [
      // the slip lane, east to west
      [-212.5, -93.5], [-215.9, -91.3], [-219.3, -89.2], [-222.6, -87.0], [-226.0, -84.9], [-229.3, -82.7], [-232.7, -80.6],
      [-235.3, -80.8], [-238.0, -81.1], [-241.4, -82.0], [-244.7, -83.0], [-248.2, -84.2], [-251.7, -85.3], [-255.2, -86.5],
      [-258.7, -87.7], [-262.2, -88.9], [-265.7, -90.1], [-269.2, -91.3], [-272.6, -92.4], [-276.1, -93.6],
      // MLK north-west of the junction (the slip lane joins it at -276,-94), in to the node
      [-273.3, -91.1], [-270.5, -88.5], [-267.6, -85.9], [-264.8, -83.3], [-261.9, -80.8], [-259.1, -78.2], [-256.2, -75.6], [-253.4, -73.0], [-250.5, -70.5], [-247.7, -67.9], [-245.5, -65.8], [-243.3, -63.7], [-241.1, -61.6], [-238.8, -59.4],
      // Euclid's south-west-bound carriageway, back out to where the slip lane leaves it
      [-236.3, -61.7], [-233.8, -63.9], [-231.3, -66.1], [-228.7, -68.3], [-226.2, -70.5], [-223.7, -73.3], [-221.1, -76.1],
      [-218.6, -78.9], [-216.1, -81.7], [-213.5, -84.5], [-211.0, -87.4], [-208.5, -90.2],
    ],
    islands: [[[-246.5, -80.4], [-229.4, -76.6], [-236.8, -69.0]]],
  },
];

/** Inside a fill and not on one of its islands (grown by m). */
export function inJunctionFill(x: number, z: number, m = 0) {
  for (const J of JUNCTION_FILLS) {
    if (!pointInPoly(x, z, J.ring)) continue;
    if (J.islands.some((r) => pointInPoly(x, z, r) || (m > 0 && nearRing(x, z, r) < m))) return false;
    return true;
  }
  return false;
}

function nearRing(x: number, z: number, r: XZ[]) {
  let d = 1e9;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, az] = r[j], [bx, bz] = r[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return d;
}
