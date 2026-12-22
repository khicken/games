"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { sf } from "../../../maps/sf";
import { buildSf } from "../../../maps/sf-scene";
import { createView } from "../../../game/view";
import type { ViewFrame } from "../../../game/contracts";
import { HATS } from "../../../shared/contracts";
import { move, solidOf } from "../../../shared/physics";

// The map in the real game view, with real birds, sight and labels.
function game(el: HTMLElement, q: URLSearchParams): () => void {
  const canvas = document.createElement("canvas"); canvas.style.cssText = "width:100%;height:100%;display:block"; el.append(canvas);
  const view = createView(canvas, q.get("q") === "low" ? "low" : "high"); view.adaptive = false; view.loadMap(sf, buildSf);
  const x = Number(q.get("x") ?? -2), z = Number(q.get("z") ?? 3), t0 = performance.now();
  const f: ViewFrame = { me: { x, z }, vision: 9, unlimited: false, trouble: q.get("trouble") as ViewFrame["trouble"], bodies: [],
    markers: sf.stations.slice(0, 20).map((s) => ({ id: s.id, x: s.x, z: s.z, kind: "job", near: false })),
    birds: ["You", "Maple", "Otis", "Pip", "Gus"].map((name, i) => ({ slot: i, name, look: { color: i, hat: HATS[i] }, x: x + (i ? Math.sin(i * 1.9) * 2.2 : 0), z: z + (i ? Math.cos(i * 1.9) * 1.6 : 0), yaw: i * 0.9, speed: 0, spirit: false, me: i === 0, mate: false })) };
  let raf = 0, last = t0;
  const loop = () => { raf = requestAnimationFrame(loop); const now = performance.now(); view.render(Math.min(1 / 30, (now - last) / 1000), now / 1000, f); last = now; (window as unknown as Record<string, unknown>).__lab = view.stats; };
  loop();
  return () => { cancelAnimationFrame(raf); view.dispose(); canvas.remove(); };
}

// ?game=1 uses the real game view. ?x=&z= puts the bird there. ?view=all shows the whole map. ?q=low, ?trouble=dim|crisis, ?h=&pitch= move the free camera.
export default function Page() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!, q = new URLSearchParams(location.search);
    if (q.has("game")) return game(el, q);
    const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
    const r = new THREE.WebGLRenderer({ antialias: true });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    r.setSize(innerWidth, innerHeight); r.setPixelRatio(Math.min(2, devicePixelRatio)); el.append(r.domElement);
    const t0 = performance.now();
    const map = buildSf(sf, q.get("q") === "low" ? "low" : "high"), buildMs = performance.now() - t0;
    const scene = new THREE.Scene(), all = q.get("view") === "all";
    scene.background = new THREE.Color(map.sky.background);
    scene.fog = all ? new THREE.Fog(map.sky.fog, 70, 190) : new THREE.Fog(map.sky.fog, 20, 52);
    scene.add(map.root, new THREE.HemisphereLight(map.sky.ambient, "#3a2f3a", map.sky.ambientIntensity));
    const key = new THREE.DirectionalLight(map.sky.key, map.sky.keyIntensity), d = all ? 40 : 17;
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 1, far: 90 });
    scene.add(key, key.target);
    const me = { x: num("x", -2), z: num("z", 3) }, birds: THREE.Mesh[] = [];
    const tints = ["#7d8ba1", "#c8623a", "#ead9b5", "#2a9d8f", "#343a52"];
    const body = new THREE.SphereGeometry(0.36, 16, 12); body.scale(1, 1.25, 1); body.translate(0, 0.45, 0);
    tints.forEach((c, i) => { const m = new THREE.Mesh(body, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })); m.castShadow = true; if (!all) scene.add(m); birds.push(m); m.position.set(me.x + (i ? Math.sin(i * 1.9) * 2.2 : 0), 0, me.z + (i ? Math.cos(i * 1.9) * 1.6 : 0)); });
    const cam = new THREE.PerspectiveCamera(all ? 36 : 40, innerWidth / innerHeight, 0.5, 260);
    const keys = new Set<string>(), kd = (e: KeyboardEvent) => keys.add(e.key.toLowerCase()), ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    addEventListener("keydown", kd); addEventListener("keyup", ku);
    const solid = solidOf(sf), trouble = q.get("trouble") as "dim" | "crisis" | null;
    if (trouble) map.setTrouble(trouble);
    let last = performance.now(), raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now(), dt = Math.min(1 / 30, (now - last) / 1000); last = now;
      const ax = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0), az = (keys.has("s") ? 1 : 0) - (keys.has("w") ? 1 : 0);
      if (ax || az) { const n = (6 * dt) / Math.hypot(ax, az); move(solid, me, ax * n, az * n); birds[0].position.set(me.x, 0, me.z); }
      const pitch = (num("pitch", all ? 58 : 52) * Math.PI) / 180, h = num("h", all ? 92 : 15), cx = all ? num("x", 0) : me.x, cz = all ? num("z", 0) : me.z;
      cam.position.set(cx, Math.sin(pitch) * h, cz + Math.cos(pitch) * h); cam.lookAt(cx, 0.4, cz);
      key.target.position.set(cx, 0, cz); key.position.set(cx - 22, 34, cz + 18);
      map.update(dt, now / 1000, me);
      r.render(scene, cam);
      (window as unknown as Record<string, unknown>).__lab = { calls: r.info.render.calls, tris: r.info.render.triangles, buildMs: Math.round(buildMs), geos: r.info.memory.geometries };
    };
    loop();
    // Leak check: free the map, draw once, and report what the GPU still holds.
    (window as unknown as Record<string, unknown>).__free = () => { cancelAnimationFrame(raf); map.dispose(); r.render(scene, cam); return { geometries: r.info.memory.geometries, textures: r.info.memory.textures }; };
    return () => { cancelAnimationFrame(raf); removeEventListener("keydown", kd); removeEventListener("keyup", ku); map.dispose(); body.dispose(); r.dispose(); r.domElement.remove(); };
  }, []);
  return <div ref={host} style={{ position: "fixed", inset: 0 }} />;
}
