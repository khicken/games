"use client";

// Lab: campus data + world + render. Orbit/fly over University Circle with time-of-day and weather controls.
// Buildings here are plain grey extrusions (lab only); the real ones come from buildings.ts.

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Quality, Weather } from "@/game/contracts";
import { CAMPUS } from "@/game/data/campus";
import { createRender } from "@/game/render";
import { createWorld } from "@/game/world";

const VIEWS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  quad: { pos: [-60, 22, 70], target: [-10, 0, -30] },
  lagoon: { pos: [-170, 30, -150], target: [-250, 0, -260] },
  euclid: { pos: [-70, 9, -262], target: [60, 2, -300] },
  overview: { pos: [420, 520, 520], target: [-40, 0, -300] },
  srv: { pos: [520, 80, 200], target: [620, 30, 380] },
  nrv: { pos: [260, 60, -920], target: [160, 5, -1060] },
};

function labBuildings(world: ReturnType<typeof createWorld>) {
  const geos: THREE.BufferGeometry[] = [];
  for (const b of CAMPUS.buildings) {
    try {
      const shape = new THREE.Shape(b.poly.map(([x, z]) => new THREE.Vector2(x, -z)));
      if (b.holes) for (const h of b.holes) shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
      let base = Infinity;
      for (const [x, z] of b.poly) base = Math.min(base, world.heightAt(x, z));
      const h0 = b.minHeight ?? 0;
      const g = new THREE.ExtrudeGeometry(shape, { depth: b.height - h0 + (b.roofHeight ?? 0) * 0.5, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      g.translate(0, base + h0 - (b.minHeight ? 0 : 1), 0);
      g.deleteAttribute("uv");
      geos.push(g.index ? g.toNonIndexed() : g);
    } catch {
      /* bad ring */
    }
  }
  const merged = mergeGeometries(geos, false)!;
  for (const g of geos) g.dispose();
  merged.computeVertexNormals();
  const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: 0xa49c92, roughness: 0.85 }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

export default function WorldLab() {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setTime(h: number): void; setWeather(w: Weather): void; view(k: string): void; setQuality(q: Quality): void } | null>(null);
  const [hours, setHours] = useState(15.5);
  const [weather, setWeather] = useState<Weather>("clear");
  const [info, setInfo] = useState("");

  useEffect(() => {
    const el = host.current!;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    el.appendChild(canvas);
    const quality = (new URLSearchParams(location.search).get("q") as Quality) || "high";
    const render = createRender(canvas, quality);
    const t0 = performance.now();
    const world = createWorld(render.scene, CAMPUS, quality);
    const bmesh = labBuildings(world);
    render.scene.add(bmesh);
    const buildMs = performance.now() - t0;
    world.addColliders([]);

    const controls = new OrbitControls(render.camera, canvas);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.listenToKeyEvents(window);
    const view = (k: string) => {
      const v = VIEWS[k];
      if (!v) return;
      const ty = world.heightAt(v.target[0], v.target[2]);
      controls.target.set(v.target[0], ty + v.target[1], v.target[2]);
      render.camera.position.set(v.pos[0], world.heightAt(v.pos[0], v.pos[2]) + v.pos[1], v.pos[2]);
      controls.update();
    };
    view(new URLSearchParams(location.search).get("view") || "quad");

    const resize = () => render.resize(el.clientWidth, el.clientHeight);
    resize();
    window.addEventListener("resize", resize);

    let raf = 0, last = performance.now(), frames = 0, fpsT = 0, fps = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      controls.update();
      render.update(dt, controls.target);
      world.update(dt, controls.target);
      render.render();
      frames++;
      fpsT += dt;
      if (fpsT > 0.5) {
        fps = frames / fpsT;
        frames = 0;
        fpsT = 0;
        const t = controls.target;
        const z = world.zoneAt(t.x, t.z);
        const ri = render.renderer.info.render;
        setInfo(`${fps.toFixed(0)} fps · ${ri.calls} calls · ${(ri.triangles / 1000).toFixed(0)}k tris · ${z?.name ?? "—"} · ${world.surfaceAt(t.x, t.z)} · (${t.x.toFixed(0)}, ${t.z.toFixed(0)}) h=${world.heightAt(t.x, t.z).toFixed(1)} · build ${buildMs.toFixed(0)} ms`);
      }
    };
    loop();

    api.current = {
      setTime: (h) => render.setTime(h),
      setWeather: (w) => render.setWeather(w),
      view,
      setQuality: (q) => render.setQuality(q),
    };
    const dev = window as unknown as Record<string, unknown>;
    dev.__world = { world, render, controls, view, CAMPUS, setCam: (p: number[], t: number[]) => { render.camera.position.set(p[0], p[1], p[2]); controls.target.set(t[0], t[1], t[2]); controls.update(); } };

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      controls.dispose();
      world.dispose();
      bmesh.geometry.dispose();
      (bmesh.material as THREE.Material).dispose();
      render.dispose();
      canvas.remove();
      delete dev.__world;
    };
  }, []);

  useEffect(() => api.current?.setTime(hours), [hours]);
  useEffect(() => api.current?.setWeather(weather), [weather]);

  const hh = Math.floor(hours), mm = Math.round((hours - hh) * 60);
  return (
    <div className="fixed inset-0 bg-black text-white">
      <div ref={host} className="absolute inset-0" />
      <div className="absolute left-3 top-3 flex max-w-[95vw] flex-wrap items-center gap-2 rounded-lg bg-black/55 px-3 py-2 text-xs backdrop-blur">
        <label className="flex items-center gap-2">
          Time {String(hh).padStart(2, "0")}:{String(mm).padStart(2, "0")}
          <input type="range" min={0} max={24} step={0.05} value={hours} onChange={(e) => setHours(+e.target.value)} className="w-48" />
        </label>
        {(["clear", "cloudy", "snow", "rain"] as Weather[]).map((w) => (
          <button key={w} onClick={() => setWeather(w)} className={`rounded px-2 py-1 ${weather === w ? "bg-white text-black" : "bg-white/15"}`}>
            {w}
          </button>
        ))}
        {Object.keys(VIEWS).map((k) => (
          <button key={k} onClick={() => api.current?.view(k)} className="rounded bg-white/15 px-2 py-1">
            {k}
          </button>
        ))}
      </div>
      <div id="lab-info" className="absolute bottom-3 left-3 rounded bg-black/55 px-2 py-1 font-mono text-[11px]">
        {info}
      </div>
    </div>
  );
}
