import { COLORS, type Look } from "../shared/contracts";

const INK = "#1b2036";
// A light flat bird. It shows until the 3D portrait is ready.
export function FlatBird({ look }: { look: Look }) {
  const c = COLORS[look.color] ?? COLORS[0];
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <path d="M41 88v9M57 88v9M35 97h12M51 97h12" stroke="#e8702a" strokeWidth="4" strokeLinecap="round" />
      <path d="M14 78 4 92l26-6z" fill={c.body} />
      <path d="M18 70C18 46 30 22 50 22s34 24 34 46c0 16-14 24-34 24S18 86 18 70z" fill={c.body} />
      <path d="M22 58c12-4 26 2 28 14-6 14-22 14-30 4z" fill={INK} opacity=".22" />
      <path d="M29 47c12 9 32 9 44 0l3 9c-14 10-36 10-50 0z" fill={c.accent} />
      <circle cx="46" cy="36" r="9.5" fill="#fff" /><circle cx="66" cy="36" r="8.5" fill="#fff" />
      <circle cx="49" cy="37" r="4.6" fill={INK} /><circle cx="68.5" cy="37" r="4.4" fill={INK} />
      <path d="M54 42h12l7 6-15 4z" fill="#f2a33a" />
      <Hat hat={look.hat} a={c.accent} />
    </svg>
  );
}
function Hat({ hat, a }: { hat: Look["hat"]; a: string }) {
  const s = { stroke: INK, strokeWidth: 2, strokeLinejoin: "round" as const };
  switch (hat) {
    case "beanie": return <g {...s} fill={a}><path d="M31 27c0-16 38-16 38 0z" /><rect x="28" y="22" width="44" height="7" rx="3" /><circle cx="50" cy="11" r="5" /></g>;
    case "cap": return <g {...s} fill={a}><path d="M32 27c0-17 36-17 36 0z" /><path d="M62 22c12 0 22 2 24 6H60z" /></g>;
    case "beret": return <g {...s} fill={a}><path d="M26 22c4-14 44-16 50-2 0 6-50 8-50 2z" /><path d="M50 11V5" /></g>;
    case "hardhat": return <g {...s} fill="#ffc53d"><path d="M32 26c0-20 36-20 36 0z" /><path d="M46 11h8v15h-8z" /><rect x="26" y="24" width="50" height="5" rx="2" /></g>;
    case "bucket": return <g {...s} fill={a}><path d="M36 10h28l5 15H31z" /><path d="M31 21h38l7 9H24z" /></g>;
    case "headphones": return <g {...s} fill={a}><path d="M28 36c0-30 46-30 46 0" fill="none" stroke={a} strokeWidth="5" /><rect x="22" y="30" width="10" height="16" rx="5" /><rect x="72" y="30" width="9" height="16" rx="4" /></g>;
    case "sunhat": return <g {...s} fill="#f0d08a"><ellipse cx="50" cy="25" rx="36" ry="6" /><path d="M34 23c0-17 32-17 32 0z" /><path d="M34 20h32v4H34z" fill={a} /></g>;
    case "bow": return <g {...s} fill={a}><path d="M50 19 34 11v16zM50 19l16-8v16z" /><circle cx="50" cy="19" r="4" /></g>;
    case "scarf": return <g {...s} fill={a}><path d="M27 50c14 9 34 9 48 0l3 10c-16 10-38 10-54 0z" /><path d="M34 60l-4 22 11 2 4-20z" /></g>;
    default: return null;
  }
}
