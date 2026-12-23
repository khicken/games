"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { genGrip, GRIP_HALF, GRIP_SWEEP, gripAngle, gripHit, gripSolved } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

const CX = 180, CY = 200, R = 150;
const at = (deg: number, r: number) => `${CX + Math.sin((deg * Math.PI) / 180) * r} ${CY - Math.cos((deg * Math.PI) / 180) * r}`;
const arc = (a: number, b: number) => `M${at(a, R)} A${R} ${R} 0 0 1 ${at(b, R)} L${at(b, R - 40)} A${R - 40} ${R - 40} 0 0 0 ${at(a, R - 40)} Z`;

export default function Grip({ seed, prop, onSolve }: GameProps) {
  const p = useMemo(() => genGrip(seed), [seed]);
  const [hits, setHits] = useState(0);
  const [press, setPress] = useState<"" | "hit" | "miss">("");
  const needle = useRef<SVGGElement>(null);
  const s = useRef({ hits: 0, angle: gripAngle(0, p.phase) });
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      if (!gripSolved(s.current.hits)) {
        s.current.angle = gripAngle(Math.max(0, t - t0), p.phase);
        needle.current?.setAttribute("transform", `rotate(${s.current.angle} ${CX} ${CY})`);
        needle.current?.setAttribute("data-angle", String(s.current.angle));
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [p]);
  const zone = p.zones[Math.min(hits, 2)];
  return (
    <Stage
      onDown={() => {
        if (gripSolved(s.current.hits)) return;
        // judged on the needle that was on screen at the press
        const hit = gripHit(s.current.angle, p.zones[s.current.hits]);
        setPress(hit ? "hit" : "miss");
        // A miss takes one hit back, so blind taps do not finish the job.
        setHits(s.current.hits = hit ? s.current.hits + 1 : Math.max(0, s.current.hits - 1));
        if (!hit) return;
        if (gripSolved(s.current.hits)) onSolve();
      }}
      onUp={() => setPress("")}
    >
      <path d={arc(-GRIP_SWEEP - 6, GRIP_SWEEP + 6)} fill="#fffaf0" stroke={C.ink} strokeWidth="4" />
      <path data-zone={zone} d={arc(zone - GRIP_HALF, zone + GRIP_HALF)} fill={C.mint} stroke={C.ink} strokeWidth="3" />
      <g ref={needle}>
        <line x1={CX} y1={CY} x2={CX} y2={CY - R - 4} stroke={C.orange} strokeWidth="8" strokeLinecap="round" />
      </g>
      <circle cx={CX} cy={CY} r="18" fill={press === "miss" ? C.orange : press === "hit" ? C.mint : C.wood} stroke={C.ink} strokeWidth="4" />
      {[0, 1, 2].map((i) => <circle key={i} cx={130 + i * 50} cy="30" r="15" fill={i < hits ? C.mint : "#fffaf0"} stroke={C.ink} strokeWidth="4" />)}
      {/* squeeze handles close on the press */}
      {prop !== "guitar" && [-1, 1].map((d) => (
        <g key={d} transform={`translate(${CX + d * (press ? 34 : 56)} 256) rotate(${d * (press ? 4 : 14)})`}>
          <rect x="-16" y="-34" width="32" height="70" rx="15" fill={C.wood} stroke={C.ink} strokeWidth="4" />
          <path d="M-8 -12 H8 M-8 2 H8 M-8 16 H8" stroke={C.bark} strokeWidth="4" strokeLinecap="round" />
        </g>
      ))}
      {prop === "guitar" && (
        <g transform={`translate(${CX} 258) rotate(${press ? -2 : 0})`} stroke={C.ink} strokeWidth="4" strokeLinejoin="round">
          <path d="M-30 -7 H112 V7 H-30 Z" fill={C.bark} /><path d="M110 -11 H140 L146 0 L140 11 H110 Z" fill={C.wood} />
          <path d="M-26 -22 C-44 -28 -52 -16 -64 -20 C-92 -32 -122 -20 -122 2 C-122 26 -92 36 -64 24 C-52 20 -44 30 -26 24 C-12 18 -12 -16 -26 -22 Z" fill={C.orange} />
          <circle cx="-48" cy="1" r="11" fill={C.ink} /><path d="M-92 -3 H122 M-92 4 H122" stroke={C.cream} strokeWidth="1.5" /><path d="M-92 -12 V13" />
        </g>
      )}
    </Stage>
  );
}
