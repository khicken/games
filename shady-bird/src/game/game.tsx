"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SETTINGS, VISION, type Hello, type MapId, type PublicState } from "../shared/contracts";
import { createSound, type Sound, type SoundName } from "../audio/sound";
import { createVoice, type Voice } from "../audio/voice";
import { JobPanel } from "../jobs/index";
import { MAPS } from "../maps/index";
import { createInterp } from "../net/interp";
import { connect } from "../net/link";
import { connectLocal } from "../net/local";
import { RoleChip } from "../ui/badge";
import { Hud } from "../ui/hud";
import { Key, Press, useKey, useTouch } from "../ui/kit";
import { Lobby } from "../ui/lobby";
import { MapOverlay } from "../ui/map";
import { MimicPicker, TroubleMenu } from "../ui/menus";
import { bindSound } from "../ui/sound";
import { OverScreen } from "../ui/over";
import type { ContextAction } from "../ui/props";
import { Bagged, Reveal } from "../ui/reveal";
import { Result, Roost } from "../ui/roost";
import { HintChip, Toasts, useHint, type HintId } from "../ui/toasts";
import type { BuildScene } from "./contracts";
import { createInput, type Action, type Input } from "./input";
import { createSession, type Hud as HudState, type Session } from "./session";
import type { ViewWithStats } from "./view-core";

const SCENES: Record<MapId, () => Promise<BuildScene>> = {
  sf: () => import("../maps/sf-scene").then((m) => m.buildSf),
  ny: () => import("../maps/ny-scene").then((m) => m.buildNy),
  sr: () => import("../maps/sr-scene").then((m) => m.buildSr),
};
// One 3D view for the page. It is made behind the menu, so a click on "Create room" has no 3D work to do.
type Stage = { sound: Sound; host: HTMLDivElement; canvas: HTMLCanvasElement; view: Promise<ViewWithStats>; map: MapId | null };
let stage: Stage | null = null;
function getStage(): Stage {
  if (stage) return stage;
  const host = document.createElement("div");
  host.className = "sp-world";
  const canvas = host.appendChild(document.createElement("canvas"));
  document.body.prepend(host);
  const view = import("./view").then((m) => m.createView(canvas, matchMedia("(pointer: coarse)").matches ? "low" : "high"));
  const sound = createSound();
  bindSound(sound);
  return (stage = { sound, host, canvas, view, map: null });
}
async function showMap(id: MapId) {
  const st = getStage();
  if (st.map === id) return;
  st.map = id;
  const [view, build] = await Promise.all([st.view, SCENES[id]()]);
  if (st.map === id) view.loadMap(MAPS[id], build);
}
// The page calls this after the menu shows.
export function preload(map: MapId = DEFAULT_SETTINGS.map) {
  // The first audio context takes the browser about 100 ms. Make it now. It stays silent until the click.
  showMap(map).catch(() => {}).then(() => getStage().sound.unlock());
}

const TALK_NEAR = 4, TALK_FAR = VISION.cuckoo; // m, how voices fade in play
const MAP_CARDS = Object.values(MAPS);

// The lobby shows before the server answers. The server state replaces this one.
const firstState = (h: Hello): PublicState => ({
  code: h.code, phase: "lobby", phaseEnd: null, host: 0, settings: DEFAULT_SETTINGS,
  players: [{ slot: 0, name: h.name, look: h.look, bot: false, online: true, alive: true, gone: null, waiting: false, voted: false, voice: false }],
  jobsDone: 0, jobsTotal: 0, trouble: null, meeting: null, result: null, over: null, fixedBy: [],
});

export type GameProps = { hello: Hello; practice: boolean; onExit(why: string | null): void };
type Open = "mimic" | "trouble" | "map" | null;

