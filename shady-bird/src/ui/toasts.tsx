"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Key, Press, useTouch } from "./kit";
import type { Hint, Toast } from "./props";

export function useToasts(ms = 2600) {
  const [items, set] = useState<Toast[]>([]);
  const n = useRef(0);
  const push = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = ++n.current;
    set((q) => [...q.filter((t) => t.text !== text).slice(-1), { id, text, tone }]);
    setTimeout(() => set((q) => q.filter((t) => t.id !== id)), ms);
  }, [ms]);
  return [items, push] as const;
}
export const Toasts = ({ items }: { items: Toast[] }) => <div className="sp-toasts" aria-live="polite">{items.map((t) => <p key={t.id} className={t.tone}>{t.text}</p>)}</div>;

// Job, report, bell and hatch need no hint: the context button already shows the key and the action.
export const HINTS = {
  move: { id: "move", key: "WASD", touch: "Left thumb", text: "Walk around" },
  map: { id: "map", key: "M", touch: "Map button", text: "Find your jobs" },
  fix: { id: "fix", key: "Hold E", touch: "Hold button", text: "Stand here and hold to fix it" },
  bag: { id: "bag", key: "Q", touch: "Bag button", text: "Bag a pigeon that is alone" },
  mimic: { id: "mimic", key: "F", touch: "Disguise button", text: "Look like another bird" },
  trouble: { id: "trouble", key: "R", touch: "Sabotage button", text: "Break something" },
} satisfies Record<string, Hint>;
export type HintId = keyof typeof HINTS;

const SEEN = "shady-bird:hints";
const read = (): string[] => { try { const v = JSON.parse(localStorage.getItem(SEEN) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
// Give the hints that fit the moment, most urgent first. Returns the first one that the player has not seen.
// Call done(id) when the player does the action. A chip also counts as seen after 9 s on screen.
export function useHint(fit: HintId[]) {
  const [seen, setSeen] = useState<string[] | null>(null);
  useEffect(() => setSeen(read()), []);
  const id = seen ? fit.find((h) => !seen.includes(h)) : undefined;
  const done = useCallback((h: HintId) => setSeen(() => {
    const next = [...new Set([...read(), h])];
    try { localStorage.setItem(SEEN, JSON.stringify(next)); } catch {}
    return next;
  }), []);
  useEffect(() => { if (id) { const t = setTimeout(() => done(id), 9000); return () => clearTimeout(t); } }, [id, done]);
  return useMemo(() => ({ hint: id ? HINTS[id] : null, done }), [id, done]);
}
export function HintChip({ hint, onDone }: { hint: Hint | null; onDone?(id: HintId): void }) {
  const touch = useTouch();
  if (!hint) return null;
  return <Press className="sp-hint" aria-label={`Tip: ${hint.text}. Press to hide`} onPress={() => onDone?.(hint.id as HintId)}><Key>{touch ? hint.touch : hint.key}</Key>{hint.text}</Press>;
}
