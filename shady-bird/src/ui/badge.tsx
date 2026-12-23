"use client";
import type { ReactNode } from "react";
import type { PrivateState, PublicState } from "../shared/contracts";

// The player's own role, and only that: it reads nothing about the other birds but their names.
// The only other roles it can name are me.mates, which the server sends to a cuckoo only.

// The role has a shape as well as a color and a word: round for a pigeon, a diamond with a mask for a cuckoo.
function Mark({ kind }: { kind: "flock" | "cuckoo" | "wait" }) {
  return (
    <svg className="sp-role-mark" viewBox="0 0 48 48" aria-hidden>
      {kind === "cuckoo" ? <path className="face" d="M24 2 46 24 24 46 2 24z" /> : <circle className="face" cx="24" cy="24" r="21" />}
      {kind === "wait" ? <path d="M15 14h18M15 34h18M17 14c0 10 14 10 14 20M31 14c0 10-14 10-14 20" /> : <>
        {kind === "cuckoo" && <path className="mask" d="M10 17h28v10l-6 2-8-4-8 4-6-2z" />}
        <path className="eye" d={kind === "cuckoo" ? "M14 22h6M28 22h6" : "M13 20h8M27 20h8M17 20v4M31 20v4"} />
        <path className="beak" d="M19 28h10c1 5-2 9-5 11-2-3-5-6-5-11z" />
      </>}
    </svg>
  );
}

export type BadgeProps = {
  state: PublicState;
  you: number;
  me: PrivateState;
  out?: "bagged" | "sent" | null;
};
function read({ state, you, me, out }: BadgeProps) {
  const mine = state.players.find((p) => p.slot === you);
  const kind = me.waiting ? "wait" as const : me.role;
  const name = kind === "wait" ? "Waiting" : kind === "cuckoo" ? "Cuckoo" : "Pigeon";
  const how = kind === "wait" || me.alive ? "" : out === "bagged" || mine?.gone === "bagged" ? "bagged" : out === "sent" || mine?.gone === "voted" ? "voted out" : "out";
  const mates = kind === "cuckoo" ? state.players.filter((p) => me.mates.includes(p.slot)).map((p) => p.name) : [];
  return { kind, name, how, mates };
}

const Name = ({ name, how }: { name: string; how: string }) => <b>{name}{how && <i>, {how}</i>}</b>;

// The badge that stays on the game screen.
export function RoleBadge({ intro, look, ...p }: BadgeProps & { intro?: boolean; look?: ReactNode }) {
  const { kind, name, how, mates } = read(p);
  const two = p.state.settings.cuckoos === 2;
  const jobsLeft = p.me.jobs.some((j) => !j.done);
  const goal = kind === "wait" ? "You play in the next game."
    : how ? kind === "cuckoo" ? "Ghost: watch the game." : jobsLeft ? "Ghost: you can still finish your jobs." : "Ghost: your jobs are done."
    : kind === "cuckoo" ? "Bag pigeons. Don’t get caught."
    : two ? "Finish the jobs. Find the cuckoos." : "Finish the jobs. Find the cuckoo.";
  return (
    <section className={`sp-role ${kind} ${intro ? "intro" : ""}`} role="status" aria-label="Your role">
      <Mark kind={kind} />
      <Name name={name} how={how} />
      <p>{goal}</p>
      {mates.length > 0 && <p className="extra">{mates.join(" and ")}: cuckoo too.</p>}
      {look && <p className="extra look">{look}</p>}
    </section>
  );
}

// The short form for the screens that cover the game.
export function RoleChip({ className = "", ...p }: BadgeProps & { className?: string }) {
  const { kind, name, how } = read(p);
  return (
    <span className={`sp-role chip ${kind} ${className}`} aria-label={`Your role: ${name}${how ? `, ${how}` : ""}`}>
      <Mark kind={kind} />
      <small>You</small>
      <Name name={name} how={how} />
    </span>
  );
}
