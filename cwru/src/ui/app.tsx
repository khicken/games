"use client";

// The whole CWRU Simulator UI: title screen -> loading -> game HUD and overlays.
// page.tsx passes startGame (and an optional startBackdrop for the title fly-over) from @/game/game.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AvatarLook, CampusData, EmoteId, Game, GameOptions, HudState, Quality } from "@/game/contracts";
import { playUi, setMasterVolume } from "@/game/audio";
import { BigMap } from "./bigmap";
import { Chat } from "./chat";
import { ControlsSheet, HintBar } from "./hints";
import { CaptureHint, Compass, PromptChip, QuestCard, TopRight, WeatherChip, Wordmark, ZoneBlock } from "./hud";
import { cx, useIsTouch } from "./kit";
import { sanitizeLook } from "./looks";
import { loadCampus } from "./map-draw";
import { Minimap } from "./minimap";
import { PauseMenu, type SettingsPatch } from "./pause";
import { FALLBACK_LOOK, cleanRoom, detectQuality, loadPrefs, randomName, savePrefs, type Prefs } from "./prefs";
import { Title } from "./title";
import { Toasts } from "./toasts";
import { TouchControls } from "./touch";
import { Wardrobe } from "./wardrobe";

export type StartGame = (host: HTMLElement, opts: GameOptions) => Promise<Game>;
export type StartBackdrop = (host: HTMLElement) => Promise<{ dispose(): void; online?: () => number }>;

// Optional extras a game may implement beyond the contract (settings the contract has no setter for).
type GameExtras = { setSensitivity?: (s: number) => void; setInvertY?: (on: boolean) => void };

type Overlay = "pause" | "map" | "wardrobe" | "controls" | null;

const TIPS = [
  "Press E near a squirrel to feed it.",
  "Hold Shift to run. Watch your stamina.",
  "Press R in the snow to make a snowball.",
  "Press M for the campus map and fast travel.",
  "Turn on your mic to talk to people nearby.",
  "Coffee at Kelvin Smith Library gives XP.",
];

