export type Action = "use" | "use-up" | "bag" | "mimic" | "trouble" | "map" | "mic" | "esc";
export type Input = {
  read(out: { x: number; z: number }): void; // +x east, +z south, length 0..1. Call each frame: it also polls the gamepad.
  on(fn: (a: Action) => void): () => void;
  readonly touch: boolean;
  setStick(x: number, z: number): void;
  setLocked(on: boolean): void; // a menu or a job is open: no movement, and only esc, map and mic work
  dispose(): void;
};

const KEYS: Record<string, Action> = { KeyE: "use", Space: "use", KeyQ: "bag", KeyF: "mimic", KeyR: "trouble", KeyM: "map", KeyV: "mic", Escape: "esc" };
const MOVE: Record<string, number> = { KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, KeyA: 4, ArrowLeft: 4, KeyD: 8, ArrowRight: 8 };
// Standard gamepad: A use, B esc, X bag, Y mimic, LB trouble, RB mic, back map, start esc.
const PAD: readonly (Action | null)[] = ["use", "esc", "bag", "mimic", "trouble", "mic", null, null, "map", "esc"];
const STICK = 52; // px from the center to full speed

const typing = () => {
  const a = document.activeElement as HTMLElement | null;
  return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || a.isContentEditable);
};

export function createInput(el: HTMLElement): Input {
  const stop = new AbortController();
  const o = { signal: stop.signal };
  const fns = new Set<(a: Action) => void>();
  const held = new Set<string>();
  let locked = false;
  let touch = matchMedia("(pointer: coarse)").matches;
  let sx = 0, sz = 0; // the touch stick
  let ex = 0, ez = 0; // setStick
  let using = 0; // how many inputs hold "use"
  let pads = 0;
  const pad = PAD.map(() => false);

  const send = (a: Action) => { for (const f of fns) f(a); };
  const press = (a: Action) => {
    if (locked && a !== "esc" && a !== "map" && a !== "mic") return;
    if (a === "use" && using++ > 0) return;
    send(a);
  };
  const release = (a: Action) => { if (a === "use" && using > 0 && --using === 0) send("use-up"); };
  const clear = () => {
    held.clear();
    pad.fill(false);
    if (using) { using = 0; send("use-up"); }
  };

  addEventListener("keydown", (e) => {
    // macOS sends no keyup for a key that goes up while Cmd is down.
    if (e.metaKey) return clear();
    if (e.ctrlKey || e.altKey) return;
    if (typing()) { if (e.code === "Escape") send("esc"); return; }
    const a = KEYS[e.code];
    if (!a && !MOVE[e.code]) return;
    if (!locked) e.preventDefault();
    if (e.repeat || held.has(e.code)) return;
    held.add(e.code);
    if (a) press(a);
  }, o);
  addEventListener("keyup", (e) => {
    if (e.key === "Meta") return clear();
    if (held.delete(e.code) && KEYS[e.code]) release(KEYS[e.code]);
  }, o);
  addEventListener("blur", () => { clear(); lift(); }, o);
  document.addEventListener("visibilitychange", () => { if (document.hidden) { clear(); lift(); } }, o);
  document.addEventListener("focusin", () => { if (typing()) clear(); }, o);
  addEventListener("gamepadconnected", () => { pads++; }, o);
  addEventListener("gamepaddisconnected", () => { pads = Math.max(0, pads - 1); clear(); }, o);
  if (navigator.getGamepads?.().some(Boolean)) pads = 1;

  // ---------- floating stick ----------
  const base = document.createElement("div");
  base.setAttribute("aria-hidden", "true");
  base.style.cssText = "position:fixed;left:0;top:0;width:128px;height:128px;margin:-64px;border-radius:50%;background:#1c203355;border:2px solid #ffffff55;pointer-events:none;opacity:0;transition:opacity .12s;z-index:5";
  const knob = document.createElement("div");
  knob.style.cssText = "position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px;border-radius:50%;background:#ffffffb8;box-shadow:0 2px 8px #0006";
  base.appendChild(knob);
  document.body.appendChild(base);
  const oldAction = el.style.touchAction;
  el.style.touchAction = "none";
  let id = -1, bx = 0, by = 0;
  const lift = () => {
    if (id < 0) return;
    id = -1; sx = sz = 0;
    base.style.opacity = "0";
    knob.style.transform = "";
  };
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    touch = true;
    if (id >= 0 || locked || e.clientX > innerWidth * 0.45) return;
    id = e.pointerId; bx = e.clientX; by = e.clientY; sx = sz = 0;
    try { el.setPointerCapture(id); } catch {}
    base.style.transform = `translate(${bx}px,${by}px)`;
    base.style.opacity = "1";
  }, o);
  el.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - bx, dy = e.clientY - by;
    const d = Math.hypot(dx, dy);
    if (d > STICK) {
      // The base follows a thumb that goes too far, so a turn back is immediate.
      bx += dx * (1 - STICK / d); by += dy * (1 - STICK / d);
      dx *= STICK / d; dy *= STICK / d;
      base.style.transform = `translate(${bx}px,${by}px)`;
    }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const m = Math.min(1, d / STICK);
    // Small dead zone, and full speed at 70% of the way.
    const k = m < 0.12 ? 0 : Math.min(1, m / 0.7) / Math.max(1e-3, Math.hypot(dx, dy));
    sx = dx * k; sz = dy * k;
  }, o);
  const up = (e: PointerEvent) => { if (e.pointerId === id) lift(); };
  el.addEventListener("pointerup", up, o);
  el.addEventListener("pointercancel", up, o);
  el.addEventListener("lostpointercapture", up, o);

  return {
    read(out) {
      let x = sx + ex, z = sz + ez;
      let bits = 0;
      for (const k of held) bits |= MOVE[k] ?? 0;
      x += (bits & 8 ? 1 : 0) - (bits & 4 ? 1 : 0);
      z += (bits & 2 ? 1 : 0) - (bits & 1 ? 1 : 0);
      if (pads) {
        for (const g of navigator.getGamepads()) {
          if (!g || g.mapping !== "standard") continue;
          const gx = g.axes[0], gz = g.axes[1], d = Math.hypot(gx, gz);
          if (d > 0.18) { const k = Math.min(1, (d - 0.18) / 0.7) / d; x += gx * k; z += gz * k; }
          x += (g.buttons[15]?.pressed ? 1 : 0) - (g.buttons[14]?.pressed ? 1 : 0);
          z += (g.buttons[13]?.pressed ? 1 : 0) - (g.buttons[12]?.pressed ? 1 : 0);
          for (let i = 0; i < PAD.length; i++) {
            const a = PAD[i], on = !!g.buttons[i]?.pressed;
            if (!a || on === pad[i]) continue;
            pad[i] = on;
            if (on) press(a); else release(a);
          }
          break; // one player, one pad
        }
      }
      if (locked) x = z = 0;
      const d = Math.hypot(x, z);
      out.x = d > 1 ? x / d : x;
      out.z = d > 1 ? z / d : z;
    },
    on(fn) { fns.add(fn); return () => { fns.delete(fn); }; },
    get touch() { return touch; },
    setStick(x, z) { ex = x; ez = z; },
    setLocked(on) {
      if (on === locked) return;
      locked = on;
      if (!on) return;
      lift();
      if (using) { using = 0; send("use-up"); }
    },
    dispose() {
      stop.abort();
      fns.clear();
      base.remove();
      el.style.touchAction = oldAction;
    },
  };
}
