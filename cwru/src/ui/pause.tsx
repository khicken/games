"use client";

// Pause menu (Esc). Left: the place you are in, Resume, and four pages. Right: the page.
//   Campus    where am I, what next, the campus tour (pause-campus.tsx)
//   People    who is here, and a way to reach them
//   Customize opens the wardrobe
//   Settings  sound, graphics and the controls for the device in hand
// Every button and why it is here: memory/cwru-menu.md. SettingsBody is also used on the title screen.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CampusData, Game, HudState, Quality } from "@/game/contracts";
import { ICheck, ICopy, IDoor, IGear, IPin, IPlay, IShirt, IUsers } from "./icons";
import { Btn, Key, Lbl, Segmented, Slider, Toggle, click, cx, type Device } from "./kit";
import { playUi } from "@/game/audio";
import { sfxAttribution } from "@/game/audio-samples";
import { ControlsList, ShowTipsAgain } from "./hints";
import { useMenuNav } from "./menu-nav";
import { CampusPage, SMALL, TAP, fmtDist } from "./pause-campus";
import { copyText, type Prefs } from "./prefs";

export type SettingsPatch = Partial<Pick<Prefs, "quality" | "volume" | "sens" | "invertY">>;

/** The CC BY lines the recordings' licences require (public/sfx/CREDITS.md has every clip). */
function SoundCredits() {
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    let on = true;
    void sfxAttribution().then((l) => on && setLines(l));
    return () => void (on = false);
  }, []);
  if (!lines.length) return null;
  return (
    <details className={cx("shrink-0 text-white/60", SMALL)} data-testid="sound-credits">
      <summary className="cursor-pointer select-none hover:text-white">Sound credits</summary>
      <p className="mt-[.4rem]">Ambience and world sounds are field recordings from freesound.org. CC0 recordings need no credit; these are CC BY:</p>
      <ul className="mt-[.3rem] flex list-disc flex-col gap-[.25rem] pl-[1.1rem] break-words">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </details>
  );
}

export function SettingsBody({ prefs, auto, onChange, device, keys }: { prefs: Prefs; auto: Quality; onChange: (p: SettingsPatch) => void; device?: Device; keys?: boolean }) {
  const q = prefs.quality ?? auto;
  return (
    <div className={cx("flex flex-col gap-[1.5rem]", keys ? "min-h-0 flex-1" : "px-[1.5rem] pt-[.8rem] pb-[1.5rem]")}>
      <div className={cx("flex gap-[1.5rem]", keys ? "min-h-0 flex-1 landscape:gap-[2.6rem] portrait:flex-col portrait:flex-none" : "flex-col")}>
        <div className="flex flex-1 flex-col gap-[1.5rem] portrait:flex-none">
          <Slider label="Volume" value={prefs.volume} min={0} max={1} step={0.01} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => onChange({ volume: v })} />
          <Slider label="Look speed" value={prefs.sens} min={0.2} max={3} step={0.05} fmt={(v) => `${v.toFixed(2)}×`} onChange={(v) => onChange({ sens: v })} />
          <Toggle label="Invert look" on={prefs.invertY} onChange={(v) => onChange({ invertY: v })} />
          <div>
            <Segmented<Quality>
              label="Graphics"
              value={q}
              onChange={(v) => onChange({ quality: v })}
              options={[
                { v: "low", label: "Low" },
                { v: "medium", label: "Medium" },
                { v: "high", label: "High" },
                { v: "ultra", label: "Ultra", hint: "Needs a strong desktop GPU" },
              ]}
            />
            {q === "ultra" && <p className={cx("mt-[.5rem] text-orange", SMALL)}>Needs a strong desktop GPU</p>}
          </div>
        </div>
        {keys && (
          <div className="flex flex-1 flex-col landscape:border-l landscape:border-white/10 landscape:pl-[2.6rem] portrait:flex-none">
            <div className="mb-[.4rem] flex items-center justify-between">
              <Lbl>Controls</Lbl>
              <ShowTipsAgain />
            </div>
            <ControlsList device={device ?? "keyboard"} cols={1} />
          </div>
        )}
      </div>
      <SoundCredits />
      <p className={cx("shrink-0 text-[max(.82rem,11px)] leading-relaxed text-white/60", keys && "mt-auto")}>
        Not affiliated with Case Western Reserve University
        <br />© OpenStreetMap contributors
      </p>
    </div>
  );
}

