// Real CWRU building facts for build-campus.mjs: official names, storeys, facade style family, wall tint, trim color,
// roof shape and a few distinctive features, keyed by OpenStreetMap way/relation id. Sources: case.edu/housing
// (hall lists, floor counts, Fayette/Noyes 2024, 1609 Hazel, Village at 115), case.edu/news, Wikipedia, OSM tags,
// and photos; storeys from OSM building:levels win when OSM has them.
//
// style -> facade family drawn by buildings.ts:
//   gothic     red brick Collegiate Gothic / Tudor with limestone-dressed windows (Mather Quad)
//   stone      sandstone ashlar with pointed windows (Adelbert, Clark, Harkness, Adelbert Gym)
//   limestone  smooth Indiana limestone, tall recessed windows (Glennan, Olin, Sears, Allen, Severance)
//   georgian   red brick, white 6-over-6 sash windows, keystones (Village at 115, Bellflower houses, Tomlinson)
//   midcentury red-brown brick slab, aluminum window pairs between concrete floor bands (NRV, Case Quad 1950-70s)
//   buff       tan brick slab with ribbon windows (Clarke Tower, Howe, Staley, medical school towers)
//   modbrick   21st-century brick with big punched windows and dark metal frames (Fayette, Noyes, Tubbs Jones)
//   glass / modern / concrete  the existing generic families
// features: tower (crenellated entrance tower), bigtower (tall church tower), crenel (crenellated parapet),
//   coping (stone parapets on gable ends), whitewin (wide white steel windows), blockbase (buff block ground floor),
//   stairtower (think[box]), glasspav (Noyes commons), cupola, porch (front porches), chimneys, dormers, turret, fins (vertical fins/piers), cornice (deep stone
//   cornice), quoins (stone corner blocks), base (pale granite base course), gables (cross gables on the long side),
//   midtower (central pinnacled entrance tower on the door side)

