import * as THREE from "three";
import { SKY_GLSL, type MoonUniforms } from "./moon-glsl";
import { MOON_R } from "./moon-sim";
import { makeNoise, mulberry32 } from "./world-noise";

// Moon prototype: the night sky, and the moon itself: a real rock hanging close enough to tie a rope to.

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
}`;

const SKY_FRAG = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
uniform float uSwell;
${SKY_GLSL}
varying vec3 vDir;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float stars(vec3 d, float scale, float keep) {
  vec3 p = d * scale;
  vec3 c = floor(p);
  float h = h3(c);
  if (h < keep) return 0.0;
  vec3 off = vec3(h3(c + 3.1), h3(c + 7.7), h3(c + 1.9)) * 0.6 + 0.2;
  float tw = 0.7 + 0.3 * sin(uTime * (1.2 + h * 2.5) + h * 80.0);
  return (1.0 - smoothstep(0.0, 0.17, length(fract(p) - off))) * tw * (0.35 + 2.4 * fract(h * 77.0) * fract(h * 77.0));
}
void main() {
  vec3 d = normalize(vDir);
  vec3 md = normalize(uMoonPos - cameraPosition);
  vec3 col = nightSky(d, md);
  float e = max(d.y, 0.0);
  float m = max(dot(d, md), 0.0);
  // the river of stars
#ifndef MOON_LOW
  float band = dot(d, normalize(vec3(0.62, 0.55, -0.56)));
  vec2 buv = vec2(atan(d.x, d.z) * 0.9, d.y * 2.6);
  float dust = texture2D(uNoise, buv * 0.55).g * texture2D(uNoise, buv * 1.3 + 0.37).a;
  float milky = exp(-band * band * 26.0) * smoothstep(0.02, 0.3, e);
  col += vec3(0.055, 0.060, 0.105) * milky * smoothstep(0.14, 0.45, dust);
#endif
  float fade = smoothstep(0.0, 0.14, e) * (1.0 - smoothstep(0.90, 0.995, m));
  col += vec3(0.80, 0.86, 1.0) * stars(d, 170.0, 0.962) * fade;
#ifndef MOON_LOW
  col += vec3(1.0, 0.88, 0.74) * stars(d, 95.0, 0.985) * fade * 1.3;
  col += vec3(0.55, 0.62, 0.9) * stars(d, 330.0, 0.93) * milky * fade * 0.7;
#endif
  // high torn cloud, silver where it crosses the moon
  vec2 cuv = d.xz / (e + 0.22);
  float n = texture2D(uNoise, cuv * vec2(0.055, 0.16) + vec2(uTime * 0.0021, 0.0)).g;
#ifndef MOON_LOW
  n = n * 0.7 + texture2D(uNoise, cuv * vec2(0.16, 0.45) + vec2(uTime * 0.004, 0.3)).a * 0.3;
#endif
  float cl = smoothstep(0.52, 0.80, n) * smoothstep(0.015, 0.10, e) * (1.0 - smoothstep(0.45, 0.8, e));
  vec3 cloudCol = vec3(0.020, 0.036, 0.078) + SILVER * (pow(m, 5.0) * 0.16 + pow(m, 40.0) * 0.35) * (1.0 - smoothstep(0.6, 0.85, n) * 0.6);
  col = mix(col, cloudCol, cl * 0.82);
  col += SILVER * uSwell * pow(m, 3.0) * 0.06;
  float dn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += dn / 255.0;
}`;

