// Building-attached street details: the one
// atlas mesh that draws every text sign (landmark names included).
import { campusFace } from "./type";
import * as THREE from "three";
import type { XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import type { Kit } from "./buildings-kit";
import { pointIn } from "./buildings-shape";
import { colBox, nearestOnPath, signAt } from "./landmarks-kit";
import { ATLAS_W, freeCanvas, packSigns, signPx } from "./sign-pack";

export function buildStreetDetails(k: Kit) {
  buildSignAtlas(k);
}

// ------------------------------------------------------------------------------------------------
// Sign atlas: every Sign becomes one row of a canvas; one mesh, one draw call.
// ------------------------------------------------------------------------------------------------
function buildSignAtlas(k: Kit) {
  if (!k.signs.length) return;
  const AW = ATLAS_W;
  // one cell per different sign (doors share theirs), its pixels by the sign's real height
  const cellOf = new Map<string, number>(), size: { w: number; h: number }[] = [];
  const cells = k.signs.map((s) => {
    const h = signPx(Math.hypot(s.corners[3][0] - s.corners[0][0], s.corners[3][1] - s.corners[0][1], s.corners[3][2] - s.corners[0][2]));
    const key = JSON.stringify([h, s.aspect, s.bg, s.color, s.lines]);
    let i = cellOf.get(key);
    if (i === undefined) cellOf.set(key, (i = size.push({ w: Math.min(AW, Math.round(h * s.aspect)), h }) - 1));
    return i;
  });
  const { at, height } = packSigns(size);
  const c = document.createElement("canvas");
  c.width = AW;
  c.height = height;
  const g = c.getContext("2d")!;
  const pos: number[] = [], uv: number[] = [], nor: number[] = [];
  k.signs.forEach((s, i) => {
    const { w, h: RH } = size[cells[i]];
    const [x0, y0] = at[cells[i]];
    g.save();
    g.translate(x0, 0);
    g.beginPath();
    g.rect(0, y0, w, RH);
    g.clip();
    g.fillStyle = s.bg;
    g.fillRect(0, y0, w, RH);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = s.color;
    for (const l of s.lines) {
      let size = l.size * RH;
      const fam = campusFace(l.family);
      g.font = `${l.weight ?? "500"} ${size}px ${fam}`;
      const mw = g.measureText(l.text).width;
      if (mw > w * 0.92) {
        size *= (w * 0.92) / mw;
        g.font = `${l.weight ?? "500"} ${size}px ${fam}`;
      }
      if (l.text.length > 3) {
        // letter spacing look for engraved caps
        g.fillText(l.text, w / 2, y0 + l.y * RH);
      } else g.fillText(l.text, w / 2, y0 + l.y * RH);
    }
    g.restore();
    const u0 = (x0 + 0.5) / AW, u1 = (x0 + w - 0.5) / AW, v0 = 1 - (y0 + RH - 0.5) / c.height, v1 = 1 - (y0 + 0.5) / c.height;
    const [a, b, cc, d] = s.corners;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const P = [a, b, cc, a, cc, d], U = [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]];
    for (let j = 0; j < 6; j++) {
      pos.push(P[j][0], P[j][1], P[j][2]);
      nor.push(nx, ny, nz);
      uv.push(U[j][0], U[j][1]);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  freeCanvas(t);
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = "bld-signs";
  mesh.receiveShadow = true;
  mesh.userData.glow = 0.35;
  k.extra.push(mesh);
}
