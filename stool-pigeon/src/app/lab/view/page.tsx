"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { COLORS, HATS, type Box, type Look, type MapDef } from "../../../shared/contracts";
import { blocked, move, sees, solidOf } from "../../../shared/physics";
import type { Bird, BuildScene, CreateBird, CreateFeathers, Quality, ViewFrame } from "../../../game/contracts";
import { createInput } from "../../../game/input";
import type { createView } from "../../../game/view";
import { createViewWith } from "../../../game/view-core";

// ?real (real birds)  ?q=low  ?cuckoo  ?x=..&z=..  ?open  ?dim  ?still
const W = 0.3;
const wall = (x0: number, z0: number, x1: number, z1: number, h = 2.6): Box => ({ x0, z0, x1, z1, h });
function rooms(): Box[] {
  const b: Box[] = [];
  // Two rows of rooms with a 4 m street between them. Each room has doors of 2.2 m.
  for (const [z0, z1, door] of [[-14, -4, 1], [4, 14, 0]] as const)
    for (let i = 0; i < 4; i++) {
      const x0 = -24 + i * 12, x1 = x0 + 12, mid = x0 + 6;
      for (const [z, open] of [[z0, door === 0], [z1 - W, door === 1]] as const) {
        const gap = open || i % 2 === 0;
        if (gap) b.push(wall(x0, z, mid - 1.1, z + W), wall(mid + 1.1, z, x1, z + W));
        else b.push(wall(x0, z, x1, z + W));
      }
      b.push(wall(x0, z0, x0 + W, z0 + 4), wall(x0, z0 + 6.4, x0 + W, z1));
      if (i === 3) b.push(wall(x1 - W, z0, x1, z1));
      b.push(wall(x0 + 2, z0 + 2, x0 + 3.6, z0 + 3, 0.8)); // a low table: it does not block sight
      if (i % 2) b.push(wall(x0 + 7, z0 + 5, x0 + 7.8, z0 + 5.8)); // a pillar
    }
  b.push(wall(-3, -20, 3, -17, 7), wall(14, -21, 18, -17, 9));
  return b;
}
const MAP: MapDef = {
  id: "sf", name: "Test", tagline: "", bounds: { x0: -32, z0: -23, x1: 32, z1: 23 }, zones: [], boxes: rooms(),
  spawns: [], bell: { x: 0, z: 0 }, stations: [], hatches: [],
  troubles: { dim: { name: "", alert: "", panels: [] }, crisis: { name: "", alert: "", panels: [] } },
};
const buildScene: BuildScene = (map) => {
  const root = new THREE.Group();
  const paint = (g: THREE.BufferGeometry, c: string) => {
    const k = new THREE.Color(c), n = g.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) k.toArray(a, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return g;
  };
  const parts: THREE.BufferGeometry[] = [paint(new THREE.BoxGeometry(70, 0.2, 52).translate(0, -0.11, 0), "#6f7568")];
  const floors = ["#a9764c", "#7f9a8a", "#b99a5e", "#8d6f8e"];
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
    parts.push(paint(new THREE.BoxGeometry(12, 0.06, 10).translate(-18 + i * 12, 0, r ? 9 : -9), floors[(i + r) % 4]));
    for (let k = 0; k < 6; k++) parts.push(paint(new THREE.BoxGeometry(0.05, 0.07, 10).translate(-23 + i * 12 + k * 2, 0.005, r ? 9 : -9), "#5d4636"));
  }
  for (const b of map.boxes) {
    const h = b.h === 2.6 ? 1.2 : b.h;
    parts.push(paint(new THREE.BoxGeometry(b.x1 - b.x0, h, b.z1 - b.z0).translate((b.x0 + b.x1) / 2, h / 2, (b.z0 + b.z1) / 2), h < 1 ? "#c8623a" : h > 5 ? "#b5654a" : "#e6d3b0"));
  }
  const geo = mergeGeometries(parts)!;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  return {
    root,
    sky: { background: "#2b3350", fog: "#3a4060", key: "#ffd2a0", keyIntensity: 3.2, ambient: "#a9b8e8", ambientIntensity: 1.1 },
    setTrouble() {}, update() {}, dispose() { geo.dispose(); mat.dispose(); },
  };
};

