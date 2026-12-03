"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { AnimState, CampusData, Collider, Held, World } from "@/game/contracts";
import { createAvatar, randomLook, DEFAULT_LOOK } from "@/game/avatar";
import type { AvatarX } from "@/game/avatar";
import { createPlayer } from "@/game/player";
import { createCameraRig } from "@/game/camera";
import { createInput } from "@/game/input";

// Lab for the avatar / player / camera / input modules. ?mode=play (default) | lineup | solo

function mockWorld(scene: THREE.Scene): World {
  const boxes: Collider[] = [];
  const group = new THREE.Group();
  scene.add(group);
  const data: CampusData = {
    origin: { lat: 41.5045, lon: -81.6086 },
    bounds: { minX: -60, maxX: 60, minZ: -60, maxZ: 60 },
    terrain: { step: 10, cols: 2, rows: 2, h: [0, 0, 0, 0] },
    buildings: [], paths: [], areas: [], trees: [], props: [], zones: [],
    spawn: { x: 0, z: 6, yaw: 0 },
  };
  const near = (b: Collider, x: number, z: number, r: number) => {
    const cx = Math.max(b.minX, Math.min(x, b.maxX)), cz = Math.max(b.minZ, Math.min(z, b.maxZ));
    return Math.hypot(x - cx, z - cz) <= r;
  };
  const w: World = {
    data,
    group,
    heightAt: () => 0,
    surfaceAt: (x, z) => (Math.abs(x) < 2 || Math.abs(z) < 2 ? "path" : "grass"),
    addColliders(b) {
      boxes.push(...b);
    },
    collide(pos, r, h) {
      let hit = false;
      for (let it = 0; it < 2; it++) {
        for (const b of boxes) {
          if (pos.y >= b.maxY - 0.01 || pos.y + h <= b.minY) continue;
          const cx = Math.max(b.minX, Math.min(pos.x, b.maxX)), cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
          let dx = pos.x - cx, dz = pos.z - cz;
          const d = Math.hypot(dx, dz);
          if (d >= r) continue;
          hit = true;
          if (d > 1e-6) {
            dx /= d;
            dz /= d;
            pos.x = cx + dx * r;
            pos.z = cz + dz * r;
          } else {
            const pens = [pos.x - b.minX, b.maxX - pos.x, pos.z - b.minZ, b.maxZ - pos.z];
            const m = Math.min(...pens);
            if (m === pens[0]) pos.x = b.minX - r;
            else if (m === pens[1]) pos.x = b.maxX + r;
            else if (m === pens[2]) pos.z = b.minZ - r;
            else pos.z = b.maxZ + r;
          }
        }
      }
      return hit;
    },
    floorAt(x, z, y, r) {
      let f = 0;
      for (const b of boxes) if (b.maxY <= y + 0.001 && b.maxY > f && near(b, x, z, r)) f = b.maxY;
      return f;
    },
    raycast(o, d, max) {
      let best = -1;
      if (d.y < -1e-6) {
        const t = -o.y / d.y;
        if (t >= 0 && t <= max) best = t;
      }
      for (const b of boxes) {
        let t0 = 0, t1 = max;
        let ok = true;
        for (const [oo, dd, lo, hi] of [[o.x, d.x, b.minX, b.maxX], [o.y, d.y, b.minY, b.maxY], [o.z, d.z, b.minZ, b.maxZ]] as const) {
          if (Math.abs(dd) < 1e-9) {
            if (oo < lo || oo > hi) ok = false;
          } else {
            let a = (lo - oo) / dd, c = (hi - oo) / dd;
            if (a > c) [a, c] = [c, a];
            t0 = Math.max(t0, a);
            t1 = Math.min(t1, c);
            if (t0 > t1) ok = false;
          }
          if (!ok) break;
        }
        if (ok && (best < 0 || t0 < best)) best = t0;
      }
      return best;
    },
    zoneAt: () => null,
    zone: () => undefined,
    update() {},
    dispose() {
      group.removeFromParent();
    },
  };

  // ground
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#7fae5a";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = Math.random() < 0.5 ? "#76a553" : "#89b864";
    g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  g.strokeStyle = "rgba(255,255,255,0.12)";
  g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(60, 60);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(4, 240), new THREE.MeshStandardMaterial({ color: "#c9c2b4", roughness: 0.95 }));
  path.rotation.x = -Math.PI / 2;
  path.position.y = 0.01;
  path.receiveShadow = true;
  group.add(path);
  const path2 = path.clone();
  path2.rotation.z = Math.PI / 2;
  group.add(path2);

  const add = (minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, color: string) => {
    boxes.push({ minX, minY, minZ, maxX, maxY, maxZ });
    const m = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    m.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  // brick wall + building block
  add(-14, 0, -20, 14, 6, -18, "#9c4a36");
  add(8, 0, -12, 16, 9, -4, "#b8a58a");
  // bench (seat 0.45) with back
  add(-5, 0, -4.3, -2.6, 0.45, -3.8, "#8a5a35");
  add(-5, 0.45, -3.8, -2.6, 1.0, -3.7, "#6f4527");
  // stairs 0.2 each up to a 1.0 platform
  for (let i = 0; i < 5; i++) add(3 + i * 0.5, 0, 4, 3.5 + i * 0.5, 0.2 * (i + 1), 7, "#b9b3aa");
  add(5.5, 0, 4, 9, 1.0, 7, "#a9a39a");
  // low wall (needs a jump) and a pillar
  add(-10, 0, 3, -6, 0.75, 3.5, "#8f8a84");
  add(-1, 0, -10, 0, 3, -9, "#ddd6c8");
  // jump box 1.1 high
  add(-12, 0, -8, -10, 1.1, -6, "#4a6fa5");
  return w;
}

