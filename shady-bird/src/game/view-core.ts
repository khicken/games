import * as THREE from "three";
import { COLORS, type Look } from "../shared/contracts";
import { solidOf, type Solid } from "../shared/physics";
import type { Bird, CreateBird, CreateFeathers, MapScene, Quality, View, ViewFrame } from "./contracts";
import { createFx, createMarkers } from "./view-fx";
import { createLabels } from "./view-labels";
import { createPost } from "./view-post";
import { createSight } from "./view-sight";

const PRESET = {
  low: { ratio: 1.5, shadow: 1024, mask: 256, tilt: 0 },
  high: { ratio: 1.75, shadow: 2048, mask: 512, tilt: 0.0065 }, // tilt: blur radius as a part of the height
} as const;
const PITCH = THREE.MathUtils.degToRad(52);
const SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
const FOV = 40;
const DIST = 17;
const FOLLOW = 0.08; // s
const FADE = 0.08; // s
const SHADOW_HALF = 23; // m around the player
const LEVELS = 4; // 1 and 2 lower the pixel ratio, 3 the shadows, 4 the preset

type Slot = { bird: Bird; root: THREE.Group; look: Look; spirit: boolean; show: number; seen: boolean; used: boolean };
type Pile = { slot: number; look: Look; f: ReturnType<CreateFeathers>; show: number; used: boolean };
export type ViewStats = { fps: number; level: number; ratio: number; sightPoints: number; calls: number; triangles: number; ready: boolean };
export type ViewWithStats = View & { readonly stats: ViewStats; adaptive: boolean };

const sameLook = (a: Look, b: Look) => a.color === b.color && a.hat === b.hat;

