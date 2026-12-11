// All the small outdoor details of campus: signs, street furniture, ground decals. The parts are in details-*.ts; this
// file runs them over the real campus and makes four merged meshes out of the result (solid things, small things seen
// close up, sign faces, ground decals). Inventory and sources: memory/cwru-details.md.

import * as THREE from "three";
import { groundLayer } from "./ground-layers";
import type { Building, CampusData, Collider, XZ } from "./contracts";
import { buildAuto, decalCanvas } from "./details-auto";
import { B_PATH, Boards, clearPavement, Decals, doorsAt, SiteMap, Stamps, type Site } from "./details-kit";
import { buildMapped } from "./details-mapped";
import { buildBusStops, buildPlaces, makeProtos } from "./details-props";
import { buildGarden } from "./details-garden";
import { buildSigns } from "./details-signs";
import { buildSports, paintSportCells } from "./details-sports";
import { addSnow, ENV } from "./render-env";
import { freeCanvas } from "./sign-pack";
import { bendMarked } from "./world-brush";
import type { Terrain } from "./world-geom";

export interface Details {
  group: THREE.Group;
  colliders: Collider[];
  counts: Record<string, number>;
  update(): void;
  dispose(): void;
}

export function* createDetails(data: CampusData, terrain: Terrain): Generator<void, Details, void> {
  const s: Site = { data, terrain, map: new SiteMap(data), solid: new Stamps(), near: new Stamps(), boards: new Boards(), decals: new Decals(terrain), colliders: [], doors: doorsAt(data), keep: [], counts: {} };
  // the way in to every door stays clear
  for (const d of s.doors) s.map.line([[d.x, d.z], [d.x + d.nx * 5, d.z + d.nz * 5]], d.w / 2 + 0.6, B_PATH);
  yield;
  yield* buildSports(s); // first: its paint lies under every other ground decal
  const protos = makeProtos();
  buildSigns(s, (b: Building): XZ | null => {
    const d = s.doors.find((q) => q.b === b);
    return d ? [d.x, d.z] : null;
  });
  yield;
  buildPlaces(s, protos);
  buildBusStops(s, protos);
  buildMapped(s, protos);
  yield;
  yield* buildAuto(s, protos);
  yield* buildGarden(s);
  yield;
  clearPavement(s);
  for (const p of Object.values(protos)) p.g.dispose();
  yield;

  const group = new THREE.Group();
  group.name = "details";
  group.userData.counts = s.counts;
  const junk: { dispose(): void }[] = [];
  const mesh = (name: string, g: THREE.BufferGeometry | null, m: THREE.Material, shadow: boolean) => {
    if (!g) return;
    const o = new THREE.Mesh(g, m);
    o.name = name;
    o.castShadow = shadow;
    o.receiveShadow = true;
    group.add(o);
    junk.push(g);
  };
  const mat = bendMarked(addSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 }), 0.6, "details"), true);
  mesh("details-solid", s.solid.build(), mat, true);
  mesh("details-near", s.near.build(), mat, false);
  yield;
  const b = s.boards.build();
  let signMat: THREE.MeshStandardMaterial | null = null;
  if (b) {
    signMat = new THREE.MeshStandardMaterial({ map: b.tex, emissiveMap: b.tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mesh("details-signs", b.geo, signMat, false);
    junk.push(b.tex, signMat);
  }
  yield;
  const tex = new THREE.CanvasTexture(paintSportCells(decalCanvas()));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  freeCanvas(tex);
  const ground = addSnow(new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95 }), 0.9, "details-ground");
  groundLayer(ground, 7);
  mesh("details-ground", s.decals.build(), ground, false);
  junk.push(mat, tex, ground);
  return {
    group,
    colliders: s.colliders,
    counts: s.counts,
    update() {
      if (signMat) signMat.emissiveIntensity = ENV.night.value * 0.4;
    },
    dispose() {
      for (const j of junk) j.dispose();
    },
  };
}
