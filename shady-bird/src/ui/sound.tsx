"use client";
import { useState } from "react";
import type { Sound } from "../audio/sound";
import { Icon, Press } from "./kit";

// The loudness of the game's sounds, kept for the next visit. The voices of other players are not changed.
const KEY = "shady-bird:sound";
const LEVELS = [
  { volume: 0, icon: "soundOff", label: "Sound off" },
  { volume: 0.3, icon: "soundLow", label: "Sound low" },
  { volume: 0.8, icon: "soundOn", label: "Sound on" },
] as const;

function read(): number {
  try { const v = localStorage.getItem(KEY); return v === "0" || v === "1" ? Number(v) : 2; } catch { return 2; }
}
let sound: Sound | null = null;
function apply(level: number) {
  sound?.setMuted(level === 0);
  sound?.setVolume(LEVELS[level].volume);
}
// The page calls this once, when it makes the sound.
export function bindSound(s: Sound) { sound = s; apply(read()); }

export function SoundButton({ className = "sp-tool" }: { className?: string }) {
  const [level, set] = useState(read);
  const next = () => {
    const n = (level + 2) % 3; // on, low, off, on
    try { localStorage.setItem(KEY, String(n)); } catch {}
    apply(n);
    set(n);
  };
  const { icon, label } = LEVELS[level];
  return <Press className={className} aria-label={label} title={label} onPress={next}><Icon n={icon} /></Press>;
}
