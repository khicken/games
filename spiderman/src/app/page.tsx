"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { HudState } from "./contracts";
import { SUITS } from "./hero";
import { QUALITIES, startGame, type Quality, type Settings, type UiEvent } from "./game";
import { Hud, type Pop } from "./ui-hud";
import { ControlsPanel, Menu, SettingsPanel, suitCost, type MenuItem, type Panel, type Wallet } from "./ui-menu";
import { PhotoPanel } from "./ui-photo";
import type { Photo } from "./photo";
import { JournalPanel, MapPanel } from "./ui-map";
import { Tips } from "./ui-tips";
import { FOV_BASE } from "./camera";
import { padMenu } from "./input";

type Game = ReturnType<typeof startGame>;
type Screen = "title" | "playing" | "pause";

const KEY = "spiderman-settings";
const POP_MS = { toast: 2800, penalty: 2800, xp: 1900, hurt: 700, token: 2200 } as const;
const TOKEN_TOAST = /^\+(\d+) TOKENS?$/;
// A device with touch only: no mouse or trackpad. A touch laptop has one, so it does not count.
const touchOnly = () => matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches && !matchMedia("(any-hover: hover)").matches;
const hasPad = () => [...(navigator.getGamepads?.() ?? [])].some((g) => g?.connected && g.mapping === "standard");

function loadSettings(): Settings {
  const s: Settings = { quality: "medium", qualityPicked: false, suit: SUITS[0].id, muted: false, volume: 0.8, sensitivity: 1, invertY: false, holdChain: true, fov: FOV_BASE };
  try {
    const q = localStorage.getItem("spiderman-quality");
    if (q && q in QUALITIES) s.quality = q as Quality;
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    if (saved.quality && saved.quality in QUALITIES) s.quality = saved.quality;
    // Saves from before the flag: any quality other than the default was a pick.
    s.qualityPicked = saved.qualityPicked === true || !!q || s.quality !== "medium";
    if (SUITS.some((x) => x.id === saved.suit)) s.suit = saved.suit!;
    if (typeof saved.muted === "boolean") s.muted = saved.muted;
    if (typeof saved.invertY === "boolean") s.invertY = saved.invertY;
    if (typeof saved.volume === "number") s.volume = Math.min(1, Math.max(0, saved.volume));
    if (typeof saved.holdChain === "boolean") s.holdChain = saved.holdChain;
    if (typeof saved.fov === "number" && Number.isFinite(saved.fov)) s.fov = Math.min(90, Math.max(50, saved.fov));
    if (typeof saved.sensitivity === "number") s.sensitivity = Math.min(2, Math.max(0.5, saved.sensitivity));
  } catch {}
  return s;
}

