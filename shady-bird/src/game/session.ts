import {
  COLORS, FLAG, REACH, TICK_HZ, TIMES, VISION,
  type ClientMsg, type GameEvent, type Hello, type Link, type LinkHandlers, type MapDef, type MapId, type Panel, type Pose, type PrivateState, type PublicState, type ServerMsg, type Station,
} from "../shared/contracts";
import { dist, sees, solidOf } from "../shared/physics";
import type { ViewBird, ViewFrame, ViewMarker } from "./contracts";
import { walk } from "./walk";

export type Ctx =
  | { kind: "report"; label: string }
  | { kind: "fix"; label: string; panel: string }
  | { kind: "job"; label: string; station: Station }
  | { kind: "bell"; label: string }
  | { kind: "hatch"; label: string; id: string }
  | null;
export type Chat = { id: number; slot: number; text: string; ghost: boolean };
export type Hud = {
  status: "connecting" | "open" | "retry" | "closed";
  bye: string | null;
  you: number;
  state: PublicState | null;
  me: PrivateState | null;
  ctx: Ctx;
  bagTarget: number | null;
  fixing: number; // 0..1
  job: Station | null;
  mimic: { as: number; until: number } | null;
  out: "bagged" | "sent" | null; // how this player left the game
  chat: Chat[];
  outBy: number | null; // who bagged this player
  outAt: number; // performance.now() at that moment
  toast: { id: number; text: string } | null;
  now: number; // server ms, for countdowns
};
export type SessionHooks = {
  sound(name: string, opts?: { x?: number; z?: number; voice?: number }): void;
  act(slot: number, a: "peck" | "flap" | "bag" | "startle" | "cheer"): void;
  puff(x: number, z: number, kind: "feathers" | "poof" | "sparkle"): void;
  shake(n: number): void;
  signal(from: number, data: unknown): void;
  welcome(): void; // connected, or connected again
};
export type Interp = { push(now: number, poses: Pose[]): void; sample(t: number): readonly Pose[]; readonly delay?: number };
type Clock = { serverNow(): number };