export function App({ start, backdrop }: { start: StartGame; backdrop?: StartBackdrop }) {
  const [prefs, setPrefs] = useState<Prefs>(() => ({ v: 1, name: "", look: null, quality: null, volume: 0.8, sens: 1, invertY: false, level: 1, unlocked: [] }));
  const [ready, setReady] = useState(false);
  const [auto, setAuto] = useState<Quality>("medium");
  const [screen, setScreen] = useState<"title" | "loading" | "game">("title");
  const [room, setRoom] = useState<string | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [titleWardrobe, setTitleWardrobe] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [online, setOnline] = useState<number | null>(null);
  const [campus, setCampus] = useState<CampusData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const touch = useIsTouch();

  const host = useRef<HTMLDivElement>(null);
  const bgHost = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);
  const ourUnlock = useRef(false);
  const lastMenu = useRef(0);
  const overlayRef = useRef<Overlay>(null);
  overlayRef.current = overlay;
  const chatRef = useRef(false);
  chatRef.current = chatOpen;

  // Load prefs, URL room, quality, campus map.
  useEffect(() => {
    const p = loadPrefs();
    if (!p.name) p.name = randomName();
    setPrefs(p);
    setAuto(detectQuality());
    setMasterVolume(p.volume);
    const r = new URLSearchParams(window.location.search).get("room");
    if (r && cleanRoom(r).length >= 4) setRoom(cleanRoom(r));
    setReady(true);
    void loadCampus().then(setCampus);
  }, []);

  const look: AvatarLook = sanitizeLook(prefs.look ?? FALLBACK_LOOK, prefs.level, prefs.unlocked);
  const quality = prefs.quality ?? auto;

  // Title backdrop: runs while not in game.
  useEffect(() => {
    if (screen === "game" || !backdrop || !bgHost.current) return;
    let alive = true;
    let bd: Awaited<ReturnType<StartBackdrop>> | null = null;
    let poll = 0;
    backdrop(bgHost.current)
      .then((b) => {
        if (!alive) return b.dispose();
        bd = b;
        if (b.online) {
          setOnline(b.online());
          poll = window.setInterval(() => setOnline(b.online!()), 3000);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
      clearInterval(poll);
      bd?.dispose();
    };
  }, [screen === "game", backdrop]); // eslint-disable-line react-hooks/exhaustive-deps

  const unlockPointer = () => {
    if (document.pointerLockElement) {
      ourUnlock.current = true;
      document.exitPointerLock();
    }
  };

  const open = useCallback((o: Overlay) => {
    const g = game.current;
    setChatOpen(false);
    if (o) {
      unlockPointer();
      playUi("open");
    } else playUi("close");
    setOverlay(o);
    g?.setPaused(o === "pause");
    g?.setTyping(o !== null && o !== "pause");
  }, []);

  const closeChat = useCallback(() => {
    if (!chatRef.current) return;
    setChatOpen(false);
    game.current?.setTyping(false);
  }, []);

  // Start / stop the game.
  const [session, setSession] = useState(0);
  useEffect(() => {
    if (screen !== "loading" || !host.current) return;
    let alive = true;
    let g: Game | null = null;
    const opts: GameOptions = { name: prefs.name, look, quality, room: room ?? undefined };
    setError(null);
    start(host.current, opts)
      .then((gm) => {
        if (!alive) return gm.dispose();
        g = gm;
        game.current = gm;
        gm.setVolume(prefs.volume);
        const ex = gm as Game & GameExtras;
        ex.setSensitivity?.(prefs.sens);
        ex.setInvertY?.(prefs.invertY);
        gm.onHud = (h) => {
          setHud(h);
          // Remember level for wardrobe locks on the title screen.
          if (h.progress.level !== prefsRef.current.level || h.progress.unlocked.length !== prefsRef.current.unlocked.length) {
            setPrefs(savePrefs({ level: h.progress.level, unlocked: h.progress.unlocked }));
          }
        };
        gm.onChatFocus = () => {
          if (overlayRef.current) return;
          unlockPointer();
          setChatOpen(true);
          gm.setTyping(true);
          playUi("chat");
        };
        gm.onMenu = () => {
          if (performance.now() - lastMenu.current < 250) return;
          lastMenu.current = performance.now();
          if (chatRef.current) return closeChat();
          open(overlayRef.current ? null : "pause");
        };
        gm.onMap = () => open(overlayRef.current === "map" ? null : "map");
        setScreen("game");
      })
      .catch((e) => {
        console.error(e);
        if (alive) {
          setError("Could not load the campus. Check your connection and try again.");
          setScreen("title");
        }
      });
    return () => {
      alive = false;
      g?.dispose();
      if (game.current === g) game.current = null;
    };
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const play = useCallback(() => {
    if (screen !== "title") return;
    playUi("open");
    setOverlay(null);
    setHud(null);
    setScreen("loading");
    setSession((s) => s + 1);
  }, [screen]);

  const leave = useCallback(() => {
    unlockPointer();
    game.current?.dispose();
    game.current = null;
    setOverlay(null);
    setChatOpen(false);
    setHud(null);
    setScreen("title");
  }, []);

  const switchRoom = (code: string | null) => {
    setRoom(code);
    const u = new URL(window.location.href);
    if (code) u.searchParams.set("room", code);
    else u.searchParams.delete("room");
    history.replaceState(null, "", u.toString());
  };

  const applySettings = (p: SettingsPatch) => {
    const next = savePrefs(p);
    setPrefs(next);
    const g = game.current as (Game & GameExtras) | null;
    if (p.quality) g?.setQuality(p.quality);
    if (p.volume != null) {
      setMasterVolume(p.volume);
      g?.setVolume(p.volume);
    }
    if (p.sens != null) g?.setSensitivity?.(p.sens);
    if (p.invertY != null) g?.setInvertY?.(p.invertY);
  };

  // UI-level keys: Esc closes overlays, M closes the map, H opens controls.
  useEffect(() => {
    if (screen !== "game") return;
    const kd = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Escape" && overlayRef.current) {
        e.preventDefault();
        lastMenu.current = performance.now();
        open(null);
      } else if (e.code === "KeyM" && overlayRef.current === "map") {
        open(null);
      } else if (e.code === "KeyH" && !overlayRef.current && !chatRef.current) {
        open("controls");
      }
    };
    // Losing pointer lock without us asking (the browser eats Esc) opens the pause menu.
    const lock = () => {
      if (document.pointerLockElement) return;
      if (ourUnlock.current) {
        ourUnlock.current = false;
        return;
      }
      if (!overlayRef.current && !chatRef.current) {
        lastMenu.current = performance.now();
        open("pause");
      }
    };
    window.addEventListener("keydown", kd);
    document.addEventListener("pointerlockchange", lock);
    return () => {
      window.removeEventListener("keydown", kd);
      document.removeEventListener("pointerlockchange", lock);
    };
  }, [screen, open]);

  // Lab / test handle.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __ui?: unknown }).__ui = { open, play, setRoom: switchRoom };
  });

  const saveLook = (l: AvatarLook, name: string) => {
    const next = savePrefs({ look: l, name });
    setPrefs(next);
    game.current?.setLook(l, name);
  };

  const inGame = screen === "game" && hud;
  const g = game.current;

  return (
    <main className="fixed inset-0 overflow-hidden bg-navy font-sans text-white">
      {/* Title backdrop */}
      <div ref={bgHost} className={cx("absolute inset-0 transition-opacity duration-700", screen === "game" ? "opacity-0" : "opacity-100")}>
        {!backdrop && <FallbackBackdrop />}
      </div>
      {/* Game canvas host (startGame adds canvas + labels layer) */}
      <div ref={host} className={cx("absolute inset-0 transition-opacity duration-700", screen === "game" ? "opacity-100" : "pointer-events-none opacity-0")} />

      {ready && screen === "title" && !titleWardrobe && (
        <Title prefs={prefs} look={look} auto={auto} room={room} online={online} onName={(n) => setPrefs(savePrefs({ name: n }))} onPlay={play} onAvatar={() => (playUi("open"), setTitleWardrobe(true))} onRoom={switchRoom} onSettings={applySettings} />
      )}
      {titleWardrobe && (
        <Wardrobe
          look={look}
          name={prefs.name}
          level={prefs.level}
          unlocked={prefs.unlocked}
          onCancel={() => (playUi("close"), setTitleWardrobe(false))}
          onDone={(l, n) => {
            saveLook(l, n);
            playUi("close");
            setTitleWardrobe(false);
          }}
        />
      )}
      {error && screen === "title" && (
        <div className="cwru-pop absolute top-[5rem] left-1/2 z-50 -translate-x-1/2 rounded-full bg-copper px-[1.2rem] py-[.5rem] text-[.9rem] font-bold shadow-xl">{error}</div>
      )}

      {screen === "loading" && <Loading tip={tip} />}

      {inGame && g && (
        <Hud
          hud={hud}
          game={g}
          campus={campus}
          touch={touch}
          overlay={overlay}
          chatOpen={chatOpen}
          open={open}
          onChatClose={closeChat}
          onChatOpen={() => {
            setChatOpen(true);
            g.setTyping(true);
          }}
        />
      )}

      {inGame && g && overlay === "pause" && (
        <PauseMenu
          prefs={prefs}
          auto={auto}
          room={hud.room}
          onResume={() => open(null)}
          onSettings={applySettings}
          onControls={() => open("controls")}
          onPrivate={(code) => {
            switchRoom(code);
            leave();
            setTimeout(() => {
              setScreen("loading");
              setSession((s) => s + 1);
            }, 50);
          }}
          onLeave={leave}
        />
      )}
      {inGame && overlay === "controls" && <ControlsSheet device={hud.device} onClose={() => open(null)} />}
      {inGame && g && overlay === "map" && <BigMap hud={hud} data={campus} onClose={() => open(null)} onTravel={(id) => g.travel(id)} />}
      {inGame && g && overlay === "wardrobe" && (
        <Wardrobe
          look={look}
          name={prefs.name}
          level={hud.progress.level}
          unlocked={hud.progress.unlocked}
          onCancel={() => open(null)}
          onDone={(l, n) => {
            saveLook(l, n);
            open(null);
          }}
        />
      )}
    </main>
  );
}

