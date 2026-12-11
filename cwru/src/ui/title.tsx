"use client";

// Title screen, laid out like the case.edu home page: a Force Blue band on top, the live campus as the hero, a big serif
// headline, a white card with one round corner holding the menu, and a numbered list of the landmarks being filmed.
// "Explore campus" hides the menu and lets the player flip through the landmarks and start the game at one.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Quality } from "@/game/contracts";
import type { Backdrop } from "@/game/game";
import { playUi } from "@/game/audio";
import { IGear } from "./icons";
import { Btn, Sheet, cx } from "./kit";
import type { Prefs } from "./prefs";
import { SettingsBody, type SettingsPatch } from "./pause";

// One open world: everyone who plays shares the campus, so there is no private-room choice.
type Item = { id: "play" | "look" | "explore"; label: string };
const ITEMS: Item[] = [
  { id: "play", label: "Play" },
  { id: "look", label: "Customize character" },
  { id: "explore", label: "Explore campus" },
];

export function Title({
  prefs,
  auto,
  online,
  backdrop,
  shot,
  onPlay,
  onAvatar,
  onSettings,
  onPlayAt,
  modal,
  account,
}: {
  prefs: Prefs;
  auto: Quality;
  online: number | null;
  backdrop: Backdrop | null;
  shot: number;
  onPlay: () => void;
  onAvatar: () => void;
  onSettings: (p: SettingsPatch) => void;
  onPlayAt: (zoneId: string) => void;
  modal?: boolean; // a sheet from the app (Case sign-in) is open: menu keys pause
  account?: ReactNode; // "Sign in with Case" / signed-in state, under "Playing as"
}) {
  const [sheet, setSheet] = useState<"settings" | null>(null);
  const [active, setActive] = useState(0);
  const [explore, setExplore] = useState(false);
  const shots = backdrop?.shots ?? [];
  const cap = shots[shot] ?? null;

  const choose = (id: Item["id"]) => {
    if (id === "play") onPlay();
    else if (id === "look") onAvatar();
    else {
      playUi("open");
      setExplore(true);
      backdrop?.setAuto(false);
    }
  };
  const chooseRef = useRef(choose);
  chooseRef.current = choose;

  const step = (d: number) => {
    if (!backdrop) return;
    playUi("click");
    backdrop.setShot(backdrop.shot() + d);
  };
  const leaveExplore = () => {
    playUi("close");
    setExplore(false);
    backdrop?.setAuto(true);
  };

  useEffect(() => () => backdrop?.setAuto(true), [backdrop]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === "INPUT" || modal) return;
      if (sheet) {
        if (e.key === "Escape") setSheet(null);
        return;
      }
      if (explore) {
        if (e.key === "ArrowLeft" || e.key === "a") step(-1);
        else if (e.key === "ArrowRight" || e.key === "d") step(1);
        else if (e.key === "Escape") leaveExplore();
        else if (e.key === "Enter" && cap) onPlayAt(cap.id);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        playUi("hover");
        setActive((a) => (a + (e.key === "ArrowDown" ? 1 : ITEMS.length - 1)) % ITEMS.length);
      } else if (e.key === "Enter" && document.activeElement?.tagName !== "BUTTON") {
        e.preventDefault();
        chooseRef.current(ITEMS[activeRef.current].id);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const activeRef = useRef(active);
  activeRef.current = active;

  return (
    <div className="absolute inset-0 z-10 overflow-hidden">
      {/* Navy fall-off on the left so the headline reads on any sky */}
      <div className={cx("pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(9_20_58/.72),rgb(9_20_58/.35)_32%,transparent_56%)] transition-opacity duration-700", explore && "opacity-0")} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%] bg-[linear-gradient(0deg,rgb(9_20_58/.6),transparent)]" />

      {/* Band */}
      <div className="band absolute inset-x-0 top-0 flex items-center justify-between gap-[1rem] pt-[env(safe-area-inset-top)] pr-[max(1.6rem,env(safe-area-inset-right))] pl-[max(clamp(1.2rem,5vw,4.5rem),env(safe-area-inset-left))]">
        <div className="flex h-[4rem] items-center text-[1rem] font-medium text-white/90">Unofficial student project</div>
        <div className="flex items-center gap-[1.2rem]">
          {online != null && online > 0 && (
            <span className="flex items-center gap-[.5rem] text-[1rem] font-semibold text-white">
              <span className="h-[.55rem] w-[.55rem] rounded-full bg-[#7fd34a]" />
              {online} on campus
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              playUi("open");
              setSheet("settings");
            }}
            className="glass-soft flex h-[2.4rem] cursor-pointer items-center gap-[.5rem] rounded-full px-[1.1rem] text-[.95rem] font-bold text-white"
          >
            <span className="max-sm:hidden">Settings</span> <IGear />
          </button>
        </div>
      </div>

      {/* Headline + menu card */}
      <div className={cx("absolute bottom-[max(clamp(1.2rem,7vh,4.5rem),env(safe-area-inset-bottom))] left-[max(clamp(1.2rem,5vw,4.5rem),env(safe-area-inset-left))] w-[min(26rem,calc(100vw-2.4rem))] transition-all duration-500 ease-out", explore && "pointer-events-none -translate-x-[2rem] opacity-0")}>
        <h1 className="cwru-rise font-display leading-[.92] whitespace-nowrap" style={{ fontSize: "min(7rem, 15vw, 14.5vh)" }}>
          <span className="text-force-grad -mt-[.2em] block pt-[.2em] pb-[.08em]">CWRU</span>
          <span className="block text-white">Simulator</span>
        </h1>
        <nav className="glass cwru-rise mt-[1.8rem] rounded-tr-[3rem] pt-[1.3rem] pb-[1.1rem]" style={{ animationDelay: ".15s" }} onMouseLeave={() => setActive(0)}>
          {ITEMS.map((it, i) => (
            <button
              key={it.id}
              type="button"
              onMouseEnter={() => {
                if (active !== i) playUi("hover");
                setActive(i);
              }}
              onFocus={() => setActive(i)}
              onClick={() => {
                playUi("click");
                choose(it.id);
              }}
              className={cx(
                "relative flex w-full cursor-pointer items-center justify-between py-[.55rem] pr-[1.8rem] pl-[1.8rem] text-left outline-none transition-colors duration-150",
                i === 0 ? "font-display text-[2.3rem] leading-[1.1]" : "border-t border-white/12 text-[1.2rem] font-medium",
                active === i ? "bg-sky/8 text-sky" : "text-white",
              )}
            >
              <span className={cx("absolute inset-y-0 left-0 w-[.35rem] origin-top bg-[linear-gradient(#2359ef,#692c95,#d63d1f)] transition-transform duration-200", active === i ? "scale-y-100" : "scale-y-0")} />
              {it.label}
              <svg viewBox="0 0 24 24" className={cx("h-[1.3rem] w-[1.3rem] transition-transform duration-200", active === i && "translate-x-[.3rem]")} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M4 12h15M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
          <div className="mt-[.3rem] flex flex-wrap items-center justify-between gap-[.8rem] border-t border-white/12 px-[1.8rem] pt-[.9rem]">
            <button type="button" onClick={onAvatar} className="cursor-pointer text-[.95rem] text-white/75 hover:text-sky">
              Playing as <span className="font-bold text-white">{prefs.name || "Guest"}</span>
            </button>
            {account}
          </div>
        </nav>
      </div>

      {/* Numbered landmarks */}
      {!explore && shots.length > 0 && (
        <ol className="cwru-fade absolute right-[max(2.4rem,env(safe-area-inset-right))] bottom-[6.5rem] border-l border-white/40 max-lg:hidden">
          {shots.slice(Math.floor(shot / 5) * 5, Math.floor(shot / 5) * 5 + 5).map((s2, j) => {
            const i = Math.floor(shot / 5) * 5 + j;
            const on = i === shot;
            return (
              <li key={s2.id}>
                <button
                  type="button"
                  onClick={() => {
                    playUi("click");
                    backdrop?.setShot(i);
                  }}
                  className={cx("on-world relative flex cursor-pointer items-baseline gap-[.9rem] py-[.45rem] pl-[1.1rem] text-left transition-colors", on ? "text-white" : "text-white/65 hover:text-white")}
                >
                  {on && <span className="absolute inset-y-0 -left-[.2rem] w-[.35rem] bg-[linear-gradient(#58a6ff,#d63d1f,#ff9239)]" />}
                  <span className="w-[1.7rem] text-[1.1rem] font-semibold tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  <span className={cx("text-[1.1rem]", on ? "font-bold" : "font-medium")}>{s2.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {/* Explore: flip through landmarks, start at one */}
      {explore && cap && (
        <div className="cwru-fade absolute inset-x-0 bottom-[max(2.4rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-[1.2rem] px-[1rem]">
          <div className="flex items-center gap-[1.4rem] max-sm:gap-[.6rem]">
            <ArrowBtn dir={-1} onClick={() => step(-1)} />
            <div key={cap.id} className="cwru-in flex min-w-[min(26rem,60vw)] flex-col items-center text-center">
              <div className="lbl on-world text-[.83rem] text-sky/85">
                {shot + 1} / {shots.length}
              </div>
              <div className="on-world mt-[.5rem] font-display text-[3.4rem] leading-[1] text-white max-sm:text-[1.5rem]">{cap.title}</div>
              <div className="lbl on-world mt-[.6rem] text-[.83rem] text-white/65">{cap.sub}</div>
            </div>
            <ArrowBtn dir={1} onClick={() => step(1)} />
          </div>
          <div className="flex gap-[.6rem]">
            <Btn variant="primary" size="lg" onClick={() => onPlayAt(cap.id)}>
              Play here
            </Btn>
            <Btn size="lg" variant="text" onClick={leaveExplore}>
              Back
            </Btn>
          </div>
        </div>
      )}

      <div className="on-world pointer-events-none absolute right-[max(2.4rem,env(safe-area-inset-right))] bottom-[max(1.4rem,env(safe-area-inset-bottom))] text-right text-[.85rem] leading-[1.4] text-white/75 max-lg:hidden">
        Not affiliated with Case Western Reserve University
        <br />© OpenStreetMap contributors
      </div>

      {sheet === "settings" && (
        <Sheet title="Settings" onClose={() => setSheet(null)}>
          <SettingsBody prefs={prefs} auto={auto} onChange={onSettings} />
        </Sheet>
      )}
    </div>
  );
}

function ArrowBtn({ dir, onClick }: { dir: 1 | -1; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={dir < 0 ? "Previous place" : "Next place"}
      onClick={onClick}
      className="glass-soft grid h-[3rem] w-[3rem] shrink-0 cursor-pointer place-items-center rounded-full text-white/80 transition hover:bg-white/12 hover:text-white"
    >
      <svg width="1.1rem" height="1.1rem" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} style={{ transform: dir < 0 ? "scaleX(-1)" : undefined }}>
        <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

