"use client";

// Small shared UI pieces: key chips that follow the input device, glass panels, buttons, sliders, modal shell.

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
};
const PAD_COLOR: Record<string, string> = { A: "#61a530", B: "#d63d1f", X: "#2359ef", Y: "#ff9239" };

export function glyph(key: string, device: Device) {
  if (device === "gamepad") return PAD[key] ?? key;
  if (device === "touch") return TOUCH[key] ?? key;
  return key;
}

/** A key chip like a keycap. On gamepad shows the face button; on touch the on-screen button name. */
export function Key({ k, device = "keyboard", className, dark }: { k: string; device?: Device; className?: string; dark?: boolean }) {
  const g = glyph(k, device);
  const pad = device === "gamepad" && PAD_COLOR[g];
  return (
    <kbd
      className={cx(
        "inline-grid h-[1.7em] min-w-[1.7em] place-items-center px-[.45em] font-sans text-[.78em] font-extrabold leading-none not-italic",
        pad ? "rounded-full text-white" : "rounded-[.4em] border-b-[.16em]",
        !pad && (dark ? "border-navy/40 bg-navy text-white" : "border-sky/60 bg-white text-navy"),
        className,
      )}
      style={pad ? { background: PAD_COLOR[g] } : undefined}
    >
      {g}
    </kbd>
  );
}

export function Glass({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("rounded-[1rem] border border-line bg-glass shadow-[0_.6rem_2rem_rgb(0_0_0/.25)] backdrop-blur-md", className)} {...p}>
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "light" | "danger"; size?: "sm" | "md" | "lg" };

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
        "inline-flex cursor-pointer items-center justify-center gap-[.5em] rounded-[.8rem] font-display font-bold tracking-[.01em] transition duration-150 ease-out select-none",
        "active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky",
        size === "lg" && "h-[3.4rem] px-[1.6rem] text-[1.25rem]",
        size === "md" && "h-[2.6rem] px-[1.1rem] text-[1rem]",
        size === "sm" && "h-[2rem] px-[.8rem] text-[.85rem]",
        variant === "primary" && "bg-force text-white shadow-[0_.5rem_1.6rem_rgb(35_89_239/.45)] hover:-translate-y-[1px] hover:bg-[#3a6cff]",
        variant === "ghost" && "border border-white/20 bg-white/8 text-white hover:border-white/35 hover:bg-white/15",
        variant === "light" && "bg-white text-cwru shadow-[0_.4rem_1.2rem_rgb(0_0_0/.18)] hover:-translate-y-[1px] hover:bg-sky/40",
        variant === "danger" && "border border-copper/50 bg-copper/15 text-white hover:bg-copper/30",
        className,
      )}
      {...p}
    >
      {children}
    </button>
  );
}

/** Round icon button with a label tooltip (every HUD icon is named). */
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
        "group relative grid h-[2.6rem] w-[2.6rem] cursor-pointer place-items-center rounded-full border text-[1.2rem] backdrop-blur-md transition duration-150",
        active ? "border-sky/70 bg-force text-white" : "border-line bg-glass text-white hover:bg-cwru",
        className,
      )}
    >
      {children}
      <span className="pointer-events-none absolute top-[115%] right-0 z-10 flex translate-y-[-.2rem] items-center gap-[.4rem] rounded-[.5rem] bg-navy/95 px-[.55rem] py-[.3rem] font-sans text-[.72rem] font-semibold whitespace-nowrap opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100">
        {label}
        {hotkey && <Key k={hotkey} className="text-[.9em]" />}
      </span>
    </button>
  );
}

export function Slider({ value, min, max, step, onChange, label, fmt }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string; fmt?: (v: number) => string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="flex flex-col gap-[.45rem]">
      <span className="flex justify-between text-[.85rem] font-semibold text-white/80">
        {label}
        <span className="font-display font-bold text-white tabular-nums">{fmt ? fmt(value) : value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="cwru-range"
        style={{ background: `linear-gradient(90deg,var(--color-force) ${pct}%,rgb(255 255 255/.15) ${pct}%)` }}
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
      className="flex cursor-pointer items-center justify-between gap-4 text-left text-[.85rem] font-semibold text-white/80"
    >
      {label}
      <span className={cx("relative h-[1.4rem] w-[2.5rem] rounded-full transition", on ? "bg-force" : "bg-white/15")}>
        <span className={cx("absolute top-[.2rem] h-[1rem] w-[1rem] rounded-full bg-white shadow transition-all", on ? "left-[1.3rem]" : "left-[.2rem]")} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: string; hint?: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="flex flex-col gap-[.45rem]">
      {label && <span className="text-[.85rem] font-semibold text-white/80">{label}</span>}
      <div className="flex rounded-[.7rem] bg-white/8 p-[.2rem]">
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
              "flex-1 cursor-pointer rounded-[.55rem] px-[.6rem] py-[.4rem] font-display text-[.85rem] font-bold capitalize transition",
              value === o.v ? "bg-white text-cwru shadow" : "text-white/70 hover:text-white",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Full-screen dimmed sheet with a centered card. Esc closes it (handled by the app). */
export function Sheet({ title, onClose, children, className, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className="cwru-fade absolute inset-0 z-40 grid place-items-center bg-navy/55 p-[1rem] backdrop-blur-[6px]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx("cwru-pop relative flex max-h-full w-full flex-col overflow-hidden rounded-[1.3rem] border border-line bg-[#0c1a48]/95 shadow-[0_1.5rem_4rem_rgb(0_0_0/.5)]", wide ? "max-w-[64rem]" : "max-w-[30rem]", className)}>
        <div className="flex items-center justify-between gap-4 border-b border-line px-[1.4rem] py-[1rem]">
          <h2 className="font-display text-[1.5rem] leading-none font-black tracking-[-.01em]">{title}</h2>
          <button type="button" aria-label="Close" onClick={() => (click(), onClose())} className="grid h-[2.2rem] w-[2.2rem] cursor-pointer place-items-center rounded-full bg-white/10 text-[1.1rem] hover:bg-white/20">
            <IClose />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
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