// The rules of the client, without React and without three.js. One instance for each room visit.
export function createSession(o: {
  hello: Hello;
  maps: Record<MapId, MapDef>;
  connect(hello: Hello, h: LinkHandlers): Link & Clock;
  interp: Interp;
  hooks: SessionHooks;
  onHud(h: Hud): void;
}) {
  const { hooks } = o;
  const me = { x: 0, z: 0, yaw: 0 };
  const step = { x: 0, z: 0 };
  const bodies = new Map<number, { slot: number; x: number; z: number }>();
  const disguise = new Map<number, number>();
  const speeds = new Map<number, { x: number; z: number; v: number }>();
  let placed = false;
  let sendT = 0;
  let hudT = 0;
  let uid = 0;
  let speed = 0;
  let stepT = 0;
  let fixPanel: string | null = null;
  let fixAt = 0;
  let fixStill = false; // the stick was let go after the fix began, so a new push cancels
  let jobAt = 0;
  let shut: { x: number; z: number } | null = null; // where an unsolved job was closed
  let dirty = true;
  let lastPhase = "";
  let lastTick = -1;
  let toastT: ReturnType<typeof setTimeout> | null = null;
  const hud: Hud = { status: "connecting", bye: null, you: -1, state: null, me: null, ctx: null, bagTarget: null, fixing: 0, job: null, mimic: null, out: null, outBy: null, outAt: 0, chat: [], toast: null, now: Date.now() };

  const map = () => o.maps[hud.state?.settings.map ?? "sf"];
  const toast = (text: string) => {
    hud.toast = { id: ++uid, text };
    dirty = true;
    if (toastT) clearTimeout(toastT);
    toastT = setTimeout(() => { hud.toast = null; dirty = true; }, 2600);
  };
  const send = (m: ClientMsg) => link.send(m);
  // The room keeps the hammer up at a closed job until this bird moves, so report movement until it does. After a
  // step, report the truth: "moving" on a bird that stands still makes others see it overshoot.
  const flags = () => (speed > 0 || (shut && performance.now() - jobAt < 20_000 && me.x === shut.x && me.z === shut.z) ? FLAG.moving : 0) | (spirit() ? FLAG.ghost : 0);
  // The room checks the distance, so it must know where this bird is now, not 50 ms ago.
  const act = (m: ClientMsg) => {
    if (!hud.me?.hatch) link.pos(me.x, me.z, me.yaw, flags());
    send(m);
  };
  const stopFix = () => {
    if (!fixPanel) return;
    const panel = fixPanel;
    const off = () => send({ t: "fix", panel, on: false });
    // The room finishes on its next tick, so a release on a full ring waits for that.
    if (hud.fixing >= 1) setTimeout(() => { if (!fixPanel) off(); }, 150);
    else off();
    fixPanel = null;
    hud.fixing = 0;
    dirty = true;
  };
  const spirit = () => !!hud.me && !hud.me.alive;
  const roams = () => hud.state?.phase === "lobby" || hud.state?.phase === "play";

  const react = (a: "startle" | "flap") => { for (const b of frame.birds) hooks.act(b.slot, a); };
  // A bird sounds like it looks, so a disguise changes the voice too. Never pick a voice by who the bird is.
  const voiceOf = (slot: number) => hud.state?.players.find((p) => p.slot === (disguise.get(slot) ?? slot))?.look.color;

  function onState(s: PublicState) {
    const prev = hud.state;
    hud.state = s;
    if (s.phase !== lastPhase || prev?.settings.map !== s.settings.map) {
      if (s.phase !== "play") { hud.job = null; stopFix(); }
      if (s.phase === "meeting") { hooks.sound(s.meeting?.body == null ? "bell" : "report"); hud.chat = []; }
      if (s.phase === "result" && s.result?.out != null) hooks.sound("sentAway");
      if (s.phase === "reveal" || s.phase === "lobby") { bodies.clear(); hud.chat = []; hud.out = null; }
      if (s.phase === "lobby") hud.me = null;
      if (s.phase === "over" && s.over) hooks.sound(s.over.winner === (hud.me?.role ?? "flock") ? "win" : "lose");
      if (s.phase !== "play") { disguise.clear(); hud.mimic = null; }
      if (s.phase === "result" && s.result?.out === hud.you) hud.out = "sent";
      lastPhase = s.phase;
    }
    if (s.trouble && !prev?.trouble) hooks.sound("trouble");
    // The whole town hears about an emergency and its end, so every bird reacts, whoever it is.
    if (s.trouble && prev && !prev.trouble) react("startle");
    if (!s.trouble && prev?.trouble && s.phase === "play") { react("flap"); hooks.sound("fixed"); const who = s.fixedBy.map((i) => s.players.find((p) => p.slot === i)?.name).filter(Boolean); toast(who.length ? `${who.join(" and ")} fixed the emergency.` : "Emergency fixed."); }
    if (prev && s.players.length > prev.players.length) hooks.sound("join");
  }

  function onEvent(ev: GameEvent) {
    switch (ev.e) {
      case "place": me.x = ev.x; me.z = ev.z; placed = true; break;
      case "body": bodies.set(ev.body.slot, ev.body); break;
      case "clearBodies": bodies.clear(); break;
      case "bagged":
        if (ev.by !== null) hooks.act(ev.by, "bag");
        hooks.puff(ev.x, ev.z, "feathers");
        hooks.sound("bag", ev);
        if (ev.slot === hud.you) { hooks.shake(0.5); hud.job = null; hud.out = "bagged"; hud.outBy = ev.by; hud.outAt = performance.now(); }
        break;
      case "disguise":
        if (ev.as === null) disguise.delete(ev.slot);
        else disguise.set(ev.slot, ev.as);
        if (ev.slot === hud.you) hud.mimic = ev.as === null ? null : { as: ev.as, until: link.serverNow() + TIMES.mimic * 1000 };
        { const p = ev.slot === hud.you ? me : speeds.get(ev.slot); if (p) hooks.puff(p.x, p.z, "poof"); }
        break;
      case "hatch": hooks.puff(ev.x, ev.z, "poof"); hooks.sound("hatch", ev); break;
      case "jobOk": hooks.sound("jobDone"); hooks.puff(me.x, me.z, "sparkle"); break;
      case "refused": hooks.sound("deny"); toast(ev.why); break;
    }
  }

  const link = o.connect(o.hello, {
    status(s) { hud.status = s; dirty = true; },
    snap(now, poses) { o.interp.push(now, poses); },
    msg(m: ServerMsg) {
      dirty = true;
      if (m.t === "welcome") {
        // Whatever this tab knew before the connection was lost can be out of date. The room sends it again.
        bodies.clear(); disguise.clear();
        hud.job = hud.mimic = fixPanel = null;
        hud.fixing = 0;
        hud.you = m.you;
        onState(m.state);
        const mine = m.state.players.find((p) => p.slot === m.you);
        if (mine && !placed && mine.look.color !== o.hello.look.color) toast(`${COLORS[o.hello.look.color]?.name ?? "That color"} is taken, so you are ${COLORS[mine.look.color].name}.`);
        hooks.welcome();
        if (!placed) { const p = map().spawns[m.you % map().spawns.length]; me.x = p.x; me.z = p.z; } }
      else if (m.t === "state") onState(m.state);
      else if (m.t === "me") hud.me = m.me;
      else if (m.t === "ev") onEvent(m.ev);
      else if (m.t === "chat") { hud.chat = [...hud.chat.slice(-59), { id: ++uid, slot: m.slot, text: m.text, ghost: m.ghost }]; hooks.sound("coo", { voice: voiceOf(m.slot) }); }
      else if (m.t === "signal") hooks.signal(m.from, m.data);
      else if (m.t === "bye") hud.bye = m.why;
      // A hidden tab draws no frames, but its microphone must still stop when its bird is bagged.
      if (document.hidden && (m.t === "state" || m.t === "me" || m.t === "bye")) { hud.now = link.serverNow(); o.onHud({ ...hud }); }
    },
  });

  const panels = (): Panel[] => {
    const t = hud.state?.trouble;
    return t ? map().troubles[t.kind].panels.filter((p) => !t.fixed.includes(p.id)) : [];
  };
  const nearest = <T extends { x: number; z: number }>(list: Iterable<T>): T | null => {
    let best: T | null = null;
    let d = REACH - 0.1;
    for (const p of list) { const q = dist(me, p); if (q < d) { d = q; best = p; } }
    return best;
  };
  let faking = false; // the cuckoo pretends to work until it moves
  let fakeAt = 0; // the room shows that work for 20 s
  const pecks = new Map<number, number>();
  const peck = (slot: number) => {
    const t = performance.now();
    if (t < (pecks.get(slot) ?? 0)) return;
    pecks.set(slot, t + 1300);
    hooks.act(slot, "peck");
  };
  const myJob = (id: string) => hud.me?.jobs.some((j) => j.station === id && !j.done);

  function context(): Ctx {
    const s = hud.state;
    if (!s || s.phase !== "play" || !hud.me) return null;
    if (hud.me.hatch) return { kind: "hatch", label: "Leave hatch", id: hud.me.hatch };
    if (!spirit()) {
      if (nearest(bodies.values())) return { kind: "report", label: "Report" };
      const p = nearest(panels());
      if (p) return { kind: "fix", label: p.label, panel: p.id };
    }
    if (hud.me.role === "flock") {
      const j = nearest(map().stations.filter((k) => myJob(k.id)));
      if (j) return { kind: "job", label: j.label, station: j };
    }
    if (spirit()) return null;
    const h = hud.me.role === "cuckoo" ? nearest(map().hatches) : null;
    if (h) return { kind: "hatch", label: "Use hatch", id: h.id };
    const fake = hud.me.role === "cuckoo" && !faking ? nearest(map().stations.filter((k) => myJob(k.id))) : null;
    if (fake) return { kind: "job", label: "Pretend to work", station: fake };
    if (dist(me, map().bell) < REACH) return { kind: "bell", label: "Call a meeting" };
    return null;
  }

  function use() {
    const c = context();
    if (!c) return;
    if (c.kind === "report" || c.kind === "bell" || c.kind === "hatch") hooks.sound("click");
    if (c.kind === "report") act({ t: "report" });
    else if (c.kind === "bell") act({ t: "bell" });
    else if (c.kind === "hatch") act({ t: "hatch", to: hud.me?.hatch ? null : c.id });
    else if (c.kind === "job" && hud.me?.role === "cuckoo") { faking = true; fakeAt = performance.now(); act({ t: "jobStart", station: c.station.id }); toast("The others see you work for 20 s, or until you move."); }
    else if (c.kind === "job") { shut = null; act({ t: "jobStart", station: c.station.id }); hud.job = c.station; jobAt = performance.now(); hooks.sound("jobOpen"); }
    else if (c.kind === "fix") { fixPanel = c.panel; fixAt = performance.now(); fixStill = false; act({ t: "fix", panel: c.panel, on: true }); }
    dirty = true;
  }

  const frame: ViewFrame = { birds: [], bodies: [], markers: [], me, vision: VISION.flock, unlimited: true, trouble: null, next: null };

  return {
    send,
    hud,
    use,
    useUp: stopFix,
    bag() {
      if (hud.bagTarget === null || !hud.me || link.serverNow() < hud.me.bagAt) return hooks.sound("deny");
      hooks.act(hud.you, "bag"); // feedback on the press; the server decides
      act({ t: "bag", slot: hud.bagTarget });
    },
    hop(to: string) { send({ t: "hatch", to }); },
    finishJob() {
      // The server refuses a job faster than jobMin, so a quick player's result waits for the rest of that time.
      // The window stays until then, so that the bird is still at the station.
      const station = hud.job?.id;
      if (!station) return;
      const wait = jobAt + TIMES.jobMin * 1000 + 60 - performance.now();
      setTimeout(() => {
        if (hud.state?.phase === "play") send({ t: "jobDone", station });
        if (hud.job?.id === station) { hud.job = null; dirty = true; }
      }, Math.max(0, wait));
    },
    closeJob() { if (hud.job) shut = { x: me.x, z: me.z }; hud.job = null; dirty = true; },
    say(text: string) { if (text.trim()) send({ t: "chat", text: text.trim().slice(0, 120) }); },
    pos: me,
    now: () => link.serverNow(),

    // stick is the input direction, length 0 to 1. Returns the frame for the 3D view.
    update(dt: number, stick: { x: number; z: number }): ViewFrame {
      const s = hud.state;
      const now = link.serverNow();
      const free = s && roams() && !hud.job && !hud.me?.hatch && !fixPanel;
      const len = Math.hypot(stick.x, stick.z);
      speed = 0;
      if (fixPanel) {
        if (len <= 0.3) fixStill = true;
        else if (fixStill) stopFix();
      }
      if (free && len > 0.1) {
        speed = s.settings.speed * Math.min(1, len);
        step.x = (stick.x / len) * speed * dt;
        step.z = (stick.z / len) * speed * dt;
        const x = me.x, z = me.z;
        if (spirit()) {
          const b = map().bounds;
          me.x = Math.max(b.x0, Math.min(b.x1, me.x + step.x));
          me.z = Math.max(b.z0, Math.min(b.z1, me.z + step.z));
        } else walk(solidOf(map()), me, step.x, step.z);
        const target = Math.atan2(stick.x, stick.z);
        const turn = Math.atan2(Math.sin(target - me.yaw), Math.cos(target - me.yaw));
        me.yaw += turn * Math.min(1, dt * 18);
        if ((stepT += Math.hypot(me.x - x, me.z - z)) > 0.95) { stepT = 0; if (!spirit()) hooks.sound("step", me); }
      }
      if ((sendT += dt) >= 1 / TICK_HZ) {
        sendT = Math.min(sendT - 1 / TICK_HZ, 1 / TICK_HZ);
        if (s && roams()) link.pos(me.x, me.z, me.yaw, flags());
      }
      if (fixPanel) {
        hud.fixing = Math.min(1, (performance.now() - fixAt) / (TIMES.fixHold * 1000));
        if (!panels().some((p) => p.id === fixPanel)) stopFix();
      }

      // Birds
      const birds: ViewBird[] = frame.birds;
      birds.length = 0;
      if (s) {
        const lookOf = (slot: number) => s.players.find((p) => p.slot === (disguise.get(slot) ?? slot));
        const add = (slot: number, x: number, z: number, yaw: number, v: number, ghost: boolean, busy: boolean) => {
          const p = lookOf(slot);
          if (p) birds.push({ slot, name: p.name, look: p.look, x, z, yaw, speed: v, spirit: ghost, me: slot === hud.you, mate: !!hud.me?.mates.includes(slot), busy });
        };
        for (const p of o.interp.sample(now)) {
          if (p.slot === hud.you || p.flags & FLAG.hidden) continue;
          const q = speeds.get(p.slot) ?? { x: p.x, z: p.z, v: 0 };
          if (dt > 0) q.v += (Math.min(12, Math.hypot(p.x - q.x, p.z - q.z) / dt) - q.v) * Math.min(1, dt * 12);
          q.x = p.x; q.z = p.z;
          speeds.set(p.slot, q);
          add(p.slot, p.x, p.z, p.yaw, q.v, !!(p.flags & FLAG.ghost), !!(p.flags & FLAG.busy));
          if (p.flags & FLAG.busy) peck(p.slot);
        }
        if (speed > 0 || s.phase !== "play" || performance.now() - fakeAt > 20_000) faking = false;
        if (faking) peck(hud.you);
        if (hud.you >= 0 && !hud.me?.hatch) add(hud.you, me.x, me.z, me.yaw, speed, spirit(), faking);
      }

      // The nearest pigeon that the cuckoo can bag now
      let target: number | null = null;
      if (hud.me?.role === "cuckoo" && hud.me.alive && s?.phase === "play" && !hud.me.hatch) {
        let d = Infinity;
        for (const b of birds) {
          if (b.me || b.mate || b.spirit) continue;
          const r = dist(me, b);
          const q = b.slot === hud.bagTarget ? r - 0.2 : r; // another bird must be clearly closer to take over
          if (r < REACH && q < d && sees(solidOf(map()), me, b)) { d = q; target = b.slot; }
        }
      }

      const markers: ViewMarker[] = frame.markers;
      markers.length = 0;
      frame.bodies.length = 0;
      // The first job that is left, the same one as "Next:" on the job list. A cuckoo has no real jobs.
      const todo = s?.phase === "play" && hud.me?.role === "flock" ? hud.me.jobs.find((j) => !j.done) : undefined;
      frame.next = (todo && map().stations.find((k) => k.id === todo.station)) || null;
      if (s?.phase === "play" && hud.me) {
        if (!spirit()) for (const p of panels()) markers.push({ id: p.id, x: p.x, z: p.z, kind: "fix", near: dist(me, p) < REACH });
        if (hud.me.role === "flock") for (const k of map().stations) if (myJob(k.id)) markers.push({ id: k.id, x: k.x, z: k.z, kind: "job", near: dist(me, k) < REACH });
        if (hud.me.role === "cuckoo" && !spirit()) for (const h of map().hatches) if (dist(me, h) < 6) markers.push({ id: h.id, x: h.x, z: h.z, kind: "hatch", near: dist(me, h) < REACH });
        for (const b of bodies.values()) { const p = s.players.find((q) => q.slot === b.slot); if (p) frame.bodies.push({ slot: b.slot, look: p.look, x: b.x, z: b.z }); }
      }
      frame.unlimited = !s || s.phase !== "play" || spirit();
      frame.trouble = s?.trouble?.kind ?? null;
      frame.vision = hud.me?.role === "cuckoo" ? VISION.cuckoo : s?.trouble?.kind === "dim" ? VISION.dim : VISION.flock;

      const left = s?.trouble?.endAt ? Math.ceil((s.trouble.endAt - now) / 1000) : -1;
      if (left !== lastTick) { lastTick = left; if (left >= 0) hooks.sound("crisisTick"); }

      const ctx = context();
      if (ctx?.kind !== hud.ctx?.kind || ctx?.label !== hud.ctx?.label || target !== hud.bagTarget) dirty = true;
      hud.ctx = ctx;
      hud.bagTarget = target;
      hudT += dt;
      if (dirty || hudT > 0.25 || (fixPanel && hudT > 0.05)) {
        hudT = 0;
        dirty = false;
        hud.now = now;
        o.onHud({ ...hud });
      }
      return frame;
    },
    dispose() {
      if (toastT) clearTimeout(toastT);
      link.close();
    },
  };
}
export type Session = ReturnType<typeof createSession>;
