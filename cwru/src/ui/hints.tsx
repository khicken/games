"use client";

// Control hints: one quiet line at the bottom with the next few controls the player has not used yet. Each fades
// after the player uses it once (seen flags in localStorage), and the whole line fades after the first minute of a
// session. Glyphs follow the active device. Plus the full controls list (pause > settings, or H).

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
  // rides early: players kept asking where the skateboards and scooters are
  { id: "board", keys: ["K"], label: "Skateboard", codes: ["KeyK"] },
  { id: "bike", keys: ["B"], label: "Bike", codes: ["KeyB"] },
  { id: "jump", keys: ["Space"], label: "Jump", codes: ["Space"] },
  { id: "chat", keys: ["Enter"], label: "Chat", codes: ["Enter", "KeyT"] },
  { id: "map", keys: ["M"], label: "Map", codes: ["KeyM"] },
  { id: "emote", keys: ["1-8"], label: "Emote", codes: ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8"] },
  { id: "primary", keys: ["F"], label: "Jab / throw", codes: ["KeyF"] },
  { id: "crawl", keys: ["C"], label: "Crouch", codes: ["KeyC"] },
];

const MAX_SHOWN = 4;
const SESSION_MS = 60_000; // hints only for the first minute of a session

export function HintBar({ device, hidden }: { device: Device; hidden?: boolean }) {
  const [, force] = useState(0);
  const [fading, setFading] = useState<Record<string, boolean>>({});
  const [late, setLate] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setLate(true), SESSION_MS);
    const b = setTimeout(() => setGone(true), SESSION_MS + 1500);
    return () => (clearTimeout(a), clearTimeout(b));
  }, []);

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

  if (device === "touch" || hidden || gone) return null;
  const list = HINTS.filter((h) => !seen(h.id)).slice(0, MAX_SHOWN);
  if (!list.length) return null;
  return (
    <div className={cx("lbl on-world pointer-events-none flex items-center gap-[1.6rem] text-[.56rem] text-white/70 transition-opacity duration-[1500ms]", late ? "opacity-0" : "opacity-100")}>
      {list.map((h) => (
        <div key={h.id} className={cx("flex items-center gap-[.55rem] whitespace-nowrap transition-all duration-700", fading[h.id] ? "opacity-0" : "opacity-100")}>
          {h.keys.map((k) => (
            <Key key={k} k={k} device={device} className="text-[.82rem]" />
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
  { k: ["K"], label: "Skateboard: drop it anywhere and ride, pick it up" },
  { k: ["B"], label: "Bike: call yours, get on / off" },
  { k: ["E"], label: "Use: talk, feed, sit, buy; take / dock a scooter (green docks) or bike at a rack (on the map)" },
  { k: ["Q"], label: "Bell (on a bike or scooter)" },
  { k: ["Space"], label: "Jump" },
  { k: ["C"], label: "Crouch / crawl" },
  { k: ["R"], label: "Grab: snowball, frisbee, drop" },
  { k: ["F"], label: "Jab, or throw what you hold" },
  { k: ["G"], label: "Block (hold)" },
  { k: ["1-8"], label: "Emotes" },
  { k: ["Enter"], label: "Chat" },
  { k: ["M"], label: "Campus map" },
  { k: ["Esc"], label: "Pause and settings" },
];

export function ControlsList({ device, cols = 2 }: { device: Device; cols?: 1 | 2 }) {
  return (
    <div className={cx("grid gap-y-[.15rem]", cols === 2 && "sm:grid-cols-2 sm:gap-x-[1.4rem]")}>
      {ROWS.map((r) => (
        <div key={r.label} className="flex items-center gap-[.8rem] py-[.38rem] text-[.82rem] font-light">
          <span className="flex min-w-[4rem] gap-[.25rem]">
            {r.k.map((k) => (
              <Key key={k} k={k} device={device} className="text-[.8rem]" />
            ))}
          </span>
          <span className="text-white/80">{r.label}</span>
        </div>
      ))}
    </div>
  );
}

export function ShowTipsAgain({ onDone }: { onDone?: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        resetSeen();
        onDone?.();
      }}
      className="lbl cursor-pointer text-[.56rem] text-sky/80 hover:text-white"
    >
      Show tips again
    </button>
  );
}

export function ControlsSheet({ device, onClose }: { device: Device; onClose: () => void }) {
  return (
    <Sheet title="Controls" onClose={onClose}>
      <div className="px-[1.5rem] py-[.6rem]">
        <ControlsList device={device} />
      </div>
      <div className="lbl flex items-center justify-between border-t border-white/10 px-[1.5rem] py-[1rem] text-[.56rem] text-white/45">
        Gamepad and touch work too
        <ShowTipsAgain onDone={onClose} />
      </div>
    </Sheet>
  );
}
