"use client";

// In-game HUD pieces. React re-renders at the 10 Hz HudState rate; the compass animates itself every frame via refs.

import { useEffect, useRef, useState } from "react";
import type { HudState, Weather } from "@/game/contracts";
import { xpToNext } from "@/game/life-progress";
import { ICloud, IClock, ICoin, IHelp, IMap, IMic, IMicOff, IMoon, IPause, IRain, IShirt, ISnow, ISun, IUsers } from "./icons";
import { IconBtn, Key, cx, type Device } from "./kit";

// ---------------------------------------------------------------------------------------------
// Top-left: wordmark, zone, level

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cx("font-display font-black tracking-[-.02em]", className)}>
      CWRU Simulator<span className="text-force">.</span>
    </span>
  );
}

export function ZoneBlock({ hud }: { hud: HudState }) {
  const p = hud.progress;
  const need = xpToNext(p.level);
  const pct = Math.max(0, Math.min(1, p.xp / need));
  return (
    <div className="cwru-shadow pointer-events-none flex flex-col gap-[.35rem]">
      <Wordmark className="text-[1.05rem] leading-none text-white/90" />
      <div className="overflow-hidden">
        <div key={hud.zone} className="cwru-slide-r font-display text-[2rem] leading-[1.05] font-black tracking-[-.01em]">
          {hud.zone || "University Circle"}
        </div>
      </div>
      <div className="mt-[.15rem] flex items-center gap-[.6rem]">
        <div className="flex min-w-[13rem] flex-col gap-[.25rem] rounded-[.7rem] bg-navy/55 px-[.6rem] py-[.4rem] backdrop-blur-md">
          <div className="flex items-baseline justify-between gap-[.8rem] text-[.78rem] font-bold">
            <span>
              {p.title} <span className="text-white/55">·</span> <span className="text-sky">Lv {p.level}</span>
            </span>
            <span className="text-[.7rem] font-semibold text-white/55 tabular-nums">
              {Math.floor(p.xp)}/{need} XP
            </span>
          </div>
          <div className="h-[.32rem] overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-[linear-gradient(90deg,#2359ef,#a6d2e6)] transition-[width] duration-500 ease-out" style={{ width: `${pct * 100}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-[.35rem] rounded-full bg-navy/55 px-[.65rem] py-[.38rem] text-[.85rem] font-bold backdrop-blur-md" title="CaseCash">
          <ICoin className="text-orange" />
          <span className="tabular-nums">{p.coins}</span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Top-right: online, mic, icon buttons, talking list

export function TopRight({
  hud,
  onMic,
  onHelp,
  onMap,
  onWardrobe,
  onPause,
  compact,
}: {
  hud: HudState;
  onMic: () => void;
  onHelp: () => void;
  onMap: () => void;
  onWardrobe: () => void;
  onPause: () => void;
  compact?: boolean;
}) {
  const priv = hud.room && !/^campus-\d+$/.test(hud.room);
  const dot = hud.status === "online" ? "bg-green" : hud.status === "connecting" ? "bg-orange" : "bg-gray-dark";
  const lvl = hud.mic.on ? Math.min(1, hud.mic.level * 1.4) : 0;
  return (
    <div className="flex flex-col items-end gap-[.5rem]">
      <div className="flex items-center gap-[.45rem]">
        <div className="flex h-[2.6rem] items-center gap-[.5rem] rounded-full border border-line bg-glass px-[.9rem] text-[.85rem] font-bold backdrop-blur-md" title={hud.status === "online" ? `Room ${hud.room}` : hud.status}>
          <span className={cx("h-[.55rem] w-[.55rem] rounded-full", dot)} style={hud.status === "online" ? { animation: "cwru-pulse 1.8s infinite" } : undefined} />
          {hud.status === "offline" ? "Offline" : hud.status === "connecting" ? "Connecting" : (
            <>
              <IUsers className="text-sky" />
              <span className="tabular-nums">{hud.online}</span>
              {!compact && <span className="font-semibold text-white/60">online</span>}
            </>
          )}
          {priv && <span className="rounded-full bg-force px-[.45rem] py-[.05rem] text-[.7rem] tracking-[.08em]">{hud.room}</span>}
        </div>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onMic}
          aria-label={hud.mic.on ? "Mute mic" : "Turn on mic"}
          className={cx("relative flex h-[2.6rem] cursor-pointer items-center gap-[.45rem] rounded-full border px-[.9rem] text-[.85rem] font-bold backdrop-blur-md transition", hud.mic.on ? "border-green/70 bg-green/25" : "border-line bg-glass hover:bg-cwru")}
          style={hud.mic.on ? { boxShadow: `0 0 0 ${(lvl * 0.35).toFixed(2)}rem rgb(97 165 48 / ${(0.25 + lvl * 0.4).toFixed(2)})` } : undefined}
        >
          {hud.mic.on ? <IMic className="text-green" /> : <IMicOff className="text-white/70" />}
          {!compact && (hud.mic.on ? "Mic on" : "Mic off")}
        </button>
        <IconBtn label="Controls" hotkey={compact ? undefined : "H"} onClick={onHelp}>
          <IHelp />
        </IconBtn>
        <IconBtn label="Map" hotkey={compact ? undefined : "M"} onClick={onMap}>
          <IMap />
        </IconBtn>
        <IconBtn label="Wardrobe" onClick={onWardrobe}>
          <IShirt />
        </IconBtn>
        <IconBtn label="Pause" hotkey={compact ? undefined : "Esc"} onClick={onPause}>
          <IPause />
        </IconBtn>
      </div>
      {hud.talking.length > 0 && (
        <div className="flex flex-col items-end gap-[.3rem]">
          {hud.talking.slice(0, 4).map((n) => (
            <div key={n} className="cwru-fade flex items-center gap-[.4rem] rounded-full bg-navy/70 py-[.22rem] pr-[.7rem] pl-[.3rem] text-[.78rem] font-bold backdrop-blur-md">
              <span className="grid h-[1.3rem] w-[1.3rem] place-items-center rounded-full bg-green text-[.75rem] text-navy" style={{ animation: "cwru-pulse 1s infinite" }}>
                <IMic />
              </span>
              {n}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Compass + quest bearing (animated every frame from refs)

const PPD = 0.19; // rem per degree: about +-68 degrees visible
const LABELS: Record<number, string> = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };

function wrapDeg(a: number) {
  return ((((a + 180) % 360) + 360) % 360) - 180;
}

export function Compass({ hud }: { hud: HudState }) {
  const strip = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const hudRef = useRef(hud);
  hudRef.current = hud;

  useEffect(() => {
    let remPx = 16;
    const measure = () => (remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
    measure();
    window.addEventListener("resize", measure);
    let raf = 0;
    let heading = (-hudRef.current.me.camYaw * 180) / Math.PI;
    let last = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const h = hudRef.current;
      const want = (-h.me.camYaw * 180) / Math.PI;
      heading += wrapDeg(want - heading) * (1 - Math.exp(-dt * 14));
      const hd = ((heading % 360) + 360) % 360;
      const W = box.current?.clientWidth ?? 400;
      const ppd = PPD * remPx;
      if (strip.current) strip.current.style.transform = `translateX(${(W / 2 - (hd + 360) * ppd).toFixed(1)}px)`;
      const q = h.quest;
      if (marker.current) {
        let rel: number | null = null;
        if (q?.target) {
          const dx = q.target.x - h.me.x,
            dz = q.target.z - h.me.z;
          const brg = (Math.atan2(dx, -dz) * 180) / Math.PI; // clockwise from north
          rel = wrapDeg(brg - hd);
        } else if (q?.bearing != null) rel = (-q.bearing * 180) / Math.PI;
        if (rel == null) marker.current.style.opacity = "0";
        else {
          const lim = W / 2 - 14;
          const x = Math.max(-lim, Math.min(lim, rel * ppd));
          marker.current.style.opacity = "1";
          marker.current.style.transform = `translateX(${(W / 2 + x).toFixed(1)}px)`;
          marker.current.dataset.edge = Math.abs(rel * ppd) > lim ? (rel < 0 ? "l" : "r") : "";
        }
      }
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
    };
  }, []);

  const ticks: React.ReactNode[] = [];
  for (let d = 0; d <= 1080; d += 15) {
    const a = d % 360;
    const lab = LABELS[a];
    ticks.push(
      <div key={d} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `calc(${d} * var(--ppd))` }}>
        <span className={cx("w-[2px] rounded-full", lab ? "h-[.55rem] bg-white" : "h-[.35rem] bg-white/45")} />
        {lab && <span className={cx("mt-[.08rem] font-display text-[.8rem] leading-none font-black", a === 0 ? "text-copper" : "text-white")}>{lab}</span>}
      </div>,
    );
  }
  const dist = hud.quest?.dist;
  return (
    <div className="pointer-events-none flex flex-col items-center">
      <div ref={box} className="relative h-[2rem] w-[26rem] max-w-[46vw] overflow-hidden rounded-b-[.7rem] bg-navy/45 backdrop-blur-sm" style={{ maskImage: "linear-gradient(90deg,transparent,black 18%,black 82%,transparent)", WebkitMaskImage: "linear-gradient(90deg,transparent,black 18%,black 82%,transparent)" }}>
        <div ref={strip} className="absolute top-[.2rem] left-0 h-full will-change-transform" style={{ ["--ppd" as string]: `${PPD}rem` }}>
          {ticks}
        </div>
        <div ref={marker} className="absolute top-0 left-0 -ml-[.55rem] opacity-0 will-change-transform">
          <div className="h-0 w-0 border-x-[.55rem] border-t-[.7rem] border-x-transparent border-t-orange drop-shadow" />
        </div>
      </div>
      <div className="h-[.12rem] w-[.12rem]" />
      {dist != null && (
        <div className="cwru-shadow mt-[.1rem] rounded-full bg-navy/60 px-[.6rem] py-[.08rem] font-display text-[.85rem] font-bold text-orange backdrop-blur-sm tabular-nums">{dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(1)} km`}</div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Quest card

export function QuestCard({ hud }: { hud: HudState }) {
  const q = hud.quest;
  if (!q) return null;
  const timer = q.timer;
  const urgent = timer != null && timer < 15;
  return (
    <div key={q.id} className="cwru-slide-r pointer-events-none w-[19rem] max-w-[40vw] rounded-[.9rem] border border-line bg-navy/62 p-[.75rem] pr-[.9rem] shadow-[0_.5rem_1.5rem_rgb(0_0_0/.2)] backdrop-blur-md">
      <div className="flex items-center gap-[.45rem]">
        <span className="h-[.5rem] w-[.5rem] rotate-45 bg-orange" />
        <span className="text-[.68rem] font-bold tracking-[.16em] text-orange uppercase">Quest</span>
        <span className="ml-auto rounded-full bg-white/10 px-[.45rem] py-[.05rem] text-[.68rem] font-bold text-sky">+{q.xp} XP</span>
        {timer != null && (
          <span className={cx("flex items-center gap-[.25rem] rounded-full px-[.45rem] py-[.05rem] text-[.72rem] font-bold tabular-nums", urgent ? "animate-pulse bg-copper text-white" : "bg-white/10")}>
            <IClock />
            {Math.floor(timer / 60)}:{String(Math.floor(timer % 60)).padStart(2, "0")}
          </span>
        )}
      </div>
      <div className="mt-[.3rem] font-display text-[1.15rem] leading-[1.15] font-bold">{q.title}</div>
      <div className="mt-[.15rem] text-[.8rem] leading-snug text-white/70 [@media(max-height:520px)]:hidden">{q.detail}</div>
      {q.progress && (
        <div className="mt-[.5rem] flex items-center gap-[.5rem]">
          <div className="h-[.32rem] flex-1 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-orange transition-[width] duration-500" style={{ width: `${(q.progress.n / q.progress.of) * 100}%` }} />
          </div>
          <span className="text-[.75rem] font-bold tabular-nums">
            {q.progress.n}/{q.progress.of}
          </span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Contextual prompt chip, held item, stamina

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
    <div className="pointer-events-none flex flex-col items-center gap-[.45rem]">
      {p && (
        <div key={p.key + p.label} className="cwru-pop flex items-center gap-[.6rem] rounded-full border border-white/25 bg-navy/80 py-[.38rem] pr-[1.1rem] pl-[.4rem] shadow-[0_.5rem_1.6rem_rgb(0_0_0/.35)] backdrop-blur-md">
          <Key k={p.key} device={hud.device} className="text-[1.15rem]" />
          <span className="font-display text-[1.15rem] font-bold">{p.label}</span>
        </div>
      )}
      {held && !p && (
        <div className="flex items-center gap-[.8rem] rounded-full bg-navy/60 px-[.8rem] py-[.3rem] text-[.85rem] font-semibold backdrop-blur-md">
          {held.map((h) => (
            <span key={h.k} className="flex items-center gap-[.35rem]">
              <Key k={h.k} device={hud.device} />
              {h.label} {hud.held}
            </span>
          ))}
        </div>
      )}
      {hud.stamina < 0.98 && (
        <div className="h-[.3rem] w-[7rem] overflow-hidden rounded-full bg-navy/50" title="Stamina">
          <div className={cx("h-full rounded-full", hud.stamina < 0.25 ? "bg-copper" : "bg-sky")} style={{ width: `${hud.stamina * 100}%` }} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Weather + clock chip

const WICON: Record<Weather, typeof ISnow> = { snow: ISnow, clear: ISun, cloudy: ICloud, rain: IRain };
const WNAME: Record<Weather, string> = { snow: "Snow", clear: "Clear", cloudy: "Cloudy", rain: "Rain" };

export function WeatherChip({ hud }: { hud: HudState }) {
  const night = /PM/.test(hud.clock) ? parseInt(hud.clock) >= 6 && parseInt(hud.clock) !== 12 : parseInt(hud.clock) < 6 || parseInt(hud.clock) === 12;
  const Ic = hud.weather === "clear" && night ? IMoon : WICON[hud.weather];
  return (
    <div className="pointer-events-none flex items-center gap-[.45rem] rounded-full border border-line bg-glass px-[.75rem] py-[.32rem] text-[.8rem] font-bold whitespace-nowrap backdrop-blur-md">
      <Ic className="text-sky" />
      {WNAME[hud.weather]} <span className="text-white/45">·</span> {Math.round(hud.temp)}°F <span className="text-white/45">·</span> <span className="tabular-nums">{hud.clock}</span>
    </div>
  );
}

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
  return (
    <div className="cwru-fade pointer-events-none flex items-center gap-[.5rem] rounded-full bg-navy/70 px-[1rem] py-[.45rem] text-[.9rem] font-semibold backdrop-blur-md">
      <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
        <rect x="6" y="3" width="12" height="18" rx="6" />
        <path d="M12 3v6M6 9h6" />
      </svg>
      Click to look around
    </div>
  );
}
