"use client";

// Net lab: mounts only net.ts. Open it in two or three tabs (or browsers) and watch them find each other.
// Query: ?name=Ann&room=maple-otter-lagoon&bot=1 (bot walks a circle on its own).
// Shard test: ?ns=t1&cap=2 (public shards under a private namespace, 2 per shard).

import { useEffect, useRef, useState } from "react";
import type { AnimState, AvatarLook, EmoteId, NetEvent } from "@/game/contracts";
import { createNet, newRoomCode, type NetPlus, type NetStats } from "@/game/net";

const LOOK: AvatarLook = {
  skin: "#c68863", hair: "short", hairColor: "#2b1d14", top: "hoodie", topColor: "#0a304e", topPrint: "cwru",
  bottom: "jeans", bottomColor: "#2d3a55", shoes: "#f2f2f2", hat: "none", hatColor: "#0a304e", backpack: true, glasses: false,
};
const EMOTES: EmoteId[] = ["wave", "dance", "cheer", "clap"];

type Row = { id: string; name: string; x: number; z: number; anim: string; ping: number; talking: boolean; direct: boolean };
type Log = { at: number; from: string; name: string; text: string };
type View = {
  status: string; room: string; id: string; online: number; stats: NetStats | null; rows: Row[];
  mic: boolean; level: number; hearing: number;
};

declare global {
  interface Window {
    __net?: NetPlus;
    __netLog?: Log[];
    __me?: { x: number; z: number; yaw: number; walk: boolean };
  }
}

