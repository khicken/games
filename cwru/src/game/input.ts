import type { EmoteId, Input, InputState, TouchButton } from "./contracts";

// Keyboard + mouse, gamepad (standard mapping), touch. Call update() once at frame start, then read state.
// Mouse look: click the canvas to capture the mouse (that click never attacks). Without a lock (lock refused,
// lock turned off, or before the first click) left- or right-drag looks around. Touch: drag on the canvas looks,
// pinch zooms; the on-screen stick and buttons come from the UI through setTouchStick / setTouchButton.

export const EMOTE_KEYS: readonly EmoteId[] = ["wave", "dance", "cheer", "sit", "clap", "point", "laugh", "flex"];

type TouchBtn = TouchButton;

/** createInput returns these extras on top of the contracts Input. */
export interface InputX extends Input {
  /** True while the mouse is captured. */
  readonly locked: boolean;
  /** Allow click-to-capture (default on). Off: drag to look, left click = primary. */
  setPointerLock(on: boolean): void;
  /** Capture the mouse now (call from a click handler, e.g. after a menu closes). */
  requestLock(): void;
  /** Turn crawl mode off (player stood up by jumping). */
  setCrawl(on: boolean): void;
  /** Look sensitivity multiplier (default 1) and invert-Y. */
  setLookSettings(sens: number, invertY: boolean): void;
  /** While on, the H key belongs to the game (hold to give up): it is held as giveUp and hidden from the UI's H shortcut. */
  setClaimH(on: boolean): void;
  /** Rumble a gamepad (strength 0..1). */
  rumble(strength: number, seconds: number): void;
}

const MOUSE_LOCKED = 0.0023; // rad per px
const MOUSE_DRAG = 0.0058;
const TOUCH_LOOK = 0.0065;
const PAD_LOOK_X = 2.8; // rad/s at full stick
const PAD_LOOK_Y = 1.8;
const DRAG_CLICK_PX = 6;

const MOVE = {
  f: ["KeyW", "ArrowUp"],
  b: ["KeyS", "ArrowDown"],
  l: ["KeyA", "ArrowLeft"],
  r: ["KeyD", "ArrowRight"],
} as const;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function blank(): InputState {
  return {
    moveX: 0, moveY: 0, run: false, jump: false, crawl: false, primary: false, guard: false, interact: false, grab: false,
    lookX: 0, lookY: 0, zoom: 0, emote: null, map: false, chat: false, menu: false, device: "keyboard",
    bike: false, board: false, bell: false, tag: false, no: false, giveUp: false, nearChat: false,
  };
}

