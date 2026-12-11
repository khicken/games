// Tag between real players. T near someone (within 6 m, roughly facing them) challenges them; they get
// Accept / Not now. On accept a 60 s round starts with the inviter as "it" (frozen 3 s so the other
// can run). Others nearby join with T. "It" wears a red ring; touching within 1.2 m passes it on, and
// the newly tagged player is frozen 2 s so there are no instant tag-backs. Whoever is it at the end loses.
//
// Everything is NetEvents (broadcast; receivers filter by rid / target). The round owner is ids[0]: it
// adds joiners, rebroadcasts tagState every 2 s (the source of truth for players / it / time) and sends
// tagEnd at time-up. Every member applies leaves the same way, so ownership passes on cleanly.

import { softBeam } from "./render-env";
import * as THREE from "three";
import type { GameEvent, InputState, NetEvent, RemotePlayer } from "./contracts";
import { TAG_MAX } from "./net-wire";
import type { PlayerX } from "./player";

const INVITE_R = 6;
const JOIN_R = 10;
const TOUCH_R = 1.2;
const ROUND_S = 60;
const INVITE_S = 12;
const START_FREEZE = 3;
const TAGBACK_FREEZE = 2;
const STATE_EVERY = 2;
const OVER_S = 7;
const LEAVE_HOLD = 1;

type Out = (ev: NetEvent) => void;

interface Round {
  rid: string;
  ids: string[];
  it: string;
  n: number;
  left: number;
  frozen: number; // seconds before "it" (if me) may tag
}

export interface TagHud {
  phase: "invite-out" | "invite-in" | "play" | "over";
  other: string;
  it: string;
  itMe: boolean;
  left: number;
  frozen: number;
  players: { name: string; it: boolean; me: boolean }[];
  result: string | null;
  won: boolean | null;
}

export interface Tag {
  readonly group: THREE.Group;
  readonly playing: boolean;
  /** Seconds of the leave-hold (0..1) while H is held during a round. */
  readonly leaving: number;
  /** "Tag Alex" / "Join tag" / null: what T does right now. */
  action(remotes: ReadonlyMap<string, RemotePlayer>): string | null;
  update(dt: number, input: InputState, remotes: ReadonlyMap<string, RemotePlayer>, holdLeave: boolean): GameEvent[];
  onNet(from: string, ev: NetEvent): void;
  onLeft(id: string): void;
  accept(): void;
  decline(): void;
  hud(remotes: ReadonlyMap<string, RemotePlayer>): TagHud | null;
  dispose(): void;
}

function rid(): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < 10; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}

