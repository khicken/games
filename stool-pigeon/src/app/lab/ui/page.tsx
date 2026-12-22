"use client";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_SETTINGS, HATS, type MapDef, type PrivateState, type PublicState, type Role } from "@/shared/contracts";
import { Chat } from "@/ui/chat";
import { Hud } from "@/ui/hud";
import { Lobby } from "@/ui/lobby";
import { MapOverlay } from "@/ui/map";
import { Menu } from "@/ui/menu";
import { MimicPicker, TroubleMenu } from "@/ui/menus";
import { OverScreen } from "@/ui/over";
import type { ChatLine, ContextAction } from "@/ui/props";
import { Reveal } from "@/ui/reveal";
import { Result, Roost } from "@/ui/roost";
import { HintChip, HINTS, Toasts, useToasts } from "@/ui/toasts";

// Mock data only. ?s=<state>  &n=<birds>  &guest=1  &c=report|fix|job|bell|hatch|none  &conn=retry  &skip=1
const now = () => Date.now();
const wall = (x0: number, z0: number, x1: number, z1: number, h = 2.6) => ({ x0, z0, x1, z1, h });
const zone = (id: string, name: string, x0: number, z0: number, x1: number, z1: number, indoor = true) => ({ id, name, x0, z0, x1, z1, indoor });
const MAP: MapDef = {
  id: "sf", name: "San Francisco", tagline: "Fog and hills", bounds: { x0: -32, z0: -23, x1: 32, z1: 23 },
  zones: [zone("cafe", "Corner Cafe", -30, -20, -16, -9), zone("post", "Post Office", -12, -20, 2, -10), zone("pier", "Pier", 8, -21, 30, -12, false), zone("sq", "Bell Square", -9, -6, 9, 7, false), zone("clock", "Clock Shop", -30, -4, -16, 6), zone("cable", "Cable House", 16, -6, 30, 5), zone("park", "Hill Park", -30, 11, -12, 21, false), zone("office", "Bluejay Office", -6, 12, 9, 21), zone("cinema", "Cinema", 15, 10, 30, 21)],
  boxes: [wall(-30, -20.3, -16, -20), wall(-30, -20, -29.7, -9), wall(-16.3, -20, -16, -14), wall(-12, -20.3, 2, -20), wall(-12, -20, -11.7, -13), wall(1.7, -20, 2, -14), wall(-30, -4.3, -20, -4), wall(-30, -4, -29.7, 6), wall(29.7, -6, 30, 5), wall(16, -6.3, 26, -6), wall(-6, 12, -5.7, 21), wall(8.7, 12, 9, 18), wall(15, 9.7, 24, 10), wall(29.7, 10, 30, 21), wall(-25, -16, -21, -14.5, 1), wall(-2, 15, 4, 16.5, 1), wall(20, -1, 25, 1, 1.2), wall(-22, 15, -20, 17, 3)],
  spawns: [], bell: { x: 0, z: 0 },
  stations: [
    { id: "s1", kind: "coffee", label: "Pour the coffee", zone: "cafe", x: -23, z: -13 }, { id: "s2", kind: "post", label: "Sort the post", zone: "post", x: -6, z: -17 },
    { id: "s3", kind: "clock", label: "Set the clock", zone: "clock", x: -27, z: 2 }, { id: "s4", kind: "marquee", label: "Fix the cinema sign", zone: "cinema", x: 20, z: 13 }, { id: "s5", kind: "crumbs", label: "Sweep the crumbs", zone: "park", x: -16, z: 18 }],
  hatches: [{ id: "h1", x: -18, z: -11, links: [] }, { id: "h2", x: 27, z: 3, links: [] }],
  troubles: { dim: { name: "Cut the power", alert: "The lights are out.", panels: [{ id: "p0", label: "Fuse box", x: 18, z: 3 }] }, crisis: { name: "Jam the cable car", alert: "Stop the runaway cable car.", panels: [{ id: "p1", label: "Cable House brake", x: 27, z: -3 }, { id: "p2", label: "Pier brake", x: 12, z: -19 }] } },
};
const MAPS = [MAP, { id: "ny" as const, name: "New York", tagline: "" }, { id: "sr" as const, name: "San Ramon", tagline: "" }];
const NAMES = ["Biscuit", "Mara", "Pretzel", "Odd Job", "Waffles", "Christopher", "Ziggy", "Peanut", "Noodle", "Beatrix"];

