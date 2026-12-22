"use client";
import { useMemo, useRef, useState } from "react";
import { BOWL_R, crumbsSolved, dist, flick, genCrumbs, type Pt, type Where } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

const CRUMB = ["M-18 -4 L-8 -16 L9 -13 L19 1 L9 15 L-11 13 Z", "M-16 -12 L4 -17 L18 -3 L12 14 L-6 10 L-19 4 Z", "M-19 2 L-10 -13 L13 -15 L17 8 L1 17 L-13 12 Z", "M-14 -15 L12 -12 L19 6 L3 13 L-9 18 L-18 -1 Z"];
const PEBBLE = [[22, 15, 0], [19, 17, 20], [21, 14, -25], [17, 17, 0]];

export default function Crumbs({ seed, onSolve }: GameProps) {
  const p = useMemo(() => genCrumbs(seed), [seed]);
  const [items, setItems] = useState(() => p.items.map((it) => ({ x: it.x, y: it.y, where: "table" as Where })));
  const now = useRef(items);
  const drag = useRef<{ i: number; dx: number; dy: number; from: Pt; trail: (Pt & { t: number })[] } | null>(null);
  const [held, setHeld] = useState(-1);
  const put = (i: number, at: Pt, where: Where) => {
    now.current = now.current.map((v, j) => (j === i ? { x: at.x, y: at.y, where } : v));
    setItems(now.current);
  };
  return (
    <Stage
      onDown={(at, e) => {
        let best = -1, d = 44;
        now.current.forEach((v, i) => { if (v.where === "table" && dist(at, v) < d) { best = i; d = dist(at, v); } });
        if (best < 0) return;
        const v = now.current[best];
        drag.current = { i: best, dx: v.x - at.x, dy: v.y - at.y, from: { x: v.x, y: v.y }, trail: [{ ...at, t: e.timeStamp }] };
        setHeld(best);
      }}
      onMove={(at, e) => {
        const g = drag.current;
        if (!g) return;
        g.trail.push({ ...at, t: e.timeStamp });
        put(g.i, { x: at.x + g.dx, y: at.y + g.dy }, "table");
      }}
      onUp={(at, e) => {
        const g = drag.current;
        if (!g) return;
        drag.current = null;
        setHeld(-1);
        const old = g.trail.find((s) => e.timeStamp - s.t < 90);
        const dt = old ? Math.max(16, e.timeStamp - old.t) / 1000 : 1;
        const v = old ? { x: (at.x - old.x) / dt, y: (at.y - old.y) / dt } : { x: 0, y: 0 };
        const res = flick(p.items[g.i].crumb, g.from, { x: at.x + g.dx, y: at.y + g.dy }, v, p.bowl);
        const inBowl = now.current.filter((o) => o.where === "bowl").length;
        const to = res.where === "bowl" ? { x: p.bowl.x + ((inBowl % 2) * 2 - 1) * 14, y: p.bowl.y + (inBowl > 1 ? 12 : -8) } : res.to;
        put(g.i, to, res.where);
        if (crumbsSolved(p.items, now.current.map((o) => o.where))) onSolve();
      }}
    >
      <rect width="360" height="300" fill={C.slate} />
      <rect x="24" y="16" width="312" height="268" rx="16" fill="#c6935f" stroke={C.bark} strokeWidth="5" />
      {[70, 134, 198, 244].map((y) => <path key={y} d={`M32 ${y} q80 -9 150 0 t146 0`} fill="none" stroke="#b07f4e" strokeWidth="3" />)}
      <circle cx={p.bowl.x} cy={p.bowl.y} r={BOWL_R + 4} fill={C.mint} stroke={C.ink} strokeWidth="4" />
      <circle cx={p.bowl.x} cy={p.bowl.y} r={BOWL_R - 8} fill="#eafaf4" stroke={C.ink} strokeWidth="2" />
      {items.map((v, i) => {
        const it = p.items[i];
        const [rx, ry, rot] = PEBBLE[it.shape];
        return (
          <g key={i} data-item={i} style={{ transform: `translate(${v.x}px,${v.y}px) scale(${held === i ? 1.15 : v.where === "bowl" ? 0.8 : 1})`, transition: held === i ? "none" : "transform .22s ease-out, opacity .22s", opacity: v.where === "away" ? 0 : 1 }}>
            {it.crumb ? (
              <>
                <path d={CRUMB[it.shape]} fill="#f6d38b" stroke="#8a4b1f" strokeWidth="4" strokeLinejoin="round" />
                <circle cx="-5" cy="-3" r="3" fill="#d99a4e" />
                <circle cx="7" cy="5" r="2.5" fill="#d99a4e" />
              </>
            ) : (
              <>
                <ellipse rx={rx} ry={ry} transform={`rotate(${rot})`} fill="#8b93a7" stroke={C.ink} strokeWidth="3" />
                <ellipse cx="-6" cy="-6" rx="7" ry="4" fill="#c3c9d8" />
              </>
            )}
          </g>
        );
      })}
    </Stage>
  );
}
