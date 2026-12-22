"use client";
import { useMemo, useRef, useState } from "react";
import { genScale, PAN_MAX, scaleSolved, total } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

const WIDTH = [0, 36, 46, 56];
// spot i on the right pan, relative to the pan
const spot = (i: number) => ({ x: ((i % 2) * 2 - 1) * 29, y: -16 - Math.floor(i / 2) * 28 });
const trayX = (w: number) => 90 * w;

function Loaf({ w }: { w: number }) {
  const half = WIDTH[w] / 2;
  return (
    <g>
      <path d={`M${-half} 13 V-3 Q${-half} -15 0 -15 Q${half} -15 ${half} -3 V13 Z`} fill="#e0a458" stroke="#7a4216" strokeWidth="3" strokeLinejoin="round" />
      {Array.from({ length: w }, (_, i) => <circle key={i} cx={(i - (w - 1) / 2) * 13} cy="1" r="4.5" fill={C.ink} />)}
    </g>
  );
}

export default function Scale({ seed, onSolve }: GameProps) {
  const p = useMemo(() => genScale(seed), [seed]);
  const [pan, setPan] = useState<number[]>(p.start);
  const now = useRef(pan);
  const tilt = Math.max(-11, Math.min(11, (total(pan) - p.target) * 3));
  const rad = (tilt * Math.PI) / 180;
  const end = (d: number) => ({ x: 180 + d * Math.cos(rad) * 104, y: 46 + d * Math.sin(rad) * 104 });
  const set = (next: number[]) => {
    now.current = next;
    setPan(next);
    if (scaleSolved(next, p.target)) onSolve();
  };
  return (
    <Stage
      onDown={(at) => {
        if (scaleSolved(now.current, p.target)) return;
        if (at.y > 232) {
          const w = Math.round(at.x / 90);
          if (w >= 1 && w <= 3 && now.current.length < PAN_MAX) set([...now.current, w]);
          return;
        }
        // any press over the right pan takes the nearest loaf back
        const base = end(1);
        if (at.x < 215 || !now.current.length) return;
        let best = 0, d = Infinity;
        now.current.forEach((_, i) => {
          const s = spot(i), q = Math.hypot(at.x - base.x - s.x, at.y - base.y - 130 - s.y);
          if (q < d) { best = i; d = q; }
        });
        if (d < 45) set(now.current.filter((_, i) => i !== best));
      }}
    >
      <path d="M180 46 V208 M140 214 H220" stroke={C.bark} strokeWidth="14" strokeLinecap="round" />
      <line x1={end(-1).x} y1={end(-1).y} x2={end(1).x} y2={end(1).y} stroke={C.ink} strokeWidth="10" strokeLinecap="round" />
      <circle cx="180" cy="46" r="12" fill={tilt ? C.orange : C.mint} stroke={C.ink} strokeWidth="4" />
      {[-1, 1].map((d) => (
        <g key={d} style={{ transform: `translate(${end(d).x}px,${end(d).y}px)`, transition: "transform .2s ease-out" }}>
          <path d="M0 0 L-62 130 M0 0 L62 130" stroke={C.slate} strokeWidth="2.5" fill="none" />
          <path d="M-66 130 H66 Q52 150 0 150 Q-52 150 -66 130 Z" fill={C.mint} stroke={C.ink} strokeWidth="3.5" />
          {d < 0 ? (
            <g transform="translate(0 130)">
              <path d="M-34 0 Q-46 -46 -15 -62 L-22 -76 H22 L15 -62 Q46 -46 34 0 Z" fill="#d8c49a" stroke={C.ink} strokeWidth="3.5" strokeLinejoin="round" />
              <path d="M-16 -62 H16" stroke={C.orange} strokeWidth="6" />
              <text y="-18" textAnchor="middle" fontSize="34" fontWeight="800" fill={C.ink}>{p.target}</text>
            </g>
          ) : (
            pan.map((w, i) => <g key={i} data-loaf={i} transform={`translate(${spot(i).x} ${130 + spot(i).y})`}><Loaf w={w} /></g>)
          )}
        </g>
      ))}
      <rect x="30" y="232" width="300" height="64" rx="12" fill={C.wood} stroke={C.bark} strokeWidth="4" />
      {[1, 2, 3].map((w) => (
        <g key={w} transform={`translate(${trayX(w)} 264)`}>
          <rect x="-40" y="-26" width="80" height="52" rx="10" fill={C.cream} />
          <g transform="translate(-6 2)"><Loaf w={w} /></g>
          <text x="31" y="-8" textAnchor="middle" fontSize="18" fontWeight="800" fill={C.ink}>{w}</text>
        </g>
      ))}
    </Stage>
  );
}
