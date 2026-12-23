import {
  REACH, TIMES, VISION,
  type BotBrain, type ClientMsg, type GameEvent, type MapDef, type MapId, type Pose, type PrivateState, type PublicState,
  type ServerMsg, type Vec,
} from "./contracts";
import { dist, sees, solidOf } from "./physics";

// A bot gets only what a human client would get: server messages and the birds that it can see.
export type BotIO = {
  now(): number;
  random(): number;
  send(msg: ClientMsg): void;
  pos(x: number, z: number, yaw: number, flags: number): void;
  path(a: Vec, b: Vec): Vec[] | null | undefined; // undefined: ask again later
  see(): Pose[];
};

const SMALL_ROOM_MS = 11_000;

type Sight = Vec & { t: number };
type Goal = Vec & { kind: "job" | "body" | "fix" | "hunt" | "walk" | "hatch"; id: string };

export class Bot implements BotBrain {
  private state!: PublicState;
  private me: PrivateState | null = null;
  x = 0;
  z = 0;
  private yaw = 0;
  private moving = false;
  private goal: Goal | null = null;
  private route: Vec[] | null = null;
  private routeAt = 0;
  private restUntil = 0;
  private strollUntil = 0;
  private firstBag = 0; // when a cuckoo can bag for the first time in this game
  private work: { station: string; done: number } | null = null;
  private fixing = false;

  private seen = new Map<number, Sight>(); // by the slot that the bird looks like
  private disguises = new Map<number, number>();
  private bodies = new Map<number, Vec>();
  private sus: number[] = [];
  private proof: number | null = null; // a bird that this bot saw bag
  private nearFeathers: number | null = null;
  private zone = "";
  private answered = false;
  private told = false;
  private dimAt = 0;
  private claim = "";
  private says: { at: number; text: string }[] = [];
  private voteAt = 0;
  private fleeing = false;
  private hopAt = 0;

  constructor(private io: BotIO, private slot: number, private maps: Record<MapId, MapDef>) {}

  private get map(): MapDef {
    return this.maps[this.state.settings.map];
  }
  private rand(lo: number, hi: number): number {
    return lo + this.io.random() * (hi - lo);
  }
  private pick<T>(a: readonly T[]): T | undefined {
    return a[Math.floor(this.io.random() * a.length)];
  }
  private name(slot: number): string {
    return this.state.players.find((p) => p.slot === slot)?.name ?? "someone";
  }
  private zoneName(at: Vec): string {
    const z = this.map.zones.find((o) => at.x >= o.x0 && at.x <= o.x1 && at.z >= o.z0 && at.z <= o.z1);
    return z?.name ?? "";
  }

  receive(msg: ServerMsg): void {
    if (msg.t === "welcome") this.state = msg.state;
    else if (msg.t === "state") {
      const was = this.state.phase;
      this.state = msg.state;
      if (msg.state.phase !== was) this.onPhase(was);
    } else if (msg.t === "me") {
      this.me = msg.me;
    } else if (msg.t === "ev") this.onEvent(msg.ev);
    else if (msg.t === "chat" && !msg.ghost && msg.slot !== this.slot) this.hear(msg.slot, msg.text);
  }

  private onEvent(ev: GameEvent): void {
    switch (ev.e) {
      case "place":
        this.x = ev.x;
        this.z = ev.z;
        this.route = null;
        return;
      case "disguise":
        if (ev.as === null) this.disguises.delete(ev.slot);
        else this.disguises.set(ev.slot, ev.as);
        return;
      case "bagged":
        if (this.me?.alive && this.me.role === "flock" && ev.slot !== this.slot) {
          if (ev.by === null) return;
          const by = this.disguises.get(ev.by) ?? ev.by;
          this.proof = by;
          this.sus[by] = 100;
        }
        return;
      case "body": {
        this.bodies.set(ev.body.slot, ev.body);
        const now = this.io.now();
        let best = 0;
        for (const [slot, s] of this.seen) {
          const age = (now - s.t) / 1000;
          if (slot === ev.body.slot || age > 9 || dist(s, ev.body) > 6) continue;
          const score = (1 - age / 14) * (1 - dist(s, ev.body) / 10);
          this.sus[slot] = (this.sus[slot] ?? 0) + score * 2;
          if (score > best) {
            best = score;
            this.nearFeathers = slot;
          }
        }
        return;
      }
      case "clearBodies":
        this.bodies.clear();
        return;
      case "refused":
        this.drop(this.rand(0.5, 1.5));
    }
  }

