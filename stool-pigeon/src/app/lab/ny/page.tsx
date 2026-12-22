"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { COLORS, HATS } from "../../../shared/contracts";
import { ny } from "../../../maps/ny";
import { buildNy } from "../../../maps/ny-scene";
import { createView } from "../../../game/view";

// ?x=&z= game camera on a point, ?view=all overview, ?q=low, ?trouble=dim|crisis, ?boxes=1 collision boxes, ?real=1 the view of the game
export default function Lab() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [info, setInfo] = useState("");
  useEffect(() => {
    const u = new URLSearchParams(location.search), high = u.get("q") !== "low";
    const trouble = (u.get("trouble") as "dim" | "crisis" | null) ?? null;
    if (u.get("real")) {
      const v = createView(ref.current!, high ? "high" : "low"), me = { x: Number(u.get("x") ?? 0), z: Number(u.get("z") ?? 0) };
      v.adaptive = false; v.loadMap(ny, buildNy);
      const flock = [[0, 0], [-1.6, 0.7], [1.7, -0.6]].map(([x, z], i) => ({ slot: i, name: ["Kaz", "Mo", "Pip"][i], look: { color: (i * 3 + 2) % 10, hat: HATS[i + 1] }, x: me.x + x, z: me.z + z, yaw: i - 0.6, speed: 0, me: i === 0, mate: false, spirit: false }));
      let id = 0, was = performance.now(), k = 0;
      const go = (now: number) => { id = requestAnimationFrame(go); v.render((now - was) / 1000, now / 1000, { birds: flock, bodies: [], markers: [], me, vision: trouble === "dim" ? 4.5 : 9, unlimited: !!u.get("open"), trouble }); was = now; if (k++ % 30 === 0) setInfo(`${v.stats.calls} calls  ${Math.round(v.stats.triangles / 1000)}k tris  ${Math.round(v.fps)} fps`); };
      id = requestAnimationFrame(go);
      return () => { cancelAnimationFrame(id); v.dispose(); };
    }
    const r = new THREE.WebGLRenderer({ canvas: ref.current!, antialias: true });
    r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.info.autoReset = false;
    const scene = new THREE.Scene(), s = buildNy(ny, high ? "high" : "low");
    scene.add(s.root); scene.background = new THREE.Color(s.sky.background);
    const all = u.get("view") === "all", x = Number(u.get("x") ?? ny.bell.x), z = Number(u.get("z") ?? ny.bell.z + 2.6);
    const cam = new THREE.PerspectiveCamera(all ? 38 : 40, innerWidth / innerHeight, 0.5, 200);
    if (all) { cam.position.set(0, 62, 47); cam.lookAt(0, 0, 1.5); } else { cam.position.set(x, 13.8, z + 10.5); cam.lookAt(x, 0.4, z); }
    const key = new THREE.DirectionalLight(s.sky.key, s.sky.keyIntensity), at = all ? { x: 0, z: 0, r: 40 } : { x, z, r: 15 };
    key.position.set(at.x - 14, 26, at.z + 12); key.target.position.set(at.x, 0, at.z); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -at.r, right: at.r, top: at.r, bottom: -at.r, near: 1, far: 90 });
    scene.add(key, key.target, new THREE.HemisphereLight(s.sky.ambient, "#4a4050", s.sky.ambientIntensity));
    const birds = new THREE.Group();
    const spots = all ? ny.spawns : [{ x, z }, { x: x - 1.6, z: z + 0.7 }, { x: x + 1.7, z: z - 0.6 }];
    spots.forEach((p, i) => {
      const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: COLORS[(i * 3 + 2) % 10].body, roughness: 0.8 });
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), m), h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), m);
      b.position.y = 0.36; h.position.set(0, 0.72, 0.1); b.castShadow = h.castShadow = true; g.add(b, h); g.position.set(p.x, 0, p.z); birds.add(g);
    });
    scene.add(birds);
    if (u.get("boxes")) for (const b of ny.boxes) { const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, 1.3, b.z1 - b.z0), new THREE.MeshBasicMaterial({ color: b.h >= 1.6 ? 0xff3030 : 0x30ff60, wireframe: true })); m.position.set((b.x0 + b.x1) / 2, 0.65, (b.z0 + b.z1) / 2); scene.add(m); }
    s.setTrouble(trouble);
    let raf = 0, last = performance.now(), n = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(1 / 30, (now - last) / 1000); last = now;
      s.update(dt, now / 1000, { x, z }); r.info.reset(); r.render(scene, cam);
      if (n++ % 30 === 0) setInfo(`${r.info.render.calls} calls  ${Math.round(r.info.render.triangles / 1000)}k tris  ${r.info.programs?.length} programs`);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); s.dispose(); r.dispose(); };
  }, []);
  return <><canvas ref={ref} style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh" }} /><div id="info" style={{ position: "fixed", left: 8, top: 8, color: "#fff", font: "12px monospace", background: "#0008", padding: "2px 6px" }}>{info}</div></>;
}
