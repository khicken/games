// Campus life: NPC students, Spartie, squirrels, frisbees, snowballs, club fair, open mic, coffee, quests, XP.
// createLife(scene, world, player, mkAvatar) per contracts.ts, plus a few extras (LifeExt) for game.ts:
//   npcTags(maxD)  -> name tags + speech bubbles to feed Labels.set(key, pos, name, { bubble, npc: true })
//   setSelfId(id)  -> my net id, so incoming jabs are matched to me
//   resetProgress() (dev / settings)

import * as THREE from "three";
import type { Avatar, AvatarLook, GameEvent, Life, LifeContext, NetEvent, Player, Progress, Quest, RemotePlayer, World } from "./contracts";
import { buildFair, fairBooths } from "./club-fair";
import { FAIR, type Club } from "./club-list";
import * as D from "./life-dialogue";
import { createNpcs, npcLook, type Npc, type NpcTag } from "./life-npcs";
import { anchorNear, blocked, buildCart, buildStage, createBeacon, findOpen, findZone, type Built } from "./life-places";
import { createProgressStore } from "./life-progress";
import { createQuestRunner, type QuestAction, type QuestDef } from "./life-quests";
import { createTour, SPOTS, TOUR } from "./life-tour";
import { createSquirrels } from "./life-squirrels";
import { createWildlife } from "./life-wildlife";
import { aimBallistic, aimFrisbee, createThrowables, type Proj } from "./life-throwables";

export { UNLOCKS, UNLOCK_NAMES, isUnlocked, titleFor, xpToNext } from "./life-progress";
export type { NpcTag } from "./life-npcs";

export interface LifeExt extends Life {
  npcTags(maxD?: number): readonly NpcTag[];
  /** Everybody outside, for the look-at card. */
  people(): readonly Npc[];
  setSelfId(id: string): void;
  /** Spray (the snowball splash points) at a water surface: someone went in. */
  splash(x: number, y: number, z: number, n: number): void;
  resetProgress(): void;
  // XP (and a stat count) from activities outside life (Spartan Dash, tag). Returns the level/toast events.
  award(xp: number, stat?: string): GameEvent[];
  // Something a quest may be waiting for happened outside life (a Spartan Dash finished).
  note(a: QuestAction): GameEvent[];
  // Campus tour: where a stop is, and which one (if any) the beam points at instead of the quest.
  tourPoint(id: string): { x: number; z: number; name: string } | null;
  guideTo(id: string | null): void;
  // Quest targets only game.ts knows: the closest rack with something to ride, and the Spartan Dash pad.
  setSpots(fn: (id: "rack" | "dash", x: number, z: number) => { x: number; z: number } | null): void;
  /** What E could do here, for the one E picker (interact.ts): take() says which one won (null: none of these). */
  offers(held: string): readonly LifeOffer[];
  take(o: LifeOffer | null): void;
  // dev/test: where the life props are
  spots(): Record<string, { x: number; z: number }>;
  // Building interiors (interiors.ts): while inside, the hook picks the act (a counter -> coffee / use) or "none".
  setActHook(fn: (() => { act: "coffee" | "use"; place?: string } | "none" | null) | null): void;
}

type Act = "none" | "ol" | "spartie" | "feed" | "coffee" | "use" | "deliver" | "club" | "watch" | "perform" | "talk" | "grab" | "catch" | "sit" | "stand";
/** With nothing for E: what R or F does. */
type Hand = "none" | "throw" | "snow";

export interface LifeOffer {
  act: Act;
  label: string;
  x: number;
  z: number;
  bias: number;
  npc: Npc | null;
  squirrel: number;
  proj: Proj | null;
  place: string;
  seat: number;
}

const BENCH_FWD = 0.38; // m in front of a bench's middle where the player's feet go to sit on it

const KEYS = {
  keyboard: { E: "E", R: "R", F: "F" },
  gamepad: { E: "X", R: "Y", F: "RT" },
  touch: { E: "Use", R: "Grab", F: "Throw" },
} as const;

