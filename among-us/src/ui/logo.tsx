// The game's own drawn letters: three street signs on one pole. The O of AMONG is a pigeon eye.
const G = {
  S: [64, "M55 27C52 15 42 11 32 11 18 11 11 19 11 30c0 14 11 17 22 20 12 3 21 7 21 20 0 12-9 19-22 19C20 89 11 84 9 72"],
  A: [80, "M9 100L40 12l31 88M22 68h36"],
  H: [70, "M11 0v100M59 0v100M11 50h48"],
  D: [72, "M11 11h16c46 0 46 78 0 78H11z"],
  Y: [74, "M7 0l30 50L67 0M37 48v52"],
  B: [66, "M11 11h22c26 0 26 37 0 37H11zM11 48h25c26 0 26 41 0 41H11z"],
  I: [22, "M11 0v100"],
  R: [70, "M11 100V11h22c30 0 30 43 0 43H11M34 54l26 46"],
  M: [88, "M11 100V12l33 50 33-50v88"],
  U: [72, "M11 0v55c0 45 50 45 50 0V0"],
  G: [76, "M65 30C60 17 51 11 39 11 20 11 11 28 11 50s9 39 28 39c16 0 26-10 26-33H41"],
  O: [78, "M39 11c19 0 28 17 28 39s-9 39-28 39-28-17-28-39 9-39 28-39z"],
  N: [74, "M11 100V12l52 76V0"],
} as const;
function Word({ w, eyes }: { w: (keyof typeof G)[]; eyes?: boolean }) {
  let x = 0;
  return <>{w.map((c, i) => {
    const at = x;
    x += G[c][0] + 9;
    return <g key={i} transform={`translate(${at})`}>
      {c === "O" && eyes
        ? <><circle cx="39" cy="50" r="34" fill="#fff" stroke="#1b2036" strokeWidth="12" /><circle cx="50" cy="56" r="15" fill="#1b2036" /><circle cx="55" cy="50" r="4.5" fill="#fff" /></>
        : <path d={G[c][1]} fill="none" stroke="#1b2036" strokeWidth="22" strokeLinejoin="round" />}
    </g>;
  })}</>;
}
const Plate = ({ w, h, fill }: { w: number; h: number; fill: string }) => (
  <>
    <rect y="5" width={w} height={h} rx="14" fill="#0e1120" />
    <rect width={w} height={h} rx="14" fill={fill} />
    <rect x="7" y="7" width={w - 14} height={h - 14} rx="8" fill="none" stroke="#1b2036" strokeWidth="3" />
  </>
);
export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 540 404" role="img" aria-label="Among Us: Shady Bird">
      <rect x="84" y="0" width="16" height="404" fill="#0e1120" /><rect x="86" y="0" width="5" height="404" fill="#4a5278" />
      <g transform="rotate(1 90 50) translate(30 12) scale(.56)"><Plate w={684} h={138} fill="#7fe3b5" /><g transform="translate(26 19)"><Word w={["A", "M", "O", "N", "G"]} eyes /></g><g transform="translate(503 19)"><Word w={["U", "S"]} /></g></g>
      <g transform="rotate(-2.5 90 170) translate(8 98)"><Plate w={452} h={138} fill="#f7ecd2" /><g transform="translate(26 19)"><Word w={["S", "H", "A", "D", "Y"]} /></g></g>
      <g transform="rotate(1.5 90 320) translate(40 252)"><Plate w={313} h={138} fill="#ff7d33" /><g transform="translate(28 19)"><Word w={["B", "I", "R", "D"]} /></g></g>
    </svg>
  );
}

// Cut-card city at dusk. Flat layers, about 2 kB.
export function Backdrop() {
  const win = (x: number, y: number, n: number, m: number) => Array.from({ length: n * m }, (_, i) => (i * 7 + x) % 5 < 2 && <rect key={i} x={x + (i % n) * 22} y={y + Math.floor(i / n) * 28} width="10" height="14" />);
  return (
    <svg className="sp-backdrop" viewBox="0 0 1280 800" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <rect width="1280" height="800" fill="#232a47" />
      <path d="M0 470c200-40 420 30 660 0s420-30 620 10v320H0z" fill="#38375a" />
      <path d="M0 560c260-30 400 20 640 0s430-20 640 0v240H0z" fill="#6d4a5c" />
      <path d="M0 630c300-16 420 14 700 0s400-10 580 4v166H0z" fill="#b9653f" />
      <path d="M0 640h90v-50h70v60h60v-90l40-26 40 26v90h90v-40h110v50h80v-110h18v-34h34v34h18v110h110v-60h90v40h60v-100l50-30 50 30v110h90v-60h80v40h110v210H0z" fill="#2b2c4a" />
      <path d="M0 720h130v-60h100v70h120v-40h70v-24h40v64h150v-70h120v60h140v-50h30v-30h40v90h130v-60h110v50h100v80H0z" fill="#171b2e" />
      <g fill="#ffc46b">{win(236, 580, 3, 4)}{win(628, 560, 3, 4)}{win(1000, 590, 4, 3)}{win(140, 690, 4, 2)}{win(640, 680, 5, 2)}{win(1060, 700, 4, 2)}</g>
    </svg>
  );
}
