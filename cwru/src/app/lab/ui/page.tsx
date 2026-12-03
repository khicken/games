"use client";

// UI lab (ui agent): the full UI on the mock game. Delete before release.
import { startBackdrop, startGame } from "@/game/game-mock";
import { App } from "@/ui/app";

export default function Lab() {
  return <App start={startGame} backdrop={startBackdrop} />;
}
