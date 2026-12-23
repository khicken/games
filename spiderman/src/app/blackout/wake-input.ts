import * as THREE from "three";
import type { Action, Input } from "../contracts";

// One control: hold to swing, let go to release. Desktop: mouse button, Space or Shift; the mouse looks and A, D steer.
// Phone: hold anywhere; drag while holding to look.

export function createWakeInput(canvas: HTMLCanvasElement, on: { press(): void; release(): void; key(code: string): void }) {
  const held = new Set<Action>();
  const pressed = new Set<Action>();
  const released = new Set<Action>();
  const sources = new Set<string>();
  const keys = new Set<string>();
  const touches = new Map<number, { x: number; y: number }>();
  let since = 0;
  let dx = 0;
  let dy = 0;
  let moved = 0;
  let touch = false;

  const state: Input = {
    wish: new THREE.Vector3(),
    look: new THREE.Vector3(0, 0, -1),
    camPos: new THREE.Vector3(),
    held,
    pressed,
    released,
    holdTime: (a) => (held.has(a) ? (performance.now() - since) / 1000 : 0),
    swingFromMouse: true, // every hold may start a swing from the ground
    chain: true,
  };

  const down = (src: string) => {
    sources.add(src);
    if (held.has("swing")) return;
    held.add("swing");
    pressed.add("swing");
    since = performance.now();
    on.press();
  };
  const up = (src: string) => {
    if (!sources.delete(src) || sources.size) return;
    held.delete("swing");
    released.add("swing");
    on.release();
  };

  const SWING = ["Space", "ShiftLeft", "ShiftRight"];
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey) return;
    if (SWING.includes(e.code) || e.code.startsWith("Key")) e.preventDefault();
    if (e.repeat) return;
    if (SWING.includes(e.code)) down(e.code);
    else {
      keys.add(e.code);
      on.key(e.code);
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    if (SWING.includes(e.code)) up(e.code);
  };
  const onDown = (e: PointerEvent) => {
    e.preventDefault();
    if (e.pointerType === "mouse") {
      if (e.button !== 0) return;
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {});
      down("mouse");
    } else {
      touch = true;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      down(`t${e.pointerId}`);
    }
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerType === "mouse") {
      if (e.button === 0) up("mouse");
      return;
    }
    touches.delete(e.pointerId);
    up(`t${e.pointerId}`);
  };
  const onMove = (e: PointerEvent) => {
    let mx = 0;
    let my = 0;
    if (e.pointerType === "mouse") {
      if (document.pointerLockElement !== canvas && !sources.has("mouse")) return;
      mx = e.movementX;
      my = e.movementY;
    } else {
      const last = touches.get(e.pointerId);
      if (!last) return;
      // A finger drag turns the camera about as far as it looks on screen.
      mx = (e.clientX - last.x) * 2.2;
      my = (e.clientY - last.y) * 1.4;
      last.x = e.clientX;
      last.y = e.clientY;
    }
    dx += mx;
    dy += my;
    if (Math.abs(mx) + Math.abs(my) > 1) moved = performance.now();
  };
  const clear = () => {
    for (const s of [...sources]) up(s);
    keys.clear();
    touches.clear();
  };
  const noMenu = (e: Event) => e.preventDefault();

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("pointerdown", onDown);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("blur", clear);
  canvas.addEventListener("contextmenu", noMenu);
  // iOS: stop the long-press loupe and the page from moving under a held finger.
  canvas.addEventListener("touchstart", noMenu, { passive: false });
  canvas.addEventListener("touchmove", noMenu, { passive: false });

  return {
    state,
    get touch() {
      return touch;
    },
    /** Seconds since the player last turned the camera. */
    get lookIdle() {
      return moved ? (performance.now() - moved) / 1000 : 99;
    },
    get steering() {
      return keys.has("KeyA") || keys.has("KeyD") || keys.has("KeyW") || keys.has("KeyS");
    },
    takeLook(out: { x: number; y: number }) {
      out.x = dx;
      out.y = dy;
      dx = dy = 0;
    },
    aim(yaw: number, pitch: number, camPos: THREE.Vector3) {
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const f = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
      const r = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
      const w = state.wish.set(fx * f - fz * r, 0, fz * f + fx * r);
      if (w.lengthSq() > 0) w.normalize();
      state.look.set(fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch));
      state.camPos.copy(camPos);
    },
    endFrame() {
      pressed.clear();
      released.clear();
    },
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("blur", clear);
      canvas.removeEventListener("contextmenu", noMenu);
      canvas.removeEventListener("touchstart", noMenu);
      canvas.removeEventListener("touchmove", noMenu);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    },
  };
}
