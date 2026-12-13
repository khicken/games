// CWRU Simulator: the integration layer. Owns the one requestAnimationFrame loop.
// Builds render + world + buildings + player + camera + input + life + net + audio + labels,
// routes GameEvents, and pushes HudState to React at 10 Hz.

import * as THREE from "three";
import { hudEvent } from "../ui/toasts";
import { createAudio } from "./audio";
import { createAvatar, type AvatarX } from "./avatar";
import { createCameraRig } from "./camera";
import type {
  ActivityCmd,
  ActivityHud,
  DashMode,
  AvatarLook,
  ChatLine,
  EmoteId,
  Game,
  GameEvent,
  GameOptions,
  HudState,
  MapDot,
  NetEvent,
  Quality,
  RemotePlayer,
  Weather,
} from "./contracts";
import { NEAR_CHAT_M } from "./contracts";
import { CAMPUS, CAMPUS_EXTRA } from "./data/campus";
import { ambPlaces } from "./audio-amb-rec";
import { createInput } from "./input";
import { createInteract, createRideMenu } from "./interact";
import { doing, playerDoing, tipFor } from "./people-lines";
import { createPersonCard, type Person } from "./person-card";
import { createInteriors } from "./interiors";
import { createSwimFx } from "./player-swim";
import { createOutsideView } from "./interiors-view";
import type { KitDoor } from "./buildings-kit";
import { createLabels } from "./labels";
import { createLife, type LifeOffer } from "./life";
import { createBikes, type RideOffer } from "./life-bike";
import { createCars, type CarOffer } from "./life-cars";
import { wheelStance } from "./life-wheels"; // (for scripts/wheels-test.mjs)
import { anchorNear, findOpen } from "./life-places";
import { TOUR } from "./life-tour";
import { createDash, fmtTime } from "./life-dash";
import { createTag } from "./life-tag";
import { cleanChat, createNet, type NetPlus } from "./net";
import { createPlayer } from "./player";
import { ENV } from "./render-env";
import type { Body } from "./world-brush";
import { detectQuality, loadPrefs } from "../ui/prefs";
import { pause, runSteps, setLoad } from "./loading";
import { acquireStage, hide, stageReady, warm } from "./stage";

const HUD_MS = 100;
const BUBBLE_MS = 6000;
const CHAT_KEEP = 50;
const REMOTE_LABEL_D = 60;
const NO_PLAYERS: ReadonlyMap<string, RemotePlayer> = new Map();

// ---------------------------------------------------------------------------------------------
// Real Cleveland time and weather
// ---------------------------------------------------------------------------------------------

function clevelandHours(): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return h + m / 60;
  } catch {
    return 12;
  }
}

