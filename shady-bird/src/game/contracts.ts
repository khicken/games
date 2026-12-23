import type * as THREE from "three";
import type { Look, MapDef, Vec } from "../shared/contracts";

export type Quality = "low" | "high";

export interface MapScene {
  root: THREE.Group;
  sky: { background: string; fog: string; key: string; keyIntensity: number; ambient: string; ambientIntensity: number };
  setTrouble(kind: "dim" | "crisis" | null): void; // the scene shows it: lights off, steam, moving lights
  update(dt: number, t: number, me: Vec): void;
  dispose(): void;
}
export type BuildScene = (map: MapDef, q: Quality) => MapScene;

export interface Bird {
  root: THREE.Group; // origin at the feet; faces +z at yaw 0
  setLook(look: Look): void;
  setSpirit(on: boolean): void;
  // speed in m/s drives the waddle. pose holds a special action.
  update(dt: number, t: number, speed: number): void;
  play(a: "peck" | "flap" | "bag" | "startle" | "cheer"): void;
  dispose(): void;
}
export type CreateBird = (look: Look) => Bird;
export type CreateFeathers = (look: Look) => { root: THREE.Group; update(dt: number): void; dispose(): void };

// What the page gives the 3D view each frame, and what the view tells the page.
export type ViewBird = { slot: number; name: string; look: Look; x: number; z: number; yaw: number; speed: number; spirit: boolean; me: boolean; mate: boolean; busy: boolean };
export type ViewMarker = { id: string; x: number; z: number; kind: "job" | "fix" | "bell" | "hatch"; near: boolean };
export type ViewFrame = { birds: ViewBird[]; bodies: { slot: number; look: Look; x: number; z: number }[]; markers: ViewMarker[]; me: Vec; vision: number; unlimited: boolean; trouble: "dim" | "crisis" | null; next: Vec | null /* the next job of this player */ };
export interface View {
  loadMap(map: MapDef, build: BuildScene): void;
  render(dt: number, t: number, f: ViewFrame): void;
  act(slot: number, a: Parameters<Bird["play"]>[0]): void;
  puff(x: number, z: number, kind: "feathers" | "poof" | "sparkle"): void;
  shake(amount: number): void;
  resize(): void;
  setQuality(q: Quality): void;
  readonly fps: number;
  dispose(): void;
}
