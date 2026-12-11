// Survey references for the placement pipeline, fetched once into scripts/.cache (gitignored) and small enough in their
// reduced form to commit, so the build is repeatable with the services down:
//  - Cuyahoga County land cover 2017 (UVM Spatial Analysis Lab, LiDAR + ortho + county vector planimetrics): a class per
//    0.3 m pixel, with road / other paved / building also known under tree canopy. Used for curb-to-curb widths.
//    https://gis.cuyahogacounty.gov/server/rest/services/CCPC/Cuyahoga_LandCover_2017/MapServer
//  - ODOT TIMS road inventory: roadway (curb to curb) width in feet per street section.
//    https://tims.dot.state.oh.us/ags/rest/services/Roadway_Information/Road_Inventory/MapServer/0
//  - Cuyahoga County right of way lines (tax map): public street edge, used by the audit only.
//    https://gis.cuyahogacounty.gov/server/rest/services/CCFO/Rights_of_Way_and_Platted_Centerlines/FeatureServer/23
// Pixel (c, r) maps linearly to lon / lat over BOX (EPSG:4326), as in spatial-ref.mjs.
// usage: node scripts/placement-ref.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { BOX } from "./spatial-ref.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), CDIR = join(HERE, ".cache");
export const LANDCOVER = join(CDIR, "cuyahoga-landcover-2017.png"), ROADINV = join(CDIR, "odot-road-inventory.json"), ROW = join(CDIR, "cuyahoga-row.geojson");
export const LC_ROWS = 7632, LC_COLS = Math.round((LC_ROWS * (BOX.e - BOX.w)) / (BOX.n - BOX.s)); // 0.30 m rows, 0.225 m columns
/** Land cover classes as stored (grey value) in LANDCOVER. */
export const LC = { none: 0, grass: 1, soil: 2, water: 3, building: 4, road: 5, paved: 6, treeVeg: 7, treeBuilding: 8, treeRoad: 9, treePaved: 10 };
const COLORS = {}; // filled from the service legend

async function buf(url, tries = 4) {
  for (let k = 0; k < tries; k++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "campus-game-map-builder/1.0 (one-off build, cached)" } });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      console.log("  bad response", r.status);
    } catch (e) { console.log("  " + e.message); }
    await new Promise((ok) => setTimeout(ok, 3000 * (k + 1)));
  }
  throw new Error("fetch failed " + url);
}
const CC = "https://gis.cuyahogacounty.gov/server/rest/services";

export async function ensureLandcover() {
  if (existsSync(LANDCOVER)) return;
  mkdirSync(CDIR, { recursive: true });
  // legend colours -> class
  const leg = JSON.parse((await buf(`${CC}/CCPC/Cuyahoga_LandCover_2017/MapServer/legend?f=json`)).toString()).layers[0].legend;
  const order = [/^Grass/, /^Bare/, /^Water/, /^Buildings/, /^Roads/, /^Other Paved/, /over Veg/, /over Building/, /over Road/, /over Other/];
  for (const l of leg) {
    const k = order.findIndex((re) => re.test(l.label)) + 1;
    const { data, info } = await sharp(Buffer.from(l.imageData, "base64")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const o = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 3;
    COLORS[(data[o] << 16) | (data[o + 1] << 8) | data[o + 2]] = k;
  }
  const out = new Uint8Array(LC_ROWS * LC_COLS);
  let unknown = 0;
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const c0 = Math.round((tx * LC_COLS) / 2), c1 = Math.round(((tx + 1) * LC_COLS) / 2), r0 = (ty * LC_ROWS) / 2, r1 = ((ty + 1) * LC_ROWS) / 2;
    const w = BOX.w + ((BOX.e - BOX.w) * c0) / LC_COLS, e = BOX.w + ((BOX.e - BOX.w) * c1) / LC_COLS;
    const n = BOX.n - ((BOX.n - BOX.s) * r0) / LC_ROWS, s = BOX.n - ((BOX.n - BOX.s) * r1) / LC_ROWS;
    console.log("land cover tile", tx, ty);
    const png = await buf(`${CC}/CCPC/Cuyahoga_LandCover_2017/MapServer/export?bbox=${w},${s},${e},${n}&bboxSR=4326&imageSR=4326&size=${c1 - c0},${r1 - r0}&format=png32&transparent=true&layers=show:1&dpi=96&f=image`);
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== c1 - c0 || info.height !== r1 - r0) throw new Error("land cover tile size " + info.width + "x" + info.height);
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      const o = (y * info.width + x) * 4;
      if (data[o + 3] < 128) continue;
      const k = COLORS[(data[o] << 16) | (data[o + 1] << 8) | data[o + 2]];
      if (k === undefined) unknown++; else out[(r0 + y) * LC_COLS + c0 + x] = k;
    }
  }
  console.log("  unknown colours:", unknown);
  await sharp(Buffer.from(out), { raw: { width: LC_COLS, height: LC_ROWS, channels: 1 } }).png({ compressionLevel: 9 }).toFile(LANDCOVER);
  console.log("wrote", LANDCOVER, LC_COLS, LC_ROWS);
}

export async function ensureRoadInventory() {
  if (existsSync(ROADINV)) return;
  const f = "STREET_PREFIX_DIR_CD,STREET_NAME,STREET_SUFFIX_CD,LANES_NBR,LANE_WIDTH_NBR,ROADWAY_WIDTH,SURFACE_WIDTH_LEFT,SURFACE_WIDTH_RIGHT,MEDIAN_WIDTH_NBR";
  const b = await buf(`https://tims.dot.state.oh.us/ags/rest/services/Roadway_Information/Road_Inventory/MapServer/0/query?where=1%3D1&geometry=${BOX.w},${BOX.s},${BOX.e},${BOX.n}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=${f}&returnGeometry=true&f=json`);
  if (!JSON.parse(b.toString()).features) throw new Error("road inventory: bad response");
  writeFileSync(ROADINV, b);
}
export async function ensureRow() {
  if (existsSync(ROW)) return;
  const b = await buf(`${CC}/CCFO/Rights_of_Way_and_Platted_Centerlines/FeatureServer/23/query?where=1%3D1&geometry=${BOX.w},${BOX.s},${BOX.e},${BOX.n}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=objectid&f=geojson`);
  const j = JSON.parse(b.toString());
  if (!j.features) throw new Error("ROW: bad response");
  writeFileSync(ROW, b);
}

/** Reads the land cover raster: at(lat, lon) -> class. */
export async function readLandcover() {
  const { data, info } = await sharp(LANDCOVER).greyscale().raw().toBuffer({ resolveWithObject: true });
  const cols = info.width, rows = info.height, ch = info.channels;
  return {
    cols, rows, data, ch,
    at(lat, lon) {
      const c = Math.floor(((lon - BOX.w) / (BOX.e - BOX.w)) * cols), r = Math.floor(((BOX.n - lat) / (BOX.n - BOX.s)) * rows);
      return c < 0 || r < 0 || c >= cols || r >= rows ? 0 : data[(r * cols + c) * ch];
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await ensureLandcover();
  await ensureRoadInventory();
  await ensureRow();
  const lc = await readLandcover(), n = {};
  for (let i = 0; i < lc.cols * lc.rows; i++) n[lc.data[i * lc.ch]] = (n[lc.data[i * lc.ch]] || 0) + 1;
  console.log(n, "ROW lines", JSON.parse(readFileSync(ROW, "utf8")).features.length, "road inventory", JSON.parse(readFileSync(ROADINV, "utf8")).features.length);
}