/** Built in steps (drive it with runSteps from loading.ts). */
export function* createLife(scene: THREE.Scene, world: World, player: Player, mkAvatar: (look: AvatarLook) => Avatar): Generator<void, LifeExt, void> {
  const group = new THREE.Group();
  group.name = "life";
  scene.add(group);
  const store = createProgressStore();
  const ev: GameEvent[] = [];
  let outA: NetEvent[] = [], outB: NetEvent[] = [];
  let selfId = "";
  let remotes: ReadonlyMap<string, RemotePlayer> = new Map();
  const winter = true; // CWRU winter look; NPCs bundle up

  // ---------------- places ----------------
  const spawn = world.data.spawn;
  const zoneOr = (id: string, fx: number, fz: number) => {
    const z = findZone(world, id);
    return z ? { x: z.x, z: z.z, ok: true } : { x: fx, z: fz, ok: false };
  };
  const quad = zoneOr("case-quad", spawn.x, spawn.z);
  const fwdX = -Math.sin(spawn.yaw), fwdZ = -Math.cos(spawn.yaw);
  const rightX = Math.cos(spawn.yaw), rightZ = -Math.sin(spawn.yaw);
  const anchors = new Map<string, { x: number; z: number }>();
  const anchorOf = (id: string): { x: number; z: number } | null => {
    let a = anchors.get(id);
    if (a) return a;
    const s = SPOTS[id];
    if (s) {
      a = findOpen(world, s[0], s[1], 0.5, 14);
      anchors.set(id, a);
      return a;
    }
    const z = findZone(world, id);
    if (!z) return null;
    a = anchorNear(world, z.x, z.z, Math.max(60, z.r * 2));
    anchors.set(id, a);
    return a;
  };

  // Avatar extra (avatar.ts AvatarX): seat height for the sit pose. Optional, duck-typed.
  const sitAt = (n: Npc, h: number) => (n.avatar as Avatar & { setSitHeight?(h: number): void }).setSitHeight?.(h);
  const built: Built[] = [];
  const addBuilt = (b: Built) => {
    built.push(b);
    group.add(b.group);
    world.addColliders(b.colliders);
  };

  // Orientation leader right next to spawn.
  const npcs = yield* createNpcs(group, world, mkAvatar, winter);
  const olSpot = findOpen(world, spawn.x + fwdX * 5 + rightX * 1.5, spawn.z + fwdZ * 5 + rightZ * 1.5, 0.5, 12);
  const ol = npcs.addStation("ol", olSpot.x, olSpot.z, Math.atan2(-(spawn.x - olSpot.x), -(spawn.z - olSpot.z)), { name: "Priya", held: "book", seed: 77 });

  yield;
  // Spartie is at the club fair, on the open grass beside it.
  const sp = npcs.spartie;
  const spHome = findOpen(world, FAIR.x - 24, FAIR.z + 15, 0.6, 30);
  sp.homeX = sp.x = spHome.x;
  sp.homeZ = sp.z = spHome.z;
  sp.y = world.heightAt(sp.x, sp.z);
  sp.active = true;

  // Club fair on Freiberger Field (club-list.ts). The students there only come alive close by.
  const clubs: { npc: Npc; x: number; z: number; club: Club; pitched: boolean }[] = [];
  const booths = fairBooths();
  for (const b of booths) {
    const npc = npcs.addStation("club", b.staff.x, b.staff.z, b.yaw, { meta: b.club.id, seed: 300 + clubs.length, near: 8 });
    clubs.push({ npc, x: b.table.x, z: b.table.z, club: b.club, pitched: false });
    if (clubs.length % 4 === 0) yield;
  }
  const fair = yield* buildFair(world, booths, clubs.map((c) => c.npc.avatar), (seed) => mkAvatar(npcLook(seed, winter)));
  addBuilt(fair);
  const liveBooth = (i: number) => clubs[i].npc.visible;

  yield;
  // Frisbee pair on the quad + loose frisbees.
  let pairDisc: Proj | null = null;
  const fr = createThrowables(group, world);
  {
    // an open lawn on the quad: both ends need room to run
    const a = findOpen(world, quad.x + rightX * 14 - fwdX * 10, quad.z + rightZ * 14 - fwdZ * 10, 3.5, 45, true);
    let b = { x: a.x + rightX * 12, z: a.z + rightZ * 12 };
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const c = { x: a.x + Math.cos(ang) * 12, z: a.z + Math.sin(ang) * 12 };
      const s = world.surfaceAt(c.x, c.z);
      if ((s === "grass" || s === "snow") && !blocked(world, c.x, c.z, 2.5)) {
        b = c;
        break;
      }
    }
    const n1 = npcs.addStation("frisbee", a.x, a.z, Math.atan2(-(b.x - a.x), -(b.z - a.z)), { seed: 41 });
    const n2 = npcs.addStation("frisbee", b.x, b.z, Math.atan2(-(a.x - b.x), -(a.z - b.z)), { seed: 43 });
    npcs.pair(n1, n2);
    const disc = fr.addWorldFrisbee(a.x, a.z, "#ff5a1f");
    pairDisc = disc;
    if (disc) {
      fr.hold(disc);
      n1.disc = disc;
      n1.held = "frisbee";
      n1.avatar.setHeld("frisbee");
      n1.throwT = 2;
      n1.throwTo = n2.idx;
    }
    // a loose frisbee close to spawn so R is discovered early
    const loose = findOpen(world, spawn.x + rightX * 4 + fwdX * 2, spawn.z + rightZ * 4 + fwdZ * 2, 0.4, 12);
    fr.addWorldFrisbee(loose.x, loose.z, "#2ad0ff");
    const mq = findZone(world, "mather-quad");
    if (mq) {
      const p = findOpen(world, mq.x, mq.z, 0.4, 25, true);
      fr.addWorldFrisbee(p.x, p.z, "#f5e663");
    }
    const ksl = findZone(world, "ksl");
    if (ksl) {
      const p = findOpen(world, ksl.x + 25, ksl.z + 10, 0.4, 30, true);
      fr.addWorldFrisbee(p.x, p.z, "#ff4fa0");
    }
  }

  yield;
  // Chat pairs (quad, KSL, Tink).
  const addPair = (x: number, z: number, seed: number) => {
    const p = findOpen(world, x, z, 1.4, 20);
    const a = npcs.addStation("chat", p.x - 0.55, p.z, -Math.PI / 2, { anim: "talk", seed, held: seed % 3 ? "coffee" : "none" });
    const b = npcs.addStation("chat", p.x + 0.55, p.z, Math.PI / 2, { anim: "idle", seed: seed + 1, held: "phone" });
    npcs.pair(a, b);
  };
  addPair(spawn.x - rightX * 9 + fwdX * 4, spawn.z - rightZ * 9 + fwdZ * 4, 500);
  {
    if (findZone(world, "ksl")) addPair(-99, -347, 510); // beside the walk, not in the doorway
    const t = anchorOf("tink");
    if (t) addPair(t.x - 3, t.z + 4, 520);
  }

  yield;
  // Bench sitters near a few zones.
  const benches = world.data.props.filter((p) => p.kind === "bench");
  {
    const used = new Set<number>();
    for (const id of ["case-quad", "ksl", "wade-lagoon", "mather-quad"]) {
      const z = findZone(world, id);
      if (!z) continue;
      let bi = -1, bd = 60 * 60;
      for (let i = 0; i < benches.length; i++) {
        if (used.has(i)) continue;
        const d = (benches[i].x - z.x) ** 2 + (benches[i].z - z.z) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
      if (bi < 0) continue;
      used.add(bi);
      const bch = benches[bi];
      const n = npcs.addStation("sit", bch.x, bch.z, bch.yaw ?? 0, { anim: "sit", held: id === "ksl" ? "book" : "phone", seed: 600 + bi });
      const top = world.floorAt(bch.x, bch.z, n.y + 0.7, 0.05) - n.y;
      sitAt(n, top > 0.25 && top < 0.7 ? top : 0);
    }
  }

  yield;
  // KSL coffee cart + barista.
  let cart: { x: number; z: number; fx: number; fz: number } | null = null;
  {
    if (findZone(world, "ksl")) {
      // On the lawn right of the main doors, so the way in stays clear; the counter faces away from the library.
      const p = findOpen(world, -90.5, -358.5, 1.6, 6, true);
      const yaw = Math.atan2(-0.66, -0.75);
      addBuilt(buildCart(world, p.x, p.z, yaw));
      const fx = p.x - Math.sin(yaw) * 1.2, fz = p.z - Math.cos(yaw) * 1.2;
      cart = { x: p.x, z: p.z, fx, fz };
      npcs.addStation("barista", p.x + Math.sin(yaw) * 0.9, p.z + Math.cos(yaw) * 0.9, yaw, { name: "Jess", seed: 88 });
    }
  }

  yield;
  // Open mic stage near Thwing (fallback Tink, then the quad).
  let stage: (Built & { seats: { x: number; z: number; yaw: number }[]; mic: { x: number; z: number } }) | null = null;
  let performer: Npc | null = null;
  const audience: Npc[] = [];
  {
    const tz = findZone(world, "thwing") ?? findZone(world, "tink");
    const base = tz ? anchorNear(world, tz.x, tz.z, 80) : { x: quad.x + 30, z: quad.z };
    const p = findOpen(world, tz ? tz.x + (tz.x < -60 ? 30 : -30) : base.x, tz ? tz.z + 8 : base.z, 5.5, 60, true);
    // face the stage front (-z local) toward the anchor path / zone center
    const yaw = tz ? Math.atan2(-(base.x - p.x), -(base.z - p.z)) || 0 : 0;
    const st = buildStage(world, p.x, p.z, yaw);
    addBuilt(st);
    stage = st;
    performer = npcs.addStation("perform", st.mic.x, st.mic.z, yaw, { name: "Theo", anim: "dance", seed: 99 });
    performer.y = world.heightAt(p.x, p.z) + 0.45;
    for (const si of [1, 4]) {
      const s = st.seats[si];
      const a = npcs.addStation("audience", s.x, s.z, s.yaw, { anim: "sit", seed: 700 + si });
      sitAt(a, 0.45);
      audience.push(a);
    }
  }
  const seatTaken = (i: number) => {
    if (!stage) return true;
    const s = stage.seats[i];
    for (const a of audience) if (Math.hypot(a.x - s.x, a.z - s.z) < 0.3) return true;
    return false;
  };

  const benchTaken = (x: number, z: number) => {
    for (const n of npcs.list) if (n.role === "sit" && near(n.x, n.z, x, z, 0.8)) return true;
    return false;
  };

  yield;
  const sq = createSquirrels(group, world);
  yield;
  const wild = createWildlife(group, world);
  yield;
  const beacon = createBeacon();
  group.add(beacon.group);

  // ---------------- quests ----------------
  let deliverNpc: Npc | null = null;
  const sessionClubs = new Set<string>();
  const tour = createTour(world, store);
  let spotOf: Parameters<LifeExt["setSpots"]>[0] | null = null;
  // A tour stop the player asked to be shown: it takes the beam and the HUD line until they get there.
  let guide: { id: string; quest: Quest } | null = null;
  const resolve = (d: QuestDef, out: { x: number; z: number; y?: number }): boolean => {
    const P = player.state;
    switch (d.id) {
      case "welcome":
        out.x = ol.x;
        out.z = ol.z;
        return true;
      case "squirrel":
      case "d-feed": {
        const i = sq.nearest(P.x, P.z);
        if (i < 0) return false;
        out.x = sq.x[i];
        out.z = sq.z[i];
        return true;
      }
      case "coffee":
        if (!cart) return false;
        out.x = cart.fx;
        out.z = cart.fz;
        return true;
      case "spartie":
      case "d-spartie":
        out.x = sp.x;
        out.z = sp.z;
        return true;
      case "d-deliver":
        if (!deliverNpc || !deliverNpc.active) {
          deliverNpc = npcs.randomWalkerNear(P.x, P.z, 25, 110);
          if (deliverNpc) {
            deliverNpc.pinned = true;
            qr.setDeliverName(deliverNpc.name);
          }
        }
        if (!deliverNpc) return false;
        out.x = deliverNpc.x;
        out.z = deliverNpc.z;
        return true;
      case "d-catch": {
        // the frisbee pair on the quad
        for (const n of npcs.list)
          if (n.role === "frisbee") {
            out.x = n.homeX;
            out.z = n.homeZ;
            return true;
          }
        return false;
      }
      case "d-snow":
        return false; // anyone, anywhere
      case "d-watch":
        if (!stage) return false;
        out.x = stage.seats[0].x;
        out.z = stage.seats[0].z;
        return true;
      case "wheels":
      case "d-dash": {
        const r = spotOf?.(d.id === "wheels" ? "rack" : "dash", P.x, P.z);
        if (!r) return false;
        out.x = r.x;
        out.z = r.z;
        return true;
      }
      case "d-place": {
        const p = tour.nearest(P.x, P.z);
        if (!p) return false;
        out.x = p.x;
        out.z = p.z;
        return true;
      }
      case "fair":
      case "d-clubs": {
        // the closest booth you have not signed up at
        let best = Infinity;
        for (const c of clubs) {
          const d2 = (c.x - P.x) ** 2 + (c.z - P.z) ** 2;
          if (d2 >= best || sessionClubs.has(c.club.id)) continue;
          best = d2;
          out.x = c.x;
          out.z = c.z;
        }
        return best < Infinity;
      }
    }
    if (d.place) {
      // "go see it" quests end where the tour says the view is best
      const stop = d.reach && !d.timed ? TOUR.find((s) => s.zone === d.place) : undefined;
      const a = (stop && tour.point(stop.id)) || anchorOf(d.place);
      if (!a) return false;
      out.x = a.x;
      out.z = a.z;
      return true;
    }
    return false;
  };
  const onStart = (d: QuestDef) => {
    if (d.id === "d-clubs") sessionClubs.clear();
    if (d.id !== "d-deliver" && deliverNpc) {
      deliverNpc.pinned = false;
      deliverNpc = null;
    }
  };
  const qr = createQuestRunner(store, resolve, onStart, (d) => d.id === "d-place" && tour.left() === 0);

  // ---------------- state ----------------
  let myDisc: Proj | null = null;
  const seqBase = Math.floor(Math.random() * 1e6) * 100;
  let seqN = 0;
  let barkCd = 4;
  let lastHours = -1;
  let saveT = 0;
  let overrideT = 0; // clears a short player anim override (scoop, high five)
  let watching: { t: number; x: number; z: number; done: boolean } | null = null;
  let spartieCd = 0;
  let performCd = 0;
  let snowing = false;
  let guarding = false;
  let lastTalk: Npc | null = null;
  const prompt = { key: "E", label: "" };
  let promptOn = false;
  let act: Act = "none";
  let hand: Hand = "none";
  let actNpc: Npc | null = null;
  let actSquirrel = -1;
  let actProj: Proj | null = null;
  let actPlace = "";
  let actSeat = -1;
  let device: keyof typeof KEYS = "keyboard";
  let actHook: (() => { act: "coffee" | "use"; place?: string } | "none" | null) | null = null;

  const add = (e: GameEvent) => ev.push(e);
  const sayNpc = (n: Npc, text: string, secs = 4.5) => {
    npcs.say(n, text, secs);
    add({ t: "say", who: n.name, text, x: n.x, y: n.y + n.avatar.height + 0.3, z: n.z });
  };
  const xp = (n: number) => store.addXp(n, ev);

  // Contextual line for an NPC.
  const lineFor = (n: Npc, hours: number): string => {
    const r = Math.random();
    if (snowing && r < 0.3) return D.fresh(D.SNOW);
    if ((hours >= 21 || hours < 5) && r < 0.3) return D.fresh(D.NIGHT);
    if (hours >= 6 && hours < 10 && r < 0.15) return D.fresh(D.MORNING);
    const zone = world.zoneAt(n.x, n.z);
    if (zone && D.ZONE_LINES[zone.id] && r < 0.5) return D.fresh(D.ZONE_LINES[zone.id]);
    const ml = D.MAJORS[n.major];
    if (ml && r < 0.72) {
      n.lineSeed++;
      return ml[n.lineSeed % ml.length];
    }
    return D.fresh(D.GENERAL);
  };

  const near = (x: number, z: number, px: number, pz: number, r: number) => (x - px) * (x - px) + (z - pz) * (z - pz) < r * r;

  // What E could do from here. Each is offered with a place; interact.ts weighs them against doors and rides by what
  // the player faces. Objects are reused, nothing is allocated per frame.
  const offPool: LifeOffer[] = [];
  const offList: LifeOffer[] = [];
  const offer = (a: Act, label: string, x: number, z: number, bias: number): LifeOffer => {
    const o = (offPool[offList.length] ??= { act: "none", label: "", x: 0, z: 0, bias: 1, npc: null, squirrel: -1, proj: null, place: "", seat: -1 });
    o.act = a;
    o.label = label;
    o.x = x;
    o.z = z;
    o.bias = bias;
    o.npc = null;
    o.squirrel = -1;
    o.proj = null;
    o.place = "";
    o.seat = -1;
    offList.push(o);
    return o;
  };
  const placeLabel = (p: string) => (p === "leutner" ? "Eat lunch" : p === "cma" || p === "thinker" ? "Take photo" : p === "sears" ? "Look around" : "Use");
  const gather = (held: string): readonly LifeOffer[] => {
    offList.length = 0;
    const P = player.state;
    const px = P.x, pz = P.z;
    if (P.anim === "sit") offer("stand", "Stand up", px, pz, 0.1);
    const hk = actHook?.();
    if (hk) {
      // indoors: only what this room's counter does
      if (hk !== "none") offer(hk.act, hk.act === "coffee" ? "Order coffee" : placeLabel(hk.place ?? ""), px, pz, 1).place = hk.place ?? "";
      return offList;
    }
    if (P.anim === "sit") return offList;
    const q = qr.def();
    const throwing = held === "frisbee" || held === "snowball";
    if (q?.id === "welcome" && near(ol.x, ol.z, px, pz, 3)) offer("ol", `Talk to ${ol.name}`, ol.x, ol.z, 0.5).npc = ol;
    if (q?.action === "deliver" && deliverNpc && near(deliverNpc.x, deliverNpc.z, px, pz, 2.6)) offer("deliver", "Return ID", deliverNpc.x, deliverNpc.z, 0.5).npc = deliverNpc;
    if (cart && near(cart.fx, cart.fz, px, pz, 2.6)) offer("coffee", "Order coffee", cart.fx, cart.fz, 0.7);
    if (q?.action === "use" && q.place) {
      const a = anchorOf(q.place);
      if (a && near(a.x, a.z, px, pz, 5)) offer("use", placeLabel(q.place), px, pz, 1.2).place = q.place;
    }
    // squirrels run off in a second or two, so they win ties while a feeding goal is on
    const si = throwing ? -1 : sq.nearestFeedable(px, pz, 2.3);
    if (si >= 0) offer("feed", "Feed squirrel", sq.x[si], sq.z[si], q?.action === "feed" ? 0.4 : 1).squirrel = si;
    if (throwing) return offList; // hands full: E stays out of a snowball fight
    for (const p of fr.list) {
      if (!p.active || p.held || p.kind !== "frisbee") continue;
      if (p.flying && p.age > 0.3 && near(p.x, p.z, px, pz, 2.8) && p.y - P.y < 3) offer("catch", "Catch", p.x, p.z, 0.3).proj = p;
      else if (!p.flying && near(p.x, p.z, px, pz, 2.2)) offer("grab", "Pick up frisbee", p.x, p.z, 0.9).proj = p;
    }
    if (near(sp.x, sp.z, px, pz, 2.8)) offer("spartie", "High five Spartie", sp.x, sp.z, 0.7).npc = sp;
    if (stage) {
      if (near(stage.mic.x, stage.mic.z, px, pz, 1.4) && P.y > world.heightAt(px, pz) + 0.3) offer("perform", "Perform", stage.mic.x, stage.mic.z, 0.5);
      for (let i = 0; i < stage.seats.length; i++) {
        const s = stage.seats[i];
        if (!watching && near(s.x, s.z, px, pz, 1.3) && !seatTaken(i)) offer("watch", "Watch open mic", s.x, s.z, 1.2).seat = i;
      }
    }
    for (const c of clubs) if (near(c.x, c.z, px, pz, 2.4)) offer("club", "Sign up", c.x, c.z, 0.9).npc = c.npc;
    for (const n of npcs.list) {
      if (!n.visible || n.role === "spartie" || n.role === "club" || !near(n.x, n.z, px, pz, 2.6)) continue;
      offer("talk", `Talk to ${n.name}`, n.x, n.z, 1).npc = n;
    }
    for (let i = 0; i < benches.length; i++) {
      const s = benches[i];
      if (near(s.x, s.z, px, pz, 1.5) && !benchTaken(s.x, s.z)) offer("sit", "Sit down", s.x, s.z, 1.5).seat = i;
    }
    return offList;
  };
  const take = (o: LifeOffer | null) => {
    act = o ? o.act : "none";
    actNpc = o ? o.npc : null;
    actSquirrel = o ? o.squirrel : -1;
    actProj = o ? o.proj : null;
    actPlace = o ? o.place : "";
    actSeat = o ? o.seat : -1;
    if (o) prompt.label = o.label;
  };

  const setPrompt = () => {
    const k = KEYS[device];
    const held = player.state.held;
    hand = "none";
    if (!actHook?.()) {
      if (held === "frisbee" || held === "snowball") hand = "throw";
      else if (snowing || world.surfaceAt(player.state.x, player.state.z) === "snow") hand = "snow";
    }
    promptOn = true;
    if (act !== "none") prompt.key = k.E;
    else if (hand === "throw") (prompt.key = k.F), (prompt.label = held === "frisbee" ? "Throw frisbee" : "Throw snowball");
    else if (hand === "snow") (prompt.key = k.R), (prompt.label = "Make snowball");
    else promptOn = false;
  };

  const clearOverrideLater = (s: number) => {
    overrideT = s;
  };

  // ---------------- throws ----------------
  const throwHeld = (P: typeof player.state) => {
    const kind = P.held === "frisbee" ? "frisbee" : "snowball";
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    const ox = P.x + fx * 0.45, oy = P.y + 1.35, oz = P.z + fz * 0.45;
    // aim assist: nearest NPC or player inside a 30 deg cone
    let tx = 0, ty = 0, tz = 0, best = kind === "frisbee" ? 30 : 34, found = false;
    const consider = (x: number, y: number, z: number) => {
      const dx = x - P.x, dz = z - P.z;
      const d = Math.hypot(dx, dz);
      if (d < 2 || d > best) return;
      if ((dx * fx + dz * fz) / d < 0.86) return;
      best = d;
      tx = x;
      ty = y;
      tz = z;
      found = true;
    };
    for (const n of npcs.list) if (n.visible) consider(n.x, n.y + 1.2, n.z);
    for (const r of remotes.values()) consider(r.x, r.y + 1.2, r.z);
    let vx: number, vy: number, vz: number;
    if (kind === "frisbee") {
      if (found) {
        const v = aimFrisbee(ox, oy, oz, tx, ty, tz, Math.min(15, Math.max(8, 6 + best * 0.45)));
        vx = v[0]; vy = v[1]; vz = v[2];
      } else {
        vx = fx * 13; vy = 1.6; vz = fz * 13;
      }
    } else if (found) {
      const v = aimBallistic(ox, oy, oz, tx, ty, tz, 19);
      vx = v[0]; vy = v[1]; vz = v[2];
    } else {
      vx = fx * 19; vy = 3.2; vz = fz * 19;
    }
    const seq = seqBase + ++seqN;
    const p = fr.launch(kind, kind === "frisbee" ? myDisc : null, ox, oy, oz, vx, vy, vz, "me", seq, -1);
    myDisc = null;
    player.setHeld("none");
    add({ t: "whoosh", x: ox, y: oy, z: oz });
    if (p) outA.push({ t: "throw", kind, x: round2(ox), y: round2(oy), z: round2(oz), vx: round2(vx), vy: round2(vy), vz: round2(vz), seq });
    store.stat(kind === "frisbee" ? "frisbeeThrows" : "snowballThrows", 1);
  };

  const npcThrow = (n: Npc, P: typeof player.state) => {
    const p = n.disc!;
    let tx: number, ty: number, tz: number;
    const partner = n.partner >= 0 ? npcs.list[n.partner] : null;
    const toPlayer = n.throwTo === -1 && near(P.x, P.z, n.x, n.z, 30);
    if (toPlayer) {
      tx = P.x; ty = P.y + 1.2; tz = P.z;
    } else if (partner && partner.active) {
      tx = partner.homeX || partner.x; ty = partner.y + 1.2; tz = partner.homeZ || partner.z;
    } else {
      // nobody to throw to: set it down
      n.disc = null;
      n.held = n.baseHeld;
      n.avatar.setHeld(n.held);
      fr.launch("frisbee", p, n.x, n.y + 0.6, n.z, 0, 0, 0, "npc", 0, n.idx);
      return;
    }
    npcs.faceTo(n, tx, tz);
    const fx = -Math.sin(n.yaw), fz = -Math.cos(n.yaw);
    const ox = n.x + fx * 0.4, oy = n.y + 1.3, oz = n.z + fz * 0.4;
    const d = Math.hypot(tx - ox, tz - oz);
    const v = aimFrisbee(ox, oy, oz, tx, ty, tz, Math.min(14, Math.max(7, 6 + d * 0.45)));
    fr.launch("frisbee", p, ox, oy, oz, v[0], v[1], v[2], "npc", 0, n.idx);
    n.disc = null;
    n.held = n.baseHeld;
    n.avatar.setHeld(n.held);
    n.anim = "throw";
    n.emoteT = 0.45;
    if (toPlayer) sayNpc(n, "Heads up!", 2);
    add({ t: "whoosh", x: ox, y: oy, z: oz });
  };

  const npcCatch = (n: Npc, p: Proj, P: typeof player.state) => {
    fr.hold(p);
    n.disc = p;
    n.held = "frisbee";
    n.avatar.setHeld("frisbee");
    n.chaseT = 0;
    n.throwT = 1.1 + Math.random() * 1.2;
    const fromPlayer = p.owner === "me" || (p.owner !== "npc" && p.owner !== "");
    // throw back to the player if they threw it (or are close and the NPC is not in a pair)
    n.throwTo = fromPlayer || (n.partner < 0 && near(P.x, P.z, n.x, n.z, 25)) ? -1 : n.partner;
    if (n.role === "frisbee" && p.thrower >= 0 && p.thrower !== n.partner && !fromPlayer) n.throwTo = n.partner;
    if (fromPlayer) sayNpc(n, D.pick(D.FRISBEE_CATCH), 2.5);
    add({ t: "catch", x: n.x, z: n.z });
  };

  const playerCatch = (p: Proj) => {
    const owner = p.owner;
    const thrower = p.thrower >= 0 ? npcs.list[p.thrower] : null;
    fr.hold(p);
    if (myDisc && myDisc !== p) fr.remove(myDisc);
    myDisc = p;
    player.setHeld("frisbee");
    add({ t: "catch", x: player.state.x, z: player.state.z });
    const self = owner === "me" && p.age < 3;
    if (!self) {
      store.stat("frisbeeCatches", 1);
      xp(15);
      qr.notify("catch", null, ev);
      if (thrower && thrower.throwTo !== -1 && thrower.role === "frisbee") sayNpc(thrower, D.pick(D.FRISBEE_LOST), 3);
    }
    if (owner !== "me" && owner !== "npc" && owner !== "") outA.push({ t: "catch", seq: p.seq, owner });
  };

  const grabDisc = (p: Proj) => {
    fr.hold(p);
    if (myDisc && myDisc !== p) fr.remove(myDisc);
    myDisc = p;
    player.setHeld("frisbee");
    add({ t: "catch", x: player.state.x, z: player.state.z });
  };

  const snowHitNpc = (n: Npc, p: Proj) => {
    n.stunT = 0.7;
    sayNpc(n, D.pick(D.SNOW_HIT), 2.5);
    fr.splash(p.x, p.y, p.z, 14);
    add({ t: "hit", x: p.x, y: p.y, z: p.z, me: false });
    if (p.owner === "me") {
      store.stat("snowballHits", 1);
      xp(10);
      qr.notify("snowhit", null, ev);
    }
  };

  // ---------------- update ----------------
  const self: LifeExt = {
    group,
    update(dt, ctx: LifeContext) {
      ev.length = 0;
      dt = Math.min(dt, 1 / 20);
      const P = ctx.player;
      const I = ctx.input;
      remotes = ctx.remotes;
      device = I.device;
      snowing = ctx.weather === "snow";
      guarding = I.guard;
      const px = P.x, pz = P.z;

      // hourly chapel bells (daytime)
      const hr = Math.floor(ctx.hours);
      if (lastHours >= 0 && hr !== lastHours && hr >= 8 && hr <= 20) add({ t: "bell" });
      lastHours = hr;

      // my held frisbee got cleared by someone else (e.g. player.setHeld from the game): let it go
      if (myDisc && P.held !== "frisbee") {
        fr.remove(myDisc);
        myDisc = null;
      }
      if (overrideT > 0) {
        overrideT -= dt;
        if (overrideT <= 0) player.setAnimOverride(null);
      }
      spartieCd -= dt;
      performCd -= dt;

      npcs.update(dt, px, pz, P.yaw, ctx.hours);
      fair.update(px, pz, liveBooth);
      sq.update(dt, px, pz, P.speed, true);
      if (wild.update(dt, px, pz, P.speed, ctx.hours, snowing) > 0) add({ t: "flutter", x: px, z: pz });
      fr.update(dt, px, pz);

      // ---- projectiles vs people ----
      for (const p of fr.list) {
        if (!p.active || !p.flying) continue;
        const isSnow = p.kind === "snowball";
        // me
        if (p.owner !== "me" || (!isSnow && p.age > 1.2)) {
          const dy = p.y - (P.y + 1.1);
          const dh = Math.hypot(p.x - px, p.z - pz);
          if (isSnow && dh < 0.5 && Math.abs(dy) < 0.75 && !p.hitDone) {
            p.hitDone = true;
            fr.splash(p.x, p.y, p.z, 16);
            const blocked = I.guard;
            if (!blocked) player.knock(p.x - p.vx * 0.2, p.z - p.vz * 0.2, 0.45);
            const by = p.owner !== "npc" ? remotes.get(p.owner)?.name : undefined;
            add({ t: "hit", x: p.x, y: p.y, z: p.z, me: true, by });
            add({ t: "shake", amount: blocked ? 0.1 : 0.35 });
            fr.remove(p);
            continue;
          }
          if (!isSnow && P.held === "none" && dh < 1.25 && dy > -1.1 && dy < 1.0) {
            playerCatch(p);
            continue;
          }
        }
        // NPCs
        for (const n of npcs.list) {
          if (!n.visible || n.disc) continue;
          if (p.thrower === n.idx && p.age < 1) continue;
          const dh = Math.hypot(p.x - n.x, p.z - n.z);
          if (isSnow) {
            if (!p.hitDone && dh < 0.5 && p.y > n.y + 0.2 && p.y < n.y + 1.9) {
              p.hitDone = true;
              snowHitNpc(n, p);
              fr.remove(p);
              break;
            }
            continue;
          }
          // frisbee: pair players chase, Spartie always catches, others sometimes
          if (n.role === "frisbee" && n.stunT <= 0 && dh < 10 && p.vy < 2 && n.talkT <= 0) {
            n.chaseT = 0.3;
            n.cx = p.x + p.vx * 0.25;
            n.cz = p.z + p.vz * 0.25;
          }
          const h = p.y - n.y;
          if (dh < 1.25 && h > 0.3 && h < 2.3) {
            const roll = ((p.seq + p.id * 7 + n.idx * 13) % 100) / 100;
            const chance = n.role === "frisbee" || n.role === "spartie" ? 1 : n.role === "walk" || n.role === "chat" ? 0.45 : 0.2;
            if (roll < chance && p.age > 0.4) {
              npcCatch(n, p, P);
              break;
            }
          }
        }
        if (!p.active || !p.flying) continue;
        // remote players: show my snowball splashing on them (their client applies the knock)
        if (isSnow && !p.hitDone)
          for (const [id, r] of remotes) {
            if (id === p.owner) continue;
            if (Math.hypot(p.x - r.x, p.z - r.z) < 0.5 && p.y > r.y + 0.2 && p.y < r.y + 1.9) {
              p.hitDone = true;
              fr.splash(p.x, p.y, p.z, 16);
              add({ t: "hit", x: p.x, y: p.y, z: p.z, me: false });
              if (p.owner === "me") {
                store.stat("snowballHits", 1);
                xp(10);
                qr.notify("snowhit", null, ev);
              }
              fr.remove(p);
              break;
            }
          }
        if (isSnow && !p.active) sq.scare(p.x, p.z, 4);
        if (!p.active) wild.scare(p.x, p.z, 4);
      }
      // frisbee pair: pick up landed frisbees nearby
      for (const n of npcs.list) {
        if (n.role !== "frisbee" || !n.visible || n.disc) continue;
        for (const p of fr.list) {
          if (!p.active || p.flying || p.held || p.kind !== "frisbee" || p === myDisc) continue;
          // leave loose frisbees resting at their spot for the player; fetch only thrown ones
          if (p !== pairDisc && p.world && near(p.x, p.z, p.homeX, p.homeZ, 0.8)) continue;
          if (!near(p.x, p.z, n.homeX, n.homeZ, 10)) continue;
          if (near(p.x, p.z, n.x, n.z, 0.9)) {
            npcCatch(n, p, P);
            n.throwTo = n.partner;
          } else if (n.chaseT <= 0 && (!near(p.x, p.z, px, pz, 3) || n.chaseT > 0)) {
            // closest of the pair goes to fetch
            const partner = n.partner >= 0 ? npcs.list[n.partner] : null;
            if (!partner || Math.hypot(p.x - n.x, p.z - n.z) <= Math.hypot(p.x - partner.x, p.z - partner.z)) {
              n.chaseT = 0.3;
              n.cx = p.x;
              n.cz = p.z;
            }
          }
          break;
        }
      }
      // NPC throws
      for (const n of npcs.list) if (n.disc && n.throwT <= 0 && n.visible) npcThrow(n, P);

      // ---- input ----
      if (I.interact) {
        switch (act) {
          case "ol": {
            const step = store.isDone("welcome") ? -1 : 0;
            if (step === 0) {
              sayNpc(ol, D.OL_LINES[0] + " " + D.OL_LINES[2], 5);
              ol.talkT = 4;
              add({ t: "toast", text: "Got a bag of peanuts", icon: "🥜" });
              qr.notify("ol", null, ev);
            }
            break;
          }
          case "deliver":
            if (actNpc) {
              actNpc.talkT = 3.5;
              actNpc.emoteT = 1.2;
              sayNpc(actNpc, "My ID! You're a lifesaver. KSL was going to lock me out!", 4);
              actNpc.pinned = false;
              deliverNpc = null;
              store.stat("idsReturned", 1);
              qr.notify("deliver", null, ev);
            }
            break;
          case "coffee": {
            player.setHeld("coffee");
            if (myDisc) myDisc = null;
            add({ t: "coffee" });
            store.stat("coffees", 1);
            const barista = npcs.list.find((n) => n.role === "barista");
            const names = ["Kayce", "Kase", "Cayse", "Spartan"];
            if (barista) sayNpc(barista, D.pick([`One latte for... '${D.pick(names)}'? Close enough.`, "Here you go. Survive that midterm!", "Extra shot? You look like you need it.", "KSL coffee: the real fuel of Case."]), 3.5);
            qr.notify("coffee", null, ev);
            break;
          }
          case "use": {
            const msg: Record<string, string> = {
              leutner: "Leutner stir fry. Elite. Fribley who?",
              sears: "think[box]: you 3D printed a tiny Spartie!",
              cma: "Photo taken! And the museum is free.",
              thinker: "Photo taken. Mind the missing feet!",
            };
            add({ t: "toast", text: msg[actPlace] ?? "Done!", icon: actPlace === "cma" || actPlace === "thinker" ? "📸" : actPlace === "leutner" ? "🍜" : "🛠️" });
            if (actPlace === "cma") store.stat("photos", 1);
            qr.notify("use", actPlace, ev);
            break;
          }
          case "feed":
            if (actSquirrel >= 0) {
              sq.feed(actSquirrel, px, pz);
              add({ t: "squirrel", x: sq.x[actSquirrel], z: sq.z[actSquirrel] });
              store.stat("squirrelsFed", 1);
              xp(10);
              if (store.stat("squirrelsFed") === 1) add({ t: "toast", text: "The squirrel accepts your offering", icon: "🐿️" });
              qr.notify("feed", null, ev);
            }
            break;
          case "grab":
            if (actProj) grabDisc(actProj);
            break;
          case "catch":
            if (actProj) playerCatch(actProj);
            break;
          case "sit": {
            const s = benches[actSeat];
            if (!s) break;
            // stand at the front edge of the seat, back to the bench: the sit pose finds the seat behind you
            const yaw = s.yaw ?? 0;
            player.teleport(s.x - Math.sin(yaw) * BENCH_FWD, s.z - Math.cos(yaw) * BENCH_FWD, yaw);
            player.setAnimOverride("sit");
            break;
          }
          case "stand":
            player.setAnimOverride(null);
            break;
          case "spartie":
            sp.talkT = 1.6;
            sp.emoteT = 1.6;
            sp.anim = "cheer";
            player.setAnimOverride("cheer");
            clearOverrideLater(1.2);
            sayNpc(sp, D.pick(D.SPARTIE_LINES), 3);
            if (spartieCd <= 0) {
              spartieCd = 30;
              store.stat("highFives", 1);
              xp(20);
              add({ t: "toast", text: "High five from Spartie!", icon: "✋" });
            }
            qr.notify("highfive", null, ev);
            break;
          case "perform":
            player.setAnimOverride("dance");
            clearOverrideLater(4);
            for (const a of audience) {
              a.anim = "cheer";
              a.emoteT = 3;
            }
            if (performer) sayNpc(performer, "Give it up for our next performer!", 3);
            if (performCd <= 0) {
              performCd = 60;
              xp(15);
              store.stat("performances", 1);
            }
            break;
          case "watch":
            if (stage && actSeat >= 0) {
              const s = stage.seats[actSeat];
              player.teleport(s.x, s.z, s.yaw);
              player.setAnimOverride("sit");
              watching = { t: 0, x: s.x, z: s.z, done: false };
            }
            break;
          case "club":
            if (actNpc) {
              const c = clubs.find((cc) => cc.npc === actNpc)!;
              actNpc.talkT = 3;
              const first = !store.isDone("club:" + c.club.id);
              c.pitched = true;
              sayNpc(actNpc, first ? c.club.join : "You're already on our list. See you Thursday!", 4);
              if (first) {
                store.markDone("club:" + c.club.id);
                store.stat("clubsJoined", 1);
                xp(15);
              }
              if (!sessionClubs.has(c.club.id)) {
                sessionClubs.add(c.club.id);
                qr.notify("club", null, ev);
              }
            }
            break;
          case "talk":
            if (actNpc) {
              const n = actNpc;
              n.talkT = 4.5;
              n.pause = Math.max(n.pause, 4.5);
              const line = n.role === "perform" ? D.pick(D.OPEN_MIC) : n.role === "ol" ? "Follow the gold beam to your next goal!" : lineFor(n, ctx.hours);
              sayNpc(n, line);
              if (!n.met) {
                n.met = true;
                if (store.stat("npcsMet", 1) <= 25) xp(5);
              }
              lastTalk = n;
            }
            break;
        }
      }
      if (I.grab) {
        if (act === "catch" && actProj) playerCatch(actProj);
        else if (act === "grab" && actProj) grabDisc(actProj);
        else if (P.held === "frisbee" && myDisc) {
          // drop it at my feet
          fr.launch("frisbee", myDisc, px - Math.sin(P.yaw) * 0.6, P.y + 0.5, pz - Math.cos(P.yaw) * 0.6, 0, 0, 0, "me", 0, -1);
          myDisc = null;
          player.setHeld("none");
        } else if (P.held === "snowball") {
          player.setHeld("none");
        } else if (hand === "snow" || ((snowing || world.surfaceAt(px, pz) === "snow") && P.held !== "frisbee")) {
          player.setHeld("snowball");
          player.setAnimOverride("crouch");
          clearOverrideLater(0.35);
          store.stat("snowballsMade", 1);
        }
      }
      if (I.primary) {
        if (P.held === "frisbee" || P.held === "snowball") throwHeld(P);
        else if (P.held === "none") {
          // jab: remote player first, then an NPC in front
          const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
          let hitId = "", hd = 1.9;
          for (const [id, r] of remotes) {
            const dx = r.x - px, dz = r.z - pz;
            const d = Math.hypot(dx, dz);
            if (d < hd && (dx * fx + dz * fz) / (d || 1) > 0.3 && Math.abs(r.y - P.y) < 1.2) {
              hd = d;
              hitId = id;
            }
          }
          if (hitId) {
            const r = remotes.get(hitId)!;
            outA.push({ t: "jab", target: hitId, x: round2(px), z: round2(pz) });
            add({ t: "hit", x: r.x, y: r.y + 1.3, z: r.z, me: false });
            store.stat("jabs", 1);
          } else {
            for (const n of npcs.list) {
              if (!n.visible || n.role === "spartie") continue;
              const dx = n.x - px, dz = n.z - pz;
              const d = Math.hypot(dx, dz);
              if (d < 1.7 && (dx * fx + dz * fz) / (d || 1) > 0.3) {
                n.stunT = 0.6;
                sayNpc(n, D.pick(D.OUCH), 2.5);
                add({ t: "hit", x: n.x, y: n.y + 1.3, z: n.z, me: false });
                break;
              }
            }
          }
        }
      }

      // ---- open mic watching ----
      if (watching) {
        const moved = Math.hypot(P.x - watching.x, P.z - watching.z) > 0.6 || (P.anim !== "sit" && watching.t > 0.5);
        watching.t += dt;
        if (moved) watching = null;
        else if (!watching.done && watching.t > 10) {
          watching.done = true;
          xp(15);
          store.stat("openMicWatched", 1);
          add({ t: "toast", text: "Great set! The crowd loved it.", icon: "🎤" });
          qr.notify("watch", null, ev);
        }
      }

      // ---- ambient chatter ----
      barkCd -= dt;
      for (const n of npcs.list) {
        if (!n.visible) continue;
        const dp = Math.hypot(n.x - px, n.z - pz);
        if (n.role === "chat" && dp < 20 && n.chatT > 7 && !n.bubble) {
          const partner = n.partner >= 0 ? npcs.list[n.partner] : null;
          if (!partner?.bubble) {
            sayNpc(n, lineFor(n, ctx.hours), 4);
            n.chatT = -Math.random() * 4;
          }
        } else if (n.role === "perform" && dp < 28 && n.chatT > 6) {
          sayNpc(n, D.OPEN_MIC[Math.floor(Math.random() * D.OPEN_MIC.length)], 4.5);
          n.chatT = 0;
        } else if (n.role === "club" && dp < 5) {
          const c = clubs.find((cc) => cc.npc === n);
          if (c && !c.pitched) {
            c.pitched = true;
            sayNpc(n, c.club.hi, 3.5);
          }
        }
      }
      if (barkCd <= 0) {
        barkCd = 2;
        for (const n of npcs.list) {
          if (!n.visible || n.bubble || n.talkT > 0 || n === lastTalk || n.role === "spartie" || n.role === "perform") continue;
          if (Math.hypot(n.x - px, n.z - pz) < 6.5 && Math.random() < 0.5) {
            sayNpc(n, n.role === "walk" && P.speed > 4 && Math.random() < 0.4 ? D.pick(D.EXCUSE) : lineFor(n, ctx.hours), 4);
            barkCd = 7 + Math.random() * 6;
            break;
          }
        }
      }

      // ---- quests + beacon ----
      qr.update(dt, px, pz, snowing, ev);
      if (qr.def()?.action === "ride" && (player as { riding?: boolean }).riding) qr.notify("ride", null, ev);
      if (tour.update(dt, px, pz, ev)) qr.notify("discover", null, ev);
      const gt = guide?.quest.target;
      if (gt && Math.hypot(gt.x - px, gt.z - pz) < 9) guide = null;
      const q = guide?.quest ?? qr.current();
      if (q?.target) {
        const ty = world.heightAt(q.target.x, q.target.z);
        beacon.set(q.target.x, ty, q.target.z, true);
        beacon.update(dt, Math.hypot(q.target.x - px, q.target.z - pz));
      } else beacon.set(0, 0, 0, false);

      setPrompt();

      saveT += dt;
      if (saveT > 2) {
        saveT = 0;
        store.save();
      }
      return ev;
    },
    offers: gather,
    take,
    prompt: () => (promptOn ? prompt : null),
    quest: (): Quest | null => guide?.quest ?? qr.current(),
    progress: (): Progress => store.snapshot(),
    onNet(from, e) {
      const out: GameEvent[] = [];
      if (e.t === "throw") {
        const vals = [e.x, e.y, e.z, e.vx, e.vy, e.vz];
        if (!vals.every(Number.isFinite)) return out;
        if (Math.hypot(e.vx, e.vy, e.vz) > 40 || (e.kind !== "frisbee" && e.kind !== "snowball")) return out;
        const r = remotes.get(from);
        if (r && Math.hypot(r.x - e.x, r.z - e.z) > 8) return out; // must start near the thrower
        fr.launch(e.kind, null, e.x, e.y, e.z, e.vx, e.vy, e.vz, from, e.seq | 0, -1);
        out.push({ t: "whoosh", x: e.x, y: e.y, z: e.z });
      } else if (e.t === "catch") {
        for (const p of fr.list) {
          if (!p.active || !p.flying || p.seq !== e.seq) continue;
          if (p.owner === "me") {
            const name = remotes.get(from)?.name ?? "Someone";
            out.push({ t: "toast", text: `${name} caught your frisbee!`, icon: "🥏" });
            fr.remove(p);
          } else if (p.owner === e.owner) fr.remove(p);
        }
      } else if (e.t === "jab") {
        const P = player.state;
        const r = remotes.get(from);
        const forMe = selfId ? e.target === selfId : true;
        if (!forMe || !Number.isFinite(e.x) || !Number.isFinite(e.z)) return out;
        // validate reach against where I see the attacker
        const ax = r ? r.x : e.x, az = r ? r.z : e.z;
        if (Math.hypot(ax - P.x, az - P.z) > 3) return out;
        const guard = guarding || player.state.anim === "guard";
        player.knock(e.x, e.z, guard ? 0.15 : 1);
        out.push({ t: "hit", x: P.x, y: P.y + 1.3, z: P.z, me: true, by: r?.name });
        out.push({ t: "shake", amount: guard ? 0.15 : 0.5 });
      }
      return out;
    },
    drainOutgoing() {
      const o = outA;
      outA = outB;
      outA.length = 0;
      outB = o;
      return o;
    },
    people: () => npcs.list,
    npcTags(maxD = 40) {
      return npcs.tags(player.state.x, player.state.z, maxD);
    },
    setSelfId(id) {
      selfId = id;
    },
    splash: (x, y, z, n) => fr.splash(x, y, z, n),
    setActHook(fn) {
      actHook = fn;
    },
    spots() {
      const o: Record<string, { x: number; z: number }> = { ol: { x: ol.x, z: ol.z }, spartie: { x: sp.x, z: sp.z }, clubs: { x: FAIR.x, z: FAIR.z } };
      if (cart) o.cart = { x: cart.fx, z: cart.fz };
      if (stage) o.stage = { x: stage.seats[5].x, z: stage.seats[5].z };
      const f = npcs.list.find((n) => n.role === "frisbee");
      if (f) o.frisbee = { x: f.homeX, z: f.homeZ };
      for (const pr of fr.list) if (pr.kind === "frisbee" && pr.world && !pr.held && !pr.flying) { o.loose = { x: pr.x, z: pr.z }; break; }
      return o;
    },
    note(a) {
      const o: GameEvent[] = [];
      qr.notify(a, null, o);
      return o;
    },
    tourPoint: (id) => tour.point(id),
    guideTo(id) {
      const p = id ? tour.point(id) : null;
      guide = p ? { id: id!, quest: { id: "guide", title: p.name, detail: "", target: { x: p.x, z: p.z }, xp: 0 } } : null;
    },
    setSpots(fn) {
      spotOf = fn;
    },
    resetProgress() {
      store.reset();
      store.save();
    },
    award(n, stat) {
      const o: GameEvent[] = [];
      if (stat) store.stat(stat, 1);
      if (n > 0) store.addXp(n, o);
      store.save();
      return o;
    },
    dispose() {
      store.save();
      npcs.dispose();
      sq.dispose();
      wild.dispose();
      fr.dispose();
      beacon.dispose();
      for (const b of built) b.dispose();
      scene.remove(group);
    },
  };
  return self;
}

function round2(v: number) {
  return Math.round(v * 100) / 100;
}
