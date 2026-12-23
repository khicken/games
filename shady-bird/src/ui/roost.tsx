"use client";
import { useEffect, useState } from "react";
import { MIN_PLAYERS, type PublicPlayer } from "../shared/contracts";
import { Chat } from "./chat";
import { Icon, Key, Portrait, Press, Stamp, useLeft, useTouch } from "./kit";
import { Backdrop } from "./logo";
import type { ResultProps, RoostProps } from "./props";
import { SoundButton } from "./sound";

export function Roost({ state, you, now, chat, mic, talking = [], badge, onVote, onChat, onMic }: RoostProps) {
  const touch = useTouch();
  const [pick, setPick] = useState<number | "skip" | null>(null);
  const [sent, setSent] = useState(false);
  const m = state.meeting;
  // The room sends no answer to a vote that it rejects or never gets.
  const counted = !!state.players.find((p) => p.slot === you)?.voted;
  useEffect(() => {
    if (!sent || counted) return;
    const t = setTimeout(() => { setSent(false); setPick(null); }, 3000);
    return () => clearTimeout(t);
  }, [sent, counted]);
  const opens = useLeft(m?.voteAt ?? null, now);
  const ends = useLeft(m?.endAt ?? null, now);
  if (!m) return null;
  const by = state.players.find((p) => p.slot === m.by);
  const body = state.players.find((p) => p.slot === m.body);
  const mine = state.players.find((p) => p.slot === you);
  const living = state.players.filter((p) => p.alive);
  const voted = sent || !!mine?.voted;
  const canVote = !!mine?.alive && !voted && opens === 0;
  const chosen = state.players.find((p) => p.slot === pick);
  const cols = state.players.length > MIN_PLAYERS ? Math.ceil(state.players.length / 2) : state.players.length;
  const rows: PublicPlayer[][] = [];
  for (let i = 0; i < state.players.length; i += cols) rows.push(state.players.slice(i, i + cols));
  const sag = (i: number, n: number) => { const t = (i + 0.5) / n; return 4 * t * (1 - t) * 14; };
  return (
    <div className="sp-root sp-roost">
      <Backdrop />
      <div className="sp-roost-top"><SoundButton />{badge}</div>
      <header>
        <div>
          {body && <Portrait look={body.look} />}
          <h1>{body ? by ? `${by.name} found ${body.name} bagged at ${m.where}, ${m.ago} s after it happened.` : `${body.name} is missing! Last seen at ${m.where}, ${m.ago} s ago.` : `${by?.name ?? "Someone"} rang the bell to talk.`}</h1>
        </div>
        <p className={`sp-clock ${opens === 0 && ends <= 10 ? "late" : ""}`} role="timer"><b>{opens > 0 ? opens : ends}</b><span>{opens > 0 ? "Talk first" : "Time to vote"}</span></p>
      </header>

      <div className="sp-wires">
        {rows.map((row, r) => (
          <ul key={r} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
            <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden><path d="M0 2Q50 34 100 2" vectorEffect="non-scaling-stroke" /></svg>
            {row.map((p, i) => (
              <li key={p.slot} style={{ transform: `translateY(${sag(i, cols)}px)` }}>
                <button type="button" className={`sp-percher ${p.alive ? "" : "gone"} ${pick === p.slot ? "pick" : ""} ${talking.includes(p.slot) ? "talk" : ""}`}
                  disabled={!p.alive} aria-disabled={!canVote || p.slot === you} aria-pressed={pick === p.slot}
                  aria-label={`${p.name}${p.alive ? "" : ", out"}${p.voted ? ", has voted" : ""}`}
                  onPointerDown={(e) => { if (e.button === 0 && canVote && p.alive && p.slot !== you) setPick(pick === p.slot ? null : p.slot); }}
                  onClick={(e) => { if (e.detail === 0 && canVote && p.alive && p.slot !== you) setPick(pick === p.slot ? null : p.slot); }}>
                  <Portrait look={p.look} />
                  <span className="sp-tag">{p.voice && p.alive && <Icon n="mic" />}<b>{p.slot === you ? "You" : p.name}</b></span>
                  {p.waiting ? <Stamp tone="mint">Next game</Stamp> : !p.alive ? <Stamp tone="red">{p.gone === "bagged" ? "Bagged" : p.gone === "voted" ? "Voted out" : "Out"}</Stamp> : p.voted && <Stamp tone="mint">Voted</Stamp>}
                </button>
              </li>
            ))}
          </ul>
        ))}
      </div>

      <div className="sp-ballot">
        <p role="status">
          {mine?.waiting ? "You play in the next game." : !mine?.alive ? "You are out, so you cannot vote." : voted ? "Your vote is in." : opens > 0 ? `Voting opens in ${opens}\u00a0s.` : pick === null ? `${touch ? "Tap" : "Click"} a bird, or skip.` : pick === "skip" ? "Vote for nobody?" : `Vote out ${chosen?.name}?`}
          <small>{living.filter((p) => p.voted).length} of {living.length} voted</small>
        </p>
        <Press className="sp-btn small dark" aria-pressed={mic} aria-label={mic ? "Turn mic off" : "Turn mic on"} onPress={onMic}><Icon n={mic ? "mic" : "micOff"} />{!touch && <Key>V</Key>}</Press>
        {mine?.alive && !voted && <>
          <Press className="sp-btn dark" disabled={!canVote} aria-pressed={pick === "skip"} onPress={() => setPick(pick === "skip" ? null : "skip")}>Skip</Press>
          <Press className="sp-btn main" disabled={!canVote || pick === null} onPress={() => { if (pick !== null) { setSent(true); onVote(pick); } }}>Confirm</Press>
        </>}
      </div>
      <Chat lines={chat} players={state.players} you={you} quick={!!mine?.alive} onChat={onChat} />
    </div>
  );
}

