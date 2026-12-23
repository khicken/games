import * as THREE from "three";
import { createHoops } from "./arena-hoop";
import { createClimbAudio } from "./climb-audio";
import {
  CHALK_Y, FIRST_FLOORS, FLOOR, GRACE, ceilingFloors, cleanWindow, climbY, judge, knockTimes, topTime, type Release,
} from "./climb-rules";
import { createClimbScene } from "./climb-scene";
import type { Btn, InputFrame, Settings, TeamData } from "./contracts";
import { COURT, MAX_FRAME_DT, SIM_DT } from "./contracts";
import { ALL_TEAMS } from "./data";
import { createInput } from "./input";
import { createPlayers } from "./players";
import { createRender, type RenderPlus } from "./render";
import { createSim } from "./sim";

// The climb: hold shoot by the rim to keep rising, let go to slam. The prototype's own loop. Walking and dribbling are
// the game's own practice sim; from takeoff to landing this file moves the player.
// Everything for it lives in climb*.ts(x): delete those, the switch in page.tsx and the `solo` flag in players.ts.

const RIM = COURT.rimX;
const RANGE = 5.2; // m from the rim where holding shoot takes off
const SPAWN = { x: RIM - 4.2, y: 0, z: -0.7 };

type State = "ground" | "rise" | "slam" | "hang" | "fall" | "down";

/** One invented player in the game's own athlete shape. */
function blockTeam(): TeamData {
  const base = ALL_TEAMS[0];
  const model = base.players.reduce((a, b) => (b.ratings.vertical > a.ratings.vertical ? b : a));
  const kid = (i: number) => ({
    ...model, id: `block-${i}`, first: "", last: "", jersey: i + 1, jersey00: false, heightIn: 77, weightLb: 195, skin: 0.55,
    hair: "short" as const, beard: false, headband: true, starter: true, out: undefined,
  });
  return { ...base, abbr: "BLK", city: "", name: "", primary: "#ff5a1f", secondary: "#14161c", accent: "#ff5a1f", players: [0, 1, 2, 3, 4].map(kid) };
}

const ss = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface ClimbHooks {
  /** The one line on screen ("" hides it). */
  line(text: string): void;
  /** Esc / Start: leave for the usual menu. */
  exit(): void;
}

