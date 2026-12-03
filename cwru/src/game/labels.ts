// Name tags and speech bubbles over heads. Pooled DOM elements, positioned every frame by writing styles directly
// (no React). Fades and shrinks with distance; NPCs get a lighter "· NPC" style; a ring pulses while someone talks.

import * as THREE from "three";
import type { Labels } from "./contracts";

const CSS = `
.cl-layer{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:5;contain:strict}
.cl{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;will-change:transform,opacity;
  font-family:var(--font-sans),"Open Sans",Arial,sans-serif;transform-origin:50% 100%}
.cl-bub{position:relative;max-width:15rem;margin-bottom:.45rem;padding:.42rem .7rem;border-radius:.8rem;background:#fff;color:#09143a;
  font-size:.82rem;font-weight:600;line-height:1.25;text-align:center;box-shadow:0 .3rem 1rem rgb(9 20 58/.28);
  opacity:0;transform:translateY(.3rem) scale(.92);transition:opacity .18s,transform .22s cubic-bezier(.2,.8,.2,1)}
.cl-bub::after{content:"";position:absolute;left:50%;bottom:-.34rem;width:.7rem;height:.7rem;background:#fff;transform:translateX(-50%) rotate(45deg);border-radius:.12rem}
.cl-bub.on{opacity:1;transform:none}
.cl-tag{display:flex;align-items:center;gap:.32rem;padding:.2rem .55rem .2rem .3rem;border-radius:99rem;white-space:nowrap;
  background:rgb(9 20 58/.72);color:#fff;font-size:.76rem;font-weight:700;letter-spacing:.01em;
  box-shadow:0 .15rem .6rem rgb(0 0 0/.25);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:1px solid rgb(255 255 255/.14)}
.cl-lv{display:grid;place-items:center;min-width:1.15rem;height:1.15rem;padding:0 .25rem;border-radius:99rem;background:#2359ef;font-size:.62rem;font-weight:800}
.cl-npc .cl-tag{background:rgb(255 255 255/.82);color:#09143a;border-color:rgb(9 20 58/.1)}
.cl-npc .cl-lv{display:none}
.cl-role{opacity:.55;font-weight:600}
.cl-npc .cl-tag{padding-left:.55rem}
.cl-mic{display:none;width:.9rem;height:.9rem;border-radius:50%;background:#61a530;position:relative}
.cl-mic::after{content:"";position:absolute;inset:-.25rem;border-radius:50%;border:2px solid #61a530;animation:clpulse 1s ease-out infinite}
.cl-talk .cl-mic{display:block}
.cl-talk .cl-tag{border-color:#61a530}
@keyframes clpulse{from{transform:scale(.6);opacity:1}to{transform:scale(1.4);opacity:0}}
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
  shown: boolean;
  used: boolean; // set this frame
  pos: THREE.Vector3;
}

const v = new THREE.Vector3();
const camPos = new THREE.Vector3();

const NEAR = 12; // full size and opacity inside this
const FAR = 45; // gone beyond this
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
    tag.append(lv, mic, name, role);
    el.append(bub, tag);
    el.style.display = "none";
    layer.appendChild(el);
    return { el, tag, lv, name, role, bub, text: "", bubble: "", level: -1, npc: false, talking: false, shown: false, used: false, pos: new THREE.Vector3() };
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
        const s = 0.62 + 0.38 * k;
        const o = Math.min(1, k * 1.6);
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
