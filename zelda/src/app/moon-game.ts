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
import { createMoonUniforms } from "./moon-glsl";
import { patchGround } from "./moon-ground";
import { createMoonInput, type MoonDevice } from "./moon-input";
import { createLife } from "./moon-life";
import { createRope } from "./moon-rope";
import { createSea } from "./moon-sea";
import { carveShelf } from "./moon-shelf";
import { SPAWN, VILLAGE, createWetField, newMoon, seaLevel, stepMoon } from "./moon-sim";
import { createMoonSky } from "./moon-sky";
import { createVillage } from "./moon-village";

// Moon prototype: its own small game. Own loop, no enemies, no quest, and it never touches the save.

export interface MoonUi {
  hint(show: boolean, device: MoonDevice): void;
  /** The speech bubble element; the loop moves it itself. */
  bubble: HTMLElement;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);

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
  render.setRenderScale(settings.renderScale * (low ? 0.82 : 1));
  render.resize();
  render.holdTime(0);
  render.setWeather("clear");
  const { scene, camera, look } = render;
  const terrain = createTerrain(scene, world, look, quality);
  const nature = createNature(scene, world, look, quality);

  const moonU = createMoonUniforms();
  patchGround(scene, moonU, low);
  const gameSea = scene.getObjectByName("sea");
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
  scene.add(sea.mesh, sky.sky, sky.group, village.group, life.group, rope.mesh);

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
  const floor = (x: number, z: number) => Math.max(world.heightAt(x, z), seaLevel(x, z, moon.wx, moon.wz) + 0.4);
  const panOf = (p: THREE.Vector3) => clamp(tmp.copy(p).project(camera).x, -1, 1);

  let raf = 0, last = 0, time = 0, acc = 0, wetAcc = 0;
  let wasHeld = false, haul = 0, camYaw = 0, out = 0, pull = 0, shake = 0, wrenYaw = 0, pvx = 0, pvz = 0;
  let pulled = 0, idle = 0, everOut = false, hintOn = false, hintDevice: MoonDevice = input.device;
  let bubbleT = 0;
  const bubbleAt = new THREE.Vector3();
  let frames = 0, work = 0;

  const step = (dt: number) => {
    time += dt;
    input.poll(dt, moon, camera);
    acc += dt;
    while (acc >= 1 / 120) {
      acc -= 1 / 120;
      stepMoon(moon, 1 / 120, input.held, input.tx, input.tz, time);
    }
    wetAcc += dt;
    if (wetAcc >= 0.05) {
      wet.update(wetAcc, moon.wx, moon.wz);
      wetAcc = 0;
      uploadWet();
    }
    const speed = Math.hypot(moon.vx, moon.vz);
    moonU.uMoonW.value.set(moon.wx, moon.wz, moon.wv, 0);
    moonU.uMoonPos.value.set(moon.x, moon.y, moon.z);
    moonU.uFlow.value += moon.wv * dt;

    // ---- Wren
    const gy = world.heightAt(SPAWN.x, SPAWN.z);
    const lvl = seaLevel(SPAWN.x, SPAWN.z, moon.wx, moon.wz);
    const floats = lvl - 1.05 > gy;
    const py = floats ? lvl - 1.05 + Math.sin(time * 1.7) * 0.06 : gy;
    player.pos.set(SPAWN.x, py, SPAWN.z);
    haul += ((input.held ? 1 : 0.35) - haul) * ease(dt, 6);
    const want = Math.atan2(moon.x - SPAWN.x, moon.z - SPAWN.z);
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

    // ---- the camera follows the moon with its head, never faster than a neck
    const az = Math.atan2(moon.x - SPAWN.x, moon.z - SPAWN.z);
    camYaw += (clamp(az * 0.47, -0.58, 0.58) - camYaw) * ease(dt, 1.5);
    const dry = clamp((-seaLevel(VILLAGE.x, VILLAGE.z, moon.wx, moon.wz) - 0.5) / 6, 0, 1);
    out += (dry - out) * ease(dt, 0.8);
    pull += ((input.held ? 1 : 0) - pull) * ease(dt, input.held ? 1.2 : 0.4);
    const tall = camera.aspect < 1;
    const dist = 8.4 + pull * 3.8 + out * 6 + (tall ? 5 : 0);
    const high = 3.1 + pull * 1.7 + out * 4.8 + (tall ? 2 : 0);
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    const side = tall ? 0.5 : 1.8;
    camera.position.set(SPAWN.x - sy * dist - cy * side, Math.max(py, 0) + high, SPAWN.z - cy * dist + sy * side);
    const shaky = settings.reduceMotion ? 0 : Math.min(1, speed / 55);
    shake = Math.max(0, shake - dt * 2.5);
    const amp = shaky * shaky * 0.07 + (settings.reduceMotion ? 0 : shake * 0.12);
    camera.position.x += Math.sin(time * 31) * amp;
    camera.position.y += Math.sin(time * 37 + 1) * amp;
    // pulled close, it looms: lift the eyes to keep it
    const pitch = 0.085 - out * 0.17 + clamp((665 - moon.z) / 45, 0, 1) * 0.11 * (1 - out);
    look_.set(camera.position.x + sy * Math.cos(pitch), camera.position.y + Math.sin(pitch), camera.position.z + cy * Math.cos(pitch));
    camera.lookAt(look_);
    const fov = tall ? 82 : 64 + pull * 2 - out * 6;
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
    centre.set(moon.x, moon.y, moon.z);
    sky.update(camera, centre, hand, moon.roll, moon.pitch, time, 1 + moonU.uSwell.value * 0.7 + moon.tension * 0.15);

    const grabbed = input.held && !wasHeld;
    const letGo = !input.held && wasHeld;
    wasHeld = input.held;
    const sag = input.held ? 4.5 - moon.tension * 4 : moon.freeT < 2.5 ? 8 : 2.2;
    ropeFrom.copy(hand);
    // nobody pulling: light creeps up the line from the hands, asking
    rope.update(dt, camera, ropeFrom, sky.anchor, sag, input.held ? moon.tension : 0, time, floor, input.held ? 0 : clamp(idle - 0.5, 0, 1));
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
      state: () => ({ ...moon, lamps: village.lampsOn, frames, work, time, held: input.held, device: input.device, camYaw, stats: render.stats() }),
    };
  }

  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener("visibilitychange", onHide);
    if (process.env.NODE_ENV !== "production") delete (window as unknown as { __moon?: unknown }).__moon;
    input.dispose();
    audio?.dispose();
    scene.remove(sea.mesh, sky.sky, sky.group, village.group, life.group, rope.mesh, wren.group);
    sea.dispose();
    sky.dispose();
    village.dispose();
    life.dispose();
    rope.dispose();
    wren.dispose();
    nature.dispose();
    terrain.dispose();
    for (const t of [moonU.uWet.value, moonU.uNoise.value]) t.dispose();
    render.dispose();
  };
}