// [osm id, real name or null (keep OSM), storeys, style, tint, trim, roof or null (keep), features]
const F = [
  // ---- North Residential Village (first-year, Magnolia / Ambler): 4-storey quad houses, 1960s, flat roofs
  ["w108349147", "Clarke Tower", 11, "buff", "#f3e4d4", "#d9d2c4", "flat", ["fins", "base"]],
  ["w108349139", "Cutler House", 4, "midcentury", "#ffffff", "#d8d0c0", "flat", []],
  ["w108349156", "Storrs House", 4, "midcentury", "#f6e8e0", "#d8d0c0", "flat", []],
  ["w108349150", "Hitchcock House", 4, "midcentury", "#ffffff", "#d8d0c0", "flat", []],
  ["w108335022", "Pierce House", 4, "midcentury", "#f2e4dc", "#d8d0c0", "flat", []],
  ["w108334916", "Norton House", 4, "midcentury", "#fff4ec", "#d8d0c0", "flat", []],
  ["w108291895", "Taplin House", 4, "midcentury", "#ffffff", "#d8d0c0", "flat", []],
  ["w108334915", "Tyler House", 4, "midcentury", "#f6e8e0", "#d8d0c0", "flat", []],
  ["w108334917", "Sherman House", 4, "midcentury", "#fff4ec", "#d8d0c0", "flat", []],
  ["w108291893", "Taft House", 4, "midcentury", "#f2e4dc", "#d8d0c0", "flat", []],
  ["w108334919", "Raymond House", 4, "midcentury", "#ffffff", "#d8d0c0", "flat", []],
  ["w108291896", "Smith House", 4, "midcentury", "#f6e8e0", "#d8d0c0", "flat", []],
  ["w108291897", "Cutter House", 4, "midcentury", "#fff4ec", "#d8d0c0", "flat", []],
  ["r1538903", null, 2, "midcentury", "#f2e4dc", "#d8d0c0", "flat", []], // Stone Commons
  ["w108335021", "Leutner Commons", 2, "modbrick", "#ffffff", "#5b6168", "flat", ["base"]],
  ["w108334914", "Wade Commons", 2, "modbrick", "#f4e6dc", "#5b6168", "flat", []],
  ["w108334918", null, 3, "midcentury", "#ffffff", "#d8d0c0", "flat", []], // Denison Hall
  ["w463523417", "Stephanie Tubbs Jones Residence Hall", 5, "modbrick", "#ffffff", "#4e555c", "flat", ["base"]],
  ["w981083310", "1609 Hazel Apartments", 5, "modbrick", "#f0dccf", "#4e555c", "flat", ["base"]],
  // ---- Village at 115 (upperclass, 2003-05): red-orange brick with tan precast, pitched roofs
  ["w108283677", "Village House 1", 5, "georgian", "#ffe9dc", "#e4d8c0", "gable", ["dormers", "bays", "coping"]],
  ["w108283676", "Village House 2", 5, "georgian", "#fff0e4", "#e4d8c0", "gable", ["dormers", "bays", "coping"]],
  ["w108283702", "Village House 3", 5, "georgian", "#ffe9dc", "#e4d8c0", "gable", ["dormers", "bays", "coping"]],
  ["w108283703", "Village House 3A", 5, "georgian", "#fff0e4", "#e4d8c0", "gable", ["dormers", "bays", "coping"]],
  ["w108286405", "Village House 4", 5, "georgian", "#ffe9dc", "#e4d8c0", "gable", ["dormers", "cupola", "bays", "coping"]],
  ["w108286404", "Village House 5", 4, "georgian", "#fff0e4", "#e4d8c0", "gable", ["dormers", "bays", "coping"]],
  ["w108291898", "Village House 6", 4, "georgian", "#ffe9dc", "#e4d8c0", "gable", ["dormers", "bays", "coping"]],
  ["w108291899", "Village House 7", 4, "georgian", "#fff0e4", "#e4d8c0", "gable", ["dormers", "bays", "coping"]],
  ["w463523483", "Wyant Athletic and Wellness Center", 3, "modbrick", "#ffffff", "#5b6168", "flat", []],
  // ---- South Residential Village (second-year): Murray Hill + Carlton Road + the 2024 halls
  ["w1287485114", "Fayette House", 7, "modbrick", "#ffffff", "#4e555c", "flat", ["base", "porch"]],
  ["w1287485113", "Noyes House", 5, "modbrick", "#f2dccc", "#4e555c", "flat", ["base", "porch"]],
  ["w108626616", "Howe House", 10, "precast", "#ffffff", "#d6ccb6", "flat", ["letters", "blockbase"]],
  ["w108626617", "Staley House", 9, "precast", "#ffffff", "#d6ccb6", "flat", ["letters", "blockbase"]],
  ["w108626615", "Tippit House", 5, "precast", "#ffffff", "#d6ccb6", "flat", ["letters", "blockbase"]],
  ["w108626619", "Alumni House", 5, "precast", "#ffffff", "#d6ccb6", "flat", ["letters", "blockbase"]],
  ["w108629794", "Michelson House", 4, "precast", "#ffffff", "#d6ccb6", "flat", ["letters", "blockbase"]],
  ["w108629799", "Kusch House", 6, "precast", "#ffffff", "#d6ccb6", "flat", ["letters", "blockbase"]],
  ["r13185170", "Glaser House", 4, "precast", "#ffffff", "#d6ccb6", "flat", ["letters", "blockbase"]],
  ["r16196639", "Overlook House", 3, "georgian", "#ffffff", "#ece6d8", "hip", ["chimneys"]],
  ["w979435563", "Fribley Commons", 2, "modbrick", "#ffffff", "#5b6168", "flat", ["base"]],
  ["w108629787", "Carlton Commons", 2, "midcentury", "#ffffff", "#d8d0c0", "flat", []],
  ["w547132972", "Harcourt House", 3, "georgian", "#fff2e8", "#ece6d8", "hip", ["chimneys"]],
  ["w547132971", null, 4, "georgian", "#f4e6dc", "#ece6d8", "hip", ["chimneys"]], // Harcourt Manor
  // ---- Case Quad
  ["w108526425", "Rockefeller Building", 3, "gothic", "#e6cfc0", "#e2d6bc", "hip", ["gables", "dormers"]],
  ["w108526422", "Eldred Hall", 3, "stone", "#f2dcc0", "#cdbd9c", "gable", ["chimneys"]],
  ["w108526427", "Strosacker Auditorium", 2, "ribbed", "#ffffff", "#8c8a86", "flat", ["granite"]],
  ["w108445968", "Wickenden Building", 4, "midcentury", "#f6e8e0", "#d8d0c0", "flat", []],
  ["w108445963", "Nord Hall", 6, "midcentury", "#e8d2c8", "#c9c2b4", "flat", ["fins"]],
  ["w108481337", "White Building", 7, "precast", "#f6ece6", "#c9c2b4", "flat", []],
  ["w108481331", "Glennan Building", 10, "punched", "#ffffff", "#e4dccb", "flat", ["masts"]],
  ["r20976248", "Olin Building", 10, "punched", "#f2e6d2", "#e4dccb", "flat", []],
  ["w108526423", "Bingham Building", 3, "georgian", "#f2d6c4", "#b5806a", "flat", ["whitewin"]],
  ["w108526428", "A. W. Smith Building", 4, "midcentury", "#ffffff", "#d8d0c0", "flat", ["obsdome"]],
  ["r20976252", "Kent Hale Smith Building", 4, "modbrick", "#ffffff", "#5b6168", "flat", []],
  ["r13260119", "Millis Science Center", 4, "midcentury", "#f6e8e0", "#d8d0c0", "flat", []],
  ["w108535177", "Clapp Hall", 4, "midcentury", "#ffffff", "#d8d0c0", "flat", []],
  ["w108535173", "DeGrace Hall", 4, "midcentury", "#f2e4dc", "#d8d0c0", "flat", []],
  ["w108535176", "Hovorka Atrium", 3, "glass", "#ffffff", "#9aa3aa", "flat", []],
  ["w108535175", "Schmitt Auditorium", 2, "midcentury", "#ffffff", "#d8d0c0", "flat", []],
  ["w108526424", "Morley Chemical Laboratory", 3, "gothic", "#f6e8e0", "#e2d6bc", "gable", ["chimneys"]],
  ["w108445966", "Sears Library Building", 6, "limestone", "#f4ead8", "#cfc6b4", "flat", ["fins", "cornice"]],
  ["r13212834", null, 7, "warehouse", "#ffffff", "#e8e2d4", "flat", ["stairtower"]],
  ["w108445645", "Tomlinson Hall", 3, "limestone", "#fff8ec", "#d8cdb6", "flat", ["cornice", "base"]],
  ["w108445643", "Crawford Hall", 8, "buff", "#fff6ea", "#e4ddd0", "flat", ["fins", "base"]],
  ["r20976251", "Adelbert Gymnasium", 2, "stone", "#ead6c6", "#cdbd9c", "gable", ["gables"]],
  ["w108481330", "Veale Convocation, Athletic and Recreation Center", 3, "buff", "#f2dcc0", "#7a8a90", "hip", ["base", "pavilion"]],
  ["w1389656150", "Veale Natatorium", 2, "modbrick", "#ffffff", "#5b6168", "flat", []],
  ["w108535061", null, 2, "modbrick", "#f4e6dc", "#5b6168", "flat", []], // One to One Fitness Center
  ["w945069967", "11000 Cedar", 6, "glass", "#ffffff", "#9aa3aa", "flat", ["fins"]],
  ["w108756522", null, 2, "midcentury", "#ffffff", "#d8d0c0", "flat", []], // Health Services
  // ---- Medical school / research (Cornell Rd, Adelbert Rd)
  ["w108821912", "Richard F. Celeste Biomedical Research Building", 6, "modbrick", "#f0dccf", "#4e555c", "flat", ["base"]],
  ["w190818685", "Wolstein Research Building", 6, "modbrick", "#ffffff", "#4e555c", "flat", ["base"]],
  ["w108756516", "Robbins Building", 5, "buff", "#e6d2bf", "#b8b0a2", "flat", []],
  ["w108756521", "Harland Goff Wood Building", 5, "buff", "#efe0cf", "#b8b0a2", "flat", []],
  ["w108756515", "Sears Tower", 8, "buff", "#d9b9a4", "#b8b0a2", "flat", ["fins"]],
  ["w108756520", null, 9, "buff", "#ece0d2", "#b8b0a2", "flat", ["fins"]], // Research Tower
  ["w108445641", "Allen Memorial Medical Library", 4, "limestone", "#fff8ec", "#d8cdb6", "flat", ["cornice"]],
  // ---- Mather Quad (Flora Stone Mather College): red brick Tudor / Collegiate Gothic, limestone dressings
  ["r18151393", "Mather Memorial Building", 3, "gothic", "#ffffff", "#e2d6bc", "flat", ["midtower", "crenel", "quoins"]],
  ["r18151390", "Guilford House", 4, "stone", "#fff0c4", "#e2d6bc", "gable", ["gables", "chimneys"]],
  ["w108357458", "Haydn Hall", 3, "gothic", "#ffffff", "#e2d6bc", "gable", ["midtower", "gables", "chimneys"]], // tall stone-capped entrance tower
  ["w108357457", "Clark Hall", 3, "stone", "#e4c6b2", "#cdbd9c", "gable", ["turret", "chimneys"]],
  ["r18151387", "Florence Harkness Memorial Chapel", 2, "stone", "#f4e6d0", "#cdbd9c", "gable", ["tower"]],
  ["w108358034", "Mather House", 3, "gothic", "#f6e8e0", "#e2d6bc", "gable", ["dormers", "chimneys"]],
  ["w108358037", "Mather Dance Center", 2, "gothic", "#ffffff", "#e2d6bc", "gable", []],
  ["w108358309", "Thwing Center", 4, "gothic", "#ffffff", "#e2d6bc", "flat", ["crenel"]],
  ["w409566395", "Church of the Covenant", 3, "greystone", "#ffffff", "#c9c5bb", "gable", ["bigtower"]], // pale grey Indiana limestone Gothic
  ["w409566398", null, 2, "gothic", "#f6e8e0", "#e2d6bc", "gable", []], // Interfaith Center
  // ---- Bellflower Rd / Euclid
  ["w108349143", "George Gund Hall (School of Law)", 4, "midcentury", "#e8cfc0", "#b9b4aa", "flat", ["fins", "cornice"]],
  ["w108358035", "Dively Building", 3, "georgian", "#ffffff", "#ece6d8", "flat", ["chimneys"]], // red brick Georgian revival, white trim
  ["w108358036", "Wolstein Hall", 3, "georgian", "#ffffff", "#ece6d8", "hip", []],
  ["w108349153", "Mandel School of Applied Social Sciences", 4, "limestone", "#fffaf2", "#e8e2d6", "flat", ["base"]],
  ["w108349158", "Undergraduate Admission Welcome Center", 3, "georgian", "#ffffff", "#ece6d8", "gable", ["chimneys"]], // the Mandel Community Studies Center, 11402 Bellflower; visits start here (case.edu/admission, read 2026-12-11)
  ["w109733154", "Linsalata Alumni Center", 3, "georgian", "#fff0e4", "#f2efe8", "hip", ["chimneys", "porch"]],
  ["w109733156", "Glidden House", 3, "gothic", "#e8cabc", "#e2d6bc", "gable", ["turret", "chimneys", "gables"]],
  ["w109394543", "Bellflower House", 3, "georgian", "#ffffff", "#f2efe8", "hip", ["chimneys"]],
  ["w109394545", "Steiner House", 3, "georgian", "#f6e8e0", "#f2efe8", "gable", ["chimneys"]],
  ["w109339732", "Cleveland Institute of Music", 3, "concrete", "#fbfaf6", "#e6e3dc", "flat", ["base"]], // white board-formed concrete and glass
  // ---- Uptown (2012-15, Collins Gordon Bostwick): light grey fibre-cement panels, irregular punched windows, glass shops on Euclid
  ["w174828096", null, 4, "concrete", "#f6f6f4", "#6d7378", "flat", ["storefront"]],
  ["w174828095", null, 4, "concrete", "#f0f0ee", "#6d7378", "flat", ["storefront"]],
  ["w208907499", null, 6, "concrete", "#f4f4f2", "#6d7378", "flat", ["storefront"]],
];

