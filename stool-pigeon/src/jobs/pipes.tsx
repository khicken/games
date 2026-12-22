"use client";
import { useMemo, useRef, useState } from "react";
import { flow, genPipes } from "./puzzles";
import { C, Stage, type GameProps } from "./stage";

const OX = 60, OY = 30, S = 80;
const WATER = "#3fb8e0";

export default function Pipes({ seed, onSolve }: GameProps) {
  const p = useMemo(() => genPipes(seed), [seed]);
  // rotation only counts up, so the turn always animates clockwise
  const [tiles, setTiles] = useState(p.start);
  const now = useRef(tiles);
  const { wet, done } = flow(tiles, p.inRow, p.outRow);
  const inY = OY + p.inRow * S + S / 2, outY = OY + p.outRow * S + S / 2;
  return (
    <Stage
      onDown={(at) => {
        const x = Math.floor((at.x - OX) / S), y = Math.floor((at.y - OY) / S);
        if (x < 0 || x > 2 || y < 0 || y > 2 || flow(now.current, p.inRow, p.outRow).done) return;
        now.current = now.current.map((t, i) => (i === y * 3 + x ? { ...t, rot: t.rot + 1 } : t));
        setTiles(now.current);
        if (flow(now.current, p.inRow, p.outRow).done) onSolve();
      }}
    >
      <rect x={OX - 8} y={OY - 8} width={S * 3 + 16} height={S * 3 + 16} rx="12" fill={C.wood} stroke={C.bark} strokeWidth="4" />
      {tiles.map((t, i) => {
        const d = t.bend ? "M0 -40 Q0 0 40 0" : "M0 -40 V40";
        return (
          <g key={i} transform={`translate(${OX + (i % 3) * S + 40} ${OY + Math.floor(i / 3) * S + 40})`}>
            <rect x="-38" y="-38" width="76" height="76" rx="9" fill={C.cream} />
            <g data-tile={i} style={{ transform: `rotate(${t.rot * 90}deg)`, transition: "transform .1s ease-out" }} fill="none">
              <path d={d} stroke={C.ink} strokeWidth="26" />
              <path d={d} stroke="#c9d0de" strokeWidth="18" />
              <path d={d} stroke={wet.includes(i) ? WATER : "#8b93a7"} strokeWidth="9" />
            </g>
          </g>
        );
      })}
      <g stroke={C.ink} strokeWidth="4" strokeLinejoin="round">
        <rect x="0" y={inY - 11} width="52" height="22" fill={WATER} />
        <path d={`M26 ${inY - 11} V${inY - 28} M14 ${inY - 28} H38`} strokeWidth="7" stroke={C.orange} />
        <rect x="308" y={outY - 9} width="16" height="18" fill={done ? WATER : "#c9d0de"} />
        <path d={`M322 ${outY + 4} H356 L350 ${outY + 32} H328 Z`} fill={C.orange} />
        {done ? (
          <g fill={C.mint}><path d={`M339 ${outY + 4} V${outY - 24}`} /><circle cx="339" cy={outY - 29} r="11" fill="#ffd873" /></g>
        ) : (
          <path d={`M339 ${outY + 4} q0 -22 -14 -18`} fill="none" stroke="#7a8a5a" />
        )}
      </g>
    </Stage>
  );
}
