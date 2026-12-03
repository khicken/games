// Top-down SVG/PNG preview of src/game/data/campus.ts for eyeballing the data. Writes shots/world/map.png
// Usage: node scripts/preview-campus.mjs [x0 z0 x1 z1]
import { writeFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const { CAMPUS: C } = await import("../src/game/data/campus.ts");
const [x0, z0, x1, z1] = process.argv.length > 5 ? process.argv.slice(2, 6).map(Number) : [C.bounds.minX, C.bounds.minZ, C.bounds.maxX, C.bounds.maxZ];
const W = 1600, S = W / (x1 - x0), Hh = Math.round((z1 - z0) * S);
const P = (x, z) => `${((x - x0) * S).toFixed(1)},${((z - z0) * S).toFixed(1)}`;
const AC = { grass: "#7fae5c", water: "#4a8fd0", parking: "#999", plaza: "#d8cfbf", wood: "#3f7a3a", sports: "#c97c4c", garden: "#a9c77a" };
const PC = { footway: "#eee", road: "#555", major: "#333", service: "#777", steps: "#f80", cycleway: "#6af", rail: "#a55" };
let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}"><rect width="100%" height="100%" fill="#c8d4b0"/>`;
// terrain shading
const t = C.terrain;
for (let j = 0; j < t.rows; j += 2) for (let i = 0; i < t.cols; i += 2) {
  const h = t.h[j * t.cols + i], v = Math.max(0, Math.min(255, 128 + h * 3)) | 0;
  s += `<rect x="${((C.bounds.minX + i * t.step - x0) * S).toFixed(1)}" y="${((C.bounds.minZ + j * t.step - z0) * S).toFixed(1)}" width="${(2 * t.step * S + 0.5).toFixed(1)}" height="${(2 * t.step * S + 0.5).toFixed(1)}" fill="rgb(${v},${v},${v})" opacity="0.35"/>`;
}
for (const a of C.areas) s += `<polygon points="${a.poly.map(([x, z]) => P(x, z)).join(" ")}" fill="${AC[a.kind]}" opacity="0.8"/>`;
for (const p of C.paths) s += `<polyline points="${p.pts.map(([x, z]) => P(x, z)).join(" ")}" stroke="${PC[p.kind]}" stroke-width="${Math.max(0.6, p.width * S)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
for (const b of C.buildings) s += `<polygon points="${b.poly.map(([x, z]) => P(x, z)).join(" ")}" fill="${b.landmark ? "#c33" : b.kind === "house" ? "#b98" : "#887"}" stroke="#333" stroke-width="0.5" opacity="0.9"/>`;
for (const tr of C.trees) s += `<circle cx="${((tr.x - x0) * S).toFixed(1)}" cy="${((tr.z - z0) * S).toFixed(1)}" r="${Math.max(0.8, 2 * S)}" fill="${tr.kind === "conifer" ? "#063" : "#3a2"}"/>`;
for (const p of C.props) s += `<circle cx="${((p.x - x0) * S).toFixed(1)}" cy="${((p.z - z0) * S).toFixed(1)}" r="${Math.max(0.8, 0.8 * S)}" fill="${p.kind === "lamp" ? "#fd0" : p.kind === "bench" ? "#840" : "#f0f"}"/>`;
for (const z of C.zones) s += `<circle cx="${((z.x - x0) * S).toFixed(1)}" cy="${((z.z - z0) * S).toFixed(1)}" r="${z.r * S}" fill="none" stroke="#00f" stroke-dasharray="4 3"/><text x="${((z.x - x0) * S).toFixed(1)}" y="${((z.z - z0) * S).toFixed(1)}" font-size="13" font-family="sans-serif" fill="#008" text-anchor="middle" font-weight="bold">${z.name.replace("&", "&amp;")}</text>`;
s += `<circle cx="${((C.spawn.x - x0) * S)}" cy="${((C.spawn.z - z0) * S)}" r="5" fill="red"/></svg>`;
mkdirSync("shots/world", { recursive: true });
writeFileSync("shots/world/map.svg", s);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const pg = await b.newPage({ viewport: { width: W, height: Hh } });
await pg.setContent(s);
await pg.screenshot({ path: process.argv[6] || "shots/world/map.png" });
await b.close();
console.log("ok", W, Hh);
