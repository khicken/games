"use client";

// The whole CWRU Simulator UI: title screen -> loading -> game HUD and overlays.
// page.tsx passes startGame (and an optional startBackdrop for the title fly-over) from @/game/game.

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AvatarLook, CampusData, EmoteId, Game, GameOptions, HudState, Quality } from "@/game/contracts";
import type { Backdrop } from "@/game/game";
import { loadFaces } from "@/game/type";
import { playUi, setMasterVolume } from "@/game/audio";
import { Activities } from "./activities";
import { AUTH_ON, CaseAccount, CaseSignIn, LockedCard, fetchMe, gameNameFor, signOutServer, type CaseUser } from "./auth";
import { onLoadProgress } from "@/game/loading";
import { BigMap } from "./bigmap";
import { Chat } from "./chat";
import { ControlsSheet, HintBar } from "./hints";
import { CaptureHint, ClockWeather, MapCluster, PromptChip, TopRight } from "./hud";
import { cx, useIsTouch } from "./kit";
import { sanitizeLook } from "./looks";
import { loadCampus } from "./map-draw";
import { PauseMenu, type SettingsPatch } from "./pause";
import { FALLBACK_LOOK, cleanRoom, detectQuality, loadPrefs, randomName, savePrefs, type Prefs } from "./prefs";
import { Title } from "./title";
import { Toasts } from "./toasts";
import { TouchControls } from "./touch";

export type StartGame = (host: HTMLElement, opts: GameOptions) => Promise<Game>;
// brings three.js with it, so it loads on demand: the menu must not wait for it
const Wardrobe = dynamic(() => import("./wardrobe").then((m) => m.Wardrobe), { ssr: false });

export type StartBackdrop = (host: HTMLElement) => Promise<Backdrop>;

// Optional extras a game may implement beyond the contract (settings the contract has no setter for).
type GameExtras = { setSensitivity?: (s: number) => void; setInvertY?: (on: boolean) => void };

type Overlay = "pause" | "map" | "wardrobe" | "controls" | "signin" | null;

const TIPS = [
  "Press E near a squirrel to feed it",
  "Hold Shift to run",
  "Press R in the snow to make a snowball",
  "Press M for the campus map and fast travel",
  "Turn on your mic to talk to people nearby",
  "Coffee at Kelvin Smith Library gives XP",
];