type Q = { s: string; n: number; guest: boolean; c: string; conn: "open" | "retry"; skip: boolean };
function make(q: Q) {
  const t = now(), s = q.s;
  const phase: PublicState["phase"] = s === "lobby" ? "lobby" : s.startsWith("reveal") ? "reveal" : s === "roost" || s === "talk" ? "meeting" : s === "result" ? "result" : s.startsWith("over") ? "over" : "play";
  const late = ["roost", "talk", "result", "over", "overbad"].includes(s);
  const n = Math.min(10, q.n);
  const state: PublicState = {
    code: "FOGGY-NOODLE-40718", phase, phaseEnd: t + 4000, host: q.guest ? 1 : 0, settings: { ...DEFAULT_SETTINGS, bots: Math.max(0, Math.min(3, n - 3)) },
    players: NAMES.slice(0, n).map((name, slot) => ({ slot, name, look: { color: slot, hat: HATS[(slot * 3 + 1) % HATS.length] }, bot: slot > 6, online: slot !== 5, alive: !(late && (slot === 3 || slot === 8)), voted: late && [1, 4, 6].includes(slot), voice: slot === 1 || slot === 4 })),
    jobsDone: 17, jobsTotal: 45,
    trouble: s === "alert" || s === "map" || s === "dim" ? { kind: s === "dim" ? "dim" : "crisis", fixed: s === "alert" ? ["p2"] : [], endAt: s === "dim" ? null : t + 32000 } : null,
    meeting: s === "roost" ? { by: 1, body: 3, voteAt: t - 4000, endAt: t + 31000 } : s === "talk" ? { by: 1, body: null, voteAt: t + 9000, endAt: t + 49000 } : null,
    result: q.skip ? { out: null, role: null, tally: { skip: [0, 1, 2, 4], "5": [6, 7] } } : { out: 6, role: "cuckoo", tally: { "6": [0, 1, 2, 4], "5": [6, 7], skip: [9, 5] } },
    over: s === "over" ? { winner: "flock", why: "votes", cuckoos: [6] } : s === "overbad" ? { winner: "cuckoo", why: "crisis", cuckoos: [6, 2] } : null,
  };
  const role: Role = ["cuckoo", "trouble", "mimic", "reveal2"].includes(s) ? "cuckoo" : "flock";
  const me: PrivateState = { role, alive: s !== "spirit", mates: s === "reveal2" ? [6] : [], jobs: MAP.stations.map((x, i) => ({ station: x.id, done: i === 1 || i === 3 })), bagAt: q.c === "none" ? t + 14000 : 0, mimicAt: t + 19000, troubleAt: 0, bellLeft: 1, bellAt: 0, hatch: null };
  const chat: ChatLine[] = [{ id: 1, slot: 1, text: "Feathers were next to the cafe door", ghost: false }, { id: 2, slot: 4, text: "Where?", ghost: false }, { id: 3, slot: 6, text: "I was at the pier the whole time", ghost: false }, { id: 4, slot: 0, text: "I saw them", ghost: false }, { id: 5, slot: 9, text: "Ziggy came out of the cafe", ghost: false }];
  return { state, me, chat };
}
const CTX: Record<string, ContextAction> = {
  job: { kind: "job", label: "Pour the coffee" }, report: { kind: "report", label: "Report the feathers" }, fix: { kind: "fix", label: "Cable House brake", progress: 0.6 },
  bell: { kind: "bell", label: "Ring the bell", off: "Bell opens in 9 s" }, hatch: { kind: "hatch", label: "Enter the hatch" },
};

