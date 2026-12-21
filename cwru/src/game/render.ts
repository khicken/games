// Renderer, camera, sky, sun/moon light, fog, environment lighting, precipitation and post.
// Time of day uses the real sun position over Cleveland for today's date; weather changes sky, fog, light,
// snow cover and particles. Every heavy setting lives in the QUALITY table.
// Look: warm key sun, cool blue sky fill (so shadows read blue, not black), aerial haze toward the horizon,
// and a gentle painterly grade (split tone, saturation, soft bloom) on presets with post.

import * as THREE from "three";
import type { Quality, Render, Weather } from "./contracts";
import { ENV } from "./render-env";
import { createCuller } from "./render-cull";
import { lampsOn, setLampLight } from "./render-lamps";
import { POCKET_Y } from "./interiors-build";
import { createPost, type Post } from "./render-post";
import { createPrecip } from "./render-weather";
import { createSkyDome, skyPalette, sunDirection, type SkyPalette } from "./render-sky";

// One table for every heavy setting. post = HDR target + grade pass, msaa = samples on that target,
// bloom = soft glow on lamps/windows/sun, ao = SSAO taps (0 = off), reflect = planar lagoon mirror, grass = instanced tuft grid side (0 = none), grassSpacing in m.
// shadowEvery = redraw the shadow map every n-th frame, lean = cheaper post (packed HDR target, bloom from a smaller copy),
// steam = roof vents with winter plumes (0 = none; world-steam.ts, one draw call of soft transparent puffs).
export const QUALITY: Record<
  Quality,
  { pixelRatio: number; shadow: number; shadowRange: number; fogNear: number; fogFar: number; particles: number; shadows: boolean; post: boolean; msaa: number; bloom: boolean; ao: number; reflect: boolean; grass: number; grassSpacing: number; shadowEvery: number; lean: boolean; steam: number }
> = {
  low: { pixelRatio: 1, shadow: 1024, shadowRange: 45, fogNear: 70, fogFar: 420, particles: 1500, shadows: true, post: false, msaa: 0, bloom: false, ao: 0, reflect: false, grass: 0, grassSpacing: 0.6, shadowEvery: 2, lean: true, steam: 0 },
  medium: { pixelRatio: 1.25, shadow: 2048, shadowRange: 65, fogNear: 110, fogFar: 700, particles: 4000, shadows: true, post: true, msaa: 2, bloom: true, ao: 8, reflect: false, grass: 150, grassSpacing: 0.4, shadowEvery: 2, lean: true, steam: 12 },
  high: { pixelRatio: 1.5, shadow: 2048, shadowRange: 85, fogNear: 140, fogFar: 950, particles: 8000, shadows: true, post: true, msaa: 4, bloom: true, ao: 12, reflect: true, grass: 200, grassSpacing: 0.34, shadowEvery: 1, lean: false, steam: 26 },
  ultra: { pixelRatio: 2, shadow: 4096, shadowRange: 110, fogNear: 180, fogFar: 1250, particles: 14000, shadows: true, post: true, msaa: 4, bloom: true, ao: 16, reflect: true, grass: 260, grassSpacing: 0.3, shadowEvery: 1, lean: false, steam: 26 },
};

const MAX_PARTICLES = 14000;

// Adaptive resolution: when frames stay slow, the picture is drawn smaller and scaled up, a step at a time
// (plus half-rate shadows, and no AO at the last step); when there is room again it steps back up.
const SCALES = [1, 0.85, 0.72, 0.6];
const SLOW_MS = 21; // slower than this (48 fps) steps down
const FAST_MS = 17.6; // a locked 60 steps back up

export interface RenderExtra {
  /** Current hours (0..24) and weather, for HUD/debug. */
  readonly hours: number;
  readonly weather: Weather;
  /** Override the calendar date used for the sun position (defaults to today). */
  setDate(d: Date): void;
  /** Snow cover target override (0..1) independent of weather, or null to follow weather. */
  setSnowCover(v: number | null): void;
  /** Feed the real time between two frames (ms); keeps the frame rate up by lowering the resolution. */
  pace(ms: number): void;
  /** Adaptive resolution step in use (0 = full). */
  readonly paceLevel: number;
}

