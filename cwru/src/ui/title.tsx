"use client";

// Title screen. The live campus is the picture: startBackdrop() films slow orbits around landmarks behind the name of the
// game, three choices (Play is the big one), a gear, and the landmark's name in a corner. Keep it that bare.
// "Explore" hides the menu and lets the player flip through the landmarks and start the game at one.

import { useEffect, useRef, useState } from "react";
import type { Quality } from "@/game/contracts";
import type { Backdrop } from "@/game/game";
import { playUi } from "@/game/audio";
import { IGear } from "./icons";
import { Btn, Sheet, cx } from "./kit";
import type { Prefs } from "./prefs";
import { SettingsBody, type SettingsPatch } from "./pause";

export function Title({
  prefs,
  auto,
  backdrop,
  shot,
  onPlay,
  onAvatar,
  onSettings,
  onPlayAt,
}: {
  prefs: Prefs;
  auto: Quality;
  backdrop: Backdrop | null;
  shot: number;
  onPlay: () => void;
  onAvatar: () => void;
  onSettings: (p: SettingsPatch) => void;
  onPlayAt: (zoneId: string) => void;
}) {
  const [sheet, setSheet] = useState<"settings" | null>(null);
  const [explore, setExplore] = useState(false);
  const menu = useRef<HTMLElement>(null);
  const shots = backdrop?.shots ?? [];
  const cap = shots[shot] ?? null;

  const startExplore = () => {
    playUi("open");
    setExplore(true);
    backdrop?.setAuto(false);
  };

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
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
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
      const dir = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
      if (dir) {
        e.preventDefault();
        playUi("hover");
        const b = [...(menu.current?.querySelectorAll("button") ?? [])];
        const i = b.indexOf(document.activeElement as HTMLButtonElement);
        b[(i + dir + b.length) % b.length]?.focus();
      } else if (e.key === "Enter" && document.activeElement?.tagName !== "BUTTON") {
        e.preventDefault();
        onPlay();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="absolute inset-0 z-10 overflow-hidden">
      {/* A navy wash behind the name and along the bottom, so white type reads on noon sky, snow and night alike. */}
      <div
        className={cx(
          "pointer-events-none absolute inset-0 bg-[linear-gradient(rgb(9_20_58/.22),rgb(9_20_58/.5)_26%,rgb(9_20_58/.5)_58%,rgb(9_20_58/.06)_88%)] transition-opacity duration-700",
          explore && "opacity-0",
        )}
      />
      <div className={cx("pointer-events-none absolute inset-x-0 bottom-0 bg-[linear-gradient(0deg,rgb(9_20_58/.65),transparent)]", explore ? "h-[46%]" : "h-[16%]")} />

      <button
        type="button"
        aria-label="Settings"
        title="Settings"
        onClick={() => {
          playUi("open");
          setSheet("settings");
        }}
        className="absolute top-[max(1.2rem,env(safe-area-inset-top))] right-[max(1.2rem,env(safe-area-inset-right))] grid h-[max(2.8rem,44px)] w-[max(2.8rem,44px)] cursor-pointer place-items-center rounded-full bg-[rgb(9_20_58/.35)] text-[1.3rem] text-white/90 transition hover:bg-[rgb(9_20_58/.6)] hover:text-white"
      >
        <IGear />
      </button>

      <div
        className={cx("absolute inset-0 flex flex-col items-center justify-center px-[1.2rem] pb-[14vh] transition-all duration-500 ease-out", explore && "pointer-events-none -translate-y-[1.5rem] opacity-0")}
        inert={explore}
      >
        <h1
          className="cwru-in on-world text-center font-display leading-[.95] text-white text-[length:min(8rem,10.5vw,24vh)] sm:whitespace-nowrap portrait:text-[length:min(9rem,21vw)]"
        >
          CWRU <br className="landscape:hidden" />
          Simulator
        </h1>

        <nav ref={menu} className="cwru-in mt-[min(3rem,7vh)] flex flex-col items-center gap-[min(1.4rem,3vh)]" style={{ animationDelay: ".35s" }}>
          <button
            type="button"
            onMouseEnter={() => playUi("hover")}
            onClick={() => {
              playUi("click");
              onPlay();
            }}
            className="h-[max(4rem,54px)] pb-[.12em] w-[max(15rem,190px)] cursor-pointer rounded-[.3rem] rounded-tr-[1.4rem] bg-force font-display text-[max(1.9rem,24px)] leading-none text-white shadow-[0_.6rem_2rem_rgb(9_20_58/.45)] transition duration-200 ease-out outline-none hover:bg-[#3f70ff] focus-visible:ring-2 focus-visible:ring-white active:scale-[.98]"
          >
            Play
          </button>
          <div className="flex gap-[.4rem]">
            <Plain onClick={onAvatar}>Customize</Plain>
            <Plain onClick={startExplore}>Explore</Plain>
          </div>
        </nav>
      </div>

      {!explore && (
        <div className="on-world pointer-events-none absolute inset-x-0 bottom-[max(1.3rem,env(safe-area-inset-bottom))] flex items-end justify-between gap-[1rem] pr-[max(1.6rem,env(safe-area-inset-right))] pl-[max(1.6rem,env(safe-area-inset-left))] leading-none">
          <span key={cap?.id} className="cwru-fade text-[max(1.05rem,13px)] font-medium text-white">
            {cap?.title}
          </span>
          <span className="text-[max(.75rem,10px)] text-white/60">© OpenStreetMap</span>
        </div>
      )}

      {/* Explore: flip through landmarks, start at one */}
      {explore && cap && (
        <div className="cwru-fade absolute inset-x-0 bottom-[max(2.4rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-[1.2rem] px-[1rem]">
          <div className="flex items-center gap-[1.4rem] max-sm:gap-[.6rem]">
            <ArrowBtn dir={-1} onClick={() => step(-1)} />
            <div key={cap.id} className="cwru-in flex min-w-[min(26rem,60vw)] flex-col items-center text-center">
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

      {sheet === "settings" && (
        <Sheet title="Settings" onClose={() => setSheet(null)}>
          <SettingsBody prefs={prefs} auto={auto} onChange={onSettings} />
        </Sheet>
      )}
    </div>
  );
}

function Plain({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onMouseEnter={() => playUi("hover")}
      onClick={onClick}
      className="on-world h-[max(2.8rem,44px)] cursor-pointer rounded-full px-[1.4rem] text-[max(1.25rem,16px)] font-semibold text-white/90 transition outline-none hover:bg-white/15 hover:text-white focus-visible:bg-white/15"
    >
      {children}
    </button>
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

