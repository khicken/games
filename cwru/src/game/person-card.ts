// Look at someone and a small card opens beside them: what they are doing. Talk to them and it says a bit more.
// One card at a time, drawn with plain DOM writes (no React). Nearest to your crosshair (or the mouse, when it is
// free) wins; a wall in between hides it.

import * as THREE from "three";
import type { World } from "./contracts";

const CSS = `
.pc{position:absolute;left:0;top:0;z-index:6;pointer-events:none;opacity:0;transition:opacity .14s;will-change:transform,opacity;
  font-family:var(--f-ui),Arial,sans-serif}
.pc.on{opacity:1}
.pc-in{width:max-content;max-width:min(15.5rem,44vw);padding:.55rem .85rem .6rem;border-radius:.15rem .9rem .15rem .15rem;background:#fff;
  color:#0a2a63;box-shadow:0 .3rem 1.1rem rgb(9 20 58/.22);transform:translateX(-.35rem);transition:transform .2s cubic-bezier(.2,.8,.2,1)}
.pc.left .pc-in{transform:translateX(.35rem)}
.pc.on .pc-in{transform:none}
.pc-n{font-size:1.08rem;font-weight:700;line-height:1.2}
.pc-l{font-size:.92rem;font-weight:500;line-height:1.3;margin-top:.1rem;color:rgb(10 42 99/.82)}
.pc-t{display:none;font-size:.92rem;font-weight:500;line-height:1.35;margin-top:.45rem;padding-top:.45rem;border-top:1px solid rgb(10 42 99/.16)}
.pc.more .pc-t{display:block}
@media (pointer:coarse){.pc-in{font-size:1.05em}}
`;

export interface Person {
  key: string;
  name: string;
  x: number;
  y: number; // feet
  z: number;
  h: number; // height, feet to top of head
  line: () => string; // what they are doing
  tip: string; // more, once you have talked ("" = nothing more)
  met: boolean; // just talked: show the tip
}

export interface PersonCard {
  /** Key of who the card is on ("" = nobody): their floating name steps aside for the card. */
  readonly on: string;
  begin(): void;
  add(p: Person): void;
  /** prefer: key of who E would talk to. */
  update(dt: number, camera: THREE.PerspectiveCamera, me: { x: number; y: number; z: number }, w: number, h: number, prefer: string, hide: boolean): void;
  dispose(): void;
}

const REACH = 9; // m, aiming with the crosshair
const REACH_MOUSE = 14; // m, pointing with a free mouse
const CLOSE = 2.4; // m: this close, being roughly in view is enough

const v = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), probe = new THREE.Vector3();

