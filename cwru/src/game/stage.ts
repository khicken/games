// The campus stage: one canvas + renderer + world + buildings, shared by the title fly-over and the game, so Play
// walks into the campus that is already on screen instead of building a second one.
//
// Built in small steps (the page never freezes): geometry, then shaders (compiled in parallel by the driver while we
// wait), then a hidden warm-up that uploads a few meshes per step. Only then is there anything to look at, and from
// then on nothing has to compile or upload while the player watches.

import * as THREE from "three";
import { createBuildings } from "./buildings";
import type { Quality } from "./contracts";
import { CAMPUS } from "./data/campus";
import { packGeometry } from "./geo-pack";
import { pause, runSteps, setLoad } from "./loading";
import { createRender, QUALITY } from "./render";
import { createWorld } from "./world";

type BuiltWorld = ReturnType<typeof createWorld> extends Generator<unknown, infer R, unknown> ? R : never;
type BuiltBuildings = ReturnType<typeof createBuildings> extends Generator<unknown, infer R, unknown> ? R : never;

export interface Stage {
  canvas: HTMLCanvasElement;
  render: ReturnType<typeof createRender>;
  world: BuiltWorld;
  buildings: BuiltBuildings & { setSnow?(s: number): void };
  /** Preset the world was built for (the renderer itself can change preset later). */
  quality: Quality;
  /** Whose loop draws the stage right now. A loop that is no longer the owner must not draw. */
  owner: object | null;
  /** Put the canvas at the back of this element. */
  moveTo(host: HTMLElement): void;
  /** Remove everything a finished game session left behind. */
  reset(): void;
}

const GRACE_MS = 5000; // kept this long with no user: the title picks it up again after Leave

let cur: { quality: Quality; stage: Promise<Stage>; built: Stage | null; refs: number; timer: number; dead: boolean } | null = null;

/** Is a finished stage standing by for this preset? */
export const stageReady = (quality: Quality) => !!cur?.built && cur.quality === quality;

/**
 * Get the shared stage, building it if needed. `exact`: the world must be built for this preset (Play); otherwise any
 * existing stage is fine (the title). Returns the stage and a release function.
 */
export async function acquireStage(host: HTMLElement, quality: Quality, exact: boolean): Promise<{ stage: Stage; release(): void }> {
  if (cur && exact && cur.quality !== quality) {
    const old = cur;
    cur = null;
    old.dead = true;
    clearTimeout(old.timer);
    const s = await old.stage.catch(() => null);
    if (s) destroy(s);
  }
  if (!cur) {
    const e = { quality, stage: null as unknown as Promise<Stage>, built: null as Stage | null, refs: 0, timer: 0, dead: false };
    e.stage = build(host, quality);
    cur = e;
    e.stage.then(
      (s) => (e.built = s),
      () => {
        if (cur === e) cur = null;
      },
    );
  }
  const e = cur;
  e.refs++;
  clearTimeout(e.timer);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    if (--e.refs > 0 || e.dead) return;
    e.timer = window.setTimeout(() => {
      if (e.refs > 0 || e.dead) return;
      e.dead = true;
      if (cur === e) cur = null;
      void e.stage.then(destroy, () => {});
    }, GRACE_MS);
  };
  try {
    return { stage: await e.stage, release };
  } catch (err) {
    release();
    throw err;
  }
}

function destroy(s: Stage) {
  s.owner = null;
  s.buildings.dispose();
  s.world.dispose();
  s.render.dispose();
  s.render.renderer.forceContextLoss(); // frees textures cached at module level along with the context
  s.canvas.remove();
}

async function build(host: HTMLElement, quality: Quality): Promise<Stage> {
  setLoad(0.15, "Surveying campus", false, true);
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;opacity:0";
  canvas.tabIndex = 0;
  host.insertBefore(canvas, host.firstChild);
  const render = createRender(canvas, quality);
  render.resize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
  // geometry lives only on the GPU (geo-pack.ts), so a lost context cannot be rebuilt in place
  canvas.addEventListener("webglcontextrestored", () => location.reload());
  await pause();

  const at = new THREE.Vector3(CAMPUS.spawn.x, 0, CAMPUS.spawn.z);
  render.update(0, at); // sky, light and environment map: shaders depend on them
  await pause();
  // each finished group's shaders start compiling while the next group is being built
  let groups = 0;
  const early = (g: THREE.Object3D | void) => {
    if (!g) return;
    compile(render, quality, g);
    setLoad(0.2 + 0.035 * ++groups, groups < 9 ? "Laying out the quads" : "Raising the buildings");
  };
  const world = await runSteps(createWorld(render.scene, CAMPUS, quality), early);
  setLoad(0.5, "Raising the buildings");
  const buildings = (await runSteps(createBuildings(render.scene, world, quality), early)) as Stage["buildings"];
  setLoad(0.6, "Raising the buildings");
  await runSteps(packGeometry(render.scene));
  await pause();
  world.update(0, at);
  buildings.update(0, at, render.night);

  const colliders = world.colliderCount();
  const base = new Set(render.scene.children);
  const fov = render.camera.fov;
  await warm(render, quality, [...base], (k) => setLoad(0.65 + 0.15 * k, "Switching on the lights"));

  return {
    canvas,
    render,
    world,
    buildings,
    quality,
    owner: null,
    moveTo(h) {
      if (canvas.parentElement !== h) h.insertBefore(canvas, h.firstChild);
    },
    reset() {
      render.setQuality(quality); // the pause menu may have changed it
      for (const c of [...render.scene.children]) if (!base.has(c)) render.scene.remove(c);
      world.setCollisionExt(null);
      world.trimColliders(colliders);
      render.camera.fov = fov;
      render.camera.updateProjectionMatrix();
    },
  };
}

