"use client";

// Pause menu, first page. Where am I (a live map), what next (one card), and the campus tour: places, filled in as
// you find them. Tapping a place swaps the card for it; the buttons always do the same two things, show it or go there.

import { useEffect, useRef, useState, type ReactNode, type SVGProps } from "react";
import type { CampusData, HudState, Progress } from "@/game/contracts";
import { UNLOCKS, UNLOCK_NAMES, xpToNext } from "@/game/life-progress";
import { CHAIN } from "@/game/life-quests";
import { stopXZ, TOUR, type TourStop } from "@/game/life-tour";
import { IBolt, ICheck, IClose, IShirt } from "./icons";
import { Btn, Key, click, cx, type Device } from "./kit";
import { campusImage, MAP } from "./map-draw";
import { drawArrow } from "./minimap";
import { playUi } from "@/game/audio";

export const fmtDist = (d: number) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);
/** Small text: never under 12 px, whatever the phone. */
export const SMALL = "text-[max(.92rem,12px)]";

/** Fingers need 40 px. */
export const TAP = "pointer-coarse:h-[40px]";

/** Closer than this a teleport is silly. */
const WALK = 40;

export function CampusPage({
  hud,
  device,
  data,
  onMap,
  onDash,
  onShow,
  onGo,
  onStop,
}: {
  hud: HudState;
  device: Device;
  data: CampusData | null;
  onMap: () => void;
  onDash?: () => void;
  onShow: (stop?: string) => void; // turn toward the current target, or be guided to a stop
  onGo: (id: string) => void; // "quest" or a stop id
  onStop: () => void; // stop being guided
}) {
  const [sel, setSel] = useState<TourStop | null>(null);
  const been = (id: string) => hud.progress.done.includes("tour:" + id);
  const n = TOUR.filter((s) => been(s.id)).length;
  const zone = (id: string) => data?.zones.find((z) => z.id === id);
  const at = sel ? stopXZ(sel, zone) : null;
  const focus = at ?? hud.quest?.target ?? null;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[1.2rem] short:gap-[.5rem]">
      <div className="flex min-h-[13rem] flex-1 gap-[1.4rem] portrait:flex-col">
        <CampusMap hud={hud} data={data} device={device} focus={focus} onOpen={onMap} />
        <div key={sel?.id ?? "quest"} className="cwru-fade flex min-w-0 flex-1 flex-col">
          {sel ? (
            <Card
              eyebrow={been(sel.id) ? "You've been here" : "On the tour"}
              title={sel.name}
              detail={sel.fact}
              meta={at ? fmtDist(Math.hypot(at.x - hud.me.x, at.z - hud.me.z)) : undefined}
              onClose={() => setSel(null)}
            >
              <Btn variant="primary" className={TAP} onClick={() => onShow(sel.id)}>
                Show me
              </Btn>
              <Btn onClick={() => onGo(sel.id)} className={cx("border-force/35", TAP)}>
                Take me there
              </Btn>
            </Card>
          ) : (
            <NextUp hud={hud} onShow={() => onShow()} onGo={() => onGo("quest")} onStop={onStop} />
          )}
        </div>
      </div>
      <div className="shrink-0">
        <div className="mb-[.6rem] flex items-center gap-[.9rem] short:mb-[.1rem]">
          <h3 className="font-display text-[1.35rem] leading-none">Campus tour</h3>
          <span className={cx("font-semibold text-white/60 tabular-nums", SMALL)}>
            {n} of {TOUR.length}
          </span>
          {onDash && (
            <button type="button" onClick={() => (click(), onDash())} className={cx("lbl ml-auto flex cursor-pointer items-center gap-[.4rem] rounded-full px-[.8rem] py-[.4rem] text-sky transition hover:bg-sky/10", SMALL)} title="A timed run past six landmarks">
              <IBolt /> Spartan Dash race
            </button>
          )}
        </div>
        <div className="grid grid-cols-7 gap-[.5rem] short:gap-[.1rem] portrait:grid-cols-5 portrait:gap-[.3rem]">
          {TOUR.map((s) => (
            <Tile key={s.id} s={s} been={been(s.id)} on={sel?.id === s.id} onClick={() => setSel(sel?.id === s.id ? null : s)} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Card({ eyebrow, right, title, detail, meta, children, onClose, foot }: { eyebrow: ReactNode; right?: ReactNode; title: string; detail?: string; meta?: ReactNode; children?: ReactNode; onClose?: () => void; foot?: ReactNode }) {
  return (
    <>
      <div className={cx("flex items-center justify-between gap-[1rem] font-semibold text-sky", SMALL)}>
        <span className="min-w-0 truncate">
          {eyebrow}
          {meta && <span className="text-white/60 tabular-nums">{"  ·  "}{meta}</span>}
        </span>
        {right && <span className="text-white/50 tabular-nums">{right}</span>}
        {onClose && (
          <button type="button" aria-label="Back to what's next" onClick={() => (click(), onClose())} className="-my-[.6rem] grid h-[2.6rem] w-[2.6rem] cursor-pointer place-items-center rounded-full text-[1.1rem] text-white/60 transition hover:bg-white/8 hover:text-white">
            <IClose />
          </button>
        )}
      </div>
      <div className="mt-[.35rem] font-display text-[1.9rem] leading-[1.12]">{title}</div>
      {detail && <div className="mt-[.35rem] text-[max(1rem,13px)] leading-snug text-white/75">{detail}</div>}
      <div className="mt-[1rem] flex flex-wrap gap-[.6rem] short:mt-[.7rem]">{children}</div>
      {foot && <div className="mt-auto pt-[.8rem]">{foot}</div>}
    </>
  );
}

function NextUp({ hud, onShow, onGo, onStop }: { hud: HudState; onShow: () => void; onGo: () => void; onStop: () => void }) {
  const q = hud.quest;
  const foot = <NextUnlock p={hud.progress} />;
  if (!q) return <Card eyebrow="Next up" title="Look around" detail="Pick a place below" foot={foot} />;
  const guided = q.id === "guide";
  const step = CHAIN.findIndex((c) => c.id === q.id);
  const meta = [q.progress && `${q.progress.n} of ${q.progress.of}`, q.timer != null && `${Math.floor(q.timer / 60)}:${String(Math.floor(q.timer % 60)).padStart(2, "0")} left`, q.dist != null && fmtDist(q.dist)].filter(Boolean).join("  ·  ");
  return (
    <Card eyebrow={guided ? "Heading to" : "Next up"} right={step >= 0 ? `${step + 1} of ${CHAIN.length}` : undefined} title={q.title} detail={q.detail || undefined} meta={meta || undefined} foot={foot}>
      {q.target && (
        <Btn variant="primary" className={TAP} onClick={onShow}>
          Show me
        </Btn>
      )}
      {q.target && q.timer == null && (q.dist ?? 0) > WALK && (
        <Btn onClick={onGo} className={cx("border-force/35", TAP)}>
          Take me there
        </Btn>
      )}
      {guided && (
        <Btn variant="text" className={TAP} onClick={onStop}>
          Stop
        </Btn>
      )}
    </Card>
  );
}

/** What playing earns: the next piece of clothing, and how close it is. */
function NextUnlock({ p }: { p: Progress }) {
  let next: string | null = null;
  for (const id in UNLOCKS) if (UNLOCKS[id] > p.level && !p.unlocked.includes(id) && (!next || UNLOCKS[id] < UNLOCKS[next])) next = id;
  const pct = Math.max(0, Math.min(1, p.xp / xpToNext(p.level)));
  return (
    <div className={cx("text-white/65", SMALL)}>
      <div className="mb-[.4rem] flex items-center justify-between gap-[1rem]">
        <span className="shrink-0 font-semibold text-white">Level {p.level}</span>
        {next && (
          <span className="flex min-w-0 items-center gap-[.4rem]">
            <IShirt className="shrink-0" />
            <span className="truncate">
              {UNLOCK_NAMES[next]} at level {UNLOCKS[next]}
            </span>
          </span>
        )}
      </div>
      <div className="h-[.4rem] overflow-hidden bg-white/12">
        <div className="dawn h-full transition-[width] duration-700" style={{ width: `${Math.max(2, pct * 100)}%` }} />
      </div>
    </div>
  );
}

function Tile({ s, been, on, onClick }: { s: TourStop; been: boolean; on: boolean; onClick: () => void }) {
  const G = GLYPHS[s.id] ?? GLYPHS.welcome;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${s.name}${been ? ", visited" : ""}`}
      onMouseEnter={() => playUi("hover")}
      onClick={() => (click(), onClick())}
      className={cx(
        "flex min-w-0 cursor-pointer flex-col items-center gap-[.4rem] rounded-tr-[1rem] border py-[.6rem] transition short:gap-[.2rem] short:py-[.35rem]",
        on ? "border-force bg-force/10" : "border-transparent hover:bg-white/6",
      )}
    >
      <span className={cx("relative grid h-[3rem] w-[3rem] place-items-center rounded-full text-[1.7rem]", been ? "bg-force text-[#fff]" : "border-[.1rem] border-dashed border-white/30 text-white/60")}>
        <G />
        {been && (
          <span className="absolute -right-[.3rem] -bottom-[.2rem] grid h-[1.3rem] w-[1.3rem] place-items-center rounded-full bg-[#61a530] text-[.85rem] text-[#fff] ring-2 ring-[#fff]">
            <ICheck />
          </span>
        )}
      </span>
      <span className={cx("w-full overflow-hidden text-center whitespace-nowrap leading-tight", SMALL, been ? "font-semibold text-white" : "text-white/75")}>{s.short}</span>
    </button>
  );
}

// ---------------------------------------------------------------------------------------------
// The map: north up, framed to hold both you and where you are headed. The whole thing opens the big map.

function CampusMap({ hud, data, device, focus, onOpen }: { hud: HudState; data: CampusData | null; device: Device; focus: { x: number; z: number } | null; onOpen: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ro = new ResizeObserver(() => setSize({ w: c.clientWidth, h: c.clientHeight }));
    ro.observe(c);
    return () => ro.disconnect();
  }, []);
  // repaint only when something moved a meter
  const mx = Math.round(hud.me.x), mz = Math.round(hud.me.z);
  const fx = focus ? Math.round(focus.x) : null, fz = focus ? Math.round(focus.z) : null;
  const others = hud.dots.filter((d) => d.kind === "player");
  const done = hud.progress.done;
  const key = done.length + others.map((d) => `${Math.round(d.x)},${Math.round(d.z)}`).join();
  useEffect(() => {
    const c = ref.current;
    if (!c || !size.w || !size.h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(size.w * dpr);
    c.height = Math.round(size.h * dpr);
    const g = c.getContext("2d")!;
    const W = c.width, H = c.height;
    const tx = fx ?? mx, tz = fz ?? mz;
    const cx0 = (mx + tx) / 2, cz0 = (mz + tz) / 2;
    const px = Math.min(W / Math.max(300, Math.abs(tx - mx) * 1.5), H / Math.max(300, Math.abs(tz - mz) * 1.6)); // px per meter
    const X = (x: number) => W / 2 + (x - cx0) * px, Z = (z: number) => H / 2 + (z - cz0) * px;
    g.fillStyle = MAP.bg;
    g.fillRect(0, 0, W, H);
    if (data) {
      const img = campusImage(data);
      const k = px / img.scale;
      g.imageSmoothingQuality = "high";
      g.drawImage(img.canvas, X(img.minX), Z(img.minZ), img.canvas.width * k, img.canvas.height * k);
    }
    // the tour's places: solid once you've been
    if (data)
      for (const s of TOUR) {
        const p = stopXZ(s, (id) => data.zones.find((z) => z.id === id));
        if (!p) continue;
        g.fillStyle = done.includes("tour:" + s.id) ? "#61a530" : "#fff";
        g.strokeStyle = done.includes("tour:" + s.id) ? "#fff" : "#2359ef";
        g.lineWidth = 2 * dpr;
        g.beginPath();
        g.arc(X(p.x), Z(p.z), 4.5 * dpr, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    if (fx != null) {
      // a straight dotted line, then the gold target
      g.strokeStyle = "#ff9239";
      g.lineWidth = 2.5 * dpr;
      g.setLineDash([5 * dpr, 6 * dpr]);
      g.beginPath();
      g.moveTo(X(mx), Z(mz));
      g.lineTo(X(tx), Z(tz));
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = "rgba(255,146,57,.28)";
      g.beginPath();
      g.arc(X(tx), Z(tz), 13 * dpr, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ff9239";
      g.strokeStyle = "#fff";
      g.lineWidth = 2 * dpr;
      g.beginPath();
      g.arc(X(tx), Z(tz), 6.5 * dpr, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    for (const d of others) {
      g.fillStyle = "#d63d1f";
      g.strokeStyle = "#fff";
      g.lineWidth = 2 * dpr;
      g.beginPath();
      g.arc(X(d.x), Z(d.z), 5 * dpr, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    drawArrow(g, X(mx), Z(mz), -hud.me.yaw, 10 * dpr, "#2359ef");
  }, [data, size, mx, mz, hud.me.yaw, fx, fz, key]);  // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button
      type="button"
      aria-label="Open the campus map"
      onMouseEnter={() => playUi("hover")}
      onClick={() => (click(), onOpen())}
      className="group relative w-[44%] shrink-0 cursor-pointer overflow-hidden rounded-tr-[1.9rem] portrait:min-h-[11rem] portrait:w-full portrait:shrink portrait:flex-1"
    >
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      <span className={cx("absolute right-[.6rem] bottom-[.6rem] flex items-center gap-[.5rem] rounded-full bg-[#fff] px-[.9rem] py-[.4rem] font-semibold text-[#0a2a63] shadow-[0_.2rem_.8rem_rgb(9_20_58/.25)] transition group-hover:bg-force group-hover:text-[#fff]", SMALL)}>
        Full map {device !== "touch" && <Key k="M" device={device} className="text-[.8em]" />}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------------------------
// One small line drawing per stop.

const g24 = (d: string) =>
  function Glyph(p: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
        <path d={d} />
      </svg>
    );
  };

const GLYPHS: Record<string, ReturnType<typeof g24>> = {
  welcome: g24("M6 21V4h12l-3 4 3 4H6"),
  fountain: g24("M4 19h16M6 19c0-2 2.5-3 6-3s6 1 6 3M12 16V8M12 8c0-2.5-4-2.5-4.5 2M12 8c0-2.5 4-2.5 4.5 2M12 8V5"),
  adelbert: g24("M4 20h16M6 20V10h12v10M6 10l6-3 6 3M10 7V4h4v3M10 20v-4h4v4"),
  strosacker: g24("M4 6h16v12H4zM8 6v12M16 6v12M4 10h4M4 14h4M16 10h4M16 14h4"),
  amasa: g24("M12 3v4M10.5 4.5h3M7 20V11l5-4 5 4v9M4 20h16M10.5 20v-3.5a1.5 1.5 0 0 1 3 0V20"),
  severance: g24("M9 18V6l9-2v11M9 10l9-2M6.5 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM15.5 17.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"),
  lagoon: g24("M3 10c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M3 14c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M3 18c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"),
  cma: g24("M4 5h16v14H4zM7 16l3.5-4.5 2.5 3 1.8-2L17 16zM15.5 9.2h.01"),
  ksl: g24("M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5zM12 6.5v13"),
  tink: g24("M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h1.5a2 2 0 0 1 0 4H16M8 3.5v2M12 3.5v2M4 20.5h13"),
  pbl: g24("M3 20h18M4 20c0-6 1-10 4-10s2 5 4 5 1-10 4.5-10S20 14 20 20M9 20v-2M15 20v-3"),
  thinkbox: g24("M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"),
  elephant: g24("M3 20h4v-4h4v-4h4V8h4V4h2"),
};