// ---------------------------------------------------------------------------------------------

function Hud({
  hud,
  game,
  campus,
  touch,
  overlay,
  chatOpen,
  open,
  onChatClose,
  onChatOpen,
}: {
  hud: HudState;
  game: Game;
  campus: CampusData | null;
  touch: boolean;
  overlay: Overlay;
  chatOpen: boolean;
  open: (o: Overlay) => void;
  onChatClose: () => void;
  onChatOpen: () => void;
}) {
  const device = touch && hud.device === "keyboard" ? "touch" : hud.device;
  const h = { ...hud, device };
  const mic = async () => {
    const ok = await game.setMic(!hud.mic.on);
    playUi(ok && !hud.mic.on ? "join" : "click");
  };
  const emote = (e: EmoteId) => game.emote(e);
  const busy = !!overlay;
  return (
    <div className={cx("pointer-events-none absolute inset-0 z-10 transition-opacity", busy && overlay !== "pause" && "opacity-0")}>
      {/* Top-left */}
      <div className="absolute top-[max(1.2rem,env(safe-area-inset-top))] left-[max(1.4rem,env(safe-area-inset-left))] flex flex-col gap-[1rem]">
        <ZoneBlock hud={h} />
        <QuestCard hud={h} />
      </div>
      {/* Top-center */}
      <div className="absolute top-[1.1rem] left-1/2 -translate-x-1/2">
        <Compass hud={h} />
      </div>
      <Toasts level={hud.progress.level} title={hud.progress.title} />
      {/* Top-right */}
      <div className="pointer-events-auto absolute top-[max(1.2rem,env(safe-area-inset-top))] right-[max(1.4rem,env(safe-area-inset-right))]">
        <TopRight hud={h} compact={touch} onMic={mic} onHelp={() => open("controls")} onMap={() => open("map")} onWardrobe={() => open("wardrobe")} onPause={() => open("pause")} />
        {touch && (
          <div className="mt-[.6rem] flex justify-end">
            <div className="scale-[.68] origin-top-right">
              <Minimap hud={h} data={campus} onOpen={() => open("map")} />
            </div>
          </div>
        )}
      </div>
      {/* Center */}
      <div className="absolute top-[60%] left-1/2 -translate-x-1/2">
        <CaptureHint device={device} hidden={busy || chatOpen} />
      </div>
      {/* Bottom-center */}
      <div className={cx("absolute left-1/2 flex -translate-x-1/2 flex-col items-center gap-[.8rem]", touch ? "bottom-[6.5rem]" : "bottom-[1.4rem]")}>
        <PromptChip hud={h} />
        <HintBar device={device} hidden={chatOpen} />
      </div>
      {/* Bottom-left: chat */}
      <div className={cx("pointer-events-auto absolute left-[max(1.4rem,env(safe-area-inset-left))]", touch ? "top-[42%]" : "bottom-[1.4rem]")}>
        <Chat lines={hud.chat} open={chatOpen} device={device} compact={touch} onSend={(s) => game.sendChat(s)} onClose={onChatClose} onOpen={onChatOpen} />
      </div>
      {/* Bottom-right */}
      {!touch && (
        <div className="pointer-events-auto absolute right-[1.4rem] bottom-[1.4rem] flex flex-col items-end gap-[.6rem]">
          <WeatherChip hud={h} />
          <Minimap hud={h} data={campus} onOpen={() => open("map")} />
        </div>
      )}
      {touch && !busy && (
        <>
          <div className="absolute bottom-[max(.7rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2">
            <WeatherChip hud={h} />
          </div>
          <TouchControls game={game} prompt={hud.prompt} held={hud.held} onEmote={emote} />
        </>
      )}
    </div>
  );
}

