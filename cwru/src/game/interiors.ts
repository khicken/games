// Building interiors. Walk into a door (or press E at it) and the screen dips to black; you come back up inside a
// "pocket" room that sits at the building's own x, z but POCKET_Y up, so remote players inside share the building's
// footprint and the position-only net sync just works (sameSpace() hides avatars that are not in your space).
// Rooms are built lazily on first entry (interiors-build.ts), kept in a small LRU, and collide through the world's
// CollisionExt hook only while you are inside. Outdoors is hidden while inside, so a room costs ~15 draw calls.
import * as THREE from "three";
import type { AvatarLook, Building, GameEvent, InputState, World } from "./contracts";
import type { CollisionExt, WorldExtra } from "./world";
import type { KitDoor } from "./buildings-kit";
import type { PlayerX } from "./player";
import type { AvatarX } from "./avatar";
import { pointIn } from "./buildings-shape";
import { boxTop, buildInterior, POCKET_Y, rectFor, themeFor, type Interior, type OutDoor, type RoomExit, type Station } from "./interiors-build";
import { glazeFor } from "./glass-openings";
import { setInteriorGlass, type OutsideView } from "./interiors-view";
import { npcLook } from "./life-npcs";
import { insidePerson, tipFor } from "./people-lines";
import type { Person } from "./person-card";

export { POCKET_Y } from "./interiors-build";

const STEP_UP = 0.45; // matches world.ts
const CACHE = 3; // interiors kept built
const FADE_OUT = 0.16, FADE_IN = 0.3;
const MAX_NPCS = 12;

// f: facade point; k: index in the building's doors (0 = main); yaw: facing out of it; w: width
interface Door { d: KitDoor; b: Building; place: Place; k: number; fx: number; fz: number; yaw: number; w: number }
// A building you can go into: its doors (main first), and where its pocket room sits (origin at the main door).
interface Place { b: Building; doors: Door[]; ox: number; oz: number; yaw: number; out: OutDoor[] }
interface Built { it: Interior; door: Place; c: number; s: number; used: number }

export interface InteriorTag { key: string; pos: THREE.Vector3; name: string; bubble: string | null }

export interface Interiors {
  readonly inside: boolean;
  /** Interior name while inside, else null. */
  readonly title: string | null;
  /** Before life.update: door / exit / station handling; consumes E for its own prompts. */
  update(dt: number, input: InputState): GameEvent[];
  /** Prompt label for the HUD (null: nothing here, or a life action such as coffee that life prompts itself). */
  prompt(): string | null;
  /** Where the thing prompt() is about stands, so the one E picker can weigh it (interact.ts). null: nothing here. */
  offer(): { x: number; z: number } | null;
  /** Is a player at (x, y, z) in the same space as me (both outside, or in the same interior)? */
  sameSpace(x: number, y: number, z: number): boolean;
  /** life.ts act hook: an interior station that maps to a life action, "none" to block outdoor actions, null outside. */
  actHook(): { act: "coffee" | "use"; place?: string } | "none" | null;
  npcTags(maxD?: number): readonly InteriorTag[];
  /** Everybody in this room, for the look-at card. */
  people(): readonly Person[];
  /** dev / tests */
  enter(bid?: string): boolean;
  exit(): void;
  /** Build a room without going in, for scripts/interior-audit.mjs; dispose() it after. */
  audit(bid: string): Interior | null;
  toWorld(lx: number, lz: number): [number, number] | null;
  stations(): { kind: string; label: string; x: number; z: number; y: number }[];
  doors(): { bid: string; name: string; landmark: string | null; x: number; z: number; y: number; nx: number; nz: number; w: number; kind: string; main: boolean; open: boolean }[];
  info(): { inside: boolean; bid: string | null; theme: string | null; title: string | null; x0: number; x1: number; d: number; H: number; local: [number, number, number]; inFootprint: boolean; fading: boolean; boxes: number };
  dispose(): void;
}

