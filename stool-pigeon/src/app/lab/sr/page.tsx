"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { sr } from "../../../maps/sr";
import { buildSr } from "../../../maps/sr-scene";
import { createView } from "../../../game/view";
import type { ViewFrame } from "../../../game/contracts";
import { COLORS, HATS } from "../../../shared/contracts";

// The game view by default. ?view=all is an overview without the game post passes.
// ?view=all | ?x=&z= , &trouble=dim|crisis , &q=low , &fog=1 for the real sight radius
export default function Page() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const u = new URLSearchParams(location.search), canvas = ref.current!, q = u.get("q") === "low" ? "low" : "high";
    const x = Number(u.get("x") ?? 0), z = Number(u.get("z") ?? 0), all = u.get("view") === "all";
    const trouble = u.get("trouble") as "dim" | "crisis" | null;
    if (!all) {
      const view = createView(canvas, q);
      view.adaptive = false;
      const t0 = performance.now();
      view.loadMap(sr, buildSr);
      const built = performance.now() - t0;
      const f: ViewFrame = {
        birds: Array.from({ length: 5 }, (_, i) => ({ slot: i, name: COLORS[(i * 3) % 10].name, look: { color: (i * 3) % 10, hat: HATS[i * 2] }, x: x + (i ? sr.spawns[i].x * 0.8 : 0), z: z + (i ? sr.spawns[i].z * 0.6 : 0), yaw: i, speed: 0, spirit: false, me: i === 0, mate: false })),
        bodies: [], me: { x, z }, vision: 9, unlimited: !u.get("fog"), trouble,
        markers: u.get("marks") ? [...sr.stations.map((s) => ({ id: s.id, x: s.x, z: s.z, kind: "job" as const, near: false })), ...sr.hatches.map((s) => ({ id: s.id, x: s.x, z: s.z, kind: "hatch" as const, near: false }))] : [],
      };
      let raf = 0, last = performance.now();
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        view.render(Math.min(1 / 30, (now - last) / 1000), now / 1000, f);
        last = now;
        (window as unknown as { __sr: unknown }).__sr = { ...view.stats, built };
      };
      raf = requestAnimationFrame(loop);
      const size = () => view.resize();
      addEventListener("resize", size);
      return () => { cancelAnimationFrame(raf); removeEventListener("resize", size); view.dispose(); };
    }
    const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.setPixelRatio(Math.min(2, devicePixelRatio));
    const scene = new THREE.Scene(), t0 = performance.now(), map = buildSr(sr, q);
    const built = performance.now() - t0;
    scene.add(map.root);
    scene.background = new THREE.Color(map.sky.background);
        scene.fog = new THREE.Fog(map.sky.fog, 90, 190);
    const key = new THREE.DirectionalLight(map.sky.key, map.sky.keyIntensity), e = 40;
    key.castShadow = true;
    key.shadow.mapSize.set(4096, 4096);
    Object.assign(key.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 140 });
    key.shadow.normalBias = 0.04;
        key.position.copy(key.target.position).add(new THREE.Vector3(-34, 34, 20));
    scene.add(key, key.target, new THREE.HemisphereLight(map.sky.ambient, "#b08a5a", map.sky.ambientIntensity));
    const cam = new THREE.PerspectiveCamera(42, 1, 0.5, 400);
    cam.position.set(0, 47, 44);
    cam.lookAt(0, 0, 0);
    // Stand-in birds, only to check that they read against the floor.
    for (let i = 0; i < 10; i++) {
      const c = COLORS[(i * 3) % 10], b = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.3, 6, 14), new THREE.MeshStandardMaterial({ color: c.body }));
      b.castShadow = true;
      const s = sr.spawns[i];
      b.position.set(s.x * 0.8, 0.46, s.z * 0.6);
      scene.add(b);
    }
    map.setTrouble(trouble);
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const w = innerWidth, h = innerHeight, me = { x, z };
      if (canvas.width !== w * gl.getPixelRatio()) { gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
      map.update(Math.min(1 / 30, (now - last) / 1000), now / 1000, me);
      last = now;
      gl.render(scene, cam);
      (window as unknown as { __sr: unknown }).__sr = { calls: gl.info.render.calls, tris: gl.info.render.triangles, built, geo: gl.info.memory.geometries, tex: gl.info.memory.textures };
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); map.dispose(); (window as unknown as { __left: unknown }).__left = { ...gl.info.memory }; gl.dispose(); };
  }, []);
  return <canvas ref={ref} style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh" }} />;
}