export default function NetLab() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const netRef = useRef<NetPlus | null>(null);
  const [view, setView] = useState<View>({ status: "connecting", room: "", id: "", online: 1, stats: null, rows: [], mic: false, level: 0, hearing: 0 });
  const [log, setLog] = useState<Log[]>([]);
  const [text, setText] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const name = q.get("name") || "Tester" + Math.floor(Math.random() * 90 + 10);
    const room = q.get("room") || undefined;
    const cap = Number(q.get("cap")) || undefined;
    const net = createNet({ name, look: LOOK, room, test: { cap, ns: q.get("ns") || undefined } });
    netRef.current = net;
    const me = { x: (Math.random() - 0.5) * 20, z: (Math.random() - 0.5) * 20, yaw: 0, walk: q.get("bot") === "1" };
    const entries: Log[] = [];
    const push = (l: Log) => {
      entries.push(l);
      if (entries.length > 60) entries.shift();
      setLog([...entries]);
    };
    if (process.env.NODE_ENV !== "production") {
      window.__net = net;
      window.__netLog = entries;
      window.__me = me;
    }
    net.onJoin = (id, n, joined) => push({ at: Date.now(), from: "system", name: "System", text: `${n} (${id.slice(0, 6)}) ${joined ? "joined" : "left"}` });
    net.onEvent = (from, n, ev: NetEvent) => {
      const t = ev.t === "chat" ? ev.text : ev.t === "emote" ? `*${ev.emote}*` : ev.t === "look" ? `changed look, now "${ev.name}"` : JSON.stringify(ev);
      push({ at: Date.now(), from, name: n, text: t });
    };

    const keys = new Set<string>();
    const kd = (e: KeyboardEvent) => { if (!(e.target instanceof HTMLInputElement)) keys.add(e.key.toLowerCase()); };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    let raf = 0;
    let prev = performance.now();
    let hud = 0;
    let t = Math.random() * 10;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(1 / 30, (now - prev) / 1000);
      prev = now;
      t += dt;
      let vx = 0, vz = 0;
      if (keys.has("w") || keys.has("arrowup")) vz -= 1;
      if (keys.has("s") || keys.has("arrowdown")) vz += 1;
      if (keys.has("a") || keys.has("arrowleft")) vx -= 1;
      if (keys.has("d") || keys.has("arrowright")) vx += 1;
      if (me.walk && !vx && !vz) { vx = Math.cos(t * 0.6); vz = Math.sin(t * 0.6); }
      const len = Math.hypot(vx, vz);
      const speed = len > 0 ? 4 : 0;
      if (len > 0) {
        me.x += (vx / len) * speed * dt;
        me.z += (vz / len) * speed * dt;
        me.yaw = Math.atan2(-vx, -vz);
      }
      const anim: AnimState = speed > 0 ? "walk" : "idle";
      net.sendState({ x: me.x, y: 0, z: me.z, yaw: me.yaw, speed, anim, held: "none" });
      net.voice.setListener(me.x, 0, me.z, me.yaw);
      const players = net.players();
      draw(canvas.current, me, players);
      if (now - hud > 120) {
        hud = now;
        const rows: Row[] = [];
        for (const p of players.values()) {
          rows.push({ id: p.id, name: p.name, x: p.x, z: p.z, anim: p.anim, ping: p.ping, talking: p.talking, direct: net.link(p.id)?.direct ?? false });
        }
        setView({
          status: net.status, room: net.room, id: net.selfId, online: net.online(), stats: net.stats(), rows,
          mic: net.voice.on, level: net.voice.selfLevel(), hearing: net.voiceHearing,
        });
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      net.leave();
      netRef.current = null;
      if (window.__net === net) delete window.__net;
    };
  }, []);

  const send = () => {
    if (!text.trim()) return;
    netRef.current?.send({ t: "chat", text });
    setLog((l) => [...l, { at: Date.now(), from: "me", name: "me", text }]);
    setText("");
  };

  return (
    <main className="min-h-screen bg-slate-950 p-4 font-mono text-sm text-slate-100">
      <h1 className="mb-2 text-lg font-bold">CWRU net lab</h1>
      <div className="flex flex-wrap gap-4">
        <canvas ref={canvas} width={360} height={360} className="rounded border border-slate-700 bg-slate-900" />
        <div className="min-w-[320px] flex-1 space-y-2">
          <div data-testid="status">
            status <b>{view.status}</b> · room <b data-testid="room">{view.room}</b> · online <b data-testid="online">{view.online}</b>
          </div>
          <div className="text-xs text-slate-400">
            me {view.id || "…"} · direct {view.stats?.direct ?? 0} · relayed {view.stats?.relayed ?? 0} · nostr {view.stats?.nostr ?? 0} · mqtt{" "}
            {view.stats?.mqtt ?? 0} · sent {view.stats?.sent ?? 0} · recv {view.stats?.recv ?? 0}
          </div>
          <table className="w-full text-xs" data-testid="players">
            <tbody>
              {view.rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.talking ? "🔊 " : ""}{r.name}</td>
                  <td>{r.x.toFixed(1)}, {r.z.toFixed(1)}</td>
                  <td>{r.anim}</td>
                  <td>{r.ping >= 0 ? r.ping + " ms" : "…"}</td>
                  <td>{r.direct ? "p2p" : "relay"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center gap-2">
            <button
              className="rounded bg-sky-700 px-2 py-1"
              onClick={async () => {
                const n = netRef.current;
                if (!n) return;
                if (n.voice.on) n.voice.disable();
                else await n.voice.enable();
              }}
            >
              {view.mic ? "Mic off" : "Mic on"}
            </button>
            <div className="h-3 w-40 rounded bg-slate-800">
              <div data-testid="level" data-level={view.level.toFixed(3)} className="h-3 rounded bg-emerald-400" style={{ width: `${Math.round(view.level * 100)}%` }} />
            </div>
            <span className="text-xs" data-testid="hearing">hearing {view.hearing}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {EMOTES.map((e) => (
              <button key={e} className="rounded bg-slate-700 px-2 py-1" onClick={() => netRef.current?.send({ t: "emote", emote: e })}>
                {e}
              </button>
            ))}
            <button
              className="rounded bg-slate-700 px-2 py-1"
              onClick={() => netRef.current?.send({ t: "throw", kind: "snowball", x: 0, y: 1.5, z: 0, vx: 3, vy: 4, vz: -8, seq: Date.now() % 1e6 })}
            >
              throw
            </button>
            <button className="rounded bg-slate-700 px-2 py-1" onClick={() => { location.search = `?room=${newRoomCode()}`; }}>
              new private room
            </button>
          </div>
          <div className="flex gap-2">
            <input
              data-testid="chat"
              className="flex-1 rounded bg-slate-800 px-2 py-1"
              value={text}
              maxLength={200}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") send(); }}
              placeholder="chat…"
            />
            <button className="rounded bg-sky-700 px-2 py-1" onClick={send}>Send</button>
          </div>
          <div className="h-56 overflow-y-auto rounded bg-slate-900 p-2 text-xs" data-testid="log">
            {log.map((l, i) => (
              <div key={i}>
                <span className="text-slate-500">{new Date(l.at).toLocaleTimeString()} </span>
                <b>{l.name}</b>: {l.text}
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">WASD / arrows to walk. ?bot=1 walks on its own. ?relay=1 forces the MQTT relay.</p>
        </div>
      </div>
    </main>
  );
}

function draw(c: HTMLCanvasElement | null, me: { x: number; z: number; yaw: number }, players: ReadonlyMap<string, { x: number; z: number; yaw: number; name: string; talking: boolean }>) {
  const g = c?.getContext("2d");
  if (!c || !g) return;
  const S = 8; // px per meter
  g.clearRect(0, 0, c.width, c.height);
  g.strokeStyle = "#1e293b";
  for (let i = 0; i <= c.width; i += 40) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, c.height); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(c.width, i); g.stroke();
  }
  const cx = c.width / 2, cz = c.height / 2;
  const dot = (x: number, z: number, yaw: number, color: string, label: string, ring: boolean) => {
    const px = cx + x * S, pz = cz + z * S;
    g.fillStyle = color;
    g.beginPath(); g.arc(px, pz, 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = color;
    g.beginPath(); g.moveTo(px, pz); g.lineTo(px - Math.sin(yaw) * 14, pz - Math.cos(yaw) * 14); g.stroke();
    if (ring) { g.beginPath(); g.arc(px, pz, 11, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = "#e2e8f0";
    g.font = "11px monospace";
    g.fillText(label, px + 9, pz - 8);
  };
  g.strokeStyle = "#334155";
  g.beginPath(); g.arc(cx + me.x * S, cz + me.z * S, 30 * S, 0, Math.PI * 2); g.stroke(); // voice range
  for (const p of players.values()) dot(p.x, p.z, p.yaw, "#f59e0b", p.name, p.talking);
  dot(me.x, me.z, me.yaw, "#38bdf8", "me", false);
}
