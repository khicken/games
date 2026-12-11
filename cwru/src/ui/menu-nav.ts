"use client";

// Moving around a menu without a mouse. Arrow keys and a controller (D-pad or left stick) jump to the nearest button in
// that direction; A presses it, B or Menu goes back. The game ignores the pad while a menu is open, so this polls it.

import { useEffect, useRef, type RefObject } from "react";

type Dir = "up" | "down" | "left" | "right";
const FOCUS = "button:not(:disabled), input:not(:disabled), a[href], [tabindex='0']";

/** Buttons on screen inside root: only the top layer counts, so nothing behind an open sheet is picked. */
function targets(root: HTMLElement) {
  const out: { el: HTMLElement; r: DOMRect }[] = [];
  for (const el of root.querySelectorAll<HTMLElement>(FOCUS)) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (top && !el.contains(top) && !top.contains(el)) continue;
    out.push({ el, r });
  }
  return out;
}

function focus(el: HTMLElement) {
  el.focus({ focusVisible: true } as FocusOptions);
  el.scrollIntoView({ block: "nearest" });
}

export function moveFocus(root: HTMLElement, dir: Dir) {
  const list = targets(root);
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !root.contains(cur)) {
    const first = root.querySelector<HTMLElement>("[data-first]") ?? list[0]?.el;
    if (first) focus(first);
    return;
  }
  const c = cur.getBoundingClientRect();
  const v = dir === "up" || dir === "down";
  const sign = dir === "down" || dir === "right" ? 1 : -1;
  let best: HTMLElement | null = null, bd = Infinity;
  for (const { el, r } of list) {
    if (el === cur) continue;
    // how far past this button's edge, and how far off its line
    const ahead = v ? (sign > 0 ? r.top - c.top : c.bottom - r.bottom) : sign > 0 ? r.left - c.left : c.right - r.right;
    if (ahead < 3) continue;
    const gap = v ? Math.max(0, sign > 0 ? r.top - c.bottom : c.top - r.bottom) : Math.max(0, sign > 0 ? r.left - c.right : c.left - r.right);
    const off = v ? Math.max(0, Math.max(r.left - c.right, c.left - r.right)) : Math.max(0, Math.max(r.top - c.bottom, c.top - r.bottom));
    const mid = v ? Math.abs(r.left - c.left) : Math.abs(r.top + r.height / 2 - c.top - c.height / 2);
    const d = gap + off * 3 + mid * 0.15;
    if (d < bd) (bd = d), (best = el);
  }
  if (best) focus(best);
}

function nudge(el: HTMLInputElement, sign: number) {
  const step = (Number(el.max) - Number(el.min)) / 20;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  set.call(el, String(Number(el.value) + step * sign)); // React listens for the native setter
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

const isRange = (el: Element | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === "range";

export function useMenuNav(root: RefObject<HTMLElement | null>, onBack: () => void) {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    const go = (dir: Dir) => {
      const el = root.current;
      if (!el) return;
      const a = document.activeElement;
      if (isRange(a) && (dir === "left" || dir === "right")) return nudge(a, dir === "right" ? 1 : -1);
      moveFocus(el, dir);
    };
    const kd = (e: KeyboardEvent) => {
      const d = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as Record<string, Dir>)[e.code];
      if (!d || e.altKey || e.ctrlKey || e.metaKey) return;
      const a = document.activeElement;
      if (a instanceof HTMLInputElement && (a.type !== "range" || d === "left" || d === "right")) return;
      e.preventDefault();
      go(d);
    };
    window.addEventListener("keydown", kd);

    // Controller. Press counts only if the button was up after the menu opened; A and back act on release, so the same
    // press never reaches the game.
    let raf = 0, armed = false;
    let was = { a: false, back: false };
    let dir: Dir | null = null, rep = 0;
    const poll = (now: number) => {
      raf = requestAnimationFrame(poll);
      const p = navigator.getGamepads?.().find((g) => g && g.mapping === "standard") ?? null;
      if (!p) return;
      const b = (i: number) => !!p.buttons[i]?.pressed;
      const s = { a: b(0), back: b(1) || b(9) };
      const x = p.axes[0] ?? 0, y = p.axes[1] ?? 0;
      const d: Dir | null = b(12) || y < -0.6 ? "up" : b(13) || y > 0.6 ? "down" : b(14) || x < -0.6 ? "left" : b(15) || x > 0.6 ? "right" : null;
      if (!armed) {
        armed = !s.a && !s.back && !d;
        return;
      }
      if (d !== dir) {
        dir = d;
        rep = now + 380;
        if (d) go(d);
      } else if (d && now > rep) {
        rep = now + 110;
        go(d);
      }
      if (was.a && !s.a) {
        const el = document.activeElement as HTMLElement | null;
        if (el && root.current?.contains(el)) el.click();
        else if (root.current) moveFocus(root.current, "down");
      }
      const wasBack = was.back;
      was = s;
      if (wasBack && !s.back) back.current();
    };
    raf = requestAnimationFrame(poll);
    return () => {
      window.removeEventListener("keydown", kd);
      cancelAnimationFrame(raf);
    };
  }, [root]);
}
