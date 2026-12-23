import * as THREE from "three";
import { createCity } from "../city";
import { createRender, type RenderTune } from "../render";
import { createPlayer, R, type PlayerHooks } from "../player";
import { createCameraRig } from "../camera";
import { createFrameWatch } from "../auto-quality";
import type { GameEvent } from "../contracts";
import { createWakeAudio, type WakeAudio } from "./wake-audio";
import { createLightLine, createSparks, createStars, glowTexture } from "./wake-fx";
import { createWakeHero } from "./wake-hero";
import { createWakeInput } from "./wake-input";
import { createCrane, createGreatLamp, LAMP } from "./wake-landmarks";
import { isWoken, POWER, powerCity, resetPower, throwWave } from "./wake-power";

export type WakeHud = { chip: string | null; title: boolean; again: boolean };

type Phase = "wait" | "dusk" | "blackout" | "dark" | "finale" | "free";

const AVE = 46; // 6th Avenue: the road the whole minute runs along, toward the great lamp
const START = new THREE.Vector3(AVE - 1, 63, 590);
const DUSK_CLOCK = 18.55;
const DARK_CLOCK = 19.72;
const BLACKOUT_AT = 11; // seconds after the first press
const WAVE_SPEED = 150; // of thrown light, in metres a second
const PACE = 0.82; // the swing runs a little slow: it floats, and the release window is easier to hit
const LAMP_REACH = 150; // how near a throw must be to light the great lamp
const NEEDED = 4; // throws in the dark before the lamp will take light; lucky taps rarely make it
const WHITE_LIGHT = new THREE.Color(1.6, 2.0, 3.0);
const ARC = new THREE.Color(1.5, 3.2, 7);

/** How good a release at `deg` past the bottom of the swing is, 0..1. */
export const releaseQuality = (deg: number) => THREE.MathUtils.clamp(Math.min((deg - 6) / 14, (56 - deg) / 14), 0, 1);

/** Takes the bare trees out of the first picture: they stood between the eye and the avenue. */
function clearAround(group: THREE.Object3D, at: THREE.Vector3, radius: number) {
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  group.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh || !(mesh.material as THREE.MeshStandardMaterial).vertexColors) return;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      if (Math.hypot(p.x - at.x, p.z - at.z) < radius) mesh.setMatrixAt(i, none);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
}

