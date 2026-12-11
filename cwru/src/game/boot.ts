// Entry point for the page: loads the game code (three.js, campus data, everything) as a separate chunk, so the menu
// is on screen and clickable while it downloads.

import type { Game, GameOptions } from "./contracts";
import type { Backdrop } from "./game";
import { setLoad } from "./loading";

const game = () => import("./game");

// start the download as soon as the page's own script runs
if (typeof window !== "undefined") void game().catch(() => {});

export async function startGame(host: HTMLElement, opts: GameOptions): Promise<Game> {
  return (await game()).startGame(host, opts);
}

export async function startBackdrop(host: HTMLElement): Promise<Backdrop> {
  setLoad(0.02, "Opening the map");
  return (await game()).startBackdrop(host);
}
