"use client";
import { useMemo, useRef, useState } from "react";
import { genPost, postSolved, sameStamp, type Pt, type Stamp } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

const COLORS = [C.orange, "#2fa98a", C.plum];
const colX = (i: number) => 48 + i * 88;
const HOME_Y = 240;

function Mark({ s, size }: { s: Stamp; size: number }) {
  const look = { fill: COLORS[s.color], stroke: C.ink, strokeWidth: 2.5, strokeLinejoin: "round" as const };
  if (s.shape === 0) return <circle r={size} {...look} />;
  if (s.shape === 1) return <path d={`M0 ${-size * 1.15} L${size * 1.15} ${size * 0.85} H${-size * 1.15} Z`} {...look} />;
  return <rect x={-size * 0.9} y={-size * 0.9} width={size * 1.8} height={size * 1.8} {...look} />;
}

export default function Post({ seed, onSolve }: GameProps) {
  const p = useMemo(() => genPost(seed), [seed]);
  const [posted, setPosted] = useState([false, false, false, false]);
  const [drag, setDrag] = useState<(Pt & { i: number }) | null>(null);
  const grab = useRef<{ i: number; dx: number; dy: number } | null>(null);
  const now = useRef(posted);
  return (
    <Stage
      onDown={(at) => {
        const i = Math.floor((at.x - 4) / 88);
        if (i < 0 || i > 3 || now.current[i] || at.y < 190) return;
        grab.current = { i, dx: colX(i) - at.x, dy: HOME_Y - at.y };
        setDrag({ i, x: colX(i), y: HOME_Y });
      }}
      onMove={(at) => {
        const g = grab.current;
        if (g) setDrag({ i: g.i, x: at.x + g.dx, y: at.y + g.dy });
      }}
      onUp={(at) => {
        const g = grab.current;
        if (!g) return;
        grab.current = null;
        setDrag(null);
        const slot = Math.max(0, Math.min(3, Math.floor((at.x + g.dx - 4) / 88)));
        if (at.y + g.dy > 180 || !sameStamp(p.slots[slot], p.letters[g.i])) return;
        now.current = now.current.map((v, i) => v || i === g.i);
        setPosted(now.current);
        if (postSolved(now.current)) onSolve();
      }}
    >
      <rect x="4" y="8" width="352" height="158" rx="10" fill={C.wood} stroke={C.bark} strokeWidth="4" />
      <rect y="186" width="360" height="114" fill="#d8c49a" />
      {p.slots.map((s, i) => {
        const full = p.letters.some((l, j) => posted[j] && sameStamp(l, s));
        return (
          <g key={i} transform={`translate(${colX(i)} 0)`}>
            <rect x="-38" y="18" width="76" height="138" rx="8" fill={full ? C.mint : C.cream} stroke={C.ink} strokeWidth="3" />
            <g transform="translate(0 62)"><Mark s={s} size={20} /></g>
            <rect x="-30" y="112" width="60" height="14" rx="7" fill={C.ink} />
            {full && <rect x="-24" y="104" width="48" height="14" fill="#fffaf0" stroke={C.ink} strokeWidth="2" />}
          </g>
        );
      })}
      {[0, 1, 2, 3].map((n) => (drag ? (drag.i + 1 + n) % 4 : n)).map((i) => {
        if (posted[i]) return null;
        const at = drag?.i === i ? drag : { x: colX(i), y: HOME_Y };
        return (
          <g key={i} style={{ transform: `translate(${at.x}px,${at.y}px)`, transition: drag?.i === i ? "none" : "transform .18s ease-out" }}>
            <rect x="-38" y="-30" width="76" height="60" rx="4" fill="#fffaf0" stroke={C.ink} strokeWidth="3" />
            <path d="M-38 -28 L0 4 L38 -28" fill="none" stroke="#c4b28a" strokeWidth="2.5" />
            <g transform="translate(14 8)"><Mark s={p.letters[i]} size={13} /></g>
          </g>
        );
      })}
    </Stage>
  );
}
