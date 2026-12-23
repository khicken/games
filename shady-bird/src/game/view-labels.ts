import * as THREE from "three";

// Names, and the arrow to the nearest fix or to the next job, as DOM on top of the canvas.
type Label = { el: HTMLDivElement; text: string; style: string; shown: boolean; me: boolean; x: number; y: number; lift: number; atX: number; atY: number };
const LINE = 15; // px between stacked names
const CHAR = 7.6; // px per letter, estimated so that no frame reads the DOM
const v = new THREE.Vector3();
const FILL = { fix: "#ff4d4d", job: "#ffcc5c" }; // the colors of the markers in the world
// Controls and plates that the arrow stays clear of.
const HUD = ".sp-role, .sp-flock, .sp-jobs, .sp-alert, .sp-conn, .sp-tool, .sp-talk li, .sp-spirit-chat, .sp-act, .sp-act-label, .sp-use, .sp-use-label, .sp-hint, .sp-toasts p, .sp-hops button";
const HALF = 26; // px, half of the arrow at its largest
const ASIDE = [0, 40, -40, 80, -80, 120, -120, 160, -160]; // px, ways around a plate

export function createLabels(canvas: HTMLCanvasElement) {
  const box = document.createElement("div");
  box.setAttribute("aria-hidden", "true");
  box.style.cssText = "position:absolute;overflow:hidden;pointer-events:none;user-select:none;contain:strict;font:600 13px/1 ui-rounded,'SF Pro Rounded',system-ui,sans-serif";
  canvas.parentElement?.insertBefore(box, canvas.nextSibling);
  const labels: Label[] = [];
  const arrow = document.createElement("div");
  arrow.style.cssText = "position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px;display:none;will-change:transform";
  arrow.innerHTML = '<svg viewBox="-22 -22 44 44" width="44" height="44"><path d="M-9 -14 L15 0 L-9 14 L-3 0Z" fill="#ff4d4d" stroke="#1c2033" stroke-width="3" stroke-linejoin="round"/></svg>';
  box.appendChild(arrow);
  const tip = arrow.querySelector("path")!;
  let arrowKind: keyof typeof FILL | null = null;
  let keep: DOMRect[] = [], keptAt = -1e9;
  let w = 1, h = 1;

  const under = (x: number, y: number) => {
    for (const r of keep) if (x > r.left - HALF && x < r.right + HALF && y > r.top - HALF && y < r.bottom + HALF) return true;
    return false;
  };

  // True when l, raised to y, would cover o.
  const covers = (l: Label, o: Label, y: number) =>
    Math.abs(l.x - o.x) < ((l.text.length + o.text.length) * CHAR) / 2 + (l.lift > 0.5 ? 10 : 6) && Math.abs(y - (o.y - o.lift)) < LINE - 0.5;

  // Own name first, then slot order: a fixed order keeps two names from swapping places.
  const order: Label[] = [];
  function place() {
    let n = 0;
    for (let i = 0; i < labels.length; i++) if (labels[i]?.shown && labels[i].me) order[n++] = labels[i];
    for (let i = 0; i < labels.length; i++) if (labels[i]?.shown && !labels[i].me) order[n++] = labels[i];
    for (let i = 0; i < n; i++) {
      const l = order[i];
      let y = l.y;
      for (let moved = true; moved;) {
        moved = false;
        for (let k = 0; k < i; k++) if (covers(l, order[k], y)) { y = order[k].y - order[k].lift - LINE; moved = true; }
      }
      // Ease, so that a name slides up instead of jumping.
      l.lift += (l.y - y - l.lift) * 0.25;
      const atX = Math.round(l.x * 10) / 10, atY = Math.round((l.y - l.lift) * 10) / 10;
      if (atX !== l.atX || atY !== l.atY) {
        l.atX = atX; l.atY = atY;
        l.el.style.transform = `translate3d(${atX}px,${atY}px,0) translate(-50%,-100%)`;
      }
    }
  }

  return {
    resize() {
      w = canvas.clientWidth; h = canvas.clientHeight;
      box.style.left = canvas.offsetLeft + "px";
      box.style.top = canvas.offsetTop + "px";
      box.style.width = w + "px";
      box.style.height = h + "px";
    },
    // i is the pool index. Call hide for each index that has no bird.
    set(i: number, name: string, x: number, y: number, z: number, me: boolean, mate: boolean, alpha: number, camera: THREE.Camera) {
      let l = labels[i];
      if (!l) {
        const el = document.createElement("div");
        box.appendChild(el);
        l = labels[i] = { el, text: "", style: "", shown: true, me, x: 0, y: 0, lift: 0, atX: NaN, atY: NaN };
      }
      if (alpha < 0.05) return this.hide(i);
      if (!l.shown) { l.el.style.display = "block"; l.shown = true; l.lift = 0; }
      if (l.text !== name) l.el.textContent = l.text = name;
      const style = mate ? "mate" : me ? "me" : "bird";
      l.me = me;
      if (l.style !== style) {
        l.style = style;
        l.atX = NaN; // cssText drops the transform
        l.el.style.cssText = "position:absolute;left:0;top:0;white-space:nowrap;will-change:transform;letter-spacing:.01em;" +
          "text-shadow:0 0 3px #10131f,0 1px 2px #10131f,0 0 6px #10131f99;" +
          (mate ? "color:#ff6464" : me ? "color:#7fe3b8;font-weight:800" : "color:#fff");
      }
      const o = (Math.round(alpha * 10) / 10).toString();
      if (l.el.style.opacity !== o) l.el.style.opacity = o;
      v.set(x, y, z).project(camera);
      l.x = (v.x * 0.5 + 0.5) * w;
      l.y = (0.5 - v.y * 0.5) * h;
    },
    hide(i: number) {
      const l = labels[i];
      if (l?.shown) { l.el.style.display = "none"; l.shown = false; }
    },
    // Points from the player to (x, z) when that place is off screen. sin = sine of the camera pitch.
    // The view calls this once a frame after every set and hide, so names are laid out here.
    arrow(kind: keyof typeof FILL | null, x: number, z: number, mx: number, mz: number, sin: number, t: number, camera: THREE.Camera) {
      place();
      let on = !!kind;
      if (on) {
        v.set(x, 1.5, z).applyMatrix4(camera.matrixWorldInverse);
        const front = v.z < -0.5;
        v.set(x, 1.5, z).project(camera);
        on = !front || Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.94;
      }
      if (!on) kind = null;
      if (kind !== arrowKind) {
        arrow.style.display = kind ? "block" : "none";
        if (kind) tip.setAttribute("fill", FILL[kind]);
        arrowKind = kind;
      }
      if (!on) return;
      // The HUD moves seldom, so read it now and then, not on each frame.
      if (t - keptAt > 0.4 || t < keptAt) { keptAt = t; keep = Array.from(document.querySelectorAll(HUD), (e) => e.getBoundingClientRect()); }
      const dx = x - mx, dy = (z - mz) * sin;
      const k = Math.min((w / 2 - 38) / Math.max(1e-3, Math.abs(dx)), (h / 2 - 38) / Math.max(1e-3, Math.abs(dy)));
      // Start at the screen edge. Come in, and step aside, until no control or plate is under the arrow.
      let px = w / 2 + dx * k, py = h / 2 + dy * k;
      const len = Math.max(1e-3, Math.hypot(dx, dy));
      search: for (let f = 1; f > 0.3; f -= 0.05)
        for (const side of ASIDE) {
          const qx = Math.max(HALF, Math.min(w - HALF, w / 2 + dx * k * f - (dy / len) * side));
          const qy = Math.max(HALF, Math.min(h - HALF, h / 2 + dy * k * f + (dx / len) * side));
          if (!under(qx, qy)) { px = qx; py = qy; break search; }
        }
      const s = 1.05 + 0.15 * Math.sin(t * 7);
      arrow.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scale(${s.toFixed(3)})`;
    },
    dispose() { box.remove(); },
  };
}
