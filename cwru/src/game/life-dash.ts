// Spartan Dash: a timed run across campus through six real CWRU checkpoints, in order.
// Start on the glowing pad on the Case Quad (E), or from a menu (start() walks you to the pad).
// 3-2-1, go; a CWRU-blue beam marks the next checkpoint and a thin one the checkpoint after it.
// Hold H to give up. Separate personal bests on foot, skateboard, scooter and bike (a run counts on the board of
// the fastest thing you rode at any point: bike > scooter > skateboard > foot), saved in localStorage.
// A finish is broadcast as a system chat line.

import { softBeam } from "./render-env";
import { face } from "./type";
import * as THREE from "three";
import type { DashCheck, DashMode, GameEvent, InputState, Vehicle, World } from "./contracts";
import { anchorNear, findZone } from "./life-places";
import { pavementOf } from "./pavement";
import type { PlayerX } from "./player";

// [zone id, short name shown in the checklist, fallback x, z]
const ROUTE: [string, string, number, number][] = [
  ["michelson-morley", "Michelson-Morley Fountain", -51.7, 21],
  ["adelbert", "Adelbert Hall", -13.5, -87.4],
  ["severance", "Severance Hall", -106.6, -266],
  ["ksl", "Kelvin Smith Library", -124.9, -371.2],
  ["tink", "Tinkham Veale", -60.8, -466.2],
  ["pbl", "Peter B. Lewis", 10.2, -656],
];
const CHECK_R = 4.5; // m on foot
const CHECK_R_BIKE = 6;
const PAD_R = 2.4;
const PAD_NEAR = 8; // show the start card this close
const COUNT_S = 3;
const GIVE_UP_S = 1;
const DONE_S = 7;
const STORE = "cwru-dash-v1";

// Same store as before: older saves ({foot, bike}) load as-is, the new boards start empty.
export type DashBest = Record<DashMode, number | null>;
const RANK: Record<DashMode, number> = { foot: 0, skate: 1, scooter: 2, bike: 3 };
const modeOf = (v: Vehicle): DashMode => (v === "none" ? "foot" : v);

function loadBest(): DashBest {
  try {
    const j = JSON.parse(localStorage.getItem(STORE) || "null") as Partial<DashBest> | null;
    const ok = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 10 && n < 36000 ? n : null);
    return { foot: ok(j?.foot), skate: ok(j?.skate), scooter: ok(j?.scooter), bike: ok(j?.bike) };
  } catch {
    return { foot: null, skate: null, scooter: null, bike: null };
  }
}
function saveBest(b: DashBest) {
  try {
    localStorage.setItem(STORE, JSON.stringify(b));
  } catch {
    /* full or blocked: the best lives for this session */
  }
}

