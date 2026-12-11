"use client";

// Campus chat, bottom-left. Closed: a small "Campus chat  Enter" pill with the last few lines fading above it.
// Open (Enter, or click the pill): a frosted glass panel with the history and an input. Enter sends, Esc closes.

import { useEffect, useRef, useState } from "react";
import type { ChatLine } from "@/game/contracts";
import { playUi } from "@/game/audio";
import { IChat } from "./icons";
import { Key, cx, useNow, type Device } from "./kit";

const SHOW_MS = 9000;
const COLORS = ["#a6d2e6", "#ffb980", "#a3d977", "#d2b4ff", "#ffe08a", "#8fe0d2", "#ffadbd", "#a9c4ff"];
function color(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

function Line({ l, dark }: { l: ChatLine; dark?: boolean }) {
  if (l.from === "system") return <span className="text-white/55 italic">{l.text}</span>;
  return (
    <>
      {l.near && <span className="mr-[.4rem] text-[.86rem] font-semibold text-sky">Nearby</span>}
      <span className="font-semibold" style={{ color: dark ? "#2359ef" : l.from === "me" ? "#ffffff" : color(l.name) }}>
        {l.name}
      </span>
      <span className="ml-[.45rem] text-white/90">{l.text}</span>
    </>
  );
}

export function Chat({ lines, open, device, onSend, onClose, onOpen, compact }: { lines: ChatLine[]; open: boolean; device: Device; onSend: (s: string) => void; onClose: () => void; onOpen: () => void; compact?: boolean }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const now = useNow(1000);

  useEffect(() => {
    if (open) {
      setText("");
      // Focus after the opening key event finishes, so the Enter that opened it does not also submit.
      const t = setTimeout(() => input.current?.focus(), 0);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [lines.length, open]);

  if (open) {
    return (
      <div className="glass cwru-pop pointer-events-auto flex w-[24rem] max-w-[calc(100vw-2rem)] flex-col rounded-tr-[1.9rem]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-[.6rem] px-[1rem] pt-[.8rem]">
          <span className="lbl font-display text-[1.25rem] text-white">Campus chat</span>
          {device === "keyboard" && <Key k="Enter" className="text-[.86rem]" />}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClose} className="lbl ml-auto cursor-pointer text-[.77rem] text-white/50 hover:text-white">
            Close
          </button>
        </div>
        <div ref={list} className="cwru-scroll mt-[.5rem] flex max-h-[13rem] min-h-[3rem] flex-col gap-[.3rem] overflow-y-auto px-[1rem] text-[.84rem] leading-snug">
          {lines.slice(-40).map((l) => (
            <div key={l.id} className="break-words">
              <Line l={l} dark />
            </div>
          ))}
        </div>
        <form
          className="m-[.7rem] flex items-center gap-[.4rem] rounded-[.2rem] rounded-tr-[.9rem] border border-white/25 p-[.25rem] pl-[.95rem] focus-within:border-sky/60"
          onSubmit={(e) => {
            e.preventDefault();
            const s = text.trim();
            if (s) onSend(s.slice(0, 160));
            onClose();
          }}
        >
          <input
            ref={input}
            value={text}
            maxLength={160}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            onBlur={() => setTimeout(onClose, 120)}
            placeholder="Say something to people nearby"
            className="h-[2rem] min-w-0 flex-1 bg-transparent text-[.88rem] text-white outline-none placeholder:text-white/40"
          />
          <button type="submit" onMouseDown={(e) => e.preventDefault()} onClick={() => playUi("click")} className="lbl h-[2rem] cursor-pointer rounded-[.15rem] rounded-tr-[.7rem] bg-sky px-[.9rem] text-[.77rem] text-[#fff]">
            Send
          </button>
        </form>
        {device === "keyboard" ? <div className="lbl px-[1rem] pb-[.75rem] text-[.76rem] text-white/35">Enter to send · Esc to close</div> : <div className="h-[.1rem]" />}
      </div>
    );
  }

  const recent = lines.filter((l) => now - l.at < SHOW_MS).slice(compact ? -2 : -5);
  return (
    <div className={cx("flex flex-col items-start gap-[.6rem]", compact ? "w-[16rem]" : "w-[24rem] max-w-[42vw]")}>
      <div className="pointer-events-none flex flex-col gap-[.25rem]">
        {recent.map((l) => {
          const fade = now - l.at > SHOW_MS - 1500;
          return (
            <div key={l.id} className={cx("on-world cwru-fade text-[.82rem] leading-snug break-words transition-opacity duration-[1500ms]", fade ? "opacity-0" : "opacity-100")}>
              <Line l={l} />
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          playUi("chat");
          onOpen();
        }}
        aria-label="Open campus chat"
        className="glass-soft pointer-events-auto flex h-[2.2rem] cursor-pointer items-center gap-[.6rem] rounded-full pr-[.45rem] pl-[1rem] text-white/75 transition hover:bg-white/12 hover:text-white"
      >
        {device === "touch" ? <IChat className="text-[.95rem]" /> : null}
        <span className="lbl text-[.77rem]">Campus chat</span>
        {device === "keyboard" ? <Key k="Enter" className="text-[.83rem]" /> : <span className="w-[.2rem]" />}
      </button>
    </div>
  );
}
