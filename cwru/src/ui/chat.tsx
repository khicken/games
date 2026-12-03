"use client";

// Chat: bottom-left. Enter opens the box (the game calls onChatFocus), Enter sends, Esc or an empty Enter closes.
// Lines fade a few seconds after they arrive while the box is closed. System lines (joins) are styled apart.

import { useEffect, useRef, useState } from "react";
import type { ChatLine } from "@/game/contracts";
import { playUi } from "@/game/audio";
import { IChat } from "./icons";
import { Key, cx, useNow, type Device } from "./kit";

const SHOW_MS = 9000;
const COLORS = ["#a6d2e6", "#ff9239", "#61a530", "#c9a0ff", "#ffd166", "#7ad7c8", "#ff8fa3", "#8fb3ff"];
function color(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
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

  const shown = open ? lines.slice(-40) : lines.filter((l) => now - l.at < SHOW_MS).slice(compact ? -2 : -7);

  return (
    <div className={cx("flex w-[25rem] max-w-[42vw] flex-col gap-[.4rem]", compact && "w-[18rem]")}>
      <div ref={list} className={cx("cwru-scroll flex flex-col gap-[.2rem] overflow-y-auto pr-[.2rem]", open ? "pointer-events-auto max-h-[14rem] rounded-[.8rem] bg-navy/55 p-[.5rem] backdrop-blur-md" : "pointer-events-none max-h-[12rem]")}>
        {shown.map((l) => {
          const age = now - l.at;
          const fade = !open && age > SHOW_MS - 1500;
          return (
            <div key={l.id} className={cx("cwru-fade cwru-shadow text-[.88rem] leading-snug break-words transition-opacity duration-[1500ms]", fade ? "opacity-0" : "opacity-100", !open && "w-fit max-w-full rounded-[.5rem] bg-navy/45 px-[.5rem] py-[.12rem] backdrop-blur-sm")}>
              {l.from === "system" ? (
                <span className="font-semibold text-sky/90 italic">{l.text}</span>
              ) : (
                <>
                  <span className="font-bold" style={{ color: l.from === "me" ? "#ffffff" : color(l.name) }}>
                    {l.name}
                  </span>
                  <span className="text-white/50">: </span>
                  <span className="text-white/95">{l.text}</span>
                </>
              )}
            </div>
          );
        })}
      </div>
      {open ? (
        <form
          className="cwru-pop pointer-events-auto flex items-center gap-[.4rem] rounded-[.8rem] border border-sky/50 bg-navy/85 p-[.3rem] pl-[.8rem] shadow-lg backdrop-blur-md"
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
            placeholder="Say something to everyone nearby…"
            className="h-[2.1rem] min-w-0 flex-1 bg-transparent text-[.95rem] font-semibold text-white outline-none placeholder:text-white/40"
          />
          <button type="submit" onClick={() => playUi("click")} className="h-[2.1rem] cursor-pointer rounded-[.6rem] bg-force px-[.9rem] font-display text-[.9rem] font-bold">
            Send
          </button>
        </form>
      ) : device === "touch" ? (
        <button type="button" onClick={onOpen} className="pointer-events-auto grid h-[2.4rem] w-[2.4rem] place-items-center rounded-full border border-line bg-glass text-[1.1rem] backdrop-blur-md" aria-label="Chat">
          <IChat />
        </button>
      ) : (
        <div className="pointer-events-none flex w-fit items-center gap-[.4rem] rounded-full bg-navy/45 py-[.2rem] pr-[.6rem] pl-[.25rem] text-[.75rem] font-semibold text-white/80 backdrop-blur-sm">
          <Key k="Enter" device={device} /> to chat
        </div>
      )}
    </div>
  );
}
