// Builds public/sfx/ (the recorded ambience and effects) from Freesound recordings, CC0 and CC BY only.
//
//   node scripts/sfx-build.mjs --fetch      download each HQ preview (no login) into its own new empty folder under the
//                                           OS temp dir, then cut, loop and encode everything (needs ffmpeg with libopus)
//   node scripts/sfx-build.mjs --raw        re-cut from the last download (paths kept in <tmp>/cwru-sfx-raw.json)
//   node scripts/sfx-build.mjs --fake       noise stand-ins with the same names, for testing the game code only.
//                                           Never commit these: the manifest says fake:true and CREDITS.md is not written.
//   node scripts/sfx-build.mjs --reloop [name ...]
//                                           re-cut loops from the shipped files themselves (no download): a new section
//                                           (RECUT below) and / or the padded seam. Costs one more Opus generation.
//
// Writes public/sfx/<name>.ogg (Opus), public/sfx/manifest.json (what the game loads: files, loop / sprite offsets,
// CC BY lines) and public/sfx/CREDITS.md. Beds are cut to one length, the seam crossfaded offline (equal power) so they
// loop without a click, and brought to one loudness, so the mixer in audio-amb.ts only rides gains. Opus garbles the
// first and last few ms of a file, which clicks at the seam (a 3 s idle loop clicked every pass), so every loop is
// stored with PAD s of itself on each side ([tail | loop | head]) and the game loops between loopStart = pad and
// loopEnd = pad + dur. One-shot sets
// (steps, strokes) are cut at their onsets into a sprite: one file, offsets in the manifest.
// Every pick and why: memory/cwru-sound.md. Change a pick here, rerun, and the credits follow.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "sfx");
const RAWLIST = join(tmpdir(), "cwru-sfx-raw.json");
const SR = 48000;
const MAX_BYTES = 15 * 1024 * 1024;
const CDN = "https://cdn.freesound.org/previews/";
const LIC = {
  CC0: { name: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/", by: false },
  BY3: { name: "CC BY 3.0", url: "https://creativecommons.org/licenses/by/3.0/", by: true },
  BY4: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/", by: true },
};

// id, user id (for the preview URL), title, author, licence. What each becomes is in OUTS below.
const SRC = {
  391480: [1050391, "CollegeAtmosphereOnABreezyDayApril2017", "kvgarlic", "CC0"],
  723696: [12863902, "City Ambience, Night", "HECKFRICKER", "CC0"],
  267715: [1050391, "SpringBirdsInBackyardMarch22nd2015", "kvgarlic", "CC0"],
  454024: [612689, "forest backyard residential winter birds chickadees distant skyline", "kyles", "CC0"],
  405561: [5121236, "Wind, Realistic, A.wav", "InspectorJ", "BY4"],
  454072: [612689, "loop smooth muffled rushing air tone skyline traffic distant wind trees forest", "kyles", "CC0"],
  217611: [4059975, "Bus going down street.wav", "Steph_Nii", "CC0"],
  189171: [718214, "RAIN_STREET_5-22-2013.AIF", "edwardewilliams", "BY3"],
  452441: [612689, "balcony alley winter snow blowing +distant traffic, birds, skyline Verdun, Montreal", "kyles", "CC0"],
  769034: [189568, "Farmer's Market Chatter RX", "greysound", "CC0"],
  326097: [1050391, "LakeWavesOct25th2015", "kvgarlic", "CC0"],
  138573: [1050391, "CreekDec182011", "kvgarlic", "CC0"],
  474458: [2337290, "Concrete Hallway with Air Conditioner", "ecfike", "CC0"],
  495399: [10725617, "Public Swimming Pool Atmosphere.wav", "tosha73", "CC0"],
  422996: [8448018, "Espai wellness swimming pool.wav", "InsEMT", "CC0"],
  433585: [5618682, "Car Door", "jackthemurray", "CC0"],
  200973: [3430035, "Car Engine Start, Idle, and Revving.wav", "NHumphrey", "CC0"],
  717553: [97550, "220329 Car honks, drives off, EM272, Toronto", "TRP", "CC0"],
  556042: [9250976, "Footsteps_Mountain_Boots_Grass_Mono.wav", "Nox_Sound", "CC0"],
  558472: [9250976, "Footsteps_Mountain_Boots_Rock_Walk_Sequence_Mono.wav", "Nox_Sound", "CC0"],
  555868: [9250976, "Footsteps_Mountain_Boots_Tile_Mono.wav", "Nox_Sound", "CC0"],
};

// What the game gets. bed: a seamless loop of len s from start s. shots: n onsets cut into a sprite.
// clip: one piece (start, len; omit for all). loudest / steadiest: the window of len s with the most / steadiest level.
// ch: 1 or 2. kbps: Opus bitrate. lazy: fetched only when the player gets near it (the rest load on Play).
const OUTS = [
  // campus-day, crowd, birds-winter: sections chosen 2026-12-13 by the offline speech scan (memory/cwru-sound.md)
  { name: "campus-day", id: 391480, as: "bed", start: 43, len: 45.5, ch: 2, kbps: 64 },
  { name: "campus-night", id: 723696, as: "bed", start: 20, len: 80, ch: 2, kbps: 56 },
  { name: "birds-spring", id: 267715, as: "bed", start: 10, len: 70, ch: 2, kbps: 64, lazy: true },
  { name: "birds-winter", id: 454024, as: "bed", start: 31, len: 52.5, ch: 2, kbps: 56 },
  { name: "wind", id: 405561, as: "bed", start: 2, len: 40, ch: 2, kbps: 56 },
  { name: "traffic", id: 454072, as: "bed", start: 10, len: 70, ch: 2, kbps: 48 },
  { name: "bus", id: 217611, as: "clip", ch: 2, kbps: 64, lazy: true },
  { name: "rain", id: 189171, as: "bed", start: 30, len: 50, ch: 2, kbps: 64, lazy: true },
  { name: "snow", id: 452441, as: "bed", start: 5, len: 60, ch: 2, kbps: 48 },
  { name: "crowd", id: 769034, as: "bed", start: 108, len: 29.14, ch: 2, kbps: 64 },
  { name: "lagoon", id: 326097, as: "bed", start: 10, len: 50, ch: 2, kbps: 56, lazy: true },
  { name: "brook", id: 138573, as: "bed", start: 20, len: 50, ch: 2, kbps: 56, lazy: true },
  { name: "room", id: 474458, as: "bed", start: 10, len: 40, ch: 2, kbps: 40, lazy: true },
  { name: "pool", id: 495399, as: "bed", start: 15, len: 60, ch: 2, kbps: 56, lazy: true },
  { name: "swim", id: 422996, as: "shots", n: 6, pre: 0.08, post: 0.9, gap: 0.7, ch: 1, kbps: 48, lazy: true },
  { name: "car-door", id: 433585, as: "clip", ch: 2, kbps: 64, lazy: true },
  { name: "car-idle", id: 200973, as: "steadiest", len: 3, from: 3, ch: 1, kbps: 48, loop: true, lazy: true },
  { name: "car-rev", id: 200973, as: "loudest", len: 2.5, from: 3, ch: 1, kbps: 48, lazy: true },
  { name: "car-horn", id: 717553, as: "loudest", len: 0.8, from: 0, to: 4, ch: 2, kbps: 64, lazy: true },
  { name: "step-grass", id: 556042, as: "shots", n: 8, pre: 0.03, post: 0.32, gap: 0.3, ch: 1, kbps: 40 },
  { name: "step-hard", id: 558472, as: "shots", n: 8, pre: 0.03, post: 0.3, gap: 0.3, ch: 1, kbps: 40 },
  { name: "step-floor", id: 555868, as: "shots", n: 8, pre: 0.03, post: 0.3, gap: 0.3, ch: 1, kbps: 40, lazy: true },
];
// --reloop: the clean section [from, to] in seconds of the shipped loop (2026-12-13 files). Close talk in campus-day
// (62-80 s) and crowd (0-45 s, 80-90 s), a voice-like call in birds-winter (58-66 s). The OUTS starts above match these.
const RECUT = { "campus-day": [3, 51], crowd: [48, 79], "birds-winter": [1, 56] };
const PAD = 0.1; // s of the loop stored on each side of it (see the header)

const mode = process.argv.includes("--fake") ? "fake" : process.argv.includes("--raw") ? "raw" : process.argv.includes("--fetch") ? "fetch" : process.argv.includes("--reloop") ? "reloop" : "";
if (!mode) {
  console.log("usage: node scripts/sfx-build.mjs --fetch | --raw | --fake | --reloop [name ...]");
  process.exit(1);
}

function ff(args, input) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-v", "error", ...args], { input, maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error("ffmpeg failed: " + String(r.stderr).slice(0, 400));
  return r.stdout;
}
/** Decode to 48 kHz float, ch channels: returns one Float32Array per channel. */
function decode(file, ch) {
  const b = ff(["-i", file, "-f", "f32le", "-ac", String(ch), "-ar", String(SR), "-"]);
  const all = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  const n = all.length / ch, out = [];
  for (let c = 0; c < ch; c++) {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = all[i * ch + c];
    out.push(a);
  }
  return out;
}
function encode(chs, file, kbps) {
  const ch = chs.length, n = chs[0].length, all = new Float32Array(n * ch);
  for (let c = 0; c < ch; c++) for (let i = 0; i < n; i++) all[i * ch + c] = chs[c][i];
  ff(["-y", "-f", "f32le", "-ac", String(ch), "-ar", String(SR), "-i", "-", "-c:a", "libopus", "-b:a", `${kbps}k`, "-vbr", "on", "-application", "audio", "-map_metadata", "-1", file], Buffer.from(all.buffer));
}
const slice = (chs, a, b) => chs.map((x) => x.slice(Math.max(0, Math.round(a * SR)), Math.min(x.length, Math.round(b * SR))));
const dur = (chs) => chs[0].length / SR;
function rms(chs, a = 0, b = chs[0].length) {
  let s = 0;
  for (const x of chs) for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, (b - a) * chs.length));
}
function peak(chs) {
  let p = 0;
  for (const x of chs) for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  return p;
}
function gain(chs, g) {
  for (const x of chs) for (let i = 0; i < x.length; i++) x[i] *= g;
  return chs;
}
/** Bring a bed to -26 dBFS RMS (peaks held under -1 dBFS); shots to -3 dBFS peak. */
const levelBed = (chs) => gain(chs, Math.min(0.05 / Math.max(rms(chs), 1e-6), 0.89 / Math.max(peak(chs), 1e-6)));
const levelShot = (chs) => gain(chs, 0.7 / Math.max(peak(chs), 1e-6));
function fade(chs, inS, outS) {
  const n = chs[0].length, fi = Math.round(inS * SR), fo = Math.round(outS * SR);
  for (const x of chs) {
    for (let i = 0; i < fi && i < n; i++) x[i] *= i / fi;
    for (let i = 0; i < fo && i < n; i++) x[n - 1 - i] *= i / fo;
  }
  return chs;
}
/**
 * Seamless loop of len s: take len + xf, and fade the extra tail (cos) into the head (sin), equal power. The last sample
 * of the result runs on into the first just as it did in the recording.
 */
