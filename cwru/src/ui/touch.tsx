"use client";

// Touch controls for phones (landscape): a floating joystick on the left (push to the rim to run), action buttons on
// the right. Dragging anywhere else on the screen goes to the game canvas, which turns the camera.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { EmoteId, Game } from "@/game/contracts";
import { ICrouch, IFist, IGrab, IHand, IJump, ISmile } from "./icons";
import { cx } from "./kit";

type TouchBtn = Parameters<Game["touch"]["setTouchButton"]>[0];

const R = 56; // joystick radius in px

export function TouchControls({ game, prompt, held, onEmote }: { game: Game; prompt: { key: string; label: string } | null; held: string; onEmote: (e: EmoteId) => void }) {
  const zone = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const running = useRef(false);
  const [emotes, setEmotes] = useState(false);

  useEffect(() => {
    const g = game;
    return () => {
      g.touch.setTouchStick(0, 0);
      for (const b of ["jump", "primary", "guard", "interact", "grab", "run", "crawl"] as TouchBtn[]) g.touch.setTouchButton(b, false);
    };
  }, [game]);

  const setRun = (on: boolean) => {
    if (on === running.current) return;
    running.current = on;
    game.touch.setTouchButton("run", on);
  };

  const showStick = (x: number, y: number, kx: number, ky: number, on: boolean) => {
    if (base.current) {
      base.current.style.opacity = on ? "1" : "0.55";
      base.current.style.transform = `translate(${x - R}px, ${y - R}px)`;
    }
    if (knob.current) knob.current.style.transform = `translate(${kx}px, ${ky}px)`;
  };

  // Park the stick at its home spot.
  const home = () => {
    const z = zone.current;
    if (!z) return;
    const r = z.getBoundingClientRect();
    showStick(Math.min(r.width * 0.32, 150), r.height - 110, 0, 0, false);
  };
  useEffect(() => {
    home();
    window.addEventListener("resize", home);
    return () => window.removeEventListener("resize", home);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stick.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    stick.current = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top };
    showStick(stick.current.x, stick.current.y, 0, 0, true);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stick.current;
    if (!s || s.id !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    let dx = e.clientX - r.left - s.x,
      dy = e.clientY - r.top - s.y;
    const d = Math.hypot(dx, dy);
    // Drag past the rim: the base follows the thumb, so the player never runs out of stick.
    if (d > R * 1.25) {
      const k = (d - R * 1.25) / d;
      s.x += dx * k;
      s.y += dy * k;
      dx = e.clientX - r.left - s.x;
      dy = e.clientY - r.top - s.y;
    }
    const m = Math.min(1, Math.hypot(dx, dy) / R);
    const a = Math.atan2(dy, dx);
    const kx = Math.cos(a) * m * R,
      ky = Math.sin(a) * m * R;
    showStick(s.x, s.y, kx, ky, true);
    // Small dead zone, then a smooth ramp.
    const mm = m < 0.12 ? 0 : (m - 0.12) / 0.88;
    game.touch.setTouchStick(Math.cos(a) * mm, -Math.sin(a) * mm);
    setRun(m > 0.95);
    if (knob.current) knob.current.dataset.run = m > 0.95 ? "1" : "0";
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    game.touch.setTouchStick(0, 0);
    setRun(false);
    if (knob.current) knob.current.dataset.run = "0";
    home();
  };

  const use = prompt && prompt.key === "E" ? prompt.label : null;
  const grab = prompt && prompt.key === "R" ? prompt.label : held !== "none" ? "Drop" : null;
  const hitLabel = held === "snowball" || held === "frisbee" ? "Throw" : "Jab";

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none">
      {/* Joystick zone */}
      <div ref={zone} className="pointer-events-auto absolute bottom-0 left-0 h-[68%] w-[42%] touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div ref={base} className="absolute top-0 left-0 rounded-full border-2 border-white/35 bg-navy/30 backdrop-blur-sm transition-opacity" style={{ width: R * 2, height: R * 2 }}>
          <div
            ref={knob}
            className="absolute rounded-full border-2 border-white/80 bg-white/85 shadow-lg data-[run=1]:border-sky data-[run=1]:bg-force"
            style={{ width: R * 0.9, height: R * 0.9, left: R - R * 0.45 - 2, top: R - R * 0.45 - 2 }}
          />
          <span className="absolute -top-[1.4rem] left-1/2 -translate-x-1/2 rounded-full bg-navy/55 px-[.55rem] py-[.1rem] text-[.7rem] font-bold whitespace-nowrap text-white/90 backdrop-blur-sm">Push to the edge to run</span>
        </div>
      </div>

      {/* Action buttons */}
      <div className="absolute right-[max(1rem,env(safe-area-inset-right))] bottom-[1rem] h-[13.5rem] w-[15rem]">
        <TBtn game={game} b="jump" className="right-0 bottom-0 h-[5.2rem] w-[5.2rem] bg-force" label="Jump">
          <IJump />
        </TBtn>
        <TBtn game={game} b="primary" className="right-[5.9rem] bottom-[.2rem] h-[4.2rem] w-[4.2rem]" label={hitLabel}>
          <IFist />
        </TBtn>
        <TBtn game={game} b="interact" className={cx("right-[.4rem] bottom-[6rem] h-[4.2rem] w-[4.2rem]", use && "border-orange bg-orange/80")} label={use ?? "Use"} glow={!!use}>
          <IHand />
        </TBtn>
        <TBtn game={game} b="grab" className={cx("right-[5.3rem] bottom-[5.2rem] h-[3.6rem] w-[3.6rem]", grab && "border-sky")} label={grab ?? "Grab"} glow={!!grab}>
          <IGrab />
        </TBtn>
        <TBtn game={game} b="crawl" className="right-[10.6rem] bottom-[.6rem] h-[3rem] w-[3rem]" label="Crouch" toggle>
          <ICrouch />
        </TBtn>
      </div>

      {/* Emotes */}
      <div className="pointer-events-auto absolute right-[max(1rem,env(safe-area-inset-right))] bottom-[15rem]">
        <button type="button" aria-label="Emotes" onClick={() => setEmotes((v) => !v)} className="grid h-[2.6rem] w-[2.6rem] place-items-center rounded-full border border-line bg-glass text-[1.2rem] backdrop-blur-md">
          <ISmile />
        </button>
        {emotes && (
          <div className="cwru-pop absolute right-[3.1rem] bottom-0 grid grid-cols-4 gap-[.3rem] rounded-[1rem] bg-navy/85 p-[.4rem] backdrop-blur-md">
            {EMOTES.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onEmote(id);
                  setEmotes(false);
                }}
                className="rounded-[.6rem] bg-white/10 px-[.5rem] py-[.45rem] text-[.75rem] font-bold whitespace-nowrap active:bg-force"
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export const EMOTES: [EmoteId, string][] = [
  ["wave", "Wave"],
  ["dance", "Dance"],
  ["cheer", "Cheer"],
  ["sit", "Sit"],
  ["clap", "Clap"],
  ["point", "Point"],
  ["laugh", "Laugh"],
  ["flex", "Flex"],
];

function TBtn({ game, b, className, label, children, glow, toggle }: { game: Game; b: TouchBtn; className?: string; label: string; children: ReactNode; glow?: boolean; toggle?: boolean }) {
  const [on, setOn] = useState(false);
  const toggled = useRef(false);
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        if (toggle) {
          toggled.current = !toggled.current;
          game.touch.setTouchButton(b, true);
          setOn(toggled.current);
          return;
        }
        setOn(true);
        game.touch.setTouchButton(b, true);
        navigator.vibrate?.(8);
      }}
      onPointerUp={() => {
        if (toggle) {
          game.touch.setTouchButton(b, false);
          return;
        }
        setOn(false);
        game.touch.setTouchButton(b, false);
      }}
      onPointerCancel={() => {
        setOn(false);
        game.touch.setTouchButton(b, false);
      }}
      className={cx(
        "pointer-events-auto absolute flex touch-none flex-col items-center justify-center rounded-full border-2 border-white/40 bg-navy/55 text-[1.6rem] text-white shadow-[0_.3rem_1rem_rgb(0_0_0/.3)] backdrop-blur-md transition-transform",
        on && "scale-90 brightness-125",
        glow && "cwru-bob",
        className,
      )}
    >
      {children}
      <span className="absolute -bottom-[1.15rem] max-w-[7rem] truncate text-[.68rem] font-bold whitespace-nowrap text-white cwru-shadow">{label}</span>
    </button>
  );
}
