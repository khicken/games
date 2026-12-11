# Map audit 3: render performance

Measured with `scripts/perf-probe.mjs` (CPU, triangles and draw calls per pass and per mesh, GPU timer queries) on an
RTX 3060 and i7-12700F at 1920x1080 (low: 1536x864). **No integrated-graphics machine was available.** The GPU is shared
with other jobs, so trust triangles and draw calls first; a GPU or CPU ms value is good to about a factor of two.

## What was wrong

- Every merged mesh covers the whole map, so nothing was ever out of view: Case Quad drew 4.05M triangles in the main
  pass and 1.99M in the shadow pass, and Wade Lagoon's mirror drew 3.1M more.
- Cutting the resolution to a quarter changed nothing on the 3060: the frame was bound by geometry and commands.
- Avatars cost about 3 of 6.3 ms of CPU submission at Case Quad. The mascot's helmet alone was 38 draw calls.
- A long run had JS frames of up to 170 ms (one run). One proven cause is a shader linked on first sight (73 of 88 ms).

## Before and after

Triangles (M) / draw calls / GPU ms / CPU ms. "After" on high is the final code, except winter. Winter, medium, low and
ultra were taken before the last three commits, which removed about 50 more calls at Case Quad. `*` marks GPU readings
taken while another job held the GPU.

| Preset, view | Before | After |
|---|---|---|
| high, Case Quad | 6.04 / 381 / 7.1 / 6.3 | 1.70 / 300 / 5.3 / 4.9 |
| high, Uptown | 5.65 / 201 / 6.5 / 3.9 | 0.77 / 182 / 3.8 / 3.6 |
| high, Wade Lagoon | 9.54 / 327 / 12.4 / 6.7 | 1.67 / 250 / 4.6 / 5.3 |
| high, Mather Quad | 6.31 / 226 / 9.2 / 3.8 | 1.05 / 211 / 4.2 / 3.9 |
| high, Euclid | 6.36 / 231 / 5.1 / 3.3 | 1.19 / 213 / 3.8 / 3.7 |
| high, night | 6.05 / 389 / 5.8 / 5.6 | 1.78 / 309 / 13.5* / 5.5 |
| high, aerial | 5.81 / 287 / 6.5 / 5.7 | 1.79 / 245 / 5.1 / 4.5 |
| high, winter quad | 6.11 / 380 / 5.8 / 7.5 | 1.76 / 335 / 8.0* / 5.6 |
| high, winter lagoon | 6.50 / 209 / 4.4 / 4.3 | 1.42 / 194 / 3.4 / 4.0 |
| medium, Case Quad | 4.80 / 376 / 8.4 / 9.3 | 1.21 / 297 / 3.8 / 7.6 |
| medium, Uptown | 4.46 / 196 / 6.1 / 7.0 | 0.51 / 157 / 3.3 / 4.9 |
| medium, Wade Lagoon | 5.00 / 222 / 4.7 / 5.6 | 0.78 / 169 / 2.1 / 5.5 |
| medium, Mather Quad | 4.86 / 228 / 12.4 / 5.8 | 0.72 / 182 / 4.4 / 6.4 |
| medium, night | 4.80 / 385 / 12.1 / 6.6 | 1.22 / 297 / 11.6* / 9.4 |
| low, Case Quad | 3.61 / 337 / 6.4 / 7.1 | 0.72 / 255 / 2.4 / 4.7 |
| low, Uptown | 3.31 / 167 / 3.2 / 4.7 | 0.27 / 125 / 1.9 / 2.5 |
| low, Wade Lagoon | 3.63 / 176 / 3.0 / 4.2 | 0.47 / 137 / 1.3 / 3.0 |
| low, Mather Quad | 3.54 / 188 / 3.5 / 5.0 | 0.41 / 145 / 1.3 / 3.1 |
| low, night | 3.62 / 346 / 9.9 / 7.8 | 0.73 / 259 / 2.8 / 4.7 |
| ultra, Case Quad | 7.80 / 393 / 8.0 / 7.7 | 2.20 / 344 / 5.8 / 4.5 |
| ultra, Uptown | 7.33 / 215 / 5.5 / 5.5 | 1.07 / 193 / 3.5 / 3.7 |
| ultra, Wade Lagoon | 11.25 / 347 / 10.3 / 9.5 | 2.09 / 253 / 4.6 / 5.2 |
| ultra, Mather Quad | 7.89 / 244 / 11.2 / 6.1 | 1.31 / 214 / 5.3 / 5.2 |
| ultra, night | 7.80 / 398 / 9.2 / 8.3 | 2.24 / 352 / 5.6 / 6.1 |

Case Quad on high, per pass (triangles / calls / GPU ms): shadow 1988k / 127 / 1.1 to 286k / 102 / 0.3, main
4051k / 237 / 4.7 to 1417k / 225 / 3.1 (the helmet merge then took about 20 calls off each). AO 0.25, bloom 0.16 and
grade 0.06 ms are small. Lagoon mirror 3137k / 110 to 465k / 52, averaged over frames.

### Running across campus (18 m/s, 1.3 km, high)

| | Worst frame | Worst JS frame | Frames over 33 ms | Long tasks |
|---|---|---|---|---|
| Before, 3 runs | 567, 133, 117 ms | 170, 14, 85 ms | 37 in the first, 95 and 303 in the loaded A/B runs | up to 410 ms |
| After, final code, 2 runs | 17, 233 ms | 19, 28 ms | 0, 1 | none |

The frame-time columns include other jobs on this GPU: the 233 ms frame had no long JS task. JS time is the fair signal.

### Weak machines (stand-ins, not real laptops)

- Medium at 4x slowed CPU, 1536x864, Case Quad: median 18 to 20 ms, p95 about 33 ms.
- Software GPU (WARP) at 960x540: 280 ms a frame before adaptive resolution worked there, 110 to 155 ms after. Not playable.

## What changed

- `render-cull.ts` (new): splits big static meshes into 64 m cells and draws only the ones in view, per pass; compacts
  instanced meshes to what is in view or casts into it; distance limits per mesh; skips specks a few pixels big; one
  shared depth material family, so shadows stop switching programs.
- `render.ts`: shadows every second frame on low and medium; lean HDR target and half-size bloom there; medium MSAA 4 to
  2; adaptive resolution (1, 0.85, 0.72, 0.6, undone when it does not help, off with `?dpr=fixed`); every shader built up
  front.
- `world-water.ts`: mirror every second frame, without grass and street furniture.
- `world-grass.ts`: grass in tiles, only those in view that have lawn; flowers a separate sparse mesh; none under snow.
- `avatar.ts`, `life-npcs.ts`, `life-racks.ts`, `game.ts`: cheaper avatar shadows and skeletons, helmet merged to two
  meshes, rack slots through the culler, cached look keys.

For other authors: a static mesh over 3000 triangles is chunked automatically. Set `userData.noCull` to opt out. An
InstancedMesh that is rewritten often should use `DynamicDrawUsage`, or bump `userData.cullSource.version`.

## What remains, by value

1. Measure on a real integrated-graphics laptop; everything about iGPU here is inferred.
2. Trees: most of the 1.4M main-pass triangles at Case Quad. A far-LOD crown (`world-trees.ts`) is the next large cut.
3. Avatars: one mesh per avatar, or instancing far ones, would save most of the remaining CPU submission.
4. The seven kiosk and stage booths in `life-places.ts` use a separate mesh per part; merging saves about 25 calls nearby.
5. Adaptive resolution cannot help a CPU-bound machine; those need a preset that lowers the crowd size.
