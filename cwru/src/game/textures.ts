// Shared canvas textures. No image files: everything is drawn once on a canvas and cached.
// Every texture tiles (RepeatWrapping) and is meant for world-space UVs: uv = worldPos / tex.userData.meters.
// Use worldUV(geometry, meters) to write such UVs onto a merged BufferGeometry.
// Call only in the browser (needs document). Textures are shared: never dispose() them per mesh.

import * as THREE from "three";

type Ctx = CanvasRenderingContext2D;
const cache = new Map<string, THREE.CanvasTexture>();

// Deterministic RNG so textures look the same every load.
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function make(key: string, size: number, meters: number, draw: (g: Ctx, n: number, r: () => number) => void, srgb = true): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  draw(g, size, rng(key.length * 7919 + key.charCodeAt(0) * 31));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.userData.meters = meters;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  cache.set(key, t);
  return t;
}

// Speckle noise drawn tileably (wraps around edges).
function speckle(g: Ctx, n: number, r: () => number, count: number, size: number, colors: string[], alpha: number) {
  g.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    const x = r() * n,
      y = r() * n,
      s = size * (0.4 + r());
    g.fillStyle = colors[(r() * colors.length) | 0];
    for (const dx of [0, -n, n]) for (const dy of [0, -n, n]) if (x + dx > -s && x + dx < n + s && y + dy > -s && y + dy < n + s) g.fillRect(x + dx, y + dy, s, s);
  }
  g.globalAlpha = 1;
}

// Soft tileable blotches for large-scale tone variation.
function blotch(g: Ctx, n: number, r: () => number, count: number, rad: number, color: string, alpha: number) {
  for (let i = 0; i < count; i++) {
    const x = r() * n,
      y = r() * n,
      rr = rad * (0.5 + r());
    for (const dx of [0, -n, n])
      for (const dy of [0, -n, n]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rr);
        gr.addColorStop(0, color);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = alpha;
        g.fillStyle = gr;
        g.fillRect(x + dx - rr, y + dy - rr, rr * 2, rr * 2);
      }
  }
  g.globalAlpha = 1;
}

/**
 * Mown lawn. One tile = 8 m. Olive-green like the lawns in campus photos (bluegrass / rye with clover and a little
 * dry thatch), not a saturated cartoon green: dense fine strokes, clover clumps, drier and lusher patches.
 */
export function grassTexture(): THREE.CanvasTexture {
  return make("grass3", 512, 8, (g, n, r) => {
    g.fillStyle = "#66843c";
    g.fillRect(0, 0, n, n);
    blotch(g, n, r, 22, 80, "rgba(150,158,80,1)", 0.2); // drier, yellower patches
    blotch(g, n, r, 16, 70, "rgba(46,78,36,1)", 0.24); // lusher, darker patches
    blotch(g, n, r, 40, 12, "rgba(66,100,50,1)", 0.35); // clover clumps
    // blades: small fans of fine strokes with a darker base and a lighter tip
    const cols = ["#4f6f30", "#5c7c36", "#7a9446", "#8a9e52", "#6a8a3c", "#97985a"];
    for (let i = 0; i < 4200; i++) {
      const x = r() * n, y = r() * n, k = 3 + ((r() * 4) | 0), L = 3 + r() * 4.5;
      const c = cols[(r() * cols.length) | 0];
      for (const dx of [0, -n, n])
        for (const dy of [0, -n, n]) {
          const xx = x + dx, yy = y + dy;
          if (xx < -12 || xx > n + 12 || yy < -12 || yy > n + 12) continue;
          g.strokeStyle = "rgba(38,54,26,0.3)";
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(xx - 2.5, yy + 1);
          g.lineTo(xx + 2.5, yy + 1);
          g.stroke();
          g.strokeStyle = c;
          g.lineWidth = 0.9;
          g.globalAlpha = 0.8;
          g.beginPath();
          for (let b = 0; b < k; b++) {
            const a = -Math.PI / 2 + (b / (k - 1) - 0.5) * 1.3 + (r() - 0.5) * 0.3;
            g.moveTo(xx, yy);
            g.lineTo(xx + Math.cos(a) * L, yy + Math.sin(a) * L);
          }
          g.stroke();
          g.globalAlpha = 1;
        }
    }
    speckle(g, n, r, 900, 1.4, ["#b0b070", "#3e5a26", "#c2b47a"], 0.4); // straw and shadow flecks
  });
}

