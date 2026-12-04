"use client";

// Small shared UI pieces in the calm style: frosted CWRU-blue glass, thin letter-spaced uppercase labels,
// outlined keycaps that follow the input device, quiet buttons, sliders, and the glass sheet shell.

import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { playUi } from "@/game/audio";
import type { InputState } from "@/game/contracts";
import { IClose } from "./icons";

export type Device = InputState["device"];

export function cx(...a: (string | number | false | null | undefined)[]) {
  return a.filter(Boolean).join(" ");
}

export const click = () => playUi("click");

// Keyboard key -> gamepad button / touch button name. Prompts must name the real button for the device.
const PAD: Record<string, string> = {
  E: "X",
  R: "Y",
  F: "RT",
  G: "LT",
  Space: "A",
  Shift: "L3",
  C: "B",
  M: "View",
  Enter: "D↑",
  Esc: "Menu",
  WASD: "LS",
  Mouse: "RS",
  "1-8": "D←",
  B: "R3",
  Q: "L3",
  K: "LB",
};
const TOUCH: Record<string, string> = {
  E: "Use",
  R: "Grab",
  F: "Hit",
  G: "Block",
  Space: "Jump",
  Shift: "Push stick",
  C: "Crouch",
  WASD: "Stick",
  Mouse: "Drag",
  B: "Bike",
  K: "Board",
  Q: "Bell",
};
const PAD_COLOR: Record<string, string> = { A: "#61a530", B: "#d63d1f", X: "#2359ef", Y: "#ff9239" };

export function glyph(key: string, device: Device) {
  if (device === "gamepad") return PAD[key] ?? key;
  if (device === "touch") return TOUCH[key] ?? key;
  return key;
}

/** A thin outlined keycap. On gamepad shows the face button (round, in its color); on touch the button name. */
export function Key({ k, device = "keyboard", className }: { k: string; device?: Device; className?: string; dark?: boolean }) {
  const g = glyph(k, device);
  const pad = device === "gamepad" && PAD_COLOR[g];
  return (
    <kbd className={cx("kcap not-italic", pad && "rounded-full border-0", className)} style={pad ? { background: PAD_COLOR[g] } : undefined}>
      {g}
    </kbd>
  );
}

/** Thin uppercase label. */
export function Lbl({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("lbl text-white/55", className)}>{children}</div>;
}

export function Glass({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("glass rounded-[1.1rem]", className)} {...p}>
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "light" | "danger" | "text"; size?: "sm" | "md" | "lg" };

/** Pill button with a letter-spaced uppercase label. "primary" is the lit glass pill, "ghost" an outline. */
export function Btn({ variant = "ghost", size = "md", className, onClick, children, ...p }: BtnProps) {
  return (
    <button
      type="button"
      onMouseEnter={() => playUi("hover")}
      onClick={(e) => {
        click();
        onClick?.(e);
      }}
      className={cx(
        "inline-flex cursor-pointer items-center justify-center gap-[.6em] rounded-full font-display font-semibold tracking-[.2em] uppercase transition duration-200 ease-out select-none",
        "active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-sky",
        size === "lg" && "h-[3rem] px-[1.6rem] text-[.86rem]",
        size === "md" && "h-[2.5rem] px-[1.2rem] text-[.74rem]",
        size === "sm" && "h-[2rem] px-[.9rem] text-[.66rem]",
        variant === "primary" && "border border-white/35 bg-[linear-gradient(180deg,rgb(255_255_255/.2),rgb(166_210_230/.1))] text-white shadow-[inset_0_1px_0_rgb(255_255_255/.2),0_.5rem_1.6rem_rgb(0_48_113/.35)] hover:border-white/55 hover:bg-white/22",
        variant === "ghost" && "border border-white/16 bg-white/[.04] text-white/85 hover:border-white/32 hover:bg-white/10 hover:text-white",
        variant === "light" && "bg-white text-cwru hover:bg-sky",
        variant === "danger" && "border border-copper/45 bg-copper/10 text-white/90 hover:bg-copper/25",
        variant === "text" && "text-white/70 hover:text-white",
        className,
      )}
      {...p}
    >
      {children}
    </button>
  );
}

