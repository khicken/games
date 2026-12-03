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
import { copyText, inviteLink, newRoomCode, type Prefs } from "./prefs";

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
      {q === "ultra" && <p className="lbl -mt-[1rem] text-[.54rem] text-orange">Ultra needs a strong desktop GPU</p>}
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

export function InviteBody({ room, onPrivate }: { room: string; onPrivate: (code: string) => void }) {
  const priv = !/^campus-\d+$/.test(room);
  const [copied, setCopied] = useState(false);
  const link = priv ? inviteLink(room) : "";
  return (
    <div className="flex flex-col gap-[1.1rem] px-[1.5rem] pt-[.8rem] pb-[1.5rem]">
      {priv ? (
        <>
          <Lbl>Room code</Lbl>
          <div className="flex items-center justify-between gap-[1rem]">
            <div className="font-display text-[2.4rem] leading-none font-extralight tracking-[.3em]">{room}</div>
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
          <p className="text-[.84rem] leading-relaxed font-light text-white/65">Send the link. Friends who open it join your private room.</p>
          <div className="truncate rounded-full border border-white/10 px-[1rem] py-[.5rem] font-mono text-[.72rem] text-white/50">{link}</div>
        </>
      ) : (
        <>
          <p className="text-[.88rem] leading-relaxed font-light text-white/75">
            You are on the public campus. Make a private room to play with only your friends. You get a code and a link to share.
          </p>
          <Btn variant="primary" size="lg" onClick={() => onPrivate(newRoomCode())}>
            Make a private room
          </Btn>
        </>
      )}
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
            <div className="font-display text-[2.4rem] leading-none font-extralight tracking-[.12em]">Level {p.level}</div>
            <div className="lbl mt-[.5rem] text-[.6rem] text-sky/85">{p.title}</div>
          </div>
          <div className="lbl flex items-center gap-[.4rem] text-[.62rem] text-white/80" title="CaseCash">
            <ICoin className="text-[.9rem] text-orange" /> {p.coins} CaseCash
          </div>
        </div>
        <div className="mt-[1rem] h-[2px] overflow-hidden rounded-full bg-white/12">
          <div className="h-full rounded-full bg-sky transition-[width] duration-700" style={{ width: `${pct * 100}%` }} />
        </div>
        <div className="lbl mt-[.5rem] flex justify-between text-[.52rem] text-white/45">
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
                <div className="font-display text-[1.15rem] leading-snug font-light tracking-[.04em]">{q.title}</div>
                <div className="mt-[.3rem] text-[.84rem] leading-relaxed font-light text-white/65">{q.detail}</div>
              </div>
            </div>
            <div className="lbl mt-[.8rem] flex gap-[1.2rem] pl-[1rem] text-[.54rem] text-white/50">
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
          <p className="mt-[.6rem] text-[.85rem] font-light text-white/55">No quest right now. Explore campus.</p>
        )}
      </div>
      {p.done.length > 0 && <div className="lbl text-[.52rem] text-white/40">{p.done.length} quests done</div>}
    </div>
  );
}

type Page = "you" | "settings" | "invite";

export function PauseMenu({
  hud,
  prefs,
  auto,
  room,
  onResume,
  onSettings,
  onCustomize,
  onMap,
  onDash,
  onPrivate,
  onLeave,
}: {
  hud: HudState;
  prefs: Prefs;
  auto: Quality;
  room: string;
  onResume: () => void;
  onSettings: (p: SettingsPatch) => void;
  onCustomize: () => void;
  onMap: () => void;
  onDash?: () => void;
  onControls?: () => void;
  onPrivate: (code: string) => void;
  onLeave: () => void;
}) {
  const [page, setPage] = useState<Page>("you");
  const priv = !/^campus-\d+$/.test(room);
  return (
    <div className="cwru-fade absolute inset-0 z-40 grid place-items-center bg-navy/30 p-[1rem] backdrop-blur-[2px]" onPointerDown={(e) => e.target === e.currentTarget && onResume()}>
      <div className="glass cwru-pop flex max-h-full w-full max-w-[50rem] overflow-hidden rounded-[1.4rem] max-sm:flex-col">
        <nav className="flex w-[17rem] shrink-0 flex-col border-r border-white/10 p-[1.2rem] max-sm:w-full max-sm:border-r-0 max-sm:border-b max-sm:p-[.8rem]">
          <div className="lbl px-[.9rem] pt-[.3rem] pb-[1rem] text-[.64rem] text-white/55 max-sm:hidden">Paused</div>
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
              {priv ? `Room ${room}` : "Invite friends"}
            </Row>
            <Row onClick={onLeave} danger>
              Leave
            </Row>
          </div>
        </nav>
        <div className="cwru-scroll min-h-0 min-w-0 flex-1 overflow-y-auto sm:max-h-[min(38rem,calc(100vh-2rem))]">
          <div className="flex items-center justify-between px-[1.5rem] pt-[1.4rem]">
            <Lbl className="text-white/80">{page === "you" ? "Progress" : page === "settings" ? "Settings" : "Invite friends"}</Lbl>
            {page !== "you" && (
              <button type="button" onClick={() => (click(), setPage("you"))} className="lbl cursor-pointer text-[.56rem] text-white/45 hover:text-white">
                Back
              </button>
            )}
          </div>
          <div key={page} className="cwru-fade">
            {page === "you" && <ProgressBody hud={hud} />}
            {page === "settings" && <SettingsBody prefs={prefs} auto={auto} onChange={onSettings} device={hud.device} keys />}
            {page === "invite" && <InviteBody room={room} onPrivate={onPrivate} />}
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
        "lbl flex h-[2.7rem] cursor-pointer items-center justify-between rounded-full border px-[1rem] text-left text-[.64rem] transition max-sm:h-[2.4rem] max-sm:justify-center max-sm:px-[.4rem] max-sm:text-[.54rem] max-sm:tracking-[.14em]",
        primary
          ? "border-white/35 bg-[linear-gradient(180deg,rgb(255_255_255/.18),rgb(166_210_230/.08))] text-white shadow-[inset_0_1px_0_rgb(255_255_255/.2)] hover:border-white/55"
          : active
            ? "border-white/25 bg-white/10 text-white"
            : danger
              ? "border-transparent text-white/60 hover:border-copper/40 hover:bg-copper/12 hover:text-white"
              : "border-transparent text-white/72 hover:border-white/16 hover:bg-white/7 hover:text-white",
      )}
    >
      <span>{children}</span>
      {hint && <span className="kcap text-[.95em] text-white/60 max-sm:hidden">{hint}</span>}
    </button>
  );
}
