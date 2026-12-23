import type { ReactNode } from "react";
import { C } from "./stage";

const s = { stroke: C.ink, strokeWidth: 3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const dot = (x: number, y: number, r = 2.5) => <circle cx={x} cy={y} r={r} fill={C.ink} stroke="none" />;

// photo targets: each stands on y=0 and fits in 56x92, like the decoy landmarks
export const SUBJECTS: Record<string, ReactNode> = {
  fog: (
    <g {...s}>
      <path d="M-18 -34 Q-30 -36 -27 -49 Q-26 -59 -15 -58 Q-14 -76 3 -74 Q17 -73 17 -60 Q29 -60 27 -47 Q28 -35 16 -34 Z" fill="#fff" />
      <path d="M-14 -53 q4 4 8 0 M6 -53 q4 4 8 0 M-3 -44 q3 3 6 0" fill="none" strokeWidth="2.5" />
      {["M-26 -23 q9 -7 18 0 t18 0 t16 0", "M-22 -9 q9 -7 18 0 t18 0 t10 0"].map((d) => (
        <g key={d} fill="none"><path d={d} strokeWidth="9" /><path d={d} stroke="#fff" strokeWidth="4" /></g>
      ))}
    </g>
  ),
  "sea lion": (
    <g {...s}>
      <path d="M-27 0 Q-24 -12 0 -12 Q24 -12 27 0 Z" fill="#8b93a7" />
      <path d="M-25 -20 L-14 -18 Q-12 -38 -2 -48 Q-6 -68 8 -72 Q20 -74 21 -64 L27 -60 Q28 -53 18 -52 Q22 -28 13 -10 L22 -6 L4 -6 L1 -14 Q-10 -10 -17 -12 L-27 -8 L-21 -15 Z" fill="#8a5a3c" />
      {dot(11, -63)}
      {dot(25, -58, 3)}
      <path d="M20 -55 L10 -52 M20 -54 L13 -47 M2 -34 L-3 -12 L10 -9" fill="none" strokeWidth="2" />
    </g>
  ),
  lion: (
    <g {...s}>
      <path d="M-27 0 V-18 H27 V0 Z" fill="#c9d0de" />
      <path d="M-23 -18 Q-25 -40 -8 -40 H8 V-18 Z" fill="#e8b25c" />
      <path d="M-22 -22 q-8 -10 -1 -18" fill="none" />
      <circle cx="8" cy="-49" r="21" fill="#b9682f" />
      <circle cx="-4" cy="-63" r="5" fill="#e8b25c" />
      <circle cx="20" cy="-63" r="5" fill="#e8b25c" />
      <circle cx="8" cy="-48" r="13" fill="#f2c97d" />
      {dot(3, -52)}
      {dot(13, -52)}
      <path d="M5 -46 H11 L8 -42 Z" fill={C.ink} />
      <path d="M8 -42 q-1 4 -5 3 M8 -42 q1 4 5 3" fill="none" strokeWidth="2" />
      <path d="M-6 -18 V-24 H6 V-18 M11 -18 V-24 H23 V-18" fill="#e8b25c" />
    </g>
  ),
  bridge: (
    <g {...s}>
      <path d="M-28 0 q7 -5 14 0 t14 0 t14 0 t14 0" fill="none" stroke="#3f7fb0" />
      <path d="M-16 -4 V-76 H16 V-4 H10 V-48 Q10 -58 5 -64 Q1 -58 1 -48 V-4 H-1 V-48 Q-1 -58 -5 -64 Q-10 -58 -10 -48 V-4 Z" fill="#d9a066" />
      <path d="M-19 -76 H19 V-83 H-19 Z" fill="#b9682f" />
      <path d="M-28 -34 Q-18 -50 -15 -74 M28 -34 Q18 -50 15 -74 M-22 -43 V-28 M22 -43 V-28" fill="none" strokeWidth="2" />
      <path d="M-28 -28 H28 V-20 H-28 Z" fill={C.slate} />
    </g>
  ),
  mountain: (
    <g {...s}>
      <circle cx="15" cy="-74" r="10" fill="#ffd873" />
      <path d="M-28 0 L-10 -56 L-2 -40 L8 -58 L28 0 Z" fill="#8fae6a" />
      <path d="M-15 -40 L-10 -56 L-2 -40 L-7 -44 L-10 -40 Z M2 -47 L8 -58 L13 -44 L8 -48 Z" fill="#fffaf0" />
      <path d="M-28 0 Q-12 -22 4 -8 Q16 -18 28 0 Z" fill="#d9b45c" />
    </g>
  ),
  goose: (
    <g {...s}>
      <path d="M-10 -12 V-2 H-17 M5 -12 V-2 H-2" fill="none" stroke="#e8701a" strokeWidth="4" />
      <path d="M-27 -42 L-14 -34 Q-6 -38 4 -36 Q2 -50 4 -62 Q5 -80 16 -78 Q27 -76 23 -64 Q16 -52 19 -36 Q24 -14 0 -10 Q-22 -10 -22 -28 Z" fill="#fff" />
      <path d="M-14 -30 L-27 -68 L-17 -60 L-15 -70 L-7 -56 L-4 -65 Q4 -42 0 -28 Z" fill="#e3e8f0" />
      <path d="M22 -73 L28 -70 L21 -66 L27 -61 L20 -62 Z" fill="#f2813b" strokeWidth="2.5" />
      {dot(15, -68)}
      <path d="M9 -76 L19 -71" fill="none" />
    </g>
  ),
};

// scale loads: each stands on y=0 of the left pan and fits in 90x84
export const LOADS: Record<string, ReactNode> = {
  crab: (
    <g {...s}>
      <path d="M-24 -18 L-40 -14 L-42 -4 M-24 -10 L-32 -2 M24 -18 L40 -14 L42 -4 M24 -10 L32 -2" fill="none" strokeWidth="4" />
      <path d="M-22 -32 L-32 -46 M22 -32 L32 -46" fill="none" strokeWidth="5" />
      {[-1, 1].map((d) => <path key={d} transform={`translate(${d * 34} -56) scale(${d} 1)`} d="M0 14 Q-13 8 -10 -6 Q-7 -16 3 -16 L-1 -4 L11 -12 Q17 4 0 14 Z" fill="#e2553a" />)}
      <ellipse cy="-23" rx="29" ry="20" fill="#e2553a" />
      <path d="M-9 -40 V-52 M9 -40 V-52" fill="none" />
      <circle cx="-9" cy="-54" r="7" fill="#fff" />
      <circle cx="9" cy="-54" r="7" fill="#fff" />
      {dot(-8, -53, 3)}
      {dot(8, -53, 3)}
      <path d="M-18 -66 L-3 -59 M18 -66 L3 -59 M-8 -19 q8 -8 16 0" fill="none" />
    </g>
  ),
  tea: (
    <g {...s}>
      <path d="M-28 -2 V-56 H28 V-2 Z" fill="#2fa98a" />
      <path d="M-31 -56 V-66 H31 V-56 Z" fill={C.wood} />
      <rect x="-20" y="-50" width="40" height="22" rx="4" fill={C.cream} />
      <text y="-33" textAnchor="middle" fontSize="17" fontWeight="800" fill={C.ink} stroke="none">TEA</text>
      <path d="M2 -66 Q-2 -84 18 -84 Q18 -68 2 -66 Z M2 -66 L11 -76" fill="#8fce6a" />
    </g>
  ),
  books: (
    <g {...s}>
      {[["#a8452c", -36, -20, 70], ["#4a5578", -30, -36, 66], ["#2fa98a", -34, -52, 62], ["#8d6bc4", -26, -68, 58]].map(([fill, x, y, w]) => (
        <g key={fill}>
          <rect x={x} y={y} width={w} height="16" rx="3" fill={fill as string} />
          <path d={`M${+x + +w - 12} ${+y + 3} h9 v10 h-9 Z`} fill={C.cream} strokeWidth="2" />
        </g>
      ))}
    </g>
  ),
  socks: (
    <g {...s}>
      {[[-22, -2, "#f2813b"], [14, -8, "#7fd8be"]].map(([x, y, fill]) => (
        <g key={fill} transform={`translate(${x} ${y})`}>
          <path d="M-8 -66 H12 V-30 Q12 -22 18 -18 Q28 -12 24 -4 Q19 3 8 -2 L-4 -10 Q-8 -14 -8 -22 Z" fill={fill as string} />
          <path d="M-8 -56 H12 M-8 -48 H12" fill="none" stroke="#fffaf0" strokeWidth="4" />
        </g>
      ))}
      {[[-38, -46], [0, -40], [40, -44], [-6, -76]].map(([x, y]) => <path key={x} transform={`translate(${x} ${y})`} d="M0 -8 Q7 3 0 6 Q-7 3 0 -8 Z" fill="#3fb8e0" strokeWidth="2" />)}
    </g>
  ),
  kid: (
    <g {...s}>
      <path d="M-13 -22 L-30 -6 M13 -22 L30 -6" fill="none" strokeWidth="11" />
      <path d="M-13 -22 L-30 -6 M13 -22 L30 -6" fill="none" stroke={C.slate} strokeWidth="6" />
      <path d="M-18 -10 Q-20 -46 0 -46 Q20 -46 18 -10 Z" fill="#f2813b" />
      <path d="M-15 -36 L-30 -52 M15 -36 L30 -52" fill="none" />
      <circle cy="-58" r="17" fill="#f2c9a0" />
      <path d="M-17 -60 Q-16 -78 0 -77 Q16 -78 17 -60 Q4 -64 -2 -70 Q-6 -62 -17 -60 Z" fill="#6e4830" />
      {dot(-6, -57)}
      {dot(6, -57)}
      <path d="M-6 -49 q6 6 12 0" fill="none" />
    </g>
  ),
  pumpkin: (
    <g {...s}>
      <path d="M-4 -56 Q-4 -72 8 -76 L12 -69 Q5 -66 6 -56 Z" fill="#6f8f4e" />
      <ellipse cx="-22" cy="-30" rx="22" ry="27" fill="#e8701a" />
      <ellipse cx="22" cy="-30" rx="22" ry="27" fill="#e8701a" />
      <ellipse cy="-30" rx="23" ry="30" fill="#f2813b" />
      <path d="M-9 -50 q-6 18 0 38" fill="none" stroke="#ffc58a" />
    </g>
  ),
};
