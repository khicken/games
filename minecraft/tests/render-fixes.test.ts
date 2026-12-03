// Run: npx tsx --test tests/render-fixes.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createClouds } from "../src/game/render/clouds";

test("fancy clouds free the old GL buffers each time the mesh is rebuilt", () => {
  const scene = new THREE.Scene();
  const clouds = createClouds(scene);
  clouds.setMode("fancy");
  const group = scene.children[0] as THREE.Group;
  const geo = (group.children[0] as THREE.Mesh).geometry;
  let disposed = 0;
  geo.addEventListener("dispose", () => disposed++);
  const white: [number, number, number] = [1, 1, 1];
  clouds.update(0.05, new THREE.Vector3(0, 100, 0), white, white);
  const first = disposed;
  assert.ok(first >= 1, "first build disposes the empty geometry's buffers");
  clouds.update(0.05, new THREE.Vector3(0, 100, 0), white, white);
  assert.equal(disposed, first, "no rebuild without crossing a cloud cell");
  clouds.update(0.05, new THREE.Vector3(500, 100, 0), white, white);
  assert.equal(disposed, first + 1, "crossing cells rebuilds and disposes the previous buffers");
  clouds.dispose();
});