function Crate({ p }: { p: PublicPlayer }) {
  return (
    <div className="sp-crate">
      <svg viewBox="0 0 160 220" aria-hidden>
        <path d="M80 6c42 0 60 28 60 56 0 30-30 48-48 66H68C50 110 20 92 20 62 20 34 38 6 80 6z" fill="#ff7d33" /><path d="M80 6c16 14 22 34 22 56 0 30-8 48-14 66H72c-6-18-14-36-14-66 0-22 6-42 22-56z" fill="#f7ecd2" />
        <path d="M68 128 44 160M92 128l24 32" stroke="#f7ecd2" strokeWidth="2" />
      </svg>
      <Portrait look={p.look} big />
      <svg className="front" viewBox="0 0 160 220" aria-hidden><path d="M36 182h88v34H36z" fill="#b98046" /><path d="M36 193h88M36 205h88M54 182v34M106 182v34" stroke="#6f4623" strokeWidth="3" /></svg>
    </div>
  );
}

export function Result({ state, you, badge }: ResultProps) {
  const r = state.result;
  if (!r) return null;
  const find = (s: number) => state.players.find((p) => p.slot === s);
  const out = r.out === null ? undefined : find(r.out);
  const rows = Object.entries(r.tally).filter(([, v]) => v.length).sort((a, b) => b[1].length - a[1].length);
  const skipped = r.tally.skip?.length ?? 0;
  const most = Math.max(0, ...rows.map(([, v]) => v.length));
  const tie = rows.filter(([, v]) => v.length === most).length > 1;
  const why = !most ? "Nobody voted." : tie || skipped < most ? "The vote was a tie." : "Skip got the most votes.";
  return (
    <div className="sp-root sp-result">
      <Backdrop />
      {badge}
      <div className="sp-out" role="alert">
        {out && <Crate p={out} />}
        <div>
          <h1>{out ? (out.slot === you ? "You were voted out." : `${out.name} was voted out.`) : "Nobody was voted out."}</h1>
          <p className={r.role ?? ""}>{out ? (r.role === "cuckoo" ? `${out.slot === you ? "You were" : "It was"} ${state.settings.cuckoos === 1 ? "the" : "a"} cuckoo.` : r.role === "flock" ? `${out.slot === you ? "You were" : "It was"} a pigeon.` : "") : why}</p>
        </div>
      </div>
      <ul className="sp-tally">
        {rows.map(([k, voters]) => {
          const p = k === "skip" ? undefined : find(Number(k));
          return (
            <li key={k} className={`sp-ticket ${p && p === out ? "top" : ""}`}>
              {p ? <Portrait look={p.look} /> : <span className="sp-bird"><Icon n="x" /></span>}
              <b>{p ? p.name : "Skip"}</b><em>{voters.length}</em>
              <span className="sp-voters" aria-label={`Votes from ${voters.map((v) => find(v)?.name).join(", ")}`}>{voters.map((v) => { const q = find(v); return q && <span key={v} title={q.name}><Portrait look={q.look} />{q.name}</span>; })}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
