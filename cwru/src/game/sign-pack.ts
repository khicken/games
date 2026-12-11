// Layout for the sign atlases (world-street.ts, landmarks-street.ts). Sign texture memory is width x height x 4 bytes
// plus mips, so: shelves are packed tight, the height is whatever is needed, and a sign gets only the pixels its
// physical size can show.

import type * as THREE from "three";

export const ATLAS_W = 2048;

/** Row height in texels for a sign `metres` tall: about 140 px/m, as sharp as the old 128 px rows at reading distance. */
export const signPx = (metres: number) => (metres <= 0.46 ? 64 : metres <= 0.72 ? 96 : 128);

/** Shelf-pack rectangles into an ATLAS_W wide sheet, tallest first. Returns each one's corner, and the height used. */
export function packSigns(list: { w: number; h: number }[], gap = 4): { at: [number, number][]; height: number } {
  const order = list.map((_, i) => i).sort((a, b) => list[b].h - list[a].h || list[b].w - list[a].w);
  const shelves: { x: number; y: number; h: number }[] = [];
  const at: [number, number][] = new Array(list.length);
  let height = 0;
  for (const i of order) {
    const { w, h } = list[i];
    let s = shelves.find((q) => q.h === h && q.x + w <= ATLAS_W);
    if (!s) {
      s = { x: 0, y: height, h };
      shelves.push(s);
      height += h + gap;
    }
    at[i] = [s.x, s.y];
    s.x += w + gap;
  }
  return { at, height: Math.max(4, Math.ceil(height / 4) * 4) };
}

/** Drop a canvas texture's canvas once it is on the GPU (tens of MB each). Only for textures rebuilt with the stage. */
export function freeCanvas(t: THREE.CanvasTexture) {
  t.onUpdate = () => {
    const c = t.image as HTMLCanvasElement;
    c.width = c.height = 1;
    t.onUpdate = null;
  };
}
