// Draws what campus.ts contains (building outlines, pavement ribbons, stairs) on top of the newest county aerial, so the
// two can be compared by eye. node scripts/place-overlay.mjs name x0 z0 x1 z1 [paths] [2026_Spring] -> shots/place/name.png
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import sharp from "sharp";
const { CAMPUS } = await import("../src/game/data/campus.ts");
const O = CAMPUS.origin;
const K = { MX: 83490.97, MZ: 111063.63 }; // campus-geo.mjs metersPerDeg
export async function aerial(x0, z0, x1, z1, W, H, layer = "2026_Fall_Aerial") {
  const b = [O.lon + x0 / K.MX, O.lat - z1 / K.MZ, O.lon + x1 / K.MX, O.lat - z0 / K.MZ].map((v) => v.toFixed(7)).join(",");
  // the server stretches the box to the picture's aspect, so ask for square degree pixels and resize
  const RW = Math.min(2600, W), RH = Math.round((RW * (z1 - z0) / K.MZ) / ((x1 - x0) / K.MX));
  const u = `https://gis.cuyahogacounty.gov/server/rest/services/IMAGERY/${layer}/MapServer/export?bbox=${b}&bboxSR=4326&imageSR=4326&size=${RW},${RH}&format=jpgpng&f=image`;
  const f = "scripts/.cache/air-" + createHash("md5").update(u).digest("hex").slice(0, 12) + ".img";
  if (!existsSync(f)) writeFileSync(f, Buffer.from(await (await fetch(u)).arrayBuffer()));
  return sharp(readFileSync(f)).resize(W, H, { fit: "fill" }).removeAlpha().png().toBuffer();
}
export function overlay(x0, z0, x1, z1, W, H, o = {}) {
  const X = (x) => (((x - x0) / (x1 - x0)) * W).toFixed(1), Z = (z) => (((z - z0) / (z1 - z0)) * H).toFixed(1), k = W / (x1 - x0);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`;
  const inn = (p) => p.some(([x, z]) => x > x0 - 20 && x < x1 + 20 && z > z0 - 20 && z < z1 + 20);
  if (o.paths) CAMPUS.paths.forEach((p, i) => { if (inn(p.pts)) s += `<polyline points="${p.pts.map((q) => X(q[0]) + "," + Z(q[1])).join(" ")}" fill="none" stroke="${p.kind === "road" ? "#f80" : p.kind === "steps" ? "#f0f" : p.kind === "service" ? "#fc6" : "#0ff"}" stroke-opacity=".45" stroke-width="${(p.width * k).toFixed(1)}"/>`; });
  for (const b of CAMPUS.buildings) if (inn(b.poly)) {
    s += `<polygon points="${b.poly.map((q) => X(q[0]) + "," + Z(q[1])).join(" ")}" fill="none" stroke="#f00" stroke-width="1.5"/>`;
    if (o.labels !== false) { const c = b.poly.reduce((a, q) => [a[0] + q[0] / b.poly.length, a[1] + q[1] / b.poly.length], [0, 0]); s += `<text x="${X(c[0])}" y="${Z(c[1])}" font-size="10" font-family="Arial" fill="#ff0" stroke="#000" stroke-width="2" paint-order="stroke" text-anchor="middle">${b.height.toFixed(0)} ${b.id.slice(0, 1)}${b.id.slice(-4)}</text>`; }
  }
  return s + "</svg>";
}
if (process.argv[1].endsWith("place-overlay.mjs")) {
  const [n, a, b, c, d, ...r] = process.argv.slice(2), [x0, z0, x1, z1] = [a, b, c, d].map(Number);
  const W = 1900, H = Math.round((W * (z1 - z0)) / (x1 - x0));
  mkdirSync("shots/place", { recursive: true });
  const base = await aerial(x0, z0, x1, z1, W, H, r.includes("spring") ? "2026_Spring_Aerial" : undefined);
  await sharp(base).composite([{ input: Buffer.from(overlay(x0, z0, x1, z1, W, H, { paths: r.includes("paths"), labels: !r.includes("nolabels") })) }]).png().toFile(`shots/place/${n}.png`);
}
