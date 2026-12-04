// Name tags and speech bubbles over heads. Pooled DOM elements, positioned every frame by writing styles directly
// (no React). Thin letter-spaced names with no box that fade with distance; NPCs are smaller and dimmer; a small
// green dot pulses while someone talks.

import * as THREE from "three";
import type { Labels } from "./contracts";

const CSS = `
.cl-layer{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:5;contain:strict}
.cl{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;will-change:transform,opacity;
  font-family:var(--font-display),"Source Serif 4",Georgia,serif;transform-origin:50% 100%}
.cl-bub{position:relative;max-width:14rem;margin-bottom:.4rem;padding:.38rem .66rem;border-radius:.7rem;
  background:rgb(255 255 255/.9);color:#09143a;font-family:var(--font-sans),"Open Sans",Arial,sans-serif;
  font-size:.8rem;font-weight:500;line-height:1.3;text-align:center;box-shadow:0 .3rem 1.1rem rgb(9 20 58/.22);
  opacity:0;transform:translateY(.3rem) scale(.94);transition:opacity .2s,transform .25s cubic-bezier(.2,.8,.2,1)}
.cl-bub::after{content:"";position:absolute;left:50%;bottom:-.28rem;width:.56rem;height:.56rem;background:rgb(255 255 255/.9);transform:translateX(-50%) rotate(45deg);border-radius:.1rem}
.cl-bub.on{opacity:1;transform:none}
.cl-tag{display:flex;align-items:center;gap:.36rem;white-space:nowrap;color:#fff;
  font-size:.7rem;font-weight:600;letter-spacing:.2em;text-transform:uppercase;
  text-shadow:0 0 .5rem rgb(9 20 58/.75),0 .05rem .15rem rgb(9 20 58/.8)}
.cl-lv{display:none!important}
.cl-role{display:none}
.cl-npc .cl-tag{font-weight:400;font-size:.62rem;letter-spacing:.22em;color:rgb(255 255 255/.78)}
.cl-mic{display:none;width:.42rem;height:.42rem;border-radius:50%;background:#7fd34a;position:relative;box-shadow:0 0 .4rem #61a530}
.cl-mic::after{content:"";position:absolute;inset:-.22rem;border-radius:50%;border:1px solid #7fd34a;animation:clpulse 1s ease-out infinite}
.cl-talk .cl-mic{display:block}
.cl-cv{display:none;align-items:center;gap:.18rem;padding:.06rem .34rem .06rem .26rem;border-radius:999px;border:1px solid rgb(166 210 230/.7);
  background:rgb(0 48 113/.55);color:#e6f3fa;font-family:var(--font-sans),"Open Sans",Arial,sans-serif;font-size:.46rem;font-weight:700;
  letter-spacing:.16em;text-shadow:none;line-height:1.35}
.cl-cv::before{content:"";width:.42rem;height:.42rem;border-radius:50%;background:#a6d2e6 no-repeat center/70% url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 6.2l2.2 2.2 4.8-4.8' fill='none' stroke='%2309143a' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}
.cl-ver .cl-cv{display:inline-flex}
@keyframes clpulse{from{transform:scale(.6);opacity:1}to{transform:scale(1.5);opacity:0}}
`;

interface Item {
  el: HTMLDivElement;
  tag: HTMLDivElement;
  lv: HTMLSpanElement;
  name: HTMLSpanElement;
  role: HTMLSpanElement;
  bub: HTMLDivElement;
  // last written values, to touch the DOM only on change
  text: string;
  bubble: string;
  level: number;
  npc: boolean;
  talking: boolean;
  verified: boolean;
  shown: boolean;
  used: boolean; // set this frame
  pos: THREE.Vector3;
}

const v = new THREE.Vector3();
const camPos = new THREE.Vector3();

const NEAR = 8; // full size and opacity inside this
const FAR = 38; // gone beyond this
const BUBBLE_FAR = 30;

let styleRefs = 0;
let styleEl: HTMLStyleElement | null = null;

