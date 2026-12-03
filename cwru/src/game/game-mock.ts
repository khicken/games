// Mock game for UI development (ui agent). Satisfies the Game interface with a small snowy three.js "quad",
// a walkable capsule, NPC walkers with name tags and bubbles, and fake HudState pushed at 10 Hz.
// The integrator replaces game.ts; this file can be deleted once the real game runs.

import * as THREE from "three";
import type { ChatLine, Game, GameEvent, GameOptions, HudState, Progress, Quest, Weather, Zone } from "./contracts";
import { createLabels } from "./labels";
import { createAudio } from "./audio";
import { CAMPUS } from "./data/campus";
import { xpToNext } from "./life-progress";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const ZONES: Zone[] = CAMPUS.zones;
const zpos = (id: string) => {
  const z = ZONES.find((q) => q.id === id);
  return z ? { x: z.x, z: z.z } : null;
};

// ---------------------------------------------------------------------------------------------

const NAMES = ["Priya", "Marcus", "Jen", "Diego", "Aiko", "Sam", "Noor", "Ben"];
const LINES = [
  "anyone at Tink rn?",
  "snowball fight on the quad 👀",
  "KSL 3rd floor is packed",
  "who's in EECS 233",
  "squirrel stole my bagel",
  "meet at Wade Lagoon",
  "bell's about to ring, run",
];
const NPC_LINES = ["Finals week is brutal.", "Have you seen the squirrels?", "Coffee at KSL?", "Go Spartans!", "I live in think[box]."];
const NPCS = ["CS Major", "Pre-Med", "BME Junior", "Barista", "Tour Guide"];
const QUESTS: Quest[] = [
  { id: "coffee", title: "Grab a coffee at KSL", detail: "Walk into Kelvin Smith Library and press E at the counter", target: zpos("ksl"), xp: 40 },
  { id: "squirrels", title: "Feed 3 squirrels", detail: "Squirrels hang out on the Case Quad lawn", target: { x: 20, z: -20 }, progress: { n: 1, of: 3 }, xp: 30 },
  { id: "class", title: "Get to Strosacker before the bell", detail: "Class starts soon. Run!", target: zpos("strosacker"), xp: 60, timer: 90 },
];
const TITLES = ["Freshman", "Sophomore", "Junior", "Senior", "Grad Student", "Spartan Legend"];

export interface MockBackdrop {
  online(): number;
  dispose(): void;
}

