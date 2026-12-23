"use client";
import { useEffect, useRef, useState } from "react";
import type { PublicPlayer } from "../shared/contracts";
import { Field, Portrait, useKey, useTouch } from "./kit";
import type { ChatLine } from "./props";

// A tap that was meant for the game can land here when a meeting opens, so the first second does nothing.
const QUICK = ["Where were you?", "I saw it happen", "Not me", "Let’s skip"];
export function Chat({ lines, players, you, quick, onChat, note }: { lines: ChatLine[]; players: PublicPlayer[]; you: number; quick?: boolean; onChat(t: string): void; note?: string }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const touch = useTouch();
  const born = useRef(0);
  useEffect(() => { born.current = performance.now(); }, []);
  useEffect(() => { box.current?.scrollTo(0, box.current.scrollHeight); }, [lines.length]);
  useKey((e) => {
    if (e.key !== "Enter" || document.activeElement instanceof HTMLButtonElement) return;
    e.preventDefault();
    form.current?.querySelector("input")?.focus();
  });
  return (
    <section className="sp-ticket sp-chat" aria-label="Chat">
      <div className="sp-lines" ref={box} role="log">
        {lines.length === 0 && <p className="sp-note">{note ?? "No messages yet."}</p>}
        {lines.map((l) => {
          const p = players.find((x) => x.slot === l.slot);
          return <p key={l.id} className={`${l.slot === you ? "me" : ""} ${l.ghost ? "ghost" : ""}`}>{p && <Portrait look={p.look} />}<span><b>{p?.name ?? "Bird"}</b> {l.text}</span></p>;
        })}
      </div>
      {quick && <div className="sp-quick">{QUICK.map((q) => <button key={q} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { if (performance.now() - born.current > 1000) onChat(q); }}>{q}</button>)}</div>}
      <form ref={form} onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t) onChat(t); setText(""); }}>
        <Field aria-label="Message" value={text} maxLength={120} placeholder={touch ? "Type a message" : "Press Enter to chat"} enterKeyHint="send" onChange={(e) => setText(e.target.value)} />
        <button className="sp-btn small main" type="submit">Send</button>
      </form>
    </section>
  );
}
