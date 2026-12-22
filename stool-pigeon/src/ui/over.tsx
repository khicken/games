"use client";
import { Portrait, Press, Stamp } from "./kit";
import { Backdrop } from "./logo";
import type { OverProps } from "./props";

const WHY = {
  jobs: "The flock finished every job.",
  votes: "Every cuckoo was sent away.",
  numbers: "Too few pigeons are left.",
  crisis: "Nobody fixed the trouble in time.",
  left: "The other side left the game.",
};
export function OverScreen({ state, over, you, role, onAgain, onLeave }: OverProps) {
  const cuckoos = state.players.filter((p) => over.cuckoos.includes(p.slot));
  const flock = state.players.filter((p) => !over.cuckoos.includes(p.slot));
  const boss = state.players.find((p) => p.slot === state.host);
  const many = over.cuckoos.length > 1;
  return (
    <div className={`sp-root sp-over ${over.winner}`}>
      <Backdrop />
      <div className="sp-over-in">
        <header role="alert">
          {role && <Stamp tone={role === over.winner ? "mint" : "red"}>{role === over.winner ? "You won" : "You lost"}</Stamp>}
          <h1>{over.winner === "flock" ? "The flock wins" : many ? "The cuckoos win" : "The cuckoo wins"}</h1>
          <p>{WHY[over.why]}</p>
        </header>
        <section className="sp-ticket sp-unmask">
          <h2>{many ? "The cuckoos were" : "The cuckoo was"}</h2>
          <ul>{cuckoos.map((p) => <li key={p.slot}><Portrait look={p.look} big /><b>{p.slot === you ? "You" : p.name}</b></li>)}</ul>
        </section>
        <ul className="sp-rest" aria-label="The flock">{flock.map((p) => <li key={p.slot} className={p.alive ? "" : "gone"}><Portrait look={p.look} /><span>{p.slot === you ? "You" : p.name}</span></li>)}</ul>
        <footer>
          <Press className="sp-btn dark" onPress={onLeave}>Leave</Press>
          {state.host === you ? <Press className="sp-btn main" onPress={onAgain}>Play again</Press> : <p className="sp-plate sp-wait">Waiting for {boss?.name ?? "the host"}.</p>}
        </footer>
      </div>
    </div>
  );
}