function buildScene(scene: THREE.Scene) {
  scene.background = new THREE.Color("#c9d9e6");
  scene.fog = new THREE.Fog("#c9d9e6", 60, 420);
  const hemi = new THREE.HemisphereLight("#e6f0ff", "#8a96a8", 1.4);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#fff1dc", 2.2);
  sun.position.set(-60, 80, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, far: 300 });
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ color: "#eef3f8", roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Paths as flat ribbons, merged per kind.
  const ribbons: Record<string, THREE.BufferGeometry[]> = { foot: [], road: [] };
  for (const p of CAMPUS.paths) {
    if (p.kind === "rail") continue;
    const key = p.kind === "footway" || p.kind === "steps" || p.kind === "cycleway" ? "foot" : "road";
    for (let i = 0; i < p.pts.length - 1; i++) {
      const [ax, az] = p.pts[i],
        [bx, bz] = p.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.1) continue;
      const g = new THREE.PlaneGeometry(p.width, len);
      g.rotateX(-Math.PI / 2);
      g.rotateY(Math.atan2(bx - ax, bz - az));
      g.translate((ax + bx) / 2, key === "road" ? 0.03 : 0.05, (az + bz) / 2);
      ribbons[key].push(g);
    }
  }
  const pathMat = new THREE.MeshStandardMaterial({ color: "#a3acb6", roughness: 0.9 });
  const roadMat = new THREE.MeshStandardMaterial({ color: "#59616c", roughness: 0.8 });
  for (const [k, list] of Object.entries(ribbons)) {
    if (!list.length) continue;
    const m = new THREE.Mesh(mergeGeometries(list), k === "foot" ? pathMat : roadMat);
    m.receiveShadow = true;
    scene.add(m);
    list.forEach((g) => g.dispose());
  }
  // Buildings: real OSM footprints extruded, merged per material, with snowy roofs.
  const colors: Record<string, string> = { brick: "#9c5a43", stone: "#c9b99b", modern: "#b8bec7", glass: "#6f93b3", dorm: "#a7705a", church: "#b7a888", house: "#c7b8a2", garage: "#8f949b", other: "#a9a39a" };
  const byKind: Record<string, THREE.BufferGeometry[]> = {};
  const roofs: THREE.BufferGeometry[] = [];
  for (const b of CAMPUS.buildings) {
    if (b.poly.length < 3) continue;
    const shape = new THREE.Shape(b.poly.map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const h of b.holes ?? []) shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: b.height, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    (byKind[b.kind] ??= []).push(g);
    const r = new THREE.ShapeGeometry(shape);
    r.rotateX(-Math.PI / 2);
    r.translate(0, b.height + 0.05, 0);
    roofs.push(r);
  }
  for (const [k, list] of Object.entries(byKind)) {
    const merged = mergeGeometries(list.map((g) => g.toNonIndexed()));
    const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: colors[k] ?? colors.other, roughness: 0.85 }));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    list.forEach((g) => g.dispose());
  }
  if (roofs.length) {
    const m = new THREE.Mesh(mergeGeometries(roofs.map((g) => g.toNonIndexed())), new THREE.MeshStandardMaterial({ color: "#f4f8fc", roughness: 1 }));
    scene.add(m);
    roofs.forEach((g) => g.dispose());
  }
  // Trees: instanced bare-ish crowns and conifers.
  const dec = CAMPUS.trees.filter((t) => t.kind === "deciduous");
  const con = CAMPUS.trees.filter((t) => t.kind === "conifer");
  const mtx = new THREE.Matrix4();
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: "#7d6f63", roughness: 1, flatShading: true }), dec.length);
  dec.forEach((t, i) => crown.setMatrixAt(i, mtx.makeScale(t.h * 0.3, t.h * 0.36, t.h * 0.3).setPosition(t.x, t.h * 0.62, t.z)));
  crown.castShadow = true;
  const cone = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshStandardMaterial({ color: "#3d5a45", roughness: 1 }), con.length);
  con.forEach((t, i) => cone.setMatrixAt(i, mtx.makeScale(t.h * 0.3, t.h * 0.85, t.h * 0.3).setPosition(t.x, t.h * 0.55, t.z)));
  cone.castShadow = true;
  scene.add(crown, cone);
  // Snow particles.
  const n = 3000;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 160;
    pos[i * 3 + 1] = Math.random() * 60;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 160;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const snow = new THREE.Points(g, new THREE.PointsMaterial({ color: "#ffffff", size: 0.22, transparent: true, opacity: 0.9, depthWrite: false }));
  scene.add(snow);
  return snow;
}

function makeRenderer(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
  host.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1500);
  const snow = buildScene(scene);
  const resize = () => {
    const w = host.clientWidth || window.innerWidth,
      h = host.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);
  const dispose = () => {
    window.removeEventListener("resize", resize);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    renderer.dispose();
    canvas.remove();
  };
  const fallSnow = (dt: number, cx: number, cz: number) => {
    const p = snow.geometry.attributes.position as THREE.BufferAttribute;
    const a = p.array as Float32Array;
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= dt * 2.2;
      a[i] += dt * 0.6;
      if (a[i + 1] < 0) a[i + 1] += 60;
    }
    p.needsUpdate = true;
    snow.position.set(cx, 0, cz);
  };
  return { renderer, scene, camera, canvas, dispose, fallSnow };
}

/** Title-screen backdrop: a slow fly-over of the mock quad. */
export async function startBackdrop(host: HTMLElement): Promise<MockBackdrop> {
  const r = makeRenderer(host);
  let raf = 0;
  let t = 0;
  let last = performance.now();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    t += dt;
    const a = t * 0.05;
    r.camera.position.set(Math.sin(a) * 140, 55 + Math.sin(t * 0.1) * 8, Math.cos(a) * 140);
    r.camera.lookAt(0, 6, -60);
    r.fallSnow(dt, r.camera.position.x * 0.5, r.camera.position.z * 0.5);
    r.renderer.render(r.scene, r.camera);
  };
  loop();
  return {
    online: () => 23 + Math.floor((Date.now() / 7000) % 5),
    dispose() {
      cancelAnimationFrame(raf);
      r.dispose();
    },
  };
}

