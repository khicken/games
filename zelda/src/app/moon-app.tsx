"use client";

import { useEffect, useRef, useState } from "react";
import type { MoonDevice } from "./moon-input";
import { btnLabel } from "./ui-store";

// Moon prototype (?moon=1): a canvas, one short hint named for the device in hand, and the old woman's words.

export function MoonApp() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState<{ show: boolean; device: MoonDevice }>({ show: false, device: "keys" });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let dispose: (() => void) | null = null;
    let gone = false;
    // let the title paint before the world is built
    const id = window.setTimeout(() => {
      import("./moon-game")
        .then(({ startMoon }) => {
          if (gone || !canvas.current || !bubble.current) return;
          dispose = startMoon(canvas.current, { bubble: bubble.current, hint: (show, device) => setHint({ show, device }) });
          setReady(true);
        })
        .catch((e: unknown) => {
          console.error(e);
          setFailed(true);
        });
    }, 60);
    return () => {
      gone = true;
      window.clearTimeout(id);
      dispose?.();
    };
  }, []);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#04081a", overflow: "hidden", touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}>
      <canvas ref={canvas} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "none", outline: "none" }} />
      <div
        style={{
          position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none",
          background: ready ? "rgba(4,8,26,0)" : "#04081a", color: "#cdd9ff", opacity: ready ? 0 : 1, transition: "opacity 1.6s ease, background 1.6s ease",
          font: "300 clamp(20px, 4vw, 40px)/1 Georgia, serif", letterSpacing: "0.5em", textIndent: "0.5em",
        }}
      >
        {failed ? "The moon did not rise. Reload." : "HOLLOWMERE"}
      </div>
      <div
        aria-live="polite"
        style={{
          position: "absolute", left: "50%", bottom: "max(2.5vh, env(safe-area-inset-bottom))", transform: "translateX(-50%)", pointerEvents: "none",
          padding: "10px 22px", borderRadius: 999, background: "rgba(8,14,36,0.55)", border: "1px solid rgba(190,210,255,0.28)", color: "#e6edff",
          font: "400 15px/1.2 Georgia, serif", letterSpacing: "0.12em", whiteSpace: "nowrap", opacity: hint.show ? 1 : 0, transition: "opacity 0.6s ease",
        }}
      >
        {btnLabel(hint.device, "Hold · drag", "Hold A · tilt", "Hold · drag")}
      </div>
      <div
        ref={bubble}
        style={{
          position: "absolute", left: 0, top: 0, opacity: 0, pointerEvents: "none", padding: "8px 14px", borderRadius: 14,
          background: "#f6ead2", color: "#2a1c10", font: "700 17px/1.2 Georgia, serif", whiteSpace: "nowrap", boxShadow: "0 4px 18px rgba(0,0,0,0.45)",
        }}
      />
    </div>
  );
}
