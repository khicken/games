"use client";
import { useEffect, useState } from "react";
import { Portrait, Press, Stamp } from "./kit";
import { Backdrop } from "./logo";
import type { OverProps } from "./props";
import { SoundButton } from "./sound";

const WHY = {
  jobs: "The pigeons finished every job.",
  votes: "The pigeons voted out the cuckoo.",
  numbers: "There are not enough pigeons left to stop the cuckoo.",
  crisis: "The emergency was not fixed in time.",
  left: "The other side left the game.",
};
export function OverScreen({ state, over, you, role, badge, onAgain, onLeave }: OverProps) {
  // "Play again" moves all players to the lobby, so give them time to read this.
  const [ready, setReady] = useState(false);
  useEffect(() => { const id = setTimeout(() => setReady(true), 6000); return () => clearTimeout(id); }, []);
  const cuckoos = state.players.filter((p) => over.cuckoos.includes(p.slot));
  const flock = state.players.filter((p) => !over.cuckoos.includes(p.slot));
  const boss = state.players.find((p) => p.slot === state.host);
  const name = (slot: number) => (slot === you ? "you" : state.players.find((p) => p.slot === slot)?.name ?? "a cuckoo");
  const fate = (slot: number) => {
    const l = over.lost.find((x) => x.slot === slot);
    return !l ? (state.players.find((p) => p.slot === slot)?.alive ? "Made it" : "Left the game") : l.by === null ? "Voted out by mistake" : many ? `Bagged by ${name(l.by)} at ${l.where}` : `Bagged at ${l.where}`;
  };
  const many = over.cuckoos.length > 1;
  return (
    <div className={`sp-root sp-over ${over.winner}`}>
      <Backdrop />
      <div className="sp-over-in">
        <header role="alert">
          <div className="sp-you">{badge}{role && <Stamp tone={role === over.winner ? "mint" : "red"}>{role === over.winner ? "You won" : "You lost"}</Stamp>}</div>
          <h1>{over.winner === "flock" ? "The pigeons win" : many ? "The cuckoos win" : "The cuckoo wins"}</h1>
          <p>{many ? WHY[over.why].replace("the cuckoo", "the cuckoos") : WHY[over.why]}{over.unfixed.length > 0 && ` Still broken: ${over.unfixed.join(" and ")}.`}</p>
        </header>
        <section className="sp-ticket sp-unmask">
          <h2>{many ? "The cuckoos were" : "The cuckoo was"}</h2>
          <ul>{cuckoos.map((p) => <li key={p.slot}><Portrait look={p.look} big /><b>{p.slot === you ? "You" : p.name}</b></li>)}</ul>
        </section>
        <ul className="sp-rest" aria-label="The pigeons">{flock.map((p) => <li key={p.slot} className={p.alive ? "" : "gone"}><Portrait look={p.look} /><span>{p.slot === you ? "You" : p.name}</span><small>{fate(p.slot)}</small></li>)}</ul>
        <footer>
          <SoundButton />
          <Press className="sp-btn dark" onPress={onLeave}>Leave</Press>
          {state.host === you ? <Press className="sp-btn main" disabled={!ready} onPress={onAgain}>Play again</Press> : <p className="sp-plate sp-wait">Waiting for {boss?.name ?? "the host"}.</p>}
        </footer>
      </div>
    </div>
  );
}