  private hear(from: number, text: string): void {
    const words = (t: string) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
    const heard = words(text);
    const human = !this.state.players.find((p) => p.slot === from)?.bot;
    const denies = / (not|didn|isn|wasn|with) /.test(heard);
    for (const p of this.state.players) {
      if (p.slot === from || !p.alive || !heard.includes(words(p.name))) continue;
      let weight = text.includes(`I saw ${p.name} bag `) ? 4 : text.includes(`I saw ${p.name} near the feathers`) ? 1.2 : 0;
      if (!weight && human && !denies && / (sus|saw|did|was|vote|cuckoo|bagged|liar|lying) /.test(heard)) weight = 0.9;
      if (p.slot === this.slot) {
        if (weight) this.answer(from);
        else if (human && / where /.test(heard)) this.tell();
      } else if (weight) this.sus[p.slot] = (this.sus[p.slot] ?? 0) + weight;
      else if (heard.includes(` with${words(p.name)}`)) this.sus[p.slot] = (this.sus[p.slot] ?? 0) - 0.4;
    }
  }

  // "Biscuit, where were you?"
  private tell(): void {
    if (this.told || this.state.phase !== "meeting" || !this.me?.alive) return;
    this.told = true;
    const at = this.me.role === "cuckoo" ? this.claim : this.zone;
    this.says.push({ at: this.io.now() + this.rand(1.2, 3) * 1000, text: at ? `I was at ${at}.` : "I was on the street." });
  }

  // An accused bot defends itself one time, and trusts the other bird less.
  private answer(from: number): void {
    if (this.answered || this.state.phase !== "meeting" || !this.me?.alive) return;
    this.answered = true;
    const at = this.me.role === "cuckoo" ? this.claim : this.zone;
    this.says.push({ at: this.io.now() + this.rand(1.2, 3) * 1000, text: `${this.pick(["Not me!", "It was not me.", "You have the wrong bird."])}${at ? ` I was at ${at}.` : ""}` });
    if (this.me.role === "flock") this.says.push({ at: this.io.now() + this.rand(3.5, 6) * 1000, text: this.pick([`Why does ${this.name(from)} blame me?`, `Where was ${this.name(from)}?`, `${this.name(from)}, did you see me do it?`]) ?? "Why me?" });
    this.sus[from] = (this.sus[from] ?? 0) + 0.8;
  }

  private onPhase(was: string): void {
    const now = this.io.now();
    const phase = this.state.phase;
    if (phase === "reveal" || phase === "lobby") {
      this.firstBag = 0;
      this.sus = [];
      this.seen.clear();
      this.bodies.clear();
      this.disguises.clear();
      this.proof = this.nearFeathers = null;
      this.zone = this.claim = "";
      this.says = [];
      this.fleeing = false;
    }
    if (phase === "meeting") this.plan(now);
    if (phase === "play" && was === "result") {
      this.sus = this.sus.map((s) => s * 0.7);
      this.proof = this.nearFeathers = null;
      this.seen.clear();
    }
    this.drop(phase === "play" ? this.rand(0, 3) : 0);
  }

