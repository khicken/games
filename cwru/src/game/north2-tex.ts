// Textures for the hand-built halls north of Euclid.
import * as THREE from "three";

let shingle: THREE.CanvasTexture | null = null;
/** Overlapping stainless-steel panels (4 m square): brushed, each a shade different, dark seams. */
export function shingleTex() {
  if (shingle) return shingle;
  const S = 256, c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d")!;
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const R = 10, N = 3, h = S / R, w = S / N;
  for (let j = 0; j < R; j++)
    for (let i = -1; i < N; i++) {
      const v = 205 + Math.floor(r() * 50), x0 = i * w + (j % 2) * w * 0.5, y0 = j * h;
      for (const dx of [0, S]) {
        const gr = x.createLinearGradient(0, y0, 0, y0 + h);
        gr.addColorStop(0, `rgb(${v},${v},${v})`);
        gr.addColorStop(1, `rgb(${v - 22},${v - 22},${v - 20})`);
        x.fillStyle = gr;
        x.fillRect(x0 + dx, y0, w, h);
        x.fillStyle = "rgba(40,44,50,.55)";
        x.fillRect(x0 + dx, y0 + h - 1.5, w, 1.5);
        x.fillStyle = "rgba(40,44,50,.4)";
        x.fillRect(x0 + dx, y0, 1.2, h);
      }
    }
  shingle = new THREE.CanvasTexture(c);
  shingle.wrapS = shingle.wrapT = THREE.RepeatWrapping;
  shingle.colorSpace = THREE.SRGBColorSpace;
  shingle.anisotropy = 8;
  return shingle;
}