/** Equirectangular map: r = albedo, g = height. Maria from 3D noise, craters stamped one by one. */
function bakeMoon(w: number, h: number): THREE.DataTexture {
  const N = makeNoise(5);
  const rnd = mulberry32(17);
  const alb = new Float32Array(w * h);
  const hgt = new Float32Array(w * h);
  const sinLat = new Float32Array(h), cosLat = new Float32Array(h), sinLon = new Float32Array(w), cosLon = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    const lat = ((y + 0.5) / h - 0.5) * Math.PI;
    sinLat[y] = Math.sin(lat);
    cosLat[y] = Math.cos(lat);
  }
  for (let x = 0; x < w; x++) {
    const lon = ((x + 0.5) / w - 0.5) * Math.PI * 2;
    sinLon[x] = Math.sin(lon);
    cosLon[x] = Math.cos(lon);
  }
  // 3D noise from two 2D slices, so the map has no seam
  const n3 = (a: number, b: number, c: number) => (N.n(a + c * 0.7, b - c * 0.4) + N.n(b * 0.8 + 11.3, c + a * 0.5) + N.n(c * 0.9 - 7.1, a - b * 0.3)) / 3;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = cosLat[y] * cosLon[x], py = sinLat[y], pz = cosLat[y] * sinLon[x];
      const warp = n3(px * 3.1, py * 3.1, pz * 3.1) * 0.55;
      const sea = n3(px * 1.7 + warp + 4.2, py * 1.7 + warp, pz * 1.7 - warp);
      const grain = n3(px * 9, py * 9, pz * 9) * 0.6 + n3(px * 23, py * 23, pz * 23) * 0.4;
      const maria = Math.min(1, Math.max(0, (sea + 0.03) * 5.0));
      const k = y * w + x;
      alb[k] = 0.86 - maria * 0.60 + grain * 0.26 + warp * 0.12;
      hgt[k] = 0.5 - maria * 0.08 + grain * 0.10;
    }
  }
  const crater = (cx: number, cy: number, cz: number, r: number, depth: number, rays: number) => {
    const lat = Math.asin(cy), lon = Math.atan2(cz, cx);
    const reach = r * (rays > 0 ? 7 : 1.7);
    const y0 = Math.max(0, Math.floor(((lat - reach) / Math.PI + 0.5) * h)), y1 = Math.min(h - 1, Math.ceil(((lat + reach) / Math.PI + 0.5) * h));
    for (let y = y0; y <= y1; y++) {
      const span = Math.min(Math.PI, reach / Math.max(0.05, cosLat[y]));
      const x0 = Math.floor(((lon - span) / (Math.PI * 2) + 0.5) * w), x1 = Math.ceil(((lon + span) / (Math.PI * 2) + 0.5) * w);
      for (let xi = x0; xi <= x1; xi++) {
        const x = ((xi % w) + w) % w;
        const px = cosLat[y] * cosLon[x], py = sinLat[y], pz = cosLat[y] * sinLon[x];
        const d = Math.acos(Math.min(1, px * cx + py * cy + pz * cz)) / r;
        const k = y * w + x;
        if (d < 1.7) {
          const bowl = d < 1 ? (d * d - 1) * depth : 0;
          const rim = Math.exp(-((d - 1) * (d - 1)) / 0.035) * depth * 0.55;
          hgt[k] += bowl + rim;
          alb[k] += rim * 0.9 + (d < 0.85 ? -depth * 0.12 : 0);
        }
        if (rays > 0 && d > 1 && d < 7) {
          const ang = Math.atan2(py - cy, (px - cx) * -Math.sin(lon) + (pz - cz) * Math.cos(lon));
          const streak = Math.max(0, N.n(ang * 7 + cx * 40, 3.7)) * Math.max(0, N.n(ang * 19, d * 0.6));
          alb[k] += streak * rays * (1 - d / 7);
        }
      }
    }
  };
  const randomDir = () => {
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    return [s * Math.cos(a), z, s * Math.sin(a)] as const;
  };
  for (let i = 0; i < 620; i++) {
    const [x, y, z] = randomDir();
    const r = 0.014 + Math.pow(rnd(), 4) * 0.13;
    crater(x, y, z, r, 0.07 + rnd() * 0.13, 0);
  }
  // the three everybody knows, on the face that looks at the island (-z)
  crater(-0.24, -0.45, -0.86, 0.07, 0.17, 0.9);
  crater(0.47, 0.22, -0.85, 0.06, 0.26, 0.8);
  crater(-0.52, 0.36, -0.77, 0.11, 0.2, 0);
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = Math.round(Math.min(1, Math.max(0, alb[i])) * 255);
    data[i * 4 + 1] = Math.round(Math.min(1, Math.max(0, hgt[i])) * 255);
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const MOON_VERT = /* glsl */ `
uniform sampler2D uMap;
varying vec3 vObj;
varying mat3 vM;
varying vec3 vWorld;
void main() {
  vObj = position;
  vM = mat3(modelMatrix);
  vec3 p = normalize(position);
  vec2 uv0 = vec2(atan(p.z, p.x) / 6.2831853 + 0.5, asin(clamp(p.y, -1.0, 1.0)) / 3.14159265 + 0.5);
  // the rim of it is broken country, not a smooth bag
  vec4 w = modelMatrix * vec4(position * (1.0 + (texture2D(uMap, uv0).g - 0.5) * 0.075), 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const MOON_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uSwell;
varying vec3 vObj;
varying mat3 vM;
varying vec3 vWorld;
void main() {
  vec3 p = normalize(vObj);
  vec2 uv = vec2(atan(p.z, p.x) / 6.2831853 + 0.5, asin(clamp(p.y, -1.0, 1.0)) / 3.14159265 + 0.5);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), V));
  vec3 upv = cross(V, side);
  // the sun is far round to the right: a hard, ragged edge of night with every crater standing in it
  vec3 L = normalize(V * 0.36 - side * 0.88 + upv * 0.30);
  vec4 m = texture2D(uMap, uv);
  // relief from the height map, along the lines of longitude and latitude
  float cl = max(length(p.xz), 0.08);
  vec3 east = vec3(-p.z, 0.0, p.x) / cl;
  vec3 north = cross(east, p);
  vec2 t = vec2(1.0 / 512.0, 1.0 / 256.0);
  float dE = (texture2D(uMap, uv + vec2(t.x, 0.0)).g - texture2D(uMap, uv - vec2(t.x, 0.0)).g) / (2.0 * t.x * 6.2831853 * cl);
  float dN = (texture2D(uMap, uv + vec2(0.0, t.y)).g - texture2D(uMap, uv - vec2(0.0, t.y)).g) / (2.0 * t.y * 3.14159265);
  vec3 n = normalize(vM * normalize(p - (east * dE + north * dN) * 0.13));
  vec3 flat_ = normalize(vM * p);
  float mu0 = max(dot(n, L), 0.0), mu = max(dot(flat_, V), 0.08);
  // moon dust throws light straight back: bright to the very edge, no soft ball shading
  float ls = mu0 / (mu0 + mu) * smoothstep(-0.10, 0.16, dot(flat_, L));
  float alb = m.r * m.r * 0.70 + m.r * 0.30;
  vec3 col = vec3(0.90, 0.93, 1.0) * alb * ls * 1.75;
  col += vec3(0.034, 0.058, 0.118) * (0.35 + alb); // the island's own light on its dark side
  col *= 1.0 + uSwell * 0.22;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const HALO_VERT = /* glsl */ `
