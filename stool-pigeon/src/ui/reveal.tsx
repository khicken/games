"use client";
import { TIMES } from "../shared/contracts";
import { Portrait } from "./kit";
import type { RevealProps } from "./props";

export function Reveal({ state, you, me, now }: RevealProps) {
  const bad = me.role === "cuckoo";
  const mine = state.players.find((p) => p.slot === you);
  const mates = state.players.filter((p) => me.mates.includes(p.slot));
  const two = state.settings.cuckoos === 2;
  const gone = state.phaseEnd ? TIMES.reveal * 1000 - (state.phaseEnd - now()) : 0;
  return (
    <div className={`sp-root sp-reveal ${bad ? "bad" : "good"}`} role="alert">
      <div className="sp-reveal-in">
        {mine && <Portrait look={mine.look} big />}
        <div className="sp-verdict">
          <h1>{bad ? two ? "You are a cuckoo." : "You are the cuckoo." : "You are a pigeon."}</h1>
          <p>{bad ? "Bag pigeons. Do not get caught." : two ? "Do your jobs. Find both cuckoos." : "Do your jobs. Find the cuckoo."}</p>
          {mates.length > 0 && <p className="sp-mates">{mates.map((m) => <span key={m.slot}><Portrait look={m.look} />{m.name} is a cuckoo too.</span>)}</p>}
        </div>
        <i className="sp-fuse" style={{ animationDuration: `${TIMES.reveal}s`, animationDelay: `${-Math.max(0, gone)}ms` }} />
      </div>
    </div>
  );
}
