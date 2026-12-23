"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import type { Look } from "../shared/contracts";
import { FlatBird } from "./bird";
import type { Conn, Now } from "./props";

// ---------- buttons ----------
type PressProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  onPress(): void;
  onRelease?(): void;
  releaseAfter?: number; // ms, for a keyboard click that has no release
};
// Fires on pointerdown. Keeps the focus on the game, so that Space does not press it again.
export function Press({ onPress, onRelease, releaseAfter = 0, disabled, ...rest }: PressProps) {
  const held = useRef(false);
  const end = useRef(onRelease);
  useEffect(() => { end.current = onRelease; });
  const release = useCallback(() => { if (held.current) { held.current = false; end.current?.(); } }, []);
  useEffect(() => release, [release]);
  return (
    <button type="button" {...rest} disabled={disabled}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.button !== 0 || disabled) return;
        if (onRelease) e.currentTarget.setPointerCapture(e.pointerId);
        held.current = true;
        onPress();
      }}
      onMouseDown={(e) => e.preventDefault()}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail !== 0) return;
        held.current = true;
        onPress();
        setTimeout(release, releaseAfter);
      }} />
  );
}

export const isTyping = () => {
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
};
// Text field. Its keys never reach the game's window listeners. Key-up still does, so that no key sticks.
export function Field(props: InputHTMLAttributes<HTMLInputElement>) {
  const ref = useCallback((el: HTMLInputElement | null) => {
    if (!el) return;
    const stop = (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === "Escape") el.blur(); };
    el.addEventListener("keydown", stop);
    return () => el.removeEventListener("keydown", stop);
  }, []);
  return <input ref={ref} autoComplete="off" autoCorrect="off" spellCheck={false} {...props} />;
}
export const Key = ({ children }: { children: ReactNode }) => <kbd className="sp-key">{children}</kbd>;

export function useKey(fn: (e: KeyboardEvent) => void) {
  const f = useRef(fn);
  useEffect(() => { f.current = fn; });
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (!e.repeat && !isTyping()) f.current(e); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
}

// ---------- time ----------
// Whole seconds until a server time. It renders once a second, not each frame.
export function useLeft(at: number | null, now: Now) {
  const [, tick] = useState(0);
  const left = at === null ? 0 : Math.max(0, at - now());
  useEffect(() => {
    if (at === null) return;
    let id = 0;
    const next = () => {
      const ms = at - now();
      if (ms <= 0) return;
      id = window.setTimeout(() => { tick((n) => n + 1); next(); }, (ms % 1000) + 15);
    };
    next();
    return () => clearTimeout(id);
  }, [at, now]);
  return Math.ceil(left / 1000);
}

const never = () => () => {};
export function useMedia(q: string) {
  return useSyncExternalStore(
    useCallback((cb) => { const m = matchMedia(q); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); }, [q]),
    () => matchMedia(q).matches, () => false);
}
export const useTouch = () => useMedia("(pointer: coarse)");
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);

// ---------- portraits ----------
let draw: ((look: Look, size: number) => string) | null = null;
let asked = false;
const subs = new Set<() => void>();
const cache = new Map<string, string | null>();
function subscribe(cb: () => void) {
  subs.add(cb);
  if (!asked) {
    asked = true;
    const go = () => import("../game/portrait").then((m) => { draw = m.portrait; subs.forEach((f) => f()); }).catch(() => {});
    if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
  }
  return () => { subs.delete(cb); };
}
function src(look: Look, size: number) {
  if (!draw) return null;
  const k = `${look.color}|${look.hat}|${size}`;
  let s = cache.get(k);
  if (s === undefined) {
    try { s = draw(look, size) || null; } catch { s = null; }
    if (s?.trimStart().startsWith("<")) s = `data:image/svg+xml;utf8,${encodeURIComponent(s)}`;
    cache.set(k, s);
  }
  return s;
}
export function Portrait({ look, big, className = "" }: { look: Look; big?: boolean; className?: string }) {
  const url = useSyncExternalStore(subscribe, () => src(look, big ? 384 : 144), () => null);
  return <span className={`sp-bird ${className}`}>{url ? <img src={url} alt="" draggable={false} /> : <FlatBird look={look} />}</span>;
}

// ---------- icons ----------
const ICONS = {
  bag: "M6 8h12l1 12H5zM9 8c0-5 6-5 6 0",
  mimic: "M4 5c5-2 11-2 16 0 0 9-3 14-8 15-5-1-8-6-8-15zM8 10h2M14 10h2M9 15c2 1.5 4 1.5 6 0",
  trouble: "M13 2 5 14h6l-1 8 9-13h-6z",
  report: "M5 20C6 10 11 4 20 3c0 9-5 14-13 14M5 20l8-10",
  fix: "M14 7a5 5 0 0 1 6-4l-3 3 1 2 3 1a5 5 0 0 1-7 3l-7 8-3-3 8-7z",
  job: "M3 9h18v11H3zM9 9V5h6v4M3 14h7M14 14h7M10 12.5h4v3h-4z",
  todo: "M5 5h14v14H5z",
  bell: "M5 17h14c-2-2-2-4-2-7 0-7-10-7-10 0 0 3 0 5-2 7zM10 20c1 1.4 3 1.4 4 0M12 5V3",
  hatch: "M4 19h16M6 19V9l12-4v14M10 13h.01",
  map: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14",
  mic: "M9 4h6v9H9zM5 11c0 9 14 9 14 0M12 18v3",
  micOff: "M9 4h6v9H9zM5 11c0 9 14 9 14 0M12 18v3M3 3l18 18",
  copy: "M8 8h12v12H8zM16 8V4H4v12h4",
  link: "M10 14l5-5M11 7l3-3c4-3 9 2 6 6l-3 3M13 17l-3 3c-4 3-9-2-6-6l3-3",
  check: "M4 13l5 5L20 6",
  x: "M5 5l14 14M19 5 5 19",
  down: "M5 9l7 7 7-7",
  edit: "M4 20l1-5L16 4l4 4L9 19z",
  chat: "M4 5h16v11H11l-5 4v-4H4z",
  soundOn: "M4 9h4l5-4v14l-5-4H4zM16 9c2 2 2 4 0 6M18.5 6c4 3.5 4 8.5 0 12",
  soundLow: "M4 9h4l5-4v14l-5-4H4zM16 9c2 2 2 4 0 6",
  soundOff: "M4 9h4l5-4v14l-5-4H4zM16 9l6 6M22 9l-6 6",
} as const;
export type IconName = keyof typeof ICONS;
export const Icon = ({ n }: { n: IconName }) => <svg className="sp-icon" viewBox="0 0 24 24" aria-hidden><path d={ICONS[n]} /></svg>;
export const Stamp = ({ children, tone = "ink" }: { children: ReactNode; tone?: "ink" | "red" | "mint" }) => <span className={`sp-stamp ${tone}`}>{children}</span>;
export function ConnMark({ conn }: { conn: Conn }) {
  if (conn === "open") return null;
  return <span className="sp-conn" role="status">{conn === "connecting" ? "Connecting" : conn === "retry" ? "Connection lost. Trying again" : "Disconnected"}</span>;
}