export function createInput(dom: HTMLElement): InputX {
  const state = blank();
  const keys = new Set<string>();
  const latch = { jump: false, primary: false, interact: false, grab: false, map: false, chat: false, menu: false, bike: false, board: false, bell: false, tag: false, no: false, nearChat: false };
  let claimH = false;
  let padGiveUp = false;
  let emoteLatch: EmoteId | null = null;
  let crawl = false;
  let enabled = true;
  let lockAllowed = true;
  let lockFailed = false;
  let selfExit = false;
  let sens = 1, invY = false;
  let lookX = 0, lookY = 0, zoom = 0;
  let device: InputState["device"] = "keyboard";
  let disposed = false;

  // mouse
  let mouseGuard = false;
  let dragBtn = -1, lastX = 0, lastY = 0, dragDist = 0, downAt = 0;

  // touch (from UI)
  let stickX = 0, stickY = 0;
  const tdown: Record<TouchBtn, boolean> = { jump: false, primary: false, guard: false, interact: false, grab: false, run: false, crawl: false, bike: false, board: false, bell: false, tag: false, no: false, giveUp: false };
  // touch look on the canvas
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0;

  // gamepad
  const padPrev = new Array<boolean>(18).fill(false);
  let padRun = false;

  const isLocked = () => typeof document !== "undefined" && document.pointerLockElement === dom;
  const typing = (t: EventTarget | null) => {
    const el = t as HTMLElement | null;
    if (!el || !el.tagName) return false;
    return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
  };
  const focusTyping = () => typeof document !== "undefined" && typing(document.activeElement);

  const clearHeld = () => {
    keys.clear();
    mouseGuard = false;
    dragBtn = -1;
    touches.clear();
    stickX = stickY = 0;
    for (const k of Object.keys(tdown) as TouchBtn[]) tdown[k] = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (typing(e.target) || focusTyping()) return;
    if (e.metaKey || e.key === "Meta") {
      keys.clear(); // Cmd swallows keyups on macOS
      return;
    }
    if (e.ctrlKey || e.altKey) return;
    if (!enabled) {
      if (e.code === "Escape") latch.menu = true;
      return;
    }
    device = "keyboard";
    const c = e.code;
    // hold H to give up: the game owns H while an activity runs (the UI's H opens the controls sheet otherwise)
    if (c === "KeyH" && claimH) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
    if (c === "Space" || c.startsWith("Arrow") || c === "Slash") e.preventDefault();
    if (e.repeat) return;
    keys.add(c);
    switch (c) {
      case "Space": latch.jump = true; break;
      case "KeyF": latch.primary = true; break;
      case "KeyE": latch.interact = true; break;
      case "KeyR": latch.grab = true; break;
      case "KeyM": latch.map = true; break;
      case "Enter": latch.chat = true; break;
      case "Slash": latch.nearChat = true; break;
      case "KeyT": latch.tag = true; break;
      case "KeyB": latch.bike = true; break;
      case "KeyK": latch.board = true; break;
      case "KeyQ": latch.bell = true; break;
      case "KeyN": latch.no = true; break;
      case "Escape": latch.menu = true; break;
      case "KeyC": crawl = !crawl; break;
      default:
        if (c.startsWith("Digit")) {
          const n = Number(c.slice(5));
          if (n >= 1 && n <= EMOTE_KEYS.length) emoteLatch = EMOTE_KEYS[n - 1];
        }
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === "Meta") keys.clear();
    else keys.delete(e.code);
  };

  const requestLock = () => {
    if (!lockAllowed || lockFailed || isLocked() || device === "touch") return;
    try {
      const el = dom as HTMLElement & { requestPointerLock(o?: object): Promise<void> | void };
      const r = el.requestPointerLock();
      if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => { lockFailed = true; });
    } catch {
      lockFailed = true;
    }
  };
  const exitLock = () => {
    if (isLocked()) {
      selfExit = true;
      try {
        document.exitPointerLock();
      } catch { /* gone */ }
    }
  };

  const onMouseDown = (e: MouseEvent) => {
    if (!enabled || e.target !== dom) return;
    if (performance.now() - lastTouch < 800) return; // synthesized mouse after touch
    device = "keyboard";
    if (isLocked()) {
      if (e.button === 0) latch.primary = true;
      if (e.button === 2) mouseGuard = true;
      return;
    }
    // not captured: this click captures (and never attacks); drag looks meanwhile
    dragBtn = e.button;
    lastX = e.clientX;
    lastY = e.clientY;
    dragDist = 0;
    downAt = performance.now();
    if (e.button === 0 && lockAllowed && !lockFailed) requestLock();
  };
  const onMouseUp = (e: MouseEvent) => {
    if (e.button === 2) mouseGuard = false;
    if (e.button === dragBtn) {
      // with capture turned off, a short still left click is the primary action
      if (e.button === 0 && (!lockAllowed || lockFailed) && dragDist < DRAG_CLICK_PX && performance.now() - downAt < 350 && enabled) latch.primary = true;
      dragBtn = -1;
    }
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!enabled) return;
    if (isLocked()) {
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return; // Chrome spikes
      lookX += e.movementX * MOUSE_LOCKED * sens;
      lookY += e.movementY * MOUSE_LOCKED * sens;
    } else if (dragBtn >= 0) {
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist += Math.abs(dx) + Math.abs(dy);
      lookX += dx * MOUSE_DRAG * sens;
      lookY += dy * MOUSE_DRAG * sens;
    }
  };
  const onWheel = (e: WheelEvent) => {
    if (!enabled) return;
    e.preventDefault();
    const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    zoom += clamp(d, -200, 200) * 0.006;
  };
  const onContext = (e: Event) => e.preventDefault();
  const onLockChange = () => {
    const locked = isLocked();
    if (!locked && !selfExit && enabled) latch.menu = true; // Esc exits the capture: open the menu
    if (!locked) selfExit = false;
    if (locked) lockFailed = false;
  };
  const onLockError = () => {
    lockFailed = true;
  };

  // touch look on the canvas itself (the stick and buttons are UI elements above it)
  let lastTouch = -1e9;
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    lastTouch = performance.now();
    device = "touch";
    if (!enabled || e.target !== dom) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) pinch = pinchDist();
  };
  const pinchDist = () => {
    const pts = [...touches.values()];
    return pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    const t = touches.get(e.pointerId);
    if (!t || !enabled) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    t.x = e.clientX;
    t.y = e.clientY;
    if (touches.size >= 2) {
      const d = pinchDist();
      if (pinch > 0) zoom += (pinch - d) * 0.02;
      pinch = d;
    } else {
      lookX += dx * TOUCH_LOOK * sens;
      lookY += dy * TOUCH_LOOK * sens;
    }
  };
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    touches.delete(e.pointerId);
    pinch = touches.size >= 2 ? pinchDist() : 0;
  };

  const onBlur = () => clearHeld();
  const onVis = () => {
    if (document.hidden) clearHeld();
  };

  const w = window;
  w.addEventListener("keydown", onKeyDown);
  w.addEventListener("keyup", onKeyUp);
  w.addEventListener("blur", onBlur);
  w.addEventListener("mousemove", onMouseMove);
  w.addEventListener("mouseup", onMouseUp);
  w.addEventListener("pointerdown", onPointerDown, true);
  w.addEventListener("pointermove", onPointerMove);
  w.addEventListener("pointerup", onPointerUp);
  w.addEventListener("pointercancel", onPointerUp);
  document.addEventListener("pointerlockchange", onLockChange);
  document.addEventListener("pointerlockerror", onLockError);
  document.addEventListener("visibilitychange", onVis);
  dom.addEventListener("mousedown", onMouseDown);
  dom.addEventListener("wheel", onWheel, { passive: false });
  dom.addEventListener("contextmenu", onContext);

  const any = (codes: readonly string[]) => {
    for (const c of codes) if (keys.has(c)) return true;
    return false;
  };

  const getPad = (): Gamepad | null => {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return null;
    let list: (Gamepad | null)[];
    try {
      list = navigator.getGamepads();
    } catch {
      return null;
    }
    for (const p of list) if (p && p.connected && p.mapping === "standard") return p;
    for (const p of list) if (p && p.connected && p.buttons.length >= 12) return p;
    return null;
  };
  const dz = (x: number, y: number, d: number, curve: number): [number, number] => {
    const m = Math.hypot(x, y);
    if (m < d) return [0, 0];
    const t = Math.min(1, (m - d) / (1 - d));
    const k = Math.pow(t, curve) / m;
    return [x * k, y * k];
  };

  const input: InputX = {
    state,
    get locked() {
      return isLocked();
    },
    update() {
      const s = state;
      // gamepad
      let pmx = 0, pmy = 0, plx = 0, ply = 0;
      const pad = enabled ? getPad() : null;
      const pb = (i: number) => {
        if (!pad) return false;
        const b = pad.buttons[i];
        return !!b && (b.pressed || b.value > 0.45);
      };
      const edge = (i: number) => {
        const d = pb(i);
        const e = d && !padPrev[i];
        padPrev[i] = d;
        return e;
      };
      let padGuard = false, padActive = false;
      if (pad) {
        [pmx, pmy] = dz(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 0.18, 1);
        pmy = -pmy;
        [plx, ply] = dz(pad.axes[2] ?? 0, pad.axes[3] ?? 0, 0.14, 1.6);
        padActive = pmx !== 0 || pmy !== 0 || plx !== 0 || ply !== 0;
        if (edge(0)) { latch.jump = true; padActive = true; }
        if (edge(1)) { crawl = !crawl; padActive = true; }
        const eX = edge(2), eRT = edge(7);
        if (eX || eRT) { latch.primary = true; padActive = true; }
        if (edge(3)) { latch.interact = true; padActive = true; }
        if (edge(5)) { latch.grab = true; padActive = true; }
        if (edge(8)) { latch.map = true; padActive = true; }
        if (edge(9)) { latch.menu = true; padActive = true; }
        if (edge(10)) { padRun = !padRun; latch.bell = true; padActive = true; }
        if (edge(11)) { latch.bike = true; padActive = true; }
        if (edge(4)) { latch.board = true; padActive = true; }
        if (edge(12)) emoteLatch = "wave";
        if (edge(15)) emoteLatch = "dance";
        if (edge(13)) { latch.no = true; padActive = true; }
        if (edge(14)) { latch.tag = true; padActive = true; }
        padGiveUp = pb(13);
        padGuard = pb(6); // LT (LB is the skateboard)
        if (padGuard) padActive = true;
        if (padActive) device = "gamepad";
        if (Math.hypot(pmx, pmy) < 0.2) padRun = false;
      } else {
        padPrev.fill(false);
        padGiveUp = false;
      }

      if (!enabled) {
        const menu = latch.menu, dev = device;
        Object.assign(s, blank());
        s.menu = menu;
        s.device = dev;
        s.crawl = crawl;
        for (const k of Object.keys(latch) as (keyof typeof latch)[]) latch[k] = false;
        emoteLatch = null;
        lookX = lookY = zoom = 0;
        return;
      }

      // move
      let mx = 0, my = 0;
      if (any(MOVE.r)) mx += 1;
      if (any(MOVE.l)) mx -= 1;
      if (any(MOVE.f)) my += 1;
      if (any(MOVE.b)) my -= 1;
      const km = Math.hypot(mx, my);
      if (km > 1) { mx /= km; my /= km; }
      mx += pmx + stickX;
      my += pmy + stickY;
      const m = Math.hypot(mx, my);
      if (m > 1) { mx /= m; my /= m; }
      s.moveX = mx;
      s.moveY = my;

      const stickM = Math.hypot(stickX, stickY);
      const padM = Math.hypot(pmx, pmy);
      s.run = keys.has("ShiftLeft") || keys.has("ShiftRight") || tdown.run || padRun || padM > 0.93 || stickM > 0.92;
      s.guard = keys.has("KeyG") || mouseGuard || tdown.guard || padGuard;
      s.crawl = crawl;

      s.jump = latch.jump;
      s.primary = latch.primary;
      s.interact = latch.interact;
      s.grab = latch.grab;
      s.map = latch.map;
      s.chat = latch.chat;
      s.menu = latch.menu;
      s.bike = latch.bike;
      s.board = latch.board;
      s.bell = latch.bell;
      s.tag = latch.tag;
      s.no = latch.no;
      s.nearChat = latch.nearChat;
      s.giveUp = keys.has("KeyH") || tdown.giveUp || padGiveUp;
      s.emote = emoteLatch;
      for (const k of Object.keys(latch) as (keyof typeof latch)[]) latch[k] = false;
      emoteLatch = null;

      // look (radians this frame); gamepad is a rate, so scale by a nominal frame time
      const dt = 1 / 60;
      const lx = lookX + plx * PAD_LOOK_X * sens * dt;
      let ly = lookY + ply * PAD_LOOK_Y * sens * dt;
      if (invY) ly = -ly;
      lookX = lookY = 0;
      s.lookX = clamp(lx, -0.9, 0.9);
      s.lookY = clamp(ly, -0.9, 0.9);
      s.zoom = clamp(zoom, -4, 4);
      zoom = 0;
      s.device = device;
    },
    setEnabled(on) {
      if (on === enabled) return;
      enabled = on;
      if (!on) {
        clearHeld();
        exitLock();
        lookX = lookY = zoom = 0;
      }
    },
    setTouchStick(x, y) {
      stickX = clamp(x, -1, 1);
      stickY = clamp(y, -1, 1);
      if (x !== 0 || y !== 0) device = "touch";
    },
    setTouchButton(b, down) {
      device = "touch";
      lastTouch = performance.now();
      const was = tdown[b];
      tdown[b] = down;
      if (!enabled || !down || was) return;
      if (b === "jump") latch.jump = true;
      else if (b === "primary") latch.primary = true;
      else if (b === "interact") latch.interact = true;
      else if (b === "grab") latch.grab = true;
      else if (b === "crawl") crawl = !crawl;
      else if (b === "bike") latch.bike = true;
      else if (b === "board") latch.board = true;
      else if (b === "bell") latch.bell = true;
      else if (b === "tag") latch.tag = true;
      else if (b === "no") latch.no = true;
    },
    setPointerLock(on) {
      lockAllowed = on;
      if (!on) exitLock();
    },
    requestLock() {
      lockFailed = false;
      requestLock();
    },
    setCrawl(on) {
      crawl = on;
      state.crawl = on;
    },
    setLookSettings(sv, inv) {
      sens = clamp(sv, 0.2, 4);
      invY = inv;
    },
    setClaimH(on) {
      claimH = on;
    },
    rumble(strength, seconds) {
      const p = getPad() as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null;
      const act = p?.vibrationActuator;
      if (!act?.playEffect) return;
      try {
        void act.playEffect("dual-rumble", { duration: Math.round(seconds * 1000), strongMagnitude: clamp(strength, 0, 1), weakMagnitude: clamp(strength * 0.6, 0, 1) }).catch(() => {});
      } catch { /* stale actuator */ }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      w.removeEventListener("keydown", onKeyDown);
      w.removeEventListener("keyup", onKeyUp);
      w.removeEventListener("blur", onBlur);
      w.removeEventListener("mousemove", onMouseMove);
      w.removeEventListener("mouseup", onMouseUp);
      w.removeEventListener("pointerdown", onPointerDown, true);
      w.removeEventListener("pointermove", onPointerMove);
      w.removeEventListener("pointerup", onPointerUp);
      w.removeEventListener("pointercancel", onPointerUp);
      document.removeEventListener("pointerlockchange", onLockChange);
      document.removeEventListener("pointerlockerror", onLockError);
      document.removeEventListener("visibilitychange", onVis);
      dom.removeEventListener("mousedown", onMouseDown);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("contextmenu", onContext);
      exitLock();
    },
  };
  return input;
}
