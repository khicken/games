import type { Box } from "../shared/contracts";

// One list of solid things. ny.ts turns it into collision boxes and ny-scene.ts draws the same entries,
// so a box can not exist without a drawing, or a drawing without a box.
export type Solid = Box & { kind: string; v: string };
const out: Solid[] = [];
const s = (kind: string, x0: number, z0: number, x1: number, z1: number, h: number, v = "") => out.push({ kind, x0, z0, x1, z1, h, v });

export const WEDGE = { x: 13, z0: -6, z1: 6, half0: 4.6, half1: 0.7 };

// ---- Theater Square (north-west)
s("showfront", -32, -23, -16, -21, 6);
s("showside", -32, -21, -30.4, -11.4, 5);
s("stagehouse", -16, -23, -14, -15.4, 5);
s("bleacher", -25.8, -17.4, -21.4, -14.6, 1.4);
s("boothback", -25.8, -18, -21.4, -17.4, 2.2);
s("taxi", -29, -12.9, -25.2, -11.1, 1.3, "x");
s("newsstand", -18.8, -13.4, -16, -11.8, 2.2);
s("cart", -20, -18.9, -18, -17.7, 1.3, "pretzel");

// ---- Library Steps (north)
s("library", -14, -23, 6, -20.5, 6);
s("steps", -9.5, -20.5, 1.5, -17.2, 1);
s("lion", -12, -16.8, -10.5, -14.3, 1.9);
s("lion", 2.5, -16.8, 4, -14.3, 1.9);
s("readtable", -7.6, -15, -4.6, -13.8, 0.9);
s("readtable", -2.4, -15, 0.6, -13.8, 0.9);
s("bookcase", -9.4, -13.4, -8.8, -11.6, 1.8);

// ---- Pickle Deli (north)
s("wall", 6, -23, 16, -22.4, 3.4, "deliback");
s("wall", 6, -22.4, 6.4, -19.6, 2.6, "deli");
s("wall", 6, -17.4, 6.4, -12.4, 2.6, "deli");
s("wall", 6.4, -12.8, 9, -12.4, 2.6, "deli");
s("wall", 11.2, -12.8, 16, -12.4, 2.6, "deli");
s("wall", 15.6, -22.4, 16, -17.8, 2.6, "deli");
s("wall", 15.6, -15.4, 16, -12.8, 2.6, "deli");
s("delicounter", 8.2, -20.6, 13.8, -19.5, 1.2);
s("delibooth", 12.6, -15, 15.4, -13, 1.1);
s("delitable", 8, -17, 9.4, -15.6, 0.9);
s("barrel", 6.6, -13.8, 7.4, -13, 1.1);
s("barrel", 6.6, -14.7, 7.4, -13.9, 1.1);

// ---- Big Bridge (north-east)
s("tower", 19.5, -23, 30.5, -20.8, 6);
s("river", 30.5, -23, 32, -10, 0.9, "e");
s("river", 16, -23, 19.5, -17.8, 0.9, "nw");
s("river", 16, -15.4, 19.5, -12.4, 0.9, "sw");
s("van", 23.4, -17.4, 25.3, -13.4, 2.2);
s("taxi", 27.4, -14.6, 29.2, -10.8, 1.3, "z");
s("bench", 20.2, -13.4, 20.9, -11.4, 0.9, "e");
s("crates", 28.6, -20.6, 30.2, -19, 1.4);

// ---- Subway (west)
s("wall", -32, -7, -21.2, -6.6, 2.6, "subway");
s("wall", -18.8, -7, -16, -6.6, 2.6, "subway");
s("wall", -16.4, -6.6, -16, 0.8, 2.6, "subway");
s("wall", -16.4, 3.2, -16, 8, 2.6, "subway");
s("wall", -32, 7.6, -24.2, 8, 2.6, "subway");
s("wall", -21.8, 7.6, -16.4, 8, 2.6, "subway");
s("trainseat", -32, -6.6, -31.2, 7.6, 2.6);
s("train", -28.7, -6.6, -28.4, -4.2, 2.6);
s("train", -28.7, -2, -28.4, 2.8, 2.6);
s("train", -28.7, 5, -28.4, 7.6, 2.6);
s("mosaic", -25, -0.3, -19.6, 0.3, 2.6);
s("bench", -24, 0.3, -21, 1, 0.9, "s");
s("turnstile", -18.2, -0.4, -17.4, 0.4, 1.1);
s("turnstile", -18.2, 3.6, -17.4, 4.4, 1.1);
s("pillar", -26.4, -4.4, -25.8, -3.8, 2.2);
s("pillar", -26.4, 4.4, -25.8, 5, 2.2);
s("pillar", -20.4, 4.4, -19.8, 5, 2.2);

// ---- Grand Roost Station (middle)
s("stationfront", -12.4, -9, -8.6, -7, 3);
s("stationfront", -6.2, -9, 5, -7, 3);
s("wall", -12.4, -7, -12, 2.4, 2.6, "station");
s("wall", -12.4, 4.8, -12, 8, 2.6, "station");
s("wall", 4.6, -7, 5, -5, 2.6, "station");
s("wall", 4.6, -2.6, 5, 8, 2.6, "station");
s("wall", -12, 7.6, 0.4, 8, 2.6, "station");
s("wall", 2.8, 7.6, 4.6, 8, 2.6, "station");
s("clockbooth", -4.4, 0.3, -3, 1.7, 1.5);
s("bench", -10.6, -3, -7.9, -2.2, 0.9, "s");
s("bench", -10.6, 0, -7.9, 0.8, 0.9, "s");
s("timetable", 0.9, -2.4, 1.3, 2.6, 2.4);
s("maildesk", -10.8, 6.2, -7.4, 7.4, 1.2);
s("luggage", 2.6, 4, 4.2, 5.4, 1.3);

