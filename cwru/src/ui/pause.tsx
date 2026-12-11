"use client";

// Pause menu (Esc): one frosted panel. Left: Resume, Customize, Map, Settings, Invite friends, Leave.
// Right: your progress and quest by default (the HUD keeps these quiet), or the settings / invite page.
// SettingsBody is also used on the title screen.

import { useState, type ReactNode } from "react";
import type { HudState, Quality } from "@/game/contracts";
import { xpToNext } from "@/game/life-progress";
import { ICheck, ICopy, ICoin } from "./icons";
import { Btn, Lbl, Segmented, Slider, Toggle, click, cx, type Device } from "./kit";
import { playUi } from "@/game/audio";
import { ControlsList, ShowTipsAgain } from "./hints";
import { copyText, type Prefs } from "./prefs";

export type SettingsPatch = Partial<Pick<Prefs, "quality" | "volume" | "sens" | "invertY">>;

export function SettingsBody({ prefs, auto, onChange, device, keys }: { prefs: Prefs; auto: Quality; onChange: (p: SettingsPatch) => void; device?: Device; keys?: boolean }) {
  const q = prefs.quality ?? auto;
  return (
    <div className="flex flex-col gap-[1.5rem] px-[1.5rem] pt-[.8rem] pb-[1.5rem]">
      <Segmented<Quality>
        label={`Graphics${prefs.quality ? "" : " · auto"}`}
        value={q}
        onChange={(v) => onChange({ quality: v })}
        options={[
          { v: "low", label: "Low" },
          { v: "medium", label: "Medium" },
          { v: "high", label: "High" },
          { v: "ultra", label: "Ultra", hint: "Needs a strong desktop GPU" },
        ]}
      />
      {q === "ultra" && <p className="lbl -mt-[1rem] text-[.76rem] text-orange">Ultra needs a strong desktop GPU</p>}
      <Slider label="Volume" value={prefs.volume} min={0} max={1} step={0.01} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => onChange({ volume: v })} />
      <Slider label="Look sensitivity" value={prefs.sens} min={0.2} max={3} step={0.05} fmt={(v) => `${v.toFixed(2)}×`} onChange={(v) => onChange({ sens: v })} />
      <Toggle label="Invert look" on={prefs.invertY} onChange={(v) => onChange({ invertY: v })} />
      {keys && (
        <div className="flex flex-col gap-[.5rem] border-t border-white/10 pt-[1.2rem]">
          <div className="flex items-center justify-between">
            <Lbl>Controls</Lbl>
            <ShowTipsAgain />
          </div>
          <ControlsList device={device ?? "keyboard"} />
        </div>
      )}
    </div>
  );
}

// One open world: everyone is on the same campus, so an invite is just the game's link.
export function InviteBody() {
  const [copied, setCopied] = useState(false);
  const link = typeof window !== "undefined" ? window.location.origin + window.location.pathname : "";
  return (
    <div className="flex flex-col gap-[1.1rem] px-[1.5rem] pt-[.8rem] pb-[1.5rem]">
      <p className="text-[.88rem] leading-relaxed text-white/75">Everyone plays on the same campus. Send friends the link and meet up anywhere on the map.</p>
      <div className="flex items-center gap-[.6rem]">
        <div className="min-w-0 flex-1 truncate rounded-full border border-white/10 px-[1rem] py-[.6rem] font-mono text-[.90rem] text-white/60">{link}</div>
        <Btn
          size="sm"
          variant="primary"
          onClick={async () => {
            setCopied(await copyText(link));
            setTimeout(() => setCopied(false), 1800);
          }}
        >
          {copied ? <ICheck /> : <ICopy />} {copied ? "Copied" : "Copy link"}
        </Btn>
      </div>
    </div>
  );
}

function ProgressBody({ hud }: { hud: HudState }) {
  const p = hud.progress;
  const need = xpToNext(p.level);
  const pct = Math.max(0, Math.min(1, p.xp / need));
  const q = hud.quest;
  return (
    <div className="flex flex-col gap-[1.6rem] px-[1.5rem] pt-[.8rem] pb-[1.5rem]">
      <div>
        <div className="flex items-end justify-between gap-[1rem]">
          <div>
            <div className="font-display text-[2.4rem] leading-none ">Level {p.level}</div>
            <div className="lbl mt-[.5rem] text-[.83rem] text-sky/85">{p.title}</div>
          </div>
          <div className="lbl flex items-center gap-[.4rem] text-[.86rem] text-white/80" title="CaseCash">
            <ICoin className="text-[.9rem] text-orange" /> {p.coins} CaseCash
          </div>
        </div>
        <div className="mt-[1rem] h-[.45rem] overflow-hidden bg-white/12">
          <div className="dawn h-full transition-[width] duration-700" style={{ width: `${pct * 100}%` }} />
        </div>
        <div className="lbl mt-[.5rem] flex justify-between text-[.76rem] text-white/45">
          <span>
            {Math.floor(p.xp)} / {need} XP
          </span>
          <span>{need - Math.floor(p.xp)} to level {p.level + 1}</span>
        </div>
      </div>
      <div className="border-t border-white/10 pt-[1.3rem]">
        <Lbl>Current quest</Lbl>
        {q ? (
          <div className="mt-[.7rem]">
            <div className="flex items-start gap-[.6rem]">
              <span className="mt-[.5rem] h-[.4rem] w-[.4rem] shrink-0 rotate-45 bg-orange" />
              <div className="min-w-0 flex-1">
                <div className="font-display text-[1.15rem] leading-snug ">{q.title}</div>
                <div className="mt-[.3rem] text-[.84rem] leading-relaxed text-white/65">{q.detail}</div>
              </div>
            </div>
            <div className="lbl mt-[.8rem] flex gap-[1.2rem] pl-[1rem] text-[.76rem] text-white/50">
              <span className="text-sky/85">+{q.xp} XP</span>
              {q.progress && (
                <span>
                  {q.progress.n} / {q.progress.of}
                </span>
              )}
              {q.dist != null && <span>{q.dist < 1000 ? `${Math.round(q.dist)} m away` : `${(q.dist / 1000).toFixed(1)} km away`}</span>}
            </div>
          </div>
        ) : (
          <p className="mt-[.6rem] text-[.85rem] text-white/55">No quest right now. Explore campus.</p>
        )}
      </div>
      {p.done.length > 0 && <div className="lbl text-[.76rem] text-white/40">{p.done.length} quests done</div>}
    </div>
  );
}

