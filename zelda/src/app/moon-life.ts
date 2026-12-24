import * as THREE from "three";
import type { World } from "./contracts";
import type { MoonUniforms } from "./moon-glsl";
import { MOON_R, SEA, seaLevel, type MoonState, type WetField } from "./moon-sim";
import { mulberry32 } from "./world-noise";

// Moon prototype: everything small that moves. Water off the eaves, spray on the hill of sea, drops that fall upward
// toward the moon, gulls out of the belfry, and fish left flapping on the road.

const DRIP = 0, SPRAY = 1, RISE = 2;

const P_VERT = /* glsl */ `
attribute float aSize;
attribute vec4 aColor;
uniform float uScale;
varying vec4 vColor;
void main() {
  vColor = aColor;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  float px = aSize * uScale / -mv.z;
  vColor.a *= min(1.0, px / 1.6);
  gl_PointSize = clamp(px, 1.6, 42.0);
  gl_Position = projectionMatrix * mv;
}`;
const P_FRAG = /* glsl */ `
varying vec4 vColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.25, 1.0, r)) * vColor.a;
  gl_FragColor = vec4(vColor.rgb * a, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Life {
  group: THREE.Group;
  burstGulls(from: THREE.Vector3): void;
  splash(x: number, y: number, z: number, n: number, power: number): void;
  update(dt: number, time: number, cam: THREE.PerspectiveCamera, pixelHeight: number, moon: MoonState, wet: WetField): void;
  dispose(): void;
}

export function createLife(world: World, uniforms: MoonUniforms, eaves: Float32Array, low: boolean): Life {
  const rnd = mulberry32(4411);
  const group = new THREE.Group();

  // ---------------------------------------------------------------- drops
  const MAX = low ? 900 : 2200;
  const pos = new Float32Array(MAX * 3), vel = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), size = new Float32Array(MAX);
  const life = new Float32Array(MAX), span = new Float32Array(MAX), kind = new Uint8Array(MAX);
  const geo = new THREE.BufferGeometry();
  const pa = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const ca = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage);
  const sa = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", pa);
  geo.setAttribute("aColor", ca);
  geo.setAttribute("aSize", sa);
  const mat = new THREE.ShaderMaterial({
    vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uScale: { value: 500 } },
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  group.add(points);

  let head = 0;
  const spawn = (k: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, t: number, alpha: number) => {
    const i = head;
    head = (head + 1) % MAX;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    kind[i] = k;
    life[i] = span[i] = t;
    size[i] = s;
    col[i * 4] = k === RISE ? 0.42 : 0.34;
    col[i * 4 + 1] = k === RISE ? 0.62 : 0.46;
    col[i * 4 + 2] = k === RISE ? 1.0 : 0.66;
    col[i * 4 + 3] = alpha;
  };
  const alpha0 = new Float32Array(MAX);
  const emit = (k: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, t: number, alpha: number) => {
    alpha0[head] = alpha;
    spawn(k, x, y, z, vx, vy, vz, s, t, alpha);
  };

  // ---------------------------------------------------------------- gulls
  const NG = low ? 18 : 30;
  const gullGeo = new THREE.BufferGeometry();
  gullGeo.setAttribute("position", new THREE.Float32BufferAttribute([
    0, 0, 0.55, -0.12, 0, -0.1, 0.12, 0, -0.1, // body
    0.12, 0, -0.1, -0.12, 0, -0.1, 0, 0, -0.5, // tail
    0.08, 0, 0.14, 1.25, 0, -0.14, 0.08, 0, -0.14, // right wing
    -0.08, 0, 0.14, -0.08, 0, -0.14, -1.25, 0, -0.14, // left wing
  ], 3));
  const phase = new THREE.InstancedBufferAttribute(new Float32Array(NG).map(() => rnd() * 6.28), 1);
  gullGeo.setAttribute("aPhase", phase);
  const gullMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
attribute float aPhase;
uniform float uTime;
varying float vW;
void main() {
  vec3 p = position;
  float w = abs(p.x);
  float beat = sin(uTime * (7.0 + fract(aPhase) * 3.0) + aPhase);
  p.y += (w * beat * 0.55 - w * w * 0.12) * step(0.09, w);
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */ `
varying float vW;
void main() {
  gl_FragColor = vec4(mix(vec3(0.30, 0.38, 0.55), vec3(0.03, 0.05, 0.10), smoothstep(0.2, 1.1, vW)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const gulls = new THREE.InstancedMesh(gullGeo, gullMat, NG);
  gulls.frustumCulled = false;
  gulls.visible = false;
  group.add(gulls);
  const gp = Array.from({ length: NG }, () => new THREE.Vector3());
  const gv = Array.from({ length: NG }, () => new THREE.Vector3());
  const gull = Array.from({ length: NG }, (_, i) => ({ wait: 0, a: rnd() * 6.28, w: 0.25 + rnd() * 0.25, r: MOON_R + 5 + rnd() * 20, h: rnd() * 18 - 12, front: i % 3 !== 0 }));
  let gullT = -1;

  // ---------------------------------------------------------------- fish
  const NF = low ? 26 : 42;
  const fishBody = new THREE.SphereGeometry(1, 8, 6).scale(0.07, 0.11, 0.3);
  const tail = new THREE.ConeGeometry(0.13, 0.18, 3).rotateX(Math.PI / 2).scale(0.2, 1, 1).translate(0, 0, -0.36);
  const fishGeo = new THREE.BufferGeometry();
  {
    const a = fishBody.toNonIndexed(), b = tail.toNonIndexed();
    for (const name of ["position", "normal"]) {
      const x = a.attributes[name].array as Float32Array, y = b.attributes[name].array as Float32Array;
      const out = new Float32Array(x.length + y.length);
      out.set(x);
      out.set(y, x.length);
      fishGeo.setAttribute(name, new THREE.BufferAttribute(out, 3));
    }
    a.dispose();
    b.dispose();
    fishBody.dispose();
    tail.dispose();
  }
  const fishMat = new THREE.ShaderMaterial({
    uniforms: { uMoonPos: uniforms.uMoonPos },
    vertexShader: /* glsl */ `
varying vec3 vN;
varying vec3 vW;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vN = mat3(m) * normal;
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uMoonPos;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 n = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float s = max(dot(reflect(-V, n), normalize(uMoonPos - vW)), 0.0);
  gl_FragColor = vec4(vec3(0.016, 0.040, 0.058) * (0.6 + n.y) + vec3(0.7, 0.85, 1.0) * (pow(s, 40.0) * 0.8 + 0.008), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const fish = new THREE.InstancedMesh(fishGeo, fishMat, NF);
  fish.frustumCulled = false;
  group.add(fish);
  const spots = Array.from({ length: NF }, (_, i) => {
    const z = 572 + rnd() * 40;
    const x = -40 + (rnd() - 0.5) * (i < NF * 0.6 ? 9 : 40);
    return { x, z, y: world.heightAt(x, z) + 0.08, yaw: rnd() * 6.28, hop: rnd() * 3, t: 0, s: 0.45 + rnd() * 0.45 };
  });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p3 = new THREE.Vector3(), tgt = new THREE.Vector3();
  let riseAcc = 0, sprayAcc = 0;

  return {
    group,
    burstGulls(from) {
      gullT = 0;
      gulls.visible = true;
      for (let i = 0; i < NG; i++) {
        gp[i].set(from.x + (rnd() - 0.5) * 3, from.y - 0.5 + rnd(), from.z + (rnd() - 0.5) * 3);
        const a = rnd() * 6.28;
        gv[i].set(Math.cos(a) * (6 + rnd() * 9), 3 + rnd() * 7, Math.sin(a) * (6 + rnd() * 9));
        gull[i].wait = i * 0.045;
      }
    },
    splash(x, y, z, n, power) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.28, r = rnd() * power;
        emit(SPRAY, x, y, z, Math.cos(a) * r, 1.5 + rnd() * power * 1.8, Math.sin(a) * r, 0.05 + rnd() * 0.12, 0.7 + rnd() * 0.8, 0.5 + rnd() * 0.4);
      }
    },
    update(dt, time, cam, pixelHeight, m, wet) {
      mat.uniforms.uScale.value = pixelHeight / (2 * Math.tan((cam.fov * Math.PI) / 360));
      // water off every edge that was lately under
      const n = eaves.length / 3;
      for (let k = 0; k < (low ? 70 : 170); k++) {
        const i = ((rnd() * n) | 0) * 3;
        const x = eaves[i], y = eaves[i + 1], z = eaves[i + 2];
        const level = seaLevel(x, z, m.wx, m.wz);
        if (level > y - 0.3) continue;
        const fresh = wet.at(x, z) - Math.max(level, y - 2.5);
        if (fresh <= 0.25 || rnd() > Math.min(1, fresh * 0.4)) continue;
        emit(DRIP, x + (rnd() - 0.5) * 0.2, y, z + (rnd() - 0.5) * 0.2, 0, -0.5 - rnd() * 2, 0, 0.05 + rnd() * 0.09, 1.2, 0.55 + rnd() * 0.45);
      }
      // the hill of sea throws spray when it is dragged
      sprayAcc += dt * Math.max(0, m.wv - 3) * (low ? 6 : 15);
      while (sprayAcc >= 1) {
        sprayAcc -= 1;
        const a = rnd() * 6.28, r = Math.sqrt(rnd()) * SEA.heapR * 0.8;
        const x = m.wx + Math.cos(a) * r, z = m.wz + Math.sin(a) * r;
        const y = seaLevel(x, z, m.wx, m.wz) + 0.3;
        if (y < world.heightAt(x, z)) continue;
        emit(SPRAY, x, y, z, m.vx * 0.35 + (rnd() - 0.5) * 5, 2 + rnd() * 7, m.vz * 0.35 + (rnd() - 0.5) * 5, 0.18 + rnd() * 0.5, 1 + rnd(), 0.16 + rnd() * 0.3);
      }
      // and under the moon the drops forget which way is down
      riseAcc += dt * (low ? 14 : 34) * (0.5 + m.tension * 1.8 + uniforms.uSwell.value * 2);
      while (riseAcc >= 1) {
        riseAcc -= 1;
        const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 44;
        const x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r;
        const y = Math.max(seaLevel(x, z, m.wx, m.wz), world.heightAt(x, z)) + 0.2;
        emit(RISE, x, y, z, 0, 1 + rnd() * 3, 0, 0.12 + rnd() * rnd() * 0.45, 4 + rnd() * 4, 0.25 + rnd() * 0.55);
      }
      for (let i = 0; i < MAX; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        const k = i * 3;
        if (life[i] <= 0) {
          col[i * 4 + 3] = 0;
          continue;
        }
        const t = life[i] / span[i];
        if (kind[i] === RISE) {
          vel[k] += ((m.x - pos[k]) * 0.05 - vel[k] * 0.3) * dt;
          vel[k + 2] += ((m.z - pos[k + 2]) * 0.05 - vel[k + 2] * 0.3) * dt;
          vel[k + 1] += 2.1 * dt;
          col[i * 4 + 3] = alpha0[i] * Math.min(1, (1 - t) * 5) * Math.min(1, t * 2.5);
        } else {
          vel[k + 1] -= 9.8 * dt;
          col[i * 4 + 3] = alpha0[i] * Math.min(1, t * 3);
        }
        pos[k] += vel[k] * dt;
        pos[k + 1] += vel[k + 1] * dt;
        pos[k + 2] += vel[k + 2] * dt;
        if (kind[i] !== RISE && vel[k + 1] < 0 && pos[k + 1] < Math.max(seaLevel(pos[k], pos[k + 2], m.wx, m.wz), world.heightAt(pos[k], pos[k + 2]))) {
          life[i] = 0;
          col[i * 4 + 3] = 0;
        }
      }
      pa.needsUpdate = ca.needsUpdate = sa.needsUpdate = true;

      if (gullT >= 0) {
        gullT += dt;
        gullMat.uniforms.uTime.value = time;
        for (let i = 0; i < NG; i++) {
          const g = gull[i];
          if (gullT < g.wait) {
            gulls.setMatrixAt(i, m4.makeScale(0, 0, 0));
            continue;
          }
          g.a += dt * g.w;
          // they wheel round the moon, most of them on the near side where they show against it
          tgt.set(m.x + Math.cos(g.a) * g.r, m.y + g.h + Math.sin(g.a * 2.3) * 4, m.z + Math.sin(g.a) * g.r * 0.35 - (g.front ? MOON_R + 9 : -6));
          p3.subVectors(tgt, gp[i]);
          const d = p3.length() || 1;
          const pull = Math.min(1, (gullT - g.wait) * 0.25);
          gv[i].addScaledVector(p3, (pull * 11 * dt) / d);
          const sp = gv[i].length();
          if (sp > 17) gv[i].multiplyScalar(17 / sp);
          gv[i].multiplyScalar(1 - 0.12 * dt);
          gp[i].addScaledVector(gv[i], dt);
          p3.copy(gp[i]).add(gv[i]);
          m4.lookAt(p3, gp[i], THREE.Object3D.DEFAULT_UP);
          m4.scale(sc.setScalar(0.85));
          m4.setPosition(gp[i]);
          gulls.setMatrixAt(i, m4);
        }
        gulls.instanceMatrix.needsUpdate = true;
      }

      for (let i = 0; i < NF; i++) {
        const f = spots[i];
        const level = seaLevel(f.x, f.z, m.wx, m.wz);
        if (level > f.y - 0.05 || wet.at(f.x, f.z) < f.y) {
          fish.setMatrixAt(i, m4.makeScale(0, 0, 0));
          f.hop = 0.2 + rnd();
          continue;
        }
        // tired fish flop less
        const tired = Math.min(1, Math.max(0, (wet.at(f.x, f.z) - level) / 6));
        f.hop -= dt;
        if (f.hop <= 0) {
          f.t = 0.45;
          f.hop = 0.6 + rnd() * (1.5 + tired * 3);
          f.yaw += (rnd() - 0.5) * 2;
        }
        f.t = Math.max(0, f.t - dt);
        const air = f.t > 0 ? Math.sin((f.t / 0.45) * Math.PI) : 0;
        e.set(air * Math.sin(time * 31 + i) * 0.7, f.yaw + Math.sin(time * 24 + i) * air * 0.5, Math.PI / 2 + Math.sin(time * 27 + i) * air, "YXZ");
        p3.set(f.x, f.y + air * 0.5, f.z);
        fish.setMatrixAt(i, m4.compose(p3, q.setFromEuler(e), sc.setScalar(f.s)));
      }
      fish.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      gullGeo.dispose();
      gullMat.dispose();
      gulls.dispose();
      fishGeo.dispose();
      fishMat.dispose();
      fish.dispose();
    },
  };
}
