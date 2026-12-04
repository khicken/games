"use client";

// In-game HUD in the calm style: almost nothing on screen. Round minimap top-left with the zone name, an XP ring and a
// one-line quest under it; time + weather small at the top center; people, mic and a gear top-right; one contextual
// prompt bottom-center. Everything else lives in the pause menu and the map.

import { useEffect, useRef, useState } from "react";
import type { CampusData, HudState, Weather } from "@/game/contracts";
import { xpToNext } from "@/game/life-progress";
import { ICloud, IGear, IMic, IMicOff, IMoon, IRain, ISnow, ISun } from "./icons";
import { IconBtn, Key, cx, type Device } from "./kit";
import { Minimap } from "./minimap";
import { CaseBadge } from "./auth";

export function Wordmark({ className }: { className?: string }) {
  return <span className={cx("font-display font-normal tracking-[.01em]", className)}>CWRU Simulator</span>;
}

const fmtDist = (d: number) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);

// ---------------------------------------------------------------------------------------------
// Top-left: minimap (with XP ring), zone name, quiet quest line

export function MapCluster({ hud, data, onMap, small }: { hud: HudState; data: CampusData | null; onMap: () => void; small?: boolean }) {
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
    <div className="flex flex-col items-center" style={{ width: small ? "7rem" : "10rem" }}>
      <div className="relative">
        <Minimap hud={hud} data={data} onOpen={onMap} size={small ? "6.4rem" : "9rem"} xp={pct} />
        {gain && (
          <span key={gain.k} className="lbl on-world pointer-events-none absolute top-[38%] left-[105%] text-[.6rem] whitespace-nowrap text-sky" style={{ animation: "cwru-glow 2.2s ease-out both" }}>
            +{gain.n} XP
          </span>
        )}
      </div>
      <div key={hud.zone} className="lbl on-world cwru-fade mt-[.7rem] max-w-[14rem] text-center text-[.64rem] text-white/92">
        {hud.zone || "University Circle"}
      </div>
      {q && !small && (
        <div key={q.id} className="cwru-fade on-world mt-[.45rem] flex max-w-[15rem] items-center gap-[.45rem] text-center font-display text-[.72rem] leading-snug font-normal tracking-[.06em] text-white/70">
          <span className="h-[.36rem] w-[.36rem] shrink-0 rotate-45 bg-orange/90" />
          <span className="truncate">{q.title}</span>
          {q.progress && (
            <span className="shrink-0 text-white/50 tabular-nums">
              {q.progress.n}/{q.progress.of}
            </span>
          )}
          {timer != null ? (
            <span className={cx("shrink-0 tabular-nums", timer < 15 ? "animate-pulse text-orange" : "text-white/50")}>
              {Math.floor(timer / 60)}:{String(Math.floor(timer % 60)).padStart(2, "0")}
            </span>
          ) : (
            q.dist != null && <span className="shrink-0 text-white/45 tabular-nums">{fmtDist(q.dist)}</span>
          )}
        </div>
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
    <div className="on-world pointer-events-none flex flex-col items-center">
      <div className="font-display text-[1.2rem] leading-none font-normal tracking-[.01em] text-white tabular-nums">{hud.clock}</div>
      <div className="lbl mt-[.4rem] flex items-center gap-[.4rem] text-[.56rem] text-white/70">
        <Ic className="text-[.8rem]" />
        {WNAME[hud.weather]} · {Math.round(hud.temp)}°F
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Top-right: people on campus, mic, settings (pause). Who is talking below.

export function TopRight({ hud, onMic, onPause, compact }: { hud: HudState; onMic: () => void; onPause: () => void; compact?: boolean }) {
  const priv = hud.room && !/^campus-\d+$/.test(hud.room);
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
          className="lbl on-world flex cursor-pointer items-center gap-[.5rem] pr-[.3rem] text-[.6rem] text-white/80 transition hover:text-white"
          title={hud.status === "online" ? `Room ${hud.room} · who is here` : hud.status}
        >
          <span className={cx("h-[.4rem] w-[.4rem] rounded-full", dot)} />
          {hud.status === "offline" ? "Offline" : hud.status === "connecting" ? "Connecting" : `${hud.online}${compact ? "" : hud.online === 1 ? " person" : " people"}`}
          {priv && <span className="text-sky">· {hud.room}</span>}
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onMic}
          aria-label={hud.mic.on ? "Mute mic" : "Turn on mic"}
          title={hud.mic.on ? "Mic on · click to mute" : "Mic off · talk to people nearby"}
          className={cx("grid h-[2.4rem] w-[2.4rem] cursor-pointer place-items-center rounded-full text-[1rem] transition", hud.mic.on ? "border border-[#7fd34a]/70 bg-[#61a530]/25 text-white" : "glass-soft text-white/60 hover:text-white")}
          style={hud.mic.on ? { boxShadow: `0 0 0 ${(lvl * 0.3).toFixed(2)}rem rgb(127 211 74 / ${(0.2 + lvl * 0.35).toFixed(2)})` } : undefined}
        >
          {hud.mic.on ? <IMic /> : <IMicOff />}
        </button>
        <IconBtn label="Menu" hotkey={compact ? undefined : "Esc"} onClick={onPause}>
          <IGear />
        </IconBtn>
      </div>
      {people && hud.people && (
        <div data-people-list className="glass cwru-pop flex max-h-[50vh] w-[15rem] flex-col gap-[.1rem] overflow-y-auto rounded-[1rem] p-[.6rem]">
          <div className="lbl px-[.5rem] pt-[.2rem] pb-[.4rem] text-[.52rem] text-white/45">On campus</div>
          {hud.people.map((p, i) => (
            <div key={i} className="flex items-center gap-[.5rem] rounded-full px-[.5rem] py-[.3rem] text-[.8rem] text-white/85">
              <span className="min-w-0 truncate">{p.name}</span>
              {p.verified && <CaseBadge />}
              {p.me && <span className="lbl ml-auto text-[.5rem] text-white/40">You</span>}
            </div>
          ))}
        </div>
      )}
      {hud.talking.length > 0 && (
        <div className="flex flex-col items-end gap-[.4rem]">
          {hud.talking.slice(0, 4).map((n) => (
            <div key={n} className="lbl on-world cwru-fade flex items-center gap-[.45rem] text-[.56rem] text-white/85">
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
        <div key={p.key + p.label} className="lbl on-world cwru-fade flex items-center gap-[.8rem] text-[.78rem] text-white">
          <Key k={p.key} device={hud.device} className="text-[.95rem]" />
          {p.label}
        </div>
      )}
      {held && !p && (
        <div className="lbl on-world flex items-center gap-[1.4rem] text-[.62rem] text-white/80">
          {held.map((h) => (
            <span key={h.k} className="flex items-center gap-[.55rem]">
              <Key k={h.k} device={hud.device} className="text-[.85rem]" />
              {h.label} {hud.held}
            </span>
          ))}
        </div>
      )}
      <div className={cx("h-[2px] w-[6rem] overflow-hidden rounded-full bg-white/15 transition-opacity duration-500", hud.stamina < 0.98 ? "opacity-100" : "opacity-0")} title="Stamina">
        <div className={cx("h-full rounded-full", hud.stamina < 0.25 ? "bg-orange" : "bg-white/85")} style={{ width: `${hud.stamina * 100}%` }} />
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
  return <div className="lbl on-world cwru-fade pointer-events-none text-[.62rem] text-white/80">Click to look around</div>;
}