function loop(chs, len, xf) {
  const L = Math.round(len * SR), X = Math.round(xf * SR);
  return chs.map((x) => {
    const o = x.slice(0, L);
    for (let i = 0; i < X; i++) {
      const t = (i / X) * (Math.PI / 2);
      o[i] = x[i] * Math.sin(t) + x[L + i] * Math.cos(t);
    }
    return o;
  });
}
/** [last PAD s | loop | first PAD s]: the codec's garbled edges land outside loopStart..loopEnd. */
function padLoop(chs) {
  const P = Math.round(PAD * SR);
  return chs.map((x) => {
    const n = x.length, o = new Float32Array(n + 2 * P);
    o.set(x.subarray(n - P), 0);
    o.set(x, P);
    o.set(x.subarray(0, P), P + n);
    return o;
  });
}
/** Level envelope, 10 ms hops. */
function env(chs) {
  const hop = SR / 100, n = Math.floor(chs[0].length / hop), e = new Float32Array(n);
  for (let k = 0; k < n; k++) e[k] = rms(chs, k * hop, (k + 1) * hop);
  return e;
}
/** Window of len s (inside [from, to]) with the highest mean level, or the lowest spread of level (a steady idle). */
function pick(chs, len, from, to, steady) {
  const e = env(chs), w = Math.round(len * 100), a = Math.round(from * 100), b = Math.min(e.length, Math.round((to ?? 1e9) * 100)) - w;
  let best = a, bv = steady ? Infinity : -Infinity;
  for (let k = a; k <= b; k += 5) {
    let s = 0, s2 = 0;
    for (let i = k; i < k + w; i++) (s += e[i]), (s2 += e[i] * e[i]);
    const m = s / w, sd = Math.sqrt(Math.max(0, s2 / w - m * m));
    const v = steady ? (m > 0.01 ? sd / m : Infinity) : m;
    if (steady ? v < bv : v > bv) (bv = v), (best = k);
  }
  return best / 100;
}
/** The n strongest onsets at least gap s apart, in time order. */
function onsets(chs, n, gap) {
  const e = env(chs), sorted = Array.from(e).sort((p, q) => p - q), floor = sorted[Math.floor(sorted.length * 0.5)] * 3;
  const peaks = [];
  for (let k = 2; k < e.length - 2; k++) if (e[k] > floor && e[k] >= e[k - 1] && e[k] > e[k + 1] && e[k] - e[k - 2] > 0.3 * e[k]) peaks.push(k);
  peaks.sort((p, q) => e[q] - e[p]);
  const got = [];
  for (const k of peaks) {
    if (got.every((g) => Math.abs(g - k) >= gap * 100)) got.push(k);
    if (got.length >= n) break;
  }
  return got.sort((p, q) => p - q).map((k) => k / 100 - 0.02);
}