varying vec2 vUv;
uniform float uSize;
void main() {
  vUv = position.xy * 2.0;
  vec4 mv = viewMatrix * vec4(modelMatrix[3].xyz, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
}`;

const HALO_FRAG = /* glsl */ `
uniform float uStrength;
uniform float uInner;
uniform float uTime;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float d = max(r - uInner * 0.98, 0.0);
  float g = exp(-d * 13.0) * 0.30 + exp(-d * 4.2) * 0.075;
  float ang = atan(vUv.y, vUv.x);
  g *= 1.0 + 0.10 * sin(ang * 9.0 + uTime * 0.21) * sin(ang * 4.0 - uTime * 0.13);
  g += exp(-pow((r - 0.70) * 26.0, 2.0)) * 0.020;
  // thinner round the night side, or it reads as a glass shell
  g *= smoothstep(uInner * 0.93, uInner * 1.02, r) * (1.0 - smoothstep(0.75, 1.0, r)) * mix(1.0, 0.28, smoothstep(-0.3, 0.8, vUv.x / max(r, 1e-3)));
  gl_FragColor = vec4(vec3(0.55, 0.70, 1.0) * g * uStrength, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface MoonSky {
  sky: THREE.Mesh;
  /** The moon and everything that travels with it. */
  group: THREE.Group;
  /** World position of the iron ring the rope is tied to. */
  anchor: THREE.Vector3;
  update(cam: THREE.PerspectiveCamera, centre: THREE.Vector3, hand: THREE.Vector3, roll: number, pitch: number, time: number, glow: number): void;
  dispose(): void;
}

export function createMoonSky(moon: MoonUniforms, low: boolean): MoonSky {
  const skyGeo = new THREE.SphereGeometry(1, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true,
    defines: low ? { MOON_LOW: 1 } : {},
    uniforms: { uNoise: moon.uNoise, uMoonPos: moon.uMoonPos, uSwell: moon.uSwell, uTime: { value: 0 } },
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  // after the solid world, so it only shades the pixels nothing else covered
  sky.renderOrder = 0.5;

  const group = new THREE.Group();
  const map = bakeMoon(low ? 512 : 1024, low ? 256 : 512);
  const ballGeo = new THREE.SphereGeometry(MOON_R, low ? 48 : 72, low ? 32 : 48);
  const ballMat = new THREE.ShaderMaterial({ vertexShader: MOON_VERT, fragmentShader: MOON_FRAG, uniforms: { uMap: { value: map }, uSwell: moon.uSwell } });
  const ball = new THREE.Mesh(ballGeo, ballMat);
  ball.userData.hmNoShadow = true;
  group.add(ball);

  const haloSize = MOON_R * 9;
  const haloGeo = new THREE.PlaneGeometry(1, 1);
  const haloMat = new THREE.ShaderMaterial({
    vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uSize: { value: haloSize }, uStrength: { value: 1 }, uInner: { value: (MOON_R * 2) / haloSize }, uTime: { value: 0 } },
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.frustumCulled = false;
  halo.renderOrder = 4;
  group.add(halo);

  // the ring driven into its underside, and the turns of rope round it
  const staple = new THREE.Group();
  const ironGeo = new THREE.TorusGeometry(1.5, 0.3, 8, 20);
  const iron = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.012, 0.016, 0.028), fog: false });
  const ring = new THREE.Mesh(ironGeo, iron);
  ring.position.z = 1.3;
  ring.rotation.y = Math.PI / 2;
  const spikeGeo = new THREE.CylinderGeometry(0.28, 0.55, 2.6, 8);
  const spike = new THREE.Mesh(spikeGeo, iron);
  spike.rotation.x = Math.PI / 2;
  const knotGeo = new THREE.TorusGeometry(0.62, 0.2, 6, 12);
  const hemp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.20, 0.17, 0.12), fog: false });
  staple.add(ring, spike);
  for (let i = 0; i < 3; i++) {
    const k = new THREE.Mesh(knotGeo, hemp);
    k.position.set(0, -0.1 + i * 0.1, 2.5 + i * 0.32);
    k.rotation.set(0.3 * i, 1.2 * i, 0);
    staple.add(k);
  }
  group.add(staple);

  const anchor = new THREE.Vector3();
  const out = new THREE.Vector3();
  const p = new THREE.Vector3();

  return {
    sky,
    group,
    anchor,
    update(cam, centre, hand, roll, pitch, time, glow) {
      sky.position.copy(cam.position);
      sky.scale.setScalar(cam.far * 0.9);
      skyMat.uniforms.uTime.value = time;
      group.position.copy(centre);
      ball.rotation.set(-pitch, 0, roll);
      haloMat.uniforms.uStrength.value = glow;
      haloMat.uniforms.uTime.value = time;
      out.copy(hand).sub(centre).normalize();
      out.y -= 3.2;
      out.normalize();
      staple.position.copy(out).multiplyScalar(MOON_R - 0.2);
      staple.lookAt(p.copy(centre).addScaledVector(out, MOON_R * 2));
      anchor.copy(centre).addScaledVector(out, MOON_R + 3.0);
    },
    dispose() {
      for (const g of [skyGeo, ballGeo, haloGeo, ironGeo, spikeGeo, knotGeo]) g.dispose();
      for (const m of [skyMat, ballMat, haloMat, iron, hemp]) m.dispose();
      map.dispose();
    },
  };
}
