"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { MAX_PLAYERS, MIN_PLAYERS, type MapId, type Settings } from "../shared/contracts";
import { ConnMark, Field, Icon, Portrait, Press, Stamp, useKey } from "./kit";
import { LookPicker, saveMe } from "./menu";
import type { LobbyProps, Me } from "./props";
import { SoundButton } from "./sound";

function Copy({ text, icon, children }: { text: string; icon: "copy" | "link"; children: ReactNode }) {
  const [done, setDone] = useState<"" | "Copied" | "Copy failed">("");
  useEffect(() => { if (done) { const t = setTimeout(() => setDone(""), 1600); return () => clearTimeout(t); } }, [done]);
  return (
    <button type="button" className="sp-btn small dark" onClick={() => {
      if (!navigator.clipboard) return setDone("Copy failed");
      navigator.clipboard.writeText(text).then(() => setDone("Copied"), () => setDone("Copy failed"));
    }}>
      <Icon n={done === "Copied" ? "check" : icon} /><span aria-live="polite">{done || children}</span>
    </button>
  );
}

// Small original drawings, one for each city.
const ART: Record<MapId, ReactNode> = {
  sf: <><path d="M0 60c20-22 40-26 62-8s38 8 58-6v24H0z" fill="#4f7a68" /><path d="M0 50h120" stroke="#ff7d33" strokeWidth="4" /><path d="M34 14v46M86 14v46" stroke="#ff7d33" strokeWidth="6" /><path d="M0 40Q24 36 34 16q26 48 52 0 10 20 34 24" fill="none" stroke="#ff7d33" strokeWidth="2.5" /><path d="M0 62c18-8 30-6 48 0s50-6 72 0v8H0z" fill="#f7ecd2" /></>,
  ny: <><path d="M6 70V34h20v36M94 70V28h20v42" fill="#55507c" /><path d="M46 70V30h6V18h6V6h4v12h6v12h6v40z" fill="#f7ecd2" /><path d="M30 70V46h14v24M78 70V50h14v20" fill="#7d6f95" /><path d="M80 50V38h10v12M78 38l7-7 7 7z" fill="#ff7d33" /><path d="M54 36h4v5h-4zM62 46h4v5h-4zM54 56h4v5h-4z" fill="#d38a34" /></>,
  sr: <><circle cx="88" cy="22" r="11" fill="#ffc46b" /><path d="M0 52 34 20l26 24 18-12 42 26v12H0z" fill="#a9803f" /><path d="M0 60c30-10 80-10 120 0v10H0z" fill="#5d8a5f" /><path d="M42 64V46h36v18z" fill="#f7ecd2" /><path d="M38 47 60 35l22 12z" fill="#ff7d33" /><path d="M56 64V53h8v11z" fill="#1b2036" /></>,
};

function Seg<T extends number>({ label, value, options, on, set }: { label: string; value: T; options: [T, string][]; on: boolean; set(v: T): void }) {
  return (
    <div className="sp-rule" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="sp-seg">{options.map(([v, text]) => <button key={v} type="button" disabled={!on} aria-pressed={v === value} onClick={() => set(v)}>{text}</button>)}</div>
    </div>
  );
}