function build(o, file) {
  const chs = decode(file, o.ch);
  let out, extra = {};
  if (o.as === "bed") {
    const xf = Math.min(2.5, o.len * 0.06);
    const start = Math.min(o.start, Math.max(0, dur(chs) - o.len - xf - 0.1));
    out = levelBed(loop(slice(chs, start, start + o.len + xf), o.len, xf));
    extra = { loop: true };
  } else if (o.as === "steadiest" || o.as === "loudest") {
    const t = pick(chs, o.len, o.from ?? 0, o.to, o.as === "steadiest");
    if (o.loop) out = levelShot(loop(slice(chs, t, t + o.len + 0.4), o.len, 0.4)), (extra = { loop: true });
    else out = levelShot(fade(slice(chs, t, t + o.len), 0.005, Math.min(0.25, o.len * 0.3)));
  } else if (o.as === "clip") {
    out = levelShot(fade(slice(chs, o.start ?? 0, o.len ? (o.start ?? 0) + o.len : 1e9), 0.005, 0.08));
  } else {
    // sprite: each take, faded, then 0.1 s of silence
    const ts = onsets(chs, o.n, o.gap), parts = [], at = [];
    let pos = 0;
    for (const t of ts) {
      const p = levelShot(fade(slice(chs, t - o.pre, t + o.post), 0.004, o.post * 0.5));
      at.push([+pos.toFixed(3), +dur(p).toFixed(3)]);
      parts.push(p);
      pos += dur(p) + 0.1;
    }
    const total = Math.ceil(pos * SR);
    out = Array.from({ length: o.ch }, () => new Float32Array(total));
    parts.forEach((p, i) => p.forEach((x, c) => out[c].set(x, Math.round(at[i][0] * SR))));
    extra = { takes: at };
  }
  return finish(o, out, extra);
}
function finish(o, out, extra) {
  const d = dur(out);
  if (extra.loop) (out = padLoop(out)), (extra.pad = PAD);
  encode(out, join(OUT, `${o.name}.ogg`), o.kbps);
  return { dur: +d.toFixed(4), ...extra };
}