  // What to say and when to vote.
  private plan(now: number): void {
    const meeting = this.state.meeting!;
    this.voteAt = meeting.voteAt + this.rand(1, 9) * 1000;
    this.says = [];
    this.answered = this.told = false;
    if (!this.me?.alive) return;
    const talk = Math.max(1, (meeting.voteAt - now) / 1000);
    const say = (text: string) => this.says.push({ at: now + this.rand(0.5, talk) * 1000, text });
    const living = this.state.players.filter((p) => p.alive && p.slot !== this.slot);
    if (this.me.role === "flock") {
      if (this.proof !== null) say(`I saw ${this.name(this.proof)} bag ${this.name(meeting.body ?? -1)}!`);
      else if (this.nearFeathers !== null && this.io.random() < 0.7) say(`I saw ${this.name(this.nearFeathers)} near the feathers.`);
      const near = [...this.seen].filter(([s, at]) => s !== meeting.body && now - at.t < 6000 && dist(this, at) < 6 && living.some((p) => p.slot === s));
      const friend = this.pick(near)?.[0];
      if (this.zone && this.io.random() < 0.6) say(friend === undefined || friend === this.proof || friend === this.nearFeathers ? `I was at ${this.zone}.` : `I was at ${this.zone} with ${this.name(friend)}.`);
      return;
    }
    if (this.claim && this.io.random() < 0.7) say(`I was at ${this.claim}.`);
    const other = this.pick(living.filter((p) => !this.me!.mates.includes(p.slot) && p.slot !== meeting.by));
    if (other && meeting.body !== null && this.io.random() < 0.3) {
      say(`I saw ${other.name} near the feathers.`);
      this.sus[other.slot] = (this.sus[other.slot] ?? 0) + 1.2;
    }
  }

  private ballot(): number | "skip" {
    const me = this.me!;
    const living = this.state.players.filter((p) => p.alive && p.slot !== this.slot && !me.mates.includes(p.slot));
    let best: number | null = null;
    for (const p of living) if (best === null || (this.sus[p.slot] ?? 0) > (this.sus[best] ?? 0)) best = p.slot;
    const score = best === null ? 0 : (this.sus[best] ?? 0);
    if (me.role === "cuckoo") {
      if (score >= 1) return best!;
      return this.io.random() < 0.6 ? (this.pick(living)?.slot ?? "skip") : "skip";
    }
    if (score >= 2.6) return best!;
    if (score >= 0.8 && this.io.random() < 0.3) return best!;
    return this.io.random() < 0.15 ? (this.pick(living)?.slot ?? "skip") : "skip";
  }

  // ---------- thinking, at most 5 times a second ----------
  think(now: number): void {
    const phase = this.state.phase;
    if (phase === "meeting") {
      while (this.says.some((s) => now >= s.at)) {
        const i = this.says.findIndex((s) => now >= s.at);
        this.io.send({ t: "chat", text: this.says.splice(i, 1)[0].text });
      }
      if (this.me?.alive && now >= this.voteAt) {
        this.voteAt = Infinity;
        this.io.send({ t: "vote", slot: this.ballot() });
      }
      return;
    }
    if (phase === "lobby" || phase === "over") {
      if (!this.goal && now >= this.restUntil) this.go("walk", this.pick(this.map.spawns)!, "");
      return;
    }
    if (phase !== "play" || !this.me) return;
    const birds = this.look(now);
    if (!this.me.alive) return this.doJobs(now);
    if (this.me.role === "cuckoo") this.asCuckoo(now, birds);
    else this.asFlock(now);
  }

  private look(now: number): Pose[] {
    const solid = solidOf(this.map);
    const range = this.me!.role === "cuckoo" ? VISION.cuckoo : this.state.trouble?.kind === "dim" ? VISION.dim : VISION.flock;
    const birds = this.io.see().filter((p) => !(p.flags & 2) && (!this.me!.alive || (dist(this, p) <= range && sees(solid, this, p))));
    for (const p of birds) {
      const as = this.disguises.get(p.slot) ?? p.slot;
      if (as !== this.slot) this.seen.set(as, { x: p.x, z: p.z, t: now });
    }
    this.zone = this.zoneName(this) || this.zone;
    return birds;
  }

  private asFlock(now: number): void {
    const body = this.nearest([...this.bodies.values()]);
    if (body) {
      if (dist(this, body) <= REACH - 0.2 && sees(solidOf(this.map), this, body)) this.io.send({ t: "report" });
      else if (this.goal?.kind !== "body") this.go("body", body, "");
      return;
    }
    const t = this.state.trouble;
    if (!t) this.dimAt = 0;
    else if (!this.dimAt) this.dimAt = now;
    // One bot in three goes first. If they are out, all others go after a time.
    if (t && (t.kind === "crisis" || this.slot % 3 === 0 || now - this.dimAt > 20_000)) {
      const left = this.map.troubles[t.kind].panels.filter((p) => !t.fixed.includes(p.id));
      const panel = left[this.slot % left.length];
      if (!panel) return;
      if (dist(this, panel) <= REACH - 0.3) {
        this.stop();
        if (!this.fixing) {
          this.fixing = true;
          this.io.send({ t: "fix", panel: panel.id, on: true });
        }
      } else if (this.goal?.id !== panel.id) this.go("fix", panel, panel.id);
      return;
    }
    if (this.goal?.kind === "fix") this.drop(0);
    this.doJobs(now);
  }

