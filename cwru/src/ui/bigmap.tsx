"use client";

// Full-screen campus map (M). North up, drag to pan, wheel / pinch to zoom, click a place to fast travel.
// The sidebar also shows your level and current quest in full (the HUD keeps them quiet).

import { useEffect, useMemo, useRef, useState } from "react";
import type { CampusData, HudState, Zone } from "@/game/contracts";
import { playUi } from "@/game/audio";
import { IClose, IPin, IBolt } from "./icons";
import { Btn, Key, Lbl, cx } from "./kit";
import { xpToNext } from "@/game/life-progress";
import { face } from "@/game/type";
import { campusImage, MAP, ZONE_COLOR } from "./map-draw";
import { drawArrow, drawRide, RIDE_COLOR } from "./minimap";

const KIND_LABEL: Record<Zone["kind"], string> = {
  quad: "Quads",
  building: "Buildings",
  landmark: "Landmarks",
  dorm: "Dorms",
  dining: "Dining",
  park: "Parks",
  street: "Streets",
  sports: "Sports",
};

export function BigMap({ hud, data, onClose, onTravel }: { hud: HudState; data: CampusData | null; onClose: () => void; onTravel: (id: string) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  // View: center in world meters and px per meter.
  const [view, setView] = useState(() => ({ cx: hud.me.x, cz: hud.me.z, s: 0.9 }));
  const [sel, setSel] = useState<Zone | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: number } | null>(null);
  const pinch = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Paint
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(size.w * dpr);
    c.height = Math.round(size.h * dpr);
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = MAP.bg;
    g.fillRect(0, 0, size.w, size.h);
    const toX = (x: number) => (x - view.cx) * view.s + size.w / 2;
    const toY = (z: number) => (z - view.cz) * view.s + size.h / 2;
    if (data) {
      const img = campusImage(data);
      const k = view.s / img.scale;
      g.imageSmoothingQuality = "high";
      g.drawImage(img.canvas, toX(img.minX), toY(img.minZ), img.canvas.width * k, img.canvas.height * k);
    }
    // bike racks / scooter docks under everything else
    const rr = Math.max(7, Math.min(11, 5 + view.s * 3));
    for (const d of hud.dots) if (d.kind === "bike" || d.kind === "scooter") drawRide(g, toX(d.x), toY(d.z), d.kind, rr);
    for (const d of hud.dots) {
      const x = toX(d.x),
        y = toY(d.z);
      if (d.kind === "player") {
        g.fillStyle = "#fff";
        g.strokeStyle = "#2359ef";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, y, 5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.font = `700 13px ${face("ui")}`;
        g.textAlign = "center";
        g.fillStyle = "#003071";
        g.fillText(d.name, x, y - 9);
      } else if (d.kind === "quest") {
        g.fillStyle = "rgba(255,146,57,.25)";
        g.beginPath();
        g.arc(x, y, 16, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#ff9239";
        g.strokeStyle = "#fff";
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          const r = i % 2 ? 4.5 : 9;
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
    drawArrow(g, toX(hud.me.x), toY(hud.me.z), -hud.me.yaw, 11, "#2359ef");
  }, [size, view, data, hud.dots, hud.me]);

  const zones = data?.zones ?? [];
  const groups = useMemo(() => {
    const m = new Map<Zone["kind"], Zone[]>();
    for (const z of zones) m.set(z.kind, [...(m.get(z.kind) ?? []), z]);
    return [...m.entries()];
  }, [zones]);

  const zoomAt = (f: number, px: number, py: number) =>
    setView((v) => {
      const s = Math.max(0.25, Math.min(6, v.s * f));
      const wx = v.cx + (px - size.w / 2) / v.s;
      const wz = v.cz + (py - size.h / 2) / v.s;
      return { s, cx: wx - (px - size.w / 2) / s, cz: wz - (py - size.h / 2) / s };
    });

  const focus = (z: Zone) => {
    playUi("click");
    setSel(z);
    setView((v) => ({ cx: z.x, cz: z.z, s: Math.max(v.s, 1.4) }));
  };

  const travel = (z: Zone) => {
    playUi("open");
    onTravel(z.id);
    onClose();
  };

  // Labels that fit: quads first, then landmarks, then the rest; a label that would cover another is left out.
  const placed: typeof zones = [];
  {
    const em = typeof window === "undefined" ? 14 : parseFloat(getComputedStyle(document.documentElement).fontSize);
    const boxes: [number, number, number][] = [];
    const rank = (z: (typeof zones)[number]) => (z.id === sel?.id ? 0 : z.kind === "quad" ? 1 : z.kind === "landmark" ? 2 : z.r >= 60 ? 3 : z.id.startsWith("b-") ? 5 : 4);
    for (const z of [...zones].sort((p, q) => rank(p) - rank(q))) {
      const k = rank(z);
      const x = (z.x - view.cx) * view.s + size.w / 2;
      const y = (z.z - view.cz) * view.s + size.h / 2;
      if (x < -100 || y < -40 || x > size.w + 100 || y > size.h + 40) continue;
      if (k === 4 && view.s < 0.7) continue;
      if (k === 5 && view.s < 1.3) continue;
      const half = (z.name.length * 0.23 + 1) * em;
      if (k > 0 && boxes.some(([bx, by, bh]) => Math.abs(bx - x) < bh + half && Math.abs(by - y) < 1.9 * em)) continue;
      boxes.push([x, y, half]);
      placed.push(z);
    }
  }

  return (
    <div className="cwru-fade absolute inset-0 z-40 flex bg-[#e9eef6]">
      <aside className="glass cwru-scroll z-10 hidden w-[19rem] shrink-0 flex-col overflow-y-auto p-[1.5rem] md:flex">
        <Lbl className="text-white/55">Campus map</Lbl>
        <div className="mt-[.6rem] font-display text-[1.5rem] leading-tight ">{hud.zone || "University Circle"}</div>
        <MapProgress hud={hud} />
        <p className="lbl mt-[1.2rem] text-[.76rem] text-white/45">Pick a place to fast travel</p>
        {groups.map(([kind, list]) => (
          <div key={kind} className="mt-[1.1rem]">
            <div className="lbl mb-[.35rem] text-[.76rem] text-sky/70">{KIND_LABEL[kind]}</div>
            {list.map((z) => (
              <button
                key={z.id}
                type="button"
                onMouseEnter={() => playUi("hover")}
                onClick={() => focus(z)}
                className={cx(
                  "flex w-full cursor-pointer items-center gap-[.6rem] border-l-[.2rem] px-[.8rem] py-[.36rem] text-left text-[.86rem] transition",
                  sel?.id === z.id ? "border-sky bg-white/8 font-semibold text-white" : "border-transparent text-white/80 hover:bg-white/7",
                  hud.zone === z.name && sel?.id !== z.id && "text-sky",
                )}
              >
                <span className="h-[.42rem] w-[.42rem] shrink-0 rounded-full" style={{ background: ZONE_COLOR[z.kind] }} />
                <span className="truncate">{z.name}</span>
                {hud.zone === z.name && <span className="lbl ml-auto text-[.76rem] text-sky">You</span>}
              </button>
            ))}
          </div>
        ))}
      </aside>
      <div
        ref={wrap}
        className="relative min-w-0 flex-1 cursor-grab touch-none overflow-hidden active:cursor-grabbing"
        onWheel={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
        }}
        onPointerMove={(e) => {
          const p = pinch.current;
          if (p.size === 2 && p.has(e.pointerId)) {
            const [a, b] = [...p.values()];
            const d0 = Math.hypot(a.x - b.x, a.y - b.y);
            p.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const [a2, b2] = [...p.values()];
            const d1 = Math.hypot(a2.x - b2.x, a2.y - b2.y);
            const r = e.currentTarget.getBoundingClientRect();
            if (d0 > 0) zoomAt(d1 / d0, (a2.x + b2.x) / 2 - r.left, (a2.y + b2.y) / 2 - r.top);
            return;
          }
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          d.x = e.clientX;
          d.y = e.clientY;
          d.moved += Math.abs(dx) + Math.abs(dy);
          setView((v) => ({ ...v, cx: v.cx - dx / v.s, cz: v.cz - dy / v.s }));
        }}
        onPointerUp={(e) => {
          pinch.current.delete(e.pointerId);
          if (drag.current?.id === e.pointerId) drag.current = null;
        }}
        onPointerCancel={(e) => {
          pinch.current.delete(e.pointerId);
          drag.current = null;
        }}
      >
        <canvas ref={cv} className="absolute inset-0 h-full w-full" />
        {/* Zone labels */}
        {placed.map((z) => {
          const x = (z.x - view.cx) * view.s + size.w / 2;
          const y = (z.z - view.cz) * view.s + size.h / 2;
          return (
            <button
              key={z.id}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => focus(z)}
              className={cx(
                "absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-[.35rem] rounded-[.15rem] rounded-tr-[.6rem] px-[.55rem] py-[.2rem] text-[.86rem] font-semibold whitespace-nowrap transition hover:scale-105",
                sel?.id === z.id ? "z-10 bg-force text-white" : "bg-cwru/90 text-white",
              )}
              style={{ left: x, top: y }}
            >
              <span className="h-[.45rem] w-[.45rem] rounded-full" style={{ background: ZONE_COLOR[z.kind] }} />
              {z.name}
            </button>
          );
        })}
        {/* Header (phone + desktop) */}
        <div className="pointer-events-none absolute top-0 right-0 left-0 flex items-start justify-between p-[1rem]">
          <div className="glass-soft lbl pointer-events-auto flex items-center gap-[.5rem] rounded-full px-[1rem] py-[.55rem] text-[.80rem] md:invisible">
            <IPin className="text-[.85rem] text-sky" /> {hud.zone}
          </div>
          <div className="pointer-events-auto flex gap-[.5rem]">
            <MapBtn label="Zoom in" onClick={() => zoomAt(1.4, size.w / 2, size.h / 2)}>
              +
            </MapBtn>
            <MapBtn label="Zoom out" onClick={() => zoomAt(1 / 1.4, size.w / 2, size.h / 2)}>
              −
            </MapBtn>
            <MapBtn label="Center on me" onClick={() => setView((v) => ({ ...v, cx: hud.me.x, cz: hud.me.z }))}>
              <IPin />
            </MapBtn>
            <MapBtn label="Close map" onClick={onClose}>
              <IClose />
            </MapBtn>
          </div>
        </div>
        {/* Legend: where to get a ride */}
        <div className="glass-soft lbl pointer-events-none absolute top-[4rem] left-[1rem] flex flex-col gap-[.4rem] rounded-tr-[1.2rem] px-[.8rem] py-[.6rem] text-[.76rem] text-white/80" data-map-legend>
          <span className="flex items-center gap-[.45rem]">
            <span className="h-[.7rem] w-[.7rem] rounded-full border-2 border-white" style={{ background: RIDE_COLOR.scooter }} /> Scooter dock
          </span>
          <span className="flex items-center gap-[.45rem]">
            <span className="h-[.7rem] w-[.7rem] rounded-full border-2 border-white" style={{ background: RIDE_COLOR.bike }} /> Bike rack
          </span>
          <span className="text-white/50">
            {hud.device === "touch" ? (
              "Skateboard: its button, anywhere"
            ) : (
              <>
                Skateboard: <Key k={hud.device === "gamepad" ? "LB" : "K"} device={hud.device} /> anywhere
              </>
            )}
          </span>
        </div>
        {/* Selected place */}
        {sel && (
          <div className="glass cwru-pop absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 flex w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 items-center gap-[1rem] rounded-[1.2rem] p-[.9rem] pl-[1.3rem]" onPointerDown={(e) => e.stopPropagation()}>
            <div className="min-w-0 flex-1">
              <div className="lbl text-[.76rem] text-sky/80">{KIND_LABEL[sel.kind].replace(/s$/, "")}</div>
              <div className="mt-[.2rem] truncate font-display text-[1.2rem] ">{sel.name}</div>
              <div className="lbl mt-[.2rem] text-[.76rem] text-white/50">{Math.round(Math.hypot(sel.x - hud.me.x, sel.z - hud.me.z))} m away</div>
            </div>
            <Btn variant="primary" onClick={() => travel(sel)}>
              <IBolt /> Fast travel
            </Btn>
          </div>
        )}
        {!sel && (
          <div className="lbl pointer-events-none absolute bottom-[max(1.4rem,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-center gap-[.6rem] text-[.77rem] whitespace-nowrap band px-[1.2rem] py-[.5rem] text-white">
            Tap a place to fast travel{hud.device === "keyboard" && <> · <Key k="M" device={hud.device} /> close</>}
          </div>
        )}
      </div>
    </div>
  );
}

function MapBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        playUi("click");
        onClick();
      }}
      className="glass grid h-[2.4rem] w-[2.4rem] cursor-pointer place-items-center rounded-full font-display text-[1.2rem] leading-none text-white/85 transition hover:bg-white/15 hover:text-white"
    >
      {children}
    </button>
  );
}

function MapProgress({ hud }: { hud: HudState }) {
  const p = hud.progress;
  const need = xpToNext(p.level);
  const pct = Math.max(0, Math.min(1, p.xp / need));
  const q = hud.quest;
  return (
    <div className="mt-[1.1rem] border-t border-white/10 pt-[1rem]">
      <div className="lbl flex justify-between text-[.76rem] text-white/70">
        <span>Level {p.level} · {p.title}</span>
        <span className="text-white/45">{Math.floor(p.xp)}/{need}</span>
      </div>
      <div className="mt-[.5rem] h-[.4rem] overflow-hidden bg-white/12">
        <div className="dawn h-full" style={{ width: `${pct * 100}%` }} />
      </div>
      {q && (
        <div className="mt-[1rem] flex items-start gap-[.55rem]">
          <span className="mt-[.45rem] h-[.36rem] w-[.36rem] shrink-0 rotate-45 bg-orange" />
          <div className="min-w-0">
            <div className="font-display text-[.95rem] leading-snug ">{q.title}</div>
            <div className="mt-[.2rem] text-[.90rem] leading-relaxed text-white/60">{q.detail}</div>
            <div className="lbl mt-[.4rem] flex gap-[.9rem] text-[.76rem] text-white/45">
              <span className="text-sky/85">+{q.xp} XP</span>
              {q.progress && <span>{q.progress.n} / {q.progress.of}</span>}
              {q.dist != null && <span>{Math.round(q.dist)} m</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