export default function SpidermanPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const screenRef = useRef<Screen>("title");
  const combatAt = useRef(-Infinity);
  const [hud, setHud] = useState<HudState | null>(null);
  const [settings, setSettingsState] = useState<Settings | null>(null);
  const [screen, setScreenState] = useState<Screen>("title");
  const [panel, setPanel] = useState<Panel>(null);
  const [started, setStarted] = useState(false);
  const [touch, setTouch] = useState(false);
  const [noControls, setNoControls] = useState(false); // touch only, no gamepad yet
  const [pops, setPops] = useState<Pop[]>([]);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [autoQuality, setAutoQuality] = useState<Quality | null>(null); // shown in Settings, never saved

  const setScreen = (s: Screen) => {
    screenRef.current = s;
    setScreenState(s);
  };

  useEffect(() => {
    const initial = loadSettings();
    setSettingsState(initial);
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    let id = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let bannerFree = 0; // until when a boss's banners hold the screen
    const waiting = new Map<string, Extract<UiEvent, { type: "toast" }>>(); // banners behind "<boss> DEFEATED", by title
    const onEvent = (e: UiEvent) => {
      if (e.type === "autoQuality") return setAutoQuality(e.quality);
      // One banner shows at a time, so the ones a boss defeat earns take turns. All others show at once:
      // a race countdown or a crime alert must not be late.
      if (e.type === "toast") {
        const now = performance.now();
        if (e.title.endsWith(" DEFEATED")) bannerFree = now + POP_MS.toast;
        else if (now < bannerFree && (e.title === "LEVEL UP" || e.title === "NEW BOSS")) {
          const { title } = e;
          if (!waiting.has(title)) {
            const turn = () => {
              show(waiting.get(title)!);
              waiting.delete(title);
            };
            timers.add(setTimeout(turn, bannerFree - now));
            bannerFree += POP_MS.toast;
          }
          return void waiting.set(title, e); // a second level up replaces the first
        }
      }
      show(e);
    };
    const show = (e: Exclude<UiEvent, { type: "autoQuality" }>) => {
      const tok = e.type === "toast" ? TOKEN_TOAST.exec(e.title) : null;
      const pop = (tok && e.type === "toast" ? { type: "token", amount: Number(tok[1]), reason: e.text ?? "", id: ++id } : { ...e, id: ++id }) as Pop;
      setPops((list) => [...list.filter((p) => p.type !== pop.type || pop.type === "xp").slice(-6), pop]);
      const h = setTimeout(() => {
        timers.delete(h);
        setPops((list) => list.filter((p) => p.id !== pop.id));
      }, POP_MS[pop.type]);
      timers.add(h);
    };
    const onHud = (h: HudState) => {
      if (h.inCombat) combatAt.current = performance.now();
      setHud(h);
      if (h.playing && screenRef.current !== "playing") setScreen("playing");
      else if (!h.playing && screenRef.current === "playing") {
        setScreen("pause");
        setPanel(padMenu.map ? "map" : null);
        padMenu.map = false;
      }
    };
    const game: Game = startGame(canvasRef.current!, onHud, onEvent, initial);
    gameRef.current = game;
    const offPhoto = game.photo.onChange((on) => setPhoto(on ? game.photo : null));
    const worn = SUITS.find((x) => x.id === initial.suit);
    if (worn && suitCost(worn) > 0 && !game.unlocks.owned.has(worn.id)) {
      game.setSettings({ suit: SUITS[0].id });
      setSettingsState((s) => (s ? { ...s, suit: SUITS[0].id } : s));
    }
    return () => {
      offPhoto?.();
      timers.forEach(clearTimeout);
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  const update = useCallback((p: Partial<Settings>) => {
    setSettingsState((s) => {
      const next = { ...s!, ...p };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    gameRef.current?.setSettings(p);
  }, []);

  useEffect(() => {
    if (screen === "playing") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && panel) setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, panel]);

  // The no-controls screen goes when a gamepad, a key or a mouse shows up.
  useEffect(() => {
    if (!touchOnly() || hasPad()) return;
    setNoControls(true);
    let raf = 0;
    const done = () => setNoControls(false);
    const onPointer = (e: PointerEvent) => e.pointerType === "mouse" && done();
    // Browsers report a gamepad only after one of its buttons is pressed.
    const poll = () => {
      if (hasPad()) done();
      else raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    window.addEventListener("keydown", done);
    window.addEventListener("pointermove", onPointer);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", done);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  const ready = !!hud;
  const playRef = useRef(() => {});
  useEffect(() => {
    if (screen === "playing" || !ready || noControls) return;
    let raf = 0;
    let prev = -1;
    let opener: HTMLElement | null = null; // the menu button that opened the panel
    const poll = () => {
      raf = requestAnimationFrame(poll);
      let gp: Gamepad | null = null;
      for (const g of navigator.getGamepads?.() ?? []) if (g?.connected && g.mapping === "standard") gp = g;
      if (!gp) return;
      let bits = 0;
      for (const i of [0, 1, 9, 12, 13, 14, 15]) if (gp.buttons[i]?.pressed) bits |= 1 << i;
      const was = prev;
      prev = bits;
      if (was < 0) return;
      const hit = (i: number) => (bits & (1 << i)) !== 0 && (was & (1 << i)) === 0;
      const section = document.querySelector("section");
      // A closed panel leaves the focus on the page body, where the pad can do nothing: put it back on the menu.
      if (!section && document.activeElement === document.body) (opener ?? document.querySelector<HTMLElement>("button:not(:disabled)"))?.focus();
      const at = document.activeElement as HTMLElement | null;
      const inPanel = !!section && (at === document.body || section.contains(at));
      const step = hit(12) || hit(14) ? -1 : hit(13) || hit(15) ? 1 : 0;
      if (hit(9)) playRef.current();
      else if (hit(1)) {
        setPanel(null);
        opener?.focus();
      } else if (hit(0)) {
        at?.click();
        if (!inPanel) {
          opener = at;
          // The panel renders after the click. Its first control is Back, so start on the next one.
          setTimeout(() => {
            const list = document.querySelectorAll<HTMLElement>("section button:not(:disabled), section input");
            (list[1] ?? list[0])?.focus();
          });
        }
      } else if (step && inPanel) {
        if (at instanceof HTMLInputElement && (hit(14) || hit(15))) {
          if (step > 0) at.stepUp();
          else at.stepDown();
          at.dispatchEvent(new Event("input", { bubbles: true }));
        } else {
          const list = [...section!.querySelectorAll<HTMLElement>("button:not(:disabled), input")];
          const i = list.indexOf(at!);
          list[i < 0 ? 0 : (i + step + list.length) % list.length]?.focus();
        }
      } else if (hit(12) || hit(13)) at?.dispatchEvent(new KeyboardEvent("keydown", { key: hit(12) ? "ArrowUp" : "ArrowDown", bubbles: true }));
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [screen, ready, noControls]);

  const play = () => {
    setStarted(true);
    setPanel(null);
    gameRef.current?.play();
  };
  playRef.current = play;
  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p));

  const items: MenuItem[] =
    screen === "pause"
      ? [
          { id: "resume", label: "Resume", onSelect: play },
          { id: "map", label: "Map", onSelect: () => toggle("map") },
          { id: "journal", label: "Journal", onSelect: () => toggle("journal") },
          { id: "settings", label: "Settings", onSelect: () => toggle("settings") },
          { id: "controls", label: "Controls", onSelect: () => toggle("controls") },
          {
            id: "quit",
            label: "Quit to title",
            onSelect: () => {
              setPanel(null);
              setScreen("title");
              gameRef.current?.toTitle();
            },
          },
        ]
      : [
          { id: "play", label: hud ? (started ? "Continue" : "Play") : "Loading", onSelect: play, disabled: !hud },
          { id: "settings", label: "Settings", onSelect: () => toggle("settings") },
          { id: "controls", label: "Controls", onSelect: () => toggle("controls") },
        ];

  const unlocks = gameRef.current?.unlocks;
  const wallet: Wallet | undefined = unlocks && {
    tokens: unlocks.tokens,
    owned: (id) => unlocks.owned.has(id),
    buy: (id) => unlocks.buy(id),
  };

  const showVitals = !!hud && (hud.inCombat || hud.health < 0.999 || performance.now() - combatAt.current < 5000);

  return (
    <main className="fixed inset-0 select-none overflow-hidden bg-black text-white">
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />

      {screen === "playing" && hud && !photo && <Hud h={hud} pops={pops} showVitals={showVitals} tip={<Tips h={hud} />} />}
      {screen === "playing" && photo && <PhotoPanel photo={photo} />}

      {noControls && (
        <div data-gate className="absolute inset-0 flex overflow-y-auto bg-black/85 p-6 text-center backdrop-blur-sm">
          <div className="m-auto flex max-w-md flex-col items-center gap-4">
            <div className="font-cond text-sm font-black uppercase tracking-[0.35em] text-spider">Spider-Man</div>
            <h1 className="font-cond text-4xl font-black uppercase italic leading-none tracking-tight">Grab a controller or a computer</h1>
            <p className="text-base text-white/80">This game needs a keyboard and mouse, or a gamepad. It has no touch controls.</p>
            <p className="border-l-4 border-spider bg-white/10 px-4 py-2 text-sm font-bold">Have a controller? Connect it and press a button on your controller.</p>
            <a href="https://www.kalebkim.com" className="cursor-pointer text-sm text-white/60 underline hover:text-white">
              home
            </a>
          </div>
        </div>
      )}

      {screen !== "playing" && !noControls && (
        <div className={`absolute inset-0 overflow-y-auto ${screen === "pause" ? "bg-black/45 backdrop-blur-md" : ""}`}>
          <div className="pointer-events-none fixed inset-0 bg-gradient-to-r from-black/85 via-black/40 to-transparent" />
          {screen === "title" && <div className="halftone-fade pointer-events-none fixed inset-0" />}
          <div className="relative flex min-h-full flex-col gap-8 px-4 pb-16 pt-10 sm:px-12 lg:flex-row lg:items-center lg:gap-16 lg:px-16">
            <div key={screen} className="panel-in flex shrink-0 flex-col">
              {screen === "title" ? (
                <h1
                  className="logo mb-10 font-cond text-[clamp(4rem,13vw,8.5rem)] font-black uppercase italic leading-[0.82] tracking-[-0.02em] [@media(max-height:480px)]:mb-4 [@media(max-height:480px)]:text-[4.5rem]"
                  data-text={"Spider\nMan"}
                >
                  Spider
                  <br />
                  Man
                </h1>
              ) : (
                <div className="mb-6 font-cond text-sm font-black uppercase tracking-[0.35em] text-spider">Paused</div>
              )}
              <Menu key={screen} items={items} active={panel} />
            </div>
            {panel && settings && (
              <div key={panel} className={`w-full ${panel === "map" ? "lg:max-w-[880px]" : "lg:max-w-[680px]"}`}>
                {panel === "settings" && <SettingsPanel s={autoQuality && !settings.qualityPicked ? { ...settings, quality: autoQuality } : settings} set={update} onClose={() => setPanel(null)} wallet={wallet} />}
                {panel === "controls" && <ControlsPanel onClose={() => setPanel(null)} />}
                {panel === "map" && hud && <MapPanel h={hud} onClose={() => setPanel(null)} />}
                {panel === "journal" && hud && <JournalPanel h={hud} onClose={() => setPanel(null)} />}
              </div>
            )}
          </div>
          {screen === "title" && (
            <div className="fixed bottom-4 left-4 right-4 flex items-center justify-between gap-4 text-xs text-white/50 sm:left-12 lg:left-16">
              <span>{touch ? "Best with a keyboard and mouse." : ""}</span>
              <a href="https://www.kalebkim.com" className="cursor-pointer underline hover:text-white">
                home
              </a>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
