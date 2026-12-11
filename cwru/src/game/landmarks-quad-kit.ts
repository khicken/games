// The Case Quad halls' old kit: now the shared one (building-kit.ts). Import from there in new code. Here `win` is the
// set-back window (recessedWin there) and a wall is always taken from a positive ring.
export { recessedWin as win } from "./building-kit";
export { wallAt, edgeNear, sameEdge, bare, panel, wallRing, profile, flatTop, quadGlass, finishQuadGlass, pane, paneSide, glassFront, railing, letters, textSign, doorLight } from "./building-kit";
export type { Wall, Hole } from "./building-kit";
