import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { HEIGHT, MIN_Y } from "../src/game/contracts";
import { generateChunk } from "../src/game/worldgen/index";
import { overworldGen, type ChunkCtx } from "../src/game/worldgen/overworld";
import { createWriter } from "../src/game/worldgen/rng";
import { startIn, STRUCT, STRUCTS, strongholds, type Start } from "../src/game/worldgen/structure-grid";
import { GENS } from "../src/game/worldgen/structures";

const SEED = 2024;
const blank = (): Start => ({ name: "", cx: 0, cz: 0, x: 0, y: 0, z: 0, seed: 0, ws: 0, biome: 0 });

function starts(seed: number, name: string, max: number): Start[] {
  const d = STRUCT[name];
  if (name === "stronghold") return strongholds(seed).slice(0, max);
  const out: Start[] = [];
  const R = d.spacing === 1 ? 40 : 6;
  for (let rx = -R; rx <= R && out.length < max; rx++) {
    for (let rz = -R; rz <= R && out.length < max; rz++) {
      const t = blank();
      if (startIn(seed, d, rx, rz, t)) out.push({ ...t });
    }
  }
  return out;
}

test("no structure writes outside its reach", () => {
  const g = overworldGen(SEED);
  for (const d of STRUCTS) {
    if (d.name === "ocean_monument") continue;
    for (const s of starts(SEED, d.name, 3)) {
      for (let cx = s.cx - d.reach - 3; cx <= s.cx + d.reach + 3; cx++) {
        for (let cz = s.cz - d.reach - 3; cz <= s.cz + d.reach + 3; cz++) {
          if (Math.max(Math.abs(cx - s.cx), Math.abs(cz - s.cz)) <= d.reach) continue;
          const blocks = new Uint16Array(256 * HEIGHT);
          for (let i = 0; i < blocks.length; i++) blocks[i] = (i >> 8) + MIN_Y < 50 ? 1 : 0;
          const init = blocks.slice();
          const w = createWriter(cx, cz, blocks);
          const ctx = d.dim === "overworld"
            ? ({ g, cx, cz, blocks, biomes: new Uint8Array(256), surface: new Int16Array(256).fill(63), cave: new Uint8Array(blocks.length) } as unknown as ChunkCtx)
            : null;
          GENS[s.name](ctx, w, s);
          let cells = w.blockEntities.length + w.entities.length;
          for (let i = 0; i < blocks.length; i++) if (blocks[i] !== init[i]) cells++;
          assert.equal(cells, 0, `${d.name} at chunk ${s.cx},${s.cz} writes into chunk ${cx},${cz} beyond reach ${d.reach}`);
        }
      }
    }
  }
});

test("structure chunks do not depend on generation order", () => {
  const list: [number, number][] = [];
  for (const name of ["village", "mineshaft", "desert_pyramid", "pillager_outpost"]) {
    const s = starts(SEED, name, 1)[0];
    if (!s) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) list.push([s.cx + dx, s.cz + dz]);
  }
  const hash = (cx: number, cz: number) => {
    const c = generateChunk(SEED, "overworld", cx, cz);
    return createHash("md5").update(Buffer.from(c.blocks.buffer, c.blocks.byteOffset, c.blocks.byteLength)).update(JSON.stringify(c.blockEntities)).digest("hex");
  };
  const fwd = list.map(([cx, cz]) => hash(cx, cz));
  const rev = list.map(([cx, cz]) => [cx, cz] as const).reverse().map(([cx, cz]) => hash(cx, cz)).reverse();
  assert.deepEqual(fwd, rev);
});