export function createViewWith(canvas: HTMLCanvasElement, q: Quality, createBird: CreateBird, createFeathers: CreateFeathers): ViewWithStats {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  const post = createPost(renderer);
  const labels = createLabels(canvas);
  const fx = createFx();
  const marks = createMarkers();
  const sight = createSight();

  const scene = new THREE.Scene();
  const fog = new THREE.Fog("#1c2033", 30, 90);
  scene.fog = fog;
  const background = new THREE.Color("#1c2033");
  scene.background = background;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 2, 160);
  camera.rotation.set(-PITCH, 0, 0);
  const hemi = new THREE.HemisphereLight("#ffffff", "#4a4038", 1);
  const sun = new THREE.DirectionalLight("#ffffff", 2);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -SHADOW_HALF;
  sc.right = sc.top = SHADOW_HALF;
  sc.near = 1;
  sc.far = 110;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 2.2;
  scene.add(hemi, sun, sun.target, fx.mesh);
  // Light axes for the texel snap. The sun stands in the south-west, so the faces that the camera sees are lit.
  const sunDir = new THREE.Vector3(-0.62, 1, 0.42).normalize();
  const lightX = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize();
  const lightY = new THREE.Vector3().crossVectors(sunDir, lightX);

  // The own bird shows through a wall that hides it: a flat stippled shape, drawn only where something is in front.
  const hint = new THREE.Scene();
  const hintPlane = { value: new THREE.Vector4() };
  const hintMat = new THREE.MeshBasicMaterial({ color: "#dfe8ff", fog: false, depthWrite: false, depthFunc: THREE.GreaterDepth });
  hintMat.onBeforeCompile = (sh) => {
    sh.uniforms.uPlane = hintPlane;
    // Push each point along its view ray to an upright plane just south of the bird, so the bird does not count as its own cover.
    sh.vertexShader = "uniform vec4 uPlane;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\ngl_Position = projectionMatrix * vec4(mvPosition.xyz * uPlane.w / dot(uPlane.xyz, mvPosition.xyz), 1.0);");
    sh.fragmentShader = sh.fragmentShader.replace("void main() {", "void main() {\nif (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) > 0.5) discard;");
  };
  hint.overrideMaterial = hintMat;
  hint.matrixWorldAutoUpdate = false;
  const at = new THREE.Vector3(), south = new THREE.Vector3();
  function drawHint(f: ViewFrame) {
    for (let i = 0; i < f.birds.length; i++) {
      const root = f.birds[i].me ? birds[f.birds[i].slot]?.root : undefined;
      if (!root) continue;
      at.set(root.position.x, 0, root.position.z + 0.5).applyMatrix4(camera.matrixWorldInverse);
      south.set(0, 0, 1).transformDirection(camera.matrixWorldInverse);
      hintPlane.value.set(south.x, south.y, south.z, south.dot(at));
      hint.children[0] = root; // borrowed, the root stays in the main scene
      renderer.autoClear = false;
      renderer.render(hint, camera);
      renderer.autoClear = true;
      hint.children.length = 0;
      return;
    }
  }

  let quality = q;
  let level = 0;
  let ratio = 1;
  let width = 1, height = 1;
  let map: Solid | null = null;
  let world: MapScene | null = null;
  let keyLight = 2, dimmed = 1;
  let ready = false, lost = false, dead = false, resized = false;
  let load = 0;
  let trouble: "dim" | "crisis" | null = null;
  let frame = 0;
  const birds: (Slot | undefined)[] = [];
  const piles: Pile[] = [];

  // Camera state
  let dist = DIST;
  let cx = 0, cz = 0, cvx = 0, cvz = 0; // follow point and its speed
  let lastX = 0, lastZ = 0, vx = 0, vz = 0, fresh = true;
  let shaking = 0;
  let radius = 9, open = 0;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  // Frame rate
  let fps = 60, last = 0, slow = 0, good = 0, raisedAt = -1e9, ceiling = 0;
  const stats: ViewStats = { fps: 60, level: 0, ratio: 1, sightPoints: 0, calls: 0, triangles: 0, ready: false };

  function apply() {
    const p = PRESET[level >= 4 ? "low" : quality];
    const css = Math.min(devicePixelRatio || 1, p.ratio);
    ratio = css * (level >= 2 ? 0.65 : level >= 1 ? 0.8 : 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    post.size(Math.max(1, Math.floor(width * ratio)), Math.max(1, Math.floor(height * ratio)), p.tilt);
    post.maskSize(p.mask);
    const size = level >= 3 ? p.shadow / 2 : p.shadow;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    sun.shadow.normalBias = 0.03 * (2048 / size);
    const aspect = width / height;
    dist = DIST * Math.max(1, Math.pow(1.35 / aspect, 0.55));
    camera.aspect = aspect;
    camera.near = dist * 0.3;
    camera.far = dist + 90;
    camera.updateProjectionMatrix();
    fog.near = dist + 12;
    fog.far = dist + 70;
  }
  function resize() {
    resized = false;
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    labels.resize();
    apply();
  }

  function adapt(now: number) {
    const ms = now - last;
    last = now;
    if (ms > 250 || ms <= 0 || document.hidden) { slow = good = 0; return; }
    fps += (1000 / ms - fps) * Math.min(1, ms / 500);
    if (!self.adaptive || !ready) return;
    if (fps < 55) { slow += ms; good = 0; } else { slow = 0; good = fps > 58 ? good + ms : 0; }
    if (slow > 3000 && level < LEVELS) {
      // A step up that fails at once is not tried again.
      if (now - raisedAt < 15000) ceiling = level + 1;
      level++;
      slow = 0;
      apply();
    } else if (good > 25000 && level > ceiling) {
      level--;
      good = 0;
      raisedAt = now;
      apply();
    }
  }

  // Compile for the HDR target: the program key depends on the active render target.
  async function warm(id: number) {
    ready = false;
    const bird = createBird({ color: 0, hat: "cap" });
    const pile = createFeathers({ color: 0, hat: "none" });
    const extra = new THREE.Group();
    extra.add(bird.root, pile.root);
    scene.add(extra);
    fx.mesh.visible = true;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(post.scene);
    let done: Promise<unknown> = Promise.resolve();
    try { done = renderer.compileAsync(scene, camera); } catch {}
    renderer.setRenderTarget(before);
    // A driver that never reports back must not hold the match.
    await Promise.race([done.catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
    scene.remove(extra);
    bird.dispose();
    pile.dispose();
    if (id === load && !dead) ready = true;
  }

  function dropActors() {
    for (let i = 0; i < birds.length; i++) {
      const s = birds[i];
      if (s) { scene.remove(s.root); s.bird.dispose(); birds[i] = undefined; }
      labels.hide(i);
    }
    for (const p of piles) { scene.remove(p.f.root); p.f.dispose(); }
    piles.length = 0;
  }

  // True when a part of the bird can be seen: the center, or a side.
  function inSight(x: number, z: number, mx: number, mz: number) {
    if (Math.hypot(x - mx, z - mz) > radius) return false;
    if (sight.sees(x, z)) return true;
    const dx = x - mx, dz = z - mz;
    const k = 0.28 / Math.max(1e-3, Math.hypot(dx, dz));
    return sight.sees(x - dz * k, z + dx * k) || sight.sees(x + dz * k, z - dx * k);
  }

  function updateBirds(dt: number, t: number, f: ViewFrame) {
    for (let i = 0; i < birds.length; i++) if (birds[i]) birds[i]!.used = false;
    for (let i = 0; i < f.birds.length; i++) {
      const b = f.birds[i];
      let s = birds[b.slot];
      if (!s) {
        const bird = createBird(b.look);
        const root = new THREE.Group();
        root.add(bird.root);
        scene.add(root);
        s = birds[b.slot] = { bird, root, look: { ...b.look }, spirit: false, show: 0, seen: false, used: true };
      }
      s.used = true;
      if (!sameLook(s.look, b.look)) { s.look.color = b.look.color; s.look.hat = b.look.hat; s.bird.setLook(s.look); }
      if (s.spirit !== b.spirit) { s.spirit = b.spirit; s.bird.setSpirit(b.spirit); }
      s.seen = b.me || f.unlimited || inSight(b.x, b.z, f.me.x, f.me.z);
      s.root.position.set(b.x, 0, b.z);
      s.root.rotation.y = b.yaw;
      s.show = THREE.MathUtils.clamp(s.show + (s.seen ? dt : -dt) / FADE, 0, 1);
      if (s.show > 0) s.bird.update(dt, t, b.speed);
      labels.set(b.slot, b.busy ? `${b.name} 🔨` : b.name, b.x, 1.45, b.z, b.me, b.mate, s.show * (b.spirit ? 0.6 : 1), camera);
    }
    for (let i = 0; i < birds.length; i++) {
      const s = birds[i];
      if (!s) continue;
      if (!s.used) { s.show = Math.max(0, s.show - dt / FADE); labels.hide(i); }
      s.root.visible = s.show > 0;
      s.root.scale.setScalar(Math.max(0.001, s.show));
    }
  }

  function updatePiles(dt: number, f: ViewFrame) {
    for (const p of piles) p.used = false;
    for (let i = 0; i < f.bodies.length; i++) {
      const b = f.bodies[i];
      let p: Pile | undefined;
      for (const k of piles) if (k.slot === b.slot) p = k;
      if (!p) {
        p = { slot: b.slot, look: b.look, f: createFeathers(b.look), show: 0, used: true };
        scene.add(p.f.root);
        piles.push(p);
      }
      p.used = true;
      p.f.root.position.set(b.x, 0, b.z);
      const seen = f.unlimited || inSight(b.x, b.z, f.me.x, f.me.z);
      p.show = THREE.MathUtils.clamp(p.show + (seen ? dt : -dt) / FADE, 0, 1);
      p.f.root.visible = p.show > 0;
      p.f.root.scale.setScalar(Math.max(0.001, p.show));
      if (seen) p.f.update(dt);
    }
    for (let i = piles.length - 1; i >= 0; i--) {
      const p = piles[i];
      if (p.used) continue;
      scene.remove(p.f.root);
      p.f.dispose();
      piles.splice(i, 1);
    }
  }

  function moveCamera(dt: number, t: number, x: number, z: number) {
    const jump = Math.hypot(x - lastX, z - lastZ);
    if (fresh || jump > 6) {
      cx = x; cz = z; cvx = cvz = vx = vz = 0;
      fresh = false;
    } else if (dt > 0) {
      const k = 1 - Math.exp(-dt / 0.14);
      const cap = jump > 1 ? 0 : 1; // a short teleport is not speed
      vx += ((x - lastX) / dt * cap - vx) * k;
      vz += ((z - lastZ) / dt * cap - vz) * k;
      // Critically damped spring, exact for any dt. The look-ahead is longer than the lag, so the view leads a little.
      const w = 2 / FOLLOW, e = Math.exp(-w * dt);
      const gx = x + vx * (FOLLOW + 0.09), gz = z + vz * (FOLLOW + 0.09);
      let d = cx - gx, a = (cvx + w * d) * dt;
      cvx = (cvx - w * a) * e; cx = gx + (d + a) * e;
      d = cz - gz; a = (cvz + w * d) * dt;
      cvz = (cvz - w * a) * e; cz = gz + (d + a) * e;
    }
    lastX = x; lastZ = z;
    shaking = Math.max(0, shaking - dt * 2.2);
    const s = calm.matches ? 0 : shaking * shaking * 0.5;
    camera.position.set(cx + Math.sin(t * 71) * s, 0.4 + dist * SIN + Math.sin(t * 83 + 1) * s, cz + dist * COS);
    camera.rotation.z = Math.sin(t * 59 + 2) * s * 0.03;
    camera.updateMatrixWorld();

    // Move the shadow camera in whole texels, so that shadow edges do not swim.
    const texel = (SHADOW_HALF * 2) / sun.shadow.mapSize.x;
    const gz = cz - 3; // the camera sees more ground in the north
    const lx = cx * lightX.x + gz * lightX.z, ly = cx * lightY.x + gz * lightY.z;
    const ox = Math.round(lx / texel) * texel - lx, oy = Math.round(ly / texel) * texel - ly;
    sun.target.position.set(cx, 0, gz).addScaledVector(lightX, ox).addScaledVector(lightY, oy);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 55);
    sun.target.updateMatrixWorld();
  }

  function draw(dt: number, t: number, f: ViewFrame) {
    if (resized) resize();
    moveCamera(dt, t, f.me.x, f.me.z);
    radius += (f.vision - radius) * (1 - Math.exp(-dt / 0.22));
    open = THREE.MathUtils.clamp(open + (f.unlimited ? dt : -dt) / 0.35, 0, 1);
    if (map) sight.compute(map.boxes, f.me.x, f.me.z, Math.min(13.5, radius + 0.5));
    if (f.trouble !== trouble) { trouble = f.trouble; world?.setTrouble(trouble); }
    dimmed += ((trouble === "dim" ? 0.5 : 1) - dimmed) * (1 - Math.exp(-dt / 0.3));
    sun.intensity = keyLight * dimmed;
    world?.update(dt, t, f.me);
    updateBirds(dt, t, f);
    updatePiles(dt, f);
    fx.update(dt);

    let best = 1e9, ax = 0, az = 0;
    for (let i = 0; i < f.markers.length; i++) {
      const m = f.markers[i];
      if (m.kind !== "fix") continue;
      const d = Math.hypot(m.x - f.me.x, m.z - f.me.z);
      if (d < best) { best = d; ax = m.x; az = m.z; }
    }
    // An emergency comes before the next job.
    const job = best < 1e9 ? null : f.next;
    labels.arrow(job ? "job" : best < 1e9 ? "fix" : null, job?.x ?? ax, job?.z ?? az, f.me.x, f.me.z, SIN, t, camera);

    renderer.info.reset();
    renderer.shadowMap.needsUpdate = !sun.shadow.map || level < 3 || (frame & 1) === 0;
    renderer.autoClear = true;
    renderer.setRenderTarget(post.scene);
    renderer.render(scene, camera);
    drawHint(f);
    stats.calls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
    post.run(camera, sight, f.me.x, f.me.z, radius, open);
    marks.update(f.markers, t, camera, width, height);
    if (f.markers.length) {
      renderer.autoClear = false;
      renderer.render(marks.scene, camera);
      renderer.autoClear = true;
    }
    frame++;
  }

  const onLost = (e: Event) => { e.preventDefault(); lost = true; };
  const onRestored = () => {
    lost = false;
    sun.shadow.map = null;
    resize();
    void warm(++load);
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  const watch = new ResizeObserver(() => { resized = true; });
  watch.observe(canvas);

  let warned = false;
  const self: ViewWithStats = {
    adaptive: true,
    get fps() { return fps; },
    get stats() {
      stats.fps = fps; stats.level = level; stats.ratio = ratio; stats.sightPoints = sight.count; stats.ready = ready;
      return stats;
    },
    loadMap(def, build) {
      if (world) { scene.remove(world.root); world.dispose(); }
      dropActors();
      map = solidOf(def);
      world = build(def, quality);
      scene.add(world.root);
      const s = world.sky;
      background.set(s.background);
      fog.color.set(s.fog);
      sun.color.set(s.key);
      keyLight = s.keyIntensity;
      hemi.color.set(s.ambient);
      hemi.groundColor.set(s.ambient).lerp(new THREE.Color("#6b4a35"), 0.6).multiplyScalar(0.55);
      hemi.intensity = s.ambientIntensity;
      trouble = null;
      fresh = true;
      void warm(++load);
    },
    render(dt, t, f) {
      if (dead) return;
      adapt(performance.now());
      if (lost || !ready) return;
      try { draw(Math.min(dt, 1 / 20), t, f); } catch (e) {
        // One bad frame must not stop the game.
        if (!warned) { warned = true; console.error("view: frame failed", e); }
        renderer.setRenderTarget(null);
        renderer.autoClear = true;
      }
    },
    act(slot, a) {
      const s = birds[slot];
      // A bird out of sight does not move, so a reaction of the moment would play late.
      if (s && (s.show > 0 || (a !== "startle" && a !== "flap"))) s.bird.play(a);
    },
    puff(x, z, kind) {
      if (open < 0.5 && map && !inSight(x, z, lastX, lastZ)) return;
      tint.set(kind === "sparkle" ? "#ffd97a" : "#e9edf2");
      if (kind === "feathers") {
        // The feathers take the color of the nearest bird.
        let best = 1.2;
        for (const s of birds) {
          if (!s?.used) continue;
          const d = Math.hypot(s.root.position.x - x, s.root.position.z - z);
          if (d < best) { best = d; tint.set(COLORS[s.look.color]?.body ?? "#e9edf2"); }
        }
      }
      fx.puff(x, z, kind, tint);
    },
    shake(amount) { shaking = Math.min(1, shaking + amount); },
    resize() { resized = true; },
    setQuality(next) {
      if (next === quality) return;
      quality = next;
      level = ceiling = 0;
      slow = good = 0;
      apply();
    },
    dispose() {
      if (dead) return;
      dead = true;
      load++;
      watch.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      dropActors();
      if (world) { scene.remove(world.root); world.dispose(); }
      sun.shadow.map?.dispose();
      sun.dispose();
      hemi.dispose();
      hintMat.dispose();
      fx.dispose();
      marks.dispose();
      labels.dispose();
      post.dispose();
      // No forceContextLoss here: Strict Mode mounts again on the same canvas.
      renderer.dispose();
    },
  };
  resize();
  return self;
}
const tint = new THREE.Color();
