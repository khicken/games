"use client";

import { useEffect, useRef, useState } from "react";
import { startClimb } from "./climb";
import { DEFAULT_SETTINGS, type Settings } from "./contracts";

/** The climb prototype's whole screen: the canvas and one line. No menu, no HUD. */
export function ClimbScreen({ onExit }: { onExit: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [line, setLine] = useState("");
  const exit = useRef(onExit);
  exit.current = onExit;

  useEffect(() => {
    if (!canvas.current) return;
    let saved: Partial<Settings> = {};
    try {
      saved = JSON.parse(localStorage.getItem("hoops.settings.v1") ?? "{}") as Partial<Settings>;
    } catch {
      /* private mode or a broken save: defaults */
    }
    return startClimb(canvas.current, { ...DEFAULT_SETTINGS, ...saved }, { line: setLine, exit: () => exit.current() });
  }, []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-night text-ink">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      {line && (
        <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-lg font-semibold tracking-wide [text-shadow:0_2px_8px_#000]">
          {line}
        </p>
      )}
    </main>
  );
}