export function Game({ hello, practice, onExit }: GameProps) {
  const root = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [mic, setMic] = useState(false);
  const micOn = useRef(false);
  micOn.current = mic;
  const [talking, setTalking] = useState<number[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const game = useRef<{ session: Session; sound: Sound; input: Input; voice: Voice | null; view: ViewWithStats | null } | null>(null);
  const action = useRef<(a: Action) => void>(() => {});
  const exit = useRef(onExit);
  exit.current = onExit;

  useEffect(() => {
    const st = getStage();
    const el = st.canvas;
    root.current!.prepend(st.host);
    const { sound } = st;
    sound.unlock();
    const input = createInput(el);
    let dead = false;
    let view: ViewWithStats | null = null;
    let raf = 0;
    const at = new Map<number, { x: number; z: number }>();
    const session = createSession({
      hello, maps: MAPS, connect: practice ? connectLocal : connect, interp: createInterp(), onHud: setHud,
      hooks: {
        sound: (name, p) => sound.play(name as SoundName, p),
        act: (slot, a) => view?.act(slot, a),
        puff: (x, z, kind) => view?.puff(x, z, kind),
        shake: (n) => view?.shake(n),
        welcome: () => { if (micOn.current) game.current?.session.send({ t: "voice", on: true }); },
        signal: (from, data) => game.current?.voice?.signal(from, data),
      },
    });
    const g = (game.current = { session, sound, input, voice: null as Voice | null, view: null as ViewWithStats | null });
    const off = input.on((a) => action.current(a));
    const gesture = () => sound.unlock();
    addEventListener("pointerdown", gesture);
    addEventListener("keydown", gesture);

    st.view.then((v) => {
      if (dead) return;
      view = g.view = v;
      v.resize();
    }).catch((e) => { console.error(e); if (!dead) setNote("This browser cannot show 3D graphics."); });

    let map: MapId | null = null;
    const stick = { x: 0, z: 0 };
    let last = performance.now();
    let visible = false;
    let f: ReturnType<Session["update"]> | null = null;
    let warned = false;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
      last = t;
      try {
        input.read(stick);
        f = session.update(dt, stick);
        sound.setListener(session.pos.x, session.pos.z);
        const s = session.hud.state;
        if (g.voice && s) {
          const far = s.phase === "play" && !!session.hud.me?.alive;
          at.clear();
          for (const b of f.birds) at.set(b.slot, b);
          for (const p of s.players) {
            const b = at.get(p.slot);
            const d = b ? Math.hypot(b.x - session.pos.x, b.z - session.pos.z) : Infinity;
            g.voice.setGain(p.slot, far ? Math.max(0, Math.min(1, (TALK_FAR - d) / (TALK_FAR - TALK_NEAR))) : 1);
          }
        }
      } catch (e) {
        // Draw anyway, so that the picture does not freeze.
        if (!warned) console.warn("[game] frame", e);
        warned = true;
      }
      const s = session.hud.state;
      if (!view) return;
      // A guest waits for the real map. The host starts with the default map at once.
      const want = s?.settings.map ?? (hello.create ? DEFAULT_SETTINGS.map : null);
      if (want && want !== map) {
        map = want;
        sound.setAmbience(want);
        showMap(want).catch(() => setNote("The map did not load. Reload the page."));
      }
      if (f && map && s?.phase !== "meeting" && s?.phase !== "result" && s?.phase !== "over") view.render(dt, t / 1000, f);
      if (!visible && view.stats.ready) { visible = true; setShown(true); }
    };
    raf = requestAnimationFrame(loop);
    try { if (sessionStorage.getItem("shady-bird-test")) Object.assign(window, { sp: g }); } catch {}

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      off();
      removeEventListener("pointerdown", gesture);
      removeEventListener("keydown", gesture);
      session.dispose(); input.dispose(); sound.setAmbience(null); sound.setTension(0); g.voice?.dispose();
      document.body.prepend(st.host);
      game.current = null;
    };
  }, [hello, practice]);

  const g = game.current;
  const state = hud?.state ?? null;
  const me = hud?.me ?? null;
  const you = hud?.you ?? 0;
  const phase = state?.phase;
  const map = MAPS[state?.settings.map ?? "sf"];
  const play = phase === "play" && !!me;
  const job = play ? hud!.job : null;
  const now = useCallback(() => game.current?.session.now() ?? Date.now(), []);
  const pos = useCallback(() => game.current?.session.pos ?? { x: 0, z: 0 }, []);
  const leave = useCallback((why: string | null = null) => exit.current(why), []);
  const close = useCallback(() => setOpen(null), []);

  // The role badge flies in from the start card, not after each meeting.
  const fromCard = useRef(false);
  if (phase === "reveal") fromCard.current = true;
  else if (phase !== "play") fromCard.current = false;
  // A bird that waits has no role yet, and the end screen must not name one for it.
  const chip = (className?: string) => me && state && <RoleChip className={className} state={state} you={you} me={me} out={hud!.out} />;

  const bye = hud?.bye;
  useEffect(() => { if (bye) leave(`${bye}.`.replace("..", ".")); }, [bye, leave]);
  useEffect(() => { setOpen(null); }, [phase, me?.alive]);
  const locked = !!open || !!job || (phase !== undefined && phase !== "play" && phase !== "lobby");
  useEffect(() => { game.current?.input.setLocked(locked); }, [locked, hud === null]);
  const crisis = play && state!.trouble?.kind === "crisis";
  useEffect(() => { game.current?.sound.setTension(crisis ? 1 : 0); }, [crisis]);
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(null), 4000); return () => clearTimeout(t); } }, [note]);

  // ---------- voice ----------
  const joined = !!hud && hud.you >= 0;
  const alive = me?.alive ?? true;
  // Connect only the pairs where one microphone is on.
  const peers = state && joined
    ? state.players.filter((p) => p.slot !== you && !p.bot && p.online && !(play && (p.waiting || me!.waiting)) && (mic || p.voice) && (phase === "lobby" || phase === "over" || p.alive === alive)).map((p) => p.slot).join()
    : "";
  useEffect(() => {
    const g = game.current;
    if (!g || !joined || practice || (!g.voice && !peers && !mic)) return;
    g.voice ??= createVoice({
      me: you,
      send: (to, data) => g.session.send({ t: "signal", to, data }),
      onSpeaking: (slot, on) => setTalking((q) => (on ? [...new Set([...q, slot])] : q.filter((s) => s !== slot))),
      onFailed: () => setNote("Voice does not work on this network."),
    });
    g.voice.setPeers(peers ? peers.split(",").map(Number) : []);
  }, [peers, joined, you, mic, practice]);
  const toggleMic = async () => {
    const g = game.current;
    if (!g || !joined) return;
    if (practice) return setNote("Bots cannot hear you.");
    if (mic) { g.voice?.disable(); setMic(false); g.session.send({ t: "voice", on: false }); return; }
    g.voice ??= createVoice({
      me: you,
      send: (to, data) => g.session.send({ t: "signal", to, data }),
      onSpeaking: (slot, on) => setTalking((q) => (on ? [...new Set([...q, slot])] : q.filter((s) => s !== slot))),
      onFailed: () => setNote("Voice does not work on this network."),
    });
    if (await g.voice.enable()) { setMic(true); g.session.send({ t: "voice", on: true }); }
    else setNote("The browser blocked your microphone.");
  };

  // ---------- actions ----------
  const { hint, done } = useHint(useMemo<HintId[]>(() => {
    if (!play || locked || !me!.alive) return [];
    const list: HintId[] = ["move"];
    if (hud!.ctx?.kind === "fix") list.unshift("fix");
    if (me!.role === "cuckoo") { if (hud!.bagTarget !== null && now() >= me!.bagAt) list.unshift("bag"); if (now() >= me!.troubleAt && !state!.trouble) list.push("trouble"); if (now() >= me!.mimicAt && !me!.hatch) list.push("mimic"); }
    else list.push("map");
    return list;
  }, [play, locked, me, hud, now]));
  const cuckoo = play && me!.role === "cuckoo" && me!.alive;
  const show = (what: Exclude<Open, null>, ready: boolean) => {
    if (!ready) return g?.sound.play("deny");
    done(what);
    setOpen((o) => (o === what ? null : what));
  };
  const act = (a: Action) => {
    const s = game.current?.session;
    if (!s) return;
    if (a === "mic") return void toggleMic();
    if (a === "esc") { setOpen(null); s.closeJob(); return; }
    if (!play) return;
    if (a === "use") { if (hud!.ctx?.kind === "fix") done("fix"); s.use(); }
    else if (a === "use-up") s.useUp();
    else if (a === "map") { if (!job) show("map", true); }
    else if (!cuckoo) return;
    else if (a === "bag") { done("bag"); s.bag(); }
    else if (a === "mimic") show("mimic", now() >= me!.mimicAt && !me!.hatch);
    else if (a === "trouble") show("trouble", now() >= me!.troubleAt && !state!.trouble);
  };
  action.current = act;
  const walked = play && !!hint && hint.id === "move";
  useEffect(() => {
    if (!walked) return;
    const from = { ...pos() };
    const t = setInterval(() => { const p = pos(); if (Math.hypot(p.x - from.x, p.z - from.z) > 3) done("move"); }, 300);
    return () => clearInterval(t);
  }, [walked, pos, done]);

  let context: ContextAction | null = null;
  if (play && hud!.ctx) {
    const c = hud!.ctx;
    const wait = c.kind === "bell" ? Math.ceil((me!.bellAt - now()) / 1000) : 0;
    context = { kind: c.kind, label: c.label, off: c.kind !== "bell" ? undefined : me!.bellLeft < 1 ? "You already called your meeting" : state!.trouble?.kind === "crisis" ? "Fix the emergency first" : wait > 0 ? `You can call a meeting in ${wait} s` : undefined, progress: c.kind === "fix" ? hud!.fixing : undefined };
  }
  const seed = useMemo(() => Math.floor(Math.random() * 1e9), [job?.id]);
  const live = talking.filter((s) => s !== you);
  const lobby = state ?? (hello.create ? firstState(hello) : null);
  const send = (m: Parameters<Session["send"]>[0]) => game.current?.session.send(m);

  return (
    <div ref={root} className={`sp-root sp-stage ${shown ? "on" : ""}`}>
      {!lobby && <p className="sp-plate sp-joining" role="status">Joining {hello.code}</p>}
      {lobby?.phase === "lobby" && (
        <Lobby state={lobby} you={hud && hud.you >= 0 ? hud.you : 0} conn={hud?.status ?? "connecting"} maps={MAP_CARDS}
          link={practice ? undefined : `${location.origin}${location.pathname}?room=${lobby.code}`}
          onSettings={(settings) => send({ t: "settings", settings })} onStart={() => send({ t: "start" })} onKick={(slot) => send({ t: "kick", slot })}
          onLook={(m) => send({ t: "look", ...m })} onLeave={() => leave()} />
      )}
      {phase === "reveal" && me && <Reveal state={state!} you={you} me={me} now={now} />}
      {play && (
        <Hud state={state!} you={you} me={me!} map={map} now={now} conn={hud!.status} mic={mic} talking={me!.alive ? undefined : live}
          context={context} bagTarget={cuckoo ? hud!.bagTarget : null} mimic={hud!.mimic} out={hud!.out ?? undefined} intro={fromCard.current} chat={hud!.chat.filter((c) => c.ghost)}
          onUse={() => act("use")} onUseEnd={() => act("use-up")} onBag={() => act("bag")} onMimic={() => act("mimic")} onTrouble={() => act("trouble")}
          onMap={() => act("map")} onMic={() => act("mic")} onChat={(t) => g?.session.say(t)} />
      )}
      {play && !me!.alive && hud!.out === "bagged" && performance.now() - hud!.outAt < 3000 && <Bagged by={state!.players.find((p) => p.slot === hud!.outBy)} badge={chip()} />}
      {play && me!.hatch && <Hops off={!!open} hatch={me!.hatch} map={map} onHop={(id) => g?.session.hop(id)} />}
      {play && open === "map" && <MapOverlay map={map} me={me} state={state!} badge={chip()} pos={pos} onClose={close} onLeave={() => leave()} />}
      {cuckoo && open === "mimic" && <MimicPicker state={state!} you={you} badge={chip()} onClose={close} onPick={(slot) => { send({ t: "mimic", slot }); g?.sound.play("mimic"); close(); }} />}
      {cuckoo && open === "trouble" && <TroubleMenu map={map} badge={chip()} onClose={close} onPick={(kind) => { send({ t: "trouble", kind }); close(); }} />}
      {job && <JobPanel key={job.id} kind={job.kind} label={job.label} prop={job.prop} seed={seed} onDone={() => g?.session.finishJob()} onClose={() => g?.session.closeJob()} />}
      {phase === "meeting" && <Roost state={state!} you={you} badge={chip("in-roost")} now={now} chat={hud!.chat} mic={mic} talking={live} onVote={(slot) => { send({ t: "vote", slot }); g?.sound.play("vote"); }} onChat={(t) => g?.session.say(t)} onMic={() => act("mic")} />}
      {phase === "result" && <Result state={state!} you={you} badge={chip("in-result")} />}
      {phase === "over" && state!.over && <OverScreen state={state!} over={state!.over} you={you} role={me && !me.waiting ? me.role : null} badge={chip()} onAgain={() => send({ t: "again" })} onLeave={() => leave()} />}
      <Toasts items={[...(hud?.toast ? [{ ...hud.toast, tone: "info" as const }] : []), ...(note ? [{ id: -1, text: note, tone: "bad" as const }] : [])]} />
      <HintChip hint={hint} onDone={done} />
    </div>
  );
}

// In a hatch: the places that this hatch leads to.
function Hops({ off, hatch, map, onHop }: { off: boolean; hatch: string; map: (typeof MAPS)[MapId]; onHop(id: string): void }) {
  const touch = useTouch();
  const links = map.hatches.find((h) => h.id === hatch)?.links ?? [];
  useKey((e) => { const id = links[Number(e.key) - 1]; if (id && !off) onHop(id); });
  const place = (id: string) => {
    const h = map.hatches.find((q) => q.id === id)!;
    return map.zones.find((z) => h.x >= z.x0 && h.x <= z.x1 && h.z >= z.z0 && h.z <= z.z1)?.name ?? id;
  };
  return <nav className="sp-hops" aria-label="Hatches">{links.map((id, i) => <Press key={id} className="sp-btn dark" onPress={() => onHop(id)}>{!touch && <Key>{i + 1}</Key>}{place(id)}</Press>)}</nav>;
}
