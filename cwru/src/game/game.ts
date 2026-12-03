// TEMPORARY (ui agent): re-exports the mock so page.tsx runs. The integrator replaces this file with the real game.
// page.tsx also uses an optional `startBackdrop(host)` export for the title-screen fly-over, if present.
export { startGame, startBackdrop } from "./game-mock";
