// E does one thing: whatever is in front of you. Every system that has something to do with E (doors, rooms, rides,
// people, squirrels, benches, the dash pad) offers it here each frame with a place and a plain verb; the one you face
// and stand closest to wins, gets the key press, and is the only prompt on screen.
//
// Score = distance x how far off your view it is x a small per-thing bias, lowest wins. The current pick gets a little
// stickiness so the prompt does not flicker between two things at the same distance.

export interface Offer {
  who: string; // which system gets the press
  label: string; // "Ride scooter"
  x: number;
  z: number;
  /** Below 1 wins ties (quest goals, doors); above 1 gives way (a bike you just got off). */
  bias: number;
  ref: unknown;
}

const STICKY = 0.82;

export interface Interact {
  /** This frame's winner (null: nothing in front of you). */
  readonly now: Offer | null;
  begin(x: number, z: number, yaw: number, camYaw: number): void;
  offer(who: string, label: string, x: number, z: number, bias?: number, ref?: unknown): void;
  pick(): Offer | null;
}

export function createInteract(): Interact {
  const pool: Offer[] = [];
  let n = 0;
  let now: Offer | null = null;
  let lastWho = "", lastLabel = "";
  let px = 0, pz = 0, fx = 0, fz = -1, cx = 0, cz = -1;
  return {
    get now() {
      return now;
    },
    begin(x, z, yaw, camYaw) {
      n = 0;
      now = null;
      px = x;
      pz = z;
      fx = -Math.sin(yaw);
      fz = -Math.cos(yaw);
      cx = -Math.sin(camYaw);
      cz = -Math.cos(camYaw);
    },
    offer(who, label, x, z, bias = 1, ref = null) {
      const o = (pool[n] ??= { who: "", label: "", x: 0, z: 0, bias: 1, ref: null });
      n++;
      o.who = who;
      o.label = label;
      o.x = x;
      o.z = z;
      o.bias = bias;
      o.ref = ref;
    },
    pick() {
      let bs = Infinity;
      now = null;
      for (let i = 0; i < n; i++) {
        const o = pool[i];
        const dx = o.x - px, dz = o.z - pz;
        const d = Math.hypot(dx, dz);
        // facing it with the body or the camera: whichever is more on it. Right on top of it, facing does not matter.
        const dot = d < 0.4 ? 1 : Math.max(dx * fx + dz * fz, dx * cx + dz * cz) / d;
        let s = Math.max(0.5, d) * (1.6 - 0.6 * dot) * o.bias;
        if (o.who === lastWho && o.label === lastLabel) s *= STICKY;
        if (s < bs) {
          bs = s;
          now = o;
        }
      }
      lastWho = now ? now.who : "";
      lastLabel = now ? now.label : "";
      return now;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Calling a ride with nothing around: hold E (pad: hold X, touch: the Ride button). A two-way pick, bike or
// skateboard, opens after a short hold; left / right (A / D, stick, or the mouse) changes it, letting go calls it.
// Why not a key of its own: nobody guessed B or K, and E with nothing in front of you did nothing.
// ---------------------------------------------------------------------------------------------

export type RidePick = "bike" | "skate";
const HOLD_S = 0.3;
const STORE = "cwru-ride-v1";

export interface RideMenu {
  readonly open: boolean;
  readonly pick: RidePick;
  /** can: outdoors, on foot, nothing in front. Returns what to call when E is let go, else null. Eats steering while open. */
  update(dt: number, input: { interactHeld?: boolean; moveX: number; lookX: number }, pressed: boolean, can: boolean): RidePick | null;
  close(): void;
  /** remember what was called, so a plain hold calls the same next time */
  used(p: RidePick): void;
}

export function createRideMenu(): RideMenu {
  let armed = false, t = 0, open = false, look = 0, moved = false;
  let pick: RidePick = "bike";
  try {
    if (localStorage.getItem(STORE) === "skate") pick = "skate";
  } catch {
    /* private mode */
  }
  const self: RideMenu = {
    get open() {
      return open;
    },
    get pick() {
      return pick;
    },
    update(dt, input, pressed, can) {
      if (pressed && can) {
        armed = true;
        t = 0;
      }
      if (!armed) return null;
      if (!can) {
        self.close();
        return null;
      }
      if (!input.interactHeld) {
        const out = open ? pick : null;
        self.close();
        return out;
      }
      t += dt;
      if (!open && t >= HOLD_S) {
        open = true;
        look = 0;
        moved = Math.abs(input.moveX) > 0.4; // already strafing when it opened: wait for a fresh push
      }
      if (open) {
        look += input.lookX;
        if (Math.abs(input.moveX) < 0.3) moved = false;
        else if (!moved) pick = input.moveX < 0 ? "bike" : "skate";
        if (look < -0.12) pick = "bike";
        else if (look > 0.12) pick = "skate";
        look = Math.max(-0.16, Math.min(0.16, look));
        input.moveX = 0;
        input.lookX = 0;
      }
      return null;
    },
    close() {
      armed = open = false;
      t = look = 0;
    },
    used(p) {
      pick = p;
      try {
        localStorage.setItem(STORE, p);
      } catch {
        /* private mode */
      }
    },
  };
  return self;
}