export function createRender(canvas: HTMLCanvasElement, quality: Quality): Render & RenderExtra {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !QUALITY[quality].post /* post has its own MSAA target */, powerPreference: "high-performance", stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // post renders several passes per frame: count the whole frame, reset in render()
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.15, 5000);
  camera.position.set(0, 2, 6);
  scene.fog = new THREE.Fog(0xb0c4d8, 100, 800);

  const sky = createSkyDome();
  scene.add(sky.mesh);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x4a4036, 0.5);
  scene.add(hemi);

  const precip = createPrecip(MAX_PARTICLES);
  scene.add(precip.points);

  // Environment map from the sky (reflections on water, glass and a soft fill everywhere).
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(sky.mesh.geometry, sky.mesh.material);
  envSky.scale.setScalar(50);
  envScene.add(envSky);
  // The real sky is half hidden by trees, walls and ground, which a bare dome leaves out: a grey veil over it stands
  // in for them, or everything in shade takes the zenith's blue (navy asphalt, purple brick).
  const envVeil = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  envVeil.renderOrder = 1;
  envScene.add(envVeil);
  let envRT: THREE.WebGLRenderTarget | null = null;
  let envSunY = -9, envWeather = "", envTimer = 0;

  const culler = createCuller(renderer, scene, camera);

  let q = QUALITY[quality];
  let hours = 15.5;
  let weather: Weather = "clear";
  let date = new Date();
  let snowOverride: number | null = null, snowFloor = 0, wetFloor = 0;
  const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), lightDir = new THREE.Vector3();
  let pal: SkyPalette = skyPalette(new THREE.Vector3(0, 1, 0), "clear");
  let elapsed = 0;
  let fogNear0 = 100, fogFar0 = 800;
  let post: Post | null = null;
  let vw = 4, vh = 4;
  let level = 0; // index into SCALES
  let frame = 0;
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, q.pixelRatio) * SCALES[level];

  const applyQuality = () => {
    const pr = pixelRatio();
    renderer.setPixelRatio(pr);
    frame = 0; // a new shadow map is drawn on the next frame
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
    const r = q.shadowRange;
    const cam = sun.shadow.camera;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.near = 1;
    cam.far = 600;
    cam.updateProjectionMatrix();
    precip.setCount(weather === "snow" || weather === "rain" ? q.particles : 0);
    post?.dispose();
    post = q.post ? createPost(renderer, scene, camera, { msaa: q.msaa, bloom: q.bloom, ao: q.ao, lean: q.lean }) : null;
    post?.setSize(vw, vh, pr);
  };

  const recompute = () => {
    sunDirection(hours, date, sunDir);
    pal = skyPalette(sunDir, weather, pal);
    // moon: roughly opposite the sun, kept above the horizon at night
    moonDir.set(-sunDir.x * 0.7 + 0.2, Math.max(0.35, -sunDir.y * 0.8 + 0.3), -sunDir.z * 0.7 - 0.3).normalize();
    const f = scene.fog as THREE.Fog;
    const wf = weather === "snow" ? 0.42 : weather === "rain" ? 0.55 : weather === "cloudy" ? 0.85 : 1;
    fogNear0 = q.fogNear * wf;
    fogFar0 = q.fogFar * wf * (1 - pal.night * 0.2);
    f.near = fogNear0;
    f.far = fogFar0;
    f.color.copy(pal.fog);
    precip.setCount(weather === "snow" || weather === "rain" ? q.particles : 0);
    precip.uniforms.uRain.value = weather === "rain" ? 1 : 0;
  };

  applyQuality();
  recompute();

  // ---- adaptive resolution ----
  // Works on the median of ~2 s of frames. A step down that buys nothing means the processor, not the picture size,
  // is the limit: it is undone and not retried for a while. A step up that has to be taken back doubles the wait.
  const fixed = typeof location !== "undefined" && new URLSearchParams(location.search).get("dpr") === "fixed";
  const ring = new Float32Array(90), sorted = new Float32Array(90);
  let ringN = 0, ringMs = 0, skip = 3000, good = 0, downFrom = 0, hold = 0, upWait = 4, justUp = 0;
  const setLevel = (l: number) => {
    level = l;
    const pr = pixelRatio();
    renderer.setPixelRatio(pr);
    post?.setSize(vw, vh, pr);
    skip = 400; // ms: ignore the frames around the change
  };
  const pace = (ms: number) => {
    if (fixed || ms > 1000 || document.hidden) return;
    if (skip > 0) {
      skip -= ms;
      return;
    }
    ring[ringN++] = ms;
    ringMs += ms;
    if (ringN < 90 && (ringMs < 2000 || ringN < 10)) return;
    const n = ringN;
    sorted.set(ring);
    const med = sorted.subarray(0, n).sort()[n >> 1];
    const sec = ringMs / 1000;
    ringN = ringMs = 0;
    hold = Math.max(0, hold - sec);
    if (justUp > 0) {
      justUp--;
      if (med > SLOW_MS) {
        upWait = Math.min(64, upWait * 2);
        justUp = good = 0;
        setLevel(level + 1);
        return;
      }
    }
    if (downFrom > 0) {
      // did the last step down help?
      const helped = med < downFrom * 0.94;
      downFrom = 0;
      if (!helped) {
        setLevel(level - 1);
        hold = 45;
        return;
      }
    }
    if (med > SLOW_MS && level < SCALES.length - 1 && hold === 0) {
      downFrom = med;
      good = 0;
      setLevel(level + 1);
    } else if (med < FAST_MS && level > 0) {
      if (++good >= upWait) {
        good = 0;
        justUp = 2;
        setLevel(level - 1);
      }
    } else good = 0;
  };

  const _snap = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(), _fwd = new THREE.Vector3();
  const _rainCol = new THREE.Color(0.75, 0.8, 0.9);

  const api: Render & RenderExtra = {
    renderer,
    scene,
    camera,
    get night() {
      return pal.night;
    },
    get hours() {
      return hours;
    },
    get weather() {
      return weather;
    },
    pace,
    get paceLevel() {
      return level;
    },
    setQuality(nq) {
      q = QUALITY[nq];
      level = 0;
      hold = downFrom = justUp = good = 0;
      applyQuality();
      recompute();
    },
    setTime(h) {
      hours = ((h % 24) + 24) % 24;
      recompute();
    },
    setWeather(w) {
      weather = w;
      recompute();
    },
    setDate(d) {
      date = d;
      recompute();
    },
    setSnowCover(v) {
      snowOverride = v;
    },
    setGroundCover(s, w) {
      snowFloor = THREE.MathUtils.clamp(s, 0, 1);
      wetFloor = THREE.MathUtils.clamp(w, 0, 1);
    },
    update(dt, focus) {
      dt = Math.min(dt, 1 / 30);
      elapsed += dt;
      ENV.time.value = elapsed;
      // snow cover and wetness ease in/out
      const snowT = snowOverride ?? Math.max(snowFloor, weather === "snow" ? 1 : 0);
      const sv = ENV.snow.value;
      ENV.snow.value = sv + Math.sign(snowT - sv) * Math.min(Math.abs(snowT - sv), dt * (snowT > sv ? 0.35 : 0.25));
      const wetT = Math.max(wetFloor * (1 - ENV.snow.value), weather === "rain" ? 1 : 0);
      ENV.wet.value += (wetT - ENV.wet.value) * Math.min(1, dt * 0.4);
      ENV.night.value = pal.night;
      ENV.hours = hours;
      ENV.low = q === QUALITY.low;
      // Inside a building (the rooms sit far above campus) the hour outside changes nothing: rooms carry their own
      // baked light, so people get the same soft ceiling light and the picture keeps a neutral daytime grade.
      const inside = Math.abs(focus.y - POCKET_Y - 10) < 70;
      setLampLight(inside ? 0 : lampsOn(pal.night));
      ENV.reflect.value = q.reflect && q.post ? 1 : 0;
      const hazeT = weather === "clear" ? 0 : weather === "cloudy" ? 0.55 : weather === "rain" ? 0.85 : 0.92;
      ENV.haze.value += (hazeT - ENV.haze.value) * Math.min(1, dt * 0.5);
      ENV.fogColor.value.copy(pal.fog);
      ENV.camPos.value.copy(camera.position);
      // fog opens up as the camera climbs (aerial/map/title views) and stays tight at street level
      const fogK = Math.min(3.2, 1 + Math.max(0, camera.position.y - focus.y - 20) / 120);
      const fog = scene.fog as THREE.Fog;
      fog.near = inside ? 400 : fogNear0 * fogK;
      fog.far = inside ? 1200 : fogFar0 * fogK;

      // sun by day, moon by night (the key light never disappears: night stays readable)
      // each fades out before the other takes over, so the shadows never jump from one side to the other
      const useMoon = sunDir.y < 0;
      lightDir.copy(useMoon ? moonDir : sunDir);
      ENV.sunDir.value.copy(lightDir);
      sun.color.copy(pal.sun);
      sun.intensity = pal.sunI * (useMoon ? THREE.MathUtils.smoothstep(-sunDir.y, 0.02, 0.16) : THREE.MathUtils.smoothstep(sunDir.y, 0.0, 0.07));
      hemi.color.copy(pal.hemiSky);
      hemi.groundColor.copy(pal.hemiGround);
      hemi.intensity = pal.hemiI;
      scene.environmentIntensity = pal.env * (0.5 + 0.4 * pal.night);
      if (inside) {
        lightDir.set(0.25, 0.93, 0.27).normalize();
        sun.color.setRGB(1, 0.95, 0.88);
        sun.intensity = 1.1;
        hemi.color.setRGB(1, 0.97, 0.92);
        hemi.groundColor.setRGB(0.62, 0.56, 0.5);
        hemi.intensity = 1.7;
        scene.environmentIntensity = 0.2;
      }
      // Night gets only a small lift: the moonlit fill (render-sky) keeps it readable, and a big exposure push
      // also multiplied every lit window, lamp and sign into a white blowout. Snow is bright: pull it down a bit.
      // A low winter sun gives the ground little light, so the exposure opens up a bit then too, like a camera's.
      const low = 1 - THREE.MathUtils.smoothstep(sunDir.y, 0.05, 0.5);
      const exposure = inside ? 1.08 : 1.1 + low * 0.16 + pal.night * 0.08 + (weather === "snow" ? -0.16 * (1 - pal.night) : 0);
      renderer.toneMappingExposure = exposure;
      if (post) {
        const u = post.u;
        u.uExposure.value = exposure;
        // grade: photographic by day (near-neutral saturation, only a hint of cool shadow / warm highlight; the old
        // 1.16 saturation and strong blue shadows read as a cartoon next to campus photos), cooler at night, soft
        // in snow/overcast. Night values are unchanged from the lighting pass (e81ac67).
        const n = inside ? 0 : pal.night, grey = inside || weather === "clear" ? 0 : weather === "snow" ? 0.5 : 0.7;
        const gold = inside ? 0 : pal.gold;
        u.uSat.value = THREE.MathUtils.lerp(1.03 - grey * 0.14, 0.86, n);
        u.uWarm.value.setRGB(1.03 + gold * 0.05, 1.0, 0.95 - gold * 0.05).lerp(_rainCol.setRGB(1.04, 0.98, 0.9), n);
        u.uCool.value.setRGB(0.97 - n * 0.04, 0.985 - n * 0.005, 1.02 + n * 0.06);
        u.uContrast.value = 1.1 - grey * 0.04 + n * 0.03;
        u.uVignette.value = 0.14 + n * 0.04;
        u.uLift.value = 0.01 - n * 0.005;
        // contact shadows: full by day and under overcast (where they are most of the shading), softer at night
        post.setAO(level === SCALES.length - 1 ? 0 : 1 - n * 0.35);
        if (post.bloom) {
          // Threshold sits above sunlit snow / white stone (HDR ~1.3 at noon) so daylight never haloes; at night
          // only real light sources (lamp glass, lit windows) bloom, and softly, like a camera lens, not a fog.
          post.bloom.strength = 0.16 + n * 0.22;
          post.bloom.threshold = THREE.MathUtils.lerp(1.6, 0.9, n);
        }
      }

      // shadow camera follows the focus, snapped to whole texels in light space
      const r = q.shadowRange, texel = (2 * r) / q.shadow;
      _fwd.copy(lightDir).negate();
      _right.set(0, 1, 0).cross(_fwd);
      if (_right.lengthSq() < 1e-6) _right.set(1, 0, 0);
      _right.normalize();
      _up.copy(_fwd).cross(_right).normalize();
      const a = Math.round(focus.dot(_right) / texel) * texel, b = Math.round(focus.dot(_up) / texel) * texel, c = focus.dot(_fwd);
      _snap.copy(_right).multiplyScalar(a).addScaledVector(_up, b).addScaledVector(_fwd, c);
      sun.target.position.copy(_snap);
      sun.position.copy(_snap).addScaledVector(lightDir, 300);
      sun.target.updateMatrixWorld();
      const sv2 = culler.shadow;
      sv2.right.copy(_right);
      sv2.up.copy(_up);
      sv2.at.copy(focus);
      sv2.range = r;
      sv2.light.copy(lightDir);

      // sky uniforms
      const u = sky.uniforms;
      u.uZenith.value.copy(pal.zenith);
      u.uHorizon.value.copy(pal.horizon);
      u.uSunDir.value.copy(sunDir);
      u.uSunCol.value.copy(pal.sun);
      u.uMoonDir.value.copy(moonDir);
      u.uStars.value = pal.stars;
      u.uGlow.value.copy(pal.glow);
      u.uGlowK.value = pal.glowK;
      u.uNight.value = pal.night;
      u.uTime.value = elapsed;
      u.uCloud.value = weather === "clear" ? 0.42 : weather === "cloudy" ? 0.9 : 1.0;
      u.uOvercast.value = weather === "clear" ? 0 : 1;

      // precipitation
      const pu = precip.uniforms;
      pu.uTime.value = elapsed;
      pu.uCam.value.copy(camera.position);
      const want = weather === "snow" || weather === "rain" ? 1 : 0;
      pu.uAmount.value += (want - pu.uAmount.value) * Math.min(1, dt * 0.8);
      pu.uColor.value.setRGB(1, 1, 1).multiplyScalar(0.45 + 0.55 * (1 - pal.night));
      if (weather === "rain") pu.uColor.value.lerp(_rainCol.setRGB(0.75, 0.8, 0.9), 0.5);
      pu.uScale.value = renderer.domElement.height * 0.5;

      // environment map: refresh when the light changes noticeably
      envTimer -= dt;
      if (envTimer <= 0 && (Math.abs(sunDir.y - envSunY) > 0.015 || envWeather !== weather)) {
        envTimer = 0.5;
        envSunY = sunDir.y;
        envWeather = weather;
        const ev = 0.5 * (0.3 * pal.zenith.r + 0.55 * pal.zenith.g + 0.15 * pal.zenith.b) + 0.5 * (0.3 * pal.horizon.r + 0.55 * pal.horizon.g + 0.15 * pal.horizon.b);
        envVeil.material.color.setRGB(ev * 1.03, ev, ev * 0.95);
        const rt = pmrem.fromScene(envScene, 0.02, 0.1, 200);
        envRT?.dispose();
        envRT = rt;
        scene.environment = rt.texture;
      }
    },
    render() {
      sky.mesh.position.copy(camera.position);
      renderer.info.reset();
      const every = level > 0 ? 2 : q.shadowEvery;
      renderer.shadowMap.autoUpdate = false;
      if (frame++ % every === 0 || !sun.shadow.map) renderer.shadowMap.needsUpdate = true;
      // build every shader in the world early (the driver links them in the background), not when its first user comes into view
      const warm = frame === 4 || frame === 300;
      if (warm && !post) renderer.compile(scene, camera);
      if (post) post.render(1 / 60, warm);
      else renderer.render(scene, camera);
    },
    resize(w, h) {
      vw = Math.max(1, w);
      vh = Math.max(1, h);
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      post?.setSize(vw, vh, renderer.getPixelRatio());
    },
    dispose() {
      culler.dispose();
      post?.dispose();
      envRT?.dispose();
      envVeil.geometry.dispose();
      envVeil.material.dispose();
      pmrem.dispose();
      sky.dispose();
      precip.dispose();
      sun.shadow.map?.dispose();
      scene.environment = null;
      renderer.dispose();
    },
  };
  return api;
}