function clock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${ap}`;
}

// snow: centimetres on the ground; wet: mm of rain or melt in the last hour (live data only)
type Sky = { weather: Weather; temp: number; snow?: number; wet?: number };

function seasonalSky(): Sky {
  const mo = new Date().getMonth();
  if (mo === 11 || mo <= 1) return { weather: "snow", temp: 29 };
  if (mo <= 3 || mo >= 9) return { weather: "cloudy", temp: 48 };
  return { weather: "clear", temp: 74 };
}

// Open-Meteo: free, keyless. Only campus coordinates are sent.
async function liveSky(): Promise<Sky | null> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=41.504&longitude=-81.608&current=temperature_2m,weather_code,snow_depth,precipitation&temperature_unit=fahrenheit",
      { signal: ctl.signal },
    );
    clearTimeout(t);
    if (!r.ok) return null;
    const j = await r.json();
    const code = Number(j?.current?.weather_code);
    const temp = Math.round(Number(j?.current?.temperature_2m));
    if (!Number.isFinite(code) || !Number.isFinite(temp)) return null;
    let weather: Weather = "clear";
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) weather = "snow";
    else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) weather = temp <= 33 ? "snow" : "rain";
    else if (code >= 2) weather = "cloudy";
    // December: snow often lies for days after it stops falling, and roads stay wet after rain
    const snow = Math.max(0, Number(j?.current?.snow_depth) || 0) * 100;
    const wet = Math.max(0, Number(j?.current?.precipitation) || 0);
    return { weather, temp, snow, wet };
  } catch {
    return null;
  }
}

// 1 cm of snow already whitens lawns (with grass showing through); 6 cm and up covers them
const groundSnow = (s: Sky) => ((s.snow ?? 0) < 0.5 ? 0 : Math.min(1, 0.5 + (s.snow ?? 0) / 12));
// wet after rain or while snow melts above freezing
const groundWet = (s: Sky) => ((s.wet ?? 0) > 0.1 && s.temp > 32 ? 0.85 : (s.snow ?? 0) > 0.5 && s.temp > 35 ? 0.5 : 0);

function params() {
  if (typeof location === "undefined") return new URLSearchParams();
  return new URLSearchParams(location.search);
}

// Time/weather overrides for testing and for players who want snow: ?t=21.5&w=snow
function skyOverrides(): { hours: number | null; weather: Weather | null } {
  const p = params();
  const t = p.get("t");
  const w = p.get("w");
  const hours = t != null && Number.isFinite(Number(t)) ? ((Number(t) % 24) + 24) % 24 : null;
  const weather = w === "clear" || w === "cloudy" || w === "snow" || w === "rain" ? w : null;
  return { hours, weather };
}

const lookKeys = new WeakMap<AvatarLook, string>();
function lookKey(l: AvatarLook) {
  let k = lookKeys.get(l);
  if (!k) lookKeys.set(l, (k = JSON.stringify(l)));
  return k;
}

// ---------------------------------------------------------------------------------------------
// Title backdrop: the real campus, filmed. Slow orbits around hero landmarks with a caption for each, cuts through
// a fade to navy, and a "showcase" mode that stands the player's avatar full size in the world for the customizer.
// ---------------------------------------------------------------------------------------------

export interface BackdropShot {
  id: string; // zone id, so "Play here" can fast travel
  title: string; // "Severance Hall"
  sub: string; // "Home of the Cleveland Orchestra · 1931"
}

/** Where the showcase avatar sits on screen: x, y in NDC (-1..1) of its center, h = fraction of screen height. */
export interface ShowcaseFrame {
  x: number;
  y: number;
  h: number;
}

export interface Backdrop {
  dispose(): void;
  online?: () => number;
  readonly shots: readonly BackdropShot[];
  shot(): number;
  /** Cut to a shot (fades through navy). Restarts its timer. */
  setShot(i: number): void;
  /** Auto-advance to the next landmark every ~26 s. On by default. */
  setAuto(on: boolean): void;
  /** Stand this look in the world, framed per `frame`; null returns to the fly-over. */
  showcase(look: AvatarLook | null, frame?: ShowcaseFrame): void;
  /** Turn the showcase avatar (drag to rotate). */
  turn(dYaw: number): void;
}

type ShotCam = BackdropShot & { x: number; z: number; look: number; r: number; h: number; a0: number; w: number };

const SHOTS: ShotCam[] = [
  { id: "severance", title: "Severance Hall", sub: "Home of the Cleveland Orchestra · 1931", x: -112, z: -262, look: 14, r: 96, h: 30, a0: 0.2, w: 0.022 },
  { id: "amasa", title: "Amasa Stone Chapel", sub: "Gothic revival · 1911", x: -76, z: -100, look: 16, r: 74, h: 26, a0: 2.4, w: 0.026 },
  { id: "case-quad", title: "Case Quad", sub: "Adelbert Hall, the first building · 1881", x: -10, z: -50, look: 6, r: 120, h: 44, a0: 0.75, w: 0.02 },
  { id: "wade-lagoon", title: "Wade Lagoon", sub: "The Cleveland Museum of Art beyond · 1916", x: -280, z: -330, look: 10, r: 150, h: 46, a0: 3.4, w: 0.016 },
  { id: "pbl", title: "Peter B. Lewis Building", sub: "Frank Gehry · 2002", x: 10, z: -656, look: 12, r: 78, h: 26, a0: 1.2, w: 0.024 },
];
const SHOT_SECONDS = 26;
const FADE = 0.75; // seconds each way
const SHOWCASE_SPOT = { x: -6, z: -30 }; // Case Quad lawn, Adelbert Hall behind

export async function startBackdrop(host: HTMLElement): Promise<Backdrop> {
  // the same preset the game will use, so Play continues on this very campus
  const quality: Quality = loadPrefs().quality ?? detectQuality();
  const { stage, release } = await acquireStage(host, quality, false);
  const { canvas, render, world, buildings } = stage;
  const me = {};
  stage.reset();
  stage.moveTo(host);
  stage.owner = me;
  canvas.style.opacity = "0"; // the loop fades in
  if (!starting) setLoad(1, "Ready", true);
  const o = skyOverrides();
  render.setTime(o.hours ?? clevelandHours());
  const sky = seasonalSky();
  render.setWeather(o.weather ?? sky.weather);
  liveSky().then((s) => {
    if (s && !o.weather) {
      render.setWeather(s.weather);
      render.setGroundCover(groundSnow(s), groundWet(s));
    }
  });

  const resize = () => {
    if (stage.owner !== me) return;
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    render.resize(w, h);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  // Mode: which shot (or the showcase) is on screen, and which is wanted. Changes apply at the dark of a fade.
  type Mode = { kind: "shot"; i: number } | { kind: "show" };
  let cur: Mode = { kind: "shot", i: 0 };
  let want: Mode = cur;
  let fade = 0; // 0 = dark, 1 = clear; starts dark and fades in
  let t = 0; // seconds in the current mode
  let auto = true;

  // Showcase avatar
  let av: AvatarX | null = null;
  let avKey = "";
  let frame: ShowcaseFrame = { x: 0.35, y: 0, h: 0.72 };
  let yaw = 0;
  let yawVel = 0;
  const spot = new THREE.Vector3(SHOWCASE_SPOT.x, world.heightAt(SHOWCASE_SPOT.x, SHOWCASE_SPOT.z), SHOWCASE_SPOT.z);

  const same = (a: Mode, b: Mode) => a.kind === b.kind && (a.kind === "show" || (b.kind === "shot" && a.i === b.i));

  const focus = new THREE.Vector3();
  const target = new THREE.Vector3();
  let raf = 0;
  let last = performance.now();
  const loop = () => {
    if (stage.owner !== me) return; // the game has taken the stage
    raf = requestAnimationFrame(loop);
    // behind the loading card: a few frames a second are plenty, the time goes to loading
    if (starting && performance.now() - last < 250) return;
    const now = performance.now();
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    t += dt;

    // Auto-advance through the landmarks.
    if (auto && cur.kind === "shot" && same(cur, want) && t > SHOT_SECONDS) want = { kind: "shot", i: (cur.i + 1) % SHOTS.length };
    // Fade out, switch at dark, fade in.
    if (!same(cur, want)) {
      fade = Math.max(0, fade - dt / FADE);
      if (fade === 0) {
        cur = want;
        t = 0;
        if (av) av.root.visible = cur.kind === "show";
      }
    } else fade = Math.min(1, fade + dt / FADE);
    canvas.style.opacity = (fade * fade * (3 - 2 * fade)).toFixed(3);

    const cam = render.camera;
    if (cur.kind === "shot") {
      const s = SHOTS[cur.i];
      const g = world.heightAt(s.x, s.z);
      const a = s.a0 + t * s.w;
      const r = s.r * (1 - 0.08 * Math.min(1, t / SHOT_SECONDS)); // a slow dolly in
      focus.set(s.x, g, s.z);
      cam.position.set(s.x + Math.sin(a) * r, g + s.h + Math.sin(t * 0.11) * 2.5, s.z + Math.cos(a) * r);
      cam.lookAt(s.x, g + s.look, s.z);
    } else if (av) {
      // Frame the avatar: distance from the wanted screen height, then aim beside it so it sits at frame.x/y.
      const H = av.height + 0.2;
      const tan = Math.tan(((cam.fov * Math.PI) / 180) / 2);
      const vis = H / Math.max(0.2, frame.h);
      const d = vis / (2 * tan);
      const visW = vis * cam.aspect;
      const cy = spot.y + H / 2 - (frame.y * vis) / 2 + 0.05;
      cam.position.set(spot.x, cy + Math.sin(t * 0.4) * 0.015, spot.z + d);
      target.set(spot.x - (frame.x * visW) / 2, cy, spot.z);
      cam.lookAt(target);
      yaw += yawVel * dt;
      yawVel *= Math.exp(-dt * 3.5);
      av.root.rotation.y = Math.PI + yaw + Math.sin(t * 0.35) * 0.06;
      av.update(dt, "idle", 0);
      focus.copy(spot);
    }
    world.update(dt, focus);
    buildings.update(dt, cam.position, render.night);
    buildings.setSnow?.(ENV.snow.value);
    render.update(dt, focus);
    render.render();
  };
  loop();

  return {
    shots: SHOTS.map(({ id, title, sub }) => ({ id, title, sub })),
    shot: () => (cur.kind === "shot" ? cur.i : want.kind === "shot" ? want.i : 0),
    setShot(i: number) {
      const n = ((i % SHOTS.length) + SHOTS.length) % SHOTS.length;
      want = { kind: "shot", i: n };
      if (same(cur, want)) t = 0;
    },
    setAuto(on: boolean) {
      auto = on;
    },
    showcase(look: AvatarLook | null, f?: ShowcaseFrame) {
      if (f) frame = f;
      if (!look) {
        if (want.kind === "show") want = { kind: "shot", i: cur.kind === "shot" ? cur.i : 0 };
        return;
      }
      const k = lookKey(look);
      if (!av) {
        av = createAvatar(look);
        av.root.position.copy(spot);
        av.root.traverse((m) => (m.castShadow = true));
        av.root.visible = cur.kind === "show";
        render.scene.add(av.root);
        yaw = -0.35;
      } else if (k !== avKey) av.setLook(look);
      avKey = k;
      if (want.kind !== "show") want = { kind: "show" };
    },
    turn(d: number) {
      yaw += d;
      yawVel = d * 30;
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (av) {
        render.scene.remove(av.root);
        av.dispose();
      }
      if (stage.owner === me) stage.owner = null;
      release();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------------------------

type Remote = { avatar: AvatarX; key: string; bubble: string | null; bubbleAt: number; emote: EmoteId | null; emoteAt: number };

let starting = 0; // games being started: their progress is the one to show

export async function startGame(host: HTMLElement, opts: GameOptions): Promise<Game> {
  starting++;
  try {
    return await openGame(host, opts);
  } finally {
    starting--;
  }
}

async function openGame(host: HTMLElement, opts: GameOptions): Promise<Game> {
  // usually the campus is already standing behind the menu: then only the player and campus life are left to add
  if (stageReady(opts.quality)) setLoad(0.8, "Finding your spot", false, true);
  const { stage, release } = await acquireStage(host, opts.quality, true);
  setLoad(0.8, "Finding your spot");
  const { canvas, render, world, buildings } = stage;
  const me = {};
  const standing = new Set(render.scene.children); // everything else in the scene is this session's
  await pause();

  const labels = createLabels(host);
  const card = createPersonCard(host, world);
  const cardOf = new Map<string, Person>(); // reused card entries, by person
  let cardHours = 12;
  const audio = createAudio();
  audio.setPlaces?.(ambPlaces(CAMPUS, CAMPUS_EXTRA.streams)); // lagoon, brook, Euclid and the fair, for the recorded ambience
  let roomBid: string | null = null, room: "pool" | "room" | null = null;
  const input = createInput(canvas);
  const player = createPlayer(render.scene, world, opts.look);
  const cam = createCameraRig(render.camera, world);
  // what this session adds stays out of sight until it is compiled and uploaded (see the end of this function)
  const hidden: ReturnType<typeof hide> = [];
  const tuck = () => void hidden.push(...hide(render.scene.children.filter((c) => !standing.has(c))));
  const life = await runSteps(createLife(render.scene, world, player, (look) => createAvatar(look)), tuck);
  render.scene.add(life.group);
  tuck();
  await pause();

  let name = opts.name;
  let look = opts.look;
  const net: NetPlus | null = opts.offline ? null : createNet({ name, look, testWorld: opts.testWorld });
  if (net) life.setSelfId(net.selfId);
  await pause();

  // Activities: bike, Spartan Dash, tag, nearby chat
  const bikes = createBikes(render.scene, world, player);
  const cars = createCars(render.scene, world, player, opts.quality);
  const swimFx = createSwimFx(world, opts.quality);
  // first-run "how do I ride" toast (once per browser)
  const RIDE_TIP_KEY = "cwru-ride-tip-v1", RIDE_TIP_MS = 20e3;
  const startedAt = performance.now();
  let rideTipDone = true;
  try {
    rideTipDone = localStorage.getItem(RIDE_TIP_KEY) === "1";
  } catch {
    rideTipDone = false;
  }
  tuck();
  await pause();
  const dash = createDash(render.scene, world, player);
  const tag = createTag(render.scene, () => net?.selfId ?? "", net ? (e) => net.send(e) : null, player);
  // Building interiors: walk in through a door (interiors.ts)
  const interiors = createInteriors({
    scene: render.scene,
    world,
    player,
    doors: (buildings.group.userData.doors ?? []) as KitDoor[],
    host,
    snapCamera: (y) => cam.snap(y, 0.2),
    ui: (k) => audio.ui(k),
    award: (n, s) => life.award(n, s),
    mkAvatar: (l) => createAvatar(l),
    outside: createOutsideView({ renderer: render.renderer, scene: render.scene, camera: render.camera, heightAt: world.heightAt }),
  });
  life.setActHook(() => interiors.actHook());
  life.setSpots((id, x, z) => {
    if (id === "dash") return dash.pad;
    let best: { x: number; z: number } | null = null, bd = Infinity;
    for (const r of bikes.racks.list) {
      const d = (r.x - x) ** 2 + (r.z - z) ** 2;
      if (d < bd && r.full.some(Boolean)) (bd = d), (best = r);
    }
    return best;
  });
  let chatMode: "campus" | "near" = "campus";
  let actBike = false; // Bike button in the UI: acts next frame
  let actBoard = false; // Board button in the UI
  let touchRide = false; // touch: the bike-or-skateboard pick is open
  const ix = createInteract(); // what E is for right now
  const rideMenu = createRideMenu(); // hold E: call a ride
  let actGiveUp = false; // hold-to-give-up button in the UI
  const ON: Record<DashMode, string> = { foot: "", skate: " on a skateboard", scooter: " on a scooter", bike: " on a bike" };
  const dashLine = (who: string, ms: number, mode: DashMode) => `${who} finished the Spartan Dash in ${fmtTime(ms / 1000)}${ON[mode] ?? ""}`;

  // Sky
  const o = skyOverrides();
  let hours = o.hours ?? clevelandHours();
  const hoursFixed = o.hours != null;
  let sky: Sky = seasonalSky();
  if (o.weather) sky.weather = o.weather;
  render.setTime(hours);
  render.setWeather(sky.weather);
  liveSky().then((s) => {
    if (!s) return;
    sky = { weather: o.weather ?? s.weather, temp: s.temp };
    render.setWeather(sky.weather);
    if (!o.weather) render.setGroundCover(groundSnow(s), groundWet(s));
  });

  // Players arrive on Freiberger Field, spread along the front of the fair so they don't stack.
  const sp = CAMPUS.spawn;
  // Travel: stand in the open within `spread` m of (x, z), facing (lx, lz).
  const land = (x: number, z: number, lx: number, lz: number, spread: number, pitch = 0.25) => {
    if (interiors.inside) interiors.exit();
    const a = Math.random() * Math.PI * 2;
    const p = findOpen(world, x + Math.cos(a) * spread, z + Math.sin(a) * spread, 0.6, 20);
    const yaw = Math.hypot(lx - p.x, lz - p.z) > 0.5 ? Math.atan2(-(lx - p.x), -(lz - p.z)) : player.state.yaw;
    player.teleport(p.x, p.z, yaw);
    cam.snap(yaw, pitch);
  };
  player.teleport(sp.x + (Math.random() - 0.5) * 13, sp.z + (Math.random() - 0.5) * 5, sp.yaw);
  cam.snap(sp.yaw, 0.25);

  // State
  let sens = 1;
  let invertY = false;
  let paused = false;
  let typing = false;
  let disposed = false;
  const chat: ChatLine[] = [];
  let chatId = 1;
  const remotes = new Map<string, Remote>();
  const names = new Map<string, string>();
  let myBubble: string | null = null;
  let myBubbleAt = 0;
  let zoneId = "";
  let zoneName = "Freiberger Field";

  const pushChat = (from: string, nm: string, text: string, near = false) => {
    chat.push({ id: chatId++, from, name: nm, text, at: Date.now(), ...(near ? { near: true } : {}) });
    if (chat.length > CHAT_KEEP) chat.splice(0, chat.length - CHAT_KEEP);
  };

  pushChat("system", "System", net ? "Welcome to campus! Press Enter to chat." : "Offline mode.");

  const bodyPool: Body[] = Array.from({ length: 5 }, () => ({ id: "me", x: 0, y: 0, z: 0, speed: 0 }));
  const bodies: Body[] = [];
  const addBody = (id: string, p: { x: number; y: number; z: number; speed: number }) => {
    const b = bodyPool[bodies.length];
    b.id = id;
    b.x = p.x;
    b.y = p.y;
    b.z = p.z;
    b.speed = p.speed;
    b.me = id === "me";
    bodies.push(b);
  };
  const route = (evs: GameEvent[]) => {
    for (const ev of evs) {
      audio.play(ev);
      switch (ev.t) {
        case "shake":
          cam.shake(ev.amount);
          break;
        case "hit":
          if (ev.me) {
            cam.shake(0.35);
            input.rumble(0.6, 0.2);
          }
          break;
        case "land":
          if (ev.speed > 7) cam.shake(Math.min(0.4, ev.speed * 0.03));
          break;
        case "splash":
          if (ev.k >= 0.3) life.splash(ev.x, player.swim.level || player.state.y, ev.z, Math.round(8 + 18 * ev.k));
          break;
        case "bike":
          if (ev.kind === "crash") {
            cam.shake(0.45);
            input.rumble(0.8, 0.25);
          } else if (ev.kind === "mount") {
            // riding steers relative to the camera: get it behind the rider so W means forward
            cam.swing(player.state.yaw);
          } else if (ev.kind === "bell" && !ev.far && net) net.send({ t: "bell", x: ev.x, z: ev.z });
          break;
        case "tag":
          if (ev.kind === "it" || ev.kind === "tagged") input.rumble(0.5, 0.15);
          if (ev.kind === "win") route(life.award(30, "tagWins"));
          else if (ev.kind === "lose") route(life.award(10, "tagRounds"));
          break;
        case "quest":
        case "level":
        case "toast":
        case "zone":
        case "place":
        case "coffee":
        case "squirrel":
        case "catch":
        case "bell":
          hudEvent(ev);
          break;
      }
    }
  };

  if (net) {
    net.onJoin = (id, nm, joined) => {
      names.set(id, nm);
      pushChat("system", "System", joined ? `${nm} joined campus` : `${nm} left`);
      audio.ui(joined ? "join" : "leave");
      // a newcomer starts with full racks: tell them which ones are not
      if (joined) for (const r of bikes.racks.snapshot()) net.send({ t: "rack", i: r.i, full: r.full });
      if (joined) for (const c of cars.snapshot()) net.send(c);
      if (!joined) {
        tag.onLeft(id);
        const r = remotes.get(id);
        if (r) {
          render.scene.remove(r.avatar.root);
          r.avatar.dispose();
          remotes.delete(id);
        }
      }
    };
    net.onEvent = (from, nm, ev: NetEvent) => {
      if (ev.t === "chat") {
        pushChat(from, nm, ev.text);
        if (from !== "system") {
          const r = remotes.get(from);
          if (r) {
            r.bubble = ev.text;
            r.bubbleAt = performance.now();
          }
          audio.ui("chat");
        }
        return;
      }
      if (ev.t === "emote") {
        const r = remotes.get(from);
        if (r) {
          r.emote = ev.emote;
          r.emoteAt = performance.now();
        }
        return;
      }
      if (ev.t === "look") return;
      if (ev.t === "near") {
        // nearby chat: only shown if they really are close (they picked us by distance too)
        const p = net.players().get(from);
        const ps = player.state;
        if (!p || Math.hypot(p.x - ps.x, p.z - ps.z) > NEAR_CHAT_M + 5) return;
        pushChat(from, nm, ev.text, true);
        const r = remotes.get(from);
        if (r) {
          r.bubble = ev.text;
          r.bubbleAt = performance.now();
        }
        audio.ui("chat");
        return;
      }
      if (ev.t === "bell") {
        const ps = player.state;
        if (Math.hypot(ev.x - ps.x, ev.z - ps.z) < 30) audio.play({ t: "bike", kind: "bell", x: ev.x, z: ev.z, far: true });
        return;
      }
      if (ev.t === "car") {
        cars.apply(from, ev);
        return;
      }
      if (ev.t === "rack") {
        bikes.racks.apply(ev.i, ev.full);
        return;
      }
      if (ev.t === "dash") {
        pushChat("system", "System", dashLine(nm, ev.ms, ev.mode ?? (ev.bike ? "bike" : "foot")));
        return;
      }
      if (ev.t === "tagInvite" || ev.t === "tagReply" || ev.t === "tagJoin" || ev.t === "tagState" || ev.t === "tagHit" || ev.t === "tagLeave" || ev.t === "tagEnd") {
        tag.onNet(from, ev);
        return;
      }
      route(life.onNet(from, ev));
    };
  }

  // Resize
  const resize = () => {
    if (stage.owner !== me) return; // not on screen yet
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    render.resize(w, h);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  // Game object
  const game: Game & { setSensitivity(s: number): void; setInvertY(on: boolean): void } = {
    onHud: null,
    onChatFocus: null,
    onMenu: null,
    onMap: null,
    sendChat(text: string) {
      const clean = cleanChat(text);
      if (!clean) return;
      if (chatMode === "near") {
        // nearby chat: only players within NEAR_CHAT_M get it
        const ps = player.state;
        const ids: string[] = [];
        if (net) {
          const wait = net.chatWait();
          if (wait > 0) {
            pushChat("system", "System", `Slow down: wait ${Math.ceil(wait / 1000)} s.`);
            return;
          }
          for (const p of net.players().values()) if (Math.hypot(p.x - ps.x, p.z - ps.z) <= NEAR_CHAT_M) ids.push(p.id);
          if (ids.length) net.sendTo(ids, { t: "near", text: clean });
        }
        pushChat("me", name, clean, true);
        if (!ids.length) pushChat("system", "System", `Nobody within ${NEAR_CHAT_M} m heard that. Enter talks to all of campus.`);
        myBubble = clean;
        myBubbleAt = performance.now();
        return;
      }
      if (net) {
        const wait = net.chatWait();
        if (wait > 0) {
          pushChat("system", "System", `Slow down: wait ${Math.ceil(wait / 1000)} s.`);
          return;
        }
        net.send({ t: "chat", text: clean });
      }
      pushChat("me", name, clean);
      myBubble = clean;
      myBubbleAt = performance.now();
    },
    setTyping(on: boolean) {
      typing = on;
      if (!on) chatMode = "campus";
      input.setEnabled(!on && !paused);
    },
    setLook(l: AvatarLook, n: string) {
      look = l;
      name = n;
      player.setLook(l);
      net?.setProfile(n, l);
    },
    async setMic(on: boolean) {
      if (!net) return false;
      if (!on) {
        net.voice.disable();
        return false;
      }
      return net.voice.enable();
    },
    setPaused(on: boolean) {
      paused = on;
      input.setEnabled(!on && !typing);
    },
    setQuality(q: Quality) {
      render.setQuality(q);
    },
    setVolume(v: number) {
      audio.setVolume(v);
    },
    emote(e: EmoteId) {
      player.setAnimOverride(e);
      net?.send({ t: "emote", emote: e });
    },
    travel(id: string) {
      const z = world.zone(id);
      if (!z) return;
      // a building's center is inside its walls: land on the nearest path instead
      const p = z.kind === "quad" || z.kind === "park" ? z : anchorNear(world, z.x, z.z, Math.max(60, z.r * 2));
      land(p.x, p.z, z.x, z.z, 3);
    },
    goTo(id: string) {
      const q = id === "quest" ? life.quest()?.target : null;
      // a tour place (also when the quest is about one): stand back and look at it
      for (const t of TOUR) {
        const s = life.tourPoint(t.id);
        if (!s || (q ? Math.hypot(s.x - q.x, s.z - q.z) > 1 : t.id !== id)) continue;
        const c = t.zone ? world.zone(t.zone) : null;
        return land(s.x, s.z, t.look?.[0] ?? c?.x ?? s.x, t.look?.[1] ?? c?.z ?? s.z, 1, 0);
      }
      if (q) return land(q.x, q.z, q.x, q.z, 4);
      const p = net?.players().get(id);
      if (p) land(p.x, p.z, p.x, p.z, 3);
    },
    guide(id: string | null) {
      life.guideTo(id);
    },
    show() {
      const t = life.quest()?.target;
      if (t) cam.swing(Math.atan2(-(t.x - player.state.x), -(t.z - player.state.z)));
    },
    act(cmd: ActivityCmd) {
      switch (cmd.t) {
        case "bike":
          actBike = true;
          touchRide = false;
          rideMenu.used("bike");
          break;
        case "board":
          actBoard = true;
          touchRide = false;
          rideMenu.used("skate");
          break;
        case "rideMenu":
          touchRide = !touchRide;
          hudAt = 0;
          break;
        case "tagAccept":
          tag.accept();
          break;
        case "tagDecline":
          tag.decline();
          break;
        case "dashStart":
          if (interiors.inside) interiors.exit();
          dash.start();
          cam.snap(player.state.yaw, 0.25);
          break;
        case "dashQuit":
          dash.quit();
          break;
        case "giveUp":
          actGiveUp = cmd.down;
          break;
      }
    },
    touch: {
      setTouchStick: (x, y) => input.setTouchStick(x, y),
      setTouchButton: (b, d) => input.setTouchButton(b, d),
    },
    setSensitivity(s: number) {
      sens = s;
      input.setLookSettings(s, invertY);
    },
    setInvertY(on: boolean) {
      invertY = on;
      input.setLookSettings(sens, on);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      interiors.dispose();
      tag.dispose();
      bikes.dispose();
      cars.dispose();
      dash.dispose();
      net?.leave();
      for (const r of remotes.values()) {
        render.scene.remove(r.avatar.root);
        r.avatar.dispose();
      }
      remotes.clear();
      life.dispose();
      cam.dispose();
      player.dispose();
      input.dispose();
      labels.dispose();
      card.dispose();
      audio.dispose();
      if (stage.owner === me) {
        stage.owner = null;
        stage.reset();
      }
      host.style.transition = host.style.opacity = "";
      release();
      if (process.env.NODE_ENV !== "production") delete (window as unknown as { __cwru?: unknown }).__cwru;
    },
  };

  // Scratch
  const focus = new THREE.Vector3();
  const tagPos = new THREE.Vector3();
  const dots: MapDot[] = [];
  let hudAt = 0;
  let raf = 0;
  let last = performance.now();
  let hoursTick = 0;

  const loop = () => {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    render.pace(now - last);
    const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
    last = now;

    input.update();
    const st = input.state;
    if (st.menu) game.onMenu?.();
    if (!paused && !typing) {
      if (st.chat) {
        chatMode = "campus";
        game.onChatFocus?.();
      } else if (st.nearChat) {
        chatMode = "near";
        game.onChatFocus?.();
      }
      if (st.map) game.onMap?.();
      if (st.emote && !player.riding) game.emote(st.emote);
    }

    // Activities that read input before the player moves
    if (actBike) {
      if (!paused && !typing) st.bike = true;
      actBike = false;
    }
    if (actBoard) {
      if (!paused && !typing) st.board = true;
      actBoard = false;
    }
    // E goes to one thing: what you face, closest first (interact.ts). Everything that uses E offers it here.
    const pressE = st.interact;
    const at = player.state;
    ix.begin(at.x, at.z, at.yaw, cam.yaw);
    const padPrompt = dash.prompt();
    if (padPrompt) ix.offer("dash", padPrompt, dash.pad.x, dash.pad.z, player.riding ? 0.05 : 0.5);
    if (!interiors.inside && !cars.driving) for (const o of bikes.offers()) ix.offer("ride", o.label, o.x, o.z, o.bias, o);
    if (!interiors.inside && !player.riding) for (const o of cars.offers(at.grounded && !dash.frozen && at.stunned <= 0)) ix.offer("car", o.label, o.x, o.z, o.bias, o);
    if (!player.riding && !cars.driving) {
      const door = interiors.offer();
      if (door) ix.offer("door", interiors.prompt() ?? "", door.x, door.z, 0.75);
      for (const o of life.offers(at.held)) ix.offer("life", o.label, o.x, o.z, o.bias, o);
      for (const p of (net ? net.players() : NO_PLAYERS).values())
        if (Math.hypot(p.x - at.x, p.z - at.z) < 3 && Math.abs(p.y - at.y) < 2) ix.offer("wave", `Wave to ${p.name}`, p.x, p.z, 1.3, p);
    }
    const ePick = ix.pick();
    const eFor = ePick ? ePick.who : "";
    life.take(eFor === "life" ? (ePick!.ref as LifeOffer) : null);
    if (pressE && eFor === "wave") game.emote("wave");
    // held with nothing in front: call a bike or skateboard
    const canCall = !interiors.inside && !player.riding && !dash.frozen && at.grounded && at.stunned <= 0 && !player.crawling && at.anim !== "sit" && !cars.driving;
    if (!canCall) touchRide = false;
    const wasMenu = rideMenu.open ? rideMenu.pick : "";
    const call = rideMenu.update(dt, st, pressE && !ePick, canCall);
    if ((rideMenu.open ? rideMenu.pick : "") !== wasMenu) hudAt = 0; // show it now, not at the next 10 Hz tick
    if (call === "bike") st.bike = true;
    else if (call === "skate") st.board = true;
    if (call) rideMenu.used(call);
    if (interiors.inside) st.bike = st.board = false; // no riding indoors

    input.setClaimH(dash.holdsH || tag.playing);
    st.interact = pressE && eFor === "dash";
    route(dash.update(dt, st, player.vehicle, actGiveUp));
    const fin = dash.takeFinish();
    if (fin) {
      net?.send({ t: "dash", ms: fin.ms, bike: fin.bike, mode: fin.mode });
      pushChat("system", "System", dashLine(name, fin.ms, fin.mode));
      route(life.award(dash.takeXp(), "dashes"));
      route(life.note("dash"));
    }
    if (dash.frozen) {
      st.moveX = 0;
      st.moveY = 0;
      st.jump = false;
    }
    st.interact = pressE && eFor === "ride";
    route(bikes.update(dt, st, false, eFor === "ride" ? (ePick!.ref as RideOffer).use : undefined));
    if (net) for (const r of bikes.racks.drain()) net.send({ t: "rack", i: r.i, full: r.full });
    st.interact = pressE && eFor === "car";
    const carThr = st.moveY;
    const carEvs = cars.update(dt, st, net ? net.players() : NO_PLAYERS, life.people(), eFor === "car" ? (ePick!.ref as CarOffer) : undefined);
    for (const e of carEvs) if (e.t === "bike" || e.t === "ride") e.car = true; // a car's door, horn and knocks, not a bike's
    route(carEvs);
    if (net) for (const c of cars.drain()) net.send(c);
    if (cars.driving) {
      // driving: no jabs, grabs, emotes or jumps (Space is the handbrake)
      st.grab = false;
      st.emote = null;
      st.primary = false;
      st.jump = false;
    }
    if (player.riding) {
      // riding: no jabs, grabs or emotes
      st.grab = false;
      st.emote = null;
      const held = player.state.held;
      if (held !== "frisbee" && held !== "snowball") st.primary = false;
    }

    // Time of day: follow the real clock (once a minute).
    hoursTick += dt;
    if (!hoursFixed && hoursTick > 30) {
      hoursTick = 0;
      hours = clevelandHours();
      render.setTime(hours);
    }

    // Player + camera
    route(player.update(dt, st, cam.yaw));
    bikes.pose();
    st.interact = pressE && eFor === "door" && !player.riding && !cars.driving;
    route(interiors.update(dt, st)); // doors, exits, indoor stations
    const ps = player.state;
    cam.setFocusHeight(cars.driving ? 1.7 : player.crawling ? 0.7 : player.swim.on ? 1.3 : 1.45);
    cam.setMinDistance(cars.driving ? 8 : 0);
    if (cars.driving) cam.update(dt, cars.focus, st, cars.speed < -0.5 ? cars.yaw + Math.PI : cars.yaw, Math.abs(cars.speed) > 0.5);
    else cam.update(dt, player.position, st, ps.yaw, ps.speed > 0.3);
    if (cars.driving) audio.ride?.("car", cars.speed, true, Math.abs(carThr));
    else audio.ride?.(player.vehicle, player.riding ? Math.abs(player.bike.v) : 0, player.bike.grounded);

    // Network
    const rp: ReadonlyMap<string, RemotePlayer> = net ? net.players() : NO_PLAYERS;
    route(swimFx.update(player, rp)); // ripples round swimmers, splashes when others jump in
    if (net) {
      net.sendState({ x: ps.x, y: ps.y, z: ps.z, yaw: ps.yaw, speed: ps.speed, anim: ps.anim, held: ps.held, veh: player.vehicle });
      net.voice.setListener(ps.x, ps.y + 1.6, ps.z, cam.yaw);
      for (const p of rp.values()) {
        let r = remotes.get(p.id);
        const k = lookKey(p.look);
        if (!r) {
          const avatar = createAvatar(p.look);
          render.scene.add(avatar.root);
          r = { avatar, key: k, bubble: null, bubbleAt: 0, emote: null, emoteAt: 0 };
          remotes.set(p.id, r);
        } else if (r.key !== k) {
          r.avatar.setLook(p.look);
          r.key = k;
        }
        const a = r.avatar;
        a.root.position.set(p.x, p.y, p.z);
        a.root.rotation.y = p.yaw;
        a.root.rotation.x = a.root.rotation.z = 0; // a rider's lean is set by bikes.syncRemotes below
        a.setSitHeight(0); // a driver's seat is set by cars.syncRemotes below
        a.setHeld(p.held);
        a.setVoice(p.talking ? 0.5 + 0.5 * Math.abs(Math.sin(now * 0.02)) : 0);
        a.update(dt, p.anim, p.speed);
        a.root.visible = interiors.sameSpace(p.x, p.y, p.z); // inside vs outside buildings
      }
      bikes.syncRemotes(dt, rp, (id, roll, pitch, dy) => {
        const r = remotes.get(id);
        if (!r) return;
        r.avatar.root.rotation.set(pitch, r.avatar.root.rotation.y, roll, "YXZ");
        r.avatar.root.position.y += dy;
      });
      cars.syncRemotes(dt, rp, (id, s) => {
        const r = remotes.get(id);
        if (!r || !s) return;
        r.avatar.root.position.set(s.x, s.y, s.z);
        r.avatar.root.rotation.set(s.pitch, s.yaw, s.roll, "YXZ");
        r.avatar.setSitHeight(0.28);
      });
      for (const [id, r] of remotes) {
        if (!rp.has(id)) {
          render.scene.remove(r.avatar.root);
          r.avatar.dispose();
          remotes.delete(id);
        }
      }
    }

    // Tag (after remotes moved)
    route(tag.update(dt, st, rp, (!!st.giveUp || actGiveUp) && !dash.holdsH));

    // Campus life
    st.interact = pressE && eFor === "life" && !player.riding;
    route(life.update(dt, { player: ps, input: st, hours, weather: sky.weather, remotes: rp }));
    if (net) for (const ev of life.drainOutgoing()) net.send(ev);

    // Zone
    const z = world.zoneAt(ps.x, ps.z);
    if (z && z.id !== zoneId) {
      zoneId = z.id;
      zoneName = z.name;
      route([{ t: "zone", id: z.id, name: z.name }]);
    }

    // World + render
    focus.set(ps.x, ps.y, ps.z);
    // who is pushing through branches and hedges: you and the nearest others
    bodies.length = 0;
    addBody("me", ps);
    for (const p of rp.values()) if (bodies.length < 5 && Math.hypot(p.x - ps.x, p.z - ps.z) < 30) addBody(p.id, p);
    route(world.brush.update(dt, bodies));
    world.update(dt, focus);
    buildings.update(dt, render.camera.position, render.night);
    buildings.setSnow?.(ENV.snow.value);
    render.update(dt, focus);
    render.render();

    // Look at someone: a card with what they are up to (their floating name steps aside for it)
    cardHours = hours;
    card.begin();
    for (const p of rp.values()) {
      if (Math.hypot(p.x - ps.x, p.z - ps.z) > 16 || !remotes.get(p.id)?.avatar.root.visible) continue;
      let c = cardOf.get(p.id);
      if (!c) {
        const id = p.id;
        const line = () => {
          const q = net?.players().get(id);
          return q ? playerDoing({ anim: q.anim, veh: q.veh }, interiors.inside ? "" : (world.zoneAt(q.x, q.z)?.name ?? "")) : "";
        };
        cardOf.set(id, (c = { key: id, name: "", x: 0, y: 0, z: 0, h: 1.8, line, tip: "", met: false }));
      }
      c.name = p.name;
      c.x = p.x;
      c.y = p.y;
      c.z = p.z;
      c.h = remotes.get(p.id)!.avatar.height;
      card.add(c);
    }
    if (interiors.inside) for (const c of interiors.people()) card.add(c);
    else
      for (const n of life.people()) {
        if (!n.visible || Math.hypot(n.x - ps.x, n.z - ps.z) > 16) continue;
        let c = cardOf.get(n.key);
        if (!c) cardOf.set(n.key, (c = { key: n.key, name: "", x: 0, y: 0, z: 0, h: 1.8, line: () => doing(n, life.people(), cardHours), tip: "", met: false }));
        c.name = n.name;
        c.x = n.x;
        c.y = n.y;
        c.z = n.z;
        c.h = n.avatar.height * n.avatar.root.scale.y - (n.anim === "sit" ? 0.45 : 0);
        c.met = n.met;
        c.tip = n.role === "spartie" || n.role === "perform" || n.role === "club" || n.role === "barista" ? "" : tipFor(n.seed);
        card.add(c);
      }
    // a person E is about always has the card
    const eWho = ix.now?.who === "life" ? ((ix.now.ref as LifeOffer).npc?.key ?? "") : ix.now?.who === "wave" ? (ix.now.ref as RemotePlayer).id : "";
    card.update(dt, render.camera, ps, host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight, eWho, player.riding || rideMenu.open || touchRide || typing || paused);

    // Labels
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    if (myBubble && now - myBubbleAt > BUBBLE_MS) myBubble = null;
    tagPos.set(ps.x, ps.y + player.avatar.height + 0.35, ps.z);
    if (myBubble) labels.set("me", tagPos, name, { bubble: myBubble, level: life.progress().level, talking: !!net?.voice.on && net.voice.selfLevel() > 0.08 });
    for (const p of rp.values()) {
      const dx = p.x - ps.x, dz = p.z - ps.z;
      if (dx * dx + dz * dz > REMOTE_LABEL_D * REMOTE_LABEL_D) continue;
      const r = remotes.get(p.id);
      if (!r || !r.avatar.root.visible) continue;
      if (r.bubble && now - r.bubbleAt > BUBBLE_MS) r.bubble = null;
      tagPos.set(p.x, p.y + r.avatar.height + 0.35, p.z);
      labels.set(p.id, tagPos, card.on === p.id ? "" : p.name, { bubble: r.bubble, talking: p.talking });
    }
    if (interiors.inside) for (const t of interiors.npcTags(12)) labels.set(t.key, t.pos, card.on === t.key ? "" : t.name, { bubble: t.bubble, npc: true });
    else {
      for (const t of life.npcTags(10)) labels.set(t.key, t.pos, card.on === t.key ? "" : t.name, { bubble: t.bubble, npc: true });
      for (const t of bikes.racks.tags(ps.x, ps.z, 36)) labels.set(t.key, t.pos, t.name, { npc: true });
    }
    labels.commit(render.camera, w, h);

    // Ambience
    let crowd = 0;
    for (const p of rp.values()) {
      const dx = p.x - ps.x, dz = p.z - ps.z;
      if (dx * dx + dz * dz < 900) crowd++;
    }
    if (!interiors.inside) roomBid = room = null;
    else if (roomBid === null) {
      const inf = interiors.info(); // once per visit: which room tone
      roomBid = inf.bid ?? "";
      room = /natatorium|pool|veale/i.test(`${inf.title ?? ""} ${inf.theme ?? ""}`) ? "pool" : "room";
    }
    audio.setAmbience({ hours: render.hours, weather: render.weather, zone: interiors.inside ? null : zoneId || null, crowd: Math.min(1, crowd / 8 + 0.15), x: ps.x, z: ps.z, inside: interiors.inside, room });

    // HUD at 10 Hz
    if (now - hudAt >= HUD_MS && game.onHud) {
      hudAt = now;
      dots.length = 0;
      dots.push({ id: "me", x: ps.x, z: ps.z, yaw: ps.yaw, name, kind: "me" });
      const talking: string[] = [];
      const people: NonNullable<HudState["people"]> = [{ name, me: true }];
      for (const p of rp.values()) {
        dots.push({ id: p.id, x: p.x, z: p.z, yaw: p.yaw, name: p.name, kind: "player" });
        if (p.talking) talking.push(p.name);
        people.push({ name: p.name });
      }
      // bike racks and scooter docks with something in them (drawn under the people)
      for (const r of bikes.racks.list) {
        if (!r.full.some(Boolean)) continue;
        dots.push({ id: `rack${r.i}`, x: r.x, z: r.z, name: r.kind === "scooter" ? `${r.name} scooters` : `${r.name} bikes`, kind: r.kind });
      }
      const q = life.quest();
      let quest: HudState["quest"] = null;
      if (q) {
        let dist: number | null = null;
        let bearing: number | null = null;
        if (q.target) {
          const dx = q.target.x - ps.x, dz = q.target.z - ps.z;
          dist = Math.hypot(dx, dz);
          // yaw convention: 0 faces -z, CCW positive
          bearing = Math.atan2(-dx, -dz) - cam.yaw;
          bearing = Math.atan2(Math.sin(bearing), Math.cos(bearing));
          dots.push({ id: "quest", x: q.target.x, z: q.target.z, name: q.title, kind: "quest" });
        }
        quest = { ...q, dist, bearing };
      }
      const K =
        st.device === "gamepad"
          ? { use: "X", ride: "Hold X", bell: "L3", tag: "D-pad ←", hold: "Hold D-pad ↓" }
          : st.device === "touch"
            ? { use: "Use", ride: "Ride", bell: "Bell", tag: "Tag", hold: "Hold" }
            : { use: "E", ride: "Hold E", bell: "Q", tag: "T", hold: "Hold H" };
      const bh = bikes.hud();
      const chips: ActivityHud["chips"] = [];
      if (cars.driving) chips.push({ key: K.use, label: Math.abs(cars.speed) > 1 ? "Stop and get out" : "Get out", act: "off" }, { key: K.bell, label: "Horn", act: "bell" });
      else if (bh.riding) {
        // at a dock or the dash pad E does something else, and the prompt says so
        if (ix.now?.who === "ride" && (ix.now.ref as RideOffer).use === "off") chips.push({ key: K.use, label: ix.now.label, act: "off" });
        if (bh.kind !== "skate") chips.push({ key: K.bell, label: "Bell", act: "bell" });
      } else if (canCall && !rideMenu.open && (st.device === "touch" || now - startedAt > 65_000)) chips.push({ key: K.ride, label: "Bike or skateboard", act: "ride" });
      let near: ActivityHud["bike"]["near"] = null;
      if (bh.near && !interiors.inside) {
        const dx = bh.near.x - ps.x, dz = bh.near.z - ps.z;
        let b = Math.atan2(-dx, -dz) - cam.yaw;
        b = Math.atan2(Math.sin(b), Math.cos(b));
        near = { kind: bh.near.kind, name: bh.near.name, dist: bh.near.dist, free: bh.near.free, other: bh.near.other, bearing: b };
      }
      // one-time tip, once they have had a moment to look around
      if (!rideTipDone && !interiors.inside && performance.now() - startedAt > RIDE_TIP_MS) {
        rideTipDone = true;
        try {
          localStorage.setItem(RIDE_TIP_KEY, "1");
        } catch {
          /* private mode: shows again next time */
        }
        const pad = st.device === "gamepad", touch = st.device === "touch";
        hudEvent({
          t: "toast",
          icon: "🛴",
          text: touch
            ? "Tap Ride to call a bike or skateboard"
            : `Hold ${pad ? "X" : "E"} to call a bike or skateboard`,
        });
      }
      const ta = tag.action(rp);
      if (ta) chips.push({ key: K.tag, label: ta, act: "tag" });
      if (dash.holdsH) chips.push({ key: K.hold, label: "Give up", act: "hold" });
      else if (tag.playing) chips.push({ key: K.hold, label: "Leave tag", act: "hold" });
      const dh = dash.hud();
      let dashHud: ActivityHud["dash"] = null;
      if (dh) {
        let bearing: number | null = null;
        if (dh.target) {
          const dx = dh.target.x - ps.x, dz = dh.target.z - ps.z;
          bearing = Math.atan2(-dx, -dz) - cam.yaw;
          bearing = Math.atan2(Math.sin(bearing), Math.cos(bearing));
          if (dh.phase === "run" || dh.phase === "count") dots.push({ id: "dash", x: dh.target.x, z: dh.target.z, name: dh.checks[dh.next]?.name ?? "Spartan Dash", kind: "quest" });
        }
        dashHud = { phase: dh.phase, count: dh.count, t: dh.t, next: dh.next, dist: dh.dist, bearing, checks: dh.checks, best: dh.best, bike: dh.bike, mode: dh.mode, giveUp: dh.giveUp, result: dh.result };
      }
      const th = tag.hud(rp);
      const act: ActivityHud = {
        car: cars.driving ? { speed: cars.speed } : null,
        bike: { riding: bh.riding, parkedNear: bh.parkedNear, speed: bh.speed, kind: bh.kind, near },
        chatMode,
        dash: dashHud,
        tag: th,
        chips,
        ride: { open: rideMenu.open || touchRide, pick: rideMenu.pick },
        hold: dash.holdsH ? (dashHud?.giveUp ?? 0) : tag.leaving,
      };
      // one prompt: what E does, or with nothing for E what R or F does (getting off is in the key chips)
      const e = ix.now;
      const getOff = (e?.who === "ride" && (e.ref as RideOffer).use === "off") || (e?.who === "car" && (e.ref as CarOffer).use === "out");
      game.onHud({
        act,
        zone: interiors.title ?? zoneName,
        online: net ? net.online() : 1,
        status: net ? net.status : "offline",
        prompt: rideMenu.open || touchRide ? null : e && !getOff ? { key: K.use, label: e.label } : player.riding ? null : life.prompt(),
        quest,
        progress: life.progress(),
        chat: chat.slice(),
        dots: dots.slice(),
        me: { x: ps.x, z: ps.z, yaw: ps.yaw, camYaw: cam.yaw },
        mic: { on: !!net?.voice.on, level: net?.voice.selfLevel() ?? 0 },
        talking,
        people,
        clock: clock(hours),
        weather: sky.weather,
        temp: sky.temp,
        stamina: ps.stamina,
        held: ps.held,
        device: st.device,
        swim: player.swim.on || player.swim.wade > 0.3 ? { on: player.swim.on, wade: !player.swim.on, climb: player.swim.canClimb() } : player.swim.canDive() ? { on: false, wade: false, climb: false, dive: true } : null,
      });
    }
  };

  // Compile and upload what this session added, out of sight, then take the stage over from the title fly-over.
  {
    const mine = render.scene.children.filter((c) => !standing.has(c));
    tuck();
    await warm(render, opts.quality, mine, (k) => setLoad(0.8 + 0.2 * k, "Finding your spot"), hidden);
  }
  stage.owner = me;
  stage.moveTo(host);
  canvas.style.opacity = "1";
  // the scene is ready now: show it at once rather than cross-fading from an empty layer
  host.style.transition = "none";
  host.style.opacity = "1";
  resize();
  cam.snap(sp.yaw, 0.25);
  last = performance.now();
  loop();
  setLoad(1, "Ready", true);

  if (process.env.NODE_ENV !== "production") {
    (window as unknown as { __cwru?: unknown }).__cwru = { render, world, player, cam, life, net, input, labels, remotes, game, bikes, cars, dash, tag, interiors, ix, card, rideMenu, chatMode: () => chatMode, chatLines: () => chat, THREE, wheelStance };
  }

  return game;
}
