"use client";

import * as G from "@/game/boot";
import { App, type StartBackdrop } from "@/ui/app";

// The game module may also export startBackdrop(host) for the title-screen fly-over; it is optional.
const backdrop = (G as unknown as { startBackdrop?: StartBackdrop }).startBackdrop;

export default function Page() {
  return <App start={G.startGame} backdrop={backdrop} />;
}
