"use client";
import { useMemo, useRef, useState } from "react";
import { genMarquee, marqueeSolved, straighten, TILT } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

export default function Marquee({ seed, prop: word = "OPEN", onSolve }: GameProps) {
  const p = useMemo(() => genMarquee(seed), [seed]);
  const [tilts, setTilts] = useState(p.start);
  const now = useRef(tilts);
  return (
    <Stage
      onDown={(at) => {
        const i = Math.floor((at.x - 16) / 82);
        if (i < 0 || i > 3 || !now.current[i]) return;
        now.current = now.current.map((k, j) => (j === i ? straighten(k) : k));
        setTilts(now.current);
        if (marqueeSolved(now.current)) onSolve();
      }}
    >
      <rect width="360" height="300" fill={C.slate} />
      <path d="M8 66 Q180 14 352 66 V238 H8 Z" fill="#a8452c" stroke={C.ink} strokeWidth="5" />
      <rect x="16" y="90" width="328" height="126" rx="8" fill={C.ink} />
      {Array.from({ length: 11 }, (_, i) => [78, 228].map((y) => (
        <circle key={`${i}-${y}`} cx={30 + i * 30} cy={y} r="6" fill="#ffd873" stroke={C.ink} strokeWidth="2" />
      )))}
      {tilts.map((k, i) => (
        <g key={i} data-letter={i} style={{ transform: `translate(${57 + i * 82}px,153px) rotate(${k * TILT}deg)`, transition: "transform .1s ease-out" }}>
          <rect x="-33" y="-44" width="66" height="88" rx="9" fill={k ? C.cream : C.mint} stroke={C.orange} strokeWidth="4" />
          <text y="19" textAnchor="middle" fontSize="56" fontWeight="800" fill={C.ink}>{word[i]}</text>
          <rect x="-22" y="30" width="44" height="6" rx="3" fill={C.ink} />
        </g>
      ))}
      <path d="M52 238 V300 M308 238 V300" stroke={C.wood} strokeWidth="16" />
    </Stage>
  );
}