/** Concrete sidewalk with expansion joints every 1.5 m. One tile = 3 m. */
export function pathTexture(): THREE.CanvasTexture {
  return make("path2", 256, 3, (g, n, r) => {
    g.fillStyle = "#b9b4aa";
    g.fillRect(0, 0, n, n);
    blotch(g, n, r, 10, 50, "rgba(150,145,135,1)", 0.35);
    for (const [x, y, k] of [[0, 0, 0.07], [n / 2, n / 2, 0.04], [0, n / 2, 0.01]]) {
      g.fillStyle = `rgba(80,76,70,${k})`; // no two slabs were poured the same day
      g.fillRect(x, y, n / 2, n / 2);
    }
    speckle(g, n, r, 3000, 1.3, ["#a29d93", "#cfcac0", "#8f8a80"], 0.5);
    g.strokeStyle = "rgba(74,70,64,0.36)";
    g.lineWidth = 2;
    for (const p of [0, n / 2]) {
      g.beginPath();
      g.moveTo(p + 1, 0);
      g.lineTo(p + 1, n);
      g.moveTo(0, p + 1);
      g.lineTo(n, p + 1);
      g.stroke();
    }
  });
}

/** Red-brick paver path (herringbone-ish running bond), like the Case Quad walks. One tile = 2 m. */
export function brickPathTexture(): THREE.CanvasTexture {
  return make("brickpath2", 256, 2, (g, n, r) => {
    g.fillStyle = "#5c4a40";
    g.fillRect(0, 0, n, n);
    const bw = n / 10,
      bh = n / 20;
    for (let row = 0; row < 20; row++)
      for (let col = -1; col < 11; col++) {
        const x = col * bw + (row % 2 ? bw / 2 : 0),
          y = row * bh;
        const v = r();
        const c = v < 0.3 ? [132, 80, 64] : v < 0.55 ? [112, 70, 58] : v < 0.8 ? [142, 94, 76] : v < 0.92 ? [94, 64, 56] : [134, 112, 96];
        const k = 0.9 + r() * 0.2;
        g.fillStyle = `rgb(${(c[0] * k) | 0},${(c[1] * k) | 0},${(c[2] * k) | 0})`;
        g.fillRect(x + 1, y + 1, bw - 2, bh - 2);
      }
    speckle(g, n, r, 1200, 1.2, ["#3c2a22", "#b07a60"], 0.3);
  });
}

/**
 * Asphalt. One tile = 6 m. Weathered city asphalt is a light warm grey (albedo ~0.15), not black: Euclid and the
 * campus drives photograph near (125,125,120) in sun. Light aggregate, darker tar-sealed cracks and patches.
 */