function Loading({ tip }: { tip: string }) {
  return (
    <div className="cwru-fade absolute inset-0 z-30 grid place-items-center bg-navy/70 backdrop-blur-md">
      <div className="flex flex-col items-center gap-[1.2rem]">
        <Wordmark className="text-[3.2rem] leading-none" />
        <div className="h-[.35rem] w-[16rem] overflow-hidden rounded-full bg-white/12">
          <div className="h-full w-[40%] rounded-full bg-[linear-gradient(90deg,#2359ef,#a6d2e6)]" style={{ animation: "cwru-shine 1.1s ease-in-out infinite" }} />
        </div>
        <div className="text-[1rem] font-semibold text-white/80">Walking to campus…</div>
        <div className="mt-[1rem] rounded-full bg-white/8 px-[1rem] py-[.45rem] text-[.9rem] text-white/70">
          <span className="font-bold text-sky">Tip</span> · {tip}
        </div>
      </div>
    </div>
  );
}

/** Shown behind the title when the game module has no startBackdrop: an illustrated snowy night quad. */
function FallbackBackdrop() {
  return (
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_30%,#2a4fb8_0%,#11286a_45%,#09143a_100%)]">
      <svg className="absolute right-0 bottom-0 h-[70%] w-[75%] opacity-80" viewBox="0 0 800 400" preserveAspectRatio="xMaxYMax slice">
        <g fill="#0b1a46">
          <rect x="420" y="170" width="160" height="230" />
          <polygon points="500,60 540,170 460,170" />
          <rect x="600" y="210" width="200" height="190" />
          <rect x="250" y="230" width="150" height="170" />
          <rect x="80" y="260" width="140" height="140" />
        </g>
        <g fill="#ffd98a" opacity=".55">
          {Array.from({ length: 40 }, (_, i) => (
            <rect key={i} x={[440, 470, 520, 550, 620, 660, 700, 740, 270, 310, 350, 100, 140, 180][i % 14]} y={190 + Math.floor(i / 14) * 40 + (i % 3) * 12} width="10" height="14" />
          ))}
        </g>
        <rect x="0" y="380" width="800" height="20" fill="#e8f0f8" opacity=".9" />
      </svg>
    </div>
  );
}