export function Lobby({ state, you, link, conn, maps, onSettings, onStart, onKick, onLook, onLeave }: LobbyProps) {
  const [open, setOpen] = useState<"" | "rules" | "bird">("");
  useKey((e) => { if (e.key === "Escape") setOpen(""); });
  const s = state.settings;
  const host = you === state.host;
  const mine = state.players.find((p) => p.slot === you);
  const boss = state.players.find((p) => p.slot === state.host);
  const missing = MIN_PLAYERS - state.players.length;
  const humans = state.players.filter((p) => !p.bot).length;
  const bots = (n: number) => onSettings({ bots: Math.max(0, Math.min(MAX_PLAYERS - humans, n)) });
  return (
    <div className="sp-root sp-lobby">
      {link && <section className="sp-plate sp-code">
        <span className="sp-label">Room code</span>
        <strong style={{ "--n": state.code.length } as CSSProperties}>{state.code}</strong>
        <div><Copy text={state.code} icon="copy">Copy code</Copy><Copy text={link} icon="link">Copy link</Copy></div>
        <ConnMark conn={conn} />
      </section>}

      <section className="sp-ticket sp-players">
        <h2>Birds <b>{state.players.length} of {MAX_PLAYERS}</b></h2>
        <ul>
          {state.players.map((p) => (
            <li key={p.slot} className={p.online ? "" : "off"}>
              <Portrait look={p.look} />
              <span className="sp-who">{p.name}</span>
              {p.slot === state.host ? <Stamp tone="red">Host</Stamp> : p.bot ? <small>Bot</small> : !p.online ? <small>Offline</small> : null}
              {p.slot === you && <button type="button" className="sp-mini" aria-label="Edit your bird" title="Edit" onClick={() => setOpen(open === "bird" ? "" : "bird")}><Icon n="edit" /></button>}
              {host && p.slot !== you && <button type="button" className="sp-mini" aria-label={`Remove ${p.name}`} title="Remove" onClick={() => onKick(p.slot)}><Icon n="x" /></button>}
            </li>
          ))}
        </ul>
        <div className="sp-leave-row">
          <button type="button" className="sp-leave" onClick={onLeave}>Leave room</button>
          <SoundButton className="sp-mini" />
        </div>
      </section>

      <section className="sp-setup">
        {open === "rules" && (
          <div className="sp-ticket sp-pop">
            <h2>Rules</h2>
            <Seg label="Cuckoos" value={s.cuckoos} on={host} set={(cuckoos) => onSettings({ cuckoos })} options={[[1, "1"], [2, "2"]]} />
            <Seg label="Speed" value={s.speed} on={host} set={(speed) => onSettings({ speed })} options={[[4.4, "Slow"], [5.2, "Normal"], [6, "Fast"]]} />
            <Seg label="Wait between bags" value={s.bagCooldown} on={host} set={(bagCooldown) => onSettings({ bagCooldown })} options={[[20, "20 s"], [30, "30 s"], [45, "45 s"]]} />
            <Seg label="Vote time" value={s.vote} on={host} set={(vote) => onSettings({ vote })} options={[[20, "20 s"], [40, "40 s"], [60, "60 s"]]} />
            <div className="sp-rule" role="group" aria-label="Bots">
              <span>Bots</span>
              <div className="sp-seg step">
                <button type="button" aria-label="Remove a bot" disabled={!host || s.bots <= 0} onClick={() => bots(s.bots - 1)}>-</button>
                <output>{s.bots}</output>
                <button type="button" aria-label="Add a bot" disabled={!host || humans + s.bots >= MAX_PLAYERS} onClick={() => bots(s.bots + 1)}>+</button>
              </div>
            </div>
            {!host && <p className="sp-note">Only the host can change the rules.</p>}
          </div>
        )}
        <div className="sp-maps" role="group" aria-label="Map">
          {maps.map((m) => (
            <button key={m.id} type="button" disabled={!host} aria-pressed={s.map === m.id} onClick={() => onSettings({ map: m.id })}>
              <svg viewBox="0 0 120 70" preserveAspectRatio="xMidYMax slice" aria-hidden><rect width="120" height="70" fill="#38375a" />{ART[m.id]}</svg>
              <b>{m.name}</b>
            </button>
          ))}
        </div>
        <div className="sp-go">
          <Press className="sp-btn dark" aria-expanded={open === "rules"} onPress={() => setOpen(open === "rules" ? "" : "rules")}>Rules</Press>
          {!host ? <p className="sp-plate sp-wait">Waiting for {boss?.name ?? "the host"} to start.</p>
            : missing > 0
              ? <button type="button" className="sp-btn main two" onClick={() => bots(s.bots + missing)}><small>Need {missing} more {missing === 1 ? "bird" : "birds"}.</small>Add {missing} {missing === 1 ? "bot" : "bots"}?</button>
              : s.cuckoos === 2 && state.players.length < 7
              ? <button type="button" className="sp-btn main two" onClick={() => onSettings({ cuckoos: 1 })}><small>Two cuckoos need 7 birds.</small>Use 1 cuckoo?</button>
              : <Press className="sp-btn main" disabled={conn !== "open"} onPress={onStart}>{conn === "open" ? "Start" : "Connecting"}</Press>}
        </div>
      </section>
      {open === "bird" && mine && <BirdEditor first={{ name: mine.name, look: mine.look }} onLook={onLook} onClose={() => setOpen("")} />}
    </div>
  );
}

function BirdEditor({ first, onLook, onClose }: { first: Me; onLook(me: Me): void; onClose(): void }) {
  const [me, setMe] = useState(first);
  const send = (m: Me) => { if (m.name.trim()) { saveMe(m); onLook(m); } };
  return (
    <div className="sp-shade" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sp-ticket sp-editor" role="dialog" aria-label="Your bird" onSubmit={(e) => { e.preventDefault(); send(me); onClose(); }}>
        <div className="sp-editor-top">
          <Portrait look={me.look} big />
          <label className="sp-name"><span>Name</span><Field value={me.name} maxLength={12} onChange={(e) => setMe({ ...me, name: e.target.value })} onBlur={() => send(me)} /></label>
        </div>
        <LookPicker look={me.look} onChange={(look) => { const m = { ...me, look }; setMe(m); send(m); }} />
        <button className="sp-btn main" type="submit">Done</button>
      </form>
    </div>
  );
}