// Stand-ins, so this page runs without the bird module.
const body = new THREE.SphereGeometry(0.36, 20, 14), head = new THREE.SphereGeometry(0.21, 16, 12), beak = new THREE.ConeGeometry(0.07, 0.2, 8).rotateX(Math.PI / 2);
const beakMat = new THREE.MeshStandardMaterial({ color: "#e8a33a" });
const fakeBird: CreateBird = (look: Look): Bird => {
  const root = new THREE.Group(), inner = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: COLORS[look.color].body, roughness: 0.8 });
  const parts = [new THREE.Mesh(body, m), new THREE.Mesh(head, m), new THREE.Mesh(beak, beakMat)];
  parts[0].position.y = 0.38; parts[1].position.set(0, 0.76, 0.12); parts[2].position.set(0, 0.74, 0.36);
  for (const p of parts) { p.castShadow = p.receiveShadow = true; inner.add(p); }
  root.add(inner);
  return {
    root, setLook(l) { m.color.set(COLORS[l.color].body); }, setSpirit(on) { m.transparent = on; m.opacity = on ? 0.4 : 1; m.needsUpdate = true; },
    update(_dt, t, v) { inner.rotation.z = Math.sin(t * 14) * 0.12 * Math.min(1, v / 3); }, play() {}, dispose() { m.dispose(); },
  };
};
const fakeFeathers: CreateFeathers = (look) => {
  const root = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: COLORS[look.color].body });
  for (let i = 0; i < 9; i++) {
    const f = new THREE.Mesh(body, m);
    f.scale.set(0.5, 0.12, 0.2); f.position.set(Math.cos(i * 2.4) * 0.05 * i, 0.08 + (9 - i) * 0.02, Math.sin(i * 2.4) * 0.05 * i); f.rotation.y = i;
    root.add(f);
  }
  return { root, update() {}, dispose() { m.dispose(); } };
};