type Page = "you" | "settings" | "invite";

export function PauseMenu({
  hud,
  prefs,
  auto,
  onResume,
  onSettings,
  onCustomize,
  onMap,
  onDash,
  onLeave,
  account,
}: {
  hud: HudState;
  prefs: Prefs;
  auto: Quality;
  onResume: () => void;
  onSettings: (p: SettingsPatch) => void;
  onCustomize: () => void;
  onMap: () => void;
  onDash?: () => void;
  onControls?: () => void;
  onLeave: () => void;
  account?: ReactNode; // Case sign-in state (only when sign-in is set up)
}) {
  const [page, setPage] = useState<Page>("you");
  return (
    <div className="cwru-fade absolute inset-0 z-40 grid place-items-center bg-navy/30 p-[1rem] backdrop-blur-[2px]" onPointerDown={(e) => e.target === e.currentTarget && onResume()}>
      <div className="glass cwru-pop flex max-h-full w-full max-w-[52rem] overflow-hidden rounded-tr-[3rem] max-sm:flex-col">
        <nav className="band flex w-[17rem] shrink-0 flex-col p-[1.2rem] max-sm:w-full max-sm:p-[.8rem]">
          <div className="px-[1rem] pt-[.3rem] pb-[1rem] font-display text-[2rem] leading-none max-sm:hidden">Paused</div>
          <div className="flex flex-col gap-[.15rem] max-sm:grid max-sm:grid-cols-3 max-sm:gap-[.3rem]">
            <Row primary onClick={onResume}>
              Resume
            </Row>
            <Row onClick={onCustomize}>Customize</Row>
            <Row onClick={onMap} hint="M">
              Map
            </Row>
            {onDash && <Row onClick={onDash}>Spartan Dash</Row>}
            <Row active={page === "settings"} onClick={() => setPage(page === "settings" ? "you" : "settings")}>
              Settings
            </Row>
            <Row active={page === "invite"} onClick={() => setPage(page === "invite" ? "you" : "invite")}>
              Invite friends
            </Row>
            <Row onClick={onLeave} danger>
              Leave
            </Row>
          </div>
          {account && <div className="mt-auto flex justify-center border-t border-white/10 pt-[1rem] max-sm:mt-[.7rem] max-sm:pt-[.7rem] sm:mt-[1.2rem]">{account}</div>}
        </nav>
        <div className="cwru-scroll min-h-0 min-w-0 flex-1 overflow-y-auto sm:max-h-[min(38rem,calc(100vh-2rem))]">
          <div className="flex items-center justify-between px-[1.5rem] pt-[1.4rem]">
            <Lbl className="font-display text-[1.9rem] leading-none text-white">{page === "you" ? "Progress" : page === "settings" ? "Settings" : "Invite friends"}</Lbl>
            {page !== "you" && (
              <button type="button" onClick={() => (click(), setPage("you"))} className="lbl cursor-pointer text-[.77rem] text-white/45 hover:text-white">
                Back
              </button>
            )}
          </div>
          <div key={page} className="cwru-fade">
            {page === "you" && <ProgressBody hud={hud} />}
            {page === "settings" && <SettingsBody prefs={prefs} auto={auto} onChange={onSettings} device={hud.device} keys />}
            {page === "invite" && <InviteBody />}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ children, onClick, primary, danger, active, hint }: { children: ReactNode; onClick: () => void; primary?: boolean; danger?: boolean; active?: boolean; hint?: string }) {
  return (
    <button
      type="button"
      onMouseEnter={() => playUi("hover")}
      onClick={() => {
        click();
        onClick();
      }}
      className={cx(
        "lbl flex h-[2.7rem] cursor-pointer items-center justify-between border-l-[.22rem] px-[1rem] text-left text-[1rem] transition max-sm:h-[2.4rem] max-sm:justify-center max-sm:px-[.4rem] max-sm:text-[.76rem] max-sm:",
        primary
          ? "border-[#ff9239] bg-white/14 text-white"
          : active
            ? "border-sky bg-white/10 text-white"
            : danger
              ? "border-transparent text-white/60 hover:border-copper hover:bg-white/8 hover:text-white"
              : "border-transparent text-white/72 hover:border-sky hover:bg-white/8 hover:text-white",
      )}
    >
      <span>{children}</span>
      {hint && <span className="kcap text-[.95em] text-white/60 max-sm:hidden">{hint}</span>}
    </button>
  );
}
