// Prop types for every UI component. Props in, callbacks out. No network and no three.js in src/ui.
import type { ReactNode } from "react";
import type { Look, MapDef, MapId, Over, PrivateState, PublicState, Settings, TroubleKind, Vec } from "../shared/contracts";

export type Now = () => number; // the current server time in ms
export type Conn = "connecting" | "open" | "retry" | "closed";
export type Me = { name: string; look: Look };
export type ChatLine = { id: number | string; slot: number; text: string; ghost: boolean };

export type MenuProps = {
  onCreate(me: Me): void;
  onJoin(code: string, me: Me): void;
  onPractice(me: Me): void;
  error?: string | null; // "No room with that code."
  backdrop?: boolean; // default true. false when the 3D world is behind the menu
};

export type LobbyProps = {
  state: PublicState;
  you: number;
  link?: string; // full link with ?room=. Practice has none.
  conn: Conn;
  maps: Pick<MapDef, "id" | "name" | "tagline">[];
  onSettings(s: Partial<Settings>): void;
  onStart(): void;
  onKick(slot: number): void;
  onLook(me: Me): void;
  onLeave(): void;
};

export type RevealProps = { state: PublicState; you: number; me: PrivateState; now: Now };

// The caller picks one action: report > fix > job > bell > hatch
export type ContextAction = {
  kind: "report" | "fix" | "job" | "bell" | "hatch";
  label: string; // "Pour the coffee"
  off?: string; // why it does not work now: "You can call a meeting in 9 s"
  progress?: number; // 0..1 while a fix is held
};
export type HudProps = {
  state: PublicState;
  you: number;
  me: PrivateState;
  map: MapDef;
  now: Now;
  conn: Conn;
  mic: boolean;
  talking?: number[]; // slots with sound now
  context: ContextAction | null;
  bagTarget: number | null; // slot in reach
  mimic?: { as: number; until: number } | null;
  out?: "bagged" | "sent"; // how a spirit left the game
  intro?: boolean; // the start card just closed, so the role badge comes from the middle
  chat?: ChatLine[]; // spirits only
  onUse(): void; // press of the context button
  onUseEnd(): void; // release. Matters for "fix"
  onBag(): void;
  onMimic(): void; // opens MimicPicker
  onTrouble(): void; // opens TroubleMenu
  onMap(): void;
  onMic(): void;
  onChat?(text: string): void;
};

// These overlays close on Esc by themselves. TroubleMenu also takes keys 1 and 2.
export type TroubleMenuProps = { map: MapDef; badge?: ReactNode; onPick(kind: TroubleKind): void; onClose(): void };
export type MimicPickerProps = { state: PublicState; you: number; badge?: ReactNode; onPick(slot: number): void; onClose(): void };
export type MapOverlayProps = { map: MapDef; me: PrivateState | null; state: PublicState; badge?: ReactNode; pos(): Vec; onClose(): void; onLeave(): void };

export type RoostProps = {
  state: PublicState; // phase "meeting"
  you: number;
  now: Now;
  chat: ChatLine[];
  mic: boolean;
  talking?: number[];
  onVote(slot: number | "skip"): void;
  onChat(text: string): void;
  onMic(): void;
  badge?: ReactNode; // the player's own role
};
export type ResultProps = { state: PublicState; you: number; badge?: ReactNode }; // phase "result"
export type OverProps = { state: PublicState; over: Over; you: number; role: PrivateState["role"] | null; badge?: ReactNode; onAgain(): void; onLeave(): void };

export type Toast = { id: number; text: string; tone: "info" | "good" | "bad" };
export type Hint = { id: string; key: string; touch: string; text: string }; // 3 words or fewer in text
export type MapCard = LobbyProps["maps"][number] & { id: MapId };
