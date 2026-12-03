"use client";

// Toast stack + quest-complete card + level-up celebration.
// Fed by GameEvents: game.ts calls hudEvent(ev) (or dispatches window "cwru:event" with the event as detail).
// Level-ups are also caught from HudState, so the celebration shows even if no event is routed.

import { useEffect, useRef, useState } from "react";
import type { GameEvent } from "@/game/contracts";
import { ICheck, ICoin, IStar } from "./icons";
import { cx } from "./kit";

export function hudEvent(ev: GameEvent) {
  window.dispatchEvent(new CustomEvent("cwru:event", { detail: ev }));
}

interface Toast {
  id: number;
  kind: "toast" | "quest";
  text: string;
  sub?: string;
  icon?: string;
  ms: number;
}

let tid = 1;
const isEmoji = (s: string) => (s.codePointAt(0) ?? 0) > 127;

export function useGameEvents(fn: (ev: GameEvent) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const h = (e: Event) => ref.current((e as CustomEvent<GameEvent>).detail);
    window.addEventListener("cwru:event", h);
    return () => window.removeEventListener("cwru:event", h);
  }, []);
}

export function Toasts({ level, title }: { level: number; title: string }) {
  const [list, setList] = useState<Toast[]>([]);
  const [lvl, setLvl] = useState<{ level: number; title: string; key: number } | null>(null);
  const shownLevel = useRef(level);

  const push = (t: Omit<Toast, "id">) => {
    const id = tid++;
    setList((l) => [...l.filter((x) => x.text !== t.text).slice(-2), { ...t, id }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), t.ms);
  };
  const celebrate = (level: number, title: string) => {
    if (level <= shownLevel.current) return;
    shownLevel.current = level;
    setLvl({ level, title, key: tid++ });
    setTimeout(() => setLvl((c) => (c && c.level === level ? null : c)), 3600);
  };

  useGameEvents((ev) => {
    if (ev.t === "toast") push({ kind: "toast", text: ev.text, icon: ev.icon, ms: 3200 });
    else if (ev.t === "quest" && ev.done) push({ kind: "quest", text: ev.title, sub: `+${ev.xp} XP`, ms: 3800 });
    else if (ev.t === "level") celebrate(ev.level, ev.title);
  });

  // HudState fallback for level-ups.
  useEffect(() => {
    if (level > shownLevel.current) celebrate(level, title);
  }, [level, title]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="pointer-events-none absolute top-[5.6rem] left-1/2 z-30 flex w-[min(30rem,calc(100%-2rem))] -translate-x-1/2 flex-col items-center gap-[.5rem]">
        {list.map((t) =>
          t.kind === "quest" ? (
            <div key={t.id} className="flex items-center gap-[.8rem] rounded-[1rem] border border-orange/50 bg-navy/90 py-[.6rem] pr-[1.2rem] pl-[.6rem] shadow-[0_.6rem_2rem_rgb(0_0_0/.35)]" style={{ animation: `cwru-toast ${t.ms}ms var(--ease-out) both` }}>
              <span className="grid h-[2.4rem] w-[2.4rem] place-items-center rounded-full bg-orange text-[1.3rem] text-navy">
                <ICheck strokeWidth={3} />
              </span>
              <div className="min-w-0">
                <div className="text-[.68rem] font-bold tracking-[.16em] text-orange uppercase">Quest complete</div>
                <div className="truncate font-display text-[1.1rem] leading-tight font-bold">{t.text}</div>
              </div>
              <span className="ml-[.4rem] font-display text-[1.1rem] font-black text-orange">{t.sub}</span>
            </div>
          ) : (
            <div key={t.id} className="flex max-w-full items-center gap-[.55rem] rounded-full bg-navy/88 px-[1rem] py-[.5rem] text-[.92rem] font-semibold shadow-[0_.4rem_1.4rem_rgb(0_0_0/.3)]" style={{ animation: `cwru-toast ${t.ms}ms var(--ease-out) both` }}>
              {t.icon && isEmoji(t.icon) ? <span className="shrink-0 text-[1.1em] leading-none">{t.icon}</span> : t.icon === "coin" ? <ICoin className="shrink-0 text-orange" /> : <IStar className="shrink-0 text-sky" />}
              <span className="truncate">{t.text}</span>
            </div>
          ),
        )}
      </div>
      {lvl && <LevelUp key={lvl.key} level={lvl.level} title={lvl.title} />}
    </>
  );
}

const CONFETTI = ["#2359ef", "#a6d2e6", "#ffffff", "#ff9239", "#61a530", "#007ab8"];

function LevelUp({ level, title }: { level: number; title: string }) {
  const bits = useRef(
    Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * Math.PI * 2 + Math.random() * 0.3;
      const d = 9 + Math.random() * 12;
      return { c: CONFETTI[i % CONFETTI.length], dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.7 + 4, r: Math.random() * 720 - 360, w: 0.35 + Math.random() * 0.35, delay: Math.random() * 0.15 };
    }),
  ).current;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[34%] z-30 grid place-items-center">
      <div className="relative grid place-items-center" style={{ animation: "cwru-burst 3.6s var(--ease-out) both" }}>
        {/* rays */}
        <div className="absolute h-[22rem] w-[22rem] opacity-40" style={{ background: "repeating-conic-gradient(from 0deg, rgb(166 210 230/.5) 0deg 6deg, transparent 6deg 18deg)", maskImage: "radial-gradient(circle, black 20%, transparent 65%)", WebkitMaskImage: "radial-gradient(circle, black 20%, transparent 65%)", animation: "cwru-ray 14s linear infinite" }} />
        {bits.map((b, i) => (
          <span
            key={i}
            className="absolute top-1/2 left-1/2 h-[.8rem] rounded-[.1rem]"
            style={{ width: `${b.w}rem`, background: b.c, ["--dx" as string]: `${b.dx}rem`, ["--dy" as string]: `${b.dy}rem`, ["--r" as string]: `${b.r}deg`, animation: `cwru-confetti 1.6s ${b.delay}s cubic-bezier(.1,.7,.3,1) both` }}
          />
        ))}
        <div className="relative flex flex-col items-center overflow-hidden rounded-[1.4rem] border border-sky/40 bg-[linear-gradient(160deg,#2359ef,#003071_60%,#09143a)] px-[2.6rem] pt-[1rem] pb-[1.2rem] shadow-[0_1rem_3rem_rgb(35_89_239/.5)]">
          <span className="absolute inset-y-0 left-0 w-[30%] bg-white/25" style={{ animation: "cwru-shine 1.2s .3s ease-out both" }} />
          <div className="text-[.8rem] font-bold tracking-[.3em] text-sky uppercase">Level up</div>
          <div className="font-display text-[4rem] leading-[.95] font-black">Lv {level}</div>
          <div className={cx("mt-[.2rem] rounded-full bg-white px-[.9rem] py-[.15rem] font-display text-[1rem] font-bold text-cwru")}>{title}</div>
        </div>
      </div>
    </div>
  );
}
