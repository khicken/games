"use client";

// Toast stack (under the clock), quest-complete card and a calm level-up moment.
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
      <div className="pointer-events-none absolute top-[max(5.4rem,calc(env(safe-area-inset-top)+4.6rem))] left-1/2 z-30 flex w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 flex-col items-center gap-[.5rem]">
        {list.map((t) =>
          t.kind === "quest" ? (
            <div key={t.id} className="glass flex flex-col items-center rounded-[1rem] px-[1.6rem] py-[.8rem] text-center" style={{ animation: `cwru-toast ${t.ms}ms var(--ease-out) both` }}>
              <div className="lbl flex items-center gap-[.5rem] text-[.56rem] text-orange">
                <ICheck className="text-[.8rem]" /> Quest complete · {t.sub}
              </div>
              <div className="mt-[.35rem] max-w-full truncate font-display text-[1.05rem] leading-tight font-light tracking-[.08em]">{t.text}</div>
            </div>
          ) : (
            <div key={t.id} className="glass-soft flex max-w-full items-center gap-[.6rem] rounded-full px-[1.1rem] py-[.45rem] text-[.8rem] font-light" style={{ animation: `cwru-toast ${t.ms}ms var(--ease-out) both` }}>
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

// Level up: calm but unmistakable. A thin ring opens, the level number arrives in wide thin type, a line sweeps.
function LevelUp({ level, title }: { level: number; title: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[30%] z-30 grid place-items-center">
      <div className="relative grid place-items-center" style={{ animation: "cwru-burst 3.8s var(--ease-out) both" }}>
        <div className="absolute h-[14rem] w-[14rem] rounded-full border border-sky/40" style={{ animation: "cwru-ring 1.6s var(--ease-out) both" }} />
        <div className="absolute h-[14rem] w-[14rem] rounded-full bg-[radial-gradient(circle,rgb(35_89_239/.35),transparent_65%)]" />
        <div className="on-world relative flex flex-col items-center">
          <div className="lbl text-[.62rem] text-sky">Level up</div>
          <div className="mt-[.4rem] font-display text-[4.2rem] leading-none font-extralight tracking-[.2em] text-white" style={{ marginRight: "-.2em" }}>
            {level}
          </div>
          <div className="mt-[.7rem] h-px w-[10rem] origin-center bg-[linear-gradient(90deg,transparent,#fff,transparent)]" style={{ animation: "cwru-sweep 1s .3s var(--ease-out) both" }} />
          <div className={cx("lbl mt-[.7rem] text-[.66rem] text-white/90")}>{title}</div>
        </div>
      </div>
    </div>
  );
}
