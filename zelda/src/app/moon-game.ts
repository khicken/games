import * as THREE from "three";
import { QUALITY, WORLD, type FrameCtx, type Quality } from "./contracts";
import { createNature } from "./nature";
import { createWrenModel, newAnimIn } from "./player-model";
import { createRender, detectQuality } from "./render";
import { HM_EXTRA_UNIFORMS } from "./render-look";
import { detectPlatform, newPlayerState, newQuest, readSettings } from "./state";
import { createTerrain } from "./terrain";
import { createWorld } from "./world";
import { createMoonAudio, type MoonAudio } from "./moon-audio";
import { LAMP_MAP, createMoonUniforms, paintLamps } from "./moon-glsl";
import { patchGround } from "./moon-ground";
import { createMoonInput, type MoonDevice } from "./moon-input";
import { createLife } from "./moon-life";
import { createRope } from "./moon-rope";
import { createSea } from "./moon-sea";
import { createShip } from "./moon-ship";
import { carveShelf } from "./moon-shelf";
import { BOUNDS, SEA, SPAWN, VILLAGE, createWetField, newMoon, resetTide, seaLevel, stepMoon, stepTide, tide } from "./moon-sim";
import { createMoonSky } from "./moon-sky";
import { ROAD_X, createVillage } from "./moon-village";

// Moon prototype: its own small game. Own loop, no enemies, no quest, and it never touches the save.

export interface MoonUi {
  hint(show: boolean, device: MoonDevice): void;
  /** The speech bubble element; the loop moves it itself. */
  bubble: HTMLElement;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);
const smooth = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
/** How far down the road she follows the water, m. */
const WALK = 15;

/** An upright phone sees a narrow slice: keep the moon inside it, and let a short drag do the whole job. */
function shapeSea(tall: boolean): void {
  SEA.r0 = tall ? 70 : 105;
  SEA.r1 = tall ? 96 : 195;
  BOUNDS.x0 = tall ? VILLAGE.x - 76 : -230;
  BOUNDS.x1 = tall ? VILLAGE.x + 76 : 150;
}