export function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r < 10 ? "0" : ""}${r.toFixed(1)}`;
}

// Beam + ring marker in CWRU colors. One per checkpoint slot (next and after-next) plus the start pad.
function createMarker(color: string, height: number, radius: number) {
  const g = new THREE.Group();
  g.name = "marker"; // light, not a thing that stands there
  const beamGeo = new THREE.CylinderGeometry(radius * 0.32, radius * 0.32, height, 18, 1, true);
  beamGeo.translate(0, height / 2, 0);
  const pos = beamGeo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const a = Math.pow(1 - pos.getY(i) / height, 1.6);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = a;
  }
  beamGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const beamMat = softBeam(new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.frustumCulled = false;
  beam.renderOrder = 5;
  const ringGeo = new THREE.RingGeometry(radius * 0.86, radius, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.07;
  ring.renderOrder = 5;
  const discGeo = new THREE.CircleGeometry(radius * 0.86, 40);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.y = 0.06;
  disc.renderOrder = 5;
  g.add(beam, ring, disc);
  g.visible = false;
  let t = Math.random() * 10;
  return {
    group: g,
    at(x: number, y: number, z: number) {
      g.position.set(x, y, z);
      g.visible = true;
    },
    hide() {
      g.visible = false;
    },
    update(dt: number, dist: number, dim: boolean) {
      t += dt;
      const s = 1 + Math.sin(t * 4) * 0.06;
      ring.scale.set(s, 1, s);
      ringMat.opacity = (dim ? 0.35 : 0.7) + Math.sin(t * 4) * 0.2;
      const w = Math.min(4, Math.max(1, dist / 60));
      beam.scale.set(w * (dim ? 0.5 : 1), 1, w * (dim ? 0.5 : 1));
      beamMat.opacity = dist < 8 ? 0.18 : dim ? 0.28 : 0.6;
    },
    dispose() {
      beamGeo.dispose();
      beamMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      discGeo.dispose();
      discMat.dispose();
    },
  };
}

// "SPARTAN DASH" sign on two posts at the start pad.
function createSign() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = "#003071";
  g.fillRect(0, 0, 512, 160);
  g.fillStyle = "#2359ef";
  g.fillRect(0, 128, 512, 32);
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `800 70px ${face("block")}`;
  g.fillText("SPARTAN DASH", 256, 62);
  g.font = `700 24px ${face("ui")}`;
  g.fillText("6 CHECKPOINTS · CASE QUAD TO PBL", 256, 144);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const group = new THREE.Group();
  const boardGeo = new THREE.PlaneGeometry(2.6, 0.81);
  const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.35 });
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.position.set(0, 2.5, 0.021);
  const back = new THREE.Mesh(boardGeo, boardMat); // same board from behind, not mirrored
  back.position.set(0, 2.5, -0.021);
  back.rotation.y = Math.PI;
  const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.9, 8);
  postGeo.translate(0, 1.45, 0);
  const postMat = new THREE.MeshStandardMaterial({ color: "#c3c9d0", metalness: 0.7, roughness: 0.35 });
  const p1 = new THREE.Mesh(postGeo, postMat);
  const p2 = new THREE.Mesh(postGeo, postMat);
  p1.position.x = -1.3;
  p2.position.x = 1.3;
  p1.castShadow = p2.castShadow = board.castShadow = true;
  group.add(board, back, p1, p2);
  return {
    group,
    dispose() {
      tex.dispose();
      boardGeo.dispose();
      boardMat.dispose();
      postGeo.dispose();
      postMat.dispose();
    },
  };
}

export type DashPhase = "idle" | "count" | "run" | "done";

export interface DashHud {
  phase: "start" | "count" | "run" | "done";
  count: number;
  t: number;
  next: number;
  dist: number | null;
  target: { x: number; z: number } | null;
  checks: DashCheck[];
  best: number | null;
  bike: boolean;
  mode: DashMode;
  giveUp: number;
  result: { t: number; best: boolean; prev: number | null } | null;
}

export interface Dash {
  readonly group: THREE.Group;
  readonly phase: DashPhase;
  /** True while the dash wants movement frozen (countdown). */
  readonly frozen: boolean;
  /** True while H should mean "give up" (count or run). */
  readonly holdsH: boolean;
  /** Where the start pad is. */
  readonly pad: { x: number; z: number };
  readonly checkpoints: readonly { x: number; z: number; name: string }[];
  /** Start now (from a menu or E on the pad): walks you to the pad if you are elsewhere. */
  start(): void;
  quit(): void;
  /** Reads interact (E on the pad; cleared when used) and giveUp. veh: what you ride this frame. */
  update(dt: number, input: InputState, veh: Vehicle, giveUpUi: boolean): GameEvent[];
  /** A finished run to broadcast, once. */
  takeFinish(): { ms: number; bike: boolean; mode: DashMode } | null;
  /** XP earned by the last finish, once. */
  takeXp(): number;
  hud(): DashHud | null;
  /** E prompt on the pad, or null. */
  prompt(): string | null;
  dispose(): void;
}

export function createDash(scene: THREE.Scene, world: World, player: PlayerX): Dash {
  const group = new THREE.Group();
  group.name = "dash";
  scene.add(group);
  const ev: GameEvent[] = [];

  // places
  const sp = { x: 0, z: 12, yaw: 0.134 }; // the middle of Case Quad, looking at Adelbert
  const rx = Math.cos(sp.yaw), rz = -Math.sin(sp.yaw);
  const pad = anchorNear(world, sp.x + rx * 9, sp.z + rz * 9 + 4, 25);
  const checkpoints = ROUTE.map(([id, name, fx, fz]) => {
    const z = findZone(world, id);
    const c = z ? { x: z.x, z: z.z } : { x: fx, z: fz };
    const a = anchorNear(world, c.x, c.z, 70);
    return { x: a.x, z: a.z, name };
  });

  const padMarker = createMarker("#2359ef", 28, PAD_R);
  const sign = createSign();
  const nextMarker = createMarker("#2359ef", 90, 3.2);
  const afterMarker = createMarker("#a6d2e6", 60, 2.4);
  group.add(padMarker.group, sign.group, nextMarker.group, afterMarker.group);
  const padY = world.heightAt(pad.x, pad.z);
  padMarker.at(pad.x, padY, pad.z);
  {
    // sign stands behind the pad, facing spawn
    const toSpawn = Math.atan2(sp.x - pad.x, sp.z - pad.z);
    // (on the grass beside the pad: the nearest spot to straight behind it that is off the walk)
    const pave = pavementOf(world.data);
    let sx = 0, sz = 0;
    find: for (let r = PAD_R + 0.8; r < 9; r += 0.4)
      for (let k = 0; k < 24; k++) {
        const a = toSpawn + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
        (sx = pad.x - Math.sin(a) * r), (sz = pad.z - Math.cos(a) * r);
        if (pave.clear(sx, sz, 1.45)) break find;
      }
    sign.group.position.set(sx, world.heightAt(sx, sz), sz);
    sign.group.rotation.y = toSpawn;
  }

  let phase: DashPhase = "idle";
  let count = 0;
  let t = 0;
  let next = 0;
  let splits: (number | null)[] = ROUTE.map(() => null);
  let runMode: DashMode = "foot";
  let hold = 0;
  let doneT = 0;
  let result: DashHud["result"] = null;
  let finish: { ms: number; bike: boolean; mode: DashMode } | null = null;
  let xp = 0;
  let best = loadBest();
  let lastCount = 0;

  const placeMarkers = () => {
    const a = checkpoints[next];
    if (a) nextMarker.at(a.x, world.heightAt(a.x, a.z), a.z);
    else nextMarker.hide();
    const b = checkpoints[next + 1];
    if (b) afterMarker.at(b.x, world.heightAt(b.x, b.z), b.z);
    else afterMarker.hide();
  };

  const reset = () => {
    phase = "idle";
    next = 0;
    t = 0;
    hold = 0;
    splits = ROUTE.map(() => null);
    nextMarker.hide();
    afterMarker.hide();
  };

  const begin = () => {
    phase = "count";
    count = COUNT_S;
    lastCount = COUNT_S + 1;
    t = 0;
    next = 0;
    hold = 0;
    splits = ROUTE.map(() => null);
    runMode = modeOf(player.vehicle);
    result = null;
    placeMarkers();
  };

  const self: Dash = {
    group,
    get phase() {
      return phase;
    },
    get frozen() {
      return phase === "count";
    },
    get holdsH() {
      return phase === "count" || phase === "run";
    },
    pad,
    checkpoints,
    start() {
      if (phase === "count" || phase === "run") return;
      const P = player.state;
      if (Math.hypot(P.x - pad.x, P.z - pad.z) > PAD_R) {
        // face the first checkpoint
        const c = checkpoints[0];
        player.teleport(pad.x, pad.z, Math.atan2(-(c.x - pad.x), -(c.z - pad.z)));
      }
      begin();
    },
    quit() {
      if (phase !== "count" && phase !== "run") return;
      reset();
      ev.push({ t: "dash", kind: "quit" });
      ev.push({ t: "toast", text: "Spartan Dash: you gave up", icon: "🏳️" });
    },
    update(dt, input, veh, giveUpUi) {
      const drain = () => {
        const o = ev.slice();
        ev.length = 0;
        return o;
      };
      const P = player.state;
      const onPad = Math.hypot(P.x - pad.x, P.z - pad.z) < PAD_R;
      padMarker.update(dt, Math.hypot(P.x - pad.x, P.z - pad.z), phase === "run" || phase === "count");

      if ((phase === "idle" || phase === "done") && onPad && input.interact) {
        input.interact = false;
        begin();
      }

      if (phase === "count" || phase === "run") {
        // hold H to give up
        if (input.giveUp || giveUpUi) {
          hold += dt;
          if (hold >= GIVE_UP_S) {
            self.quit();
            return drain();
          }
        } else hold = Math.max(0, hold - dt * 3);
      }

      if (phase === "count") {
        count -= dt;
        const c = Math.ceil(count);
        if (c !== lastCount && c > 0) {
          lastCount = c;
          ev.push({ t: "dash", kind: "count" });
        }
        if (count <= 0) {
          phase = "run";
          t = 0;
          ev.push({ t: "dash", kind: "go" });
        }
      } else if (phase === "run") {
        t += dt;
        const vm = modeOf(veh);
        if (RANK[vm] > RANK[runMode]) runMode = vm;
        const c = checkpoints[next];
        const r = veh !== "none" ? CHECK_R_BIKE : CHECK_R;
        if (c && Math.hypot(P.x - c.x, P.z - c.z) < r && Math.abs(P.y - world.heightAt(c.x, c.z)) < 6) {
          splits[next] = t;
          next++;
          if (next >= checkpoints.length) {
            phase = "done";
            doneT = 0;
            nextMarker.hide();
            afterMarker.hide();
            const key = runMode;
            const prev = best[key];
            const isBest = prev == null || t < prev;
            if (isBest) {
              best = { ...best, [key]: t };
              saveBest(best);
            }
            result = { t, best: isBest, prev };
            finish = { ms: Math.round(t * 1000), bike: runMode === "bike", mode: runMode };
            xp = 50 + (isBest ? 50 : 0);
            ev.push({ t: "dash", kind: isBest ? "best" : "finish" });
          } else {
            ev.push({ t: "dash", kind: "check" });
            placeMarkers();
          }
        }
        // a run longer than 20 min is abandoned
        if (t > 1200) self.quit();
      } else if (phase === "done") {
        doneT += dt;
        if (doneT > DONE_S) phase = "idle";
      }
      if (phase === "run" || phase === "count") {
        const a = checkpoints[next], b = checkpoints[next + 1];
        if (a) nextMarker.update(dt, Math.hypot(P.x - a.x, P.z - a.z), false);
        if (b) afterMarker.update(dt, Math.hypot(P.x - b.x, P.z - b.z), true);
      }
      return drain();
    },
    takeFinish() {
      const f = finish;
      finish = null;
      return f;
    },
    takeXp() {
      const x = xp;
      xp = 0;
      return x;
    },
    hud() {
      const P = player.state;
      const padD = Math.hypot(P.x - pad.x, P.z - pad.z);
      if (phase === "idle" && padD > PAD_NEAR) return null;
      const target = phase === "idle" ? pad : phase === "done" ? null : checkpoints[next] ?? null;
      const mode = phase === "idle" ? modeOf(player.vehicle) : runMode;
      return {
        phase: phase === "idle" ? "start" : phase,
        count: Math.max(1, Math.ceil(count)),
        t: phase === "done" && result ? result.t : t,
        next,
        dist: target ? Math.hypot(target.x - P.x, target.z - P.z) : null,
        target,
        checks: checkpoints.map((c, i) => ({ name: c.name, done: splits[i] != null, split: splits[i] })),
        best: best[mode],
        bike: mode === "bike",
        mode,
        giveUp: Math.min(1, hold / GIVE_UP_S),
        result: phase === "done" ? result : null,
      };
    },
    prompt() {
      const P = player.state;
      if ((phase === "idle" || phase === "done") && Math.hypot(P.x - pad.x, P.z - pad.z) < PAD_R) return "Start Spartan Dash";
      return null;
    },
    dispose() {
      padMarker.dispose();
      nextMarker.dispose();
      afterMarker.dispose();
      sign.dispose();
      scene.remove(group);
    },
  };
  return self;
}
