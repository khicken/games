"use client";

// Full-screen campus map (M). North up, drag to pan, wheel / pinch to zoom, click a place to fast travel.

import { useEffect, useMemo, useRef, useState } from "react";
import type { CampusData, HudState, Zone } from "@/game/contracts";
import { playUi } from "@/game/audio";
import { IClose, IPin, IBolt } from "./icons";
import { Btn, Key, cx } from "./kit";
import { campusImage, ZONE_COLOR } from "./map-draw";
import { drawArrow } from "./minimap";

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
    g.fillStyle = "#081236";
    g.fillRect(0, 0, size.w, size.h);
    const toX = (x: number) => (x - view.cx) * view.s + size.w / 2;
    const toY = (z: number) => (z - view.cz) * view.s + size.h / 2;
    if (data) {
      const img = campusImage(data);
      const k = view.s / img.scale;
      g.imageSmoothingQuality = "high";
      g.drawImage(img.canvas, toX(img.minX), toY(img.minZ), img.canvas.width * k, img.canvas.height * k);
    }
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
        g.font = `700 11px "Open Sans", Arial`;
        g.textAlign = "center";
        g.fillStyle = "rgba(255,255,255,.85)";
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

  return (
    <div className="cwru-fade absolute inset-0 z-40 flex bg-navy/80 backdrop-blur-[6px]">
      <aside className="cwru-scroll hidden w-[19rem] shrink-0 flex-col overflow-y-auto border-r border-line bg-navy/70 p-[1.2rem] md:flex">
        <h2 className="font-display text-[1.9rem] leading-none font-black">Campus map</h2>
        <p className="mt-[.4rem] text-[.85rem] text-white/60">Pick a place to fast travel.</p>
        {groups.map(([kind, list]) => (
          <div key={kind} className="mt-[1.1rem]">
            <div className="mb-[.35rem] text-[.7rem] font-bold tracking-[.14em] text-sky/70 uppercase">{KIND_LABEL[kind]}</div>
            {list.map((z) => (
              <button
                key={z.id}
                type="button"
                onMouseEnter={() => playUi("hover")}
                onClick={() => focus(z)}
                className={cx(
                  "flex w-full cursor-pointer items-center gap-[.6rem] rounded-[.6rem] px-[.6rem] py-[.42rem] text-left text-[.9rem] font-semibold transition",
                  sel?.id === z.id ? "bg-force text-white" : "text-white/85 hover:bg-white/10",
                  hud.zone === z.name && sel?.id !== z.id && "text-sky",
                )}
              >
                <span className="h-[.55rem] w-[.55rem] shrink-0 rounded-full" style={{ background: ZONE_COLOR[z.kind] }} />
                <span className="truncate">{z.name}</span>
                {hud.zone === z.name && <span className="ml-auto text-[.7rem] font-bold text-sky">You</span>}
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
        {zones.map((z) => {
          const x = (z.x - view.cx) * view.s + size.w / 2;
          const y = (z.z - view.cz) * view.s + size.h / 2;
          if (x < -100 || y < -40 || x > size.w + 100 || y > size.h + 40) return null;
          const major = z.kind === "quad" || z.kind === "landmark" || z.r >= 60;
          if (!major && view.s < 0.7) return null;
          return (
            <button
              key={z.id}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => focus(z)}
              className={cx(
                "absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-[.35rem] rounded-full px-[.55rem] py-[.22rem] text-[.74rem] font-bold whitespace-nowrap shadow-[0_.2rem_.8rem_rgb(0_0_0/.35)] transition hover:scale-105",
                sel?.id === z.id ? "z-10 bg-force text-white" : "bg-navy/85 text-white",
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
          <div className="pointer-events-auto flex items-center gap-[.5rem] rounded-full bg-navy/85 px-[.9rem] py-[.45rem] text-[.85rem] font-semibold">
            <IPin className="text-sky" /> {hud.zone}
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
        {/* Selected place */}
        {sel && (
          <div className="cwru-pop absolute bottom-[1rem] left-1/2 flex w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 items-center gap-[1rem] rounded-[1rem] border border-line bg-navy/95 p-[.8rem] pl-[1.1rem] shadow-2xl" onPointerDown={(e) => e.stopPropagation()}>
            <div className="min-w-0 flex-1">
              <div className="text-[.7rem] font-bold tracking-[.14em] text-sky/80 uppercase">{KIND_LABEL[sel.kind].replace(/s$/, "")}</div>
              <div className="truncate font-display text-[1.25rem] font-black">{sel.name}</div>
              <div className="text-[.8rem] text-white/60">{Math.round(Math.hypot(sel.x - hud.me.x, sel.z - hud.me.z))} m away</div>
            </div>
            <Btn variant="primary" onClick={() => travel(sel)}>
              <IBolt /> Fast travel
            </Btn>
          </div>
        )}
        {!sel && (
          <div className="pointer-events-none absolute bottom-[1rem] left-1/2 flex -translate-x-1/2 items-center gap-[.5rem] rounded-full bg-navy/80 px-[1rem] py-[.45rem] text-[.8rem] font-semibold text-white/80">
            Tap a place to fast travel · <Key k="M" device={hud.device} /> close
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
      className="grid h-[2.4rem] w-[2.4rem] cursor-pointer place-items-center rounded-full bg-navy/85 font-display text-[1.3rem] leading-none font-bold text-white shadow-lg hover:bg-force"
    >
      {children}
    </button>
  );
}
