// Fetches Cuyahoga County orthophotos (free public service, gis.cuyahogacounty.gov) for the map box at 0.5 m, in the
// game's x/z frame, into scripts/.cache/ortho-<name>.png (gitignored). Used by lidar-trees.mjs to read each crown's
// fall colour, evergreen-ness and whether it is still standing. Pixel (i, j) is x = minX + (i + .5) * .5, z likewise.
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { metersPerDeg } from "./campus-geo.mjs";

const CACHE = join(dirname(fileURLToPath(import.meta.url)), ".cache");
const O = { lat: 41.50402, lon: -81.60813 }, M = metersPerDeg(O.lat);
import { IMG } from "./tree-imagery-grid.mjs";
const R = 6378137, RAD = Math.PI / 180;
const mx = (x) => (O.lon + x / M.lon) * RAD * R;
const my = (z) => Math.log(Math.tan(Math.PI / 4 + ((O.lat - z / M.lat) * RAD) / 2)) * R;
const LAYERS = process.argv.length > 2 ? process.argv.slice(2) : ["2026_Fall_Aerial", "2025_Fall_Aerial", "2023FallAerial", "2026_Spring_Aerial", "2025SpringAerial"];
mkdirSync(CACHE, { recursive: true });
for (const name of LAYERS) {
  const out = join(CACHE, `ortho-${name}.png`);
  if (existsSync(out)) continue;
  const NX = 2, NY = 2, tw = IMG.w / NX, th = IMG.h / NY, parts = [];
  for (let b = 0; b < NY; b++)
    for (let a = 0; a < NX; a++) {
      const x0 = IMG.minX + a * tw * IMG.px, x1 = x0 + tw * IMG.px, z0 = IMG.minZ + b * th * IMG.px, z1 = z0 + th * IMG.px;
      const u = `https://gis.cuyahogacounty.gov/server/rest/services/IMAGERY/${name}/MapServer/export?bbox=${mx(x0)},${my(z1)},${mx(x1)},${my(z0)}&bboxSR=102100&imageSR=102100&size=${tw},${th}&format=png24&f=image`;
      const r = await fetch(u, { headers: { "User-Agent": "campus-map-builder/1.0" } });
      const t = r.headers.get("content-type");
      if (!r.ok || !/image/.test(t)) throw new Error(`${name} ${r.status} ${t} ${(await r.text()).slice(0, 200)}`);
      parts.push({ input: Buffer.from(await r.arrayBuffer()), left: a * tw, top: b * th });
    }
  await sharp({ create: { width: IMG.w, height: IMG.h, channels: 3, background: "#000" } }).composite(parts).removeAlpha().png().toFile(out);
  console.log(out);
}
