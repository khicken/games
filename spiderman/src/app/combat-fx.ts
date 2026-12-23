import type { HudState } from "./contracts";

// Hit marks for the HUD: combat writes screen positions, ui-hud reads them by seq.
export type HitMark = { seq: number; x: number; y: number; text: string; kind: "hit" | "heavy" | "block" | "ko" };

export const HIT_MARKS = 8;

// Swing release ring and spider-sense: game.ts writes them every frame, ui-hud draws them without a React render.
export const timingCue = { swing: 0, sense: null as HudState["sense"] };
export const hitMarks = { seq: 0, list: Array.from({ length: HIT_MARKS }, (): HitMark => ({ seq: 0, x: 0, y: 0, text: "", kind: "hit" })) };

export const pushHitMark = (x: number, y: number, text: string, kind: HitMark["kind"]) => {
  const m = hitMarks.list[hitMarks.seq % HIT_MARKS];
  m.seq = ++hitMarks.seq;
  m.x = x;
  m.y = y;
  m.text = text;
  m.kind = kind;
};

// The Rhino grab's one timed press: bosses writes it each frame, ui-hud draws it. Times are seconds into the grab.
export const grabCue = { on: false, missed: false, t: 0, len: 3.2, from: 1.7, to: 2.4 };