/** Round icon button with a named tooltip (every HUD icon is named). */
export function IconBtn({ label, hotkey, onClick, children, active, className }: { label: string; hotkey?: string; onClick: () => void; children: ReactNode; active?: boolean; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onMouseEnter={() => playUi("hover")}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        click();
        onClick();
      }}
      className={cx(
        "group relative grid h-[2.4rem] w-[2.4rem] cursor-pointer place-items-center rounded-full text-[1.05rem] transition duration-200",
        active ? "border border-sky/60 bg-sky/20 text-white" : "glass-soft text-white/85 hover:bg-white/12 hover:text-white",
        className,
      )}
    >
      {children}
      <span className="lbl pointer-events-none absolute top-[118%] right-0 z-10 flex translate-y-[-.2rem] items-center gap-[.5rem] rounded-full bg-navy/80 px-[.7rem] py-[.35rem] text-[.6rem] whitespace-nowrap text-white/85 opacity-0 backdrop-blur-md transition group-hover:translate-y-0 group-hover:opacity-100">
        {label}
        {hotkey && <Key k={hotkey} className="text-[1.1em]" />}
      </span>
    </button>
  );
}

export function Slider({ value, min, max, step, onChange, label, fmt }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string; fmt?: (v: number) => string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="flex flex-col gap-[.6rem]">
      <span className="flex items-baseline justify-between">
        <span className="lbl text-white/60">{label}</span>
        <span className="font-display text-[.85rem] font-normal tracking-[.08em] text-white tabular-nums">{fmt ? fmt(value) : value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="cwru-range"
        style={{ background: `linear-gradient(90deg,var(--color-sky) ${pct}%,rgb(255 255 255/.14) ${pct}%)` }}
      />
    </label>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        click();
        onChange(!on);
      }}
      className="flex cursor-pointer items-center justify-between gap-4 text-left"
    >
      <span className="lbl text-white/60">{label}</span>
      <span className={cx("relative h-[1.25rem] w-[2.3rem] rounded-full border transition", on ? "border-sky/70 bg-sky/35" : "border-white/20 bg-white/5")}>
        <span className={cx("absolute top-[.15rem] h-[.82rem] w-[.82rem] rounded-full bg-white shadow transition-all", on ? "left-[1.25rem]" : "left-[.18rem] opacity-70")} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: string; hint?: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="flex flex-col gap-[.6rem]">
      {label && <span className="lbl text-white/60">{label}</span>}
      <div className="flex gap-[.3rem] rounded-full border border-white/12 bg-white/[.03] p-[.22rem]">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            title={o.hint}
            onClick={() => {
              click();
              onChange(o.v);
            }}
            className={cx(
              "lbl flex-1 cursor-pointer rounded-full px-[.4rem] py-[.5rem] text-[.62rem] transition",
              value === o.v ? "bg-white/18 text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/.3)]" : "text-white/55 hover:text-white",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Dimmed backdrop with a centered frosted card. Esc closes it (handled by the app). */
export function Sheet({ title, onClose, children, className, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className="cwru-fade absolute inset-0 z-40 grid place-items-center bg-navy/35 p-[1rem] backdrop-blur-[3px]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx("cwru-pop glass relative flex max-h-full w-full flex-col overflow-hidden rounded-[1.3rem]", wide ? "max-w-[64rem]" : "max-w-[28rem]", className)}>
        <div className="flex items-center justify-between gap-4 px-[1.5rem] pt-[1.3rem] pb-[.4rem]">
          <h2 className="lbl text-[.8rem] text-white/80">{title}</h2>
          <button type="button" aria-label="Close" onClick={() => (click(), onClose())} className="lbl cursor-pointer text-[.62rem] text-white/50 transition hover:text-white">
            Close
          </button>
        </div>
        <div className="cwru-scroll min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/** A small close (x) icon button for glass panels. */
export function CloseX({ onClick, label = "Close" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={() => (click(), onClick())} className="grid h-[2rem] w-[2rem] cursor-pointer place-items-center rounded-full text-[1rem] text-white/60 transition hover:bg-white/10 hover:text-white">
      <IClose />
    </button>
  );
}

export function useNow(ms = 1000) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}

export function useIsTouch() {
  const [t, setT] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(pointer: coarse)");
    const f = () => setT(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return t;
}

/** True when the viewport is taller than wide (phones held upright). */
export function usePortrait() {
  const [p, setP] = useState(false);
  useEffect(() => {
    const f = () => setP(window.innerHeight > window.innerWidth * 1.05);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return p;
}