const BY_ID = new Map(F.map((r) => [r[0], r]));
export const STYLES = ["gothic", "stone", "limestone", "georgian", "midcentury", "buff", "modbrick", "glass", "modern", "concrete", "precast", "ribbed", "punched", "warehouse", "greystone"];
export const FEATURES = ["tower", "bigtower", "crenel", "cupola", "porch", "chimneys", "dormers", "turret", "fins", "cornice", "quoins", "base", "gables", "midtower", "masts", "pavilion", "letters", "granite", "glassstair", "bays", "obsdome", "storefront", "coping", "whitewin", "blockbase", "stairtower", "glasspav"];
// meters per storey by family; residence halls are lower (about 3 m floor to floor)
const STOREY = { gothic: 4.2, stone: 4.4, limestone: 4.0, georgian: 3.4, midcentury: 3.6, buff: 3.4, modbrick: 3.6, glass: 4.0, modern: 4.0, concrete: 4.0, precast: 3.6, ribbed: 3.6, punched: 4.0, warehouse: 3.6, greystone: 4.4 };
const DORM_STOREY = 3.05;
// where a bigtower stands when it is not the footprint corner nearest the street (x, z meters)
const TOWER_AT = { w409566395: [62, -479] }; // Church of the Covenant: the OSM building:part w1221586169
const NOT_DORM = /Uptown|Bellflower|Glidden|Steiner|Linsalata|Harcourt|Mather House|Guilford|Mandel|Sears Tower|Research|Health|Overlook/;

