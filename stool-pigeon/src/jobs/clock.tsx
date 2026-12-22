"use client";
import { useMemo, useRef, useState } from "react";
import { clockSolved, dist, genClock, setHour, setMinute, type Pt, type Time } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

const CX = 232, CY = 150;
const tip = (deg: number, r: number): Pt => ({ x: CX + Math.sin((deg * Math.PI) / 180) * r, y: CY - Math.cos((deg * Math.PI) / 180) * r });

export default function Clock({ seed, onSolve }: GameProps) {
  const p = useMemo(() => genClock(seed), [seed]);
  const [time, setTime] = useState<Time>(p.start);
  const now = useRef(time);
  const hand = useRef<"h" | "m">("m");
  const hourTip = tip(time.h * 30 + time.m / 2, 60);
  const minTip = tip(time.m * 6, 94);
  const drag = (at: Pt) => {
    const deg = (Math.atan2(at.x - CX, CY - at.y) * 180) / Math.PI;
    now.current = (hand.current === "h" ? setHour : setMinute)(now.current, (deg + 360) % 360);
    setTime(now.current);
  };
  return (
    <Stage
      onDown={(at) => { hand.current = dist(at, hourTip) < dist(at, minTip) ? "h" : "m"; drag(at); }}
      onMove={drag}
      onUp={() => { if (clockSolved(now.current, p.target)) onSolve(); }}
    >
      <g transform="rotate(-6 56 130)">
        <rect x="12" y="98" width="92" height="72" rx="3" fill="#ffe9a8" stroke={C.bark} strokeWidth="1.5" />
        <circle cx="58" cy="103" r="7" fill={C.orange} stroke={C.ink} strokeWidth="2" />
        <text x="58" y="150" textAnchor="middle" fontSize="32" fontWeight="800" fill={C.ink}>{`${p.target.h || 12}:${String(p.target.m).padStart(2, "0")}`}</text>
      </g>
      <circle cx={CX} cy={CY} r="122" fill={C.wood} stroke={C.bark} strokeWidth="4" />
      <circle cx={CX} cy={CY} r="110" fill="#fffaf0" stroke={C.ink} strokeWidth="3" />
      {Array.from({ length: 12 }, (_, i) => {
        const a = tip((i + 1) * 30, 79);
        const b = tip((i + 1) * 30, 108), c = tip((i + 1) * 30, 102);
        return (
          <g key={i}>
            <line x1={b.x} y1={b.y} x2={c.x} y2={c.y} stroke={C.ink} strokeWidth="3" />
            <text x={a.x} y={a.y + 5} textAnchor="middle" fontSize="15" fontWeight="700" fill={C.slate}>{i + 1}</text>
          </g>
        );
      })}
      <line x1={CX} y1={CY} x2={minTip.x} y2={minTip.y} stroke={C.orange} strokeWidth="7" strokeLinecap="round" />
      <line x1={CX} y1={CY} x2={hourTip.x} y2={hourTip.y} stroke={C.ink} strokeWidth="11" strokeLinecap="round" />
      <circle cx={minTip.x} cy={minTip.y} r="17" fill={C.orange} stroke={C.ink} strokeWidth="3" />
      <circle cx={hourTip.x} cy={hourTip.y} r="17" fill={C.slate} stroke={C.ink} strokeWidth="3" />
      <circle cx={CX} cy={CY} r="9" fill={C.mint} stroke={C.ink} strokeWidth="3" />
    </Stage>
  );
}
