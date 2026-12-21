// Hand-checked entrances of the named CWRU buildings, for build-doors.mjs. Evidence and sources: memory/cwru-doors.md.
// doors: [{ x, z, dir: [outward x, outward z]?, main?, kind?, w?, rise? (m the door's floor stands above the ground in
//          front: steps are built), acc?, exit?, free? (not on the footprint wall: use x, z, dir as they are) }]
// drop: [[x, z], ...]  mapped doors that are wrong or drawn twice.   only: true  ignore the mapped doors, use just these.
// skip: true  nothing to walk into.
export const KINDS = ["glass2", "glass1", "wood2", "wood1", "steel", "revolving", "glass4", "model"];

export const HAND = {
  // Strosacker: one wide glazed vestibule on the quad (two mapped nodes are its two door pairs)
  w108526427: { doors: [{ x: 50.4, z: 87.5, dir: [-0.69, 0.72], main: true, kind: "glass4", w: 4.4, acc: true }, { x: 43.3, z: 76.3, dir: [-0.69, 0.72], kind: "glass1" }], drop: [[53.4, 90.3], [51, 88]] },
  // Nord: portal on the quad; terrace door in the curved atrium wall; stair tower door at MLK level
  w108445963: { doors: [{ x: 35, z: 159.5, dir: [0.77, -0.63], main: true, kind: "glass4", w: 4.2, acc: true }, { x: -3.3, z: 181.2, dir: [-0.79, 0.61], kind: "glass2" }, { x: 33.3, z: 178.8, dir: [0.62, 0.79], kind: "steel", w: 1 }, { x: 17.9, z: 181.8, dir: [0.14, 0.99], kind: "model" }], drop: [[34, 158.1], [-3.6, 180.8]] },
  // Carlton: two terrace doors stand 1.5 m up behind the retaining wall
  w108629787: { drop: [[546.1, 435.5], [548.9, 431.1]] },
  // Thwing: the atrium behind the four-column portico (Euclid side), and the rear atrium doors by the Tink
  w108358309: { doors: [{ x: -3.5, z: -359.5, dir: [0.71, 0.71], main: true, kind: "glass2", w: 2.4 }, { x: -37.3, z: -396.3, dir: [-0.7, -0.71], kind: "glass2", acc: true }], drop: [[-3.6, -359.3], [-6.4, -358.8], [-37.3, -396.3]] },
  w409566395: { doors: [{ x: 77.5, z: -439.5, dir: [0.72, 0.69], main: true, kind: "wood2", w: 2.4 }], drop: [[75.4, -439.2]] },
  // Kelvin Smith: one public entrance, the curved glass corner facing the Thwing walk; the rest are alarmed fire exits
  w108400840: { doors: [{ x: -102.6, z: -360.1, dir: [0.8, 0.6], free: true, main: true, kind: "model", w: 4.2, acc: true }, { x: -136.1, z: -396.9, dir: [0.1, -1], kind: "steel", exit: true }], drop: [[-104.5, -359.1], [-136.1, -396.9]] },
  // Severance: the Euclid Avenue portico 
  w108400841: { doors: [{ x: -119.6, z: -226.4, dir: [0.3, 0.95], main: true, kind: "model" }], drop: [[-119.6, -226.4], [-98.8, -233]] },
  // Mather Memorial: Ford Drive side by the bus stop is the accessible one; Bellflower arch is the front
  r18151393: { drop: [[123.5, -613.1]], doors: [{ x: 123.5, z: -613.1, dir: [0.68, -0.73], acc: true, kind: "wood2" }, { x: 64.3, z: -614.2, dir: [-0.68, 0.73], main: true, kind: "wood2" }] },
  // Rockefeller: stone steps on the quad are the front; a second door on the Morley alley
  // Glennan: at the foot of the glass link to White, facing the quad
  w108481331: { doors: [{ x: 88, z: 247, dir: [0.77, -0.63], main: true, kind: "glass2", acc: true }], drop: [[79, 290.7], [93.4, 279.3]] },
  // Sears Library: quad door, and the accessible one on the parking side
  w108445966: { doors: [{ x: 9.6, z: 129.3, dir: [0.77, -0.63], main: true, kind: "model", w: 8.6, acc: true }], drop: [[10.8, 130.7]] },
  w108445968: { doors: [{ x: -8.8, z: 109.7, dir: [0.77, -0.63], main: true, kind: "model", w: 9, acc: true }], drop: [[-8.6, 110], [-53, 103.9]] },
  w108526425: { doors: [{ x: 13.9, z: 49.7, dir: [-0.69, 0.72], main: true, kind: "wood2" }, { x: 33.7, z: 35.3, dir: [0.7, -0.7], kind: "wood2", acc: true }], drop: [[13.9, 49.7], [33.7, 35.3]] },
  // think[box]: the canopied walk from Veale ends at its north end; a second door on the parking lot
  r13212834: { doors: [{ x: 196, z: 358, dir: [-0.6, -0.8], main: true, kind: "glass2", acc: true }, { x: 191, z: 378, dir: [-0.9, 0.4], kind: "glass1" }] },
  // Susi ISEB (opens 2026-27): no. 2049, two pairs of doors up four steps (news5cleveland photo), and the MLK side (guess)
  w1563671790: { doors: [{ x: -60.6, z: 39.2, dir: [0.78, -0.63], main: true, free: true, kind: "model", w: 3.8 }, { x: -96, z: 80, dir: [-0.8, 0.6], kind: "glass2" }] },
  // Veale Natatorium: the pool wing (outline from build-campus OUTLINE_FIX); its door is mid north-west wall. Real
  // patrons go in at Veale's main entrance and down the All-American Hallway to the natatorium doors
  // (athletics.case.edu facilities-admission-policies, facilities-allamerhall); which outer wall: guess (faces Glennan)
  w1389656150: { doors: [{ x: 78.3, z: 294.6, dir: [-0.653, -0.758], main: true, kind: "glass2", w: 2.4, acc: true }] },
  // Art museum: 1916 bronze doors up the Wade Lagoon stairs, and the everyday north lobby
  // (north lobby is main: East Boulevard, where everybody goes in)
  w109114109: { doors: [{ x: -298, z: -612.4, dir: [0, -1], main: true, free: true, kind: "glass4", w: 4.4, acc: true }], drop: [[-287.6, -489.2]] },
  // Natural history: the 2024 front on the Oval (the model draws its doors)
  r1548581: { doors: [{ x: -398.3, z: -805.5, dir: [0.73, 0.68], main: true, free: true, kind: "model", w: 4, acc: true }] },
  // University Hospitals: Rainbow Babies & Children's, under the mast canopy on Adelbert Road
  r1544595: { doors: [{ x: 67.8, z: -146.9, dir: [0.743, 0.669], main: true, kind: "glass2" }, { x: 177.2, z: -10.4, dir: [-0.71, 0.7], free: true, kind: "glass4", w: 4.2, acc: true }] },
  // Visitor Information Center: the staffed booth at the gate of the visitor lot, 10940 Euclid (OSM; hours on case.edu/parking). Which side its door is on: guess
  // Celeste (BRB): the glass drum on Cornell that the model builds out over OSM's door
  w108821912: { doors: [{ x: 292.5, z: -131.8, dir: [-0.72, -0.69], free: true, kind: "glass2" }, { x: 299.6, z: -90.2, dir: [-0.695, 0.719], main: true, kind: "glass2", acc: true }], drop: [[294.4, -129.9]] },
  w978151364: { doors: [{ x: -117.1, z: -111.3, dir: [0.6, 0.8], main: true, kind: "glass1", w: 1 }] },
  w981454862: { drop: [[286.5, -805.4]] }, // Bon Appetit: a full parking row stands against that door
  w546926990: { skip: true }, // back yard at the map edge, fenced in
  w546926991: { skip: true }, // back yard at the map edge, fenced in
  w546926996: { skip: true }, // back yard at the map edge, fenced in
  w546926997: { skip: true }, // back yard at the map edge, fenced in
  w546926998: { skip: true }, // back yard at the map edge, fenced in
  w546927004: { skip: true }, // back yard at the map edge, fenced in
  w546927005: { skip: true }, // back yard at the map edge, fenced in
  w546926994: { skip: true },
  // seen in 2026 Street View by the south agent
  w1287485113: { doors: [{ x: 503.3, z: 204.2, dir: [0.42, -0.91], main: true, kind: "glass2" }, { x: 488.3, z: 212.2, dir: [-0.71, -0.71], kind: "glass1" }, { x: 479.3, z: 225.5, dir: [-0.71, -0.71], kind: "glass1" }, { x: 463, z: 280, dir: [0, 1], kind: "glass2" }] }, // Noyes
  w979435563: { doors: [{ x: 426, z: 312, dir: [-1, 0], kind: "glass2" }] }, // Fribley: the 2315 doors
  w531468207: { doors: [{ x: 782.5, z: -526.2, dir: [0, 1], main: true, kind: "wood2", w: 2.4 }] }, // Holy Rosary: twin arch on Mayfield
  // the quad fronts the quad agent modelled from Street View
  w108481337: { doors: [{ x: 54.4, z: 217.4, dir: [0.78, -0.63], main: true, kind: "model", w: 4.6, acc: true }], drop: [[49.8, 211.6], [58.3, 222.3]] }, // White
  w108526428: { doors: [{ x: 75.1, z: 111.1, dir: [-0.68, 0.73], main: true, kind: "model" }], drop: [[92.4, 127.5], [75.1, 111.1]] }, // A. W. Smith
  w108526422: { doors: [{ x: 23.4, z: 15.4, dir: [-0.67, 0.74], main: true, kind: "model" }], drop: [[23.4, 15.4]] }, // Eldred
  w108445643: { doors: [{ x: -128.9, z: -52.4, dir: [0.73, 0.68], main: true, kind: "model", w: 9 }], drop: [[-128.9, -52.4]] }, // Crawford
  r20976251: { drop: [[202.7, 83.5]] }, // Adelbert Gym: Adelbert Road door shut behind the 2026 construction steel
  w992208312: { skip: true }, // overlaps the house beside it
  w1298210488: { skip: true }, // sheds along the railway, no way up to them
  w1318243651: { skip: true },
  w1318243652: { skip: true },
  w110310888: { drop: [[577.8, 156.3]] }, // Sigma Nu: behind a planter
  w109766616: { drop: [[548.3, 187.2]] }, // Delta Gamma: in a light well
  w108626616: { drop: [[491.2, 345.8]] }, // Howe: in a notch facing its own wall
  w108626617: { drop: [[457.4, 438.1]], doors: [{ x: 457.4, z: 437.2, dir: [-1, 0], kind: "glass1" }] }, // Staley: 0.9 m up its wall, clear of the corner that stood 1.2 m in front of it
  // Olin: the mapped door (27.1,189.8) is in the slot between Olin and Nord's terrace rail; used from round the corner
  r20976248: { doors: [{ x: 31.9, z: 189.6, dir: [0.78, -0.63], main: true, kind: "glass2", acc: true }], drop: [[27.1, 189.8]] },
  // Amasa Stone: two side doors that the model's buttresses cover
  // Amasa Stone Chapel: the tower's oak doors are the way in (the tower model draws them); [-57.2, -100] is behind a buttress
  w108445644: { doors: [{ x: -99.5, z: -112.1, dir: [-0.71, -0.7], main: true, kind: "wood2" }, { x: -60, z: -102.7, dir: [0.69, -0.72], kind: "wood2", acc: true }], drop: [[-70.9, -83.6], [-88.8, -101], [-57.2, -100]] },
  // Fayette: under the canopy lettered FAYETTE (south's Street View); OSM's door 9 m along stays as a side door. Guess
  w1287485114: { doors: [{ x: 502, z: 291.4, dir: [-0.98, -0.19], main: true, kind: "glass2" }] },
  w409566391: { skip: true }, // a garden gate
  w1415891991: { skip: true }, // shed
  w1364855444: { skip: true }, // garage
  w1045544470: { skip: true }, // kiosk on the slope: its guessed door stood four steps across the walk along its wall
  // unnamed house deep in the Murray Hill Rd / Paul Ave block, no walk mapped to it: the guessed door chose its side by a
  // few cm of slope, flipped to the back when the ground was refitted to the lidar, and stood on the way to the next house's
  // door. Kept on the side toward Murray Hill Rd (not checked on a photo).
  w999727072: { doors: [{ x: 781.3, z: -288, dir: [0.55, -0.84], main: true, kind: "wood1", w: 1.1 }] },
  // South of campus (placement-test section 4, Dec 2026): the game's guessed doors stood on the wrong walls, their frames
  // and pulls out on the sidewalk. Street View panos from Mayfield Rd, Paul Ave and Hessler Rd, county 2025 aerial.
  // Mayfield Station Apartments: the lobby (glass door and sidelight) under the overhang, 1.5 m from the east end
  w737611228: { doors: [{ x: 692.4, z: -522.1, dir: [0, 1], main: true, kind: "glass1", w: 1.2, acc: true }] },
  // Paul Ave: the two-storey brick flats' red door, mid front, at grade
  w984702801: { doors: [{ x: 783.7, z: -330.3, dir: [0.52, -0.86], main: true, kind: "wood1", w: 1 }] },
  // Paul Ave: the dark brick two-family, its pair of doors mid front behind the porch's openwork brick wall
  w984702798: { doors: [{ x: 749.7, z: -352.2, dir: [0.58, -0.82], main: true, kind: "wood2", w: 1.8 }] },
  // Hessler Rd: the Tudor row's doors open onto its porches facing Hessler Road (the middle one here); the end on
  // Hessler Court is a blank brick wall with an oriel
  w981460175: { doors: [{ x: 220.6, z: -700.6, dir: [0.69, 0.72], main: true, kind: "wood1", w: 1 }] },
  // Robbins: the map's accessible door on the west side is at street level; on Circle Drive the building stands on a
  // terrace 3.5 m up behind a retaining wall (Street View May 2026), and a glass door opens onto it mid front (its
  // place is a guess: the wall hides the ground floor from the street). The terrace and its steps are in landmarks-south2.ts.
  w108756516: { doors: [{ x: 407.5, z: -58.2, dir: [0.73, 0.68], kind: "glass2", w: 2.2, rise: 3.5 }] },
};
// CWRU campus map (map.case.edu), layer "Accessible Building Entrances", read 2026-12-10.
export const ADA = [
  [41.504581, -81.620705, "Samson Pavilion - West"],
  [41.504559, -81.619331, "Samson Pavilion - East"],
  [41.505882, -81.620987, "Dental Clinic - South"],
  [41.506290, -81.620995, "Dental Clinic - North"],
  [41.507919, -81.615532, "Maltz Performing Arts Center - East"],
  [41.507805, -81.615936, "Maltz Performing Arts Center - Southwest"],
  [41.508007, -81.616074, "Maltz Performing Arts Center - Northwest"],
  [41.504475, -81.609650, "Crawford Hall - Quad"],
  [41.504707, -81.609962, "Crawford Hall - Garage"],
  [41.504189, -81.609467, "Tomlinson Hall - Quad"],
  [41.504990, -81.608894, "Amasa Stone Chapel - Southeast"],
  [41.507278, -81.609375, "Kelvin Smith Library - Southeast"],
  [41.507607, -81.608803, "Tinkham Veale University Center - South"],
  [41.508816, -81.608551, "Tinkham Veale University Center - North"],
  [41.510414, -81.608772, "Gund Hall - West"],
  [41.510323, -81.608650, "Gund Hall - South"],
  [41.510731, -81.608429, "Gund Hall - North"],
  [41.507607, -81.608635, "Thwing Center - North"],
  [41.508396, -81.608162, "Mather Dance - North"],
  [41.508629, -81.608353, "Guilford House - West"],
  [41.508755, -81.607513, "Haydn Hall - Northeast"],
  [41.508862, -81.607567, "Clark Hall - South"],
  [41.509201, -81.607597, "Harkness Chapel - West"],
  [41.509602, -81.606667, "Mather Memorial Building - East"],
  [41.510086, -81.607552, "Peter B Lewis Building - East"],
  [41.510429, -81.607346, "Mandel Building - South"],
  [41.510124, -81.606903, "Dively Building - West"],
  [41.511208, -81.605530, "Mandel Community Studies Center - North"],
  [41.511982, -81.605965, "The Den - South"],
  [41.512089, -81.606766, "Linsalata Alumni Center - North"],
  [41.512615, -81.607468, "Stone Commons - East"],
  [41.512814, -81.607018, "Taft House - Northeast"],
  [41.512859, -81.607140, "Taplin House - Southeast"],
  [41.513348, -81.605995, "Leutner Commons - South"],
  [41.514469, -81.605713, "Clarke Tower - Southwest"],
  [41.515030, -81.605179, "Stephanie Tubbs Jones Hall - Southeast"],
  [41.514278, -81.603523, "Wyant Athletic and Wellness Center - West"],
  [41.514202, -81.603271, "Wyant Athletic and Wellness Center - East"],
  [41.514572, -81.604469, "The Village at 115 House 7 - Basement"],
  [41.514194, -81.604599, "The Village at 115 House 6 - West"],
  [41.513531, -81.604607, "The Village at 115 House 5 - West"],
  [41.512604, -81.604538, "The Village at 115 House 4 - South"],
  [41.512524, -81.604477, "The Village at 115 House 3A - West"],
  [41.512547, -81.603928, "The Village at 115 House 3A - East"],
  [41.512554, -81.603859, "The Village at 115 House 3 - North"],
  [41.512684, -81.603294, "The Village at 115 House 1 - North"],
  [41.511639, -81.602821, "11635 Euclid Avenue - North"],
  [41.506248, -81.603310, "Wolstein Research Bulding - South"],
  [41.503418, -81.604866, "2145 Adelbert Road - Northwest"],
  [41.504993, -81.608055, "Adelbert Hall - Street"],
  [41.505817, -81.608650, "Allen Memorial Library - Southwest"],
  [41.504116, -81.606720, "Clapp Hall - North"],
  [41.503826, -81.607765, "Rockefeller Building - Northwest"],
  [41.503239, -81.607544, "Strosacker Auditorium - Quad"],
  [41.503204, -81.606720, "Kent Hale Smith Building - Southwest"],
  [41.503128, -81.605598, "One to One Fitness Center - Street"],
  [41.502075, -81.606865, "Bingham Building - South"],
  [41.501076, -81.606400, "Veale Center - Main"],
  [41.502163, -81.607452, "White Building - Quad"],
  [41.501827, -81.607048, "Glennan Building - Quad"],
  [41.502434, -81.607651, "Olin Building - Quad"],
  [41.502666, -81.607704, "Nord Hall - Quad"],
  [41.503017, -81.608040, "Sears Building - Quad"],
  [41.502663, -81.608513, "Sears Building - Parking"],
  [41.503117, -81.608185, "Wickenden Building - Quad"],
  [41.504803, -81.604591, "Biomedical Research Building - South"],
  [41.503376, -81.607162, "Strosacker Auditorium - Street"],
  [41.512009, -81.604095, "Public Safety - South"],
  [41.501274, -81.602982, "Fribley Commons - North"],
  [41.501041, -81.602463, "Fribley Commons - East"],
  [41.500534, -81.602814, "Tippit House - Southeast"],
  [41.504475, -81.603912, "Robbins Building - Southwest"],
  [41.498970, -81.607857, "11000 Cedar Avenue - Parking"],
  [41.511976, -81.605133, "Bellflower Hall Ramp Entrance"],
  [41.513010, -81.605766, "Norton House Entrance"],
  [41.512900, -81.606006, "Tyler House Entrance"],
  [41.513022, -81.605434, "Wade Commons North West Entrance"],
  [41.512910, -81.605280, "Wade Commons South East Entrance"],
  [41.512735, -81.605609, "Sherman House Entrance"],
  [41.512700, -81.605423, "Raymond House Entrance"],
  [41.502814, -81.605633, "One to One Temporary Entrance "],
];