  private doJobs(now: number): void {
    if (this.work) {
      if (now >= this.work.done) {
        this.io.send({ t: "jobDone", station: this.work.station });
        this.drop(this.rand(1, 6));
        this.strollUntil = now + this.rand(20, 40) * 1000;
      }
      return;
    }
    if (now < this.restUntil) return;
    // Between jobs a bot strolls about, so that it works at the pace of a person.
    if (now < this.strollUntil && this.goal?.kind !== "job") {
      if (!this.goal) this.go("walk", this.pick(this.map.stations)!, "");
      return;
    }
    if (this.goal?.kind !== "job") {
      const todo = this.map.stations.filter((s) => this.me!.jobs.some((j) => j.station === s.id && !j.done));
      const next = this.io.random() < 0.6 ? this.nearest(todo) : this.pick(todo);
      if (next) this.go("job", next, next.id);
      else {
        const any = this.pick(this.map.stations)!;
        if (!this.goal) this.go("walk", any, "");
      }
    } else if (dist(this, this.goal) <= REACH - 0.4) {
      this.stop();
      this.work = { station: this.goal.id, done: now + this.rand(TIMES.jobMin + 3, 11) * 1000 };
      this.io.send({ t: "jobStart", station: this.goal.id });
    }
  }

  private asCuckoo(now: number, birds: Pose[]): void {
    const me = this.me!;
    if (me.hatch) {
      if (now < this.hopAt) return;
      const here = this.map.hatches.find((h) => h.id === me.hatch)!;
      this.hopAt = now + this.rand(0.8, 2.5) * 1000;
      if (this.fleeing && here.links.length) {
        this.fleeing = false;
        this.io.send({ t: "hatch", to: this.pick(here.links)! });
      } else this.io.send({ t: "hatch", to: null });
      return;
    }
    const prey = birds.filter((p) => !me.mates.includes(p.slot));
    if (now >= me.troubleAt && !this.state.trouble && this.io.random() < 0.04) {
      this.io.send({ t: "trouble", kind: this.io.random() < 0.5 ? "crisis" : "dim" });
    }
    // In a small room each bag counts for more, so a bot waits longer there.
    const ready = now >= me.bagAt + Math.max(0, 8 - this.state.players.length) * SMALL_ROOM_MS;
    if (now >= me.mimicAt && now >= me.bagAt - 3000 && this.io.random() < 0.03) {
      const as = this.pick(this.state.players.filter((p) => p.alive && p.slot !== this.slot));
      if (as) this.io.send({ t: "mimic", slot: as.slot });
    }
    // Alone means that no other pigeon is close enough to watch.
    // A person who still learns the keys must not lose at once.
    if (!this.firstBag) this.firstBag = me.bagAt;
    const start = now < this.firstBag + 40_000;
    const target = this.nearest(start ? prey.filter((p) => this.state!.players.find((q) => q.slot === p.slot)?.bot) : prey);
    const solid = solidOf(this.map);
    const watches = (p: Pose, at: Vec) => dist(p, at) < 8 && sees(solid, p, at);
    const alone = target && prey.every((p) => p === target || (!watches(p, target) && !watches(p, this)));
    if (ready && target && alone) {
      if (dist(this, target) <= REACH - 0.1 && sees(solidOf(this.map), this, target)) {
        this.claim = this.pick(me.jobs.map((j) => this.map.stations.find((s) => s.id === j.station)!.zone)
          .map((id) => this.map.zones.find((z) => z.id === id)?.name ?? "")
          .filter((n) => n && n !== this.zoneName(this))) ?? "";
        this.io.send({ t: "bag", slot: target.slot });
        this.flee();
      } else {
        this.work = null;
        this.go("hunt", target, `${target.slot}`);
      }
      return;
    }
    if (this.goal?.kind === "hunt") this.drop(0);
    if (this.goal?.kind === "hatch") {
      if (dist(this, this.goal) <= REACH - 0.2) {
        this.io.send({ t: "hatch", to: this.goal.id });
        this.hopAt = now + this.rand(1, 2.5) * 1000;
        this.drop(0);
      }
      return;
    }
    // Feathers in sight and someone else nearby: report them first, to look innocent.
    const body = this.nearest([...this.bodies.values()]);
    if (body && !this.fleeing && prey.length && dist(this, body) <= REACH - 0.2) {
      this.io.send({ t: "report" });
      return;
    }
    // Once ready, go where a pigeon was last seen, and drop the decoy jobs until then.
    if (ready && !target) {
      if (this.goal?.kind === "walk") return;
      const last = [...this.seen].filter(([slot, s]) => !me.mates.includes(slot) && now - s.t < 8_000 && dist(this, s) > 4);
      this.go("walk", this.pick(last)?.[1] ?? this.pick(this.map.stations)!, "");
      return;
    }
    if (this.goal?.kind !== "walk") this.doJobs(now);
  }

