"use client";

// Bottom control hint bar: shows the next few controls the player has not used yet. Each chip fades away after the
// player uses that control once (seen flags in localStorage). Glyphs follow the active device. Plus the full
// controls sheet (H / ? button).

import { useEffect, useState } from "react";
import { Key, Sheet, cx, type Device } from "./kit";
import { markSeen, resetSeen, seen } from "./prefs";

interface Hint {
  id: string;
  keys: string[];
  label: string;
  codes: string[]; // KeyboardEvent.code values that count as "used"
}

export const HINTS: Hint[] = [
  { id: "move", keys: ["WASD"], label: "Move", codes: ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] },
  { id: "look", keys: ["Mouse"], label: "Look around", codes: [] },
  { id: "run", keys: ["Shift"], label: "Run", codes: ["ShiftLeft", "ShiftRight"] },
  { id: "jump", keys: ["Space"], label: "Jump", codes: ["Space"] },
  { id: "chat", keys: ["Enter"], label: "Chat", codes: ["Enter", "KeyT"] },
  { id: "map", keys: ["M"], label: "Map", codes: ["KeyM"] },
  { id: "emote", keys: ["1-8"], label: "Emote", codes: ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8"] },
  { id: "primary", keys: ["F"], label: "Jab / throw", codes: ["KeyF"] },
  { id: "crawl", keys: ["C"], label: "Crouch", codes: ["KeyC"] },
];

const MAX_SHOWN = 4;

export function HintBar({ device, hidden }: { device: Device; hidden?: boolean }) {
  const [, force] = useState(0);
  const [fading, setFading] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const use = (id: string) => {
      if (seen(id)) return;
      setFading((f) => ({ ...f, [id]: true }));
      setTimeout(() => {
        markSeen(id);
        force((n) => n + 1);
      }, 900);
    };
    const kd = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      for (const h of HINTS) if (h.codes.includes(e.code)) use(h.id);
    };
    let moved = 0;
    const mm = (e: MouseEvent) => {
      if (!document.pointerLockElement && !(e.buttons & 1)) return;
      moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      if (moved > 300) use("look");
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("mousemove", mm);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("mousemove", mm);
    };
  }, []);

  if (device === "touch" || hidden) return null;
  const list = HINTS.filter((h) => !seen(h.id)).slice(0, MAX_SHOWN);
  if (!list.length) return null;
  return (
    <div className="pointer-events-none flex items-center gap-[.35rem] rounded-full border border-line bg-navy/62 p-[.3rem] pr-[.5rem] shadow-[0_.4rem_1.4rem_rgb(0_0_0/.25)] backdrop-blur-md">
      {list.map((h) => (
        <div key={h.id} className={cx("flex items-center gap-[.4rem] rounded-full px-[.5rem] py-[.15rem] text-[.85rem] font-semibold whitespace-nowrap transition-all duration-700", fading[h.id] ? "scale-90 opacity-0" : "opacity-100")}>
          {h.keys.map((k) => (
            <Key key={k} k={k} device={device} />
          ))}
          {h.label}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

const ROWS: { k: string[]; label: string }[] = [
  { k: ["WASD"], label: "Move" },
  { k: ["Mouse"], label: "Look around" },
  { k: ["Shift"], label: "Run (hold)" },
  { k: ["Space"], label: "Jump" },
  { k: ["C"], label: "Crouch / crawl" },
  { k: ["E"], label: "Use: talk, feed, sit, buy" },
  { k: ["R"], label: "Grab: snowball, frisbee, drop" },
  { k: ["F"], label: "Jab, or throw what you hold" },
  { k: ["G"], label: "Block (hold)" },
  { k: ["1-8"], label: "Emotes" },
  { k: ["Enter"], label: "Chat" },
  { k: ["M"], label: "Campus map" },
  { k: ["Esc"], label: "Pause and settings" },
];

export function ControlsSheet({ device, onClose }: { device: Device; onClose: () => void }) {
  const [, force] = useState(0);
  return (
    <Sheet title="Controls" onClose={onClose}>
      <div className="grid gap-[.15rem] p-[1rem] sm:grid-cols-2 sm:gap-x-[1.2rem]">
        {ROWS.map((r) => (
          <div key={r.label} className="flex items-center gap-[.7rem] rounded-[.6rem] px-[.4rem] py-[.45rem] text-[.92rem] font-semibold">
            <span className="flex min-w-[4.2rem] gap-[.25rem]">
              {r.k.map((k) => (
                <Key key={k} k={k} device={device} className="text-[1rem]" />
              ))}
            </span>
            <span className="text-white/85">{r.label}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-line px-[1.4rem] py-[.8rem] text-[.8rem] text-white/60">
        Gamepad and touch work too.
        <button
          type="button"
          onClick={() => {
            resetSeen();
            force((n) => n + 1);
            onClose();
          }}
          className="cursor-pointer font-bold text-sky hover:underline"
        >
          Show tips again
        </button>
      </div>
    </Sheet>
  );
}
