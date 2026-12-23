"use client";

import { useEffect, useRef, useState } from "react";
import { startWake, type WakeHud } from "./wake-game";

export default function Blackout() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<ReturnType<typeof startWake> | null>(null);
  const [hud, setHud] = useState<WakeHud>({ chip: null, title: false, again: false });
  const [error, setError] = useState(false);

  useEffect(() => {
    try {
      game.current = startWake(canvas.current!, setHud);
    } catch (e) {
      console.error(e);
      queueMicrotask(() => setError(true));
    }
    return () => game.current?.dispose();
  }, []);

  return (
    <main className="fixed inset-0 touch-none select-none overflow-hidden bg-black text-white [-webkit-touch-callout:none]">
      <canvas ref={canvas} className="block h-full w-full" />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center" style={{ textShadow: "0 1px 10px rgba(0,0,0,0.85)" }}>
        <h1
          className="mt-[5vh] pl-[0.34em] text-[clamp(2rem,9vw,5.5rem)] font-light uppercase tracking-[0.34em] text-amber-100 transition-opacity duration-[1400ms]"
          style={{ opacity: hud.title ? 1 : 0, textShadow: "0 0 34px rgba(255,170,60,0.75)" }}
        >
          Wakelight
        </h1>
        <p className="absolute bottom-[max(4vh,env(safe-area-inset-bottom))] px-6 text-center text-lg font-medium tracking-wide text-amber-50 sm:text-xl">
          {hud.chip}
        </p>
        {hud.again && (
          <button
            type="button"
            onClick={() => game.current?.restart()}
            className="pointer-events-auto absolute right-4 top-[max(1rem,env(safe-area-inset-top))] rounded-full border border-amber-200/50 bg-black/40 px-4 py-2 text-sm text-amber-100"
          >
            Again
          </button>
        )}
        {error && <p className="absolute top-1/2 px-6 text-center">This needs WebGL. Try another browser.</p>}
      </div>
    </main>
  );
}