export function createLabels(host: HTMLElement): Labels {
  if (styleRefs++ === 0) {
    styleEl = document.createElement("style");
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
  }
  const layer = document.createElement("div");
  layer.className = "cl-layer";
  host.appendChild(layer);

  const items = new Map<string, Item>();
  const free: Item[] = [];

  function make(): Item {
    const el = document.createElement("div");
    el.className = "cl";
    const bub = document.createElement("div");
    bub.className = "cl-bub";
    const tag = document.createElement("div");
    tag.className = "cl-tag";
    const lv = document.createElement("span");
    lv.className = "cl-lv";
    const mic = document.createElement("span");
    mic.className = "cl-mic";
    const name = document.createElement("span");
    const role = document.createElement("span");
    role.className = "cl-role";
    // "Case" badge: signed in with a Case account (self-reported over P2P, cosmetic only)
    const cv = document.createElement("span");
    cv.className = "cl-cv";
    cv.textContent = "CASE";
    tag.append(lv, mic, name, cv, role);
    el.append(bub, tag);
    el.style.display = "none";
    layer.appendChild(el);
    return { el, tag, lv, name, role, bub, text: "", bubble: "", level: -1, npc: false, talking: false, verified: false, shown: false, used: false, pos: new THREE.Vector3() };
  }

  return {
    set(key, world, name, opts) {
      let it = items.get(key);
      if (!it) {
        it = free.pop() ?? make();
        it.text = "\u0000";
        it.bubble = "";
        it.bub.classList.remove("on");
        items.set(key, it);
      }
      it.used = true;
      it.pos.copy(world);
      const npc = !!opts?.npc;
      if (npc !== it.npc) {
        it.npc = npc;
        it.el.classList.toggle("cl-npc", npc);
        it.text = "\u0000";
      }
      if (name !== it.text) {
        it.text = name;
        // "CS Major · NPC": the role part is dimmer.
        if (npc) {
          it.name.textContent = name;
          it.role.textContent = "· NPC";
        } else {
          it.name.textContent = name;
          it.role.textContent = "";
        }
      }
      const level = opts?.level ?? 0;
      if (level !== it.level) {
        it.level = level;
        it.lv.textContent = level > 0 ? String(level) : "";
        it.lv.style.display = level > 0 && !npc ? "" : "none";
      }
      const talking = !!opts?.talking;
      if (talking !== it.talking) {
        it.talking = talking;
        it.el.classList.toggle("cl-talk", talking);
      }
      const verified = !!opts?.verified && !npc;
      if (verified !== it.verified) {
        it.verified = verified;
        it.el.classList.toggle("cl-ver", verified);
      }
      const b = opts?.bubble ?? "";
      if (b !== it.bubble) {
        it.bubble = b;
        if (b) it.bub.textContent = b;
        it.bub.classList.toggle("on", !!b);
      }
    },

    commit(camera, w, h) {
      camera.getWorldPosition(camPos);
      for (const [key, it] of items) {
        if (!it.used) {
          // Not set this frame: hide and recycle.
          it.el.style.display = "none";
          it.shown = false;
          items.delete(key);
          free.push(it);
          continue;
        }
        it.used = false;
        const d = it.pos.distanceTo(camPos);
        v.copy(it.pos).project(camera);
        const visible = d < FAR && v.z < 1 && v.z > -1 && v.x > -1.2 && v.x < 1.2 && v.y > -1.2 && v.y < 1.3;
        if (!visible) {
          if (it.shown) {
            it.el.style.display = "none";
            it.shown = false;
          }
          continue;
        }
        if (!it.shown) {
          it.el.style.display = "";
          it.shown = true;
        }
        const x = (v.x * 0.5 + 0.5) * w;
        const y = (-v.y * 0.5 + 0.5) * h;
        const k = d <= NEAR ? 1 : 1 - (d - NEAR) / (FAR - NEAR);
        const s = 0.7 + 0.3 * k;
        // Quiet: names peak at ~88% opacity and fade out well before they vanish.
        const o = Math.min(0.88, k * 1.4);
        it.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%) scale(${s.toFixed(3)})`;
        it.el.style.opacity = o.toFixed(3);
        it.el.style.zIndex = String(1000 - Math.round(d));
        it.bub.style.visibility = d < BUBBLE_FAR ? "" : "hidden";
      }
    },

    dispose() {
      layer.remove();
      items.clear();
      free.length = 0;
      if (--styleRefs === 0) {
        styleEl?.remove();
        styleEl = null;
      }
    },
  };
}