// ---- Wedge Corner: a triangle made of thin rows
const ROWS = 20;
for (let i = 0; i < ROWS; i++) {
  const d = (WEDGE.z1 - WEDGE.z0) / ROWS;
  const w = WEDGE.half0 + (WEDGE.half1 - WEDGE.half0) * ((i + 0.5) / ROWS);
  s("wedge", WEDGE.x - w, WEDGE.z0 + i * d, WEDGE.x + w, WEDGE.z0 + (i + 1) * d, 5, i ? "row" : "all");
}
s("taxi", 17, 3, 18.8, 6.8, 1.3, "z");
s("cart", 8, 7.6, 10, 8.8, 1.3, "nuts");
s("phone", 5.4, 9.2, 6.4, 10.2, 1.5);

// ---- Pocket Park (east)
s("hedge", 20.5, -7, 27, -6.4, 1.7);
s("hedge", 29.4, -7, 32, -6.4, 1.7);
s("hedge", 20.5, -6.4, 21.1, -1, 1.7);
s("hedge", 20.5, 1.6, 21.1, 8, 1.7);
s("hedge", 21.1, 7.4, 22.4, 8, 1.7);
s("hedge", 24.8, 7.4, 32, 8, 1.7);
s("pond", 23.4, -3.8, 29.8, -0.8, 0.6, "n");
s("pond", 23.4, 1.4, 29.8, 4.4, 0.6, "s");
s("tree", 21.2, -6.3, 22, -5.5, 1.5);
s("tree", 30.9, -5.9, 31.7, -5.1, 1.5);
s("tree", 21.3, 5.7, 22.1, 6.5, 1.5);
s("bench", 25.4, 6.5, 27.8, 7.3, 0.9, "n");

// ---- Stoop Street (south-west)
s("houses", -29.5, 11, -22.6, 14, 3.6, "a");
s("houses", -20.2, 11, -13.4, 14, 3.6, "b");
s("stoop", -28.6, 14, -27, 15.7, 1);
s("stoop", -25.2, 14, -23.6, 15.7, 1);
s("stoop", -19.2, 14, -17.6, 15.7, 1);
s("stoop", -15.8, 14, -14.2, 15.7, 1);
s("taxi", -27.4, 19.6, -23.6, 21.4, 1.3, "x");
s("streettree", -21.8, 18.2, -21, 19, 1.5);
s("trash", -26.6, 10.2, -25, 11, 1.1);
s("trash", -17.2, 10.2, -15.6, 11, 1.1);
s("mailbox", -16.6, 19, -15.6, 19.8, 1.2);
s("hydrant", -30.8, 17, -30.3, 17.5, 0.8);

// ---- Corner Bodega (south)
s("wall", -9, 11.5, 3, 11.9, 2.6, "bodega");
s("wall", -9, 11.9, -8.6, 12.6, 2.6, "bodega");
s("wall", -9, 14.8, -8.6, 19.5, 2.6, "bodega");
s("wall", 2.6, 11.9, 3, 16.4, 2.6, "bodega");
s("wall", 2.6, 18.6, 3, 19.5, 2.6, "bodega");
s("wall", -8.6, 19.1, -4.2, 19.5, 2.6, "bodega");
s("wall", -2, 19.1, 2.6, 19.5, 2.6, "bodega");
s("fridges", -3, 11.9, 2.6, 12.7, 2);
s("shelf", -4.4, 14.2, 0.8, 14.9, 1.7);
s("shelf", -4.4, 16.4, 0.8, 17.1, 1.7);
s("bodegacounter", -7.6, 16, -6.6, 18.4, 1.2);
s("fruit", -8.4, 19.6, -5, 20.4, 0.9);

// ---- Suds Laundromat (south)
s("wall", 6.5, 12.5, 10, 12.9, 2.6, "suds");
s("wall", 12.2, 12.5, 17.5, 12.9, 2.6, "suds");
s("wall", 6.5, 12.9, 6.9, 16.8, 2.6, "suds");
s("wall", 6.5, 19, 6.9, 20, 2.6, "suds");
s("wall", 17.1, 12.9, 17.5, 14, 2.6, "suds");
s("wall", 17.1, 16.2, 17.5, 20, 2.6, "suds");
s("wall", 6.9, 19.6, 17.1, 20, 2.6, "suds");
s("washers", 12.4, 12.9, 17, 13.7, 1.6);
s("washers", 9, 15.6, 14.2, 16.4, 1.6, "mid");
s("foldtable", 9.4, 18.4, 12.4, 19.4, 0.9);
s("basket", 15.9, 18.3, 16.9, 19.3, 0.9);

// ---- Water Tower Roof (south-east)
s("bulkhead", 26.5, 8, 32, 13, 2.8);
s("parapet", 20.5, 10.6, 22, 11, 1);
s("parapet", 24.4, 10.6, 26.5, 11, 1);
s("parapet", 20.5, 11, 20.9, 16.8, 1);
s("parapet", 20.5, 19.2, 20.9, 23, 1);
s("parapet", 20.9, 22.6, 32, 23, 1);
s("parapet", 31.6, 13, 32, 22.6, 1);
s("coop", 22, 12.6, 24.6, 14, 1.7);
s("greenhouse", 27.6, 17.4, 30.2, 20, 1.8);
s("planter", 23.4, 17, 25.6, 18, 0.9);
s("planter", 23.4, 20, 25.6, 21, 0.9);
s("vent", 28.4, 14.8, 29.6, 15.8, 1.1);

export const SOLIDS: readonly Solid[] = out;