/** One open world: an invite is just the game's link. */
function InviteButton({ primary }: { primary?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <Btn
      className={TAP}
      variant={primary ? "primary" : "ghost"}
      onClick={async () => {
        setCopied(await copyText(window.location.origin + window.location.pathname));
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <ICheck /> : <ICopy />} {copied ? "Link copied" : "Copy invite link"}
    </Btn>
  );
}

function PeoplePage({ hud, onGo }: { hud: HudState; onGo: (id: string) => void }) {
  const list = hud.dots
    .filter((d) => d.kind === "player")
    .map((d) => ({ id: d.id, name: d.name, d: Math.hypot(d.x - hud.me.x, d.z - hud.me.z) }))
    .sort((a, b) => a.d - b.d);
  if (!list.length)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-[1.2rem] pb-[2rem] text-center">
        <IUsers className="text-[3rem] text-white/30" />
        <div className="font-display text-[1.7rem] leading-tight">{hud.status === "online" ? "Just you right now" : hud.status === "connecting" ? "Connecting" : "You're offline"}</div>
        <InviteButton primary />
      </div>
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[1rem]">
      <div className="cwru-scroll min-h-0 flex-1 overflow-y-auto">
        {list.map((p) => (
          <div key={p.id} className="flex items-center gap-[1rem] border-b border-white/10 py-[.7rem] pr-[.6rem]">
            <span className="grid h-[2.6rem] w-[2.6rem] shrink-0 place-items-center rounded-full bg-force/12 text-[1.1rem] font-bold text-force">{p.name.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[max(1.05rem,13px)] font-semibold">{p.name}</span>
              <span className={cx("text-white/60 tabular-nums", SMALL)}>{fmtDist(p.d)} away</span>
            </span>
            <Btn size="sm" className={cx("border-force/35", TAP)} onClick={() => onGo(p.id)}>
              Go to
            </Btn>
          </div>
        ))}
      </div>
      <div className="shrink-0">
        <InviteButton />
      </div>
    </div>
  );
}

type Page = "campus" | "people" | "settings";

export function PauseMenu({
  hud,
  game,
  device,
  campus,
  prefs,
  auto,
  onResume,
  onSettings,
  onCustomize,
  onMap,
  onDash,
  onLeave,
}: {
  hud: HudState;
  game: Game;
  device: Device;
  campus: CampusData | null;
  prefs: Prefs;
  auto: Quality;
  onResume: () => void;
  onSettings: (p: SettingsPatch) => void;
  onCustomize: () => void;
  onMap: () => void;
  onDash?: () => void;
  onLeave: () => void;
}) {
  const [page, setPage] = useState<Page>("campus");
  const root = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useMenuNav(root, () => (page === "campus" ? onResume() : setPage("campus")));
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  const go = (id: string) => (onResume(), game.goTo?.(id));
  const others = hud.dots.reduce((n, d) => n + (d.kind === "player" ? 1 : 0), 0);
  return (
    <div
      ref={root}
      data-menu
      className="cwru-fade absolute inset-0 z-40 grid place-items-center bg-navy/30 p-[.8rem] backdrop-blur-[2px]"
      style={{ padding: "max(.8rem,env(safe-area-inset-top)) max(.8rem,env(safe-area-inset-right)) max(.8rem,env(safe-area-inset-bottom)) max(.8rem,env(safe-area-inset-left))" }}
      onPointerDown={(e) => e.target === e.currentTarget && onResume()}
    >
      <div className="glass cwru-pop flex h-full max-h-[42rem] w-full max-w-[66rem] overflow-hidden rounded-tr-[3rem] portrait:max-h-[78rem] portrait:max-w-[46rem] portrait:flex-col">
        <nav className="band flex w-[16rem] shrink-0 flex-col p-[1.2rem] portrait:w-full portrait:p-[1rem]">
          <div className="px-[.3rem] pb-[1rem] portrait:pb-[.8rem]">
            <div className={cx("font-semibold text-white/70", SMALL)}>You&apos;re at</div>
            <div className="line-clamp-2 font-display text-[1.75rem] leading-[1.1] portrait:line-clamp-1">{hud.zone || "University Circle"}</div>
          </div>
          <div className="flex gap-[.6rem]">
            <button
              ref={first}
              data-first
              type="button"
              aria-label="Resume"
              onMouseEnter={() => playUi("hover")}
              onClick={() => (click(), onResume())}
              className="flex h-[3.6rem] flex-1 cursor-pointer items-center gap-[.7rem] rounded-[.2rem] rounded-tr-[1.2rem] bg-[#fff] px-[1.1rem] text-[1.2rem] font-bold text-[#0a2a63] transition hover:bg-[#dbe8ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff9239]"
            >
              <IPlay className="text-[1.1em]" /> Resume
              {device !== "touch" && (
                <span className="ml-auto text-[.72em] font-semibold">
                  <Key k="Esc" device={device} />
                </span>
              )}
            </button>
            <button type="button" aria-label="Leave" onClick={() => (click(), onLeave())} className="hidden w-[3.6rem] cursor-pointer place-items-center rounded-[.2rem] border border-white/35 text-[1.4rem] portrait:grid">
              <IDoor />
            </button>
          </div>
          <div className="mt-[1rem] flex flex-col gap-[.15rem] portrait:mt-[.8rem] portrait:grid portrait:grid-cols-4 portrait:gap-[.3rem]">
            <Row icon={<IPin />} active={page === "campus"} onClick={() => setPage("campus")}>
              Campus
            </Row>
            <Row icon={<IUsers />} active={page === "people"} onClick={() => setPage("people")} count={others || undefined}>
              People
            </Row>
            <Row icon={<IShirt />} onClick={onCustomize}>
              Customize
            </Row>
            <Row icon={<IGear />} active={page === "settings"} onClick={() => setPage("settings")}>
              Settings
            </Row>
          </div>
          <div className="mt-auto flex flex-col portrait:hidden">
            <Row icon={<IDoor />} onClick={onLeave} danger>
              Leave
            </Row>
          </div>
        </nav>
        <div key={page} className="cwru-fade cwru-scroll flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto p-[1.6rem] portrait:p-[1.2rem] short:px-[1.4rem] short:py-[1rem]">
          {page === "campus" && (
            <CampusPage
              hud={hud}
              device={device}
              data={campus}
              onMap={onMap}
              onDash={onDash}
              onShow={(stop) => {
                if (stop) game.guide?.(stop);
                onResume();
                game.show?.();
              }}
              onGo={go}
              onStop={() => game.guide?.(null)}
            />
          )}
          {page === "people" && <PeoplePage hud={hud} onGo={go} />}
          {page === "settings" && <SettingsBody prefs={prefs} auto={auto} onChange={onSettings} device={device} keys />}
        </div>
      </div>
    </div>
  );
}

function Row({ children, icon, onClick, danger, active, count }: { children: ReactNode; icon: ReactNode; onClick: () => void; danger?: boolean; active?: boolean; count?: number }) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onMouseEnter={() => playUi("hover")}
      onClick={() => (click(), onClick())}
      className={cx(
        "flex h-[max(3rem,38px)] cursor-pointer items-center gap-[.8rem] border-l-[.22rem] px-[.9rem] text-left text-[max(1.05rem,13px)] transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#ff9239]",
        "portrait:h-[4.6rem] portrait:flex-col portrait:justify-center portrait:gap-[.3rem] portrait:border-b-[.22rem] portrait:border-l-0 portrait:px-0 portrait:text-[max(.92rem,12px)]",
        active ? "border-[#ff9239] bg-white/14 font-semibold text-white" : danger ? "border-transparent text-white/70 hover:bg-white/8 hover:text-white" : "border-transparent text-white/85 hover:bg-white/8 hover:text-white",
      )}
    >
      <span className="text-[1.25rem] portrait:text-[1.5rem]">{icon}</span>
      <span className="flex items-center gap-[.5rem]">
        {children}
        {count != null && <span className="rounded-full bg-[#ff9239] px-[.5rem] text-[max(.8rem,11px)] font-bold text-[#0a2a63]">{count}</span>}
      </span>
    </button>
  );
}
