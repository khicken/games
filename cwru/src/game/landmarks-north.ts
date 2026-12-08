// Landmark additions north of Euclid (facades-north audit, docs/map-audit2-facades-north.md).
// isebBrick: the Susi Interdisciplinary Research Building (ISEB) is not all glass. The 2023 renderings and the
// construction banner show dark taupe brick volumes with tall punched windows at the ends of each long facade,
// framing the glass curtain wall between them. landmarks.ts builds the glass building first, then calls this.
import type { Building, XZ } from "./contracts";
import { band, cap, walls, type Kit } from "./buildings-kit";
import { offset, polyColliders, signedArea } from "./buildings-shape";
import { facadeTex } from "./buildings-tex";
import { fit } from "./landmarks-kit";

export function isebBrick(k: Kit, b: Building) {
  const f = fit(k, b);
  const FL = 4.4, top = f.hi + FL * 5; // as iseb() in landmarks.ts
  const y0 = f.hi + FL - 0.5; // above the glass lobby floor
  const fac = facadeTex("punched");
  const brick = k.g.punched.setCol("#9a8c84");
  const trim = k.g.plain.setCol("#3a3634");
  for (let i = 0; i < f.outer.length; i++) {
    const a = f.outer[i], c = f.outer[(i + 1) % f.outer.length];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L < 16) continue;
    const dx = (c[0] - a[0]) / L, dz = (c[1] - a[1]) / L, nx = dz, nz = -dx; // outward normal of a positive ring
    const seg = Math.min(14, L * 0.3);
    for (const [t0, t1] of [[0, seg], [L - seg, L]]) {
      // a brick volume 1.1 m proud of the curtain wall (clear of the metal fins), full height above the lobby
      const p = (t: number, o: number): XZ => [a[0] + dx * t + nx * o, a[1] + dz * t + nz * o];
      let ring: XZ[] = [p(t0, -0.2), p(t1, -0.2), p(t1, 1.1), p(t0, 1.1)];
      if (signedArea(ring) < 0) ring = ring.reverse();
      walls(brick, ring, y0, top + 1.4, y0, fac, t0);
      cap(trim, ring, undefined, top + 1.4);
      cap(trim, ring, undefined, y0, false); // soffit
      // dark metal coping band at the top
      const o = offset(ring, 0.08);
      walls(trim, o, top + 1.0, top + 1.6, 0, null);
      band(trim, ring, o, top + 1.6, true);
      for (const cl of polyColliders(ring, undefined, y0, top + 1.6, 0.9)) k.colliders.push(cl);
    }
  }
}
