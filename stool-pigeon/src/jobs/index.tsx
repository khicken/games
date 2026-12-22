"use client";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import type { JobKind, JobProps } from "../shared/contracts";
import { C, type GameProps } from "./stage";

const GAMES: Record<JobKind, ComponentType<GameProps>> = {
  clock: lazy(() => import("./clock")),
  coffee: lazy(() => import("./coffee")),
  crumbs: lazy(() => import("./crumbs")),
  grip: lazy(() => import("./grip")),
  kite: lazy(() => import("./kite")),
  marquee: lazy(() => import("./marquee")),
  photo: lazy(() => import("./photo")),
  pipes: lazy(() => import("./pipes")),
  post: lazy(() => import("./post")),
  scale: lazy(() => import("./scale")),
};
export const HINTS: Record<JobKind, string> = {
  clock: "Drag hands to match the note",
  coffee: "Hold to pour. Stop at line.",
  crumbs: "Crumbs in bowl. Flick pebbles off.",
  grip: "Tap when needle is in green",
  kite: "Drag knots. No strings crossing.",
  marquee: "Tap letters until they stand straight",
  photo: "Frame the landmark, then snap",
  pipes: "Turn pipes to water the plant",
  post: "Drop letters into matching slots",
  scale: "Add bread until both sides balance",
};

const CSS = `
.job-wrap{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:12px;pointer-events:none}
.job-card{pointer-events:auto;position:relative;width:min(420px,calc(100vw - 24px),calc((100dvh - 130px) * 1.2 + 28px));background:${C.cream};border:6px solid ${C.wood};border-radius:18px;box-shadow:0 0 0 2px ${C.bark},0 18px 40px rgba(10,12,24,.55),inset 0 0 0 2px #dccfb0;padding:8px;color:${C.ink};font-family:ui-rounded,"Nunito","Trebuchet MS",system-ui,sans-serif;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.job-head{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.job-title{flex:1;min-width:0;background:${C.ink};color:${C.cream};border-radius:9px;padding:5px 10px;line-height:1.25}
.job-title b{display:block;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.job-title span{display:block;font-size:13px;color:${C.mint};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.job-x{width:44px;height:44px;flex:none;border-radius:50%;border:3px solid ${C.ink};background:${C.orange};color:${C.ink};font-size:24px;font-weight:800;line-height:1;cursor:pointer}
.job-field{position:relative;aspect-ratio:6/5;background:${C.paper};border-radius:10px;overflow:hidden;box-shadow:inset 0 2px 8px rgba(110,72,48,.3)}
.job-stamp{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.job-stamp b{font-size:64px;letter-spacing:4px;color:#c2410c;border:8px double #c2410c;border-radius:14px;padding:4px 22px;background:rgba(251,244,226,.85);transform:rotate(-12deg);animation:job-stamp .18s cubic-bezier(.3,1.6,.5,1) both}
@keyframes job-stamp{from{transform:rotate(-12deg) scale(2.4);opacity:0}to{transform:rotate(-12deg) scale(1);opacity:1}}
@keyframes job-flash{from{opacity:.9}to{opacity:0}}
@media (max-width:600px){.job-wrap{align-items:flex-end;padding-bottom:calc(12px + env(safe-area-inset-bottom))}}
`;

export function JobPanel({ kind, seed, label, onDone, onClose }: JobProps & { kind: JobKind }) {
  const Game = GAMES[kind];
  const key = `${kind}:${seed}`;
  const [solved, setSolved] = useState("");
  const done = solved === key;
  const calls = useRef({ onDone, onClose });
  calls.current = { onDone, onClose };
  const onSolve = useCallback(() => setSolved(key), [key]);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => calls.current.onDone(), 350);
    return () => clearTimeout(t);
  }, [done]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.repeat) return;
      e.preventDefault();
      calls.current.onClose();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  return (
    <div className="job-wrap">
      <style>{CSS}</style>
      <div className="job-card" role="dialog" aria-label={label} data-job={kind} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
        <div className="job-head">
          <div className="job-title"><b>{label}</b><span>{HINTS[kind]}</span></div>
          <button type="button" className="job-x" aria-label="Close" onClick={() => calls.current.onClose()}>✕</button>
        </div>
        <div className="job-field">
          <Suspense fallback={null}><Game key={key} seed={seed} onSolve={onSolve} /></Suspense>
          {done && <div className="job-stamp"><b>DONE</b></div>}
        </div>
      </div>
    </div>
  );
}