function start(canvas: HTMLCanvasElement, out: HTMLElement, q: URLSearchParams, make: typeof createView): () => void {
  const quality = (q.get("q") ?? "high") as Quality;
  const view = make(canvas, quality);
  view.adaptive = q.has("adapt");
  view.loadMap(MAP, buildScene);
  const input = createInput(canvas);
  const solid = solidOf(MAP);
  const me = { x: Number(q.get("x") ?? 0), z: Number(q.get("z") ?? 0) };
  const f: ViewFrame = {
    birds: [], me, vision: q.has("cuckoo") ? 12 : 9, unlimited: q.has("open"), trouble: null,
    bodies: [{ slot: 9, look: { color: 6, hat: "none" }, x: 4, z: -8 }, { slot: 8, look: { color: 3, hat: "none" }, x: -4.5, z: 1 }],
    markers: [
      { id: "a", x: -9, z: -9, kind: "job", near: false }, { id: "b", x: 5, z: 8, kind: "job", near: false }, { id: "c", x: 19, z: 9, kind: "job", near: false },
      { id: "d", x: 0, z: 0, kind: "bell", near: false }, { id: "e", x: 8, z: -8, kind: "hatch", near: false }, { id: "f", x: -28, z: -10, kind: "fix", near: false },
    ],
  };
  const names = ["You", "Maple", "Biscuit", "Otis", "Juniper", "Waffles", "Pip", "Clementine", "Gus"];
  const dirs = names.map((_, i) => i * 1.7);
  for (let i = 0; i < 9; i++)
    f.birds.push({ slot: i, name: names[i], look: { color: i, hat: HATS[i] }, x: i ? -21 + (i - 1) * 6 : me.x, z: i ? (i % 2 ? 0 : i % 4 ? -9 : 8) : me.z, yaw: 0, speed: 0, spirit: false, me: i === 0, mate: i === 5 });
  const stick = { x: 0, z: 0 }, p = { x: 0, z: 0 };
  const cpu = new Float32Array(600);
  let cn = 0, raf = 0, last = performance.now(), t = 0, drive: { x: number; z: number } | null = null;

  // GPU time, from this page only.
  const gl = canvas.getContext("webgl2")!;
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const gpu: number[] = [], wait: WebGLQuery[] = [];
  let time = false;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now; t += dt;
    input.read(stick);
    if (drive) { stick.x = drive.x; stick.z = drive.z; }
    const ox = me.x, oz = me.z;
    move(solid, me, stick.x * 5.2 * dt, stick.z * 5.2 * dt);
    const b0 = f.birds[0];
    b0.x = me.x; b0.z = me.z; b0.speed = dt ? Math.hypot(me.x - ox, me.z - oz) / dt : 0;
    if (b0.speed > 0.3) b0.yaw = Math.atan2(me.x - ox, me.z - oz);
    if (!q.has("still"))
      for (let i = 1; i < 9; i++) {
        const b = f.birds[i];
        p.x = b.x; p.z = b.z;
        move(solid, p, Math.sin(dirs[i]) * 3 * dt, Math.cos(dirs[i]) * 3 * dt);
        b.speed = dt ? Math.hypot(p.x - b.x, p.z - b.z) / dt : 0;
        if (b.speed < 2) dirs[i] += 1.9 + i * 0.1;
        b.x = p.x; b.z = p.z; b.yaw = dirs[i];
      }
    for (const m of f.markers) m.near = Math.hypot(m.x - me.x, m.z - me.z) < 1.8;
    const query = time && ext && wait.length < 8 ? gl.createQuery() : null;
    if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    const a = performance.now();
    view.render(dt, t, f);
    cpu[cn++ % 600] = performance.now() - a;
    if (query) { gl.endQuery(ext.TIME_ELAPSED_EXT); wait.push(query); }
    while (wait.length && gl.getQueryParameter(wait[0], gl.QUERY_RESULT_AVAILABLE)) {
      const k = wait.shift()!;
      gpu.push(gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(k);
    }
    if (cn % 30 === 0) { const s = view.stats; out.textContent = `${s.fps.toFixed(0)} fps  level ${s.level}  ratio ${s.ratio.toFixed(2)}  sight ${s.sightPoints}  calls ${s.calls}`; }
  };
  raf = requestAnimationFrame(loop);
  const sum = (v: number[]) => { const s = [...v].sort((x, y) => x - y); return { n: s.length, avg: s.reduce((x, y) => x + y, 0) / s.length, p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1] }; };
  const log: string[] = [];
  input.on((a) => { log.push(a); if (a === "bag") { view.puff(me.x, me.z, "feathers"); view.shake(0.5); } if (a === "mimic") view.puff(me.x, me.z, "poof"); if (a === "trouble") view.puff(me.x, me.z, "sparkle"); });
  (window as unknown as Record<string, unknown>).lab = {
    view, me, f, log, stick, MAP, input, gl, sees: (x: number, z: number) => sees(solid, me, { x, z }), blocked: (x: number, z: number) => blocked(solid, x, z),
    drive(x: number, z: number) { drive = { x, z }; }, stop() { drive = null; },
    async measure(ms = 4000) { cn = 0; gpu.length = 0; time = true; await new Promise((r) => setTimeout(r, ms)); time = false; return { cpu: sum([...cpu.subarray(0, Math.min(600, cn))]), gpu: ext ? sum(gpu) : null, ...view.stats }; },
  };
  return () => { cancelAnimationFrame(raf); input.dispose(); view.dispose(); };
}

export default function Lab() {
  const ref = useRef<HTMLCanvasElement>(null), out = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const q = new URLSearchParams(location.search);
    if (!q.has("real")) return start(canvas, out.current!, q, (c, k) => createViewWith(c, k, fakeBird, fakeFeathers));
    let stop: (() => void) | null = null, gone = false;
    void import("../../../game/view").then((m) => { if (!gone) stop = start(canvas, out.current!, q, m.createView); });
    return () => { gone = true; stop?.(); };
  }, []);
  return (
    <div style={{ position: "fixed", inset: 0, background: "#1c2033" }}>
      <canvas ref={ref} style={{ width: "100%", height: "100%", display: "block" }} />
      <pre ref={out} style={{ position: "absolute", left: 8, bottom: 8, color: "#fff9", font: "11px monospace", margin: 0, pointerEvents: "none" }} />
    </div>
  );
}