function createItMarker() {
  const group = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(0.62, 0.8, 40);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: "#ff3b3b", transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.06;
  ring.renderOrder = 6;
  const beamGeo = new THREE.CylinderGeometry(0.75, 0.75, 2.4, 24, 1, true);
  beamGeo.translate(0, 1.2, 0);
  const pos = beamGeo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const a = Math.pow(1 - pos.getY(i) / 2.4, 2);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = a;
  }
  beamGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const beamMat = softBeam(new THREE.MeshBasicMaterial({ color: "#ff4040", vertexColors: true, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.renderOrder = 6;
  group.add(ring, beam);
  group.visible = false;
  let t = 0;
  return {
    group,
    show(x: number, y: number, z: number, dt: number, frozen: boolean) {
      t += dt;
      group.visible = true;
      group.position.set(x, y, z);
      const s = 1 + Math.sin(t * 7) * 0.08;
      ring.scale.set(s, 1, s);
      ringMat.color.set(frozen ? "#ffb0b0" : "#ff3b3b");
      beamMat.opacity = frozen ? 0.2 : 0.45 + Math.sin(t * 7) * 0.1;
    },
    hide() {
      group.visible = false;
    },
    dispose() {
      ringGeo.dispose();
      ringMat.dispose();
      beamGeo.dispose();
      beamMat.dispose();
    },
  };
}

export function createTag(scene: THREE.Scene, me: () => string, send: Out | null, player: PlayerX): Tag {
  let selfId = me();
  const group = new THREE.Group();
  group.name = "tag";
  scene.add(group);
  const marker = createItMarker();
  group.add(marker.group);
  const ev: GameEvent[] = [];
  const names = new Map<string, string>(); // last known names, so results still read after someone leaves

  let outgoing: { to: string; rid: string; left: number } | null = null;
  let incoming: { from: string; rid: string; left: number } | null = null;
  let round: Round | null = null;
  let over: { result: string; won: boolean; t: number; players: TagHud["players"] } | null = null;
  let stateT = 0;
  let hold = 0;
  // rounds seen nearby (for joining): rid -> ids + when
  const seen = new Map<string, { ids: string[]; at: number }>();
  let now = 0;

  const out = (e: NetEvent) => send?.(e);
  const nameOf = (id: string, remotes?: ReadonlyMap<string, RemotePlayer>) => {
    if (id === selfId) return "You";
    const r = remotes?.get(id);
    if (r) names.set(id, r.name);
    return names.get(id) ?? "Someone";
  };
  const isOwner = () => !!round && round.ids[0] === selfId;
  const broadcastState = () => {
    if (!round) return;
    out({ t: "tagState", rid: round.rid, ids: round.ids.slice(), it: round.it, n: round.n, left: Math.max(0, Math.round(round.left * 10) / 10) });
    stateT = 0;
  };

  const finish = (it: string) => {
    if (!round) return;
    const players = round.ids.map((id) => ({ name: nameOf(id), it: id === it, me: id === selfId }));
    const won = it !== selfId;
    over = { result: it === selfId ? "You were it at the end" : `${nameOf(it)} was it at the end`, won, t: 0, players };
    round = null;
    hold = 0;
    ev.push({ t: "tag", kind: won ? "win" : "lose" });
  };

  const leaveLocal = (id: string) => {
    if (!round || !round.ids.includes(id)) return;
    round.ids = round.ids.filter((x) => x !== id);
    if (round.it === id && round.ids.length) {
      round.it = round.ids[0];
      round.frozen = round.it === selfId ? TAGBACK_FREEZE : 0;
      if (round.it === selfId) ev.push({ t: "tag", kind: "it" });
    }
    if (round.ids.length < 2) {
      const it = round.it;
      finish(it);
      return;
    }
    if (isOwner()) broadcastState();
  };

  // Who T would invite: nearest remote within 6 m that I am roughly facing (or anyone within 2.5 m).
  const candidate = (remotes: ReadonlyMap<string, RemotePlayer>) => {
    const P = player.state;
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    let best: RemotePlayer | null = null;
    let bd = Infinity;
    for (const r of remotes.values()) {
      const dx = r.x - P.x, dz = r.z - P.z;
      const d = Math.hypot(dx, dz);
      if (d > INVITE_R || Math.abs(r.y - P.y) > 3) continue;
      const facing = d < 2.5 || (dx * fx + dz * fz) / Math.max(d, 1e-3) > 0.35;
      if (!facing) continue;
      if (d < bd) {
        bd = d;
        best = r;
      }
    }
    return best;
  };
  const joinable = (remotes: ReadonlyMap<string, RemotePlayer>) => {
    const P = player.state;
    for (const [id, s] of seen) {
      if (now - s.at > 6 || s.ids.includes(selfId) || s.ids.length >= TAG_MAX) continue;
      for (const pid of s.ids) {
        const r = remotes.get(pid);
        if (r && Math.hypot(r.x - P.x, r.z - P.z) < JOIN_R) return id;
      }
    }
    return null;
  };

  const self: Tag = {
    group,
    get playing() {
      return !!round;
    },
    get leaving() {
      return Math.min(1, hold / LEAVE_HOLD);
    },
    action(remotes) {
      if (!send) return null;
      if (incoming) return "Accept tag";
      if (round || outgoing) return null;
      if (joinable(remotes)) return "Join tag";
      const c = candidate(remotes);
      return c ? `Tag ${c.name}` : null;
    },
    update(dt, input, remotes, holdLeave) {
      selfId = me() || selfId;
      now += dt;
      for (const r of remotes.values()) names.set(r.id, r.name);

      // T
      if (input.tag) {
        input.tag = false;
        if (!send) {
          ev.push({ t: "toast", text: "Tag needs other players online", icon: "🏃" });
        } else if (incoming) {
          self.accept();
        } else if (!round && !outgoing) {
          const j = joinable(remotes);
          const c = j ? null : candidate(remotes);
          if (j) {
            out({ t: "tagJoin", rid: j });
            ev.push({ t: "toast", text: "Asking to join the tag game…", icon: "🏃" });
          } else if (c) {
            outgoing = { to: c.id, rid: rid(), left: INVITE_S };
            over = null;
            out({ t: "tagInvite", to: c.id, rid: outgoing.rid });
            ev.push({ t: "tag", kind: "invite" });
          } else {
            ev.push({ t: "toast", text: "Walk up to someone and face them to challenge them to tag", icon: "🏃" });
          }
        }
      }
      if (input.no) {
        input.no = false;
        if (incoming) self.decline();
      }

      if (outgoing) {
        outgoing.left -= dt;
        if (outgoing.left <= 0) {
          ev.push({ t: "toast", text: `${nameOf(outgoing.to, remotes)} didn't answer`, icon: "🏃" });
          outgoing = null;
        }
      }
      if (incoming) {
        incoming.left -= dt;
        if (incoming.left <= 0) self.decline();
      }

      if (round) {
        // hold H to leave
        if (holdLeave) {
          hold += dt;
          if (hold >= LEAVE_HOLD) {
            out({ t: "tagLeave", rid: round.rid });
            const r = round;
            round = null;
            hold = 0;
            over = { result: "You left the game", won: false, t: 0, players: r.ids.map((id) => ({ name: nameOf(id, remotes), it: id === r.it, me: id === selfId })) };
            ev.push({ t: "tag", kind: "end" });
          }
        } else hold = Math.max(0, hold - dt * 3);
      }

      if (round) {
        round.left -= dt;
        round.frozen = Math.max(0, round.frozen - dt);
        // members that vanished from the shard without a leave
        for (const id of round.ids) if (id !== selfId && !remotes.has(id)) {
          leaveLocal(id);
          if (!round) break;
        }
      }
      if (round) {
        const P = player.state;
        // I am it: touch someone
        if (round.it === selfId && round.frozen <= 0) {
          for (const id of round.ids) {
            if (id === selfId) continue;
            const r = remotes.get(id);
            if (!r) continue;
            if (Math.hypot(r.x - P.x, r.z - P.z) < TOUCH_R && Math.abs(r.y - P.y) < 1.6) {
              round.n++;
              round.it = id;
              round.frozen = 0;
              out({ t: "tagHit", rid: round.rid, target: id, n: round.n });
              ev.push({ t: "tag", kind: "tagged" });
              ev.push({ t: "toast", text: `You tagged ${nameOf(id, remotes)}!`, icon: "🏃" });
              break;
            }
          }
        }
        if (isOwner()) {
          stateT += dt;
          if (round.left <= 0) {
            out({ t: "tagEnd", rid: round.rid, it: round.it });
            finish(round.it);
          } else if (stateT >= STATE_EVERY) broadcastState();
        } else if (round.left <= -1.5) {
          finish(round.it);
        }
      }
      if (over) {
        over.t += dt;
        if (over.t > OVER_S) over = null;
      }

      // ring on whoever is it
      if (round) {
        const P = player.state;
        const r = round.it === selfId ? P : remotes.get(round.it);
        if (r) marker.show(r.x, r.y, r.z, dt, round.frozen > 0 && round.it === selfId);
        else marker.hide();
      } else marker.hide();

      for (const [id, s] of seen) if (now - s.at > 10) seen.delete(id);
      const o = ev.slice();
      ev.length = 0;
      return o;
    },
    onNet(from, e) {
      selfId = me() || selfId;
      switch (e.t) {
        case "tagInvite": {
          if (e.to !== selfId) return;
          if (round || incoming || outgoing) {
            out({ t: "tagReply", to: from, rid: e.rid, ok: false });
            return;
          }
          incoming = { from, rid: e.rid, left: INVITE_S };
          over = null;
          ev.push({ t: "tag", kind: "invite" });
          return;
        }
        case "tagReply": {
          if (e.to !== selfId || !outgoing || e.rid !== outgoing.rid || from !== outgoing.to) return;
          if (e.ok && !round) {
            round = { rid: e.rid, ids: [selfId, from], it: selfId, n: 0, left: ROUND_S, frozen: START_FREEZE };
            outgoing = null;
            over = null;
            broadcastState();
            ev.push({ t: "tag", kind: "start" });
          } else {
            ev.push({ t: "toast", text: `${nameOf(from)} said not now`, icon: "🏃" });
            ev.push({ t: "tag", kind: "no" });
            outgoing = null;
          }
          return;
        }
        case "tagState": {
          if (!e.ids.includes(selfId)) {
            if (round && round.rid === e.rid) {
              // the owner no longer lists me
              finish(round.it);
            } else seen.set(e.rid, { ids: e.ids.slice(), at: now });
            return;
          }
          if (round && round.rid !== e.rid) return; // already in another round
          if (!round) {
            // accepted invite / join confirmed
            round = { rid: e.rid, ids: e.ids.slice(), it: e.it, n: e.n, left: e.left, frozen: 0 };
            incoming = null;
            outgoing = null;
            over = null;
            seen.delete(e.rid);
            ev.push({ t: "tag", kind: "start" });
            if (e.it === selfId) round.frozen = START_FREEZE;
            return;
          }
          // keep my newer tag count if a state crossed a hit in flight
          round.ids = e.ids.slice();
          if (e.n >= round.n) {
            if (e.it === selfId && round.it !== selfId) {
              round.frozen = TAGBACK_FREEZE;
              ev.push({ t: "tag", kind: "it" });
            }
            round.it = e.it;
            round.n = e.n;
          }
          round.left = e.left;
          return;
        }
        case "tagJoin": {
          if (!round || e.rid !== round.rid || !isOwner()) return;
          if (round.ids.includes(from) || round.ids.length >= TAG_MAX) return;
          round.ids.push(from);
          broadcastState();
          ev.push({ t: "toast", text: `${nameOf(from)} joined the tag game`, icon: "🏃" });
          return;
        }
        case "tagHit": {
          if (!round || e.rid !== round.rid || e.n <= round.n || !round.ids.includes(e.target) || from !== round.it) return;
          round.n = e.n;
          round.it = e.target;
          if (e.target === selfId) {
            round.frozen = TAGBACK_FREEZE;
            ev.push({ t: "tag", kind: "it" });
          }
          return;
        }
        case "tagLeave": {
          if (round && e.rid === round.rid) leaveLocal(from);
          return;
        }
        case "tagEnd": {
          if (round && e.rid === round.rid && from === round.ids[0]) finish(e.it);
          return;
        }
      }
    },
    onLeft(id) {
      if (incoming?.from === id) incoming = null;
      if (outgoing?.to === id) outgoing = null;
      leaveLocal(id);
    },
    accept() {
      if (!incoming) return;
      out({ t: "tagReply", to: incoming.from, rid: incoming.rid, ok: true });
      // the inviter answers with tagState, which starts the round here
      incoming.left = Math.min(incoming.left, 4);
    },
    decline() {
      if (!incoming) return;
      out({ t: "tagReply", to: incoming.from, rid: incoming.rid, ok: false });
      incoming = null;
    },
    hud(remotes) {
      if (round) {
        return {
          phase: "play",
          other: "",
          it: nameOf(round.it, remotes),
          itMe: round.it === selfId,
          left: Math.max(0, round.left),
          frozen: round.it === selfId ? round.frozen : 0,
          players: round.ids.map((id) => ({ name: nameOf(id, remotes), it: id === round!.it, me: id === selfId })),
          result: null,
          won: null,
        };
      }
      if (incoming) return { phase: "invite-in", other: nameOf(incoming.from, remotes), it: "", itMe: false, left: incoming.left, frozen: 0, players: [], result: null, won: null };
      if (outgoing) return { phase: "invite-out", other: nameOf(outgoing.to, remotes), it: "", itMe: false, left: outgoing.left, frozen: 0, players: [], result: null, won: null };
      if (over) return { phase: "over", other: "", it: "", itMe: false, left: 0, frozen: 0, players: over.players, result: over.result, won: over.won };
      return null;
    },
    dispose() {
      if (round) out({ t: "tagLeave", rid: round.rid });
      marker.dispose();
      scene.remove(group);
    },
  };
  return self;
}
