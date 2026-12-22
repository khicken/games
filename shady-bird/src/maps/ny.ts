import type { Hatch, MapDef, Station } from "../shared/contracts";
import { SOLIDS } from "./ny-layout";

const bell = { x: -3.7, z: 1 };
const st = (id: string, kind: Station["kind"], label: string, zone: string, x: number, z: number, prop?: string): Station => ({ id, kind, label, zone, x, z, prop });
const trio = (g: string, pts: [number, number][]): Hatch[] =>
  pts.map(([x, z], i) => ({ id: `${g}${i}`, x, z, links: pts.map((_, j) => `${g}${j}`).filter((l) => l !== `${g}${i}`) }));

export const ny: MapDef = {
  id: "ny",
  name: "New York",
  tagline: "Wet streets, loud signs, one cat",
  bounds: { x0: -32, z0: -23, x1: 32, z1: 23 },
  zones: [
    { id: "theater", name: "Theater Square", x0: -32, z0: -23, x1: -14, z1: -10, indoor: false },
    { id: "library", name: "Library Steps", x0: -14, z0: -23, x1: 6, z1: -10, indoor: false },
    { id: "deli", name: "Pickle Deli", x0: 6, z0: -23, x1: 16, z1: -12.4, indoor: true },
    { id: "bridge", name: "Big Bridge", x0: 16, z0: -23, x1: 32, z1: -10, indoor: false },
    { id: "subway", name: "Subway", x0: -32, z0: -7, x1: -16, z1: 8, indoor: true },
    { id: "station", name: "Grand Station", x0: -12.4, z0: -9, x1: 5, z1: 8, indoor: true },
    { id: "wedge", name: "Wedge Corner", x0: 5, z0: -10, x1: 20.5, z1: 12.5, indoor: false },
    { id: "park", name: "Pocket Park", x0: 20.5, z0: -7, x1: 32, z1: 8, indoor: false },
    { id: "stoops", name: "Stoop Street", x0: -32, z0: 8, x1: -9, z1: 23, indoor: false },
    { id: "bodega", name: "Corner Bodega", x0: -9, z0: 11.5, x1: 3, z1: 19.5, indoor: true },
    { id: "suds", name: "Laundromat", x0: 6.5, z0: 12.5, x1: 17.5, z1: 20, indoor: true },
    { id: "roof", name: "Water Tower Roof", x0: 20.5, z0: 8, x1: 32, z1: 23, indoor: false },
  ],
  boxes: SOLIDS.map(({ x0, z0, x1, z1, h }) => ({ x0, z0, x1, z1, h })),
  spawns: Array.from({ length: 10 }, (_, i) => ({ x: bell.x + Math.sin((i / 10) * Math.PI * 2) * 2.6, z: bell.z + Math.cos((i / 10) * Math.PI * 2) * 2.6 })),
  bell,
  stations: [
    st("sign", "marquee", "Fix the show sign", "theater", -23.6, -20.3, "SHOW"),
    st("pretzel", "crumbs", "Sort the pretzel bits", "theater", -19, -17.1),
    st("lion", "photo", "Photograph the lion", "library", 3.25, -13.6, "lion"),
    st("books", "scale", "Balance the late books", "library", -3.5, -14.4, "books"),
    st("coffee", "coffee", "Pour the bad coffee", "deli", 12.4, -18.9),
    st("bagel", "crumbs", "Sort the bagel crumbs", "deli", 8.7, -15),
    st("tower", "photo", "Photograph the big bridge", "bridge", 22.2, -18.6, "bridge"),
    st("strap", "grip", "Stop the train needle", "subway", -30.4, 6.6),
    st("drip", "pipes", "Reroute the tunnel drip", "subway", -17.2, -5.8),
    st("late", "clock", "Fix the late clock", "station", -1.6, -6.3),
    st("lost", "post", "Sort the lost mail", "station", -9.1, 5.6),
    st("tiny", "clock", "Set the corner clock", "wedge", 13, 6.8),
    st("kite", "kite", "Untangle the stuck kite", "park", 30.7, 2.8),
    st("stoopmail", "post", "Deliver the stoop mail", "stoops", -16.1, 18.4),
    st("cup", "coffee", "Fill the cat's coffee", "bodega", -6, 17.2),
    st("open", "marquee", "Fix the OPEN sign", "bodega", 1.9, 18.2, "OPEN"),
    st("spin", "grip", "Stop the spin cycle", "suds", 14.8, 14.3),
    st("socks", "scale", "Weigh the wet socks", "suds", 10.9, 17.8, "socks"),
    st("lines", "kite", "Untangle the washing line", "roof", 22.3, 21.4),
    st("tank", "pipes", "Fix the water tank", "roof", 30.8, 13.7),
  ],
  hatches: [
    ...trio("west", [[-29.4, -19.8], [-27.2, 6.4], [-30.8, 9.4]]),
    ...trio("mid", [[-13, -18.8], [3.8, 6.6], [8, 14.2]]),
    ...trio("east", [[14.7, -21.4], [31, -4], [30.8, 21.6]]),
  ],
  troubles: {
    dim: { name: "Blackout", alert: "Lights are out. Fix the fuse box.", panels: [{ id: "fuse", label: "Fix the fuse box", x: -21.4, z: 11.8 }] },
    crisis: {
      name: "Steam main leak",
      alert: "Steam leak. Close both valves.",
      panels: [
        { id: "valveW", label: "Close the west valve", x: -29.8, z: -16 },
        { id: "valveE", label: "Close the east valve", x: 25.8, z: 11.7 },
      ],
    },
  },
};
