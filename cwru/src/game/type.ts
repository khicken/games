// Lettering for everything drawn on a canvas (building names, blade signs, banners). The web fonts are loaded by
// app/layout.tsx under CSS variables; canvases need the resolved family name, so it is read from the page once.
//
//   ui     Cabin: a humanist sans, the closest free match to CWRU's Arizona Sans
//   head   Newsreader: the closest free match to Arizona Text
//   block  Rokkitt: the heavy slab on the banners in Veale

export type Face = "ui" | "head" | "block";
const VAR: Record<Face, string> = { ui: "--f-ui", head: "--f-head", block: "--f-block" };
const FALLBACK: Record<Face, string> = { ui: "Arial, sans-serif", head: "Georgia, serif", block: "Georgia, serif" };
const cache: Partial<Record<Face, string>> = {};

export function face(f: Face): string {
  const hit = cache[f];
  if (hit) return hit;
  if (typeof document === "undefined") return FALLBACK[f];
  const v = getComputedStyle(document.documentElement).getPropertyValue(VAR[f]).trim();
  if (!v) return FALLBACK[f];
  return (cache[f] = `${v}, ${FALLBACK[f]}`);
}

/** Maps an old family string (Georgia, Helvetica, ...) to the CWRU lettering. */
export function campusFace(family?: string): string {
  return face(!family || /georgia|times/i.test(family) ? "head" : "ui");
}

/** Waits until the canvas faces are usable, so signs are not painted in the fallback. Never rejects or hangs. */
export function loadFaces(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  const want = (["ui", "head", "block"] as Face[]).flatMap((f) => [document.fonts.load(`700 24px ${face(f)}`), document.fonts.load(`500 24px ${face(f)}`)]);
  return Promise.race([Promise.all(want).then(() => {}), new Promise<void>((r) => setTimeout(r, 2500))]).catch(() => {});
}
