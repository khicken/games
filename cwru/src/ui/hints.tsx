"use client";

// Control hints: one quiet line at the bottom with the next few controls the player has not used yet. Each fades
// after the player uses it once (seen flags in localStorage), and the whole line fades after the first minute of a
// session. Glyphs follow the active device. Plus the full controls list (pause > settings, or H).

import { useEffect, useState } from "react";
import type { HudState } from "../game/contracts";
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
  { id: "ride", keys: ["Hold", "E"], label: "Call a bike", codes: [] },
  { id: "jump", keys: ["Space"], label: "Jump", codes: ["Space"] },
  { id: "chat", keys: ["Enter"], label: "Chat", codes: ["Enter", "KeyT"] },
  { id: "map", keys: ["M"], label: "Map", codes: ["KeyM"] },
  { id: "emote", keys: ["1-8"], label: "Emote", codes: ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8"] },
  { id: "primary", keys: ["F"], label: "Jab / throw", codes: ["KeyF"] },
  { id: "crawl", keys: ["C"], label: "Crouch", codes: ["KeyC"] },
];

// In the water these replace the list (no running or jumping there). Crawl fades once used; Climb out shows while it works.
const SWIM_CRAWL: Hint = { id: "swim-crawl", keys: ["Shift"], label: "Crawl", codes: ["ShiftLeft", "ShiftRight"] };
const SWIM_CLIMB: Hint = { id: "swim-climb", keys: ["Space"], label: "Climb out", codes: [] };
const SWIM_DIVE: Hint = { id: "swim-dive", keys: ["Space"], label: "Dive", codes: [] };
const DRY = new Set(["run", "jump"]);
const swimRef = { on: false }; // read by the key listener

const MAX_SHOWN = 4;
const SESSION_MS = 60_000; // hints only for the first minute of a session

export function HintBar({ device, hidden, swim }: { device: Device; hidden?: boolean; swim?: HudState["swim"] }) {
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
      if (swimRef.on && SWIM_CRAWL.codes.includes(e.code)) use(SWIM_CRAWL.id);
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

  swimRef.on = !!swim?.on;
  if (device === "touch" || hidden) return null;
  let list: Hint[];
  if (swim?.on) list = [...(seen(SWIM_CRAWL.id) ? [] : [SWIM_CRAWL]), ...(swim.climb ? [SWIM_CLIMB] : [])];
  else if (swim?.dive) list = [SWIM_DIVE];
  else if (gone) return null;
  else list = HINTS.filter((h) => !seen(h.id) && !(swim && DRY.has(h.id))).slice(0, MAX_SHOWN);
  if (!list.length) return null;
  return (
    <div className={cx("lbl on-world pointer-events-none flex items-center gap-[1.6rem] text-[.98rem] text-white transition-opacity duration-[1500ms]", late && !swim?.on && !swim?.dive ? "opacity-0" : "opacity-100")}>
      {list.map((h) => (
        <div key={h.id} className={cx("flex items-center gap-[.55rem] whitespace-nowrap transition-all duration-700", fading[h.id] ? "opacity-0" : "opacity-100")}>
          {h.keys.map((k) => (k === "Hold" ? <span key={k}>Hold</span> : <Key key={k} k={k} device={device} className="text-[.82rem]" />))}
          {h.label}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

// Short, and only what the device in hand can do. Touch buttons carry their own names on screen, so touch lists gestures.
type RowDef = { k: string[]; label: string };
const BASE: RowDef[] = [
  { k: ["WASD"], label: "Move" },
  { k: ["Mouse"], label: "Look" },
  { k: ["Shift"], label: "Run" },
  { k: ["Space"], label: "Jump" },
  { k: ["E"], label: "Doors, people, bikes" },
  { k: ["Hold", "E"], label: "Call bike or skateboard" },
  { k: ["R"], label: "Grab or drop" },
  { k: ["F"], label: "Throw or jab" },
  { k: ["C"], label: "Crouch" },
];
const ROWS: Record<Device, RowDef[]> = {
  keyboard: [...BASE, { k: ["1-8"], label: "Emotes" }, { k: ["Enter"], label: "Chat" }, { k: ["M"], label: "Map" }],
  gamepad: [...BASE, { k: ["D↑", "D→"], label: "Wave, dance" }, { k: ["M"], label: "Map" }],
  touch: [
    { k: ["WASD"], label: "Move" },
    { k: ["Shift"], label: "Run" },
    { k: ["Mouse"], label: "Look" },
    { k: ["E"], label: "Doors, people, bikes" },
  ],
};

export function ControlsList({ device, cols = 2 }: { device: Device; cols?: 1 | 2 }) {
  return (
    <div className={cx("grid", cols === 2 && "sm:grid-cols-2 sm:gap-x-[1.4rem]")}>
      {ROWS[device].map((r) => (
        <div key={r.label} className="flex items-center gap-[.9rem] py-[.3rem] text-[max(.95rem,12px)]">
          <span className="flex min-w-[5.4rem] items-center gap-[.3rem] text-white/80">
            {r.k.map((k) => (k === "Hold" ? <span key={k}>Hold</span> : <Key key={k} k={k} device={device} className="text-[.9em]" />))}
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
      className="lbl cursor-pointer text-[max(.85rem,12px)] text-sky/80 hover:text-white"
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
      <div className="lbl flex items-center justify-between border-t border-white/10 px-[1.5rem] py-[1rem] text-[.77rem] text-white/45">
        <span>Controllers work too</span>
        <ShowTipsAgain onDone={onClose} />
      </div>
    </Sheet>
  );
}
