"use client";

// In-game HUD. Top-left: one white campus card (map, place name, quest, XP along the map edge). Top center: a Spartan-slanted
// scoreboard with the time and weather. Top-right: who is here, mic, menu. Bottom center: one contextual prompt.
// Everything else lives in the pause menu and the map.

import { useEffect, useRef, useState } from "react";
import type { CampusData, HudState, Weather } from "@/game/contracts";
import { xpToNext } from "@/game/life-progress";
import { ICloud, IGear, IMic, IMicOff, IMoon, IRain, ISnow, ISun } from "./icons";
import { IconBtn, Key, cx, type Device } from "./kit";
import { Minimap } from "./minimap";
import { CaseBadge } from "./auth";

export function Wordmark({ className }: { className?: string }) {
  return <span className={cx("font-display ", className)}>CWRU Simulator</span>;
}

const fmtDist = (d: number) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);

// ---------------------------------------------------------------------------------------------
// Top-left: minimap (with XP ring), zone name, quiet quest line

export function MapCluster({ hud, data, onMap, onQuest, small }: { hud: HudState; data: CampusData | null; onMap: () => void; onQuest?: () => void; small?: boolean }) {
  const p = hud.progress;
  const need = xpToNext(p.level);
  const pct = Math.max(0, Math.min(1, p.xp / need));
  const q = hud.quest;
  // "+N XP" flashes by the ring when XP goes up.
  const lastXp = useRef({ xp: p.xp, level: p.level });
  const [gain, setGain] = useState<{ n: number; k: number } | null>(null);
  useEffect(() => {
    const l = lastXp.current;
    const d = p.level === l.level ? p.xp - l.xp : p.xp + (xpToNext(l.level) - l.xp);
    if (d > 0.5) setGain({ n: Math.round(d), k: Date.now() });
    lastXp.current = { xp: p.xp, level: p.level };
  }, [p.xp, p.level]);
  useEffect(() => {
    if (!gain) return;
    const t = setTimeout(() => setGain(null), 2200);
    return () => clearTimeout(t);
  }, [gain]);

  const timer = q?.timer;
  return (
    <div className="relative" style={{ width: small ? "7rem" : "11.5rem" }}>
      <div className="glass overflow-hidden rounded-tr-[2.1rem] p-[.22rem]">
        <Minimap hud={hud} data={data} onOpen={onMap} size={small ? "6.56rem" : "11.06rem"} xp={pct} />
        <div className={small ? "px-[.35rem] py-[.3rem]" : "px-[.6rem] pt-[.5rem] pb-[.55rem]"}>
          <div key={hud.zone} className={cx("cwru-fade leading-[1.15] font-bold text-white", small ? "truncate text-[.85rem]" : "text-[1.12rem]")}>
            {hud.zone || "University Circle"}
          </div>
          {q && !small && (
            <div key={q.id} className="cwru-fade mt-[.45rem] border-t border-white/15 pt-[.45rem]">
              <div className="text-[.95rem] leading-[1.2] font-medium text-white/85">{q.title}</div>
              <div className="mt-[.15rem] flex gap-[.7rem] text-[.88rem] font-semibold text-sky tabular-nums">
                {q.progress && (
                  <span>
                    {q.progress.n} of {q.progress.of}
                  </span>
                )}
                {timer != null ? (
                  <span className={timer < 15 ? "animate-pulse text-orange" : undefined}>
                    {Math.floor(timer / 60)}:{String(Math.floor(timer % 60)).padStart(2, "0")}
                  </span>
                ) : (
                  q.dist != null && <span>{fmtDist(q.dist)}</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {q && small && (
        // phones: what to do next, beside the map (the card under it is too narrow)
        <button
          type="button"
          key={q.id}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onQuest}
          className="glass-soft cwru-fade absolute top-0 left-[calc(100%+.6rem)] flex max-w-[calc(100vw-12rem)] flex-col rounded-tr-[1rem] px-[.9rem] py-[.5rem] text-left text-[12px] leading-[1.25] whitespace-nowrap landscape:max-w-[calc(50vw-17rem)] portrait:top-[3.4rem]"
        >
          <span className="max-w-full truncate font-semibold text-white">{q.title}</span>
          <span className="font-semibold text-sky tabular-nums">
            {timer != null ? `${Math.floor(timer / 60)}:${String(Math.floor(timer % 60)).padStart(2, "0")}` : [q.progress && `${q.progress.n} of ${q.progress.of}`, q.dist != null && fmtDist(q.dist)].filter(Boolean).join(" · ")}
          </span>
        </button>
      )}
      {gain && (
        <span key={gain.k} className="on-world pointer-events-none absolute top-[4rem] left-[calc(100%+.6rem)] text-[1.15rem] font-bold whitespace-nowrap text-white" style={{ animation: "cwru-glow 2.2s ease-out both" }}>
          +{gain.n} XP
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Top-center: clock + weather

const WICON: Record<Weather, typeof ISnow> = { snow: ISnow, clear: ISun, cloudy: ICloud, rain: IRain };
const WNAME: Record<Weather, string> = { snow: "Snow", clear: "Clear", cloudy: "Overcast", rain: "Rain" };

function isNight(clock: string) {
  const h = parseInt(clock);
  const pm = /PM/.test(clock);
  const h24 = (h % 12) + (pm ? 12 : 0);
  return h24 >= 18 || h24 < 6;
}

export function ClockWeather({ hud }: { hud: HudState }) {
  const Ic = hud.weather === "clear" && isNight(hud.clock) ? IMoon : WICON[hud.weather];
  return (
    <div className="slant pointer-events-none">
      <div className="bg-[#c9ced8] px-[.4rem] pb-[.2rem]">
        <div className="band flex items-center gap-[.8rem] px-[2rem] py-[.5rem] whitespace-nowrap" style={{ clipPath: "polygon(0 0, 100% 0, calc(100% - 1rem) 100%, 1rem 100%)" }}>
          <span className="text-[1.15rem] leading-none font-bold text-white tabular-nums">{hud.clock}</span>
          <span className="flex items-center gap-[.35rem] text-[.95rem] leading-none text-white/90">
            <Ic className="text-[1.05rem]" />
            <span className="max-sm:hidden">{WNAME[hud.weather]}</span> {Math.round(hud.temp)}°F
          </span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Top-right: people on campus, mic, settings (pause). Who is talking below.

export function TopRight({ hud, onMic, onPause, compact }: { hud: HudState; onMic: () => void; onPause: () => void; compact?: boolean }) {
  const dot = hud.status === "online" ? "bg-[#7fd34a] shadow-[0_0_.5rem_#61a530]" : hud.status === "connecting" ? "bg-orange" : "bg-gray-dark";
  const lvl = hud.mic.on ? Math.min(1, hud.mic.level * 1.4) : 0;
  const [people, setPeople] = useState(false);
  return (
    <div className="relative flex flex-col items-end gap-[.7rem]">
      <div className="flex items-center gap-[.6rem]">
        <button
          type="button"
          data-people
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setPeople((v) => !v)}
          aria-expanded={people}
          className="glass-soft lbl flex h-[2.4rem] cursor-pointer items-center gap-[.5rem] rounded-full px-[1rem] text-[.95rem] text-white"
          title={hud.status === "online" ? "Who is on campus" : hud.status}
        >
          <span className={cx("h-[.4rem] w-[.4rem] rounded-full", dot)} />
          {hud.status === "offline" ? "Offline" : hud.status === "connecting" ? "Connecting" : `${hud.online}${compact ? "" : hud.online === 1 ? " person" : " people"}`}
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onMic}
          aria-label={hud.mic.on ? "Mute mic" : "Turn on mic"}
          title={hud.mic.on ? "Mic on · click to mute" : "Mic off · talk to people nearby"}
          className={cx("grid h-[2.4rem] w-[2.4rem] cursor-pointer place-items-center rounded-full text-[1rem] transition", hud.mic.on ? "bg-[#61a530] text-[#fff]" : "glass-soft text-white/60 hover:text-white")}
          style={hud.mic.on ? { boxShadow: `0 0 0 ${(lvl * 0.3).toFixed(2)}rem rgb(127 211 74 / ${(0.2 + lvl * 0.35).toFixed(2)})` } : undefined}
        >
          {hud.mic.on ? <IMic /> : <IMicOff />}
        </button>
        <IconBtn label="Menu" hotkey={compact ? undefined : "Esc"} onClick={onPause}>
          <IGear />
        </IconBtn>
      </div>
      {people && hud.people && (
        <div data-people-list className="glass cwru-pop flex max-h-[50vh] w-[16rem] flex-col gap-[.1rem] overflow-y-auto rounded-tr-[1.6rem] p-[.8rem]">
          <div className="px-[.5rem] pb-[.3rem] font-display text-[1.25rem] leading-none">On campus</div>
          {hud.people.map((p, i) => (
            <div key={i} className="flex items-center gap-[.5rem] rounded-full px-[.5rem] py-[.3rem] text-[.8rem] text-white/85">
              <span className="min-w-0 truncate">{p.name}</span>
              {p.verified && <CaseBadge />}
              {p.me && <span className="lbl ml-auto text-[.76rem] text-white/40">You</span>}
            </div>
          ))}
        </div>
      )}
      {hud.talking.length > 0 && (
        <div className="flex flex-col items-end gap-[.4rem]">
          {hud.talking.slice(0, 4).map((n) => (
            <div key={n} className="lbl on-world cwru-fade flex items-center gap-[.45rem] text-[.77rem] text-white/85">
              <span className="h-[.4rem] w-[.4rem] rounded-full bg-[#7fd34a]" style={{ animation: "cwru-pulse 1s infinite" }} />
              {n}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Bottom-center: the one contextual prompt (or what you can do with what you hold), and stamina while it drains.

const HELD: Partial<Record<HudState["held"], { k: string; label: string }[]>> = {
  snowball: [
    { k: "F", label: "Throw" },
    { k: "R", label: "Drop" },
  ],
  frisbee: [
    { k: "F", label: "Throw" },
    { k: "R", label: "Drop" },
  ],
  coffee: [{ k: "R", label: "Drop" }],
  book: [{ k: "R", label: "Drop" }],
};

export function PromptChip({ hud }: { hud: HudState }) {
  const p = hud.prompt;
  const held = HELD[hud.held];
  return (
    <div className="pointer-events-none flex flex-col items-center gap-[.7rem]">
      {p && (
        <div key={p.key + p.label} className="glass cwru-pop flex items-center gap-[.75rem] rounded-tr-[1.1rem] py-[.5rem] pr-[1.3rem] pl-[.6rem] text-[1.12rem] font-semibold text-white">
          <Key k={p.key} device={hud.device} className="text-[.95rem]" />
          {p.label}
        </div>
      )}
      {held && !p && (
        <div className="lbl on-world flex items-center gap-[1.4rem] text-[.86rem] text-white/80">
          {held.map((h) => (
            <span key={h.k} className="flex items-center gap-[.55rem]">
              <Key k={h.k} device={hud.device} className="text-[.85rem]" />
              {h.label} {hud.held}
            </span>
          ))}
        </div>
      )}
      <div className={cx("h-[.35rem] w-[8rem] overflow-hidden bg-navy/50 transition-opacity duration-500", hud.stamina < 0.98 ? "opacity-100" : "opacity-0")} title="Stamina">
        <div className={cx("h-full rounded-full", hud.stamina < 0.25 ? "bg-orange" : "bg-white")} style={{ width: `${hud.stamina * 100}%` }} />
      </div>
    </div>
  );
}

// Kept for older imports: weather now sits in ClockWeather.
export const WeatherChip = ClockWeather;

// ---------------------------------------------------------------------------------------------
// "Click to look around" while the mouse is not captured (desktop). Hidden after a click until the lock is lost again.

export function CaptureHint({ device, hidden }: { device: Device; hidden: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let wasLocked = false;
    const lock = () => {
      const l = !!document.pointerLockElement;
      if (l) setShow(false);
      else if (wasLocked) setShow(true);
      wasLocked = l;
    };
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === "CANVAS") setShow(false);
    };
    const t = setTimeout(() => setShow(!document.pointerLockElement), 600);
    document.addEventListener("pointerlockchange", lock);
    window.addEventListener("pointerdown", down, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener("pointerlockchange", lock);
      window.removeEventListener("pointerdown", down, true);
    };
  }, []);
  if (!show || hidden || device !== "keyboard") return null;
  return <div className="glass lbl cwru-fade pointer-events-none rounded-tr-[1rem] px-[1.1rem] py-[.5rem] text-[1rem] text-white">Click to look around</div>;
}
