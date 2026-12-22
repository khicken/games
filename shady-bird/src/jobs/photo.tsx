"use client";
import { useMemo, useRef, useState } from "react";
import { SUBJECTS } from "./art";
import { genPhoto, LANDMARKS, photoSolved, slotX } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

// each stands on y=0 and fits in 56x92
function Landmark({ kind }: { kind: (typeof LANDMARKS)[number] }) {
  const s = { stroke: C.ink, strokeWidth: 3, strokeLinejoin: "round" as const };
  if (kind === "belltower") return <g {...s}><path d="M-18 0 V-62 H18 V0 Z" fill="#d9a066" /><path d="M-23 -62 L0 -92 L23 -62 Z" fill="#a8452c" /><circle cy="-44" r="11" fill={C.cream} /><path d="M0 -44 V-51 M0 -44 H6" fill="none" /></g>;
  if (kind === "mill") return <g {...s}><path d="M-22 0 L-12 -56 H12 L22 0 Z" fill={C.cream} /><path d="M-24 -84 L24 -36 M24 -84 L-24 -36" fill="none" strokeWidth="11" /><path d="M-24 -84 L24 -36 M24 -84 L-24 -36" fill="none" stroke={C.wood} strokeWidth="6" /><circle cy="-60" r="6" fill={C.orange} /></g>;
  if (kind === "tank") return <g {...s}><path d="M-18 0 L-12 -44 M18 0 L12 -44 M-16 -16 L14 -36 M16 -16 L-14 -36" fill="none" /><path d="M-24 -44 V-76 H24 V-44 Z" fill={C.slate} /><path d="M-27 -76 L0 -90 L27 -76 Z" fill={C.mint} /></g>;
  if (kind === "dome") return <g {...s}><path d="M-27 0 V-34 H27 V0 Z" fill="#e9d8b4" /><path d="M-23 -34 A23 30 0 0 1 23 -34 Z" fill={C.mint} /><path d="M0 -64 V-82" /><circle cy="-83" r="5" fill={C.orange} /><path d="M-14 0 V-24 M0 0 V-24 M14 0 V-24" fill="none" /></g>;
  return <g {...s}><path d="M-17 0 L-11 -62 H11 L17 0 Z" fill="#fffaf0" /><path d="M-15 -20 H15 L14 -34 H-14 Z" fill="#d9541e" /><path d="M-13 -62 V-78 H13 V-62 Z" fill="#ffd873" /><path d="M-16 -78 L0 -91 L16 -78 Z" fill={C.ink} /></g>;
}

export default function Photo({ seed, prop = "", onSolve }: GameProps) {
  const p = useMemo(() => genPhoto(seed), [seed]);
  // the station's subject takes the target's place; the other four stay as decoys
  const shots = p.order.map((k, i) => (i === p.target && SUBJECTS[prop]) || <Landmark kind={k} />);
  const [x, setX] = useState(p.startX);
  const [flash, setFlash] = useState(0);
  const [down, setDown] = useState(false);
  const now = useRef(x);
  const grab = useRef<number | null>(null);
  const on = photoSolved(x, p.target);
  const move = (at: number) => { now.current = Math.max(36, Math.min(324, at)); setX(now.current); };
  return (
    <Stage
      onDown={(at) => {
        if (at.y > 238) {
          setDown(true);
          setFlash((n) => n + 1);
          if (photoSolved(now.current, p.target)) onSolve();
          return;
        }
        // grabbing the frame keeps the offset; a press elsewhere brings the frame there
        grab.current = Math.abs(at.x - now.current) < 36 ? now.current - at.x : 0;
        move(at.x + grab.current);
      }}
      onMove={(at) => { if (grab.current !== null) move(at.x + grab.current); }}
      onUp={() => { grab.current = null; setDown(false); }}
    >
      <rect width="360" height="236" fill="#f3b98a" />
      <rect y="228" width="360" height="72" fill={C.wood} />
      <path d="M0 228 V196 H28 V212 H74 V188 H104 V228 M150 228 V200 H190 V228 M240 228 V192 H262 V206 H318 V184 H360 V228 Z" fill="#d99a7a" />
      {shots.map((shot, i) => <g key={i} transform={`translate(${slotX(i)} 228)`}>{shot}</g>)}
      <g transform="rotate(-4 180 66)">
        <rect x="136" y="10" width="88" height="110" rx="3" fill="#fffaf0" stroke={C.bark} strokeWidth="2" />
        <g transform="translate(180 112)">{shots[p.target]}</g>
        <circle cx="180" cy="12" r="7" fill={C.orange} stroke={C.ink} strokeWidth="2" />
      </g>
      <g transform={`translate(${x} 0)`} fill="none" strokeLinecap="round">
        <rect x="-34" y="126" width="68" height="108" fill={on ? C.mint : "#fff"} opacity={on ? 0.25 : 0.15} />
        {[C.ink, on ? C.mint : "#fffaf0"].map((c, i) => (
          <path key={i} d="M-34 146 V126 H-14 M14 126 H34 V146 M34 214 V234 H14 M-14 234 H-34 V214" stroke={c} strokeWidth={i ? 5 : 10} />
        ))}
      </g>
      <g transform={`translate(180 268) scale(${down ? 0.9 : 1})`}>
        <rect x="-46" y="-24" width="92" height="48" rx="24" fill={C.orange} stroke={C.ink} strokeWidth="4" />
        <path d="M-18 -9 H-9 L-5 -14 H5 L9 -9 H18 V13 H-18 Z" fill={C.cream} stroke={C.ink} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cy="2" r="7" fill={C.ink} />
      </g>
      {flash > 0 && <rect key={flash} width="360" height="236" fill="#fff" pointerEvents="none" style={{ animation: "job-flash .25s forwards" }} />}
    </Stage>
  );
}
