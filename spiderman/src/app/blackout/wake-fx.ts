import * as THREE from "three";

// Everything that glows in the air: sparks and thrown light, the stars, and the line the player swings on.

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function glowTexture(core = 0.18) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(core, "rgba(255,255,255,0.45)");
  gr.addColorStop(0.55, "rgba(255,255,255,0.1)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function halo(tex: THREE.Texture, color: THREE.ColorRepresentation, size: number) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.setScalar(size);
  return s;
}

/** One pool of glowing points. A point moves by its own start, speed, drag and weight, all on the GPU. */
export function createSparks(scene: THREE.Scene, max: number) {
  const geo = new THREE.BufferGeometry();
  const attr = (name: string, n: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(max * n), n);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };
  const pos = attr("position", 3);
  const vel = attr("aVel", 3);
  const col = attr("aCol", 3);
  const life = attr("aLife", 4); // born, seconds, size in metres, weight (positive falls, negative rises)
  const drag = attr("aDrag", 1);
  for (let i = 0; i < max; i++) life.setXYZW(i, -100, 1, 0, 0);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const uniforms = { uT: { value: 0 }, uScale: { value: 600 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aVel; attribute vec3 aCol; attribute vec4 aLife; attribute float aDrag;
      uniform float uT; uniform float uScale;
      varying vec3 vCol;
      void main() {
        float a = uT - aLife.x;
        if (a < 0.0 || a > aLife.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
        float d = max(aDrag, 0.001);
        vec3 p = position + aVel * (1.0 - exp(-d * a)) / d;
        p.y -= 0.5 * aLife.w * a * a;
        if (aLife.w < 0.0) p.xz += vec2(sin(a * 1.3 + aLife.x * 40.0), cos(a * 1.1 + aLife.x * 23.0)) * 0.7;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float k = smoothstep(0.0, 0.07, a) * (1.0 - smoothstep(0.55, 1.0, a / aLife.y));
        float px = aLife.z * uScale / max(-mv.z, 0.5);
        gl_PointSize = clamp(px, 2.0, 160.0);
        vCol = aCol * k * min(1.0, px * 0.5 + 0.3);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = max(0.0, 1.0 - r);
        gl_FragColor = vec4(vCol * (a * a * 0.8 + 1.4 * pow(a, 8.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);
  const size = new THREE.Vector2();
  points.onBeforeRender = (r, _s, cam) => {
    r.getDrawingBufferSize(size);
    uniforms.uScale.value = size.y * 0.5 * (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5];
  };

  let next = 0;
  let from = 0;
  let count = 0;
  let now = 0;
  const add = (x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, born: number, seconds: number, s: number, weight = 0, d = 0) => {
    pos.setXYZ(next, x, y, z);
    vel.setXYZ(next, vx, vy, vz);
    col.setXYZ(next, c.r, c.g, c.b);
    life.setXYZW(next, born, seconds, s, weight);
    drag.setX(next, d);
    next = (next + 1) % max;
    count++;
  };
  const gold = new THREE.Color(4, 2.2, 0.55);
  const white = new THREE.Color(5, 3.8, 2.2);
  const amber = new THREE.Color(2.4, 1.0, 0.22);

  return {
    add,
    colors: { gold, white, amber },
    get now() {
      return now;
    },
    /** A small puff, as at a catch. */
    burst(p: THREE.Vector3, n: number, speed: number, c: THREE.Color, s: number) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const u = rand(-1, 1);
        const q = Math.sqrt(1 - u * u) * rand(0.3, 1) * speed;
        add(p.x, p.y, p.z, Math.cos(a) * q, u * speed * 0.7, Math.sin(a) * q, c, now, rand(0.35, 0.9), s * rand(0.5, 1.3), 5, 2.5);
      }
    },
    /** The ring that leaves the lamp on a good release. */
    ring(p: THREE.Vector3, d: THREE.Vector3, radius: number) {
      const sx = -d.z, sz = d.x;
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * Math.PI * 2;
        const x = Math.cos(a) * sx, y = Math.sin(a), z = Math.cos(a) * sz;
        add(p.x, p.y, p.z, x * radius * 3 + d.x * 8, y * radius * 3, z * radius * 3 + d.z * 8, i % 3 ? gold : white, now, 0.7, 0.55, 0, 3);
      }
    },
    /** Comets that run up the street as fast as the wave of light does, and lanterns that rise behind them. */
    throwLight(p: THREE.Vector3, dx: number, dz: number, len: number, half: number, speed: number, strength: number) {
      const heads = 3 + Math.round(strength * 4);
      for (let h = 0; h < heads; h++) {
        const side = h === 0 ? 0 : rand(-1, 1) * half * 0.55;
        const endY = h === 0 ? rand(9, 14) : rand(3, 34);
        const reach = len * (h === 0 ? 1 : rand(0.6, 1));
        const wob = rand(0, 6);
        for (let s = 0; s < reach; s += 1.6) {
          const k = Math.min(1, s / 55);
          const lat = side * k + Math.sin(s * 0.07 + wob) * 1.4 * k;
          const x = p.x + dx * s - dz * lat;
          const z = p.z + dz * s + dx * lat;
          const y = p.y + (endY - p.y) * k + Math.sin(s * 0.11 + wob) * 1.2 * k;
          add(x, y, z, rand(-1, 1), rand(-1, 1), rand(-1, 1), h === 0 ? white : gold, now + s / speed, h === 0 ? 0.42 : 0.3, h === 0 ? 2.3 : 1.2, 0, 1);
        }
      }
      const n = Math.round(len * 0.5 * strength);
      for (let i = 0; i < n; i++) {
        const s = rand(8, len);
        const lat = rand(-half, half) * 0.75;
        add(p.x + dx * s - dz * lat, rand(1, 22), p.z + dz * s + dx * lat, 0, rand(1.5, 4.5), 0, i % 4 ? amber : gold, now + s / speed + rand(0.1, 0.6), rand(3, 7), rand(0.35, 0.8), -0.25);
      }
    },
    update(t: number) {
      now = t;
      uniforms.uT.value = t;
      if (!count) return;
      for (const a of [pos, vel, col, life, drag]) {
        a.clearUpdateRanges();
        if (count >= max) a.addUpdateRange(0, max * a.itemSize);
        else if (from + count <= max) a.addUpdateRange(from * a.itemSize, count * a.itemSize);
        else {
          a.addUpdateRange(from * a.itemSize, (max - from) * a.itemSize);
          a.addUpdateRange(0, (from + count - max) * a.itemSize);
        }
        a.needsUpdate = true;
      }
      from = next;
      count = 0;
    },
  };
}

export type Sparks = ReturnType<typeof createSparks>;

/** Stars for the dark city. They follow the camera. */
export function createStars(scene: THREE.Scene, radius: number) {
  const N = 1800;
  const pos = new Float32Array(N * 3);
  const mag = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = rand(0, Math.PI * 2);
    const y = Math.pow(Math.random(), 1.3) * 0.96 + 0.04;
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * r * radius, y * radius, Math.sin(a) * r * radius], i * 3);
    mag[i] = Math.pow(Math.random(), 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aMag", new THREE.BufferAttribute(mag, 1));
  const uniforms = { uOn: { value: 0 }, uT: { value: 0 }, uPx: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aMag; uniform float uOn; uniform float uT; uniform float uPx; varying float vA;
      void main() {
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
        gl_PointSize = (1.2 + 2.6 * aMag) * uPx;
        float tw = 0.75 + 0.25 * sin(uT * (1.0 + aMag * 5.0) + position.x);
        vA = uOn * (0.22 + 0.9 * aMag) * tw * smoothstep(0.02, 0.22, normalize(position).y);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vec3(0.8, 0.87, 1.0) * a * vA, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  return {
    update(t: number, on: number, pixelRatio: number) {
      points.visible = on > 0.01;
      uniforms.uOn.value = on;
      uniforms.uT.value = t;
      uniforms.uPx.value = pixelRatio;
    },
  };
}

const SEG = 16;

/** The line of light from the hand to the wall. It turns gold while a release would throw light. */
export function createLightLine(scene: THREE.Scene, glow: THREE.Texture) {
  const n = (SEG + 1) * 2;
  const t = new Float32Array(n);
  const side = new Float32Array(n);
  const idx: number[] = [];
  for (let i = 0; i <= SEG; i++) {
    t[i * 2] = t[i * 2 + 1] = i / SEG;
    side[i * 2] = -1;
    side[i * 2 + 1] = 1;
    if (i < SEG) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute("aT", new THREE.BufferAttribute(t, 1));
  geo.setAttribute("aSide", new THREE.BufferAttribute(side, 1));
  geo.setIndex(idx);
  const uniforms = {
    uHand: { value: new THREE.Vector3() },
    uEnd: { value: new THREE.Vector3() },
    uTravel: { value: 1 },
    uSag: { value: 0 },
    uCue: { value: 0 },
    uT: { value: 0 },
    uPx: { value: 720 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // The core covers what is behind it and the rest adds light, so a gold line stays gold against a bright sky.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute float aT; attribute float aSide;
      uniform vec3 uHand; uniform vec3 uEnd; uniform float uTravel; uniform float uSag; uniform float uCue; uniform float uPx;
      varying float vSide; varying float vT;
      void main() {
        vec3 d = (uEnd - uHand) * uTravel;
        float bow = 4.0 * aT * (1.0 - aT);
        vec3 p = uHand + d * aT + vec3(0.0, -uSag * bow, 0.0);
        vec3 tg = d + vec3(0.0, -uSag * (4.0 - 8.0 * aT), 0.0);
        vec3 s = cross(tg, cameraPosition - p);
        s = length(s) > 1e-6 ? normalize(s) : vec3(0.0, 1.0, 0.0);
        float z = max(-(viewMatrix * vec4(p, 1.0)).z, 0.05);
        float px = z / (projectionMatrix[1][1] * uPx * 0.5);
        float hw = max(mix(0.1, 0.34, uCue), px * mix(2.6, 7.0, uCue));
        gl_Position = projectionMatrix * viewMatrix * vec4(p + s * hw * aSide, 1.0);
        vSide = aSide; vT = aT;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uCue; uniform float uT; uniform float uTravel; varying float vSide; varying float vT;
      void main() {
        float x = abs(vSide);
        float core = 1.0 - smoothstep(0.14, 0.34, x);
        float soft = pow(max(1.0 - x, 0.0), 2.0);
        vec3 cool = vec3(0.6, 0.78, 1.0);
        vec3 gold = vec3(1.0, 0.45, 0.04);
        vec3 c = mix(cool, gold, uCue);
        float run = 0.75 + 0.25 * sin(vT * 40.0 * uTravel - uT * 22.0);
        vec3 col = c * (core * mix(1.1, 1.05, uCue) + soft * mix(0.3, 0.55, uCue) * run);
        gl_FragColor = vec4(col, core * mix(0.35, 0.95, uCue));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const line = new THREE.Mesh(geo, mat);
  line.frustumCulled = false;
  line.visible = false;
  line.renderOrder = 4;
  const size = new THREE.Vector2();
  line.onBeforeRender = (r) => {
    r.getDrawingBufferSize(size);
    uniforms.uPx.value = size.y;
  };
  const glint = halo(glow, 0xffffff, 2);
  glint.visible = false;
  glint.renderOrder = 4;
  scene.add(line, glint);

  let sag = 0;
  let time = 0;
  let cue = 0;
  let want = 0;
  return {
    setCue(q: number) {
      want = q;
    },
    update(dt: number, hand: THREE.Vector3, end: THREE.Vector3, _endN: THREE.Vector3, travel: number, taut: boolean, visible: boolean) {
      time += dt;
      cue += (want - cue) * (1 - Math.exp(-28 * dt));
      uniforms.uT.value = time;
      uniforms.uCue.value = cue;
      line.visible = glint.visible = visible;
      if (!visible) {
        sag = 0;
        return;
      }
      const tr = Math.min(1, Math.max(0, travel));
      const len = hand.distanceTo(end) * tr;
      sag += ((taut ? 0 : Math.min(0.02 * len, 0.8)) - sag) * (1 - Math.exp(-dt * 14));
      uniforms.uHand.value.copy(hand);
      uniforms.uEnd.value.copy(end);
      uniforms.uTravel.value = tr;
      uniforms.uSag.value = sag;
      glint.position.lerpVectors(hand, end, tr);
      glint.scale.setScalar(2.2 + 3 * cue);
      glint.material.color.setRGB(0.6 + 1.2 * cue, 0.75, 1 - 0.85 * cue);
    },
    preview() {},
    dispose() {
      scene.remove(line, glint);
      geo.dispose();
      mat.dispose();
      glint.material.dispose();
    },
  };
}
