"use client";
import { useEffect, useState, type FormEvent } from "react";
import { COLORS, HATS, type Look } from "../shared/contracts";
import { cleanCode } from "../net/code";
import { Field, Portrait, Press } from "./kit";
import { Backdrop, Logo } from "./logo";
import type { Me, MenuProps } from "./props";

const SAVE = "shady-bird:me";
const NAMES = ["Biscuit", "Pretzel", "Crumb", "Waffles", "Pickle", "Noodle", "Peanut", "Bagel", "Dumpling", "Mango", "Nugget", "Olive"];
export function loadMe(): Me | null {
  try {
    const m = JSON.parse(localStorage.getItem(SAVE) ?? "") as Me;
    if (typeof m.name === "string" && COLORS[m.look?.color] && HATS.includes(m.look.hat)) return { name: m.name, look: { color: m.look.color, hat: m.look.hat } };
  } catch {}
  return null;
}
export function saveMe(me: Me) { try { localStorage.setItem(SAVE, JSON.stringify(me)); } catch {} }

export function LookPicker({ look, onChange }: { look: Look; onChange(l: Look): void }) {
  return (
    <div className="sp-looks">
      <div className="sp-swatches" role="group" aria-label="Color">
        {COLORS.map((c, i) => (
          <button key={c.name} type="button" aria-label={c.name} aria-pressed={look.color === i} style={{ background: `linear-gradient(135deg, ${c.body} 62%, ${c.accent} 62%)` }} onClick={() => onChange({ ...look, color: i })} />
        ))}
      </div>
      <div className="sp-hats" role="group" aria-label="Hat">
        {HATS.map((hat) => (
          <button key={hat} type="button" aria-label={hat === "none" ? "No hat" : hat} aria-pressed={look.hat === hat} onClick={() => onChange({ ...look, hat })}>
            <Portrait look={{ color: look.color, hat }} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function Menu({ onCreate, onJoin, onPractice, error, backdrop = true }: MenuProps) {
  const [me, setMe] = useState<Me>({ name: "", look: { color: 0, hat: "none" } });
  const [spare, setSpare] = useState("Your name");
  const [invite, setInvite] = useState("");
  const [code, setCode] = useState("");
  const [bad, setBad] = useState(false);
  useEffect(() => {
    // Read after the first paint: the server HTML has no storage and no query.
    const r = (n: number) => Math.floor(Math.random() * n);
    setSpare(NAMES[r(NAMES.length)]);
    setMe(loadMe() ?? { name: "", look: { color: r(COLORS.length), hat: HATS[r(HATS.length)] } });
    setInvite(cleanCode(new URLSearchParams(location.search).get("room") ?? ""));
  }, []);
  const change = (m: Me) => { setMe(m); saveMe(m); };
  const go = (fn: (me: Me) => void) => () => { const m = { ...me, name: me.name.trim() || spare }; saveMe({ ...m, name: me.name.trim() }); fn(m); };
  const join = (e?: FormEvent) => {
    e?.preventDefault();
    const c = cleanCode(code);
    setBad(!c);
    if (c) go((m) => onJoin(c, m))();
  };
  return (
    <main className={`sp-root sp-menu ${backdrop ? "" : "clear"}`}>
      {backdrop && <Backdrop />}
      <div className="sp-menu-in">
        <header>
          <h1><Logo className="sp-logo" /></h1>
          <p className="sp-pitch">You’re all pigeons. One of you is faking it.</p>
        </header>
        <section className="sp-perch" aria-label="Your bird">
          <Portrait look={me.look} big className="sp-perched" />
          <div className="sp-ticket sp-join">
            <label className="sp-name">
              <span>Name</span>
              <Field value={me.name} maxLength={12} placeholder={spare} onChange={(e) => change({ ...me, name: e.target.value })} />
            </label>
            <LookPicker look={me.look} onChange={(look) => change({ ...me, look })} />
            {error && <p className="sp-error" role="alert">{error}</p>}
            {invite
              ? <Press className="sp-btn main" onPress={go((m) => onJoin(invite, m))}>Join <b className="sp-code-in">{invite}</b></Press>
              : <Press className="sp-btn main" onPress={go(onCreate)}>Create room</Press>}
            <div className="sp-tear" />
            {invite
              ? <Press className="sp-btn line" onPress={go(onCreate)}>Create a new room</Press>
              : <form className="sp-codeform" onSubmit={join}>
                  <Field aria-label="Room code" aria-invalid={bad} value={code} placeholder="Room code or link" autoCapitalize="characters" enterKeyHint="go" onChange={(e) => { setCode(e.target.value); setBad(false); }} />
                  <button className="sp-btn line" type="submit">Join</button>
                </form>}
            {bad && <p className="sp-error" role="alert">That is not a room code.</p>}
            <Press className="sp-btn line" onPress={go(onPractice)}>Practice with bots</Press>
          </div>
        </section>
        <section className="sp-how">
          <h2>How to play</h2>
          <ol>
            <li>You and your friends are pigeons. Everyone gets a few small jobs to do around the city.</li>
            <li>One of you is secretly the cuckoo. The cuckoo stuffs pigeons in a bag when no one is watching.</li>
            <li>A bagged pigeon leaves a pile of feathers behind. If you find one, report it. Everyone stops to talk about who did it, then votes.</li>
            <li>Pigeons win if they vote out the cuckoo or finish all the jobs.</li>
          </ol>
        </section>
      </div>
    </main>
  );
}