export function startMoon(canvas: HTMLCanvasElement, ui: MoonUi): () => void {
  const settings = readSettings();
  const platform = detectPlatform();
  const asked = new URLSearchParams(window.location.search).get("q");
  const quality: Quality = asked === "low" || asked === "medium" || asked === "high" || asked === "ultra" ? asked
    : settings.quality === "auto" ? detectQuality(platform) : settings.quality;
  const low = quality === "low";

  const world = createWorld(WORLD.seed);
  carveShelf(world);
  const render = createRender(canvas, quality);
  render.setDynamicRes(settings.dynamicRes, platform.targetFps);
  render.setFpsCap(settings.fpsCap);
  // the night's sea and wet ground cost more per pixel than the day does: fewer pixels on low keeps the frame as cheap
  render.setRenderScale(settings.renderScale * (low ? 0.69 : 1));
  render.resize();
  resetTide();
  shapeSea(canvas.clientHeight > canvas.clientWidth);
  render.holdTime(0);
  render.setWeather("clear");
  const { scene, camera, look } = render;
  const terrain = createTerrain(scene, world, look, quality);
  const nature = createNature(scene, world, look, quality);

  const moonU = createMoonUniforms();
  patchGround(scene, moonU, low);
  const gameSea = scene.getObjectByName("sea");
  // the lake and rivers are all inland, behind her: nothing of them shows from this shore, and they cost as much as anything
  const inland = scene.getObjectByName("inland-water");
  if (inland) inland.visible = false;
  const gameSky = scene.children.find((o) => o.renderOrder === -1000);
  if (gameSky) gameSky.visible = false;
  const sunLight = scene.children.find((o) => (o as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight | undefined;

  const terrainMesh = scene.getObjectByName("terrain")!.children.find((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material).name === "hm-terrain") as THREE.Mesh;
  const heightTex = (terrainMesh.material as THREE.ShaderMaterial).uniforms.uTHeight as { value: THREE.Texture };
  const sea = createSea(look, moonU, heightTex, low, camera.far);
  const sky = createMoonSky(moonU, low);
  const village = createVillage(world, look, moonU, low);
  const life = createLife(world, moonU, village.eaves, low);
  const rope = createRope(moonU, look.uniforms.uLanternPos as { value: THREE.Vector3 });
  const ship = createShip(world, look, moonU);
  scene.add(sea.mesh, sky.sky, sky.group, village.group, ship.group, life.group, rope.mesh);

  const wren = createWrenModel(look);
  wren.group.name = "wren";
  wren.setShadows(QUALITY[quality].shadow > 0);
  scene.add(wren.group);
  const anim = newAnimIn();

  const player = newPlayerState();
  const quest = newQuest();
  const moon = newMoon();
  const wet = createWetField();
  const wetTex = moonU.uWet.value;
  const uploadWet = () => {
    const data = wetTex.image.data as Uint16Array;
    for (let i = 0; i < wet.peak.length; i++) data[i] = THREE.DataUtils.toHalfFloat(wet.peak[i]);
    wetTex.needsUpdate = true;
  };
  uploadWet();
  const lampGround = new Float32Array(LAMP_MAP.n * LAMP_MAP.n);
  if (low) {
    for (let k = 0; k < lampGround.length; k++) lampGround[k] = world.heightAt(LAMP_MAP.x0 + (((k % LAMP_MAP.n) + 0.5) * LAMP_MAP.size) / LAMP_MAP.n, LAMP_MAP.z0 + ((Math.floor(k / LAMP_MAP.n) + 0.5) * LAMP_MAP.size) / LAMP_MAP.n);
  }

  const input = createMoonInput(canvas, platform.touch);
  let audio: MoonAudio | null = null;
  input.onGesture = () => {
    audio ??= createMoonAudio(settings.master * settings.sfx);
    audio?.resume();
  };

  const ctx = {
    dt: 0, realDt: 0, time: 0, world, player, enemies: [], env: render.env, quest, camera, cameraYaw: 0,
    fx: render.fx, quality: QUALITY[quality],
  } as unknown as FrameCtx;

  const U = look.uniforms as unknown as Record<string, { value: THREE.Color & THREE.Vector3 & THREE.Vector4 }>;
  const N = look.uniforms as unknown as Record<string, { value: number }>;
  const moonDir = new THREE.Vector3();
  const nightLight = () => {
    moonDir.set(moon.x - VILLAGE.x, moon.y, moon.z - VILLAGE.z).normalize();
    // true moonlight would leave every face the player sees in shade, so the key leans round toward the shore
    const key = U.uSunDir.value;
    key.set(moonDir.x * 1.2, 0.72, moonDir.z * 0.25 - 0.42).normalize();
    const swell = moonU.uSwell.value;
    U.uSunColor.value.setRGB(0.52, 0.68, 1.02).multiplyScalar(1.05 + swell * 0.25);
    U.uSkyColor.value.setRGB(0.12, 0.20, 0.42);
    U.uGroundColor.value.setRGB(0.04, 0.06, 0.12);
    U.uRimColor.value.setRGB(0.34, 0.48, 0.80);
    U.uFogColor.value.setRGB(0.030, 0.064, 0.135);
    N.uFogNear.value = low ? 190 : 260;
    N.uFogFar.value = camera.far * 1.02;
    U.uHmAmbSky.value.setRGB(0.105, 0.175, 0.36);
    U.uHmAmbGnd.value.setRGB(0.030, 0.050, 0.095);
    U.uHmShade.value.setRGB(0.20, 0.32, 0.66);
    U.uHmGlow.value.setRGB(0.07, 0.10, 0.19);
    U.uHmFogTint.value.setRGB(0.034, 0.070, 0.148);
    U.uHmFog.value.set(-7, 0.11, 0.0008, 0.4);
    U.uHmRegion.value.set(1, 1, 1, 1);
    HM_EXTRA_UNIFORMS.uHazeColor.value.setRGB(0.03, 0.05, 0.10);
    N.uRain.value = 0;
    U.uLanternColor.value.setRGB(1.0, 0.52, 0.18).multiplyScalar(0.9);
    const fog = scene.fog as THREE.Fog;
    fog.near = N.uFogNear.value;
    fog.far = N.uFogFar.value;
    if (sunLight) sunLight.position.copy(sunLight.target.position).addScaledVector(key, 200);
  };

  const hand = new THREE.Vector3(), ropeFrom = new THREE.Vector3(), centre = new THREE.Vector3(), tmp = new THREE.Vector3(), look_ = new THREE.Vector3();
  // the line drapes over whatever stands in its way, roofs too, and never runs through a wall
  const floor = (x: number, z: number) => {
    let y = Math.max(world.heightAt(x, z), seaLevel(x, z, moon.wx, moon.wz) + 0.4);
    const boxes = moonU.uBoxes.value, tops = moonU.uBoxTops.value;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (Math.abs(x - b.x) < b.z + 0.4 && Math.abs(z - b.y) < b.w + 0.4) y = Math.max(y, tops[i] + 0.4);
    }
    return y;
  };
  const panOf = (p: THREE.Vector3) => clamp(tmp.copy(p).project(camera).x, -1, 1);

  let raf = 0, last = 0, time = 0, acc = 0, wetAcc = 0;
  let wasHeld = false, haul = 0, camYaw = 0, out = 0, pull = 0, shake = 0, wrenYaw = 0, pvx = 0, pvz = 0;
  let pulled = 0, idle = 0, everOut = false, hintOn = false, hintDevice: MoonDevice = input.device;
  let bubbleT = 0;
  let walk = 0, walkV = 0, seen = false, dripAt = 0, shipWet = 0;
  const bubbleAt = new THREE.Vector3();
  let frames = 0, work = 0;

  const gave = () => {
    audio?.letGo();
    shake = 2.6;
    input.rumble(1);
    rope.pluck(0.5, 0, 5);
    const e = village.eaves;
    for (let i = 0; i < (low ? 14 : 34); i++) {
      const k = Math.floor(((i * 0.618) % 1) * (e.length / 3)) * 3;
      life.splash(e[k], e[k + 1], e[k + 2], low ? 10 : 22, 4.5);
    }
  };

  const step = (dt: number) => {
    time += dt;
    const tall = camera.aspect < 1;
    shapeSea(tall);
    moonU.uSeaR.value.set(SEA.r0, SEA.r1);
    input.poll(dt, moon, camera);
    acc += dt;
    let broke = false;
    while (acc >= 1 / 120) {
      acc -= 1 / 120;
      stepMoon(moon, 1 / 120, input.held, input.tx, input.tz, time);
      broke = stepTide(1 / 120, moon.wx, moon.wz) || broke;
    }
    if (broke) gave();
    moonU.uStrain.value = tide.strain;
    moonU.uBreak.value = tide.since;
    wetAcc += dt;
    if (wetAcc >= 0.05) {
      wet.update(wetAcc, moon.wx, moon.wz);
      wetAcc = 0;
      uploadWet();
      if (low) paintLamps(moonU.uLampMap.value, moonU.uLamps.value, lampGround);
    }
    const speed = Math.hypot(moon.vx, moon.vz);
    moonU.uMoonW.value.set(moon.wx, moon.wz, moon.wv, tide.g);
    moonU.uMoonPos.value.set(moon.x, moon.y, moon.z);
    moonU.uFlow.value += moon.wv * dt;

    // ---- Wren follows the water down into the village, and backs up the beach when it wants it back
    const dry = clamp((-seaLevel(VILLAGE.x, VILLAGE.z, moon.wx, moon.wz) - 0.5) / 6, 0, 1);
    // (once the ship is up she stays further back, to have the whole of it in view)
    const wantWalk = WALK * (ship.lift > 0 ? 0.55 : tall ? 0.8 : 1) * smooth((dry - 0.5) / 0.4);
    walkV += (clamp((wantWalk - walk) * 1.1, -7, 3.3) - walkV) * ease(dt, 2.5);
    walk += walkV * dt;
    const wz = SPAWN.z + walk, wx = SPAWN.x + (ROAD_X(wz) - SPAWN.x) * smooth(walk / 6);
    const gy = world.heightAt(wx, wz);
    const lvl = seaLevel(wx, wz, moon.wx, moon.wz);
    const floats = lvl - 1.05 > gy;
    const py = floats ? lvl - 1.05 + Math.sin(time * 1.7) * 0.06 : gy;
    player.pos.set(wx, py, wz);
    haul += ((input.held ? 1 : 0.35) - haul) * ease(dt, 6);
    const want = Math.atan2(moon.x - wx, moon.z - wz) * (1 - 0.75 * smooth(walkV / 1.6));
    anim.speed = Math.abs(walkV) < 0.15 ? 0 : Math.abs(walkV);
    const turn = (want - wrenYaw) * ease(dt, 3);
    wrenYaw += turn;
    wren.group.position.copy(player.pos);
    wren.group.rotation.y = wrenYaw;
    anim.time = time;
    anim.haul = haul;
    anim.wade = clamp((lvl - py) / 1.1, 0, 1);
    anim.turn = turn / Math.max(dt, 1e-3);
    anim.windX = U.uWind.value.x + (moon.vx * 0.08);
    anim.windZ = U.uWind.value.y + (moon.vz * 0.08);
    wren.setGroundOffset(gy - py);
    wren.update(anim, dt);
    player.lanternPos.copy(wren.lanternWorld);
    hand.copy(wren.handWorld).add(wren.bowHandWorld).multiplyScalar(0.5);

    // ---- the camera follows the moon with its head, never faster than a neck; as she walks in, it comes down to the doors
    const az = Math.atan2(moon.x - wx, moon.z - wz);
    const near = smooth(walk / (tall ? WALK * 0.8 : WALK)) * (ship.lift > 0 ? 0.6 : 1);
    const farYaw = clamp(az * (tall ? 0.8 : 0.47), -0.58, 0.58);
    const nearYaw = tall ? clamp(az * 0.8, -0.68, 0.68) : Math.sign(az) * clamp(Math.abs(az) - 0.62, 0, 0.55);
    camYaw += (farYaw + (nearYaw - farYaw) * near - camYaw) * ease(dt, 1.5);
    out += (dry - out) * ease(dt, 0.8);
    pull += ((input.held ? 1 : 0) - pull) * ease(dt, input.held ? 1.2 : 0.4);
    const farDist = 8.4 + pull * 3.8 + out * 4 + (tall ? 5 : 0);
    const farHigh = 3.1 + pull * 1.7 + out * 3.6 + (tall ? 2 : 0);
    const dist = farDist + ((tall ? 10 : 7.6) - farDist) * near;
    const high = farHigh + ((tall ? 5.4 : 3.9) - farHigh) * near;
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    const side = tall ? 0.5 : 1.8;
    const base = Math.max(py, 0) + (Math.max(py, lvl) - Math.max(py, 0)) * near;
    camera.position.set(wx - sy * dist - cy * side, base + high, wz - cy * dist + sy * side);
    const shaky = settings.reduceMotion ? 0 : Math.min(1, speed / 55);
    shake = Math.max(0, shake - dt * 2.5);
    const amp = shaky * shaky * 0.07 + (settings.reduceMotion ? 0 : shake * 0.12 + tide.strain * tide.strain * 0.05);
    camera.position.x += Math.sin(time * 31) * amp;
    camera.position.y += Math.sin(time * 37 + 1) * amp;
    // pulled close, it looms: lift the eyes to keep it
    const farPitch = 0.085 - out * 0.17 + clamp((665 - moon.z) / 45, 0, 1) * 0.11 * (1 - out);
    const pitch = farPitch + ((tall ? -0.02 : -0.035) - farPitch) * near;
    look_.set(camera.position.x + sy * Math.cos(pitch), camera.position.y + Math.sin(pitch), camera.position.z + cy * Math.cos(pitch));
    camera.lookAt(look_);
    const farFov = 64 + pull * 2 - out * 4;
    const fov = tall ? 82 : farFov + (60 - farFov) * near;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    // ---- the game's own world pieces, then the night laid over their light
    ctx.dt = dt;
    ctx.realDt = dt;
    ctx.time = time;
    ctx.cameraYaw = camYaw;
    camera.updateMatrixWorld();
    render.update(ctx);
    terrain.update(ctx);
    nature.update(ctx);
    if (gameSea) gameSea.visible = false;
    nightLight();

    // ---- ours
    village.update(dt, moon, wet, time);
    seen ||= village.lampsOn >= 5;
    if (ship.update(dt, moon, time, seen)) {
      audio?.ship(panOf(ship.group.position));
      input.rumble(1);
      shake = 1.6;
      shipWet = 1;
      for (const p of ship.rail) life.splash(p.x, p.y, p.z, low ? 10 : 24, 6);
    }
    // water running off her long after she is up
    if (shipWet > 0.05) {
      shipWet *= Math.exp(-dt / 7);
      dripAt += dt * (low ? 14 : 34) * shipWet;
      while (dripAt >= 1) {
        dripAt -= 1;
        const p = ship.rail[Math.floor(Math.random() * ship.rail.length)];
        life.splash(p.x, p.y, p.z, 3, 0.8);
      }
    }
    // held against the sea's grip, the moon shudders on its line and sinks into the pull
    const q = tide.strain * tide.strain;
    centre.set(moon.x + Math.sin(time * 27) * q * 0.7, moon.y - q * 3 + Math.sin(time * 33) * q * 0.5, moon.z);
    sky.update(camera, centre, hand, moon.roll, moon.pitch, time, 1 + moonU.uSwell.value * 0.7 + moon.tension * 0.15);

    const grabbed = input.held && !wasHeld;
    const letGo = !input.held && wasHeld;
    wasHeld = input.held;
    const taut = Math.max(moon.tension, tide.strain);
    const sag = input.held ? 4.5 - taut * 4.3 : moon.freeT < 2.5 ? 8 : 2.2;
    ropeFrom.copy(hand);
    // nobody pulling: light creeps up the line from the hands, asking
    rope.update(dt, camera, ropeFrom, sky.anchor, sag, input.held ? taut : 0, time, floor, input.held ? 0 : clamp(idle - 0.5, 0, 1));
    if (tide.strain > 0.25 && !tide.broke) {
      rope.pluck(0.3 + (time % 0.4), Math.sin(time * 40) * tide.strain * 0.25, 0);
      input.rumble(tide.strain * 0.6);
    }
    // the moon's jerks run down the rope
    const ax = (moon.vx - pvx) / Math.max(dt, 1e-3), az_ = (moon.vz - pvz) / Math.max(dt, 1e-3);
    pvx = moon.vx;
    pvz = moon.vz;
    if (input.held) rope.pluck(0.93, clamp((ax * cy - az_ * sy) * -dt * 0.09, -2, 2), 0);
    if (grabbed) {
      audio?.grab();
      shake = 1;
      input.rumble(0.9);
      rope.pluck(0.12, 0, 6);
      for (let i = 3; i < 40; i++) {
        rope.pointAt(i / 44, tmp);
        const s = seaLevel(tmp.x, tmp.z, moon.wx, moon.wz);
        if (tmp.y - s < 0.6 && world.heightAt(tmp.x, tmp.z) < s) life.splash(tmp.x, s, tmp.z, low ? 3 : 7, 2.5);
      }
    }
    if (letGo) audio?.release();
    life.update(dt, time, camera, canvas.height, moon, wet);
    if (input.held && speed > 5) input.rumble(0.08 + (speed / 58) * 0.55);

    for (const e of village.events) {
      if (e.type === "lamp") {
        if (e.on) audio?.lamp(e.n, panOf(e.pos));
        else audio?.lampOut(panOf(e.pos));
      } else if (e.type === "bell") audio?.bell(e.strength, panOf(e.pos));
      else if (e.type === "gulls") {
        audio?.gulls();
        life.burstGulls(e.pos);
      } else if (e.type === "splashdown") {
        const y = seaLevel(e.pos.x, e.pos.z, moon.wx, moon.wz);
        life.splash(e.pos.x, y, e.pos.z, low ? 16 : 40, 5);
        audio?.splash(0.8, panOf(e.pos));
      } else if (e.type === "shout") {
        ui.bubble.textContent = e.text;
        bubbleT = 3.4;
        audio?.shout(panOf(e.pos));
      } else if (e.type === "cheer") audio?.cheer(panOf(e.pos));
      else if (e.type === "finale") audio?.finale();
    }

    audio?.update(dt, {
      wv: moon.wv, mv: speed, tension: moon.tension, held: input.held, drained: dry,
      pan: clamp(-(az - camYaw) * 1.3, -1, 1), lamps: village.lampsOn, swell: moonU.uSwell.value,
      strain: tide.broke ? 0 : tide.strain,
    });

    // ---- the one hint, and her words
    if (input.held) pulled += dt;
    idle = input.held ? 0 : idle + dt;
    everOut ||= village.lampsOn >= 3;
    const show = time > 1.6 && !input.held && (pulled < 1.2 || (!everOut && idle > 9));
    if (show !== hintOn || input.device !== hintDevice) {
      hintOn = show;
      hintDevice = input.device;
      ui.hint(show, input.device);
    }
    if (bubbleT > 0) {
      bubbleT -= dt;
      bubbleAt.copy(village.woman);
      bubbleAt.y += 2.3;
      bubbleAt.project(camera);
      const onScreen = bubbleAt.z < 1;
      const x = clamp((bubbleAt.x * 0.5 + 0.5) * canvas.clientWidth, 90, canvas.clientWidth - 90);
      const y = clamp((0.5 - bubbleAt.y * 0.5) * canvas.clientHeight, 40, canvas.clientHeight - 90);
      ui.bubble.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%)`;
      ui.bubble.style.opacity = onScreen && bubbleT > 0 ? String(Math.min(1, bubbleT * 3)) : "0";
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!render.shouldRender(now, "play")) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    const t0 = performance.now();
    step(dt);
    render.render(ctx);
    work += (performance.now() - t0 - work) * 0.05;
    frames++;
  };
  raf = requestAnimationFrame(frame);

  const onHide = () => {
    last = 0;
    if (document.hidden) audio?.suspend();
    else audio?.resume();
  };
  document.addEventListener("visibilitychange", onHide);

  if (process.env.NODE_ENV !== "production") {
    (window as unknown as { __moon: unknown }).__moon = {
      moon,
      scene,
      render,
      hear: () => audio?.level(),
      state: () => ({ ...moon, ship: ship.lift, walk, g: tide.g, strain: tide.strain, broke: tide.broke, lamps: village.lampsOn, frames, work, time, held: input.held, device: input.device, camYaw, stats: render.stats() }),
    };
  }

  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener("visibilitychange", onHide);
    if (process.env.NODE_ENV !== "production") delete (window as unknown as { __moon?: unknown }).__moon;
    input.dispose();
    audio?.dispose();
    scene.remove(sea.mesh, sky.sky, sky.group, village.group, ship.group, life.group, rope.mesh, wren.group);
    ship.dispose();
    sea.dispose();
    sky.dispose();
    village.dispose();
    life.dispose();
    rope.dispose();
    wren.dispose();
    nature.dispose();
    terrain.dispose();
    for (const t of [moonU.uWet.value, moonU.uNoise.value, moonU.uLampMap.value]) t.dispose();
    render.dispose();
  };
}