declare global {
  interface Window {
    __lab?: Record<string, unknown>;
  }
}

export default function PlayerLab() {
  const host = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState("");

  useEffect(() => {
    const el = host.current!;
    const params = new URLSearchParams(location.search);
    const mode = params.get("mode") ?? "play";
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.tabIndex = 0;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#9fc9ee");
    scene.fog = new THREE.Fog("#b9d6ee", 40, 140);
    const hemi = new THREE.HemisphereLight("#dfeeff", "#6b7a52", 1.1);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight("#fff3df", 2.6);
    sun.position.set(-6, 13, -9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -16;
    sc.right = sc.top = 16;
    sc.near = 1;
    sc.far = 60;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);

    const camera = new THREE.PerspectiveCamera(60, el.clientWidth / el.clientHeight, 0.1, 400);
    const world = mockWorld(scene);
    const input = createInput(canvas);
    const rig = createCameraRig(camera, world);

    let player: ReturnType<typeof createPlayer> | null = null;
    const crowd: AvatarX[] = [];
    let crowdAnim: AnimState = "idle";
    let crowdSpeed = 0;
    let paused = false;
    let orbit: { yaw: number; pitch: number; dist: number; y: number; x: number; z: number } | null = null;

    if (mode === "play") {
      player = createPlayer(scene, world, DEFAULT_LOOK);
      player.teleport(0, 6, 0);
      rig.snap(0, 0.3);
      // a few NPCs to look at
      const anims: AnimState[] = ["idle", "talk", "dance", "sit", "wave", "clap"];
      for (let i = 0; i < 6; i++) {
        const a = createAvatar(randomLook(i + 40));
        a.root.position.set(-8 + i * 2.2, 0, 10);
        a.root.rotation.y = Math.PI;
        scene.add(a.root);
        (a as AvatarX & { _anim?: AnimState })._anim = anims[i];
        crowd.push(a);
      }
    } else {
      const n = mode === "solo" ? 1 : 12;
      for (let i = 0; i < n; i++) {
        const lk = mode === "solo" ? (params.get("seed") ? randomLook(Number(params.get("seed"))) : DEFAULT_LOOK) : randomLook(i + 1 + Number(params.get("seed") ?? 0));
        const a = createAvatar(lk);
        const cols = 12;
        a.root.position.set(mode === "solo" ? 0 : ((i % cols) - (cols - 1) / 2) * 0.92, 0, mode === "solo" ? 0 : Math.floor(i / cols) * 1.9);
        scene.add(a.root);
        crowd.push(a);
      }
      orbit = mode === "solo" ? { yaw: 0.5, pitch: 0.12, dist: 3.4, y: 0.95, x: 0, z: 0 } : { yaw: 0, pitch: 0.12, dist: 7.4, y: 0.9, x: 0, z: 0 };
    }

    const applyOrbit = () => {
      if (!orbit) return;
      const cp = Math.cos(orbit.pitch);
      // avatars face -z, so the front view is from -z
      camera.position.set(orbit.x - Math.sin(orbit.yaw) * cp * orbit.dist, orbit.y + Math.sin(orbit.pitch) * orbit.dist, orbit.z - Math.cos(orbit.yaw) * cp * orbit.dist);
      camera.lookAt(orbit.x, orbit.y, orbit.z);
    };

    let last = performance.now();
    let hudT = 0;
    let raf = 0;
    let ev = "";
    const step = (dt: number) => {
      input.update();
      if (player) {
        const evs = player.update(dt, input.state, rig.yaw);
        for (const e of evs) {
          if (e.t !== "step") ev = e.t;
          if (e.t === "shake") rig.shake(e.amount);
        }
        if (input.state.primary) ev = "primary";
        rig.setFocusHeight(player.crawling ? 0.8 : 1.45);
        rig.update(dt, player.position, input.state, player.state.yaw, player.state.speed > 0.5);
        for (const a of crowd) a.update(dt, (a as AvatarX & { _anim?: AnimState })._anim ?? "idle", 0);
        sun.position.set(player.position.x - 6, 13, player.position.z - 9);
        sun.target.position.copy(player.position);
      } else {
        for (const a of crowd) a.update(dt, crowdAnim, crowdSpeed);
        applyOrbit();
      }
    };
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!paused) step(dt);
      renderer.render(scene, camera);
      hudT += dt;
      if (hudT > 0.12 && player) {
        hudT = 0;
        const s = player.state;
        setHud(
          `${s.anim}  ${s.speed.toFixed(2)} m/s  y ${s.y.toFixed(2)}  stamina ${(s.stamina * 100) | 0}%  ${s.grounded ? "ground" : "air"}  ` +
            `${input.locked ? "locked" : "drag-look"}  cam ${rig.yaw.toFixed(2)}/${rig.pitch.toFixed(2)}  last ${ev}`,
        );
      }
    };
    loop();

    const onResize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    if (process.env.NODE_ENV !== "production") {
      window.__lab = {
        mode,
        player,
        rig,
        input,
        crowd,
        renderer,
        anim(a: AnimState, speed = 0) {
          crowdAnim = a;
          crowdSpeed = speed;
        },
        held(h: Held) {
          for (const a of crowd) a.setHeld(h);
          player?.setHeld(h);
        },
        look(seed: number) {
          crowd.forEach((a, i) => a.setLook(randomLook(seed + i)));
        },
        pause(p: boolean) {
          paused = p;
        },
        advance(sec: number, dt = 1 / 60) {
          for (let t = 0; t < sec; t += dt) step(dt);
          renderer.render(scene, camera);
        },
        view(o: Partial<NonNullable<typeof orbit>>) {
          if (orbit) Object.assign(orbit, o);
          applyOrbit();
          renderer.render(scene, camera);
        },
        info() {
          return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries };
        },
        knock(p: number) {
          player?.knock(player.position.x, player.position.z - 1, p);
        },
        emote(e: AnimState) {
          player?.setAnimOverride(e);
        },
      };
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      input.dispose();
      rig.dispose();
      player?.dispose();
      for (const a of crowd) a.dispose();
      world.dispose();
      renderer.dispose();
      canvas.remove();
      delete window.__lab;
    };
  }, []);

  return (
    <div className="fixed inset-0 bg-black">
      <div ref={host} className="absolute inset-0" />
      <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/60 px-2 py-1 font-mono text-xs text-white">
        {hud || "lab/player"}
        <div className="opacity-70">WASD move · Shift run · Space jump · C crawl · F/click jab · G/right guard · 1-8 emotes · drag or click to look · wheel zoom</div>
      </div>
    </div>
  );
}
