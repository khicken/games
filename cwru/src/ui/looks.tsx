"use client";

// Wardrobe data: cosmetic unlock levels and a 3D avatar factory for the preview.
// Uses the real createAvatar from @/game/avatar; the blocky stand-in remains as a fallback if it throws.

import * as THREE from "three";
import type { AnimState, Avatar, AvatarLook } from "@/game/contracts";
import { UNLOCKS, UNLOCK_NAMES } from "@/game/life-progress";
import { createAvatar } from "@/game/avatar";

/** Cosmetic id per the life module: "<slot>-<value>" for hat-*, top-*, print-*. */
export function itemId(slot: "hat" | "top" | "print" | "hair" | "bottom", value: string) {
  return `${slot}-${value}`;
}

/** Level needed for an item, or 0 if free / already unlocked. */
export function lockLevel(id: string, level: number, unlocked: readonly string[]): number {
  const need = UNLOCKS[id];
  if (need === undefined || level >= need || unlocked.includes(id)) return 0;
  return need;
}

export function unlocksAt(level: number): string[] {
  return Object.entries(UNLOCKS)
    .filter(([, l]) => l === level)
    .map(([id]) => UNLOCK_NAMES[id] ?? id);
}

/** Replace any locked item with a free one, so a saved look never wears something locked. */
export function sanitizeLook(l: AvatarLook, level: number, unlocked: readonly string[]): AvatarLook {
  const o = { ...l };
  if (lockLevel(itemId("hat", o.hat), level, unlocked)) o.hat = "beanie";
  if (lockLevel(itemId("top", o.top), level, unlocked)) o.top = "hoodie";
  if (lockLevel(itemId("print", o.topPrint), level, unlocked)) o.topPrint = "none";
  return o;
}

// ---------------------------------------------------------------------------------------------
// Avatar factory

export type AvatarFactory = (look: AvatarLook) => Avatar;
let factory: AvatarFactory | null = createAvatar;
/** The integrator (or avatar module) can register the real factory: setAvatarFactory(createAvatar). */
export function setAvatarFactory(f: AvatarFactory) {
  factory = f;
}
export function makeAvatar(look: AvatarLook): Avatar {
  if (factory) {
    try {
      return factory(look);
    } catch (e) {
      console.warn("avatar factory failed, using fallback", e);
    }
  }
  return blocky(look);
}

function blocky(look: AvatarLook): Avatar {
  const root = new THREE.Group();
  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mat = (c: string, rough = 0.8) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: rough });
    mats.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = root) => {
    const g = new THREE.BoxGeometry(w, h, d);
    geos.push(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const build = (l: AvatarLook) => {
    root.clear();
    mats.forEach((m) => m.dispose());
    geos.forEach((g) => g.dispose());
    mats.length = geos.length = 0;
    const skin = mat(l.skin, 0.6);
    const top = mat(l.topColor);
    const bot = mat(l.bottomColor);
    const shoe = mat(l.shoes, 0.5);
    const hair = mat(l.hairColor, 0.9);
    const legH = l.bottom === "shorts" || l.bottom === "skirt" ? 0.42 : 0.82;
    box(0.16, 0.12, 0.28, shoe, -0.1, 0.06, -0.03);
    box(0.16, 0.12, 0.28, shoe, 0.1, 0.06, -0.03);
    box(0.15, 0.78, 0.17, l.bottom === "shorts" || l.bottom === "skirt" ? skin : bot, -0.1, 0.51, 0);
    box(0.15, 0.78, 0.17, l.bottom === "shorts" || l.bottom === "skirt" ? skin : bot, 0.1, 0.51, 0);
    if (legH < 0.8) box(l.bottom === "skirt" ? 0.44 : 0.38, 0.32, l.bottom === "skirt" ? 0.3 : 0.22, bot, 0, 0.78, 0);
    const puff = l.top === "puffer" ? 0.06 : 0;
    box(0.44 + puff, 0.62, 0.24 + puff, top, 0, 1.2, 0);
    box(0.12 + puff, 0.58, 0.14 + puff, l.top === "tee" ? skin : top, -0.29 - puff / 2, 1.18, 0);
    box(0.12 + puff, 0.58, 0.14 + puff, l.top === "tee" ? skin : top, 0.29 + puff / 2, 1.18, 0);
    if (l.top === "labcoat") box(0.46, 0.5, 0.26, mat("#f4f6f8"), 0, 0.92, 0);
    if (l.topPrint !== "none") box(0.24, 0.12, 0.01, mat(l.topPrint === "spartans" || l.topPrint === "number" ? "#ffffff" : "#a6d2e6", 0.5), 0, 1.3, -0.125 - puff / 2);
    box(0.1, 0.08, 0.1, skin, 0, 1.55, 0);
    const head = box(0.3, 0.32, 0.3, skin, 0, 1.74, 0);
    void head;
    if (l.hair !== "bald") {
      const big = l.hair === "afro" ? 0.12 : l.hair === "curly" ? 0.05 : 0.02;
      box(0.32 + big, 0.12 + big, 0.32 + big, hair, 0, 1.88 + big / 3, 0.01);
      if (l.hair === "long" || l.hair === "ponytail") box(0.3, l.hair === "long" ? 0.4 : 0.3, 0.08, hair, 0, 1.68, 0.17);
      if (l.hair === "bun") box(0.14, 0.14, 0.14, hair, 0, 1.98, 0.12);
    }
    // Face
    const eye = mat("#1b1b1b", 0.4);
    box(0.04, 0.05, 0.01, eye, -0.07, 1.76, -0.151);
    box(0.04, 0.05, 0.01, eye, 0.07, 1.76, -0.151);
    if (l.glasses) {
      const gm = mat("#111111", 0.3);
      box(0.28, 0.025, 0.02, gm, 0, 1.77, -0.16);
    }
    if (l.hat !== "none") {
      const hm = mat(l.hatColor);
      if (l.hat === "beanie") box(0.34, 0.16, 0.34, hm, 0, 1.95, 0);
      if (l.hat === "cap") {
        box(0.34, 0.12, 0.34, hm, 0, 1.94, 0);
        box(0.3, 0.03, 0.16, hm, 0, 1.89, -0.22);
      }
      if (l.hat === "earmuffs") {
        box(0.08, 0.14, 0.14, hm, -0.18, 1.74, 0);
        box(0.08, 0.14, 0.14, hm, 0.18, 1.74, 0);
      }
      if (l.hat === "grad") {
        box(0.3, 0.1, 0.3, mat("#111111"), 0, 1.95, 0);
        box(0.46, 0.03, 0.46, mat("#111111"), 0, 2.01, 0);
      }
    }
    if (l.backpack) box(0.34, 0.42, 0.16, mat("#1d2a52"), 0, 1.2, 0.2);
  };
  build(look);
  let t = 0;
  return {
    root,
    height: 1.9,
    setLook: build,
    setHeld() {},
    update(dt: number, _a: AnimState) {
      t += dt;
      root.position.y = Math.sin(t * 2) * 0.008;
    },
    dispose() {
      mats.forEach((m) => m.dispose());
      geos.forEach((g) => g.dispose());
    },
  };
}
