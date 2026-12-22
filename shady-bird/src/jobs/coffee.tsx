"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { coffeeSolved, genCoffee, overPoured, POUR_BAND, POUR_PER_S } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

const TOP = 112, H = 152, L = 118, W = 124;
const CUPS = [C.mint, C.orange, C.plum];

export default function Coffee({ seed, onSolve }: GameProps) {
  const p = useMemo(() => genCoffee(seed), [seed]);
  const [view, setView] = useState({ level: p.start, pouring: false, spill: false });
  const s = useRef({ level: p.start, raf: 0, timer: 0 });
  const stop = () => { cancelAnimationFrame(s.current.raf); s.current.raf = 0; };
  useEffect(() => () => { stop(); clearTimeout(s.current.timer); }, []);

  const down = () => {
    if (s.current.timer) return; // still emptying
    let last = performance.now();
    const step = (t: number) => {
      s.current.level += (Math.max(0, t - last) / 1000) * POUR_PER_S;
      last = t;
      if (overPoured(s.current.level, p.line)) {
        stop();
        setView({ level: s.current.level, pouring: false, spill: true });
        s.current.timer = window.setTimeout(() => {
          s.current.level = 0;
          s.current.timer = 0;
          setView({ level: 0, pouring: false, spill: false });
        }, 500);
        return;
      }
      setView({ level: s.current.level, pouring: true, spill: false });
      s.current.raf = requestAnimationFrame(step);
    };
    s.current.raf = requestAnimationFrame(step);
  };
  const up = () => {
    if (!s.current.raf) return;
    stop();
    setView({ level: s.current.level, pouring: false, spill: false });
    if (coffeeSolved(s.current.level, p.line)) onSolve();
  };

  const y = TOP + H - view.level * H;
  const lineY = TOP + H - p.line * H;
  const good = coffeeSolved(view.level, p.line);
  return (
    <Stage onDown={down} onUp={up}>
      <rect x="0" y="272" width="360" height="28" fill={C.wood} />
      {view.pouring && <path d={`M168 70 Q178 84 178 100 L178 ${y}`} fill="none" stroke="#6b3d22" strokeWidth="9" strokeLinecap="round" />}
      <g transform={view.pouring ? "rotate(16 130 52)" : ""} stroke={C.ink} strokeWidth="3.5" strokeLinejoin="round">
        <path d="M82 28 Q82 12 106 12 Q130 12 130 28" fill="none" strokeWidth="7" />
        <path d="M70 30 H142 L134 82 H78 Z" fill={C.slate} />
        <path d="M138 46 L172 66 L166 74 L136 62 Z" fill={C.slate} />
      </g>
      <path d={`M${L + W} 150 q46 4 40 40 q-6 34 -40 32`} fill="none" stroke={C.ink} strokeWidth="18" />
      <path d={`M${L + W} 150 q46 4 40 40 q-6 34 -40 32`} fill="none" stroke={CUPS[p.cup]} strokeWidth="12" />
      <rect x={L} y={TOP} width={W} height={H + 10} rx="14" fill="#fffaf0" stroke={C.ink} strokeWidth="4" />
      <rect x={L + 4} y={y} width={W - 8} height={Math.max(0, TOP + H - y)} fill="#6b3d22" />
      <rect x={L + 4} y={y} width={W - 8} height={view.level > 0.01 ? 6 : 0} fill="#c9955f" />
      <rect x={L - 8} y={lineY - POUR_BAND * H} width={W + 16} height={POUR_BAND * 2 * H} fill={C.mint} opacity={good ? 0.55 : 0.3} />
      <line x1={L - 24} x2={L + W + 8} y1={lineY} y2={lineY} stroke={C.orange} strokeWidth="4" strokeDasharray="10 6" />
      <path d={`M${L - 46} ${lineY - 12} L${L - 22} ${lineY} L${L - 46} ${lineY + 12} Z`} fill={C.orange} stroke={C.ink} strokeWidth="3" />
      <rect x={L} y={TOP + H + 2} width={W} height="10" rx="5" fill={CUPS[p.cup]} stroke={C.ink} strokeWidth="3" />
      {view.spill && <path d={`M${L - 6} ${TOP + 30} q-22 30 0 44 q22 -14 0 -44 M${L + W + 4} ${TOP - 8} q-16 22 0 32 q16 -10 0 -32 M${L + 30} ${TOP - 34} q-14 20 0 28 q14 -8 0 -28`} fill="#8a5534" />}
    </Stage>
  );
}