  private flee(): void {
    this.drop(0);
    this.fleeing = true;
    const hatch = this.nearest(this.map.hatches);
    if (hatch && dist(this, hatch) < 8 && this.io.random() < 0.6) this.go("hatch", hatch, hatch.id);
    else this.go("walk", this.pick(this.map.stations.filter((s) => dist(this, s) > 12)) ?? this.pick(this.map.stations)!, "");
  }

  // ---------- moving ----------
  private nearest<T extends Vec>(a: readonly T[]): T | undefined {
    let best: T | undefined;
    for (const p of a) if (!best || dist(this, p) < dist(this, best)) best = p;
    return best;
  }

  private go(kind: Goal["kind"], at: Vec, id: string): void {
    // A held panel must be let go, or the bot stands still for good.
    if (this.fixing) {
      this.fixing = false;
      this.io.send({ t: "fix", panel: "", on: false });
    }
    const moved = this.goal?.kind !== kind || this.goal.id !== id || dist(this.goal, at) > 1.5;
    this.goal = { x: at.x, z: at.z, kind, id };
    this.work = null;
    if (moved) this.route = null;
  }

  private stop(): void {
    this.route = [];
    this.routeAt = 0;
  }

  private drop(rest: number): void {
    if (this.fixing) this.io.send({ t: "fix", panel: "", on: false });
    this.fixing = false;
    this.goal = null;
    this.route = null;
    this.work = null;
    this.restUntil = this.io.now() + rest * 1000;
  }

  // Called every tick.
  step(dt: number): void {
    const phase = this.state.phase;
    const goal = this.goal;
    const free = phase === "play" || phase === "lobby" || phase === "over";
    if (!free || !goal || this.me?.hatch) return this.still();
    if (!this.route) {
      const path = this.io.path(this, goal);
      if (path === undefined) return this.still();
      if (path === null) return this.drop(1);
      this.route = path;
      this.routeAt = path.length > 1 ? 1 : 0;
    }
    if (this.work || this.fixing) return this.still();
    let left = this.state.settings.speed * dt;
    let { x, z } = this;
    while (left > 1e-6 && this.routeAt < this.route.length) {
      const w = this.route[this.routeAt];
      const d = Math.hypot(w.x - x, w.z - z);
      if (d <= left) {
        x = w.x;
        z = w.z;
        left -= d;
        this.routeAt++;
      } else {
        x += ((w.x - x) / d) * left;
        z += ((w.z - z) / d) * left;
        left = 0;
      }
    }
    if (x === this.x && z === this.z) {
      // At the end of the way. A walk is over; other goals are acted on at the next thought.
      if (this.routeAt >= this.route.length && goal.kind === "walk") this.drop(phase === "play" ? this.rand(0, 1) : this.rand(1, 5));
      else if (this.routeAt >= this.route.length && dist(this, goal) > REACH - 0.5) this.drop(1);
      return this.still();
    }
    this.yaw = Math.atan2(x - this.x, z - this.z);
    this.x = x;
    this.z = z;
    this.moving = true;
    this.io.pos(x, z, this.yaw, 1);
  }

  private still(): void {
    if (!this.moving) return;
    this.moving = false;
    this.io.pos(this.x, this.z, this.yaw, 0);
  }
}
