// Fetches the spatial references used by spatial-check.mjs into scripts/.cache (gitignored):
//  - Cuyahoga County 2025 spring (leaf-off) orthophoto, 0.5 m rows, stitched from 2x2 exports over the build BOX
//  - USGS 3DEP 1 m bare-earth DEM (lidar), float32, same BOX on a 1 m-row grid
// Both are exported in EPSG:4326 with square-degree pixels so pixel (c, r) maps linearly to lon/lat over BOX.
// usage: node scripts/spatial-ref.mjs
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

export const BOX = { s: 41.4962, n: 41.5168, w: -81.6165, e: -81.5958 }; // keep in step with build-campus.mjs
const HERE = dirname(fileURLToPath(import.meta.url)), CDIR = join(HERE, ".cache");
export const ORTHO = join(CDIR, "cuyahoga-2025spring-ortho.png"), DEM = join(CDIR, "3dep-dem-f32.tif"), FOOTPRINTS = join(CDIR, "cuyahoga-2023-footprints.geojson");
export const ORTHO_ROWS = 4576;
// the DEM runs 0.0005 deg (~40-55 m) past BOX so the terrain grid and its smoothing never sample off the edge
export const DEM_BOX = { s: BOX.s - 0.0005, n: BOX.n + 0.0005, w: BOX.w - 0.0005, e: BOX.e + 0.0005 }, DEM_ROWS = Math.round((DEM_BOX.n - DEM_BOX.s) * 111000);
export const gridOf = (rows) => ({ rows, cols: Math.round((rows * (BOX.e - BOX.w)) / (BOX.n - BOX.s)) });

async function get(url, tries = 4) {
  for (let k = 0; k < tries; k++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "campus-game-map-builder/1.0 (one-off build, cached)" } });
      const b = Buffer.from(await r.arrayBuffer());
      if (r.ok && (b[0] === 0x89 || b[0] === 0x49 || b[0] === 0x4d)) return b;
      console.log("  bad response", r.status, b.subarray(0, 200).toString());
    } catch (e) { console.log("  " + e.message); }
    await new Promise((ok) => setTimeout(ok, 3000 * (k + 1)));
  }
  throw new Error("fetch failed " + url);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(CDIR, { recursive: true });
  if (!existsSync(ORTHO)) {
    const { cols, rows } = gridOf(ORTHO_ROWS), hc = cols / 2, hr = rows / 2;
    const parts = [];
    for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
      const c0 = Math.round(tx * hc), c1 = Math.round((tx + 1) * hc), r0 = ty * hr, r1 = (ty + 1) * hr;
      const w = BOX.w + ((BOX.e - BOX.w) * c0) / cols, e = BOX.w + ((BOX.e - BOX.w) * c1) / cols;
      const n = BOX.n - ((BOX.n - BOX.s) * r0) / rows, s = BOX.n - ((BOX.n - BOX.s) * r1) / rows;
      const url = `https://gis.cuyahogacounty.gov/server/rest/services/IMAGERY/2025SpringAerial/MapServer/export?bbox=${w},${s},${e},${n}&bboxSR=4326&imageSR=4326&size=${c1 - c0},${r1 - r0}&format=png24&dpi=96&f=image`;
      console.log("ortho tile", tx, ty);
      parts.push({ input: await get(url), left: c0, top: r0 });
    }
    await sharp({ create: { width: cols, height: rows, channels: 3, background: "#000" } }).composite(parts).png().toFile(ORTHO);
    console.log("wrote", ORTHO, cols, rows);
  }
  await ensureFootprints();
  await ensureDem();
}

// Cuyahoga County 2023 building footprints (photogrammetric, with a height field in metres) over BOX, as GeoJSON.
export async function ensureFootprints() {
  if (existsSync(FOOTPRINTS)) return;
  mkdirSync(CDIR, { recursive: true });
  {
    const url = `https://gis.cuyahogacounty.gov/server/rest/services/Hosted/2023_Building_Footprints/FeatureServer/0/query?where=1%3D1&geometry=${BOX.w - 0.001},${BOX.s - 0.001},${BOX.e + 0.001},${BOX.n + 0.001}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=objectid,height&outSR=4326&returnZ=false&f=geojson`;
    const r = await fetch(url);
    const j = await r.json();
    if (!j.features || j.exceededTransferLimit) throw new Error("footprints: bad or truncated response");
    writeFileSync(FOOTPRINTS, JSON.stringify(j));
    console.log("wrote", FOOTPRINTS, j.features.length);
  }
}

// USGS 3DEP bare earth (1 m lidar DEM in Cuyahoga County) over DEM_BOX, float32 GeoTIFF, ~1 m rows / ~0.75 m columns.
export async function ensureDem() {
  if (existsSync(DEM)) return;
  mkdirSync(CDIR, { recursive: true });
  const B = DEM_BOX, rows = DEM_ROWS, cols = Math.round((rows * (B.e - B.w)) / (B.n - B.s));
  const url = `https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox=${B.w},${B.s},${B.e},${B.n}&bboxSR=4326&imageSR=4326&size=${cols},${rows}&format=tiff&pixelType=F32&noDataInterpretation=esriNoDataMatchAny&interpolation=RSP_BilinearInterpolation&f=image`;
  writeFileSync(DEM, await get(url));
  console.log("wrote", DEM, cols, rows);
}

// Reads the DEM: { cols, rows, h, at(lat, lon) bilinear, mean(lat, lon, rLat, rLon) box mean over +-r degrees }.
export async function readDem() {
  const { data, info } = await sharp(DEM).raw({ depth: "float" }).toBuffer({ resolveWithObject: true });
  const all = new Float32Array(data.buffer, data.byteOffset, info.width * info.height * info.channels);
  const h = info.channels === 1 ? all : all.filter((_, i) => i % info.channels === 0), cols = info.width, rows = info.height, B = DEM_BOX;
  for (const v of h) if (!(v > -100 && v < 1000)) throw new Error("3DEP DEM has no-data cells: delete " + DEM + " and refetch");
  const fx = (lon) => ((lon - B.w) / (B.e - B.w)) * cols - 0.5, fy = (lat) => ((B.n - lat) / (B.n - B.s)) * rows - 0.5;
  const at = (lat, lon) => {
    const x = fx(lon), y = fy(lat), i = Math.max(0, Math.min(cols - 2, Math.floor(x))), j = Math.max(0, Math.min(rows - 2, Math.floor(y)));
    const u = Math.max(0, Math.min(1, x - i)), v = Math.max(0, Math.min(1, y - j));
    return (h[j * cols + i] * (1 - u) + h[j * cols + i + 1] * u) * (1 - v) + (h[(j + 1) * cols + i] * (1 - u) + h[(j + 1) * cols + i + 1] * u) * v;
  };
  const mean = (lat, lon, rLat, rLon) => {
    const i0 = Math.max(0, Math.round(fx(lon - rLon))), i1 = Math.min(cols - 1, Math.round(fx(lon + rLon))), j0 = Math.max(0, Math.round(fy(lat + rLat))), j1 = Math.min(rows - 1, Math.round(fy(lat - rLat)));
    let s = 0, n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { s += h[j * cols + i]; n++; }
    return n ? s / n : at(lat, lon);
  };
  const inside = (lat, lon) => lat > B.s && lat < B.n && lon > B.w && lon < B.e;
  return { cols, rows, h, at, mean, inside };
}
