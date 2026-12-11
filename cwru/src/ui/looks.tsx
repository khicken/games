"use client";

// Wardrobe data: cosmetic unlock levels. No three.js here (the menu loads this): the avatar is in looks-avatar.tsx.

import type { AvatarLook } from "@/game/contracts";
import { UNLOCKS, UNLOCK_NAMES } from "@/game/life-progress";

/** Cosmetic id per the life module: "<slot>-<value>" for hat-*, top-*, print-*. */
export function itemId(slot: "hat" | "top" | "print" | "hair" | "bottom", value: string) {
  return `${slot}-${value}`;
}

/** Level needed for an item, or 0 if free / already unlocked. */
export function lockLevel(id: string, level: number, unlocked: readonly string[]): number {
  const need = UNLOCKS[id];
  if (need === undefined || level >= need || unlocked.includes(id)) return 0;
  return need;
}

export function unlocksAt(level: number): string[] {
  return Object.entries(UNLOCKS)
    .filter(([, l]) => l === level)
    .map(([id]) => UNLOCK_NAMES[id] ?? id);
}

/** Replace any locked item with a free one, so a saved look never wears something locked. */
export function sanitizeLook(l: AvatarLook, level: number, unlocked: readonly string[]): AvatarLook {
  const o = { ...l };
  if (lockLevel(itemId("hat", o.hat), level, unlocked)) o.hat = "beanie";
  if (lockLevel(itemId("top", o.top), level, unlocked)) o.top = "hoodie";
  if (lockLevel(itemId("print", o.topPrint), level, unlocked)) o.topPrint = "none";
  return o;
}
