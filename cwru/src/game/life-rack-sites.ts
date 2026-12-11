// Where the racks people can use are, and what stands there. Real spots: OpenStreetMap bicycle_parking (the node's
// tags give the shape), CWRU's Quad rack map and Cleveland's shared mobility hubs; see memory/cwru-bikes.md. The other
// 80 mapped racks are plain props (world-props.ts).

export type RackKind = "bike" | "scooter";
/** hoop = inverted-U stands, grid = the old rail rack, wave = one bent tube. hub = a city hub: blue hoops and a sign. */
export type RackStyle = "hoop" | "grid" | "wave" | "hub";

/** (The order is shared with other players: a slot change is sent as an index into this list.) At most 8 places each. */
export const RACK_SITES: readonly { name: string; x: number; z: number; kind: RackKind; n: number; style: RackStyle }[] = [
  // ---- bikes ----
  { name: "Eldred Hall", x: 9, z: -2, kind: "bike", n: 6, style: "hoop" },
  { name: "Strosacker", x: 47, z: 32, kind: "bike", n: 6, style: "grid" },
  { name: "Tomlinson Hall", x: -1, z: 54, kind: "bike", n: 6, style: "grid" },
  { name: "Olin", x: 56, z: 96, kind: "bike", n: 6, style: "grid" },
  { name: "Kent Hale Smith", x: 101, z: 36, kind: "bike", n: 6, style: "wave" },
  { name: "Crawford Hall", x: 11, z: -82, kind: "bike", n: 6, style: "grid" },
  { name: "Adelbert Hall", x: -6, z: -171, kind: "bike", n: 4, style: "hoop" },
  { name: "KSL", x: -119, z: -340, kind: "bike", n: 8, style: "hoop" },
  { name: "Thwing", x: -5, z: -354, kind: "bike", n: 6, style: "hoop" },
  { name: "Tinkham Veale", x: 8, z: -481, kind: "bike", n: 8, style: "hoop" },
  { name: "Mather Quad", x: 42, z: -578, kind: "bike", n: 6, style: "grid" },
  { name: "PBL", x: -67, z: -710, kind: "bike", n: 8, style: "hoop" },
  { name: "Wade Oval", x: -271, z: -673, kind: "bike", n: 6, style: "hoop" },
  { name: "NRV", x: 179, z: -984, kind: "bike", n: 6, style: "hoop" },
  { name: "Uptown", x: 339, z: -595, kind: "bike", n: 8, style: "hoop" },
  { name: "Little Italy", x: 670, z: -550, kind: "bike", n: 4, style: "hoop" },
  { name: "Veale Center", x: 150, z: 296, kind: "bike", n: 6, style: "hoop" }, // (not mapped)
  { name: "Fribley", x: 482, z: 333, kind: "bike", n: 6, style: "hoop" },
  { name: "SRV", x: 657, z: 360, kind: "bike", n: 8, style: "hoop" },
  // ---- scooters: on campus they stand by the bike racks ----
  { name: "Strosacker", x: 52, z: 30, kind: "scooter", n: 5, style: "hoop" },
  { name: "Tomlinson Hall", x: -6, z: 50, kind: "scooter", n: 5, style: "hoop" },
  { name: "Olin", x: 56, z: 96, kind: "scooter", n: 5, style: "hoop" },
  { name: "Crawford Hall", x: 16, z: -82, kind: "scooter", n: 4, style: "hoop" },
  { name: "KSL", x: -112, z: -345, kind: "scooter", n: 5, style: "hoop" },
  { name: "Thwing", x: -42, z: -356, kind: "scooter", n: 5, style: "hoop" },
  { name: "Tinkham Veale", x: 22, z: -505, kind: "scooter", n: 5, style: "hoop" },
  { name: "PBL", x: -49, z: -689, kind: "scooter", n: 5, style: "hoop" },
  { name: "NRV", x: 162, z: -1044, kind: "scooter", n: 5, style: "hoop" },
  { name: "Uptown", x: 305, z: -595, kind: "scooter", n: 5, style: "hoop" },
  { name: "think[box]", x: 163, z: 373, kind: "scooter", n: 4, style: "hoop" }, // (not mapped)
  { name: "SRV", x: 576, z: 404, kind: "scooter", n: 5, style: "hoop" },
  { name: "Little Italy", x: 639, z: -523, kind: "scooter", n: 4, style: "hoop" },
  // ---- the city's shared mobility hubs on our map (CLE206, 208, 211, 214) ----
  { name: "Hub CLE206", x: 392, z: -695, kind: "scooter", n: 6, style: "hub" },
  { name: "Hub CLE208", x: -283, z: 29, kind: "scooter", n: 6, style: "hub" },
  { name: "Hub CLE211", x: -617, z: -816, kind: "scooter", n: 6, style: "hub" },
  { name: "Hub CLE214", x: 301, z: -1328, kind: "scooter", n: 6, style: "hub" },
];
