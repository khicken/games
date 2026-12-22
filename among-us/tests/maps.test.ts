import assert from "node:assert/strict";
import { test } from "node:test";
import { JOB_KINDS, MAX_PLAYERS, type MapId } from "../src/shared/contracts";
import { MAPS } from "../src/maps";
import { blocked, solidOf } from "../src/shared/physics";
import { findPath } from "../src/shared/nav";

const only = process.env.MAP as MapId | undefined;
for (const map of Object.values(MAPS).filter((m) => !only || m.id === only))
  test(`map ${map.id}`, () => {
    const s = solidOf(map);
    assert.ok(map.zones.length >= 9 && map.zones.length <= 13, "9 to 13 zones");
    assert.equal(map.spawns.length, MAX_PLAYERS);
    assert.ok(map.stations.length >= 16, "16 stations");
    for (const k of JOB_KINDS) assert.ok(map.stations.some((j) => j.kind === k), `station kind ${k}`);
    assert.equal(map.troubles.dim.panels.length, 1);
    assert.equal(map.troubles.crisis.panels.length, 2);
    assert.ok(map.hatches.length >= 6, "6 hatches");
    const ids = [...map.stations, ...map.hatches, ...map.troubles.dim.panels, ...map.troubles.crisis.panels].map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, "unique ids");
    for (const h of map.hatches) for (const l of h.links) assert.ok(map.hatches.find((o) => o.id === l)?.links.includes(h.id), `hatch link ${h.id}-${l}`);
    // Every point is a place that a bird can stand on.
    const pts = { ...Object.fromEntries(map.spawns.map((p, i) => [`spawn${i}`, p])), ...Object.fromEntries([...map.stations, ...map.hatches, ...map.troubles.dim.panels, ...map.troubles.crisis.panels].map((p) => [p.id, p])) };
    for (const [id, p] of Object.entries(pts)) {
      assert.ok(!blocked(s, p.x, p.z), `${id} is free`);
      const path = findPath(map, map.spawns[0], p);
      assert.ok(path, `${id} has a path`);
      const end = path![path!.length - 1];
      assert.ok(Math.hypot(end.x - p.x, end.z - p.z) < 1, `path ends at ${id}`);
    }
    for (const j of map.stations) {
      const z = map.zones.find((o) => o.id === j.zone);
      assert.ok(z && j.x >= z.x0 && j.x <= z.x1 && j.z >= z.z0 && j.z <= z.z1, `${j.id} is in zone ${j.zone}`);
    }
  });