export function asphaltTexture(): THREE.CanvasTexture {
  return make("asphalt3", 512, 6, (g, n, r) => {
    g.fillStyle = "#73706a";
    g.fillRect(0, 0, n, n);
    blotch(g, n, r, 10, 110, "rgba(78,77,76,1)", 0.35); // darker, newer patches
    blotch(g, n, r, 8, 90, "rgba(140,138,132,1)", 0.18); // sun-bleached wear
    speckle(g, n, r, 16000, 1.1, ["#8a8884", "#55544f", "#9a978f", "#48474a", "#77746e"], 0.55); // aggregate
    // tar-sealed cracks
    g.strokeStyle = "rgba(34,34,36,0.55)";
    g.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      let x = r() * n,
        y = r() * n;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x += (r() - 0.5) * 24;
        y += (r() - 0.5) * 24;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
}

/** Wall brick (running bond, mortar lines). One tile = 2.4 m (about 32 courses). For buildings. */
export function brickTexture(tone: "red" | "tan" | "brown" = "red"): THREE.CanvasTexture {
  const base = tone === "red" ? [150, 70, 52] : tone === "tan" ? [190, 160, 120] : [118, 78, 58];
  return make("brick-" + tone, 512, 2.4, (g, n, r) => {
    g.fillStyle = tone === "tan" ? "#cfc6b4" : "#bdb4a6";
    g.fillRect(0, 0, n, n);
    const rows = 32,
      cols = 8,
      bh = n / rows,
      bw = n / cols;
    for (let row = 0; row < rows; row++)
      for (let col = -1; col <= cols; col++) {
        const x = col * bw + (row % 2 ? bw / 2 : 0),
          y = row * bh;
        const k = 0.82 + r() * 0.3;
        g.fillStyle = `rgb(${Math.min(255, base[0] * k) | 0},${Math.min(255, base[1] * k) | 0},${Math.min(255, base[2] * k) | 0})`;
        g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      }
    speckle(g, n, r, 2500, 1.2, ["rgba(0,0,0,0.6)", "rgba(255,255,255,0.4)"], 0.25);
    blotch(g, n, r, 6, 120, "rgba(40,30,25,1)", 0.12);
  });
}

/** Dressed sandstone / limestone blocks (Adelbert, Amasa, Severance look). One tile = 3 m. */
export function stoneTexture(tone: "sand" | "grey" | "white" = "sand"): THREE.CanvasTexture {
  const base = tone === "sand" ? [196, 178, 146] : tone === "grey" ? [160, 158, 152] : [222, 216, 204];
  return make("stone-" + tone, 512, 3, (g, n, r) => {
    g.fillStyle = "#8a8378";
    g.fillRect(0, 0, n, n);
    const rows = 8,
      bh = n / rows;
    for (let row = 0; row < rows; row++) {
      let x = row % 2 ? -bh * 0.7 : 0;
      while (x < n) {
        const w = bh * (1.4 + r() * 1.4);
        const k = 0.88 + r() * 0.18;
        g.fillStyle = `rgb(${Math.min(255, base[0] * k) | 0},${Math.min(255, base[1] * k) | 0},${Math.min(255, base[2] * k) | 0})`;
        g.fillRect(x + 1.5, row * bh + 1.5, w - 3, bh - 3);
        if (x + w > n) {
          g.fillRect(x - n + 1.5, row * bh + 1.5, w - 3, bh - 3);
        }
        x += w;
      }
    }
    speckle(g, n, r, 4000, 1.3, ["rgba(90,80,70,1)", "rgba(240,235,225,1)"], 0.18);
    blotch(g, n, r, 8, 100, "rgba(60,55,50,1)", 0.12);
  });
}

/** Plaza flagstone pavers (square slabs). One tile = 4 m. */
export function plazaTexture(): THREE.CanvasTexture {
  return make("plaza", 256, 4, (g, n, r) => {
    g.fillStyle = "#7f7a72";
    g.fillRect(0, 0, n, n);
    const k = 4,
      s = n / k;
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k; j++) {
        const v = 0.85 + r() * 0.2;
        g.fillStyle = `rgb(${(178 * v) | 0},${(170 * v) | 0},${(158 * v) | 0})`;
        g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
      }
    speckle(g, n, r, 2500, 1.2, ["#8c867c", "#d2ccc2"], 0.35);
  });
}

/** Fresh snow: bright white with soft blue hollows. One tile = 10 m. */
export function snowTexture(): THREE.CanvasTexture {
  return make("snow2", 256, 10, (g, n, r) => {
    g.fillStyle = "#f4f7fb";
    g.fillRect(0, 0, n, n);
    blotch(g, n, r, 14, 50, "rgba(205,218,240,1)", 0.35);
    speckle(g, n, r, 2500, 0.8, ["#ffffff", "#e4ebf5"], 0.35);
  });
}

/** Leaf litter / mulch under trees and in planting beds. One tile = 4 m. */
export function dirtTexture(): THREE.CanvasTexture {
  return make("litter", 256, 4, (g, n, r) => {
    g.fillStyle = "#6b4a32";
    g.fillRect(0, 0, n, n);
    blotch(g, n, r, 10, 40, "rgba(50,34,22,1)", 0.35);
    // fallen leaves: small warm ellipses
    const cols = ["#a8562a", "#c47a32", "#8a4a2a", "#b99038", "#7a3a22"];
    for (let i = 0; i < 1400; i++) {
      const x = r() * n, y = r() * n;
      g.fillStyle = cols[(r() * cols.length) | 0];
      g.globalAlpha = 0.85;
      g.beginPath();
      g.ellipse(x, y, 2 + r() * 2.5, 1.2 + r() * 1.2, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
}

/** Generic greyscale noise (linear, not sRGB) for roughness / detail. One tile = 4 m. */
export function noiseTexture(): THREE.CanvasTexture {
  return make(
    "noise",
    256,
    4,
    (g, n, r) => {
      g.fillStyle = "#808080";
      g.fillRect(0, 0, n, n);
      blotch(g, n, r, 20, 50, "rgba(255,255,255,1)", 0.2);
      blotch(g, n, r, 20, 50, "rgba(0,0,0,1)", 0.2);
      speckle(g, n, r, 4000, 1, ["#000", "#fff"], 0.15);
    },
    false,
  );
}

/**
 * Write world-space UVs into a geometry: horizontal faces get (x, z) / meters, vertical faces get
 * (along-wall, y) / meters, picked per vertex from the normal. Call after the geometry is in world space.
 */
export function worldUV(geo: THREE.BufferGeometry, meters: number): THREE.BufferGeometry {
  const p = geo.getAttribute("position") as THREE.BufferAttribute;
  let nrm = geo.getAttribute("normal") as THREE.BufferAttribute | undefined;
  if (!nrm) {
    geo.computeVertexNormals();
    nrm = geo.getAttribute("normal") as THREE.BufferAttribute;
  }
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const nx = Math.abs(nrm.getX(i)),
      ny = Math.abs(nrm.getY(i)),
      nz = Math.abs(nrm.getZ(i));
    let u: number, v: number;
    if (ny >= nx && ny >= nz) {
      u = x;
      v = z;
    } else if (nx >= nz) {
      u = z;
      v = y;
    } else {
      u = x;
      v = y;
    }
    uv[i * 2] = u / meters;
    uv[i * 2 + 1] = v / meters;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}