// Names that should change wherever they come from (OSM shorthand -> what CWRU calls it).
const RENAME = [
  [/^House (\d+A?)$/, "Village House $1"],
  [/^Hazel House$/, "1609 Hazel Apartments"],
  [/^Guilford Hall$/, "Guilford House"],
  [/^Morley Chemistry Laboratory \(closed\)$/, "Morley Chemical Laboratory"],
];

const shortSide = (ring) => {
  let a = Infinity, c = -Infinity, d = Infinity, e = -Infinity;
  for (const [x, z] of ring) { a = Math.min(a, x); c = Math.max(c, x); d = Math.min(d, z); e = Math.max(e, z); }
  return Math.min(c - a, e - d);
};

/** Applies the facts table to a building record from build-campus.mjs (mutates and returns it). */
export function styleBuilding(b, tags = {}) {
  if (b.name) for (const [re, to] of RENAME) if (re.test(b.name)) b.name = b.name.replace(re, to);
  const r = BY_ID.get(b.id);
  if (!r) return b;
  const [, name, storeys, style, tint, trim, roof, feat] = r;
  if (name) b.name = name;
  if (b.id === "w108445641") b.landmark = "allen";
  const lv = b.levels || storeys;
  b.levels = lv;
  if (/House|Residence|Apartments|Clarke Tower/.test(b.name || "") && b.kind !== "church" && !NOT_DORM.test(b.name || "")) b.kind = "dorm";
  const per = b.kind === "dorm" ? DORM_STOREY : STOREY[style];
  // an explicit OSM height wins; otherwise storeys x storey height (+ parapet on flat roofs)
  if (!(Number.parseFloat(tags.height) > 0)) b.height = Math.max(b.landmark === "allen" ? 18 : 4, lv * per + (roof === "flat" ? 1.2 : 0.4));
  b.style = style;
  b.tint = tint;
  b.trim = trim;
  if (roof && roof !== b.roof) {
    b.roof = roof;
    b.roofHeight = roof === "flat" ? undefined : Math.min(7, Math.max(1.8, shortSide(b.poly) * (roof === "hip" ? 0.28 : 0.34)));
  }
  if (feat.length) b.feat = feat;
  if (TOWER_AT[b.id]) b.towerAt = TOWER_AT[b.id];
  return b;
}

/** "You are here" zones for every named building in the facts table that has no zone yet (dorms and halls). */
export function buildingZones(buildings, zones) {
  const out = [];
  const have = new Set(zones.map((z) => z.name));
  const ids = new Set(zones.map((z) => z.id));
  for (const b of buildings) {
    if (!b.name || !BY_ID.has(b.id) || have.has(b.name) || (b.landmark && ids.has(b.landmark))) continue;
    let x = 0, z = 0;
    for (const p of b.poly) { x += p[0]; z += p[1]; }
    x /= b.poly.length; z /= b.poly.length;
    let r = 0;
    for (const p of b.poly) r = Math.max(r, Math.hypot(p[0] - x, p[1] - z));
    const id = "b-" + b.name.toLowerCase().replace(/[[\]]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (ids.has(id)) continue;
    const kind = b.kind === "dorm" ? "dorm" : /Commons/.test(b.name) ? "dining" : /Athletic|Natatorium|Gymnasium|Convocation/.test(b.name) ? "sports" : "building";
    out.push({ id, name: b.name, kind, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, r: Math.round(Math.min(40, Math.max(14, r + 4))) });
    have.add(b.name);
    ids.add(id);
  }
  return out;
}
