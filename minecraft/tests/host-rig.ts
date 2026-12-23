// A real createHost with a fake transport and a flat world, so tests can send it what a guest would send.
import * as nodeModule from "node:module";
import * as THREE from "three";
import type { Entity, GameCtx, PlayerApi } from "../src/game/contracts";
import "../src/game/entities/mob-list";
import { stateOf } from "../src/game/contracts";
import { blockId } from "../src/game/blocks/registry";
import { createEntities } from "../src/game/entities";
import { createInventory } from "../src/game/items";
import { makeBody } from "../src/game/player/physics";
import { PROTOCOL, type ClientMsg, type HostMsg } from "../src/game/net/protocol";

interface Wire {
  onMessage?: (from: string, msg: object) => void;
  onPeer?: (id: string, joined: boolean) => void;
  sent: [string, HostMsg][];
}
const g_ = globalThis as unknown as { __wire: Wire };

// Newer than the Node types the game compiles against.
type Resolve = (specifier: string, context: { parentURL?: string }, next: (specifier: string, context: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks(hooks: { resolve: Resolve }): void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./transport" && context.parentURL?.includes("/net/host.ts")) return { url: new URL("./host-transport.ts", import.meta.url).href, shortCircuit: true };
    return next(specifier, context);
  },
});

export const AIR = 0;
export const STONE = stateOf(blockId("stone"));

export async function hostRig(o: { dim?: "overworld" | "nether"; cheats?: boolean; gameMode?: "survival" | "creative"; inventory?: unknown; player?: Record<string, unknown> } = {}) {
  const { createHost } = await import("../src/game/net/host");
  const wire: Wire = { sent: [] };
  g_.__wire = wire;
  const dim = o.dim ?? "overworld";
  const blocks = new Map<string, number>();
  const k = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const world = {
    dim, seed: 1, ready: () => true,
    getBlock: (x: number, y: number, z: number) => blocks.get(k(x, y, z)) ?? (y < 64 ? STONE : AIR),
    setBlock: (x: number, y: number, z: number, s: number) => (blocks.set(k(x, y, z), s), true),
    getBlockEntity: () => undefined, setBlockEntity() {}, isWaterlogged: () => false, setWaterlogged: () => false,
    isLoaded: () => true, raycast: () => null, collide: () => [], getSkyLight: () => 15, getBlockLight: () => 0,
    getBiome: () => ({ name: "plains", precipitation: "none" }), topY: () => 63, scheduleTick() {}, keep() {}, readyChunk: () => undefined,
  };
  const exploded: { x: number; y: number; z: number; power: number }[] = [];
  const hostBody = makeBody(0.6, 1.8);
  hostBody.pos.set(500, 64, 500);
  const player = { body: hostBody, yaw: 0, pitch: 0, dead: false, gameMode: "survival", sleeping: false, eye: () => new THREE.Vector3(500, 65.6, 500) } as unknown as PlayerApi;
  const ctx = {
    world, player, random: () => 0.5, emit() {}, behaviors: {},
    rules: { difficulty: "normal", cheats: false }, time: { tick: 0, dayTime: 0, day: 0, rain: 0, thunder: 0 }, audio: { play() {} },
  } as unknown as GameCtx;
  const real = createEntities(() => ctx);
  const entities = { ...real, explode: (x: number, y: number, z: number, power: number) => void exploded.push({ x, y, z, power }) };
  const inventory = createInventory(() => ctx);
  Object.assign(ctx, { entities: real, inventory });
  ctx.entities = entities;
  const meta = {
    id: "rig", name: "Rig", seed: 1, rules: ctx.rules, worldSpawn: { x: 0, y: 64, z: 0 },
    players: { Guest: { dim, player: { pos: [0.5, 64, 0.5], ...o.player }, inventory: o.inventory } },
  };
  const link = await createHost({ ctx, dim, world, entities, player, inventory, meta, chat() {} } as never, { gameMode: o.gameMode ?? "survival", cheats: !!o.cheats } as never);
  const send = (m: ClientMsg | Record<string, unknown>) => wire.onMessage!("peer", m);
  send({ t: "hello", v: PROTOCOL, name: "Guest" });
  const guest = (ctx as GameCtx & { playersAll(): PlayerApi[] }).playersAll()[1];
  return {
    ctx, link, send, guest, blocks, exploded,
    health: () => (link.debug!() as { remotes: { hp: number }[] }).remotes[0].hp,
    got: <T extends HostMsg["t"]>(t: T) => wire.sent.map(([, m]) => m).filter((m): m is Extract<HostMsg, { t: T }> => m.t === t),
    entities: (type: string): Entity[] => [...real.all()].filter((e) => e.type === type),
    block: (name: string) => stateOf(blockId(name)),
  };
}

// An inventory save with these stacks in the first slots, as a guest's record holds it.
export function invOf(...stacks: ([string, number] | { item: string; count: number; data?: object; ench?: object })[]) {
  const inv = createInventory(() => ({}) as GameCtx);
  stacks.forEach((s, i) => inv.setSlot(i, Array.isArray(s) ? { item: s[0], count: s[1] } : (s as never)));
  return inv.save();
}
