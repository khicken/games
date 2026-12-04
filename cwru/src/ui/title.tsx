"use client";

// Title screen. The live campus is the hero: startBackdrop() films slow orbits around landmarks behind a minimal menu.
// Thin wide-tracked wordmark, four quiet choices on a sliding glass highlight, the landmark caption bottom-left.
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
      {/* Soft cinematic grade: a gentle top and bottom fall-off and a center glow so thin type reads on any sky. */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_44%,rgb(9_20_58/.34),transparent_70%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[22%] bg-[linear-gradient(180deg,rgb(9_20_58/.42),transparent)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[26%] bg-[linear-gradient(0deg,rgb(9_20_58/.5),transparent)]" />

      {/* Top right: people online + settings */}
      <div className="absolute top-[max(1.4rem,env(safe-area-inset-top))] right-[max(1.6rem,env(safe-area-inset-right))] flex items-center gap-[1.1rem]">
        {online != null && online > 0 && (
          <span className="lbl on-world flex items-center gap-[.55rem] text-[.62rem] text-white/75">
            <span className="h-[.4rem] w-[.4rem] rounded-full bg-[#7fd34a] shadow-[0_0_.5rem_#61a530]" />
            {online} on campus
          </span>
        )}
        <button
          type="button"
          aria-label="Settings"
          onClick={() => {
            playUi("open");
            setSheet("settings");
          }}
          className="glass-soft grid h-[2.4rem] w-[2.4rem] cursor-pointer place-items-center rounded-full text-[1.05rem] text-white/80 transition hover:bg-white/12 hover:text-white"
        >
          <IGear />
        </button>
      </div>

      {/* Center: wordmark + menu */}
      <div className={cx("absolute inset-x-0 top-[50%] flex -translate-y-1/2 flex-col items-center px-[1rem] transition-all duration-700 ease-out", explore && "pointer-events-none -translate-y-[60%] opacity-0")}>
        <div className="lbl on-world cwru-in text-[.68rem] text-sky/90 max-sm:text-[.58rem]" style={{ animationDelay: ".2s" }}>
          Case Western Reserve University
        </div>
        <h1
          className="on-world mt-[.9rem] text-center font-display font-normal whitespace-nowrap text-white"
          style={{ fontSize: "min(5.4rem, 9vw)", letterSpacing: "-.005em", lineHeight: 1, animation: "cwru-in 1.4s var(--ease-out) both" }}
        >
          CWRU Simulator
        </h1>
        <div className="mt-[1.6rem] h-px w-[min(18rem,60vw)] origin-center bg-[linear-gradient(90deg,transparent,rgb(255_255_255/.5),transparent)]" style={{ animation: "cwru-sweep 1.6s .5s var(--ease-out) both" }} />

        <nav className="cwru-in relative mt-[1.7rem] flex w-[min(20rem,82vw)] flex-col" style={{ animationDelay: ".7s" }} onMouseLeave={() => setActive(0)}>
          {/* Sliding glass highlight */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[3rem] rounded-full border border-white/30 bg-[linear-gradient(180deg,rgb(255_255_255/.16),rgb(166_210_230/.07))] shadow-[inset_0_1px_0_rgb(255_255_255/.2),0_.6rem_2rem_rgb(0_48_113/.3)] backdrop-blur-md transition-transform duration-300 ease-out"
            style={{ transform: `translateY(${active * 3.3}rem)` }}
          />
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
                "lbl on-world relative h-[3rem] cursor-pointer rounded-full text-[.74rem] outline-none transition-colors duration-200",
                i > 0 && "mt-[.3rem]",
                active === i ? "text-white" : "text-white/72 hover:text-white",
              )}
            >
              {it.label}
            </button>
          ))}
        </nav>

        <button type="button" onClick={onAvatar} className="lbl on-world cwru-in mt-[1.5rem] cursor-pointer text-[.58rem] text-white/50 transition hover:text-white" style={{ animationDelay: "1s" }}>
          Playing as <span className="text-white/85">{prefs.name || "Guest"}</span>
        </button>
        {account && (
          <div className="cwru-in mt-[1rem]" style={{ animationDelay: "1.15s" }}>
            {account}
          </div>
        )}
      </div>

      {/* Explore: flip through landmarks, start at one */}
      {explore && cap && (
        <div className="cwru-fade absolute inset-x-0 bottom-[max(2.4rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-[1.2rem] px-[1rem]">
          <div className="flex items-center gap-[1.4rem] max-sm:gap-[.6rem]">
            <ArrowBtn dir={-1} onClick={() => step(-1)} />
            <div key={cap.id} className="cwru-in flex min-w-[min(26rem,60vw)] flex-col items-center text-center">
              <div className="lbl on-world text-[.6rem] text-sky/85">
                {shot + 1} / {shots.length}
              </div>
              <div className="on-world mt-[.5rem] font-display text-[2.2rem] leading-[1.1] font-normal tracking-[.01em] text-white max-sm:text-[1.5rem]">{cap.title}</div>
              <div className="lbl on-world mt-[.6rem] text-[.6rem] text-white/65">{cap.sub}</div>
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

      {/* Bottom left: landmark caption, like a museum plaque */}
      {!explore && cap && (
        <div key={cap.id} className="cwru-in pointer-events-none absolute bottom-[max(1.6rem,env(safe-area-inset-bottom))] left-[max(1.8rem,env(safe-area-inset-left))] flex flex-col gap-[.35rem] max-sm:left-[1rem]" style={{ animationDelay: ".4s" }}>
          <span className="lbl on-world text-[.64rem] text-white/90">{cap.title}</span>
          <span className="lbl on-world text-[.56rem] text-white/55">{cap.sub}</span>
        </div>
      )}

      <div className={cx("lbl pointer-events-none absolute right-[max(1.8rem,env(safe-area-inset-right))] bottom-[max(1.6rem,env(safe-area-inset-bottom))] max-w-[46vw] text-right text-[.5rem] leading-[1.7] tracking-[.16em] text-white/30 transition-opacity max-sm:hidden", explore && "opacity-0")}>
        Unofficial fan project · Not affiliated with Case Western Reserve University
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

