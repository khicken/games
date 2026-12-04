// Recorded CC0 clips under public/sounds (sources in public/sounds/LICENSES.md), keyed by the
// resolved synth key, so aliases like block place -> break reach them. The synth stays the fallback.
export const SAMPLE_BASE = "/minecraft/sounds/";

const n = (prefix: string, count: number): string[] => Array.from({ length: count }, (_, i) => `${prefix}_${i + 1}.mp3`);

const llama = {
  ambient: n("entity/llama_ambient", 6),
  hurt: n("entity/llama_hurt", 2),
  death: n("entity/llama_death", 2),
};
const cow = {
  ambient: n("entity/cow_ambient", 3),
  hurt: n("entity/cow_hurt", 2),
  death: n("entity/cow_death", 1),
};

export const SAMPLE_FILES: Record<string, string[]> = {
  "block.stone.step": n("block/stone_step", 5),
  "block.stone.break": n("block/stone_break", 5),
  "block.wood.step": n("block/wood_step", 5),
  "block.wood.break": n("block/wood_break", 5),
  "block.grass.step": n("block/grass_step", 5),
  "block.grass.break": n("block/grass_break", 5),
  "block.gravel.step": n("block/gravel_step", 5),
  "block.gravel.break": n("block/gravel_break", 5),
  "block.sand.step": n("block/sand_step", 5),
  "block.sand.break": n("block/sand_break", 3),
  "block.snow.step": n("block/snow_step", 5),
  "block.snow.break": n("block/snow_step", 5),
  "block.wool.step": n("block/wool_step", 5),
  "block.wool.break": n("block/wool_step", 5),
  "block.wooden_door.open": n("block/wooden_door_open", 2),
  "block.wooden_door.close": n("block/wooden_door_close", 4),
  "block.chest.open": n("block/chest_open", 3),
  "block.chest.close": n("block/chest_close", 3),
  "entity.generic.eat": n("entity/generic_eat", 6),
  "entity.generic.drink": n("entity/generic_drink", 3),
  "entity.player.burp": n("entity/player_burp", 3),
  "entity.player.hurt": n("entity/player_hurt", 3),
  "entity.sheep.ambient": n("entity/sheep_ambient", 5),
  "entity.sheep.hurt": n("entity/sheep_hurt", 3),
  "entity.sheep.death": n("entity/sheep_death", 2),
  "entity.cow.ambient": cow.ambient,
  "entity.cow.hurt": cow.hurt,
  "entity.cow.death": cow.death,
  "entity.mooshroom.ambient": cow.ambient,
  "entity.mooshroom.hurt": cow.hurt,
  "entity.mooshroom.death": cow.death,
  "entity.pig.ambient": n("entity/pig_ambient", 4),
  "entity.pig.hurt": n("entity/pig_hurt", 2),
  "entity.pig.death": n("entity/pig_death", 2),
  "entity.chicken.ambient": n("entity/chicken_ambient", 4),
  "entity.chicken.hurt": n("entity/chicken_hurt", 2),
  "entity.chicken.death": n("entity/chicken_death", 1),
  "entity.horse.ambient": n("entity/horse_ambient", 4),
  "entity.horse.hurt": n("entity/horse_hurt", 2),
  "entity.horse.death": n("entity/horse_death", 2),
  "entity.llama.ambient": llama.ambient,
  "entity.llama.hurt": llama.hurt,
  "entity.llama.death": llama.death,
  "entity.llama.spit": n("entity/llama_spit", 1),
  "entity.trader_llama.ambient": llama.ambient,
  "entity.trader_llama.hurt": llama.hurt,
  "entity.trader_llama.death": llama.death,
};

export interface SampleBank {
  pick(key: string): AudioBuffer | null;
  dispose(): void;
}

export function createSampleBank(ctx: BaseAudioContext, base = SAMPLE_BASE): SampleBank {
  const ready = new Map<string, AudioBuffer[]>();
  let disposed = false;
  if (typeof fetch !== "function" || typeof ctx.decodeAudioData !== "function") {
    return { pick: () => null, dispose() {} };
  }
  const decoded = new Map<string, Promise<AudioBuffer | null>>();
  const load = (file: string): Promise<AudioBuffer | null> => {
    let p = decoded.get(file);
    if (!p) {
      p = fetch(base + file)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${file}`))))
        .then((b) => ctx.decodeAudioData(b))
        .catch((err: unknown) => {
          console.warn(`sound sample ${file} failed, using synth`, err);
          return null;
        });
      decoded.set(file, p);
    }
    return p;
  };
  for (const [key, files] of Object.entries(SAMPLE_FILES)) {
    void Promise.all(files.map(load)).then((bufs) => {
      const ok = bufs.filter((b): b is AudioBuffer => b !== null);
      if (!disposed && ok.length) ready.set(key, ok);
    });
  }
  return {
    pick(key) {
      const list = ready.get(key);
      return list ? list[Math.floor(Math.random() * list.length)] : null;
    },
    dispose() {
      disposed = true;
      ready.clear();
    },
  };
}