export function createPersonCard(host: HTMLElement, world: World): PersonCard {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const el = document.createElement("div");
  el.className = "pc";
  el.setAttribute("data-person-card", "");
  const box = document.createElement("div");
  box.className = "pc-in";
  const nameEl = document.createElement("div");
  nameEl.className = "pc-n";
  const lineEl = document.createElement("div");
  lineEl.className = "pc-l";
  const tipEl = document.createElement("div");
  tipEl.className = "pc-t";
  box.append(nameEl, lineEl, tipEl);
  el.append(box);
  host.appendChild(el);

  // free mouse (no pointer lock): hover by cursor
  let mx = -1, my = -1, mouse = false;
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || document.pointerLockElement) {
      mouse = false;
      return;
    }
    const r = host.getBoundingClientRect();
    mx = e.clientX - r.left;
    my = e.clientY - r.top;
    mouse = e.buttons === 0; // dragging the view: aim with the crosshair
  };
  window.addEventListener("pointermove", onMove, { passive: true });

  const people: Person[] = [];
  let cur: Person | null = null;
  let key = "", shown = "", gone = 0, textT = 0, sightT = 0, clear = true, bw = 0, bh = 0;

  const sees = (me: { x: number; y: number; z: number }, p: Person): boolean => {
    const dx = p.x - me.x, dy = p.y - me.y, dz = p.z - me.z;
    const n = Math.ceil(Math.hypot(dx, dz) / 0.4);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      probe.set(me.x + dx * t, me.y + dy * t + 1.45, me.z + dz * t);
      if (world.collide(probe, 0.06, 0.1)) return false;
    }
    return true;
  };

  return {
    get on() {
      return shown;
    },
    begin() {
      people.length = 0;
    },
    add(p) {
      people.push(p);
    },
    update(dt, camera, me, w, h, prefer, hide) {
      camera.getWorldDirection(fwd);
      const fl = Math.hypot(fwd.x, fwd.z) || 1;
      let best: Person | null = null, bs = Infinity;
      if (!hide)
        for (const p of people) {
          const dx = p.x - me.x, dz = p.z - me.z;
          const d = Math.hypot(dx, dz);
          if (d > REACH_MOUSE || Math.abs(p.y - me.y) > 4) continue;
          let s: number;
          const cx = p.x - camera.position.x, cz = p.z - camera.position.z;
          const cd = Math.hypot(cx, cz) || 1;
          const dot = (cx * fwd.x + cz * fwd.z) / (cd * fl);
          if (dot < 0.5) continue; // not on screen
          if (p.key === prefer) s = 0; // E is about them
          else {
            if (mouse) {
              // cursor over their body
              v.set(p.x, p.y + p.h * 0.5, p.z).project(camera);
              const sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
              v.set(p.x, p.y + p.h, p.z).project(camera);
              const half = Math.max(14, sy - (-v.y * 0.5 + 0.5) * h);
              if (Math.abs(mx - sx) < half * 0.6 && Math.abs(my - sy) < half * 1.15) s = 0.05 + d * 0.01;
              else if (d < CLOSE && dot > 0.8) s = 1 + d;
              else continue;
            } else {
              if (d > REACH) continue;
              const off = Math.acos(Math.min(1, dot)); // radians off the crosshair, sideways
              if (off > 0.07 + 0.55 / cd && !(d < CLOSE && dot > 0.8)) continue;
              s = off + d * 0.05 + 0.1;
            }
          }
          if (p.key === key) s *= 0.7;
          if (s < bs) {
            bs = s;
            best = p;
          }
        }
      // a wall between us: no card (checked a few times a second, and at once for somebody new)
      if (best) {
        sightT -= dt;
        if (best.key !== key || sightT <= 0) {
          sightT = 0.2;
          clear = sees(me, best);
        }
        if (!clear) best = null;
      }
      if (best) {
        if (best.key !== key) {
          key = best.key;
          textT = 0;
          el.classList.remove("more");
        }
        cur = best;
        gone = 0;
      } else if (cur) {
        gone += dt;
        // keep it up a beat, so a glance away does not blink it
        let still = false;
        for (const p of people) if (p.key === key) (cur = p), (still = true);
        if (gone > 0.35 || !still || hide) {
          cur = null;
          key = "";
        }
      }
      if (!cur) {
        if (shown) {
          shown = "";
          el.classList.remove("on");
        }
        return;
      }
      textT -= dt;
      const fresh = shown !== cur.key;
      if (fresh || textT <= 0) {
        textT = 0.4;
        const line = cur.line();
        if (nameEl.textContent !== cur.name) nameEl.textContent = cur.name;
        if (lineEl.textContent !== line) lineEl.textContent = line;
        lineEl.style.display = line ? "" : "none";
        if (tipEl.textContent !== cur.tip) tipEl.textContent = cur.tip;
        bw = 0;
      }
      const more = cur.met && !!cur.tip;
      if (more !== el.classList.contains("more")) {
        el.classList.toggle("more", more);
        bw = 0;
      }
      if (!bw) {
        bw = box.offsetWidth;
        bh = box.offsetHeight;
      }
      // beside their head, on whichever side has room
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      v.set(cur.x + right.x * 0.42, cur.y + cur.h * 0.88, cur.z + right.z * 0.42).project(camera);
      if (v.z > 1) return;
      let x = (v.x * 0.5 + 0.5) * w;
      const y = Math.max(8, Math.min(h - bh - 8, (-v.y * 0.5 + 0.5) * h - bh * 0.4));
      const left = x + bw + 12 > w;
      if (left) {
        v.set(cur.x - right.x * 0.42, cur.y + cur.h * 0.88, cur.z - right.z * 0.42).project(camera);
        x = (v.x * 0.5 + 0.5) * w - bw;
      }
      el.classList.toggle("left", left);
      el.style.transform = `translate3d(${Math.max(8, x).toFixed(1)}px,${y.toFixed(1)}px,0)`;
      if (fresh) {
        shown = cur.key;
        el.classList.add("on");
      }
    },
    dispose() {
      window.removeEventListener("pointermove", onMove);
      el.remove();
      style.remove();
    },
  };
}