function fakeBuild(o) {
  const len = o.as === "bed" ? 20 : o.as === "shots" ? o.n * 0.5 : 1.5;
  const color = /rain|snow|wind|traffic|room|pool|brook|lagoon/.test(o.name) ? "pink" : "brown";
  ff(["-y", "-f", "lavfi", "-i", `anoisesrc=d=${len}:c=${color}:r=${SR}:a=0.05`, "-ac", String(o.ch), "-c:a", "libopus", "-b:a", "32k", join(OUT, `${o.name}.ogg`)]);
  return o.as === "shots" ? { dur: len, takes: Array.from({ length: o.n }, (_, i) => [i * 0.5, 0.3]) } : { dur: len, loop: o.as === "bed" || !!o.loop };
}

async function fetchRaw(id) {
  const [uid] = SRC[id];
  const url = `${CDN}${Math.floor(id / 1000)}/${id}_${uid}-hq.ogg`;
  const dir = mkdtempSync(join(tmpdir(), `cwru-sfx-${id}-`)); // a new, empty folder for each download
  const res = await fetch(url, { headers: { "User-Agent": "sfx-build/1.0" } });
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status} (skipped: needs login or gone)`);
  const len = +(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) throw new Error(`${id}: ${len} bytes, over 15 MB`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error(`${id}: over 15 MB`);
  if (buf.subarray(0, 4).toString("latin1") !== "OggS") throw new Error(`${id}: not an Ogg file`);
  const file = join(dir, `${id}.ogg`);
  writeFileSync(file, buf);
  console.log(`fetched ${id} ${(buf.length / 1048576).toFixed(2)} MB -> ${dir}`);
  return file;
}

if (mode === "reloop") {
  const man = JSON.parse(readFileSync(join(OUT, "manifest.json"), "utf8"));
  const want = process.argv.slice(process.argv.indexOf("--reloop") + 1).filter((a) => !a.startsWith("-"));
  for (const o of OUTS) {
    const f = man.files[o.name];
    if (!f?.loop || (want.length && !want.includes(o.name))) continue;
    let chs = decode(join(OUT, `${o.name}.ogg`), o.ch);
    chs = slice(chs, f.pad ?? 0, (f.pad ?? 0) + f.dur); // the loop itself
    const [a, b] = RECUT[o.name] ?? [0.05, f.dur - 0.05]; // keep clear of the old garbled edges
    const xf = o.as === "bed" ? Math.min(2.5, (b - a) * 0.06) : 0.4, len = b - a - xf;
    const cut = loop(slice(chs, a, b), len, xf);
    man.files[o.name] = { ...f, ...finish(o, o.as === "bed" ? levelBed(cut) : levelShot(cut), { loop: true }) };
    console.log(`reloop ${o.name}: ${a}-${b} s of the old loop, now ${len.toFixed(2)} s + pad`);
  }
  writeFileSync(join(OUT, "manifest.json"), JSON.stringify(man, null, 1) + "\n");
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
let raw = {};
if (mode === "raw") raw = JSON.parse(readFileSync(RAWLIST, "utf8"));
if (mode === "fetch") {
  for (const id of new Set(OUTS.map((o) => o.id))) {
    try {
      raw[id] = await fetchRaw(id);
    } catch (e) {
      console.log("SKIP " + e.message);
    }
  }
  writeFileSync(RAWLIST, JSON.stringify(raw, null, 1));
}

const files = {};
for (const o of OUTS) {
  try {
    if (mode === "fake") files[o.name] = { ...fakeBuild(o), lazy: !!o.lazy };
    else {
      if (!raw[o.id] || !existsSync(raw[o.id])) {
        console.log(`SKIP ${o.name}: no download of ${o.id}`);
        rmSync(join(OUT, `${o.name}.ogg`), { force: true });
        continue;
      }
      files[o.name] = { ...build(o, raw[o.id]), lazy: !!o.lazy, src: o.id };
    }
  } catch (e) {
    console.log(`FAIL ${o.name}: ${e.message}`);
  }
}

const used = [...new Set(Object.values(files).map((f) => f.src).filter(Boolean))];
const line = (id) => {
  const [, title, author, lic] = SRC[id], L = LIC[lic];
  const as = OUTS.filter((o) => o.id === id && files[o.name]).map((o) => `${o.name}.ogg`).join(", ");
  return `"${title}" by ${author}, https://freesound.org/s/${id}/, licensed ${L.name} (${L.url}). Edited (cut, looped, levelled). Used as ${as}.`;
};
const attribution = used.filter((id) => LIC[SRC[id][3]].by).map(line);
let bytes = 0;
for (const n of Object.keys(files)) bytes += readFileSync(join(OUT, `${n}.ogg`)).length;
writeFileSync(join(OUT, "manifest.json"), JSON.stringify({ v: 1, fake: mode === "fake", files, attribution }, null, 1) + "\n");
if (mode !== "fake") {
  writeFileSync(
    join(OUT, "CREDITS.md"),
    `# CWRU Simulator sound credits

Every ambience and world sound in the game is a real field recording from freesound.org, CC0 or CC BY. None of it is
synthesized, and none of it contains music. The files are cut, looped and levelled by \`scripts/sfx-build.mjs\` and
loaded through \`src/game/audio-samples.ts\`. Still synthesized on purpose, and only as UI cues: menu clicks, quest and
level chimes, the dash countdown and other HUD sounds (\`src/game/audio-sfx.ts\`).

## Licences

- **CC0 1.0**: no attribution needed. We still credit the authors below.
- **CC BY 3.0 / 4.0**: attribution required. These lines are shown in the game under Settings, "Sound credits"
  (from \`manifest.json\` \`attribution\`).

## Required attribution (CC BY)

${attribution.map((l) => "- " + l).join("\n") || "- (none)"}

## CC0 recordings

${used.filter((id) => !LIC[SRC[id][3]].by).map((id) => "- " + line(id)).join("\n")}
`,
  );
}
console.log(`${Object.keys(files).length}/${OUTS.length} files, ${(bytes / 1048576).toFixed(2)} MB${mode === "fake" ? " (FAKE: do not commit)" : ""}`);
