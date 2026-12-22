"use client";
import { useMemo, useRef, useState } from "react";
import { badStrings, dist, genKite, kiteSolved, type Pt } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

export default function Kite({ seed, onSolve }: GameProps) {
  const p = useMemo(() => genKite(seed), [seed]);
  const [nodes, setNodes] = useState<Pt[]>(p.start);
  const now = useRef(nodes);
  const drag = useRef<{ i: number; dx: number; dy: number } | null>(null);
  const bad = badStrings(nodes, p.edges);
  return (
    <Stage
      onDown={(at) => {
        let best = -1, d = 44;
        now.current.forEach((n, i) => { if (dist(at, n) < d) { best = i; d = dist(at, n); } });
        drag.current = best < 0 ? null : { i: best, dx: now.current[best].x - at.x, dy: now.current[best].y - at.y };
      }}
      onMove={(at) => {
        const g = drag.current;
        if (!g) return;
        const to = { x: Math.max(20, Math.min(340, at.x + g.dx)), y: Math.max(20, Math.min(280, at.y + g.dy)) };
        now.current = now.current.map((n, i) => (i === g.i ? to : n));
        setNodes(now.current);
      }}
      onUp={() => {
        if (!drag.current) return;
        drag.current = null;
        if (kiteSolved(now.current, p.edges)) onSolve();
      }}
    >
      <rect width="360" height="300" fill="#dfe6f2" />
      <path d="M296 22 L322 46 L296 86 L270 46 Z" fill={C.orange} opacity=".45" />
      <path d="M296 86 q-14 14 2 26 t-6 28" fill="none" stroke={C.orange} strokeWidth="2.5" opacity=".45" />
      {p.edges.map(([a, b], i) => (
        <line key={i} x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y} stroke={bad[i] ? "#d9541e" : "#1f9c7c"} strokeWidth="6" strokeLinecap="round" />
      ))}
      {nodes.map((n, i) => (
        <g key={i} transform={`translate(${n.x} ${n.y})`}>
          <circle r="19" fill={C.wood} stroke={C.ink} strokeWidth="4" />
          <path d="M-9 -5 L9 7 M-9 7 L9 -5" stroke={C.cream} strokeWidth="4" strokeLinecap="round" />
        </g>
      ))}
    </Stage>
  );
}
