// Amasa Stone Chapel (Henry Vaughan, 1911), from photographs: grey-cream limestone, a steep grey slate roof between
// parapet gables, big traceried windows, two cross gables and a side aisle at the quad end, and the tall north-west
// tower: arched doorway, twin belfry lancets, pierced parapet and corner pinnacles.
import type { Building, XZ } from "./contracts";
import { Frame, type V3 } from "./buildings-geo";
import { walls, type Kit } from "./buildings-kit";
import { polyColliders } from "./buildings-shape";
import { heroDoor } from "./doors";
import { landmarkDoor } from "./interiors-doors";
import { fit, windowQ } from "./landmarks-kit";
import { doorLight } from "./landmarks-quad-kit";

const LIME = "#d3cab8", TRIM = "#e6dfcf", SLATE = "#f2dcba";

export function amasaChapel(k: Kit, b: Building) {
  const f = fit(k, b), W = k.world, g = k.g.ashlar;
  // local -z out toward Euclid, z into the chapel, +x to the left of somebody facing the front; origin under the front gable
  const A = new Frame(-91.9, 0, -119.6, Math.atan2(0.711, 0.703));
  const Q = W.heightAt(-97.5, -118.5), base = f.lo - 0.6;
  const EAVE = Q + 13.6, RIDGE = Q + 21;
  const at = (F: Frame, x: number, z: number, turn: number) => { const p = F.p(x, 0, z); return new Frame(p[0], 0, p[2], F.yaw + turn); };

  // --- gothic pieces -----------------------------------------------------------------------------
  const arc = (w: number, n = 6): [number, number][] => {
    const out: [number, number][] = []; // left spring -> apex -> right spring, equilateral pointed arch
    for (let i = 0; i <= n; i++) { const t = Math.PI - ((Math.PI / 3) * i) / n; out.push([w / 2 + w * Math.cos(t), w * Math.sin(t)]); }
    for (let i = n - 1; i >= 0; i--) { const t = Math.PI - ((Math.PI / 3) * i) / n; out.push([-(w / 2 + w * Math.cos(t)), w * Math.sin(t)]); }
    return out;
  };
  /** A pointed opening on plane lz: glass (or dark louvres / wood), mullions with small pointed heads, moulded surround. */
  const pointed = (F: Frame, xc: number, w: number, y0: number, ys: number, lz: number, o: { lights?: number; fill?: string; hood?: number; proud?: number; sill?: boolean } = {}) => {
    const pts = arc(w), z = lz - 0.04, ox = -F.s, oz = -F.c, lights = o.lights ?? 1, proud = o.proud ?? 0.16, hd = o.hood ?? 0.28;
    if (o.fill) k.g.dark.setCol(o.fill).quadOut(F.p(xc - w / 2, y0, z), F.p(xc + w / 2, y0, z), F.p(xc + w / 2, ys, z), F.p(xc - w / 2, ys, z), ox, 0, oz);
    else for (let i = 0; i < lights; i++) windowQ(k, F, xc - w / 2 + (w * i) / lights, xc - w / 2 + (w * (i + 1)) / lights, y0, ys, z);
    const gg = o.fill ? k.g.dark.setCol(o.fill) : k.g.window.setCol("#ffffff");
    for (let i = 0; i + 1 < pts.length; i++) gg.triOut(F.p(xc + pts[i][0], ys + pts[i][1], z), F.p(xc + pts[i + 1][0], ys + pts[i + 1][1], z), F.p(xc, ys, z), ox, 0, oz, [0.02, 0.1, 0.06, 0.2, 0.1, 0.1]);
    // surround: face and inner reveal
    g.setCol(TRIM);
    const line: [number, number][] = [[-w / 2, y0 - ys], ...pts, [w / 2, y0 - ys]];
    const outp: [number, number][] = [[-w / 2 - hd, y0 - ys], ...arc(w + 2 * hd), [w / 2 + hd, y0 - ys]];
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, c, d, e] = [line[i], line[i + 1], outp[i + 1], outp[i]];
      g.setCol(TRIM).quadOut(F.p(xc + a[0], ys + a[1], lz - proud), F.p(xc + c[0], ys + c[1], lz - proud), F.p(xc + d[0], ys + d[1], lz - proud), F.p(xc + e[0], ys + e[1], lz - proud), ox, 0, oz);
      const mx = -(a[0] + c[0]) / 2, my = (w * 0.3) - (a[1] + c[1]) / 2;
      g.setCol(LIME, 0.8).quadOut(F.p(xc + a[0], ys + a[1], lz - proud), F.p(xc + c[0], ys + c[1], lz - proud), F.p(xc + c[0], ys + c[1], z), F.p(xc + a[0], ys + a[1], z), mx * F.c, my, -mx * F.s);
      g.setCol(LIME, 0.9).quadOut(F.p(xc + e[0], ys + e[1], lz - proud), F.p(xc + d[0], ys + d[1], lz - proud), F.p(xc + d[0], ys + d[1], lz), F.p(xc + e[0], ys + e[1], lz), -mx * F.c, -my, mx * F.s);
    }
    if (o.sill !== false) F.box(g.setCol(TRIM), xc, y0 - 0.22, lz - 0.08, w + 2 * hd + 0.2, 0.24, 0.36);
    // mullions, and a small pointed arch over every light
    const bw = w / lights, bar = (x0: number, yy0: number, x1: number, yy1: number, t: number) => {
      const l = Math.hypot(x1 - x0, yy1 - yy0), nx = (-(yy1 - yy0) / l) * t * 0.5, ny = ((x1 - x0) / l) * t * 0.5, zz = z - 0.07;
      g.setCol(TRIM).quadOut(F.p(x0 + nx, yy0 + ny, zz), F.p(x1 + nx, yy1 + ny, zz), F.p(x1 - nx, yy1 - ny, zz), F.p(x0 - nx, yy0 - ny, zz), ox, 0, oz);
    };
    const roofAt = (x: number) => { const X = Math.abs(x) + w / 2; return X >= w ? 0 : Math.sqrt(w * w - X * X); };
    if (lights > 1)
      for (let i = 0; i < lights; i++) {
        const xl = -w / 2 + bw * i;
        if (i) bar(xc + xl, y0, xc + xl, ys + roofAt(xl), 0.12);
        const a2 = arc(bw, 3), yy = ys - bw * 0.35;
        for (let j = 0; j + 1 < a2.length; j++) bar(xc + xl + bw / 2 + a2[j][0], yy + a2[j][1], xc + xl + bw / 2 + a2[j + 1][0], yy + a2[j + 1][1], 0.1);
      }
    if (lights > 3)
      for (const s of [-1, 1]) {
        // the two big sub-arches of the tracery
        const a3 = arc(w / 2, 4), cx = (s * w) / 4;
        for (let j = 0; j + 1 < a3.length; j++) bar(xc + cx + a3[j][0], ys + 0.1 + a3[j][1] * 0.95, xc + cx + a3[j + 1][0], ys + 0.1 + a3[j + 1][1] * 0.95, 0.15);
      }
  };
  /** A stepped buttress: tiers of [top, depth] with sloped weatherings. */
  const butt = (F: Frame, x: number, w: number, lz: number, y0: number, tiers: [number, number][]) => {
    let y = y0;
    for (let i = 0; i < tiers.length; i++) {
      const [top, d] = tiers[i], nd = tiers[i + 1]?.[1] ?? 0, rise = (d - nd) * 1.5;
      F.box(g.setCol(LIME, 0.97), x, y, lz - d / 2, w, top - y, d);
      g.setCol(TRIM).quadOut(F.p(x - w / 2, top, lz - d), F.p(x + w / 2, top, lz - d), F.p(x + w / 2, top + rise, lz - nd), F.p(x - w / 2, top + rise, lz - nd), -F.s, 1, -F.c);
      for (const s of [-1, 1]) g.setCol(LIME, 0.94).triOut(F.p(x + (s * w) / 2, top, lz - d), F.p(x + (s * w) / 2, top + rise, lz - nd), F.p(x + (s * w) / 2, top, lz - nd), F.c * s, 0, -F.s * s);
      y = top;
    }
  };
  /** Gabled block: walls, slate roof along local z of F, parapet gables at the ends asked for. */
  const gabled = (F: Frame, hw: number, z0: number, z1: number, yE: number, yR: number, ends: number[]) => {
    F.box(g.setCol(LIME), 0, base, (z0 + z1) / 2, hw * 2, yE - base, z1 - z0);
    const sl = k.g.slate, t = Math.hypot(hw, yR - yE);
    for (const s of [-1, 1]) sl.setCol(SLATE).quadOut(F.p(s * (hw + 0.25), yE - 0.15, z0), F.p(s * (hw + 0.25), yE - 0.15, z1), F.p(0, yR, z1), F.p(0, yR, z0), F.c * s, 1, -F.s * s, [0, 0, z1 - z0, 0, z1 - z0, t, 0, t]);
    for (const s of [-1, 1]) F.box(g.setCol(TRIM), s * (hw + 0.05), yE - 0.5, (z0 + z1) / 2, 0.35, 0.4, z1 - z0); // gutter
    for (const z of ends) {
      const sg = z === z0 ? -1 : 1, zo = z + sg * 0.02, zi = z - sg * 0.55, up = 0.6, hx = hw + 0.15, ye = yE - 0.1;
      g.setCol(LIME).triOut(F.p(-hx, ye, zo), F.p(hx, ye, zo), F.p(0, yR + up, zo), F.s * sg, 0, F.c * sg, [0, 0, 2 * hx, 0, hx, yR - yE]);
      g.setCol(LIME).triOut(F.p(-hx, ye + 0.3, zi), F.p(hx, ye + 0.3, zi), F.p(0, yR + up, zi), -F.s * sg, 0, -F.c * sg);
      for (const s of [-1, 1]) g.setCol(TRIM).quadOut(F.p(s * (hx + 0.1), ye, zo + sg * 0.12), F.p(0, yR + up + 0.12, zo + sg * 0.12), F.p(0, yR + up + 0.12, zi), F.p(s * (hx + 0.1), ye, zi), F.c * s, 1, -F.s * s);
      for (const s of [-1, 1]) g.setCol(TRIM).quadOut(F.p(s * (hx + 0.1), ye, zo + sg * 0.12), F.p(0, yR + up + 0.12, zo + sg * 0.12), F.p(0, yR + up - 0.25, zo + sg * 0.12), F.p(s * (hx + 0.1), ye - 0.4, zo + sg * 0.12), F.s * sg, 0, F.c * sg);
      // cross on the point
      F.box(g.setCol(TRIM), 0, yR + up, z - sg * 0.2, 0.2, 1.3, 0.2);
      F.box(g.setCol(TRIM), 0, yR + up + 0.75, z - sg * 0.2, 0.8, 0.2, 0.2);
    }
  };

  // --- nave and chancel, 45 m long
  const HW = 6.4, D = 44.9;
  gabled(A, HW, 0, D, EAVE, RIDGE, [0, D]);
  const L = at(A, HW, 0, -Math.PI / 2), R = at(A, -HW, 0, Math.PI / 2), B = at(A, 0, D, Math.PI);
  // left wall frame: which way its local x runs along the nave
  const along = (F: Frame) => { const p = F.p(1, 0, 0), q = A.p(0, 0, 1); return Math.sign((p[0] - F.ox) * (q[0] - A.ox) + (p[2] - F.oz) * (q[2] - A.oz)); };
  const out = (F: Frame, x: number) => { const o = F.p(0, 0, -1), p = A.p(x, 0, 0); return (o[0] - F.ox) * (p[0] - A.ox) + (o[2] - F.oz) * (p[2] - A.oz) > 0; };
  const LF = out(L, 1) ? L : at(A, HW, 0, Math.PI / 2), RF = out(R, -1) ? R : at(A, -HW, 0, -Math.PI / 2), la = along(LF), ra = along(RF);
  for (const [F, s] of [[LF, la], [RF, ra]] as const) {
    F.box(g.setCol(TRIM), (s * D) / 2, Q + 4.6, -0.08, D, 0.25, 0.25);
    F.box(g.setCol(LIME, 0.95), (s * D) / 2, base, -0.12, D, Q + 1 - base, 0.3);
  }
  for (const z of [2.9, 7.2, 11.4, 15.6, 19.8, 24, 28.2]) pointed(LF, la * z, 2.2, Q + 5.6, Q + 9.2, 0, { lights: 2, hood: 0.35, proud: 0.2 });
  for (const z of [9.2, 19, 22, 26.2, 30.3]) butt(LF, la * (z - (z === 19 ? 1.2 : 0)), 0.9, 0, base, [[Q + 5, 1], [Q + 10.5, 0.6]]);
  for (const z of [5.1, 13.6]) butt(LF, la * z, 0.9, 0, z < 10 ? base : Q + 7.2, z < 10 ? [[Q + 5, 1], [Q + 10.5, 0.6]] : [[Q + 10.5, 0.6]]);
  for (const z of [11.4, 15.6, 19.8, 24, 28.2]) pointed(RF, ra * z, 2, Q + 9.5, Q + 10.9, 0, { lights: 2 });
  for (const z of [41.8]) for (const [F, s] of [[LF, la], [RF, ra]] as const) pointed(F, s * z, 2.2, Q + 6.4, Q + 9.6, 0, { lights: 2, proud: 0.2 });
  for (const [F, s] of [[LF, la], [RF, ra]] as const) {
    butt(F, s * 44.3, 1.1, 0, base, [[Q + 6, 1.4], [Q + 11.5, 0.8]]);
    butt(F, s * 0.6, 1.1, 0, base, [[Q + 6, 1.4], [Q + 11.5, 0.8]]);
  }

  // --- front gable
  pointed(A, 0, 5.3, Q + 5.6, Q + 9.8, 0, { lights: 5, hood: 0.5, proud: 0.3 });
  A.box(g.setCol(TRIM), 0, Q + 5, -0.1, HW * 2, 0.3, 0.35);
  for (const x of [-1.7, 1.7]) pointed(A, x, 0.5, Q + 2.2, Q + 3.2, 0, { hood: 0.14 });
  pointed(A, 0, 0.8, Q + 16.9, Q + 18, 0, { hood: 0.18 });
  butt(A, 5.9, 1.1, 0, base, [[Q + 6, 1.3], [Q + 12, 0.8]]);
  A.box(g.setCol(LIME, 0.95), 0, base, -0.12, HW * 2, Q + 1 - base, 0.3);
  // --- quad gable
  pointed(B, 0, 5.2, Q + 6.4, Q + 10.8, 0, { lights: 5, hood: 0.5, proud: 0.3 });
  B.box(g.setCol(TRIM), 0, Q + 5.7, -0.1, HW * 2, 0.3, 0.35);
  pointed(B, 0, 0.9, Q + 17.3, Q + 18.3, 0, { hood: 0.18 });
  for (const x of [-5.9, 5.9]) butt(B, x, 1.1, 0, base, [[Q + 6, 1.3], [Q + 12, 0.8]]);

  // --- side aisle (right), cross gables, porch
  const lean = (x0: number, x1: number, z0: number, z1: number, yo: number, yi: number) => {
    A.box(g.setCol(LIME), (x0 + x1) / 2, base, (z0 + z1) / 2, Math.abs(x1 - x0), yo - base, z1 - z0);
    k.g.slate.setCol(SLATE).quadOut(A.p(x0, yo, z0), A.p(x0, yo, z1), A.p(x1, yi, z1), A.p(x1, yi, z0), (x0 - x1) * A.c, 4, -(x0 - x1) * A.s, [0, 0, z1 - z0, 0, z1 - z0, 4.5, 0, 4.5]);
    for (const z of [z0, z1]) g.setCol(LIME).triOut(A.p(x0, yo, z), A.p(x1, yo, z), A.p(x1, yi, z), (z === z0 ? -1 : 1) * A.s, 0, (z === z0 ? -1 : 1) * A.c);
    A.box(g.setCol(TRIM), x0, yo - 0.35, (z0 + z1) / 2, 0.4, 0.4, z1 - z0);
  };
  lean(-10.4, -HW, 8.9, 33.4, Q + 6.6, Q + 9.1);
  const AI = new Frame(...(A.p(-10.4, 0, 0) as V3), RF.yaw);
  for (const z of [13.4, 17.6, 21.8, 26, 30.2]) {
    pointed(AI, ra * z, 1.5, Q + 2.4, Q + 4.1, 0, { lights: 2 });
    butt(AI, ra * (z - 2.1), 0.8, 0, base, [[Q + 3.6, 0.8], [Q + 5.6, 0.4]]);
  }
  const cross = (sg: number, z0: number, z1: number, reach: number, yE: number, yR: number) => {
    // local z of this frame runs from the nave wall outward
    const p = A.p(sg * (HW - 1.5), 0, (z0 + z1) / 2);
    const F = new Frame(p[0], 0, p[2], sg > 0 ? LF.yaw + Math.PI : RF.yaw + Math.PI);
    gabled(F, (z1 - z0) / 2, 0, reach + 1.5, yE, yR, [reach + 1.5]);
    return new Frame(...(A.p(sg * (HW + reach), 0, (z0 + z1) / 2) as V3), sg > 0 ? LF.yaw : RF.yaw);
  };
  const tl = cross(1, 32.4, 39.3, 4.1, Q + 8.8, Q + 13.6);
  pointed(tl, 0, 2.4, Q + 6, Q + 8, 0, { lights: 3, hood: 0.35 });
  for (const x of [-3.1, 3.1]) butt(tl, x, 0.8, 0, base, [[Q + 5, 0.9], [Q + 7.6, 0.5]]);
  const tr = cross(-1, 33.4, 39, 7.2, Q + 8.4, Q + 12.6);
  pointed(tr, 0, 1.9, Q + 4, Q + 6.2, 0, { lights: 2, hood: 0.3 });
  const po = cross(1, 12.6, 17.5, 3.1, Q + 5.6, Q + 9);
  for (const x of [-2.1, 2.1]) butt(po, x, 0.7, 0, base, [[Q + 3.4, 0.7], [Q + 5, 0.4]]);
  pointed(po, la * 0.7, 2.2, Q + 3.5, Q + 3.7, 0, { hood: 0.4, proud: 0.2, fill: "#4a2c22", sill: false });

  // --- flying buttresses over the aisle at the quad end
  for (const [F, s] of [[LF, la]] as const) {
    const z = 41.2, x = s * z, zo = -2.9;
    F.box(g.setCol(LIME), x, base, zo, 1, Q + 8 - base, 1.6);
    F.box(g.setCol(TRIM), x, Q + 8, zo, 1.3, 0.35, 1.9);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const q = (j: number): [number, number] => { const t = j / n; return [zo + 0.7 + (2.2 - 0) * t, Q + 6.4 + 3.2 * Math.sqrt(1 - (1 - t) ** 2)]; };
      const [z0, y0] = q(i), [z1, y1] = q(i + 1);
      for (const e of [-0.35, 0.35]) g.setCol(LIME).quadOut(F.p(x + e, y0, z0), F.p(x + e, y1, z1), F.p(x + e, Q + 8 + (z1 - zo) * 0.9, z1), F.p(x + e, Q + 8 + (z0 - zo) * 0.9, z0), F.c * Math.sign(e), 0, -F.s * Math.sign(e));
      g.setCol(TRIM).quadOut(F.p(x - 0.4, Q + 8 + (z0 - zo) * 0.9, z0), F.p(x + 0.4, Q + 8 + (z0 - zo) * 0.9, z0), F.p(x + 0.4, Q + 8 + (z1 - zo) * 0.9, z1), F.p(x - 0.4, Q + 8 + (z1 - zo) * 0.9, z1), 0, 1, 0);
    }
  }

  // --- the tower -----------------------------------------------------------------------------------
  const H = 4.25, TX = -10.7, TZ = 4.3, TOP = Q + 29.4;
  A.box(g.setCol(LIME), TX, base, TZ, 2 * H, TOP - base, 2 * H);
  const tp = A.p(TX, 0, TZ);
  for (let i = 0; i < 4; i++) {
    const F = new Frame(tp[0], 0, tp[2], A.yaw + (i * Math.PI) / 2);
    const inside = i === 1 || i === 3 ? F.p(0, 0, -1) : null; // the side that meets the nave has no lower windows
    const nave = !!inside && (inside[0] - tp[0]) * A.c - (inside[2] - tp[2]) * A.s > 0;
    for (const x of [-3.7, 3.7]) butt(F, x, 1.25, -H, base, [[Q + 8, 1.15], [Q + 15, 0.95], [Q + 20, 0.7], [Q + 27, 0.4]]);
    for (const [y, o] of [[14.9, 0.14], [19.4, 0.14], [27.8, 0.22]]) F.box(g.setCol(TRIM), 0, Q + y, -H - o / 2, 2 * H, 0.32, o + 0.1);
    F.box(g.setCol(LIME, 0.95), 0, base, -H - 0.1, 2 * H, Q + 1 - base, 0.24);
    pointed(F, 0, 1.3, Q + 16, Q + 17.3, -H, { lights: 2, hood: 0.32, proud: 0.22 });
    for (const x of [-1.5, 1.5]) {
      pointed(F, x, 1.75, Q + 22.8, Q + 25.8, -H, { lights: 2, fill: "#2b2825", hood: 0.3, proud: 0.26 });
      for (let y = 23; y < 25.7; y += 0.45) F.box(g.setCol("#6f6a62"), x, Q + y, -H - 0.06, 1.6, 0.08, 0.06);
      // blind panels below
      for (const e of [-0.8, 0, 0.8]) F.box(g.setCol(TRIM), x + e, Q + 19.9, -H - 0.06, 0.14, 2.7, 0.14);
    }
    if (i === 0) {
      for (const [w, pr] of [[4.6, 0.5], [3.8, 0.35]] as const) {
        const line: [number, number][] = [[-w / 2, -8.4], ...arc(w), [w / 2, -8.4]], outp: [number, number][] = [[-w / 2 - 0.42, -8.4], ...arc(w + 0.84), [w / 2 + 0.42, -8.4]];
        for (let j = 0; j + 1 < line.length; j++) {
          const V = (p: [number, number], z: number) => F.p(p[0], Q + 8.4 + p[1], z);
          g.setCol(TRIM).quadOut(V(line[j], -H - pr), V(line[j + 1], -H - pr), V(outp[j + 1], -H - pr), V(outp[j], -H - pr), -F.s, 0, -F.c);
          const mx = -(line[j][0] + line[j + 1][0]) / 2;
          g.setCol(LIME, 0.82).quadOut(V(line[j], -H - pr), V(line[j + 1], -H - pr), V(line[j + 1], -H), V(line[j], -H), mx * F.c, line[j][1] < 0 ? 0 : -1, -mx * F.s);
        }
      }
      pointed(F, 0, 2.3, Q + 6, Q + 8.2, -H, { lights: 3, hood: 0.28, proud: 0.2 });
      F.box(g.setCol(TRIM), 0, Q + 4.9, -H - 0.1, 3.6, 0.7, 0.3);
      // red-brown oak doors under a pointed head
      pointed(F, 0, 2.2, Q + 2.4, Q + 2.75, -H, { fill: "#5a2f22", hood: 0.35, proud: 0.3, sill: false });
      heroDoor(k, F, 0, Q, -H - 0.06, "wood2", 2.2, "#d9d2c2");
      doorLight(k, F, 0, Q + 3.4, -H - 0.9, 2.5, "#ffd8a0");
      landmarkDoor(k, F, b, 0, -H - 0.15, Q);
    } else if (!nave) pointed(F, 0, 1.5, Q + 6, Q + 9, -H, { lights: 2, hood: 0.3, proud: 0.2 });
    // pierced parapet with stepped merlons
    F.box(g.setCol(TRIM), 0, TOP, -H + 0.2, 2 * H - 0.6, 0.3, 0.5);
    for (let x = -3.1; x <= 3.11; x += 0.62) F.box(g.setCol(LIME), x, TOP + 0.3, -H + 0.2, 0.26, 0.9, 0.3);
    F.box(g.setCol(TRIM), 0, TOP + 1.2, -H + 0.2, 2 * H - 0.6, 0.28, 0.5);
    for (const x of [-2.2, 0, 2.2]) F.box(g.setCol(LIME), x, TOP + 1.45, -H + 0.2, 1.15, x ? 0.7 : 1, 0.42);
    F.box(g.setCol(LIME), 0, TOP - 1.4, -H - 0.1, 0.5, 4.2, 0.5);
    spire(F, 0, -H - 0.1, 0.3, TOP + 2.8, 1.5);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = TX + sx * (H - 0.35), z = TZ + sz * (H - 0.35);
      A.box(g.setCol(LIME), x, Q + 26, z, 1.5, TOP + 1.6 - Q - 26, 1.5);
      A.box(g.setCol(LIME, 1.02), x, TOP + 1.5, z, 1.1, 3, 1.1);
      for (const e of [-0.45, 0.45]) for (const h of [-0.45, 0.45]) spire(A, x + e, z + h, 0.22, TOP + 4.2, 1.1);
      A.box(g.setCol(TRIM), x, TOP + 4.4, z, 1.35, 0.2, 1.35);
      spire(A, x, z, 0.5, TOP + 4.6, 3);
    }
  function spire(F: Frame, x: number, z: number, r: number, y: number, h: number) {
    const ap = F.p(x, y + h, z), c = [F.p(x - r, y, z - r), F.p(x + r, y, z - r), F.p(x + r, y, z + r), F.p(x - r, y, z + r)], m = F.p(x, y, z);
    for (let i = 0; i < 4; i++) { const a = c[i], d = c[(i + 1) % 4]; g.setCol(TRIM).triOut(a, d, ap, (a[0] + d[0]) / 2 - m[0], 0.3, (a[2] + d[2]) / 2 - m[2]); }
  }

  // --- low plinth walls on the surveyed outline (vestry corners), and colliders
  walls(g.setCol(LIME, 0.96), f.outer, base, Q + 3.4, 0, null);
  for (const c of polyColliders(f.outer, undefined, f.lo - 1, EAVE, 0.6)) k.colliders.push(c);
  const tw = [[-H, -H], [H, -H], [H, H], [-H, H]].map(([x, z]) => { const p = A.p(TX + x, 0, TZ + z); return [p[0], p[2]] as XZ; });
  for (const c of polyColliders(tw, undefined, EAVE, TOP + 1.5, 0.8)) k.colliders.push(c);
}
