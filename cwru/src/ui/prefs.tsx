// Saved player preferences (name, look, settings) and one-time "seen" flags for control hints.
// Versioned, validated on load, and safe when storage is blocked or full.

import type { AvatarLook, BottomStyle, HairStyle, HatStyle, Quality, TopStyle } from "@/game/contracts";

export const HAIR: HairStyle[] = ["short", "buzz", "curly", "afro", "long", "bun", "ponytail", "bald"];
export const TOPS: TopStyle[] = ["hoodie", "tee", "sweater", "jacket", "puffer", "jersey", "labcoat"];
export const PRINTS: AvatarLook["topPrint"][] = ["none", "case", "cwru", "spartans", "thinkbox", "number"];
export const BOTTOMS: BottomStyle[] = ["jeans", "joggers", "shorts", "skirt"];
export const HATS: HatStyle[] = ["none", "beanie", "cap", "earmuffs", "grad"];
export const QUALITIES: Quality[] = ["low", "medium", "high", "ultra"];

export const SKINS = ["#f6d7c3", "#eac0a0", "#d9a37e", "#c68a62", "#a86d47", "#8a5434", "#6b3f25", "#4a2a18"];
export const HAIR_COLORS = ["#1c1410", "#3b2416", "#5e3a22", "#8a5a2b", "#b98544", "#e0c07a", "#a63a1e", "#d8d8d8", "#2359ef", "#c04a9a"];
export const CLOTH = ["#003071", "#09143a", "#2359ef", "#007ab8", "#a6d2e6", "#ffffff", "#d3d3d3", "#333a44", "#111111", "#d63d1f", "#ff9239", "#377e72", "#61a530", "#692c95", "#8a6a4a", "#e8d9b5"];
export const SHOES = ["#ffffff", "#111111", "#6b4a2e", "#d3d3d3", "#d63d1f", "#2359ef"];

export const FALLBACK_LOOK: AvatarLook = {
  skin: "#d9a37e",
  hair: "short",
  hairColor: "#3b2416",
  top: "hoodie",
  topColor: "#003071",
  topPrint: "case",
  bottom: "jeans",
  bottomColor: "#333a44",
  shoes: "#ffffff",
  hat: "beanie",
  hatColor: "#a6d2e6",
  backpack: true,
  glasses: false,
};

export function randomLookLocal(seed = Math.random() * 1e9): AvatarLook {
  let s = (seed >>> 0) || 1;
  const r = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  return {
    skin: pick(SKINS),
    hair: pick(HAIR),
    hairColor: pick(HAIR_COLORS.slice(0, 8)),
    top: pick(TOPS.slice(0, 5)),
    topColor: pick(CLOTH),
    topPrint: pick(PRINTS.slice(0, 3)),
    bottom: pick(BOTTOMS.slice(0, 2)),
    bottomColor: pick(["#333a44", "#09143a", "#111111", "#8a6a4a", "#d3d3d3"]),
    shoes: pick(SHOES),
    hat: r() < 0.5 ? "none" : pick(HATS.slice(1, 4)),
    hatColor: pick(CLOTH),
    backpack: r() < 0.6,
    glasses: r() < 0.3,
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
function okLook(l: unknown): AvatarLook | null {
  if (!l || typeof l !== "object") return null;
  const o = l as Record<string, unknown>;
  const hex = (k: string, d: string) => (typeof o[k] === "string" && HEX.test(o[k] as string) ? (o[k] as string) : d);
  const en = <T,>(k: string, list: readonly T[], d: T) => (list.includes(o[k] as T) ? (o[k] as T) : d);
  const F = FALLBACK_LOOK;
  return {
    skin: hex("skin", F.skin),
    hair: en("hair", HAIR, F.hair),
    hairColor: hex("hairColor", F.hairColor),
    top: en("top", TOPS, F.top),
    topColor: hex("topColor", F.topColor),
    topPrint: en("topPrint", PRINTS, F.topPrint),
    bottom: en("bottom", BOTTOMS, F.bottom),
    bottomColor: hex("bottomColor", F.bottomColor),
    shoes: hex("shoes", F.shoes),
    hat: en("hat", HATS, F.hat),
    hatColor: hex("hatColor", F.hatColor),
    backpack: typeof o.backpack === "boolean" ? o.backpack : F.backpack,
    glasses: typeof o.glasses === "boolean" ? o.glasses : F.glasses,
  };
}

export interface Prefs {
  v: 1;
  name: string;
  look: AvatarLook | null;
  quality: Quality | null; // null = auto
  volume: number; // 0..1
  sens: number; // 0.2..3, 1 = default
  invertY: boolean;
  level: number; // last seen level, for wardrobe locks on the title screen
  unlocked: string[];
}

const KEY = "cwru.prefs.v1";
const DEF: Prefs = { v: 1, name: "", look: null, quality: null, volume: 0.8, sens: 1, invertY: false, level: 1, unlocked: [] };

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEF };
    const o = JSON.parse(raw) as Record<string, unknown>;
    return {
      v: 1,
      name: typeof o.name === "string" ? o.name.slice(0, 20) : "",
      look: okLook(o.look),
      quality: QUALITIES.includes(o.quality as Quality) ? (o.quality as Quality) : null,
      volume: num(o.volume, 0, 1, DEF.volume),
      sens: num(o.sens, 0.2, 3, 1),
      invertY: o.invertY === true,
      level: Math.round(num(o.level, 1, 999, 1)),
      unlocked: Array.isArray(o.unlocked) ? o.unlocked.filter((x): x is string => typeof x === "string").slice(0, 200) : [],
    };
  } catch {
    return { ...DEF };
  }
}

