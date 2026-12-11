"use client";

// Toast stack (under the clock), quest-complete card and a calm level-up moment.
// Fed by GameEvents: game.ts calls hudEvent(ev) (or dispatches window "cwru:event" with the event as detail).
// Level-ups are also caught from HudState, so the celebration shows even if no event is routed.

import { useEffect, useRef, useState } from "react";
import type { GameEvent } from "@/game/contracts";
import { ICheck, ICoin, IPin, IStar } from "./icons";
import { cx } from "./kit";

export function hudEvent(ev: GameEvent) {
  window.dispatchEvent(new CustomEvent("cwru:event", { detail: ev }));
}

interface Toast {
  id: number;
  kind: "toast" | "quest" | "place";
  text: string;
  eyebrow?: string;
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
    else if (ev.t === "place") push({ kind: "place", text: ev.name, eyebrow: `Place ${ev.n} of ${ev.of}`, sub: ev.fact, ms: 5200 });
    else if (ev.t === "level") celebrate(ev.level, ev.title);
  });

  // HudState fallback for level-ups.
  useEffect(() => {
    if (level > shownLevel.current) celebrate(level, title);
  }, [level, title]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="pointer-events-none absolute top-[max(5.4rem,calc(env(safe-area-inset-top)+4.6rem))] left-1/2 z-30 flex w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 flex-col items-center gap-[.5rem] transition-[margin] duration-300" style={{ marginTop: lvl ? "12rem" : 0 }}>
        {list.map((t) =>
          t.kind === "place" ? (
            <div key={t.id} className="glass max-w-full overflow-hidden rounded-tr-[1.9rem]" style={{ animation: `cwru-toast ${t.ms}ms var(--ease-out) both` }}>
              <div className="dawn h-[.35rem]" />
              <div className="py-[.8rem] pr-[2.2rem] pl-[1.2rem]">
                <div className="flex items-center gap-[.4rem] text-[max(.95rem,12px)] font-semibold text-sky">
                  <IPin /> {t.eyebrow}
                </div>
                <div className="truncate font-display text-[1.6rem] leading-[1.2] text-white">{t.text}</div>
                <div className="text-[max(1rem,12px)] text-white/75">{t.sub}</div>
              </div>
            </div>
          ) : t.kind === "quest" ? (
            <div key={t.id} className="glass overflow-hidden rounded-tr-[1.9rem]" style={{ animation: `cwru-toast ${t.ms}ms var(--ease-out) both` }}>
              <div className="dawn h-[.35rem]" />
              <div className="flex max-w-full items-center gap-[1.4rem] py-[.8rem] pr-[1.8rem] pl-[1.2rem]">
                <div className="min-w-0">
                  <div className="flex items-center gap-[.4rem] text-[.95rem] font-semibold text-sky">
                    <ICheck /> Quest complete
                  </div>
                  <div className="truncate font-display text-[1.6rem] leading-[1.15] text-white">{t.text}</div>
                </div>
                <div className="font-block shrink-0 text-[1.5rem] font-extrabold text-white">{t.sub}</div>
              </div>
            </div>
          ) : (
            <div key={t.id} className="glass-soft flex max-w-full items-center gap-[.6rem] rounded-tr-[1rem] px-[1.1rem] py-[.5rem] text-[1rem] font-medium " style={{ animation: `cwru-toast ${t.ms}ms var(--ease-out) both` }}>
              {t.icon && isEmoji(t.icon) ? <span className="shrink-0 text-[1em] leading-none">{t.icon}</span> : t.icon === "coin" ? <ICoin className="shrink-0 text-orange" /> : <IStar className="shrink-0 text-sky" />}
              <span className="truncate">{t.text}</span>
            </div>
          ),
        )}
      </div>
      {lvl && <LevelUp key={lvl.key} level={lvl.level} title={lvl.title} />}
    </>
  );
}

// Level up: a championship banner, like the ones in Veale, drops in from the top of the screen.
function LevelUp({ level, title }: { level: number; title: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center">
      <div className="relative w-[13rem] origin-top" style={{ animation: "cwru-banner 3.8s var(--ease-out) both" }}>
        <div className="p-[.35rem] pb-0" style={{ clipPath: "polygon(0 0,100% 0,100% 100%,50% calc(100% - 2.4rem),0 100%)", background: "#c9ced8" }}>
          <div className="band flex flex-col items-center px-[1rem] pt-[1.6rem] pb-[3.6rem] text-center" style={{ clipPath: "polygon(0 0,100% 0,100% calc(100% - .5rem),50% calc(100% - 2.9rem),0 calc(100% - .5rem))" }}>
            <div className="font-block text-[1.5rem] leading-none font-extrabold text-white">LEVEL UP</div>
            <div className="font-block text-[7rem] leading-[.95] font-extrabold text-white">{level}</div>
            <div className="dawn mt-[.3rem] h-[.3rem] w-[5rem]" />
            <div className={cx("mt-[.7rem] text-[1.15rem] leading-[1.15] font-bold text-white")}>{title}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
