"use client";
import { useEffect, useRef, useState } from "react";
import { jobList } from "./hud";
import { Icon, useTouch } from "./kit";
import { Panel } from "./menus";
import type { MapOverlayProps } from "./props";

const INK = "#1b2036";
export function MapOverlay({ map, me, state, badge, pos, onClose, onLeave }: MapOverlayProps) {
  const [sure, setSure] = useState(false);
  const touch = useTouch();
  const cv = useRef<HTMLCanvasElement>(null);
  const dot = useRef<HTMLSpanElement>(null);
  const b = map.bounds;
  const W = b.x1 - b.x0, H = b.z1 - b.z0;
  const trouble = state.trouble;

  useEffect(() => {
    const c = cv.current!;
    const paint = () => {
      const w = c.clientWidth, k = w / W, dpr = Math.min(3, devicePixelRatio || 1);
      if (!w) return;
      c.width = w * dpr; c.height = H * k * dpr;
      const g = c.getContext("2d")!;
      g.scale(dpr, dpr);
      const X = (x: number) => (x - b.x0) * k, Z = (z: number) => (z - b.z0) * k;
      g.fillStyle = "#e3d3ac"; g.fillRect(0, 0, w, H * k);
      for (const z of map.zones) {
        g.fillStyle = z.indoor ? "#fdf6e3" : "#cfdcb9";
        g.fillRect(X(z.x0), Z(z.z0), (z.x1 - z.x0) * k, (z.z1 - z.z0) * k);
      }
      for (const o of map.boxes) {
        g.fillStyle = o.h >= 1.6 ? "#4b5170" : "#a89f8c";
        g.fillRect(X(o.x0), Z(o.z0), Math.max(1.5, (o.x1 - o.x0) * k), Math.max(1.5, (o.z1 - o.z0) * k));
      }
      const mark = (x: number, z: number, r: number, fill: string, text = "") => {
        g.beginPath(); g.arc(X(x), Z(z), r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 2; g.strokeStyle = INK; g.stroke();
        if (text) { g.fillStyle = INK; g.font = `800 ${r * 1.35}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, X(x), Z(z) + 0.5); }
      };
      const r = Math.max(7, Math.min(11, w / 70));
      // Names go on a paper label, away from the walls behind them.
      const spots: { x: number; z: number }[] = [map.bell, ...(me?.jobs.flatMap((j) => (j.done ? [] : map.stations.filter((s) => s.id === j.station))) ?? []), ...(trouble ? map.troubles[trouble.kind].panels : [])];
      const size = Math.max(10, Math.min(14, w / 62));
      g.font = `700 ${size}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      for (const z of map.zones) {
        const zw = (z.x1 - z.x0) * k, lines: string[] = [];
        for (const word of z.name.split(" ")) {
          const last = lines[lines.length - 1];
          if (last && g.measureText(`${last} ${word}`).width < Math.max(zw - 6, 40)) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word);
        }
        const tw = Math.max(...lines.map((l) => g.measureText(l).width)) + 8, th = lines.length * size * 1.1 + 4;
        const cx = Math.max(tw / 2 + 2, Math.min(w - tw / 2 - 2, X((z.x0 + z.x1) / 2))), top = Z(z.z0) + th / 2 + 4, end = Z(z.z1) - th / 2 - 4;
        // Of three spots, take the one that covers the fewest marks and walls.
        const hits = (y: number) => spots.filter((s) => Math.abs(X(s.x) - cx) < tw / 2 + r && Math.abs(Z(s.z) - y) < th / 2 + r).length * 3
          + map.boxes.filter((o) => X(o.x1) > cx - tw / 2 && X(o.x0) < cx + tw / 2 && Z(o.z1) > y - th / 2 && Z(o.z0) < y + th / 2).length;
        const cy = [(top + end) / 2, top, end].reduce((a, y) => (hits(y) < hits(a) ? y : a));
        g.fillStyle = "rgba(253,246,227,.86)"; g.fillRect(cx - tw / 2, cy - th / 2, tw, th);
        g.fillStyle = INK; lines.forEach((l, i) => g.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * size * 1.1));
      }
      if (me?.role === "cuckoo") for (const h of map.hatches) { g.fillStyle = "#8a4b9c"; g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.rect(X(h.x) - 4, Z(h.z) - 4, 8, 8); g.fill(); g.stroke(); }
      mark(map.bell.x, map.bell.z, r * 0.7, "#ffc46b");
      me?.jobs.forEach((j, i) => { const s = map.stations.find((q) => q.id === j.station); if (s && !j.done) mark(s.x, s.z, r, "#7fe3b8", String(i + 1)); });
      if (trouble) for (const p of map.troubles[trouble.kind].panels) if (!trouble.fixed.includes(p.id)) mark(p.x, p.z, r * 1.15, "#ff7d33", "!");
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    return () => ro.disconnect();
  }, [map, me, trouble, W, H, b]);

  useEffect(() => {
    let id = 0;
    const move = () => {
      const p = pos();
      if (dot.current) { dot.current.style.left = `${((p.x - b.x0) / W) * 100}%`; dot.current.style.top = `${((p.z - b.z0) / H) * 100}%`; }
      id = requestAnimationFrame(move);
    };
    move();
    return () => cancelAnimationFrame(id);
  }, [pos, b, W, H]);

  const jobs = me ? jobList(me, map) : [];
  return (
    <Panel title={map.name} badge={badge} cls="sp-map" onClose={onClose}>
      <div className="sp-map-body">
        <div className="sp-sheet" style={{ aspectRatio: `${W} / ${H}`, "--ar": W / H } as React.CSSProperties}><canvas ref={cv} /><span ref={dot} className="sp-here">You</span></div>
        <div className="sp-map-side">
          <p className="sp-legend"><span><i className="bell" />Bell</span>{me?.role === "cuckoo" && <span><i className="hatch" />Hatch (your shortcut)</span>}</p>
          {trouble && <ul className="hot">{map.troubles[trouble.kind].panels.filter((p) => !trouble.fixed.includes(p.id)).map((p) => <li key={p.id}><i>!</i><span>Fix: {p.label}</span></li>)}</ul>}
          <ul>{jobs.map((j, i) => <li key={j.id} className={j.done ? "done" : ""}><i>{j.done ? <Icon n="check" /> : i + 1}</i><span>{j.label}<small>{j.zone}</small></span></li>)}</ul>
          <button type="button" className="sp-leave" onClick={() => (sure ? onLeave() : setSure(true))}>{sure ? `${touch ? "Tap" : "Click"} again to leave` : "Leave game"}</button>
        </div>
      </div>
    </Panel>
  );
}
