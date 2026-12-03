// CWRU Simulator: the integration layer. Owns the one requestAnimationFrame loop.
// Builds render + world + buildings + player + camera + input + life + net + audio + labels,
// routes GameEvents, and pushes HudState to React at 10 Hz.

import * as THREE from "three";
import { hudEvent } from "../ui/toasts";
import { createAudio } from "./audio";
import { createAvatar, type AvatarX } from "./avatar";
import { createBuildings } from "./buildings";
import { createCameraRig } from "./camera";
import type {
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
import { CAMPUS } from "./data/campus";
import { createInput } from "./input";
import { createLabels } from "./labels";
import { createLife } from "./life";
import { cleanChat, createNet, type NetPlus } from "./net";
import { createPlayer } from "./player";
import { createRender } from "./render";
import { ENV } from "./render-env";
import { createWorld } from "./world";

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

type Sky = { weather: Weather; temp: number };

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
      "https://api.open-meteo.com/v1/forecast?latitude=41.504&longitude=-81.608&current=temperature_2m,weather_code&temperature_unit=fahrenheit",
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
    return { weather, temp };
  } catch {
    return null;
  }
}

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

function makeCanvas(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none";
  canvas.tabIndex = 0;
  host.appendChild(canvas);
  return canvas;
}

function lookKey(l: AvatarLook) {
  return JSON.stringify(l);
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

// ---------------------------------------------------------------------------------------------
// Title backdrop: the real campus with a slow fly-over of the Case Quad.
// ---------------------------------------------------------------------------------------------

export async function startBackdrop(host: HTMLElement): Promise<{ dispose(): void; online?: () => number }> {
  const canvas = makeCanvas(host);
  const quality: Quality = window.innerWidth < 900 ? "low" : "medium";
  const render = createRender(canvas, quality);
  await nextFrame();
  const world = createWorld(render.scene, CAMPUS, quality);
  const buildings = createBuildings(render.scene, world, quality) as ReturnType<typeof createBuildings> & { setSnow?(s: number): void };
  const o = skyOverrides();
  render.setTime(o.hours ?? clevelandHours());
  const sky = seasonalSky();
  render.setWeather(o.weather ?? sky.weather);
  liveSky().then((s) => {
    if (s && !o.weather) render.setWeather(s.weather);
  });

  const resize = () => {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    render.resize(w, h);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  const focus = new THREE.Vector3();
  const spawn = CAMPUS.spawn;
  let raf = 0;
  let last = performance.now();
  let t = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    t += dt;
    const a = t * 0.035 + 0.6;
    focus.set(spawn.x, world.heightAt(spawn.x, spawn.z), spawn.z - 30);
    const r = 115;
    render.camera.position.set(focus.x + Math.sin(a) * r, focus.y + 42 + Math.sin(t * 0.09) * 6, focus.z + Math.cos(a) * r);
    render.camera.lookAt(focus.x, focus.y + 8, focus.z);
    world.update(dt, focus);
    buildings.update(dt, render.camera.position, render.night);
    buildings.setSnow?.(ENV.snow.value);
    render.update(dt, focus);
    render.render();
  };
  loop();

  return {
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      buildings.dispose();
      world.dispose();
      render.dispose();
      canvas.remove();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------------------------

type Remote = { avatar: AvatarX; key: string; bubble: string | null; bubbleAt: number; emote: EmoteId | null; emoteAt: number };

export async function startGame(host: HTMLElement, opts: GameOptions): Promise<Game> {
  const canvas = makeCanvas(host);
  let quality = opts.quality;
  const render = createRender(canvas, quality);
  await nextFrame();
  const world = createWorld(render.scene, CAMPUS, quality);
  await nextFrame();
  const buildings = createBuildings(render.scene, world, quality) as ReturnType<typeof createBuildings> & { setSnow?(s: number): void };
  await nextFrame();

  const labels = createLabels(host);
  const audio = createAudio();
  const input = createInput(canvas);
  const player = createPlayer(render.scene, world, opts.look);
  const cam = createCameraRig(render.camera, world);
  const life = createLife(render.scene, world, player, (look) => createAvatar(look));
  render.scene.add(life.group);

  let name = opts.name;
  let look = opts.look;
  const net: NetPlus | null = opts.offline ? null : createNet({ name, look, room: opts.room });
  if (net) life.setSelfId(net.selfId);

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
  });

  // Spawn on the Case Quad, a little scattered so players don't stack.
  const sp = CAMPUS.spawn;
  const jitter = () => (Math.random() - 0.5) * 6;
  player.teleport(sp.x + jitter(), sp.z + jitter(), sp.yaw);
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
  let zoneName = "Case Quad";

  const pushChat = (from: string, nm: string, text: string) => {
    chat.push({ id: chatId++, from, name: nm, text, at: Date.now() });
    if (chat.length > CHAT_KEEP) chat.splice(0, chat.length - CHAT_KEEP);
  };

  pushChat("system", "System", net ? "Welcome to campus! Press Enter to chat." : "Offline mode.");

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
        case "quest":
        case "level":
        case "toast":
        case "zone":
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
      if (!joined) {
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
      route(life.onNet(from, ev));
    };
  }

  // Resize
  const resize = () => {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    render.resize(w, h);
  };
  resize();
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
      quality = q;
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
      player.teleport(z.x + jitter() * 0.5, z.z + jitter() * 0.5, player.state.yaw);
      cam.snap(player.state.yaw, 0.25);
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
      audio.dispose();
      buildings.dispose();
      world.dispose();
      render.dispose();
      canvas.remove();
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
    const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
    last = now;

    input.update();
    const st = input.state;
    if (st.menu) game.onMenu?.();
    if (!paused && !typing) {
      if (st.chat) game.onChatFocus?.();
      if (st.map) game.onMap?.();
      if (st.emote) game.emote(st.emote);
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
    const ps = player.state;
    cam.setFocusHeight(player.crawling ? 0.7 : 1.45);
    cam.update(dt, player.position, st, ps.yaw, ps.speed > 0.3);

    // Network
    const rp: ReadonlyMap<string, RemotePlayer> = net ? net.players() : NO_PLAYERS;
    if (net) {
      net.sendState({ x: ps.x, y: ps.y, z: ps.z, yaw: ps.yaw, speed: ps.speed, anim: ps.anim, held: ps.held });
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
        a.setHeld(p.held);
        a.setVoice(p.talking ? 0.5 + 0.5 * Math.abs(Math.sin(now * 0.02)) : 0);
        a.update(dt, p.anim, p.speed);
      }
      for (const [id, r] of remotes) {
        if (!rp.has(id)) {
          render.scene.remove(r.avatar.root);
          r.avatar.dispose();
          remotes.delete(id);
        }
      }
    }

    // Campus life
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
    world.update(dt, focus);
    buildings.update(dt, render.camera.position, render.night);
    buildings.setSnow?.(ENV.snow.value);
    render.update(dt, focus);
    render.render();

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
      if (!r) continue;
      if (r.bubble && now - r.bubbleAt > BUBBLE_MS) r.bubble = null;
      tagPos.set(p.x, p.y + r.avatar.height + 0.35, p.z);
      labels.set(p.id, tagPos, p.name, { bubble: r.bubble, talking: p.talking });
    }
    for (const t of life.npcTags(24)) labels.set(t.key, t.pos, t.name, { bubble: t.bubble, npc: true });
    labels.commit(render.camera, w, h);

    // Ambience
    let crowd = 0;
    for (const p of rp.values()) {
      const dx = p.x - ps.x, dz = p.z - ps.z;
      if (dx * dx + dz * dz < 900) crowd++;
    }
    audio.setAmbience({ hours, weather: sky.weather, zone: zoneId || null, crowd: Math.min(1, crowd / 8 + 0.15) });

    // HUD at 10 Hz
    if (now - hudAt >= HUD_MS && game.onHud) {
      hudAt = now;
      dots.length = 0;
      dots.push({ id: "me", x: ps.x, z: ps.z, yaw: ps.yaw, name, kind: "me" });
      const talking: string[] = [];
      for (const p of rp.values()) {
        dots.push({ id: p.id, x: p.x, z: p.z, yaw: p.yaw, name: p.name, kind: "player" });
        if (p.talking) talking.push(p.name);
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
      game.onHud({
        zone: zoneName,
        online: net ? net.online() : 1,
        room: net ? net.room : "offline",
        status: net ? net.status : "offline",
        prompt: life.prompt(),
        quest,
        progress: life.progress(),
        chat: chat.slice(),
        dots: dots.slice(),
        me: { x: ps.x, z: ps.z, yaw: ps.yaw, camYaw: cam.yaw },
        mic: { on: !!net?.voice.on, level: net?.voice.selfLevel() ?? 0 },
        talking,
        clock: clock(hours),
        weather: sky.weather,
        temp: sky.temp,
        stamina: ps.stamina,
        held: ps.held,
        device: st.device,
      });
    }
  };
  loop();

  if (process.env.NODE_ENV !== "production") {
    (window as unknown as { __cwru?: unknown }).__cwru = { render, world, player, cam, life, net, input, labels, remotes, game };
  }

  return game;
}