export function createInteriors(o: {
  scene: THREE.Scene;
  world: World & WorldExtra;
  player: PlayerX;
  doors: KitDoor[];
  host: HTMLElement;
  snapCamera(yaw: number): void;
  ui?(kind: "open" | "close"): void;
  award?(xp: number, stat: string): GameEvent[];
  mkAvatar(look: AvatarLook): AvatarX;
  outside?: OutsideView; // what the rooms' windows show
}): Interiors {
  const { scene, world, player } = o;

  // ---- doors: one interior per building, entered from any of its doors; the room hangs off the main one
  // (deterministic across clients) ----
  const byId = new Map<string, Building>();
  for (const b of world.data.buildings) byId.set(b.id, b);
  const places = new Map<string, Place>();
  for (const d of o.doors) {
    const b = d.bid ? byId.get(d.bid) : undefined;
    if (!b) continue;
    let p = places.get(b.id);
    if (!p) places.set(b.id, (p = { b, doors: [], ox: 0, oz: 0, yaw: 0, out: [] }));
    p.doors.push({ d, b, place: p, k: 0, fx: d.x - d.nx * 0.5, fz: d.z - d.nz * 0.5, yaw: Math.atan2(-d.nx, -d.nz), w: d.w ?? 2.2 });
  }
  for (const p of places.values()) {
    const m = p.doors.findIndex((D) => D.d.main);
    if (m > 0) p.doors.unshift(...p.doors.splice(m, 1));
    const D = p.doors[0], d = D.d, b = p.b;
    // porches and glass pavilions stick out of the footprint: start the room where the footprint does
    let ins = 0;
    for (let t = 0; t <= 20; t += 0.5)
      if (pointIn(b.poly, b.holes, D.fx - d.nx * t, D.fz - d.nz * t) && pointIn(b.poly, b.holes, D.fx - d.nx * (t + 2), D.fz - d.nz * (t + 2))) {
        ins = t;
        break;
      }
    p.ox = D.fx - d.nx * ins;
    p.oz = D.fz - d.nz * ins;
    p.yaw = D.yaw;
    const c = Math.cos(p.yaw), sn = Math.sin(p.yaw);
    p.doors.forEach((q, k) => {
      q.k = k;
      const rx = q.fx - p.ox, rz = q.fz - p.oz;
      p.out.push(k === 0 ? { x: 0, z: 0, nx: 0, nz: -1, kind: d.kind } : { x: rx * c - rz * sn, z: rx * sn + rz * c, nx: q.d.nx * c - q.d.nz * sn, nz: q.d.nx * sn + q.d.nz * c, kind: q.d.kind });
    });
  }
  const doors = [...places.values()].flatMap((p) => p.doors);
  // coarse grid for the per-frame nearest-door query
  const CELL = 16;
  const grid = new Map<string, Door[]>();
  for (const D of doors) {
    const k = `${Math.floor(D.fx / CELL)},${Math.floor(D.fz / CELL)}`;
    let a = grid.get(k);
    if (!a) grid.set(k, (a = []));
    a.push(D);
  }
  const nearDoors = (x: number, z: number) => {
    const out: Door[] = [];
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const D of grid.get(`${cx + i},${cz + j}`) ?? []) out.push(D);
    return out;
  };

  // the building's windows, seen from a room whose floor is the main door's sill (glass-openings.ts)
  const glazeOf = (p: Place) => glazeFor(p.b, p.ox, p.oz, p.yaw, p.doors[0].d.y);
  // ---- built interiors (LRU) ----
  const built = new Map<string, Built>();
  let tick = 0;
  const getBuilt = (D: Place): Built => {
    let B = built.get(D.b.id);
    if (!B) {
      const theme = themeFor(D.b);
      const rect = rectFor(D.b, D.ox, D.oz, D.yaw, theme);
      const it = buildInterior(D.b, theme, rect, D.out, glazeOf(D));
      // pools: the outdoor water shader, so ripples and swimmers' wakes look the same as on the lagoon
      for (const w of it.water) {
        const g = new THREE.PlaneGeometry(w.x1 - w.x0, w.z1 - w.z0).rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, world.poolMaterial());
        m.position.set((w.x0 + w.x1) / 2, w.y, (w.z0 + w.z1) / 2);
        m.renderOrder = 1;
        it.group.add(m);
      }
      it.group.position.set(D.ox, POCKET_Y, D.oz);
      it.group.rotation.y = D.yaw;
      it.group.updateMatrixWorld(true);
      B = { it, door: D, c: Math.cos(D.yaw), s: Math.sin(D.yaw), used: 0 };
      built.set(D.b.id, B);
      if (built.size > CACHE) {
        let old: string | null = null, ou = Infinity;
        for (const [k, v] of built) if (v !== cur && v !== B && v.used < ou) { ou = v.used; old = k; }
        if (old) {
          built.get(old)!.it.dispose();
          built.delete(old);
        }
      }
    }
    B.used = ++tick;
    return B;
  };

  let cur: Built | null = null;
  const toLocal = (B: Built, x: number, z: number): [number, number] => {
    const dx = x - B.door.ox, dz = z - B.door.oz;
    return [dx * B.c - dz * B.s, dx * B.s + dz * B.c];
  };
  const toWorld = (B: Built, lx: number, lz: number): [number, number] => [B.door.ox + lx * B.c + lz * B.s, B.door.oz - lx * B.s + lz * B.c];

  // ---- collision while inside ----
  const ext: CollisionExt = {
    collide(pos, radius, height) {
      const B = cur;
      if (!B || Math.abs(pos.y - POCKET_Y) > 60) return false;
      let [lx, lz] = toLocal(B, pos.x, pos.z);
      const ly = pos.y - POCKET_Y;
      let hit = false;
      for (let pass = 0; pass < 2; pass++)
        for (const c of B.it.boxes) {
          if (ly + height <= c.y0 || ly >= (c.ramp ? boxTop(c, lx, lz) : c.y1) - STEP_UP) continue;
          if (lx < c.x0 - radius || lx > c.x1 + radius || lz < c.z0 - radius || lz > c.z1 + radius) continue;
          const cx = Math.max(c.x0, Math.min(lx, c.x1)), cz = Math.max(c.z0, Math.min(lz, c.z1));
          const dx = lx - cx, dz = lz - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= radius * radius) continue;
          hit = true;
          if (d2 > 1e-10) {
            const d = Math.sqrt(d2), push = radius - d;
            lx += (dx / d) * push;
            lz += (dz / d) * push;
          } else {
            const l = lx - c.x0, r = c.x1 - lx, n = lz - c.z0, s = c.z1 - lz;
            const m = Math.min(l, r, n, s);
            if (m === l) lx = c.x0 - radius;
            else if (m === r) lx = c.x1 + radius;
            else if (m === n) lz = c.z0 - radius;
            else lz = c.z1 + radius;
          }
        }
      if (hit) {
        const [wx, wz] = toWorld(B, lx, lz);
        pos.x = wx;
        pos.z = wz;
      }
      return hit;
    },
    swimAt(x, z, y, out) {
      const B = cur;
      if (!B || !B.it.water.length || Math.abs(y - POCKET_Y) > 60) return false;
      const [lx, lz] = toLocal(B, x, z);
      for (const w of B.it.water)
        if (lx > w.x0 && lx < w.x1 && lz > w.z0 && lz < w.z1 && y < POCKET_Y + w.y + 1.5) {
          out.level = POCKET_Y + w.y;
          out.bed = POCKET_Y + w.bed;
          return true;
        }
      return false;
    },
    floorAt(x, z, y, radius, f) {
      const B = cur;
      if (!B || Math.abs(y - POCKET_Y) > 60) return f;
      const [lx, lz] = toLocal(B, x, z);
      const r2 = radius * radius * 0.25;
      for (const c of B.it.boxes) {
        const top = POCKET_Y + (c.ramp ? boxTop(c, lx, lz) : c.y1);
        if (top > y + STEP_UP || top <= f || c.y1 - c.y0 > 60) continue;
        const cx = Math.max(c.x0, Math.min(lx, c.x1)), cz = Math.max(c.z0, Math.min(lz, c.z1));
        if ((lx - cx) ** 2 + (lz - cz) ** 2 > r2) continue;
        f = top;
      }
      return f;
    },
    raycast(oo, d, maxDist) {
      const B = cur;
      if (!B || Math.abs(oo.y - POCKET_Y) > 80) return -1;
      const [ox, oz] = toLocal(B, oo.x, oo.z);
      const oy = oo.y - POCKET_Y;
      const dx = d.x * B.c - d.z * B.s, dz = d.x * B.s + d.z * B.c, dy = d.y;
      let best = Infinity;
      for (const c of B.it.boxes) {
        if (c.ramp) continue; // stairs never pull the camera in
        let t0 = 0, t1 = maxDist;
        let ok = true;
        for (let a = 0; a < 3 && ok; a++) {
          const o0 = a === 0 ? ox : a === 1 ? oy : oz, dd = a === 0 ? dx : a === 1 ? dy : dz;
          const lo = a === 0 ? c.x0 : a === 1 ? c.y0 : c.z0, hi = a === 0 ? c.x1 : a === 1 ? c.y1 : c.z1;
          if (Math.abs(dd) < 1e-9) {
            if (o0 < lo || o0 > hi) ok = false;
            continue;
          }
          let ta = (lo - o0) / dd, tb = (hi - o0) / dd;
          if (ta > tb) [ta, tb] = [tb, ta];
          if (ta > t0) t0 = ta;
          if (tb < t1) t1 = tb;
          if (t0 > t1) ok = false;
        }
        if (!ok) continue;
        // origin inside the box (t0 stayed 0): ignore it, the camera starts in the open
        if (t0 <= 1e-6) continue;
        if (t0 < best) best = t0;
      }
      return best <= maxDist ? best : -1;
    },
  };

  // ---- hide the outdoors while inside ----
  const hidden: THREE.Object3D[] = [];
  const hideOutdoors = (keep: THREE.Object3D) => {
    for (const c of scene.children) {
      if (c === keep || c === player.avatar.root || (c as THREE.Light).isLight || !c.visible) continue;
      c.visible = false;
      hidden.push(c);
    }
  };
  const showOutdoors = () => {
    for (const c of hidden) c.visible = true;
    hidden.length = 0;
  };

  // ---- fade overlay ----
  const fade = document.createElement("div");
  fade.style.cssText = "position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:5;transition:none";
  o.host.appendChild(fade);
  let fadeT = 0; // >0 fading out, then a swap, then fading in (<0)
  let pending: (() => void) | null = null;
  let fadeIn = 0;

  // ---- door glow (one pooled quad on the door you can use) ----
  const gc = document.createElement("canvas");
  gc.width = 64;
  gc.height = 128;
  {
    const g = gc.getContext("2d")!;
    const gr = g.createRadialGradient(32, 80, 4, 32, 70, 70);
    gr.addColorStop(0, "rgba(255,230,170,0.9)");
    gr.addColorStop(0.5, "rgba(255,210,140,0.35)");
    gr.addColorStop(1, "rgba(255,200,120,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 128);
  }
  const glowTex = new THREE.CanvasTexture(gc);
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 3.4), glowMat);
  glow.visible = false;
  glow.renderOrder = 5;
  glow.name = "glow";
  scene.add(glow);

  // ---- NPCs inside (made on entry, freed on exit) ----
  let npcs: { av: AvatarX; sit: boolean; name: string; bubble: string | null; bubbleT: number; pos: THREE.Vector3; card: Person }[] = [];
  const cards: Person[] = [];
  const tags: InteriorTag[] = [];
  // one a frame: an avatar takes ~10 ms to build, and a dozen at once froze the fade
  let coming: Built | null = null;
  const spawnNpcs = (B: Built) => {
    coming = B;
  };
  const spawnNext = (B: Built) => {
    const sp = B.it.npcs[npcs.length];
    if (!sp || npcs.length >= MAX_NPCS) coming = null;
    else {
      const av = o.mkAvatar(npcLook(sp.seed, false));
      av.root.position.set(sp.x, sp.y, sp.z);
      av.root.rotation.y = sp.yaw;
      if (sp.sit) av.setSitHeight(0.45);
      av.update(0.016, sp.sit ? "sit" : "idle", 0);
      B.it.group.add(av.root);
      const [wx, wz] = toWorld(B, sp.x, sp.z);
      const who = insidePerson(sp.name, sp.seed, sp.sit, npcs.length, (nm) => npcs.some((n) => n.name === nm));
      const card: Person = { key: "int-npc-" + npcs.length, name: who.name, x: wx, y: POCKET_Y + sp.y, z: wz, h: av.height - (sp.sit ? 0.45 : 0), line: () => who.line, tip: who.job ? "" : tipFor(sp.seed), met: false };
      npcs.push({ av, sit: sp.sit, name: who.name, card, bubble: null, bubbleT: 0, pos: new THREE.Vector3(wx, POCKET_Y + sp.y + av.height + 0.35 - (sp.sit ? 0.45 : 0), wz) });
    }
  };
  const freeNpcs = () => {
    for (const n of npcs) {
      n.av.root.removeFromParent();
      n.av.dispose();
    }
    npcs = [];
    coming = null;
  };

  // ---- enter / exit ----
  const visited = new Set<string>();
  let lastDoor: Door | null = null; // the one you came in by
  let armed = true; // the door you just came out of re-arms once you step away
  let outT = 0; // s since coming out: walking away along the wall never pulls you straight back in
  let autoT = 0;
  const evq: GameEvent[] = [];

  /** Pictures of the campus for the room's windows (interiors-view.ts). */
  const lookOut = (B: Built) => {
    const p = B.door;
    o.outside?.shoot({ poly: p.b.poly, door: p.doors[0].d, yaw: p.yaw, room: B.it.group.localToWorld(new THREE.Vector3((B.it.x0 + B.it.x1) / 2, 0, B.it.d / 2)), depth: B.it.d, hide: [player.avatar.root, glow, B.it.group] });
  };
  const doEnter = (D: Door) => {
    const B = getBuilt(D.place);
    cur = B;
    lastDoor = D;
    setInteriorGlass(B.it.glassSpec); // the windows' frames, grid and tint: the building's own, as outside
    lookOut(B);
    scene.add(B.it.group);
    world.setCollisionExt(ext);
    hideOutdoors(B.it.group);
    glow.visible = false;
    // just inside the same door, if the room has it (a room too small for a side door lets you in at the front)
    const ex = B.it.exits.find((e) => e.door === D.k) ?? B.it.exits[0];
    const [wx, wz] = toWorld(B, ex.x + ex.nx * 1.7, ex.z + ex.nz * 1.7);
    const yaw = Math.atan2(-(ex.nx * B.c + ex.nz * B.s), -(-ex.nx * B.s + ex.nz * B.c));
    player.teleport(wx, wz, yaw, POCKET_Y + ex.y + 0.05);
    o.snapCamera(yaw);
    spawnNpcs(B);
    o.ui?.("open");
    evq.push({ t: "zone", id: "in-" + D.b.id, name: B.it.title });
    if (!visited.has(D.b.id)) {
      visited.add(D.b.id);
      if (D.b.landmark && D.b.landmark !== "other" && o.award) {
        evq.push(...o.award(10, "interiors"));
        evq.push({ t: "toast", text: `Explored ${B.it.title}  ·  +10 XP`, icon: "🚪" });
      }
    }
  };
  /** Which door a room exit leads to: its own; the front one leads back to the door you used if that has none here. */
  const doorOut = (B: Built, e: RoomExit | null): Door => {
    const P = B.door, came = lastDoor?.place === P ? lastDoor : P.doors[0];
    if (!e) return came;
    if (e.door === 0 && !B.it.exits.some((q) => q.door === came.k)) return came;
    return P.doors[e.door] ?? came;
  };
  const doExit = (e: RoomExit | null = null) => {
    const B = cur;
    if (!B) return;
    freeNpcs();
    scene.remove(B.it.group);
    o.outside?.drop();
    cur = null;
    const D = doorOut(B, e);
    lastDoor = D;
    outT = 0;
    world.setCollisionExt(null);
    showOutdoors();
    player.teleport(D.d.x + D.d.nx * 0.5, D.d.z + D.d.nz * 0.5, D.yaw, D.d.y + 0.05);
    o.snapCamera(D.yaw);
    armed = false;
    o.ui?.("close");
  };
  const startFade = (fn: () => void) => {
    if (fadeT > 0 || pending) return;
    pending = fn;
    fadeT = FADE_OUT;
    autoT = 0;
  };

  // ---- per-frame state ----
  let promptLabel: string | null = null;
  let station: Station | null = null;
  let doorHere: Door | null = null;
  let exitHere = false;
  const exitAt = { x: 0, z: 0 }; // that exit, room-local
  const offerAt = { x: 0, z: 0 };

  // Can you use door D from here? Wide and forgiving: the wall's own collision can hold you a metre off a slanted one.
  const pickDoor = (px: number, py: number, pz: number) => {
    let best: Door | null = null, bd = Infinity, along = 0, lat = 0;
    for (const D of nearDoors(px, pz)) {
      const rx = px - D.fx, rz = pz - D.fz;
      const a = rx * D.d.nx + rz * D.d.nz, l = -rx * D.d.nz + rz * D.d.nx;
      if (a < -0.8 || a > 3 || Math.abs(l) > Math.max(1.8, D.w / 2 + 0.8) || Math.abs(py - D.d.y) > 1.7) continue;
      const dd = a * a + l * l;
      if (dd < bd) { bd = dd; best = D; along = a; lat = l; }
    }
    return { D: best, along, lat };
  };

  const self: Interiors = {
    get inside() {
      return !!cur;
    },
    get title() {
      return cur ? cur.it.title : null;
    },
    update(dt, I) {
      const out = evq.splice(0);
      if (cur && o.outside?.stale()) {
        showOutdoors();
        lookOut(cur);
        hideOutdoors(cur.it.group);
      }
      // fade
      if (fadeT > 0) {
        fadeT -= dt;
        fade.style.opacity = String(Math.min(1, 1 - fadeT / FADE_OUT));
        if (fadeT <= 0) {
          fade.style.opacity = "1";
          const fn = pending;
          pending = null;
          fn?.();
          out.push(...evq.splice(0));
          fadeIn = FADE_IN;
        }
        I.interact = false;
        promptLabel = null;
        return out;
      }
      if (fadeIn > 0) {
        fadeIn = Math.max(0, fadeIn - dt);
        fade.style.opacity = String(fadeIn / FADE_IN);
      }

      const ps = player.state;
      const fx = -Math.sin(ps.yaw), fz = -Math.cos(ps.yaw);
      promptLabel = null;
      station = null;
      doorHere = null;
      exitHere = false;

      if (!cur) {
        // ---- outside: doors ----
        const { D, along, lat } = player.riding ? { D: null, along: 0, lat: 0 } : pickDoor(ps.x, ps.y, ps.z);
        outT += dt;
        if (!armed && (!D || D !== lastDoor || along > 2)) armed = true;
        if (D && armed) {
          doorHere = D;
          promptLabel = `Enter ${D.b.name ?? "building"}`;
          const facing = -(fx * D.d.nx + fz * D.d.nz);
          if (along < 1.4 && Math.abs(lat) < Math.max(1.15, D.w / 2 + 0.2) && facing > 0.45 && ps.speed > 0.4 && outT > 1) autoT += dt;
          else autoT = 0;
          if (I.interact || autoT > 0.12) {
            I.interact = false;
            startFade(() => doEnter(D));
          }
          // glow on the door
          glow.visible = true;
          glow.position.set(D.fx + D.d.nx * 0.08, D.d.y + 1.5, D.fz + D.d.nz * 0.08);
          glow.rotation.set(0, Math.atan2(D.d.nx, D.d.nz), 0);
          glowMat.opacity = 0.35 + 0.2 * Math.sin(performance.now() * 0.004);
        } else {
          autoT = 0;
          glow.visible = false;
        }
        return out;
      }

      // ---- inside ----
      const B = cur;
      const it = B.it;
      const [lx, lz] = toLocal(B, ps.x, ps.z);
      const ly = ps.y - POCKET_Y;
      // never fall out of the pocket: back to the door if anything goes wrong (a pool's bottom is in)
      let low = -2 - (it.below ?? 0);
      for (const w of it.water) low = Math.min(low, w.bed - 1);
      if (ly < low || ly > it.H + 2 || lx < it.x0 - 1 || lx > it.x1 + 1 || lz < -1 || lz > it.d + 1) {
        const e = it.exits[0], [wx, wz] = toWorld(B, e.x + e.nx * 1.7, e.z + e.nz * 1.7);
        player.teleport(wx, wz, B.door.yaw + Math.PI, POCKET_Y + e.y + 0.05);
      }
      const lfx = fx * B.c - fz * B.s, lfz = fx * B.s + fz * B.c;
      // exit: walk out through any of the room's doors, or E near one
      let ex: RoomExit | null = null, exA = 0, exL = 0, exD = Infinity;
      for (const e of it.exits) {
        const rx = lx - e.x, rz = lz - e.z;
        const a = rx * e.nx + rz * e.nz, l = Math.abs(rx * e.nz - rz * e.nx), d2 = rx * rx + rz * rz;
        if (a > 2.4 || a < -1 || l > Math.max(1.7, e.w / 2 + 0.4) || Math.abs(ly - e.y) > 1 || d2 > exD) continue;
        ex = e;
        exA = a;
        exL = l;
        exD = d2;
      }
      if (ex) {
        const e = ex;
        exitHere = true;
        exitAt.x = e.x;
        exitAt.z = e.z;
        promptLabel = "Exit to campus";
        if (exA < 0.95 && exL < Math.max(1.3, e.w / 2) && lfx * e.nx + lfz * e.nz < -0.5 && ps.speed > 0.4) autoT += dt;
        else autoT = 0;
        if (I.interact || autoT > 0.12) {
          I.interact = false;
          startFade(() => doExit(e));
          return out;
        }
      } else autoT = 0;
      // stations
      if (!exitHere) {
        let bd = Infinity;
        for (const s of it.stations) {
          const dx = s.x - lx, dz = s.z - lz;
          const d2 = dx * dx + dz * dz;
          if (d2 > s.r * s.r || Math.abs(ly - s.y) > 1.3) continue;
          // what you face beats what is behind you; anything else beats a seat
          const fk = 1.6 - (d2 > 0.16 ? (0.6 * (dx * lfx + dz * lfz)) / Math.sqrt(d2) : 0.6);
          const w = d2 * fk * fk + (s.kind === "sit" ? 4 : 0);
          if (w < bd) {
            if (s.kind === "sit" && player.override === "sit") continue;
            if (s.kind === "sit" && it.npcs.some((n) => n.sit && Math.abs(n.x - s.x) < 0.2 && Math.abs(n.z - s.z) < 0.2)) continue;
            bd = w;
            station = s;
          }
        }
        if (station && station.kind !== "coffee" && station.kind !== "use") {
          promptLabel = station.kind === "say" && station.npc !== undefined && npcs[station.npc] ? `Talk to ${npcs[station.npc].name}` : station.label;
          if (I.interact) {
            I.interact = false;
            const s = station;
            if (s.kind === "sit") {
              const [wx, wz] = toWorld(B, s.x, s.z);
              player.teleport(wx, wz, B.door.yaw + (s.yaw ?? 0), POCKET_Y + s.y + 0.02);
              player.setAnimOverride("sit");
            } else if (s.kind === "toast") {
              out.push({ t: "toast", text: s.text ?? "Nice.", icon: s.icon });
            } else if (s.kind === "say" && s.npc !== undefined && npcs[s.npc]) {
              const n = npcs[s.npc];
              n.bubble = s.lines![Math.floor(Math.random() * s.lines!.length)];
              n.bubbleT = 4.5;
              n.card.met = true;
              out.push({ t: "say", who: n.name, text: n.bubble, x: n.pos.x, y: n.pos.y, z: n.pos.z });
            }
          }
        }
      }
      // NPCs: idle animation + bubbles
      if (coming) spawnNext(coming);
      for (const n of npcs) {
        n.av.update(dt, n.sit ? "sit" : "idle", 0);
        if (n.bubbleT > 0 && (n.bubbleT -= dt) <= 0) n.bubble = null;
      }
      return out;
    },
    prompt() {
      return promptLabel;
    },
    offer() {
      if (!promptLabel) return null;
      if (cur) {
        const [x, z] = exitHere ? toWorld(cur, exitAt.x, exitAt.z) : !station ? toWorld(cur, 0, 0) : toWorld(cur, station.x, station.z);
        offerAt.x = x;
        offerAt.z = z;
      } else if (doorHere) {
        offerAt.x = doorHere.fx;
        offerAt.z = doorHere.fz;
      } else return null;
      return offerAt;
    },
    sameSpace(x, y, z) {
      if (!cur) return y < 300;
      if (y < POCKET_Y - 50) return false;
      const [lx, lz] = toLocal(cur, x, z);
      return lx > cur.it.x0 - 1 && lx < cur.it.x1 + 1 && lz > -1 && lz < cur.it.d + 1;
    },
    actHook() {
      if (!cur) return null;
      if (station && (station.kind === "coffee" || station.kind === "use")) return station.kind === "coffee" ? { act: "coffee" } : { act: "use", place: station.place };
      return "none";
    },
    npcTags(maxD = 12) {
      tags.length = 0;
      if (!cur) return tags;
      const ps = player.state;
      npcs.forEach((n, i) => {
        if ((n.pos.x - ps.x) ** 2 + (n.pos.z - ps.z) ** 2 > maxD * maxD) return;
        tags.push({ key: "int-npc-" + i, pos: n.pos, name: n.name, bubble: n.bubble });
      });
      return tags;
    },
    people() {
      cards.length = 0;
      if (cur) for (const n of npcs) cards.push(n.card);
      return cards;
    },
    enter(bid) {
      let D: Door | undefined;
      if (bid) D = places.get(bid)?.doors[0];
      else {
        const ps = player.state;
        let bd = Infinity;
        for (const x of doors) {
          const d = (x.fx - ps.x) ** 2 + (x.fz - ps.z) ** 2;
          if (d < bd) { bd = d; D = x; }
        }
      }
      if (!D) return false;
      if (cur) doExit();
      doEnter(D);
      return true;
    },
    exit() {
      doExit();
    },
    audit(bid) {
      const p = places.get(bid);
      if (!p) return null;
      const theme = themeFor(p.b);
      return buildInterior(p.b, theme, rectFor(p.b, p.ox, p.oz, p.yaw, theme), p.out, glazeOf(p));
    },
    toWorld(lx, lz) {
      return cur ? toWorld(cur, lx, lz) : null;
    },
    stations() {
      return cur ? cur.it.stations.filter((s) => s.kind !== "sit").map((s) => ({ kind: s.kind, label: s.label, x: s.x, z: s.z, y: s.y })) : [];
    },
    doors() {
      return doors.map((D) => ({ bid: D.b.id, name: D.b.name ?? "", landmark: D.b.landmark ?? null, x: D.d.x, z: D.d.z, y: D.d.y, nx: D.d.nx, nz: D.d.nz, w: D.w, kind: D.d.kind ?? "", main: D.k === 0, open: true }));
    },
    info() {
      const ps = player.state;
      const B = cur;
      const [lx, lz] = B ? toLocal(B, ps.x, ps.z) : [0, 0];
      return {
        inside: !!B,
        bid: B ? B.door.b.id : null,
        theme: B ? B.it.theme : null,
        title: B ? B.it.title : null,
        x0: B?.it.x0 ?? 0,
        x1: B?.it.x1 ?? 0,
        d: B?.it.d ?? 0,
        H: B?.it.H ?? 0,
        local: [lx, ps.y - (B ? POCKET_Y : 0), lz],
        inFootprint: B ? pointIn(B.door.b.poly, B.door.b.holes, ps.x, ps.z) : false,
        fading: fadeT > 0 || fadeIn > 0,
        boxes: B ? B.it.boxes.length : 0,
      };
    },
    dispose() {
      if (cur) {
        freeNpcs();
        scene.remove(cur.it.group);
        showOutdoors();
        o.outside?.drop();
        world.setCollisionExt(null);
        cur = null;
      }
      for (const B of built.values()) B.it.dispose();
      built.clear();
      scene.remove(glow);
      glow.geometry.dispose();
      glowMat.dispose();
      glowTex.dispose();
      fade.remove();
    },
  };
  return self;
}