export function App({ start, backdrop }: { start: StartGame; backdrop?: StartBackdrop }) {
  const [prefs, setPrefs] = useState<Prefs>(() => ({ v: 1, name: "", look: null, quality: null, volume: 0.8, sens: 1, invertY: false, level: 1, unlocked: [] }));
  const [ready, setReady] = useState(false);
  const [auto, setAuto] = useState<Quality>("medium");
  const [screen, setScreen] = useState<"title" | "loading" | "game">("title");
  // One open world: everyone is on the same campus. Dev builds keep ?room= so test scripts stay away from real players.
  const [testWorld, setTestWorld] = useState<string | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [titleWardrobe, setTitleWardrobe] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [online, setOnline] = useState<number | null>(null);
  const [campus, setCampus] = useState<CampusData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bd, setBd] = useState<Backdrop | null>(null);
  const [shot, setShot] = useState(0);
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const touch = useIsTouch();
  // Case sign-in (only when NEXT_PUBLIC_GOOGLE_CLIENT_ID is set; otherwise everyone is a guest and every door opens)
  const [user, setUser] = useState<CaseUser | null>(null);
  const [titleSignIn, setTitleSignIn] = useState(false);
  const [signInReason, setSignInReason] = useState<string | null>(null);
  const [locked, setLocked] = useState<string | null>(null);
  const caseOpts = () => ({ verified: !!userRef.current, caseCard: !AUTH_ON || !!userRef.current });

  const host = useRef<HTMLDivElement>(null);
  const bgHost = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);
  const ourUnlock = useRef(false);
  const lastMenu = useRef(0);
  const travelTo = useRef<string | null>(null);
  const overlayRef = useRef<Overlay>(null);
  overlayRef.current = overlay;
  const chatRef = useRef(false);
  chatRef.current = chatOpen;
  const userRef = useRef<CaseUser | null>(null);
  userRef.current = user;

  // Load prefs, URL room, quality, campus map.
  useEffect(() => {
    const p = loadPrefs();
    if (!p.name) p.name = randomName();
    setPrefs(p);
    setAuto(detectQuality());
    setMasterVolume(p.volume);
    const r = process.env.NODE_ENV !== "production" ? new URLSearchParams(window.location.search).get("room") : null;
    if (r && cleanRoom(r).length >= 4) setTestWorld(cleanRoom(r));
    setReady(true);
    void loadCampus().then(setCampus);
    if (AUTH_ON) void fetchMe().then((u) => u && setUser(u));
  }, []);

  // Signing in or out mid-game: doors and the badge follow at once.
  useEffect(() => {
    game.current?.setCase?.(caseOpts());
    if (user) setLocked(null);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc closes the title screen's sign-in sheet (in game, the overlay handler does it).
  useEffect(() => {
    if (!titleSignIn) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && (playUi("close"), setTitleSignIn(false));
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [titleSignIn]);

  // A locked-door note fades on its own.
  useEffect(() => {
    if (!locked) return;
    const t = setTimeout(() => setLocked(null), 10000);
    return () => clearTimeout(t);
  }, [locked]);

  const look: AvatarLook = sanitizeLook(prefs.look ?? FALLBACK_LOOK, prefs.level, prefs.unlocked);
  const quality = prefs.quality ?? auto;

  // Title backdrop: runs while not in game. Its current landmark is polled for the caption.
  useEffect(() => {
    if (screen === "game" || !backdrop || !bgHost.current) return;
    let alive = true;
    let b: Backdrop | null = null;
    let poll = 0;
    const bg = bgHost.current;
    loadFaces()
      .then(() => backdrop(bg))
      .then((x) => {
        if (!alive) return x.dispose();
        b = x;
        setBd(x);
        poll = window.setInterval(() => {
          setShot(x.shot());
          if (x.online) setOnline(x.online());
        }, 400);
      })
      .catch(() => {});
    return () => {
      alive = false;
      clearInterval(poll);
      setBd(null);
      b?.dispose();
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
    const opts: GameOptions = { name: prefs.name, look, quality, testWorld: testWorld ?? undefined, ...caseOpts() };
    setError(null);
    const el = host.current;
    loadFaces()
      .then(() => start(el, opts))
      .then((gm) => {
        if (!alive) return gm.dispose();
        g = gm;
        game.current = gm;
        gm.setVolume(prefs.volume);
        const ex = gm as Game & GameExtras;
        ex.setSensitivity?.(prefs.sens);
        ex.setInvertY?.(prefs.invertY);
        if (travelTo.current) {
          gm.travel(travelTo.current);
          travelTo.current = null;
        }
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
        gm.setCase?.(caseOpts()); // in case sign-in finished while the campus loaded
        gm.onLocked = (b) => {
          if (overlayRef.current) return;
          unlockPointer(); // free the mouse so the Sign in button can be clicked
          setLocked(b);
        };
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
    setTitleWardrobe(false);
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
    setLocked(null);
    setScreen("title");
  }, []);

  const signedIn = (u: CaseUser) => {
    setUser(u);
    // Your display name defaults to your Google name (still editable in Customize)
    const n = gameNameFor(u);
    const next = savePrefs({ name: n });
    setPrefs(next);
    game.current?.setLook(sanitizeLook(next.look ?? FALLBACK_LOOK, next.level, next.unlocked), n);
    game.current?.setCase?.({ verified: true, caseCard: true });
    playUi("join");
  };
  const signOut = () => {
    setUser(null);
    void signOutServer();
    game.current?.setCase?.({ verified: false, caseCard: !AUTH_ON });
  };
  const askSignIn = (reason: string | null) => {
    setSignInReason(reason);
    setLocked(null);
    if (screen === "game") open("signin");
    else (playUi("open"), setTitleSignIn(true));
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
      } else if (e.code === "KeyH" && !overlayRef.current && !chatRef.current && !hudRef.current?.act?.dash && !hudRef.current?.act?.tag) {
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
  const hudRef = useRef(hud);
  hudRef.current = hud;

  // Lab / test handle.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __ui?: unknown }).__ui = { open, play, backdrop: bd };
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
        <Title
          prefs={prefs}
          auto={auto}
          online={online}
          backdrop={bd}
          shot={shot}
          onPlay={play}
          onAvatar={() => (playUi("open"), setTitleWardrobe(true))}
          onSettings={applySettings}
          onPlayAt={(id) => {
            travelTo.current = id;
            play();
          }}
          modal={titleSignIn}
          account={AUTH_ON ? <CaseAccount user={user} onSignIn={() => askSignIn(null)} onSignOut={signOut} /> : undefined}
        />
      )}
      {titleSignIn && screen === "title" && (
        <CaseSignIn
          reason={signInReason}
          onClose={() => (playUi("close"), setTitleSignIn(false))}
          onSignedIn={(u) => {
            signedIn(u);
            setTitleSignIn(false);
          }}
        />
      )}
      {titleWardrobe && screen === "title" && (
        <Wardrobe
          look={look}
          name={prefs.name}
          level={prefs.level}
          unlocked={prefs.unlocked}
          backdrop={bd}
          onCancel={() => (playUi("close"), setTitleWardrobe(false))}
          onDone={(l, n) => {
            saveLook(l, n);
            playUi("close");
            setTitleWardrobe(false);
          }}
        />
      )}
      {error && screen === "title" && (
        <div className="glass lbl cwru-pop absolute top-[5rem] left-1/2 z-50 -translate-x-1/2 rounded-tr-[1.2rem] px-[1.4rem] py-[.7rem] text-[.83rem] text-white">
          <span className="text-orange">●</span> {error}
        </div>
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
            unlockPointer();
            setChatOpen(true);
            g.setTyping(true);
          }}
        />
      )}

      {inGame && g && !overlay && <Activities hud={hud} game={g} />}
      {inGame && g && overlay === "pause" && (
        <PauseMenu
          hud={hud}
          game={g}
          device={touch && hud.device === "keyboard" ? "touch" : hud.device}
          campus={campus}
          prefs={prefs}
          auto={auto}
          onResume={() => open(null)}
          onSettings={applySettings}
          onCustomize={() => open("wardrobe")}
          onMap={() => open("map")}
          onDash={g.act ? () => (open(null), g.act?.({ t: "dashStart" })) : undefined}
          onLeave={leave}
        />
      )}
      {inGame && overlay === "signin" && (
        <CaseSignIn
          reason={signInReason}
          onClose={() => open(null)}
          onSignedIn={(u) => {
            signedIn(u);
            open(null);
          }}
        />
      )}
      {inGame && locked && !overlay && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[max(7.5rem,calc(env(safe-area-inset-bottom)+7rem))] z-20 flex justify-center px-[1rem]">
          <LockedCard building={locked} onSignIn={() => askSignIn(`${locked} needs a CaseCard.`)} onClose={() => setLocked(null)} />
        </div>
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
// In-game HUD layout. Corners only; the center of the screen stays clear.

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
  const top = "top-[max(1.4rem,env(safe-area-inset-top))]";
  return (
    <div inert={busy} className={cx("pointer-events-none absolute inset-0 z-10 transition-opacity duration-300", busy && "opacity-0")}>
      {/* Top-left: minimap, zone, quest line */}
      <div className={cx("pointer-events-auto absolute", top, touch ? "left-[max(.9rem,env(safe-area-inset-left))]" : "left-[max(1.6rem,env(safe-area-inset-left))]")}>
        <MapCluster hud={h} data={campus} onMap={() => open("map")} onQuest={() => open("pause")} small={touch} />
        {/* Touch: chat sits under the map (the bottom-left belongs to the joystick). */}
        {touch && (
          <div className="mt-[.8rem]">
            <Chat lines={hud.chat} open={chatOpen} device={device} compact onSend={(s) => game.sendChat(s)} onClose={onChatClose} onOpen={onChatOpen} />
          </div>
        )}
      </div>
      {/* Top-center: time + weather; toasts drop in under it */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 pt-[env(safe-area-inset-top)]">
        <ClockWeather hud={h} />
      </div>
      <Toasts level={hud.progress.level} title={hud.progress.title} />
      {/* Top-right: people, mic, menu */}
      <div className={cx("pointer-events-auto absolute", top, touch ? "right-[max(.9rem,env(safe-area-inset-right))]" : "right-[max(1.6rem,env(safe-area-inset-right))]")}>
        <TopRight hud={h} compact={touch} onMic={mic} onPause={() => open("pause")} />
      </div>
      {/* Center */}
      <div className="absolute top-[62%] left-1/2 -translate-x-1/2">
        <CaptureHint device={device} hidden={busy || chatOpen} />
      </div>
      {/* Bottom-center: one prompt, first-minute control hints */}
      <div className={cx("absolute left-1/2 flex -translate-x-1/2 flex-col items-center gap-[1.1rem]", touch ? "bottom-[4rem]" : "bottom-[max(2rem,env(safe-area-inset-bottom))]")}>
        <PromptChip hud={h} />
        <HintBar device={device} hidden={chatOpen} />
      </div>
      {/* Bottom-left: campus chat */}
      {!touch && (
        <div className="pointer-events-auto absolute bottom-[max(1.6rem,env(safe-area-inset-bottom))] left-[max(1.6rem,env(safe-area-inset-left))]">
          <Chat lines={hud.chat} open={chatOpen} device={device} onSend={(s) => game.sendChat(s)} onClose={onChatClose} onOpen={onChatOpen} />
        </div>
      )}
      {touch && !busy && <TouchControls game={game} prompt={hud.prompt} held={hud.held} onEmote={emote} />}
    </div>
  );
}

function Loading({ tip }: { tip: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => onLoadProgress((l) => bar.current && (bar.current.style.transform = `scaleX(${Math.max(0.03, l.p)})`)), []);
  return (
    <div className="dawn-sky cwru-fade absolute inset-0 z-30 flex flex-col justify-end p-[clamp(1.6rem,6vw,5rem)]">
      <div className="font-display leading-[.95] text-white" style={{ fontSize: "min(6rem, 13vw)" }}>
        Walking to campus
      </div>
      <div className="mt-[2rem] h-[.35rem] w-full max-w-[34rem] overflow-hidden bg-white/25">
        <div ref={bar} className="h-full w-full origin-left bg-white transition-transform duration-300 ease-out" style={{ transform: "scaleX(.03)" }} />
      </div>
      <div className="mt-[1.4rem] text-[1.2rem] font-medium text-white">{tip}</div>
    </div>
  );
}

/** Shown behind the title when the game module has no startBackdrop: the sunrise gradient. */
function FallbackBackdrop() {
  return <div className="absolute inset-0 dawn-sky" />;
}
