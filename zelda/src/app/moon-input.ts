import * as THREE from "three";
import type { MoonState } from "./moon-sim";

// Moon prototype: three ways to take hold. Mouse or finger: press anywhere and drag; the moon follows the drag, not
// the pointer, so the hand is never on top of it. Keys: arrows/WASD haul, Space just holds. Pad: hold A or RT, or
// push a stick. Nothing here ever turns the camera.

export type MoonDevice = "keys" | "touch" | "pad";

export interface MoonInput {
  device: MoonDevice;
  held: boolean;
  tx: number;
  tz: number;
  /** Set by the first grab; audio needs a user gesture. */
  onGesture: (() => void) | null;
  poll(dt: number, moon: MoonState, camera: THREE.PerspectiveCamera): void;
  rumble(strength: number): void;
  dispose(): void;
}

const KEY_DIRS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1],
};

export function createMoonInput(canvas: HTMLCanvasElement, touchFirst: boolean): MoonInput {
  const keys = new Set<string>();
  let pointer: number | null = null;
  let px = 0, py = 0, sx = 0, sy = 0;
  let fresh = false;
  const right = new THREE.Vector3(), fwd = new THREE.Vector3();
  const base = { x: 0, z: 0 };
  let was: "" | "pointer" | "stick" = "";
  let rumbleT = 0;
  let padIndex = -1;

  const basis = (camera: THREE.PerspectiveCamera) => {
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    right.set(-fwd.z, 0, fwd.x);
  };

  const api: MoonInput = {
    device: touchFirst ? "touch" : "keys",
    held: false,
    tx: 0,
    tz: 0,
    onGesture: null,
    poll(dt, moon, camera) {
      let kx = 0, kz = 0, space = false;
      for (const k of keys) {
        if (k === "Space" || k === "KeyE") space = true;
        const d = KEY_DIRS[k];
        if (d) {
          kx += d[0];
          kz += d[1];
        }
      }
      let gx = 0, gz = 0, grip = false;
      const pads = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) {
        if (!p) continue;
        const dead = (v: number) => (Math.abs(v) < 0.22 ? 0 : v);
        let x = dead(p.axes[0] ?? 0) || dead(p.axes[2] ?? 0);
        let y = dead(p.axes[1] ?? 0) || dead(p.axes[3] ?? 0);
        if (p.buttons[14]?.pressed) x = -1;
        if (p.buttons[15]?.pressed) x = 1;
        if (p.buttons[12]?.pressed) y = -1;
        if (p.buttons[13]?.pressed) y = 1;
        const a = !!p.buttons[0]?.pressed || (p.buttons[7]?.value ?? 0) > 0.3;
        if (a || x || y) {
          gx = x;
          gz = -y;
          grip = true;
          padIndex = p.index;
          if (api.device !== "pad") api.device = "pad";
          api.onGesture?.();
          break;
        }
      }

      if (pointer !== null) {
        if (was !== "pointer" || fresh) {
          fresh = false;
          basis(camera);
          base.x = moon.x;
          base.z = moon.z;
          was = "pointer";
        }
        // metres per pixel, by the long side so a phone and a monitor feel alike
        const k = 390 / Math.max(window.innerWidth, window.innerHeight, 1);
        const dx = (px - sx) * k, dy = (sy - py) * k * 1.5;
        api.tx = base.x + right.x * dx + fwd.x * dy;
        api.tz = base.z + right.z * dx + fwd.z * dy;
        api.held = true;
        return;
      }
      if (grip || space || kx || kz) {
        if (was !== "stick") {
          basis(camera);
          api.tx = moon.x;
          api.tz = moon.z;
          was = "stick";
        }
        const x = grip ? gx : Math.sign(kx), z = grip ? gz : Math.sign(kz);
        api.tx += (right.x * x + fwd.x * z) * 80 * dt;
        api.tz += (right.z * x + fwd.z * z) * 80 * dt;
        // the rope only reaches so far ahead of the moon
        const ox = api.tx - moon.x, oz = api.tz - moon.z, o = Math.hypot(ox, oz);
        const max = x || z ? 95 : 20;
        if (o > max) {
          const want = x || z ? max : Math.max(max, o - 120 * dt);
          api.tx = moon.x + (ox / o) * want;
          api.tz = moon.z + (oz / o) * want;
        }
        api.held = true;
        return;
      }
      was = "";
      api.held = false;
    },
    rumble(strength) {
      if (api.device !== "pad" || padIndex < 0) return;
      const now = performance.now();
      if (now - rumbleT < 70) return;
      rumbleT = now;
      const act = navigator.getGamepads()[padIndex]?.vibrationActuator;
      act?.playEffect("dual-rumble", { duration: 90, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * 0.5) }).catch(() => {});
    },
    dispose() {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("lostpointercapture", up);
      canvas.removeEventListener("contextmenu", block);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", clear);
    },
  };

  const down = (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    api.device = e.pointerType === "touch" ? "touch" : "keys";
    api.onGesture?.();
    if (pointer !== null) return; // a second finger does nothing
    pointer = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    sx = px = e.clientX;
    sy = py = e.clientY;
    fresh = true;
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    e.preventDefault();
    px = e.clientX;
    py = e.clientY;
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId === pointer) pointer = null;
  };
  const block = (e: Event) => e.preventDefault();
  const keyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code !== "Space" && e.code !== "KeyE" && !KEY_DIRS[e.code]) return;
    e.preventDefault();
    api.device = "keys";
    api.onGesture?.();
    keys.add(e.code);
  };
  const keyUp = (e: KeyboardEvent) => keys.delete(e.code);
  const clear = () => {
    keys.clear();
    pointer = null;
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("lostpointercapture", up);
  canvas.addEventListener("contextmenu", block);
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);
  window.addEventListener("blur", clear);
  return api;
}
