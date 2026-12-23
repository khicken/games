"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { Device } from "./contracts";
import { KeyCap, PadGlyph, type PadFamily } from "./ui-glyphs";

// Asked once, when a save from before the graphics pick was recorded runs slowly. It never takes focus: only Y / N,
// a stick click or the mouse answers it, none of which plays, skips or drives a menu.

export function SlowPrompt({ device, family, onAnswer }: { device: Device; family: PadFamily; onAnswer: (lower: boolean) => void }) {
  const answer = useRef(onAnswer);
  answer.current = onAnswer;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "KeyY" || e.code === "KeyN") answer.current(e.code === "KeyY");
    };
    window.addEventListener("keydown", onKey);
    // pad: a fresh click of a stick; one already held down when the card appears does not count
    let raf = 0;
    let was: boolean[] | null = null;
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const pads = Array.from(navigator.getGamepads?.() ?? []);
      const now = [10, 11].map((i) => pads.some((p) => p?.buttons[i]?.pressed));
      if (was) {
        if (now[0] && !was[0]) answer.current(true);
        else if (now[1] && !was[1]) answer.current(false);
      }
      was = now;
    };
    poll();
    return () => {
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(raf);
    };
  }, []);

  const button = (lower: boolean, label: string, glyph: ReactNode) => (
    // tabIndex -1 keeps it out of menu navigation; preventDefault keeps a click from leaving focus on it
    <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => onAnswer(lower)} className="nav flex h-10 flex-1 items-center justify-center gap-2 rounded-[3px] border border-line bg-white/[0.06]">
      {glyph}
      <span className="ttl text-[1.3rem]">{label}</span>
    </button>
  );

  return (
    <div className="tile fade flex flex-col gap-2 rounded-[4px] border border-warn/50 p-3" role="alert">
      <div className="text-[0.85rem] font-semibold text-warn">Running slowly. Lower graphics?</div>
      <div className="flex gap-2">
        {button(true, "Yes", device === "pad" ? <PadGlyph b="LS" family={family} /> : <KeyCap>Y</KeyCap>)}
        {button(false, "Keep", device === "pad" ? <PadGlyph b="RS" family={family} /> : <KeyCap>N</KeyCap>)}
      </div>
      {device === "pad" && <div className="text-[0.68rem] font-bold uppercase tracking-[0.14em] text-mute">Click a stick to answer</div>}
    </div>
  );
}
