"use client";

// Lab: buildings + landmarks only, on a mock world (or the real campus data when present).
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { CampusData, Collider, World } from "@/game/contracts";
import { createBuildings } from "@/game/buildings";
import { MOCK } from "./mock-data";
import { CAMPUS } from "@/game/data/campus";
import { createWorld } from "@/game/world";

function mockWorld(data: CampusData, scene: THREE.Scene): World & { boxes: Collider[] } {
  const boxes: Collider[] = [];
  const group = new THREE.Group();
  // ground + roads for context
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: "#6f8650", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  const pos: number[] = [];
  const pathY = (k: string) => (k === "major" ? 0.04 : k === "road" ? 0.03 : 0.02);
  const cols: number[] = [];
  for (const p of data.paths) {
    if (p.kind === "rail") continue;
    const c = p.kind === "footway" || p.kind === "steps" ? [0.72, 0.7, 0.66] : [0.25, 0.25, 0.27];
    for (let i = 0; i + 1 < p.pts.length; i++) {
      const a = p.pts[i], b = p.pts[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * p.width * 0.5, nz = (dx / l) * p.width * 0.5, y = pathY(p.kind);
      pos.push(a[0] + nx, y, a[1] + nz, b[0] + nx, y, b[1] + nz, b[0] - nx, y, b[1] - nz, a[0] + nx, y, a[1] + nz, b[0] - nx, y, b[1] - nz, a[0] - nx, y, a[1] - nz);
      for (let k = 0; k < 6; k++) cols.push(...c);
    }
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  pg.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  pg.computeVertexNormals();
  const roads = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  roads.receiveShadow = true;
  group.add(roads);
  for (const a of data.areas) {
    if (a.kind !== "water") continue;
    const sh = new THREE.Shape(a.poly.map((p) => new THREE.Vector2(p[0], -p[1])));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ color: "#3d5f73", roughness: 0.2, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.05;
    group.add(m);
  }
  scene.add(group);
  return {
    data,
    group,
    boxes,
    heightAt: () => 0,
    surfaceAt: () => "grass",
    addColliders: (b) => void boxes.push(...b),
    collide: () => false,
    floorAt: () => 0,
    raycast: () => -1,
    zoneAt: () => null,
    zone: () => undefined,
    update: () => {},
    dispose: () => scene.remove(group),
  };
}

const SPOTS: Record<string, string> = {
  pbl: "Peter B. Lewis",
  severance: "Severance Hall",
  amasa: "Amasa Stone Chapel",
  ksl: "Kelvin Smith Library",
  tink: "Tinkham Veale",
  adelbert: "Adelbert Hall",
  cma: "Museum of Art",
};

export default function Lab() {
  const host = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState("");
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, el.clientWidth / el.clientHeight, 0.5, 5000);
    const hemi = new THREE.HemisphereLight("#cfe0ff", "#6b6152", 0.9);
    const sun = new THREE.DirectionalLight("#fff1dc", 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -260;
    sc.right = sc.top = 260;
    sc.far = 1500;
    sun.shadow.bias = -0.0005;
    scene.add(hemi, sun, sun.target);
    const params = new URLSearchParams(location.search);
    const quality = (params.get("q") as "low" | "medium" | "high" | "ultra") ?? "high";
    // ?mock=1 uses the lab's flat mock world; default is the real campus data + world.
    const useMock = params.get("mock") === "1";
    const DATA = useMock ? MOCK : CAMPUS;
    const boxes: Collider[] = [];
    const world: World & { boxes: Collider[] } = useMock
      ? mockWorld(MOCK, scene)
      : (() => {
          const w = createWorld(scene, CAMPUS, quality);
          const add = w.addColliders.bind(w);
          return Object.assign(w, { boxes, addColliders: (b: Collider[]) => (boxes.push(...b), add(b)) });
        })();
    const t0 = performance.now();
    const bld = createBuildings(scene, world, quality) as ReturnType<typeof createBuildings> & { setSnow(s: number): void };
    const buildMs = performance.now() - t0;
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    camera.position.set(300, 380, 420);
    controls.target.set(0, 0, -150);

    let colMesh: THREE.InstancedMesh | null = null;
    if (params.get("colliders")) {
      colMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#ff2a6d", wireframe: true }), world.boxes.length);
      const m = new THREE.Matrix4();
      world.boxes.forEach((b, i) => {
        m.compose(new THREE.Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2), new THREE.Quaternion(), new THREE.Vector3(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ));
        colMesh!.setMatrixAt(i, m);
      });
      scene.add(colMesh);
    }

    let night = 0;
    const setNight = (n: number) => {
      night = n;
      const day = new THREE.Color("#a9c8e8"), dark = new THREE.Color("#0b1222");
      scene.background = day.clone().lerp(dark, n);
      scene.fog = new THREE.Fog(scene.background as THREE.Color, 400, 1600);
      hemi.intensity = THREE.MathUtils.lerp(0.9, 0.12, n);
      hemi.color.set(n > 0.5 ? "#6077a8" : "#cfe0ff");
      sun.intensity = THREE.MathUtils.lerp(2.6, 0.25, n);
      sun.color.set(n > 0.5 ? "#9fb4ff" : "#fff1dc");
    };
    setNight(Number(params.get("night") ?? 0));
    bld.setSnow(Number(params.get("snow") ?? 0));

    const focusOn = (id: string) => {
      if (id === "overview") {
        camera.position.set(300, 380, 420);
        controls.target.set(0, 0, -150);
        return;
      }
      // largest footprint with this landmark id (same pick as createBuildings)
      const area = (p: [number, number][]) => Math.abs(p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0));
      const b = DATA.buildings.filter((x) => x.landmark === id).sort((p, q) => area(q.poly) - area(p.poly))[0];
      if (!b) return;
      let cx = 0, cz = 0, r = 0;
      for (const p of b.poly) (cx += p[0]), (cz += p[1]);
      cx /= b.poly.length;
      cz /= b.poly.length;
      for (const p of b.poly) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cz));
      const ang = Number(params.get("ang") ?? 0.6);
      const d = r * 2.2 + 25;
      camera.position.set(cx + Math.sin(ang) * d, 12 + r * 0.45, cz + Math.cos(ang) * d);
      controls.target.set(cx, 10, cz);
    };
    const spot = params.get("spot");
    if (spot) focusOn(spot);

    const lab = {
      focus: focusOn,
      setNight,
      setSnow: (s: number) => bld.setSnow(s),
      cam: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
        camera.position.set(x, y, z);
        controls.target.set(tx, ty, tz);
      },
      stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, colliders: world.boxes.length, buildMs }),
    };
    (window as unknown as { __lab: typeof lab }).__lab = lab;

    let raf = 0, last = performance.now(), acc = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now(), dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      controls.update();
      sun.position.set(controls.target.x + 180, 300, controls.target.z + 120);
      sun.target.position.copy(controls.target);
      bld.update(dt, camera.position, night);
      world.update(dt, camera.position);
      renderer.render(scene, camera);
      acc += dt;
      if (acc > 0.5) {
        acc = 0;
        setInfo(`calls ${renderer.info.render.calls}  tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k  colliders ${world.boxes.length}  build ${buildMs.toFixed(0)}ms`);
      }
    };
    loop();
    const onResize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      bld.dispose();
      world.dispose();
      if (colMesh) scene.remove(colMesh);
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);
  return (
    <div className="fixed inset-0">
      <div ref={host} className="absolute inset-0" />
      <div className="absolute left-2 top-2 flex flex-wrap gap-1 text-xs">
        {["overview", ...Object.keys(SPOTS)].map((k) => (
          <button key={k} className="rounded bg-black/60 px-2 py-1 text-white" onClick={() => (window as unknown as { __lab: { focus(s: string): void } }).__lab.focus(k)}>
            {SPOTS[k] ?? "Overview"}
          </button>
        ))}
        <button className="rounded bg-black/60 px-2 py-1 text-white" onClick={() => (window as unknown as { __lab: { setNight(n: number): void } }).__lab.setNight(1)}>Night</button>
        <button className="rounded bg-black/60 px-2 py-1 text-white" onClick={() => (window as unknown as { __lab: { setNight(n: number): void } }).__lab.setNight(0)}>Day</button>
        <span className="rounded bg-black/60 px-2 py-1 font-mono text-white">{info}</span>
      </div>
    </div>
  );
}
