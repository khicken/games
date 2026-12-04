"use client";

// Round minimap, top-left, with a thin XP progress ring around its rim. Rotates with the camera (heading up), smoothed every frame between 10 Hz HUD pushes.

import { useEffect, useRef } from "react";
import type { CampusData, HudState } from "@/game/contracts";
import { campusImage } from "./map-draw";

const RANGE = 110; // meters from center to edge

function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function drawArrow(g: CanvasRenderingContext2D, x: number, y: number, rot: number, s: number, fill: string) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  g.moveTo(0, -s);
  g.lineTo(s * 0.72, s * 0.8);
  g.lineTo(0, s * 0.42);
  g.lineTo(-s * 0.72, s * 0.8);
  g.closePath();
  g.fillStyle = fill;
  g.shadowColor = "rgba(0,0,0,.45)";
  g.shadowBlur = s * 0.6;
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = s * 0.22;
  g.strokeStyle = "#fff";
  g.stroke();
  g.restore();
}

/** Rental scooters are lime (like the docks in the world), bikes CWRU blue. */
export const RIDE_COLOR = { scooter: "#62d82e", bike: "#2359ef" } as const;

/** A bike rack / scooter dock marker: a colored disc with a little white scooter or bike drawn on it. */
export function drawRide(g: CanvasRenderingContext2D, x: number, y: number, kind: "bike" | "scooter", r: number) {
  g.save();
  g.translate(x, y);
  g.fillStyle = RIDE_COLOR[kind];
  g.strokeStyle = "#fff";
  g.lineWidth = r * 0.22;
  g.shadowColor = "rgba(0,0,0,.4)";
  g.shadowBlur = r * 0.5;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.shadowBlur = 0;
  g.stroke();
  // glyph: two wheels and a frame
  const w = r * 0.24, bx = r * 0.46, by = r * 0.3;
  g.lineWidth = r * 0.14;
  g.lineCap = "round";
  g.beginPath();
  g.arc(-bx, by, w, 0, Math.PI * 2);
  g.moveTo(bx + w, by);
  g.arc(bx, by, w, 0, Math.PI * 2);
  if (kind === "scooter") {
    g.moveTo(-bx, by);
    g.lineTo(bx * 0.75, by);
    g.lineTo(bx * 0.55, -r * 0.5);
    g.lineTo(bx * 0.15, -r * 0.5);
  } else {
    g.moveTo(-bx, by);
    g.lineTo(-r * 0.05, -r * 0.2);
    g.lineTo(bx * 0.8, -r * 0.2);
    g.lineTo(bx, by);
    g.moveTo(-r * 0.05, -r * 0.2);
    g.lineTo(0, by);
    g.lineTo(bx * 0.8, -r * 0.2);
  }
  g.stroke();
  g.restore();
}

