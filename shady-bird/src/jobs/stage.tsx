"use client";
import { useRef, type PointerEvent, type ReactNode } from "react";
import type { Pt } from "./puzzles";

export const C = { ink: "#1c2033", cream: "#f3e9d2", paper: "#fbf4e2", orange: "#f2813b", mint: "#7fd8be", wood: "#a9744a", bark: "#6e4830", slate: "#4a5578", plum: "#8d6bc4" };
export type GameProps = { seed: number; prop?: string; onSolve(): void };

type Handler = (p: Pt, e: PointerEvent<SVGSVGElement>) => void;

// SVG playfield. Pointer positions arrive in stage units and stay captured until release.
export function Stage({ children, onDown, onMove, onUp }: { children: ReactNode; onDown?: Handler; onMove?: Handler; onUp?: Handler }) {
  const active = useRef<number | null>(null);
  const at = (e: PointerEvent<SVGSVGElement>): Pt => {
    const m = e.currentTarget.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: p.x, y: p.y };
  };
  const end: Handler = (p, e) => {
    if (active.current !== e.pointerId) return;
    active.current = null;
    onUp?.(p, e);
  };
  return (
    <svg
      viewBox="0 0 360 300"
      width="100%"
      data-stage=""
      style={{ display: "block", touchAction: "none", cursor: "pointer" }}
      onPointerDown={(e) => {
        if (active.current !== null || e.button !== 0) return; // one finger at a time
        e.preventDefault();
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        onDown?.(at(e), e);
      }}
      onPointerMove={(e) => { if (active.current === e.pointerId) onMove?.(at(e), e); }}
      onPointerUp={(e) => end(at(e), e)}
      onPointerCancel={(e) => end(at(e), e)}
      onLostPointerCapture={(e) => end(at(e), e)}
    >
      {children}
    </svg>
  );
}