export function startWake(canvas: HTMLCanvasElement, onHud: (h: WakeHud) => void) {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const tune: RenderTune = {
    sunAzim: 193,
    preset: coarse
      ? { post: 1, pixelRatio: 1.25, samples: 2, bloomLevels: 3, snow: 0, cars: 50, fog: 1300 }
      : { snow: 0, cars: 100, fog: 1500 },
    bloom: { strength: 0.22, threshold: 1.7 },
  };
  const view = createRender(canvas, tune);
  view.setQuality(coarse ? "low" : "medium");
  const city = createCity(7, true);
  view.scene.add(city.group);
  city.setTraffic(coarse ? 50 : 100);
  city.setDetail(coarse ? 0 : 1);
  resetPower();
  powerCity(city.group);
  clearAround(city.group, START, 130);

  const glow = glowTexture();
  const lamp = createGreatLamp(view.scene, glow);
  const crane = createCrane(view.scene, { x: AVE + 13.5, z: START.z + 15 }, { x: START.x, z: START.z }, START.y);
  const sparks = createSparks(view.scene, coarse ? 3500 : 6000);
  const stars = createStars(view.scene, 4000);
  const look = createWakeHero(view.scene, glow);
  view.scene.add(look.hero.root);

  let line: ReturnType<typeof createLightLine> | null = null;
  let pastDeg = -90;
  const released: { manual: boolean; deg: number; time: number }[] = [];
  const lampBox = { minX: AVE - 9, maxX: AVE + 9, minZ: LAMP.z - 9, maxZ: LAMP.z + 9, minY: 0, maxY: 122 };
  const hooks: PlayerHooks = {
    strikeTarget: () => null,
    strikeHit: () => [],
    trick: () => [],
    webTaken: () => false,
    carHit: () => {},
    extraBoxes: () => [crane.box] as ReturnType<NonNullable<PlayerHooks["extraBoxes"]>>,
    line: (scene) => (line = createLightLine(scene, glow)),
    plain: true,
    released: (manual, angle, time) => released.push({ manual, deg: THREE.MathUtils.radToDeg(angle), time }),
    // A held line swaps for the next one only after the window has gone by, so holding never earns light.
    chainPast: (angle, vy) => {
      pastDeg = THREE.MathUtils.radToDeg(angle);
      return pastDeg > 62 || (vy < 1 && pastDeg > 30);
    },
  };

  const spawn = new THREE.Vector3(START.x, START.y + R, START.z);
  const north = new THREE.Vector3(0, 0, -1);
  // The great lamp's tower takes a line too, like any other building.
  const world: typeof city = {
    ...city,
    near: (x, z, radius, out = []) => {
      city.near(x, z, radius, out);
      if (Math.abs(x - AVE) < radius + 9 && Math.abs(z - LAMP.z) < radius + 9) out.push(lampBox);
      return out;
    },
  };
  const player = createPlayer(view.scene, world, look.hero, spawn, north, hooks);
  const rig = createCameraRig(view.camera, world, Math.PI);
  const fov = () => rig.configure({ fov: window.innerWidth < window.innerHeight ? 82 : coarse ? 68 : 62 });
  fov();

  let audio: WakeAudio | null = null;
  let muted = false;
  let phase: Phase = "wait";
  let T = 0; // real seconds; the clock of every wave and spark
  let started = -1; // T of the first press
  let phaseAt = 0;
  let waiting = false; // standing on the crane after the end, until the next press
  let launched = -1;
  let goodCount = 0;
  let darkGood = 0; // throws of light since the blackout
  let lastGood = -99;
  let tried = false; // a release that missed the window
  let charge = 0;
  let cue = 0;
  let pinged = false;
  let dark = 0; // 0 the city is on, 1 it is dark around the player
  let clock = DUSK_CLOCK;
  let groundHold = 0;
  let prevMode = player.mode as string;
  const prevAnchor = new THREE.Vector3();
  let igniteAt = 1e9;
  let thudAt = 0;
  let powered = true; // the grid where the player is
  let chip: string | null = null;
  let chipUntil = 0;
  let hudKey = "";

  const restart = () => location.reload();
  const input = createWakeInput(canvas, {
    press() {
      if (!audio) {
        audio = createWakeAudio();
        audio.setMuted(muted);
      }
      audio.resume();
      if (phase === "wait") {
        phase = "dusk";
        phaseAt = started = T;
        chipUntil = 0;
        player.push(new THREE.Vector3((AVE - player.pos.x) * 0.3, 9, -15));
      } else if (phase === "free" && waiting) {
        waiting = false;
        launched = T;
        player.push(new THREE.Vector3((AVE - player.pos.x) * 0.3, 9, -15));
      }
    },
    release() {
      audio?.resume(); // iOS counts the lifted finger as the gesture
    },
    key(code) {
      if (code === "KeyM") audio?.setMuted((muted = !muted));
      else if (code === "KeyR") restart();
    },
  });

  const say = (text: string, seconds: number) => {
    chip = text;
    chipUntil = T + seconds;
  };

  const flat = new THREE.Vector3();
  const hand = new THREE.Vector3();

  /** A release the player timed well. After the blackout it throws light up the street. */
  const goodRelease = (q: number) => {
    goodCount++;
    lastGood = T;
    chipUntil = 0;
    const p = player.pos;
    flat.set(player.vel.x, 0, player.vel.z);
    if (flat.lengthSq() < 1) flat.set(0, 0, -1);
    flat.normalize();
    if (flat.z < -0.45) flat.set(0, 0, -1); // heading up the avenue: the light follows the street, not the wobble
    // The shove that makes it feel like a throw.
    const v = player.vel;
    const sp = Math.hypot(v.x, v.z);
    const k = Math.min(1 + 0.1 * q, Math.max(1, 46 / Math.max(sp, 1)));
    v.x *= k;
    v.z *= k;
    if (p.y < 55) v.y += 3 * q; // no higher than the roofs, or the walls run out
    look.flare(0.5 + q * 0.5);
    audio?.release(q);
    rig.addShake(0.12 + 0.14 * q);
    look.hero.handWorld("R", hand);
    sparks.ring(look.lampWorld, flat, 2.4 + 2 * q);
    sparks.burst(look.lampWorld, 24, 14, sparks.colors.gold, 0.45);
    if (phase !== "dark") return;
    darkGood++;
    const len = 85 + 110 * q + 70 * charge;
    const half = 22 + 18 * charge;
    throwWave(p.x, p.z, flat.x, flat.z, len, half, T, WAVE_SPEED);
    sparks.throwLight(look.lampWorld, flat.x, flat.z, len, half, WAVE_SPEED, 0.45 + 0.55 * q);
    audio?.whoosh(q);
    // Does this wave get to the great lamp?
    const toLamp = p.z - LAMP.z;
    if (darkGood >= NEEDED && Math.abs(p.x - AVE) < 90 && toLamp < LAMP_REACH) igniteAt = Math.min(igniteAt, T + Math.max(0, toLamp) / WAVE_SPEED);
  };

  const ignite = () => {
    phase = "finale";
    phaseAt = T;
    igniteAt = 1e9;
    chipUntil = 0;
    lamp.wake();
    POWER.uPAll.value.set(LAMP.x, LAMP.z, T, 230);
    audio?.ignite();
    camFrom.copy(view.camera.position);
    view.camera.getWorldDirection(lookFrom).multiplyScalar(120).add(camFrom);
    fovFrom = view.camera.fov;
    for (let i = 0; i < 4; i++) sparks.burst(LAMP, 90, 30 + i * 22, i % 2 ? sparks.colors.gold : sparks.colors.white, 4.5);
    // Sky lanterns from all over, as each part of the city wakes.
    const n = coarse ? 700 : 1300;
    const c = sparks.colors;
    for (let i = 0; i < n; i++) {
      const x = AVE + (Math.random() - 0.5) * (i % 3 ? 260 : 700);
      const z = LAMP.z + Math.random() * 850 - 60;
      const born = T + Math.hypot(x - LAMP.x, z - LAMP.z) / 230 + 0.3 + Math.random() * 1.8;
      sparks.add(x, 5 + Math.random() * 45, z, 0, 2.5 + Math.random() * 4, 0, i % 5 ? c.amber : c.gold, born, 7 + Math.random() * 7, 0.8 + Math.random() * 1.3, -0.22);
    }
  };

  let home = false; // back on the crane for the last shot
  const camFrom = new THREE.Vector3();
  const lookFrom = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const focus = new THREE.Vector3();
  let fovFrom = 62;
  /** The first picture: close behind the hero, the avenue and the great lamp ahead. Eases into the chase camera. */
  const openingCamera = (k: number) => {
    const tall = window.innerWidth < window.innerHeight;
    const q = player.pos;
    camPos.set(q.x + (tall ? 0.5 : 1.3) + Math.sin(T * 0.21) * 0.2, q.y + (tall ? 1.3 : 0.75) + Math.sin(T * 0.13) * 0.1, q.z + (tall ? 4.6 : 3.3));
    view.camera.position.lerp(camPos, k);
    view.camera.getWorldDirection(flat).multiplyScalar(30).add(view.camera.position);
    camLook.set(q.x - (tall ? 0.1 : 1.1), q.y + (tall ? 2.6 : 1.4), q.z - 24);
    flat.lerp(camLook, k);
    view.camera.lookAt(flat);
  };

  const blackoutCamera = (k: number) => {
    const q = player.pos;
    camPos.set(q.x + (AVE - q.x) * (window.innerWidth < window.innerHeight ? 0.15 : 0.55), q.y + 7, q.z + 10);
    view.camera.position.lerp(camPos, k);
    view.camera.getWorldDirection(flat).multiplyScalar(120).add(view.camera.position);
    camLook.set(AVE, q.y - 12, q.z - 80);
    flat.lerp(camLook, k);
    view.camera.lookAt(flat);
  };

  const seen = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  /** Turns the camera about the vertical until `at` is within a quarter of the half width from the middle. */
  const keepNear = (at: THREE.Vector3, k: number) => {
    const cam = view.camera;
    cam.updateMatrixWorld();
    cam.worldToLocal(seen.copy(at));
    const a = Math.atan2(seen.x, -seen.z);
    const max = Math.atan(0.25 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect);
    if (Math.abs(a) > max) cam.rotateOnWorldAxis(UP, -(a - Math.sign(a) * max) * k);
  };

  /** The last shot: up and away, looking back at the lamp while the city wakes toward the camera. */
  const finaleCamera = (age: number) => {
    if (age > 8.4 && !home) {
      home = true;
      player.reset();
      player.update(0, input.state, T); // move the figure now; the last shot looks at it
      rig.mouse((rig.yaw - Math.PI) / 0.0022, 0);
    }
    const rise = THREE.MathUtils.smootherstep(age, 0.2, 2.6);
    const pull = THREE.MathUtils.smootherstep(age, 0.9, 4);
    const drift = Math.max(0, age - 3.6);
    const back = 1 - THREE.MathUtils.smootherstep(age, 8.6, 10.8);
    const k = rise * back;
    const tall = window.innerWidth < window.innerHeight;
    camPos.set(AVE + 34 + drift * 5, 205 + drift * 4, LAMP.z + (tall ? 610 : 500) - drift * 6);
    camLook.set(AVE, tall ? 105 : 78, LAMP.z + 20);
    const at = view.camera.position;
    at.set(at.x + (camPos.x - at.x) * pull * back, at.y + (camPos.y - at.y) * k, at.z + (camPos.z - at.z) * pull * back);
    view.camera.getWorldDirection(flat).multiplyScalar(120).add(view.camera.position);
    flat.lerpVectors(flat, camLook, k);
    view.camera.lookAt(flat);
    view.camera.fov += ((tall ? 74 : 56) - view.camera.fov) * k;
    view.camera.updateProjectionMatrix();
  };

  const route = (events: readonly GameEvent[]) => {
    for (const e of events) {
      if (e.type === "shake") rig.addShake(e.strength * 0.6);
      else if (e.type === "kick") rig.kick(e.x, e.z, e.strength * 0.6);
    }
  };

  const watch = createFrameWatch();
  const basePR = view.renderer.getPixelRatio();
  const onResize = () => {
    view.resize();
    fov();
  };
  const onVisibility = () => (document.hidden ? audio?.suspend() : audio?.resume());
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);
  onResize();

  const mouse = { x: 0, y: 0 };
  let last = performance.now();
  let raf = 0;
  const logged = new Set<string>();

  const step = (now: number) => {
    const raw = (now - last) / 1000;
    const real = Math.min(Math.max(raw, 0), 1 / 20);
    last = now;
    T += real;
    POWER.uPT.value = T;
    const scaled = watch.update(raw);
    if (scaled) view.setPixelRatio(basePR * (scaled === "low" ? 0.8 : scaled === "pixels" ? 0.62 : 1));

    // --- the story ---
    let since = T - phaseAt;
    let timeScale = 1;
    if (phase === "dusk" && (T - started > BLACKOUT_AT + 3 || (T - started > BLACKOUT_AT && player.mode !== "ground"))) {
      phase = "blackout";
      phaseAt = T;
      // Wherever the player is, the dark takes about three seconds to get there.
      POWER.uPCut.value.set(LAMP.x, LAMP.z, T + 0.4, Math.max(120, Math.hypot(player.pos.x - LAMP.x, player.pos.z - LAMP.z) / 3));
      audio?.thud(1);
      chipUntil = 0;
    }
    const lampDead = phase === "wait" || phase === "dusk" ? 0 : THREE.MathUtils.clamp((T - POWER.uPCut.value.z + 0.2) / 0.3, 0, 1);
    // How far the edge of the dark still is from the player, in seconds.
    const edge = POWER.uPCut.value.z + Math.hypot(player.pos.x - LAMP.x, player.pos.z - LAMP.z) / POWER.uPCut.value.w - T;
    if (phase === "blackout") {
      timeScale = edge > 0.15 ? 0.34 : 0.34 + 0.66 * THREE.MathUtils.clamp((0.15 - edge) / 0.8, 0, 1);
      if (edge > 0 && T > thudAt) {
        thudAt = T + 0.16 + Math.min(edge, 3) * 0.09;
        audio?.thud(THREE.MathUtils.clamp(1 - edge / 3, 0.1, 1));
        rig.addShake(0.03 + 0.1 * THREE.MathUtils.clamp(1 - edge / 2, 0, 1));
      }
      if (edge <= 0 && powered) {
        powered = false;
        audio?.powerDown();
        rig.addShake(0.45);
      }
      if (edge < -1.1) {
        phase = "dark";
        phaseAt = T;
        lastGood = T;
        say("Let go on gold. Light the way.", 5);
      }
    }
    dark = phase === "wait" || phase === "dusk" ? 0 : THREE.MathUtils.clamp(-edge / 0.35, 0, 1);
    const night = phase === "wait" || phase === "dusk" ? 0 : THREE.MathUtils.clamp((T - POWER.uPCut.value.z - 0.3) / 3.2, 0, 1);
    clock = DUSK_CLOCK + (DARK_CLOCK - DUSK_CLOCK) * night;
    view.setClock(clock);
    const bloom = tune.bloom!;
    bloom.strength = 0.22 + 0.34 * night;
    bloom.threshold = 1.7 - 0.65 * night;

    // Right at the foot of the tower, a player who has learned the release has done enough.
    if (phase === "dark" && darkGood >= NEEDED && player.pos.z < LAMP.z + 110 && Math.abs(player.pos.x - AVE) < 90) igniteAt = Math.min(igniteAt, T);
    // Past the tower without enough light: there is nothing to hold out here, so throw the hero back to the street.
    if (phase === "dark" && darkGood < NEEDED && player.pos.z < LAMP.z + 30) {
      player.push(flat.set((AVE - player.pos.x) * 0.4, 24, 46));
      say("Again. Let go as the line turns gold.", 4);
    }
    if (phase === "dark" && T > igniteAt) {
      ignite();
      since = 0;
    }
    if (phase === "dark" && T - lastGood > 8 && T > chipUntil + 2) say("Let go as the line turns gold", 4);
    if (phase === "finale" && since > 10.8) {
      phase = "free";
      phaseAt = T;
      since = 0;
      waiting = true;
      launched = -1;
    }
    const frozen = phase === "finale";

    // --- the player ---
    const p = player.pos;
    const playing = phase !== "wait";
    input.takeLook(mouse);
    if (!frozen) rig.mouse(mouse.x, mouse.y);
    // With hands off the camera, it turns to face the way to the lamp.
    if (!frozen && playing && (input.lookIdle > 1.6 || phase === "blackout") && !input.steering && p.z > LAMP.z + 40) {
      const want = Math.atan2(AVE - p.x, Math.min(-60, LAMP.z - p.z));
      const d = Math.atan2(Math.sin(want - rig.yaw), Math.cos(want - rig.yaw));
      rig.mouse((-d * Math.min(1, (phase === "blackout" ? 3 : 1.3) * real)) / 0.0022, 0);
    }
    input.aim(rig.yaw, rig.pitch, view.camera.position);
    if (!frozen) {
      const dt = real * timeScale * PACE * (cue > 0.5 ? 0.85 : 1);
      const wait = phase === "wait";
      route(wait ? [] : player.update(dt, input.state, T));
      if (wait) player.update(0, input.state, T);
      while (released.length) {
        const rel = released.shift()!;
        const q = releaseQuality(rel.deg);
        if (!rel.manual || rel.time < 0.3) continue;
        if (q > 0.05) goodRelease(q);
        else if (rel.time > 0.45) {
          if (!tried && phase === "dusk") say("Let go as the line turns gold", 3.5);
          tried = true;
        }
      }
      const mode = player.mode;
      // Keep to the avenue: the street is the path, and a new player should not have to steer.
      if ((mode === "swing" || mode === "air") && !input.steering && p.z < START.z + 40 && input.lookIdle > 0.8) {
        const off = AVE - p.x;
        const want = THREE.MathUtils.clamp(off * 0.7, -18, 18);
        if (Math.abs(off) > 3) player.vel.x += (want - player.vel.x) * Math.min(1, (Math.abs(off) > 18 ? 3 : 1.3) * dt);
        if (p.z > LAMP.z + 80 && player.vel.z > -22 && input.state.held.has("swing")) player.vel.z -= 16 * dt;
        // High over the roofs there is nothing to hold and nothing to see: come back down.
        if (p.y > 68) player.vel.y -= Math.min(22, (p.y - 68) * 0.9) * dt;
      }
      // Holding on the ground with nothing in reach: hop, and the line finds a wall on the way up.
      groundHold = input.state.held.has("swing") && mode === "ground" ? groundHold + dt : 0;
      if (groundHold > 0.3) {
        groundHold = 0;
        player.push(flat.set(Math.sin(rig.yaw) * 12, 17, Math.cos(rig.yaw) * 12));
      }
      const anchor = player.swingAnchor;
      if (mode === "swing" && anchor && (prevMode !== "swing" || anchor.distanceToSquared(prevAnchor) > 1)) {
        audio?.catchNote();
        sparks.burst(anchor, 10, 9, dark > 0.5 ? sparks.colors.gold : WHITE_LIGHT, 0.5);
        prevAnchor.copy(anchor);
        pastDeg = -90;
      }
      prevMode = mode;
      charge = mode === "ground" ? Math.max(0, charge - dt) : Math.min(1, charge + dt / 8);
      const q = mode === "swing" && input.state.held.has("swing") ? releaseQuality(pastDeg) : 0;
      if (q > 0.3 && !pinged) {
        audio?.cue();
        pinged = true;
      } else if (q === 0) pinged = false;
      cue = q;
      line?.setCue(cue);
      if (p.y < 2.5 && mode !== "ground") player.vel.y = Math.max(player.vel.y, 0);
    }

    // --- picture ---
    const title = phase === "wait";
    rig.update(real, player, true, input.lookIdle, input.steering, false);
    // Closer than the old game's camera, so the hero and the lamp are something to look at.
    view.camera.position.lerp(flat.set(p.x, p.y + 1.5, p.z), 0.18);
    // While the dark comes, the camera lifts to see it run down the avenue.
    const lift = phase === "blackout" ? THREE.MathUtils.smootherstep(T - phaseAt, 0, 0.9) * THREE.MathUtils.clamp((edge + 0.9) / 0.9, 0, 1) : 0;
    if (lift > 0) blackoutCamera(lift);
    const opening = title || waiting || (phase === "finale" && home) ? 1 : 1 - THREE.MathUtils.smootherstep(T - (launched < 0 ? started : launched), 0, 1.1);
    if (opening > 0) openingCamera(opening);
    focus.copy(p);
    if (phase === "finale") {
      finaleCamera(since);
      if (since > 0.6 && since < 10) focus.set(AVE, 0, LAMP.z + 200);
    }
    // A narrow screen: in the blackout, turn so the figure never sits out at the edge.
    if ((phase === "blackout" || phase === "dark") && window.innerWidth < window.innerHeight) keepNear(p, phase === "blackout" ? Math.min(1, since / 0.5) : 1);
    look.hero.root.visible = true;
    look.update(real, T, charge, cue, dark, view.camera);
    POWER.uPLamp.value.set(p.x, p.y + 0.5, p.z, dark * (1 + 0.5 * charge));
    lamp.update(real, T, lampDead);
    view.setSpeed(frozen ? 0 : player.vel.length());
    view.frame(T, focus);
    city.setCarObstacle(p.x, p.z, player.grounded, p.y - R);
    city.updateTraffic(real * timeScale);
    city.update(real * timeScale, T);
    // Now and then a mote drifts up from a woken street.
    if (phase === "dark" || phase === "free") {
      for (let i = 0; i < 3; i++) {
        const x = p.x + (Math.random() - 0.5) * 50;
        const z = p.z + Math.random() * -130;
        if (phase === "free" || isWoken(x, z)) sparks.add(x, Math.random() * 30, z, 0, 1 + Math.random() * 2, 0, sparks.colors.amber, T, 3 + Math.random() * 3, 0.3, -0.15);
      }
    }
    const front = (T - POWER.uPCut.value.z) * POWER.uPCut.value.w;
    if (phase === "blackout" && front > 20 && edge > -0.3) {
      for (let i = 0; i < 3; i++) {
        const a = (Math.random() - 0.5) * Math.min(2.4, 220 / front);
        flat.set(LAMP.x + Math.sin(a) * front, 4 + Math.random() * 55, LAMP.z + Math.cos(a) * front);
        if (flat.distanceToSquared(view.camera.position) > 8100) sparks.burst(flat, 6, 22, ARC, 2.6); // none in the lens
      }
    }
    sparks.update(T);
    stars.update(T, phase === "wait" || phase === "dusk" ? 0 : night, view.renderer.getPixelRatio());
    audio?.update(frozen ? 0 : player.vel.length(), powered ? (phase === "wait" ? 0.6 : 1) : 0);
    view.render();
    input.endFrame();

    // --- words ---
    const showTitle = (phase === "finale" && since > 2.6) || (phase === "free" && since < 4);
    const text = phase === "wait" ? (coarse || input.touch ? "Hold to swing" : "Hold the mouse to swing") : waiting && since > 3 ? "Hold to swing the lit city" : T < chipUntil ? chip : null;
    const again = phase === "free" && since > 4;
    const key = `${text}|${showTitle}|${again}`;
    if (key !== hudKey) {
      hudKey = key;
      onHud({ chip: text, title: showTitle, again });
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    try {
      step(now);
    } catch (e) {
      const key = e instanceof Error ? (e.stack ?? e.message) : String(e);
      if (!logged.has(key) && logged.size < 20) {
        logged.add(key);
        console.error(e);
      }
      input.endFrame();
      view.render();
    }
  };
  raf = requestAnimationFrame(frame);

  if (process.env.NODE_ENV !== "production") {
    (window as unknown as { __wake?: unknown }).__wake = {
      player,
      rig,
      view,
      city,
      input,
      get state() {
        return { phase, T, since: T - phaseAt, run: started < 0 ? 0 : T - started, goodCount, cue, pastDeg, charge, dark, clock };
      },
    };
  }

  return {
    restart,
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      input.dispose();
      audio?.dispose();
      player.dispose();
      view.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of m.material ? ([] as THREE.Material[]).concat(m.material) : []) mat.dispose();
      });
      glow.dispose();
      view.dispose();
    },
  };
}