export async function startGame(host: HTMLElement, opts: GameOptions): Promise<Game> {
  const r = makeRenderer(host);
  const labels = createLabels(host);
  const audio = createAudio();
  const keys = new Set<string>();
  const me = { x: CAMPUS.spawn.x, z: CAMPUS.spawn.z, yaw: CAMPUS.spawn.yaw, camYaw: CAMPUS.spawn.yaw };
  let paused = false;
  let typing = false;
  let stickX = 0,
    stickY = 0;
  let run = false;
  let micOn = false;
  let name = opts.name;
  let quality = opts.quality;
  let volume = 0.8;

  const player = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.0, 4, 10), new THREE.MeshStandardMaterial({ color: opts.look.topColor }));
  player.castShadow = true;
  r.scene.add(player);
  const npcGeo = new THREE.CapsuleGeometry(0.33, 1.0, 4, 8);
  const npcs = NPCS.map((n, i) => {
    const m = new THREE.Mesh(npcGeo, new THREE.MeshStandardMaterial({ color: ["#2359ef", "#d63d1f", "#377e72", "#692c95", "#ff9239"][i] }));
    m.castShadow = true;
    r.scene.add(m);
    return { name: n, m, a: i * 1.3, r: 8 + i * 3, bubble: "" as string, bubbleT: 0 };
  });
  const remotes = NAMES.slice(0, 4).map((n, i) => {
    const m = new THREE.Mesh(npcGeo, new THREE.MeshStandardMaterial({ color: ["#ffffff", "#003071", "#61a530", "#a6d2e6"][i] }));
    r.scene.add(m);
    return { id: "p" + i, name: n, m, a: i * 2, talking: false };
  });

  const progress: Progress = { xp: 60, level: 2, title: "Freshman", coins: 35, unlocked: [], done: [], stats: {} };
  const chat: ChatLine[] = [{ id: 1, from: "system", name: "", text: `Welcome to CWRU Simulator, ${opts.name}!`, at: Date.now() }];
  let chatId = 2;
  let questIdx = 0;
  let questT = 0;
  let hours = 15.2;
  let weather: Weather = "snow";
  let t = 0;
  let lastZone = "";
  const emit = (ev: GameEvent) => {
    audio.play(ev);
    window.dispatchEvent(new CustomEvent("cwru:event", { detail: ev }));
  };

  const game: Game = {
    onHud: null,
    onChatFocus: null,
    onMenu: null,
    onMap: null,
    sendChat(text) {
      chat.push({ id: chatId++, from: "me", name, text, at: Date.now() });
      audio.ui("chat");
    },
    setTyping(on) {
      typing = on;
      if (on) keys.clear();
    },
    setLook(look, n) {
      name = n;
      (player.material as THREE.MeshStandardMaterial).color.set(look.topColor);
    },
    async setMic(on) {
      micOn = on;
      return true;
    },
    setPaused(on) {
      paused = on;
      if (on) keys.clear();
    },
    setQuality(q) {
      quality = q;
      r.renderer.setPixelRatio(q === "low" ? 0.75 : Math.min(2, window.devicePixelRatio));
    },
    setVolume(v) {
      volume = v;
      audio.setVolume(v);
    },
    emote(e) {
      emit({ t: "toast", text: `You ${e === "sit" ? "sat down" : e + "d"}`, icon: "emote" });
    },
    travel(zoneId) {
      const z = ZONES.find((q) => q.id === zoneId);
      if (z) {
        me.x = z.x;
        me.z = z.z + 10;
      }
    },
    touch: {
      setTouchStick(x, y) {
        stickX = x;
        stickY = y;
      },
      setTouchButton(b, down) {
        if (b === "run") run = down;
        if (b === "jump" && down) emit({ t: "jump" });
        if (b === "primary" && down) emit({ t: "whoosh", x: me.x, y: 1, z: me.z });
        if (b === "interact" && down) emit({ t: "squirrel", x: me.x, z: me.z });
      },
    },
    dispose() {
      cancelAnimationFrame(raf);
      clearInterval(hudTimer);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      r.canvas.removeEventListener("pointerdown", pd);
      window.removeEventListener("pointermove", pm);
      window.removeEventListener("pointerup", pu);
      labels.dispose();
      audio.dispose();
      r.dispose();
    },
  };
  void quality;
  void volume;

  const kd = (e: KeyboardEvent) => {
    if (typing) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.code === "Escape") return game.onMenu?.();
    if (paused) return;
    if (e.code === "Enter" || e.code === "KeyT") {
      e.preventDefault();
      return game.onChatFocus?.();
    }
    if (e.code === "KeyM") return game.onMap?.();
    keys.add(e.code);
    if (e.code === "Space" && !e.repeat) emit({ t: "jump" });
    if (e.code === "KeyE" && !e.repeat) emit({ t: "squirrel", x: me.x, z: me.z });
    if (e.code === "KeyF" && !e.repeat) emit({ t: "whoosh", x: me.x, y: 1, z: me.z });
    if (e.code === "KeyR" && !e.repeat) emit({ t: "hit", x: me.x, y: 1, z: me.z, me: false });
    if (e.code === "KeyB" && !e.repeat) emit({ t: "bell" });
    if (e.code === "KeyK" && !e.repeat) emit({ t: "coffee" });
  };
  const ku = (e: KeyboardEvent) => keys.delete(e.code);
  let drag = -1;
  let dragX = 0;
  const pd = (e: PointerEvent) => {
    if (e.pointerType === "touch" && e.clientX < window.innerWidth * 0.45) return;
    drag = e.pointerId;
    dragX = e.clientX;
  };
  const pm = (e: PointerEvent) => {
    if (e.pointerId !== drag) return;
    me.camYaw -= (e.clientX - dragX) * 0.006;
    dragX = e.clientX;
  };
  const pu = (e: PointerEvent) => {
    if (e.pointerId === drag) drag = -1;
  };
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);
  r.canvas.addEventListener("pointerdown", pd);
  window.addEventListener("pointermove", pm);
  window.addEventListener("pointerup", pu);

  const tmp = new THREE.Vector3();
  let stepT = 0;
  let raf = 0;
  let last = performance.now();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    if (paused) {
      r.renderer.render(r.scene, r.camera);
      return;
    }
    t += dt;
    hours += dt / 60;
    if (hours >= 24) hours -= 24;
    let mx = stickX,
      my = stickY;
    if (keys.has("KeyW") || keys.has("ArrowUp")) my += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) my -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
    const running = run || keys.has("ShiftLeft") || Math.hypot(stickX, stickY) > 0.92;
    const sp = (running ? 6.5 : 3.2) * Math.min(1, Math.hypot(mx, my));
    if (sp > 0.01) {
      const ang = Math.atan2(mx, my);
      const yaw = me.camYaw - ang;
      me.yaw = yaw;
      me.x += -Math.sin(yaw) * sp * dt;
      me.z += -Math.cos(yaw) * sp * dt;
      stepT -= dt * (running ? 2.8 : 1.9);
      if (stepT <= 0) {
        stepT = 1;
        emit({ t: "step", x: me.x, z: me.z, surface: Math.abs(me.x + 30) < 2.5 || Math.abs(me.z) < 2 ? "path" : "snow", run: running });
      }
    }
    player.position.set(me.x, 0.85, me.z);
    player.rotation.y = me.yaw;
    const cd = 9;
    r.camera.position.set(me.x + Math.sin(me.camYaw) * cd, 4.2, me.z + Math.cos(me.camYaw) * cd);
    r.camera.lookAt(me.x, 1.6, me.z);
    r.fallSnow(dt, me.x, me.z);

    for (const n of npcs) {
      n.a += dt * 0.08;
      n.m.position.set(Math.cos(n.a) * n.r, 0.83, -20 + Math.sin(n.a) * n.r);
      n.bubbleT -= dt;
      if (n.bubbleT < -6 - n.r) {
        n.bubbleT = 4;
        n.bubble = NPC_LINES[(Math.random() * NPC_LINES.length) | 0];
      }
      labels.set(n.name, tmp.copy(n.m.position).setY(2.15), n.name, { npc: true, bubble: n.bubbleT > 0 ? n.bubble : null });
    }
    for (const p of remotes) {
      p.a += dt * 0.05;
      p.m.position.set(-10 + Math.cos(p.a) * 15, 0.83, 10 + Math.sin(p.a * 1.3) * 12);
      labels.set(p.id, tmp.copy(p.m.position).setY(2.15), p.name, { talking: p.talking, level: 2 + (p.id.charCodeAt(1) % 5) });
    }
    labels.commit(r.camera, host.clientWidth, host.clientHeight);
    r.renderer.render(r.scene, r.camera);
  };
  loop();

  const hudTimer = window.setInterval(() => {
    if (paused) return;
    questT += 0.1;
    // Zone
    let zone = ZONES[0];
    let best = Infinity;
    for (const z of ZONES) {
      const d = Math.hypot(z.x - me.x, z.z - me.z) / z.r;
      if (d < best) {
        best = d;
        zone = z;
      }
    }
    if (zone.name !== lastZone) {
      if (lastZone) emit({ t: "zone", id: zone.id, name: zone.name });
      lastZone = zone.name;
    }
    // XP trickle and level ups
    progress.xp += 1;
    while (progress.xp >= xpToNext(progress.level)) {
      progress.xp -= xpToNext(progress.level);
      progress.level++;
      progress.title = TITLES[Math.min(TITLES.length - 1, Math.floor((progress.level - 1) / 2))];
      emit({ t: "level", level: progress.level, title: progress.title });
    }
    // Quests rotate every 25 s
    if (questT > 25) {
      questT = 0;
      const q = QUESTS[questIdx];
      progress.coins += 10;
      progress.xp += q.xp;
      emit({ t: "quest", id: q.id, done: true, title: q.title, xp: q.xp });
      questIdx = (questIdx + 1) % QUESTS.length;
    }
    const q = QUESTS[questIdx];
    const tgt = q.target;
    const dist = tgt ? Math.hypot(tgt.x - me.x, tgt.z - me.z) : null;
    // Chat
    if (Math.random() < 0.025) {
      const who = NAMES[(Math.random() * NAMES.length) | 0];
      chat.push({ id: chatId++, from: "p", name: who, text: LINES[(Math.random() * LINES.length) | 0], at: Date.now() });
      audio.ui("chat");
    }
    if (Math.random() < 0.006) {
      const who = NAMES[(Math.random() * NAMES.length) | 0];
      chat.push({ id: chatId++, from: "system", name: "", text: `${who} joined the campus`, at: Date.now() });
      audio.ui("join");
    }
    while (chat.length > 50) chat.shift();
    remotes.forEach((p, i) => (p.talking = Math.sin(t * 0.3 + i * 2) > 0.7));
    const near = npcs.find((n) => n.m.position.distanceTo(player.position) < 4);
    const h = Math.floor(hours),
      m = Math.floor((hours % 1) * 60);
    const hud: HudState = {
      zone: zone.name,
      online: 7,
      room: opts.room ?? "campus-1",
      status: "online",
      prompt: near ? { key: "E", label: "Talk" } : Math.sin(t * 0.4) > 0.5 ? { key: "R", label: "Make snowball" } : null,
      quest: { ...q, timer: q.timer != null ? Math.max(0, q.timer - questT) : undefined, progress: q.progress ? { n: Math.min(q.progress.of, 1 + Math.floor(questT / 8)), of: q.progress.of } : undefined, dist, bearing: null },
      progress: { ...progress },
      chat: chat.slice(),
      dots: [
        { id: "me", x: me.x, z: me.z, yaw: me.yaw, name, kind: "me" },
        ...remotes.map((p) => ({ id: p.id, x: p.m.position.x, z: p.m.position.z, name: p.name, kind: "player" as const })),
        ...(tgt ? [{ id: "q", x: tgt.x, z: tgt.z, name: q.title, kind: "quest" as const }] : []),
      ],
      me: { ...me },
      mic: { on: micOn, level: micOn ? Math.abs(Math.sin(t * 7)) * 0.8 : 0 },
      talking: remotes.filter((p) => p.talking).map((p) => p.name),
      clock: `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`,
      weather,
      temp: 28,
      stamina: 1,
      held: "none",
      device: "keyboard",
    };
    audio.setAmbience({ hours, weather, zone: zone.id, crowd: npcs.filter((n) => n.m.position.distanceTo(player.position) < 20).length / 5 });
    game.onHud?.(hud);
  }, 100);
  void ((w: Weather) => (weather = w));

  if (process.env.NODE_ENV !== "production") (window as unknown as { __cwru?: unknown }).__cwru = { me, emit, game };
  return game;
}