// ---------------------------------------------------------------------------------------------

/** Start compiling the shaders under `root` without waiting for them. */
function compile(render: Stage["render"], quality: Quality, root: THREE.Object3D) {
  const r = render.renderer;
  // a program's key depends on the kind of target it draws into: with post on, scenes draw into an HDR target
  const rt = QUALITY[quality].post ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }) : null;
  const was = r.getRenderTarget();
  if (rt) r.setRenderTarget(rt);
  r.compile(root, render.camera, render.scene);
  r.setRenderTarget(was);
  rt?.dispose();
}

/** Wait until the driver has finished every program (it compiles them in parallel, off the main thread). */
async function programs(r: THREE.WebGLRenderer, step: (k: number) => void) {
  const list = (r.info.programs ?? []) as unknown as { isReady?(): boolean }[];
  const t0 = performance.now();
  for (;;) {
    const left = list.filter((p) => p.isReady && !p.isReady()).length;
    step(1 - left / Math.max(1, list.length));
    if (!left || performance.now() - t0 > 20000) return;
    await new Promise((f) => setTimeout(f, 30));
  }
}

type Drawable = THREE.Object3D & { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] };

/** Move everything drawable (and showing) under `roots` to a layer the camera does not see; warm() brings it back. */
export function hide(roots: THREE.Object3D[]): Drawable[] {
  const out: Drawable[] = [];
  for (const root of roots)
    root.traverseVisible((o) => {
      if (!(o as Drawable).geometry || o.layers.mask !== 1) return;
      o.layers.set(1);
      out.push(o as Drawable);
    });
  return out;
}

const seenGeo = new WeakSet<THREE.BufferGeometry>(), seenMat = new WeakSet<THREE.Material>();
function cost(o: Drawable): number {
  let k = 0.1;
  if (!seenGeo.has(o.geometry)) {
    seenGeo.add(o.geometry);
    for (const a of Object.values(o.geometry.attributes)) k += (a.count * a.itemSize * 4) / 3e6;
  }
  for (const m of Array.isArray(o.material) ? o.material : [o.material])
    if (m && !seenMat.has(m)) {
      seenMat.add(m);
      k += 0.7;
    }
  return k;
}

/**
 * Compile, then draw everything under `roots` once, hidden, a few meshes per step. `draw` defaults to a stage frame.
 * Pass `already` when the drawables were hidden before (hide()).
 */
export async function warm(render: Stage["render"], quality: Quality, roots: THREE.Object3D[], step: (k: number) => void = () => {}, already?: Drawable[]) {
  const list = already ?? hide(roots), r = render.renderer;
  // Draw the batches into a tiny HDR target with a camera that sees only layer 2: cheap, and the fly-over that may be
  // on screen is left alone. Without post there is no HDR target in use, so draw real frames instead.
  const rt = QUALITY[quality].post ? new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }) : null;
  const eye = render.camera.clone();
  eye.layers.set(2);
  render.scene.traverse((o) => (o as THREE.Light).isLight && o.layers.enable(2));
  for (const root of roots) if (!(root as THREE.Light).isLight) compile(render, quality, root);
  await programs(render.renderer, (k) => step(k * 0.6));
  if (!already) render.render(); // nothing visible: sets up the post chain
  await pause();
  for (let i = 0; i < list.length; ) {
    const from = i;
    for (let c = 0; i < list.length && (c === 0 || c < 1); i++) {
      const o = list[i];
      c += cost(o);
      o.layers.set(rt ? 2 : 0);
    }
    const batch = list.slice(from, i), culled = batch.map((o) => o.frustumCulled);
    for (const o of batch) o.frustumCulled = false;
    if (rt) {
      const was = r.getRenderTarget();
      r.setRenderTarget(rt);
      r.render(render.scene, eye);
      r.setRenderTarget(was);
    } else render.render();
    batch.forEach((o, k) => {
      o.frustumCulled = culled[k];
      o.layers.set(1);
    });
    step(0.6 + (0.4 * i) / list.length);
    await pause();
  }
  for (const o of list) o.layers.set(0);
  rt?.dispose();
}