export function Minimap({ hud, data, onOpen, size = "9rem", xp }: { hud: HudState; data: CampusData | null; onOpen: () => void; size?: string; xp?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const north = useRef<HTMLDivElement>(null);
  const hudRef = useRef(hud);
  hudRef.current = hud;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    const img = data ? campusImage(data) : null;
    const s = { x: hudRef.current.me.x, z: hudRef.current.me.z, cam: hudRef.current.me.camYaw, yaw: hudRef.current.me.yaw };
    let raf = 0;
    let last = performance.now();
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const h = hudRef.current;
      const k = 1 - Math.exp(-dt * 12);
      s.x += (h.me.x - s.x) * k;
      s.z += (h.me.z - s.z) * k;
      s.cam += wrap(h.me.camYaw - s.cam) * k;
      s.yaw += wrap(h.me.yaw - s.yaw) * k;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = c.clientWidth;
      if (c.width !== Math.round(size * dpr)) {
        c.width = c.height = Math.round(size * dpr);
      }
      const W = c.width;
      const R = W / 2;
      const px = R / RANGE; // px per meter
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, W);
      g.save();
      g.beginPath();
      g.arc(R, R, R, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = "#13244f";
      g.fillRect(0, 0, W, W);
      // World, rotated so the camera's forward points up.
      g.translate(R, R);
      g.rotate(s.cam);
      if (img) {
        const k2 = px / img.scale;
        g.imageSmoothingQuality = "high";
        g.drawImage(img.canvas, (img.minX - s.x) * px, (img.minZ - s.z) * px, img.canvas.width * k2, img.canvas.height * k2);
      }
      // Bike racks / scooter docks first (under people and quests), kept upright
      for (const d of h.dots) {
        if (d.kind !== "bike" && d.kind !== "scooter") continue;
        const dx = (d.x - s.x) * px,
          dz = (d.z - s.z) * px;
        if (Math.hypot(dx, dz) > R - 4 * dpr) continue;
        g.save();
        g.translate(dx, dz);
        g.rotate(-s.cam);
        drawRide(g, 0, 0, d.kind, 5.2 * dpr);
        g.restore();
      }
      // Dots
      for (const d of h.dots) {
        if (d.kind === "me" || d.kind === "bike" || d.kind === "scooter") continue;
        let dx = (d.x - s.x) * px,
          dz = (d.z - s.z) * px;
        const dist = Math.hypot(dx, dz);
        const edge = R - 10 * dpr;
        if (d.kind === "quest") {
          const out = dist > edge;
          if (out) {
            dx *= edge / dist;
            dz *= edge / dist;
          }
          // Counter-rotate so the marker stays upright.
          g.save();
          g.translate(dx, dz);
          g.rotate(-s.cam);
          const pulse = 1 + 0.15 * Math.sin(now / 220);
          g.fillStyle = "rgba(255,146,57,.25)";
          g.beginPath();
          g.arc(0, 0, 11 * dpr * pulse, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = "#ff9239";
          g.strokeStyle = "#fff";
          g.lineWidth = 2 * dpr;
          g.beginPath();
          const r = 6 * dpr;
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
            const rr = i % 2 ? r * 0.5 : r;
            g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          g.closePath();
          g.fill();
          g.stroke();
          g.restore();
        } else if (dist < R) {
          g.fillStyle = "#ffffff";
          g.strokeStyle = "#2359ef";
          g.lineWidth = 2 * dpr;
          g.beginPath();
          g.arc(dx, dz, 3.6 * dpr, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
      }
      g.restore();
      // Me, at the center, pointing where the player faces relative to the camera.
      drawArrow(g, R, R, s.cam - s.yaw, 7 * dpr, "#ffffff");
      // Inner vignette ring
      const grad = g.createRadialGradient(R, R, R * 0.75, R, R, R);
      grad.addColorStop(0, "rgba(9,20,58,0)");
      grad.addColorStop(1, "rgba(9,20,58,.35)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(R, R, R, 0, Math.PI * 2);
      g.fill();
      // North marker around the rim.
      if (north.current) {
        const a = s.cam - Math.PI / 2; // screen angle of world north (-z)
        const rr = size / 2 - 1;
        north.current.style.transform = `translate(${(Math.cos(a) * rr).toFixed(1)}px,${(Math.sin(a) * rr).toFixed(1)}px)`;
      }
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [data]);

  const ring = xp == null ? null : Math.max(0, Math.min(1, xp));
  return (
    <button
      type="button"
      aria-label="Open map"
      title="Map (M)"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onOpen}
      className="group relative block cursor-pointer rounded-full transition duration-300 hover:scale-[1.03]"
      style={{ width: size, height: size }}
    >
      <canvas ref={ref} className="h-full w-full rounded-full opacity-90 shadow-[0_.6rem_2rem_rgb(9_20_58/.35)]" />
      {/* Rim + XP ring */}
      <svg className="pointer-events-none absolute -inset-[.32rem] h-[calc(100%+.64rem)] w-[calc(100%+.64rem)] -rotate-90" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46.6" fill="none" stroke="rgb(255 255 255 / .35)" strokeWidth=".7" />
        {ring != null && (
          <circle cx="50" cy="50" r="49" fill="none" stroke="#a6d2e6" strokeWidth="1.1" strokeLinecap="round" pathLength={100} strokeDasharray={`${(ring * 100).toFixed(2)} 100`} style={{ transition: "stroke-dasharray .8s cubic-bezier(.2,.8,.2,1)" }} />
        )}
      </svg>
      <div className="pointer-events-none absolute top-1/2 left-1/2 -mt-[.5rem] -ml-[.5rem]">
        <div ref={north} className="grid h-[1rem] w-[1rem] place-items-center rounded-full bg-navy/80 font-display text-[.55rem] leading-none font-semibold text-white">
          N
        </div>
      </div>
    </button>
  );
}