export function startClimb(canvas: HTMLCanvasElement, settings: Settings, hooks: ClimbHooks): () => void {
  const quality = settings.quality;
  const render = createRender(canvas, quality) as RenderPlus;
  const { scene, camera } = render;
  // night: no arena rig, just a low moon that throws his shadow up the wall, the lamp (in the scene) and his own light
  for (const s of render.lights.fill) scene.remove(s, s.target);
  render.lights.hemi.color.set("#8ea0d8");
  render.lights.hemi.groundColor.set("#241a14");
  render.lights.hemi.intensity = 0.65;
  const key = render.lights.key;
  key.color.set("#dfe6ff");
  key.intensity = 1.5;
  key.position.set(-8, 17, -9);
  key.target.position.set(14, 7, 0);
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -15;
  sc.right = sc.top = 15;
  sc.near = 1;
  sc.far = 60;
  sc.updateProjectionMatrix();
  scene.environmentIntensity = 0.12;
  const own = new THREE.PointLight("#ffe2c4", 26, 7, 1.6);
  scene.add(own);
  camera.near = 0.3;
  camera.far = 700;

  const team = blockTeam();
  const world = createClimbScene(scene);
  const hoops = createHoops(team, team, true);
  // one court, one rim: the basket behind the camera goes (its group and net are added first)
  hoops.group.children[0].visible = hoops.group.children[1].visible = false;
  scene.add(hoops.group);
  const players = createPlayers(scene, quality, true);
  players.setEnv(render.envMap);
  players.setTeams(team, team);
  const sim = createSim({ home: team, away: team, userTeam: 0, mode: "practice", settings });
  sim.begin();
  sim.debugGive(0, SPAWN);
  // the sim carries five a side: the other four wait far behind the camera, and only he is drawn
  for (let i = 1; i < 5; i++) sim.players[i].pos.set(-13, 0, -7 + i * 2.8);
  const p = sim.players[0];
  p.facing = Math.PI / 2;
  const ball = sim.ball;
  const solo = [p];
  let time = 0;
  const view = {
    get state() { return sim.state; },
    ball,
    players: solo,
    teams: sim.teams,
    userTeam: sim.userTeam,
    userSlot: sim.userSlot,
    get time() { return time; },
    difficulty: sim.difficulty,
    mode: sim.mode,
    dir: sim.dir,
    shotChance: sim.shotChance,
    mates: sim.mates,
  };

  const input = createInput(canvas);
  input.setVibration(settings.vibration);
  const audio = createClimbAudio(settings.master * settings.sfx);

  // burst of grit: sparks at the rim, dust off the floor
  const GRIT = 90;
  const gritGeo = new THREE.BufferGeometry();
  const gritPos = new Float32Array(GRIT * 3);
  const gritVel = new Float32Array(GRIT * 3);
  gritGeo.setAttribute("position", new THREE.BufferAttribute(gritPos, 3));
  const gritMat = new THREE.PointsMaterial({ size: 0.07, transparent: true, depthWrite: false, opacity: 0 });
  const grit = new THREE.Points(gritGeo, gritMat);
  grit.frustumCulled = false;
  scene.add(grit);
  function burst(x: number, y: number, z: number, speed: number, up: number, color: string) {
    gritMat.color.set(color);
    gritMat.opacity = 1;
    for (let i = 0; i < GRIT; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      gritPos.set([x, y, z], i * 3);
      gritVel.set([Math.cos(a) * v, Math.random() * up, Math.sin(a) * v], i * 3);
    }
  }

  // ---- the one button ------------------------------------------------------------------------------------------------
  const JUMP_KEYS = new Set(["KeyJ", "Space"]);
  const keys = new Set<string>();
  let padHeld = false;
  let pressAt = -1e9;
  let relAt = -1e9;
  let armed = false; // a press not yet spent on a takeoff
  const press = (at: number) => {
    pressAt = at;
    armed = true;
    audio.unlock();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    audio.unlock();
    if (!JUMP_KEYS.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (!keys.size && !padHeld) press(e.timeStamp);
    keys.add(e.code);
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (keys.delete(e.code) && !keys.size && !padHeld) relAt = e.timeStamp;
  };
  const onBlur = () => {
    if (keys.size || padHeld) relAt = performance.now();
    keys.clear();
    padHeld = false;
  };
  function pollPad(now: number) {
    let held = false;
    for (const g of navigator.getGamepads?.() ?? []) if (g?.buttons[0]?.pressed || g?.buttons[2]?.pressed) held = true;
    if (held !== padHeld && !keys.size) {
      if (held) press(now);
      else relAt = now;
    }
    padHeld = held;
  }
  const onPointer = () => audio.unlock();
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("pointerdown", onPointer);
  const onResize = () => render.resize();
  window.addEventListener("resize", onResize);

  // walking uses the game's own frame with every button but the stick taken out
  const dead: Btn = { down: false, pressed: false, released: false, held: 0 };
  let walk: InputFrame | null = null;

  // ---- the climb -----------------------------------------------------------------------------------------------------
  let state: State = "ground";
  let st = 0; // s in this state
  let first = true; // the first jump cannot fail and reaches the roof
  let streak = 0;
  let falls = 0;
  let best = 0;
  let jumps = 0;
  let slams = 0;
  // this jump
  let H = 0;
  let T = 1;
  let clean = 0.25;
  let knocks: number[] = [];
  let knockN = 0;
  let t0 = 0; // wall clock ms of the takeoff
  // the let-go cue: 0 until the window opens, then he snaps to full cock and light bursts behind him
  let pop = 0;
  let cue = 0; // brightness of the burst; over 1 is its opening punch
  let late = 0; // 0..1 through the grace, past the top
  const chest = new THREE.Vector3();
  const rimCool = new THREE.Color(0.95, 1.2, 1.75);
  const rimGold = new THREE.Color(3.2, 2.1, 0.6);
  const rimRed = new THREE.Color(3.2, 0.35, 0.15);
  const lightWarm = new THREE.Color("#ffe2c4");
  const lightGold = new THREE.Color("#ffc24a");
  const lightRed = new THREE.Color("#ff4a30");
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  let P0 = 0.34;
  let slamDur = 0.5;
  let release: Release = "early";
  let vy = 0;
  let marking = false;
  let farT = 0;
  const ballVel = new THREE.Vector3();
  const ballFrom = new THREE.Vector3();
  const shift = new THREE.Vector3();
  const rimTop = new THREE.Vector3(RIM, COURT.rimHeight + 0.22, 0);
  const jointAt = (bone: number, out: THREE.Vector3) => players.jointPos(0, bone, out);

  /** The ball in his hand: k 0 gathered at the chest, 1 cocked back overhead. */
  function carry(k: number, out: THREE.Vector3) {
    const fx = Math.sin(p.facing);
    const fz = Math.cos(p.facing);
    const ahead = THREE.MathUtils.lerp(0.34, -0.16, k);
    return out.set(
      p.pos.x + fx * ahead - fz * 0.2,
      p.pos.y + THREE.MathUtils.lerp(p.height * 0.7, p.reach + 0.08, k),
      p.pos.z + fz * ahead + fx * 0.2,
    );
  }

  function setState(s: State) {
    state = s;
    st = 0;
  }

  function takeoff(now: number, sprintHeld: number) {
    farT = 0;
    const speed = Math.hypot(p.vel.x, p.vel.z);
    const sprint = state === "ground" && sprintHeld > 0.5 && speed > p.maxSpeed * 0.7 && p.vel.x > 0;
    const floors = first ? FIRST_FLOORS : ceilingFloors(sprint, streak);
    H = floors * FLOOR;
    T = topTime(floors);
    clean = cleanWindow(falls);
    knocks = knockTimes(T, clean);
    knockN = 0;
    pop = cue = late = 0;
    // a press on this very frame counts from the button, not from the frame
    t0 = now - pressAt < 100 ? pressAt : now;
    armed = false;
    jumps++;
    from.set(p.pos.x, 0, p.pos.z);
    to.set(RIM - 0.75, 0, THREE.MathUtils.clamp(p.pos.z * 0.35, -1.1, 1.1));
    setState("rise");
    p.action = "dunk";
    p.dunkStyle = "oneHand";
    p.actionDur = 1;
    p.actionT = 0;
    p.actionP = 0.34;
    p.actionSide = 1;
    p.vel.set(0, 0, 0);
    p.facing = Math.PI / 2 + 0.45; // a three-quarter back view: arm, ball and legs stay apart
    p.hasBall = true;
    ball.holder = 0;
    ball.mode = "held";
    world.fade();
    audio.takeoff();
  }

  function slam(kind: Release) {
    release = kind;
    from.copy(p.pos);
    to.set(RIM - 0.46, Math.max(0.2, COURT.rimHeight + 0.28 - p.reach), 0);
    P0 = p.actionP;
    ballFrom.copy(ball.pos);
    slamDur = Math.max(0.36, 0.16 + Math.sqrt((2 * Math.max(0.2, from.y - to.y)) / 70));
    // his best height goes up on the wall, in this pose
    if (from.y > best + 0.1 && from.y > 1) {
      best = from.y;
      marking = true;
    }
    setState("slam");
  }

  function impact() {
    const height = from.y;
    const good = release === "clean";
    streak = good ? streak + 1 : 0;
    falls = 0;
    slams++;
    if (first && height >= 0.8 * H) first = false;
    audio.slam(height, good);
    hoops.netKick(1, 1, "dunk");
    hoops.rimHit(1, 1);
    render.flash("#ffe9c8", 0.04 + height * 0.004);
    shake = 0.15 + height * 0.025;
    burst(RIM - 0.2, COURT.rimHeight, 0, 4, 3, "#ffd9a0");
    world.cheer(Math.min(1, height / 14));
    ball.holder = -1;
    ball.mode = "loose";
    p.hasBall = false;
    ball.pos.set(RIM, COURT.rimHeight + 0.1, 0);
    ballVel.set(-0.5, -5, 0.3);
    if (good && height >= CHALK_Y - 0.3) {
      // higher than the figure on the tank: it comes off the wall
      world.wipe();
      world.cheer(1);
      render.flash("#ffd0e6", 0.14);
    }
    setState("hang");
  }

  function fall() {
    falls++;
    streak = 0;
    vy = 0;
    setState("fall");
    p.action = "fall";
    p.actionT = 0;
    p.actionP = 0.16;
    world.dark();
  }

  function land() {
    setState("ground");
    p.action = "idle";
    p.actionDur = p.actionT = p.actionP = 0;
    p.pos.y = 0;
    sim.debugGive(0, { x: p.pos.x, y: 0, z: p.pos.z });
    p.facing = Math.PI / 2;
  }

  // ---- camera: low behind him, the rim always in the bottom of the frame ---------------------------------------------
  const TOP_X = 17.5; // the depth the top of the frame is aimed at: the tank
  const camPos = new THREE.Vector3();
  let pitch = 0;
  let fov = 55;
  let shake = 0;
  let cut = true;
  let push = 0; // 0 the whole wall, 1 in close on the slam
  function aim(dt: number) {
    const h = p.pos.y;
    const want = state === "slam" || state === "hang" ? 1 : 0;
    push += (want - push) * (1 - Math.exp(-dt * (want > push ? 8 : 3)));
    const dist = THREE.MathUtils.lerp(12.6 + 3 * ss(0, CHALK_Y, h), 9.6, push);
    const cx = p.pos.x - dist;
    // low at first so the wall towers; past the fourth floor it comes up level with him and the city opens behind
    const cy = 2.5 + h * 0.22 + ss(6, 14, h) * h * 0.66;
    const cz = p.pos.z * 0.6;
    const top = Math.atan2(THREE.MathUtils.lerp(Math.max(21.4, h + 4.6), Math.max(11.5, h + 3.5), push) - cy, TOP_X - cx);
    const rim = Math.atan2(THREE.MathUtils.lerp(0.4, 1.9, ss(0, 4, h)) - cy, RIM - cx);
    const feet = Math.atan2(h - 0.9 - cy, p.pos.x - cx);
    const bottom = Math.min(rim, feet) - 0.03;
    const k = cut ? 1 : 1 - Math.exp(-dt * (state === "fall" || state === "slam" ? 14 : 7));
    cut = false;
    camPos.x += (cx - camPos.x) * k;
    camPos.y += (cy - camPos.y) * k;
    camPos.z += (cz - camPos.z) * k;
    pitch += ((top + bottom) / 2 - pitch) * k;
    fov += (THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(top - bottom), 40, 70) - fov) * k;
    shake *= Math.exp(-dt * 6);
    camera.position.set(camPos.x, camPos.y + Math.sin(time * 71) * shake * 0.25, camPos.z + Math.sin(time * 53) * shake * 0.25);
    camera.rotation.set(pitch, -Math.PI / 2, 0, "YXZ");
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // too late: he turns over in the air, about the hips
  let body: THREE.Object3D | undefined;
  let tilt = 0;
  function tumble(dt: number) {
    body ??= scene.getObjectByName(`0:${team.players[p.rosterIndex].id}:${team.abbr}`);
    if (!body) return;
    if (state === "fall") tilt += dt * 2.6 * Math.min(1, st * 4);
    else tilt = 0;
    body.rotation.x = -tilt;
    body.position.y += 1 - Math.cos(tilt);
    body.position.z += Math.sin(tilt);
  }

  let raf = 0;
  let last = performance.now();
  let acc = 0;
  let line = "";
  let leaving = false;

  function frame() {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(MAX_FRAME_DT, (now - last) / 1000);
    last = now;
    time += dt;
    st += dt;
    const f = input.read(dt);
    if (f.pause.released && !leaving) {
      leaving = true;
      hooks.exit();
      return;
    }
    pollPad(now);

    const near = Math.hypot(RIM - p.pos.x, p.pos.z) <= RANGE;
    // a press waits for him to get up or into range, but a tap let go long ago is forgotten
    if (armed && relAt > pressAt && now - relAt > 150) armed = false;
    if (armed && (state === "ground" || (state === "down" && st > 0.25))) {
      if (near) takeoff(now, f.sprint);
      else if (relAt > pressAt) {
        armed = false;
        farT = 1.5; // pressed from too far out
      }
    }
    farT = Math.max(0, farT - dt);

    if (state === "ground") {
      walk = Object.assign(walk ?? ({} as InputFrame), f);
      walk.shoot = walk.pass = walk.bounce = walk.lob = walk.screen = walk.icon = walk.post = dead;
      walk.iconPick = -1;
      walk.any = walk.skipKey = false;
      if (keys.has("Space")) walk.flick = false;
      walk.moveWorld.set(f.move.y, 0, f.move.x).multiplyScalar(f.move.mag);
      walk.flickWorld.set(walk.flick ? f.flickDir.y : 0, 0, walk.flick ? f.flickDir.x : 0);
      sim.control(walk);
      acc += dt;
      while (acc >= SIM_DT) {
        for (const e of sim.step(SIM_DT)) {
          if (e.type === "dribble") audio.dribble(e.strength);
          else if (e.type === "squeak") audio.squeak();
        }
        acc -= SIM_DT;
      }
      p.pos.x = THREE.MathUtils.clamp(p.pos.x, -1, RIM + 0.1); // never behind the board
      p.pos.z = THREE.MathUtils.clamp(p.pos.z, -8, 8);
    } else if (state === "rise") {
      const t = (now - t0) / 1000;
      p.actionT += dt;
      if (relAt > pressAt) slam(judge((relAt - t0) / 1000, T, clean));
      else if (t > T + GRACE) {
        if (first) slam("early");
        else fall();
      } else {
        while (knockN < knocks.length && t >= knocks[knockN]) {
          const y = climbY(knocks[knockN], T, H);
          const isTop = knockN === knocks.length - 1;
          if (isTop) world.top(y + 1.2, p.pos.z);
          else world.knock(y + 1.2, p.pos.z, knockN);
          audio.knock(Math.floor(y / FLOOR), isTop);
          knockN++;
        }
        const w = ss(0, 0.5, t);
        p.pos.x = THREE.MathUtils.lerp(from.x, to.x, w);
        p.pos.z = THREE.MathUtils.lerp(from.z, to.z, w);
        p.pos.y = climbY(t, T, H);
        // gathered all the way up; the arm whips back the moment he should let go
        if (knockN === knocks.length) {
          if (pop === 0) cue = 1.5;
          pop = Math.min(1, pop + dt / 0.06);
          cue = Math.max(1, cue - dt * 4);
          late = ss(T, T + GRACE * 0.6, t);
        }
        p.actionP = 0.34 + 0.03 * Math.min(1, t / T) + 0.13 * pop;
      }
    } else if (state === "slam") {
      const u = Math.min(1, st / slamDur);
      p.actionT += dt;
      p.pos.lerpVectors(from, to, u * u * (3 - 2 * u));
      p.pos.y = from.y + (to.y - from.y) * u * u + Math.sin(Math.PI * u) * (from.y < 2 ? 0.55 : 0.1);
      p.actionP = u < 0.65 ? THREE.MathUtils.lerp(P0, 0.5, u / 0.65) : THREE.MathUtils.lerp(0.5, 0.62, (u - 0.65) / 0.35);
      if (u >= 1) impact();
    } else if (state === "hang") {
      p.actionT += dt;
      if (st < 0.45) p.actionP = 0.62 + 0.17 * (st / 0.45);
      else {
        const u = Math.min(1, (st - 0.45) / 0.22);
        p.pos.y = to.y * (1 - u * u);
        p.actionP = 0.8 + 0.17 * u;
        if (u >= 1) {
          audio.squeak();
          land();
        }
      }
    } else if (state === "fall") {
      p.actionT += dt;
      vy -= 28 * dt;
      p.pos.y = Math.max(0, p.pos.y + vy * dt);
      p.pos.x -= 0.5 * dt;
      if (p.pos.y === 0) {
        setState("down");
        audio.thud();
        shake = 0.7;
        burst(p.pos.x, 0.08, p.pos.z, 3.5, 1.2, "#8a8478");
      }
    } else {
      p.actionT += dt;
      p.actionP = 0.3 + 0.7 * Math.min(1, st / 0.8);
      if (st >= 0.8) land();
    }

    // the ball: in his hands through the climb and the fall, on its own after the slam
    if (state === "rise") carry(0.08 * Math.min(1, (now - t0) / 1000 / T) + 0.92 * pop, ball.pos);
    else if (state === "slam") {
      // down onto the rim with him
      const u = Math.min(1, st / slamDur);
      ball.pos.lerpVectors(ballFrom, rimTop, ss(0.55, 1, u));
      ball.pos.addScaledVector(shift.subVectors(p.pos, from), 1 - ss(0.55, 1, u));
    } else if (state === "fall" || state === "down") ball.pos.set(p.pos.x + 0.32, p.pos.y + 0.75, p.pos.z);
    else if (state === "hang") {
      ballVel.y -= 9.81 * dt;
      ball.pos.addScaledVector(ballVel, dt);
      if (ball.pos.y < COURT.ballR && ballVel.y < 0) {
        ball.pos.y = COURT.ballR;
        ballVel.y *= -0.7;
        audio.dribble(0.8);
      }
    }

    players.update(dt, view);
    tumble(dt);
    if (marking) {
      marking = false;
      world.mark(jointAt, p.pos, players.ball.position);
    }
    hoops.update(dt, view, time);
    world.update(dt, time);
    world.hold(input.device === "pad" ? "HOLD X" : "HOLD J", SPAWN.x - 1.5, SPAWN.z);
    own.position.set(p.pos.x - 2.2, p.pos.y + 2.6, p.pos.z - 1.6);
    // a clean slam keeps a little of the light on the way down
    if (state !== "rise") cue = state === "slam" && release === "clean" ? Math.max(0, Math.min(1, cue) - dt * 1.6) : Math.max(0, cue - dt * 8);
    const lit = Math.min(1, cue);
    own.intensity = 26 + 50 * lit;
    own.color.lerpColors(lightWarm, late > 0.5 ? lightRed : lightGold, lit);
    players.rimLight.lerpColors(rimCool, late > 0.5 ? rimRed : rimGold, lit);

    if (gritMat.opacity > 0) {
      for (let i = 0; i < GRIT * 3; i += 3) {
        gritVel[i + 1] -= 7 * dt;
        for (let k = 0; k < 3; k++) gritPos[i + k] += gritVel[i + k] * dt;
      }
      gritMat.opacity = Math.max(0, gritMat.opacity - dt * 1.4);
      gritGeo.attributes.position.needsUpdate = true;
    }

    aim(dt);
    const air = state === "ground" || state === "down" ? 0 : state === "slam" || state === "hang" ? 1 : ss(0.2, 1.6, p.pos.y);
    chest.set(p.pos.x, p.pos.y + p.height * 0.62, p.pos.z);
    world.behind(camera.position, chest, players.ball.position, air * 0.9, cue, late);
    render.render(dt);

    const button = input.device === "pad" ? "X" : "J";
    const text = farT > 0 ? "Get closer to the rim" : slams > 0 ? "" : audio.blocked && input.device === "pad" ? "Hold X · click once for sound" : `Hold ${button} to jump, let go to slam`;
    if (text !== line) hooks.line((line = text));
  }

  raf = requestAnimationFrame(frame);

  // dev-only handle for test scripts
  if (process.env.NODE_ENV !== "production")
    (window as unknown as { __climb: unknown }).__climb = {
      get s() {
        return {
          state, st, streak, falls, best, first, jumps, slams, H, T, clean, release, knockN, knocks,
          t: (performance.now() - t0) / 1000, x: p.pos.x, y: p.pos.y, z: p.pos.z, ball: [ball.pos.x, ball.pos.y, ball.pos.z],
        };
      },
      render,
      scene,
    };

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("pointerdown", onPointer);
    window.removeEventListener("resize", onResize);
    input.dispose();
    audio.dispose();
    sim.dispose();
    players.dispose();
    scene.remove(hoops.group, grit, own);
    hoops.dispose();
    world.dispose();
    gritGeo.dispose();
    gritMat.dispose();
    render.dispose();
  };
}
