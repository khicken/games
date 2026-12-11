# Map audit 3: loading and memory (perf-load)

Measured with `scripts/load-bench.mjs` on production builds (`next build --webpack`, `next start`), cold cache, 4x CPU
throttle and Fast 4G, base (5396914) and new back to back. The GPU was shared with other agents, so times vary by
10-40% between runs; sizes and memory do not.

## What was wrong

- The menu waited for the 3D code and the campus data, then for a campus build in one 14 s main-thread task.
- Play built a second campus, a second WebGL context and every shader again, in one 5-7 s task. Two contexts cannot
  share anything. The title's context stayed alive with 82 MB of textures.
- Creating the walkers and club tables was a further 2.6 s in one task (seen after the fixes above).
- Textures: the building-sign atlas was 132 MB and the street-sign atlas 85 MB, mostly empty or repeated cells.
- Geometry: unindexed triangles, 32-bit normals and colours, and a CPU copy of everything kept (160 MB).
- Data: 447 KB gzipped, coordinates stored as absolute numbers.

## Before and after

| | Before | After |
|---|---|---|
| Transferred, whole load | 1173 KB | 1075 KB |
| Transferred before the menu can show | about 1058 KB | under 261 KB |
| Time to menu | 16.2 / 16.4 s | 1.0 / 0.8 s |
| Start of page load to playing, Play pressed at once (2 runs) | 31.9 / 28.9 s | 20.4 / 17.5 s |
| Play to first frame, Play pressed at once (2 runs) | 15.4 / 12.1 s | 18.9 / 16.3 s (pressed 15 s sooner) |
| Play to first frame, after 22 s on the menu (1 run) | 14.0 s | 4.5 s |
| Play again after Leave (medium, no throttle) | rebuilt | about 1 s |
| Longest main-thread block before Play | 14.4 s | 0.6 s |
| Longest main-thread block after Play | 7.1 s | 0.8 s |
| HUD over an empty scene | 0 ms | 0 ms |
| JS heap | 100 MB | 75 MB |
| Array buffers (CPU geometry) | 160 MB | 45 MB |
| GPU buffers | 139 MB | 101 MB |
| GPU textures | 504 MB (422 + 82 left behind) | 309 MB |
| GPU render buffers | 45 MB | 46 MB |
| No throttle: menu / Play to frame (1 run each) | 6.8 s / 4.6 s | 0.4 s / 2.5 s |

Draw calls, static scene, before and after: Case Quad 181 and 181, Uptown 162 and 162. Full game at the Case Quad
spawn: 387-404 before, 378-385 after (varies with who is walking by). Triangles are equal in all 16 compared views;
mean pixel difference at most 0.23 of 255. Sheets: `shots/perf-load/contact-views.png`, `contact-signs.png`.

## What changed

- `game/stage.ts`: title and game share one renderer, scene, world and set of buildings. Play adopts it; Leave returns it.
- `game/loading.ts`: builders are generators run in 16 ms slices, plus the progress signal.
- `stage.ts` `warm()`: shaders compile in parallel, then objects are uploaded in small hidden batches.
- `game/boot.ts`: the 3D code loads lazily, right after the menu. `ui/looks.tsx` no longer imports three.
- `game/geo-pack.ts`: static geometry is indexed, normals and colours are 16-bit, CPU copies are freed after upload.
- `game/sign-pack.ts`: sign atlases packed tightly, repeated signs share a cell, pixels follow the sign's real height.
- `build-campus.mjs` and `data/campus.ts`: rings and trees stored as steps. The decoded data has the same SHA-256.

## For the UI

`import { onLoadProgress, loadState } from "@/game/loading"`. `onLoadProgress(cb)` calls back at once and on each change
with `{ p, label, ready }`: `p` 0..1, `label` short plain text, `ready` true only once the scene has been drawn.
It returns an unsubscribe function. The window event `cwru:load` carries the same object in `detail`.
`startGame()` resolves after the first frame, so a HUD shown on its promise never sits over an empty scene.

## What remains, by size

1. Building the campus still costs 12-19 s of throttled CPU when Play is pressed at once. Next step: a worker, or
   nearest-first building (play with the near campus, add the rest after).
2. Textures are 309 MB on the GPU: facade textures are now the largest part.
3. Campus data is 355 KB of the 1075 KB transferred.
4. Blocks of up to 0.8 s remain in a few single steps (throttled).
5. Not mine, in both builds: white house shapes float in the sky above the Case Quad (top of the caseQuad view).
