"use client";
// Lab for the birds. ?only=hero|colors|hats|walk|actions|spirit|feathers|crate|game|portraits  &at=<s> freezes the time  &color= &hat= &a=<action> &gray=1
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createBird } from "../../../game/bird";
import { createCrate } from "../../../game/crate";
import { createFeathers } from "../../../game/feathers";
import { portrait } from "../../../game/portrait";
import { COLORS, HATS, type Look } from "../../../shared/contracts";

const ACTS = ["peck", "flap", "bag", "startle", "cheer"] as const;

export default function Page() {
  const host = useRef<HTMLDivElement>(null);
  const [pics, setPics] = useState(false), [info, setInfo] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(location.search), only = q.get("only") ?? "all", el = host.current!;
    if (only === "portraits") { setPics(true); return; }
    const r = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.toneMapping = THREE.NeutralToneMapping;
    el.appendChild(r.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color("#8f86a3");
    scene.add(new THREE.HemisphereLight("#dfe6ff", "#a98a72", 1.6));
    const sun = new THREE.DirectionalLight("#ffe2b8", 2.6); sun.position.set(-5, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 }); sun.shadow.normalBias = 0.02; scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: "#a79a8d", roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 100);
    const view = (h: number, dist: number, pitch: number, x = 0, z = 0) => { cam.position.set(x, h + Math.sin(pitch) * dist, z + Math.cos(pitch) * dist); cam.lookAt(x, h, z); };
    const ups: ((dt: number, t: number) => void)[] = [], ends: (() => void)[] = [];
    const bird = (look: Look, x: number, z: number, yaw = 0, speed = 0, warm = 0) => {
      const b = createBird(look); b.root.position.set(x, 0, z); b.root.rotation.y = yaw; scene.add(b.root);
      for (let i = 0; i < warm; i++) b.update(1 / 60, i / 60, speed);
      ups.push((dt, t) => b.update(dt, t, speed)); ends.push(b.dispose); return b;
    };
    const every = (s: number, f: () => void) => { let n = 0; ups.unshift((_, t) => { if (t >= n) { n += s; f(); } }); };
    const thing = (o: { root: THREE.Group; update(dt: number): void; dispose(): void }, x: number, z: number) => { o.root.position.set(x, 0, z); scene.add(o.root); ups.push((dt) => o.update(dt)); ends.push(o.dispose); };
    const me: Look = { color: Number(q.get("color") ?? 0), hat: HATS.find((h) => h === q.get("hat")) ?? "none" };
    const look = (i: number, h = i): Look => ({ color: i % 10, hat: HATS[h % 10] });

    if (only === "hero") { [0.45, 1.57, Math.PI + 0.5].forEach((y, i) => bird(me, (i - 1) * 1.15, 0, y)); view(0.52, 3.9, 0.16); }
    else if (only === "colors") { for (let i = 0; i < 10; i++) bird(look(i, 0), ((i % 5) - 2) * 1.1, i < 5 ? -0.8 : 0.8, i % 2 ? 0.7 : -0.5); view(0.4, 8, 0.45); }
    else if (only === "hats") { for (let i = 0; i < 10; i++) bird(look(i), ((i % 5) - 2) * 1.1, i < 5 ? -0.8 : 0.8, 0.55); view(0.45, 7.6, 0.35); }
    else if (only === "walk") { for (let i = 0; i < 6; i++) bird(look(i, 0), (i - 2.5) * 1.1, 0, 1.57, 5.2, 60 + i * 2); view(0.45, 6, 0.15); }
    else if (only === "actions") {
      const a = ACTS.find((x) => x === q.get("a"));
      // One action: 6 frames in a row. Else all actions in a loop.
      if (a) for (let i = 0; i < 6; i++) { const b = bird(me, (i - 2.5) * 1.35, 0, 0.9); b.update(0.3, 0, 0); b.play(a); for (let k = 0; k < 4 + i * 9; k++) b.update(1 / 60, k / 60, 0); ups.pop(); }
      else { const bs = ACTS.map((_, i) => bird(look(i + 1), (i - 2) * 1.4, 0, 0.5)); every(2, () => bs.forEach((b, i) => b.play(ACTS[i]))); }
      view(0.5, 7, 0.2);
    } else if (only === "spirit") { [0, 1, 7].forEach((c, i) => bird(look(c, c), (i - 1) * 1.3, 0, 0.5 - i * 0.3).setSpirit(true)); view(0.75, 4.6, 0.25); }
    else if (only === "feathers") { for (let i = 0; i < 10; i++) thing(createFeathers(look(i)), ((i % 5) - 2) * 1.4, i < 5 ? -0.9 : 0.9); view(0.1, 8, 0.7); }
    else if (only === "crate") { thing(createCrate(q.has("color") ? me : look(5, 7)), 0, 0); view(2.4, 12, 0.1); }
    else if (only === "game") {
      for (let i = 0; i < 10; i++) bird(look(i), ((i % 5) - 2) * 2, i < 5 ? -2.2 : 0, i * 0.9, i % 3 === 0 ? 5.2 : 0, 40 + i * 5);
      for (let i = 0; i < 5; i++) thing(createFeathers(look(i * 2 + 1, i * 2)), (i - 2) * 2, 2.4);
      bird(look(3, 1), 5.6, 0).setSpirit(true); view(0.4, 15, (52 * Math.PI) / 180);
    } else {
      for (let i = 0; i < 100; i++) bird({ color: i % 10, hat: HATS[Math.floor(i / 10)] }, ((i % 10) - 4.5) * 1.05, (Math.floor(i / 10) - 6) * 1.25, 0.4);
      const w = bird(look(1, 8), 0, 0, 0, 3); ups.push((_, t) => { w.root.position.set(Math.sin(t * 0.5) * 6, 0, 6.4 + Math.cos(t * 0.5)); w.root.rotation.y = t * 0.5 + Math.PI / 2; }); view(0.4, 20, 0.7, 0, -0.5);
    }
    const count = () => setInfo(`${r.info.render.calls} calls, ${r.info.render.triangles} triangles (with shadows)`);
    let t = 0, last = 0, raf = 0, n = 0;
    const freeze = q.get("at");
    const tick = (dt: number) => { t += dt; ups.forEach((f) => f(dt, t)); };
    if (freeze) for (let i = 0; i < Number(freeze) * 60; i++) tick(1 / 60);
    const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(1 / 30, (now - last) / 1000); last = now; if (!freeze) tick(dt); r.render(scene, cam); if (n++ % 30 === 0) count(); };
    raf = requestAnimationFrame(loop);
    Object.assign(window, { __birds: { r, scene, cam } });
    if (q.get("gray")) r.domElement.style.filter = "grayscale(1)";
    return () => { cancelAnimationFrame(raf); ends.forEach((f) => f()); ground.geometry.dispose(); ground.material.dispose(); r.dispose(); r.domElement.remove(); };
  }, []);
  return (
    <div style={{ position: "fixed", inset: 0, background: "#e9e2d6", overflow: "auto" }}>
      <div ref={host} />
      {pics && <div style={{ display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: 8, padding: 12 }}>
        {HATS.map((hat, i) => <img key={hat} alt={hat} src={portrait({ color: i, hat }, 256)} style={{ width: "100%", gridColumn: "span 2" }} />)}
        {COLORS.map((c, i) => <img key={c.name} alt={c.name} src={portrait({ color: i, hat: "none" }, 128)} />)}
        {COLORS.map((c, i) => <img key={c.name} alt={c.name} src={portrait({ color: i, hat: HATS[(i + 4) % 10] }, 64)} width={48} />)}
      </div>}
      <div style={{ position: "fixed", left: 8, bottom: 8, font: "12px monospace", color: "#222" }}>{info}</div>
    </div>
  );
}
