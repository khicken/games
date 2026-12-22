// What stays after a bag: a soft pile of feathers with the hat on top.
import * as THREE from "three";
import { COLORS } from "../shared/contracts";
import { Builder, hatGeometry, leaf, paintedMaterial, place, retain, shared } from "./bird";
import type { CreateFeathers } from "./contracts";
import { mix } from "./portrait";

function buildPile(color: number): THREE.BufferGeometry {
  const b = new Builder(), { body, accent } = COLORS[color], tones = [body, mix(body, "#ffffff", 0.3), accent, mix(body, "#17141c", 0.3), body];
  let s = 11 + color; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  b.grid(22, 7, (u, v) => { const a = u * Math.PI * 2, r = 0.4 * Math.sin((v * Math.PI) / 2) * (1 + 0.1 * Math.sin(a * 5) + 0.05 * Math.sin(a * 9 + 2)); return [r * Math.cos(a), 0.25 * Math.pow(Math.cos((v * Math.PI) / 2), 1.2), r * Math.sin(a)]; }, { color: mix(body, "#17141c", 0.12) });
  const rows: [number, number, number, number][] = [[11, 0.24, 0.05, 0.08], [9, 0.13, 0.16, 0.1], [6, 0.03, 0.235, 0.02]]; // count, radius, height, tilt
  rows.forEach(([n, r, y, tilt], k) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + rnd() * 0.6 + k * 0.4) / n) * Math.PI * 2;
      b.grid(6, 6, leaf(0.27 + rnd() * 0.07, 0.078 + rnd() * 0.016, 0.05), { m: place(Math.sin(a) * r, y, Math.cos(a) * r, tilt + (rnd() - 0.5) * 0.3, a + (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7), color: tones[(i * 2 + k) % 5] });
    }
  });
  return b.build("colored");
}
const single = (color: number) => shared(`feather/${color}`, () => new Builder().grid(6, 7, leaf(0.36, 0.065, 0.08), { color: COLORS[color].accent }).build("colored"));

export const createFeathers: CreateFeathers = (look) => {
  const release = retain(), root = new THREE.Group(), mat = paintedMaterial();
  const pile = new THREE.Mesh(shared(`pile/${look.color}`, () => buildPile(look.color)), mat);
  const loose = new THREE.Mesh(single(look.color), mat);
  // Without a hat, one tall feather stands on top like a flag.
  const bare = look.hat === "none", top = new THREE.Mesh(bare ? single(look.color) : hatGeometry(look.hat), mat);
  const topY = bare ? 0.2 : look.hat === "scarf" ? 0.5 : look.hat === "headphones" ? 0.33 : 0.22;
  for (const m of [pile, loose, top]) { m.castShadow = m.receiveShadow = true; root.add(m); }
  if (bare) top.scale.setScalar(1.35); else top.scale.setScalar(1.1);
  let age = 0;
  function pose() {
    // The pile lands, the hat drops on it, and the last feather rocks down beside it.
    const k = Math.min(1, age / 0.35), pop = 1 + Math.sin(k * Math.PI) * 0.25;
    pile.scale.set(k * pop, k * (2 - pop), k * pop);
    const h = Math.min(1, age / 0.7), bounce = h < 0.6 ? 1 - (h / 0.6) ** 2 : 0.12 * Math.sin(((h - 0.6) / 0.4) * Math.PI);
    top.position.set(0.02, topY + bounce * 0.9, 0);
    top.rotation.set(bare ? -1.35 : 0.1, bare ? 0.4 : -0.3, bare ? 0.2 : 0.2 + bounce);
    const f = Math.min(1, age / 2.6), sway = Math.sin(age * 4) * (1 - f);
    loose.position.set(0.42 + sway * 0.3, 0.02 + (1 - f) * 1.3, 0.24); loose.rotation.set(0, 0.7 + sway * 0.5, sway * 0.7);
  }
  pose();
  return {
    root,
    update(dt) { if (age < 2.7) { age += dt; pose(); } },
    dispose() { root.removeFromParent(); release(); },
  };
};
