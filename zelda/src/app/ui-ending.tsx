import type { EndingChoice } from "./ui-store";

// The picture on the last page: the island from the sea, as the chosen ending leaves it.

const LOOK = {
  keeper: { sky: ["#0b1330", "#2c3866"], sea: "#0b1d3a", land: "#141a2e", tower: "#3b3758", warden: "#6b5a86" },
  sky: { sky: ["#c9784f", "#f6e2b4"], sea: "#3d7488", land: "#3f5a46", tower: "#6b4a3a", warden: "#4a3450" },
} as const;

export function EndingScene({ choice }: { choice: EndingChoice }) {
  const c = LOOK[choice];
  const kept = choice === "keeper";
  const id = `hm-end-sky-${choice}`;
  return (
    <svg viewBox="0 0 400 130" data-testid="ending-scene" aria-hidden style={{ width: "100%", maxHeight: "24vh", display: "block", marginBottom: "0.8rem", borderRadius: "0.2rem" }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.sky[0]} />
          <stop offset="1" stopColor={c.sky[1]} />
        </linearGradient>
      </defs>
      <rect x="-200" width="800" height="130" fill={`url(#${id})`} />
      {kept ? (
        <g fill="#e6ecff">
          <circle cx="330" cy="26" r="11" />
          <circle cx="337" cy="22" r="10" fill="#1a2450" />
          {[[40, 18], [88, 40], [132, 14], [262, 22], [296, 52], [366, 56], [22, 58]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1" />)}
        </g>
      ) : (
        <g>
          <path d="M197 0h8l3 36h-14z" fill="#fff3c4" opacity="0.85" />
          <circle cx="201" cy="30" r="13" fill="#ffe08a" opacity="0.45" />
          <circle cx="201" cy="30" r="5" fill="#fffbe8" />
        </g>
      )}
      <rect x="-200" y="98" width="800" height="32" fill={c.sea} />
      {!kept && (
        <g fill="none" strokeLinecap="round">
          {/* swell, and the new light lying on it: flat water, not a beach */}
          <path stroke="#9cc6cc" strokeWidth="1" opacity="0.7" d="M18 108q7-3 14 0t14 0 M92 119q7-3 14 0t14 0 M268 113q7-3 14 0t14 0 M352 122q7-3 14 0t14 0" />
          <path stroke="#ffe08a" strokeWidth="1.6" d="M188 103h26 M194 109h14 M186 116h30 M195 123h12" />
        </g>
      )}
      {/* Mt. Cinder and the Spire */}
      <path d="M70 100 L150 74 L182 56 L220 56 L254 78 L330 100 Z" fill={c.land} />
      <path d="M194 56 L197 34 L201 39 L205 34 L208 56 Z" fill={c.tower} />
      {kept ? (
        <>
          {/* the Warden, sitting by the cold tower */}
          <path d="M212 56 c-1-6 1-9 4-10 c3 1 5 4 4 10 z M213 47 l-2-5 4 3 z M219 47 l2-5 -4 3 z" fill={c.warden} />
          {/* Wren on the shore with the lantern */}
          <circle cx="111" cy="92" r="9" fill="#ffb357" opacity="0.35" />
          <path d="M100 99 l3-10 3 10 z" fill="#d9c9a8" />
          <circle cx="103" cy="87" r="2.4" fill="#d9c9a8" />
          <circle cx="111" cy="92" r="2.6" fill="#ffc46a" />
        </>
      ) : (
        <>
          {/* the Warden, standing, face to the new light */}
          <path d="M214 57 l2-13 h4 l3 13 z" fill={c.warden} />
          <circle cx="217.5" cy="41.5" r="3" fill={c.warden} />
          {/* Wren on the shore, looking up, lamp quiet */}
          <path d="M100 99 l3-10 3 10 z" fill="#3a2c20" />
          <circle cx="104" cy="86.5" r="2.4" fill="#3a2c20" />
          {/* a ship coming home */}
          <path d="M330 108 h30 l-6 6 h-18 z M345 108 v-18 l13 16 z" fill="#4a3450" />
        </>
      )}
    </svg>
  );
}