export function savePrefs(p: Partial<Prefs>) {
  try {
    const next = { ...loadPrefs(), ...p };
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("cwru:prefs", { detail: next }));
    return next;
  } catch {
    return { ...loadPrefs(), ...p };
  }
}

// ---------------------------------------------------------------------------------------------
// One-time hint flags.

const SEEN = "cwru.seen.v1";
let seenCache: Record<string, true> | null = null;
export function seen(id: string): boolean {
  if (!seenCache) {
    try {
      seenCache = JSON.parse(localStorage.getItem(SEEN) || "{}") as Record<string, true>;
    } catch {
      seenCache = {};
    }
  }
  return !!seenCache[id];
}
export function markSeen(id: string): boolean {
  if (seen(id)) return false;
  seenCache![id] = true;
  try {
    localStorage.setItem(SEEN, JSON.stringify(seenCache));
  } catch {
    /* storage full or blocked: hints just show again next time */
  }
  return true;
}
export function resetSeen() {
  seenCache = {};
  try {
    localStorage.removeItem(SEEN);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------------------------
// Quality auto-detect: phones low, integrated GPUs medium, discrete high. Ultra is opt-in.

let detected: Quality | null = null; // making a WebGL context is slow: ask once
export function detectQuality(): Quality {
  return (detected ??= detect());
}
function detect(): Quality {
  try {
    const coarse = matchMedia("(pointer: coarse)").matches;
    if (coarse && Math.min(screen.width, screen.height) < 600) return "low";
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return "low";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    if (/swiftshader|llvmpipe|software|microsoft basic/.test(r)) return "low";
    if (coarse) return "medium";
    if (/nvidia|geforce|rtx|radeon rx|radeon pro|apple m\d (pro|max|ultra)|arc a/.test(r)) return "high";
    if (/apple m\d|apple gpu/.test(r)) return "high";
    return "medium";
  } catch {
    return "medium";
  }
}

// ---------------------------------------------------------------------------------------------
// Names and rooms.

const ADJ = ["Swift", "Snowy", "Lucky", "Sleepy", "Brave", "Cozy", "Frosty", "Clever", "Chill", "Bold"];
const NOUN = ["Spartan", "Squirrel", "Engineer", "Scholar", "Owl", "Coder", "Medic", "Maker", "Chemist", "Poet"];
export function randomName() {
  const r = (n: number) => Math.floor(Math.random() * n);
  return `${ADJ[r(ADJ.length)]}${NOUN[r(NOUN.length)]}${r(90) + 10}`;
}

export function cleanNameLocal(s: string) {
  return s.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 18);
}

const ROOM_CH = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function newRoomCode() {
  let s = "";
  for (let i = 0; i < 5; i++) s += ROOM_CH[Math.floor(Math.random() * ROOM_CH.length)];
  return s;
}
export function cleanRoom(s: string) {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}
export function inviteLink(room: string) {
  const u = new URL(window.location.href);
  u.search = "";
  u.hash = "";
  u.searchParams.set("room", room);
  return u.toString();
}

export async function copyText(s: string) {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = s;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
