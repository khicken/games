# Minecraft memory leaks

Last updated: 2026-12-02

## Found
Production build, 240 s flying +x at ~20 blocks/s, then 60 s standing (playwright-core with GPU flags).

- Terrain section-batch pages (render/section-batch.ts) never shrank. Free lists were per size class and never merged. Pages went 50 -> 141 (~700 MB GPU, ~5 MB each).
- Entities in unloaded chunks stayed live forever (frozen, never despawned). Live entities went 360 -> 2414, scene children 101 -> 1123. Mostly items (kelp), falling_block, persistent animals.
- Baseline heap 281 -> 352 MB and rising. Game loop froze at ~210 s (cause not confirmed, context loss suspected).

## Fixed
- section-batch: best-fit alloc over merged free ranges, empty pages freed (one spare kept), and compaction that moves up to 48 slots per frame off the emptiest page with copyBufferSubData. Result: pages follow live vertices (~56-76).
- entities: like vanilla chunk entity storage, entities in an unloaded chunk become save records (stash) and come back when the chunk loads. Linked entities (ridden, leashed, hooked, caravans) stay live. Saves include the stash. Result: 170-400 live entities, heap flat at ~327 MB.

## Open
- Items appear with no player action: worldgen leaves sand/gravel over cave air. Chunk-arrival wakeFluids (world/index.ts:198, fluid-wake.ts:34) triggers water ticks, setBlock neighbour updates (fluids.ts:155), gravity falls (gravity.ts:15-21), then kelp and plants break and drop items (support.ts:272-273, 308). Suggested fix: a worldgen pass that replaces gravity blocks over air. Not done.
- Per-mob CanvasTexture/geometry in entities/model.ts are disposed correctly. Sharing them would be an optimization only.