export default function Page() {
  const [q, setQ] = useState<Q | null>(null);
  useEffect(() => { const p = new URLSearchParams(location.search); setQ({ s: p.get("s") ?? "menu", n: Number(p.get("n") ?? 10), guest: p.has("guest"), c: p.get("c") ?? "job", conn: p.get("conn") === "retry" ? "retry" : "open", skip: p.has("skip") }); }, []);
  return q && <Lab q={q} />;
}
function Lab({ q }: { q: Q }) {
  const first = useMemo(() => make(q), [q]);
  const [state, setState] = useState(first.state);
  const [chat, setChat] = useState(first.chat);
  const [toasts, push] = useToasts(8000);
  const [mic, setMic] = useState(false);
  const { me } = first, s = q.s;
  const say = (m: string) => () => push(m);
  const pos = useMemo(() => () => ({ x: 4 + Math.sin(Date.now() / 900) * 3, z: 3 }), []);
  const onChat = (text: string) => setChat((c) => [...c, { id: Date.now(), slot: 0, text, ghost: !me.alive }]);
  if (s === "menu") return <Menu onCreate={(m) => push(`create ${m.name}`)} onJoin={(c, m) => push(`join ${c} ${m.name}`)} onPractice={say("practice")} />;
  const hud = ["play", "cuckoo", "trouble", "mimic", "map", "spirit", "alert", "dim", "toast"].includes(s);
  return (
    <>
      {/* stands in for the 3D world */}
      <div style={{ position: "fixed", inset: 0, background: "repeating-conic-gradient(#8a7a63 0 25%, #7a6c5c 0 50%) 0 0 / 120px 120px" }} />
      {s === "lobby" && <Lobby state={state} you={0} link="https://www.kalebkim.com/stool-pigeon?room=FOGGY-NOODLE-40718" conn={q.conn} maps={MAPS} onSettings={(x) => setState((o) => ({ ...o, settings: { ...o.settings, ...x } }))} onStart={say("start")} onKick={(k) => setState((o) => ({ ...o, players: o.players.filter((p) => p.slot !== k) }))} onLook={(m) => setState((o) => ({ ...o, players: o.players.map((p) => (p.slot ? p : { ...p, ...m })) }))} onLeave={say("leave")} />}
      {s.startsWith("reveal") && <Reveal state={state} you={0} me={me} now={now} />}
      {hud && <Hud state={state} you={0} me={me} map={MAP} now={now} conn={q.conn} mic={mic} talking={s === "play" ? [1] : []} context={CTX[q.c] ?? null} bagTarget={s === "cuckoo" && q.c !== "none" ? 1 : null} mimic={s === "cuckoo" && q.c === "none" ? { as: 4, until: now() + 9000 } : null} out="bagged" chat={[{ id: 1, slot: 3, text: "It was Ziggy", ghost: true }]} onUse={say("use")} onUseEnd={say("release")} onBag={say("bag")} onMimic={say("mimic")} onTrouble={say("trouble")} onMap={say("map")} onMic={() => setMic(!mic)} onChat={onChat} />}
      {s === "play" && <HintChip hint={HINTS.move} />}
      {s === "toast" && <button style={{ position: "fixed", left: "50%", top: "50%" }} onClick={() => { push("Job done.", "good"); push("Connection lost.", "bad"); }}>toast</button>}
      {s === "trouble" && <TroubleMenu map={MAP} onPick={(k) => push(k)} onClose={say("close")} />}
      {s === "mimic" && <MimicPicker state={state} you={0} onPick={(k) => push(`mimic ${k}`)} onClose={say("close")} />}
      {s === "map" && <MapOverlay map={MAP} me={me} state={state} pos={pos} onClose={say("close")} />}
      {(s === "roost" || s === "talk") && <Roost state={state} you={0} now={now} chat={chat} mic={mic} talking={[4]} onVote={(v) => push(`vote ${v}`)} onChat={onChat} onMic={() => setMic(!mic)} />}
      {s === "result" && <Result state={state} you={0} />}
      {s.startsWith("over") && state.over && <OverScreen state={state} over={state.over} you={0} role={me.role} onAgain={say("again")} onLeave={say("leave")} />}
      {s === "chat" && <Chat lines={chat} players={state.players} you={0} onChat={onChat} />}
      <Toasts items={toasts} />
    </>
  );
}
