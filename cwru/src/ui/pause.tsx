"use client";

// Pause menu: resume, settings, invite friends (room link), controls, leave. Settings are also used on the title screen.

import { useState } from "react";
import type { Quality } from "@/game/contracts";
import { ICheck, ICopy, IDoor, IGear, IKeyboard, ILink, IPlay, IUsers } from "./icons";
import { Btn, Segmented, Sheet, Slider, Toggle, click, cx } from "./kit";
import { playUi } from "@/game/audio";
import { copyText, inviteLink, newRoomCode, type Prefs } from "./prefs";

export type SettingsPatch = Partial<Pick<Prefs, "quality" | "volume" | "sens" | "invertY">>;

export function SettingsBody({ prefs, auto, onChange }: { prefs: Prefs; auto: Quality; onChange: (p: SettingsPatch) => void }) {
  const q = prefs.quality ?? auto;
  return (
    <div className="flex flex-col gap-[1.2rem] p-[1.4rem]">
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
      {q === "ultra" && <p className="-mt-[.8rem] text-[.75rem] text-orange">Ultra needs a strong desktop GPU.</p>}
      <Slider label="Volume" value={prefs.volume} min={0} max={1} step={0.01} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => onChange({ volume: v })} />
      <Slider label="Look sensitivity" value={prefs.sens} min={0.2} max={3} step={0.05} fmt={(v) => `${v.toFixed(2)}×`} onChange={(v) => onChange({ sens: v })} />
      <Toggle label="Invert look up / down" on={prefs.invertY} onChange={(v) => onChange({ invertY: v })} />
    </div>
  );
}

export function InviteBody({ room, onPrivate }: { room: string; onPrivate: (code: string) => void }) {
  const priv = !/^campus-\d+$/.test(room);
  const [copied, setCopied] = useState(false);
  const link = priv ? inviteLink(room) : "";
  return (
    <div className="flex flex-col gap-[1rem] p-[1.4rem]">
      {priv ? (
        <>
          <p className="text-[.9rem] text-white/75">Send this link. Friends who open it join your private room.</p>
          <div className="flex items-center justify-between rounded-[.9rem] border border-line bg-white/6 p-[.9rem]">
            <div>
              <div className="text-[.7rem] font-bold tracking-[.16em] text-sky/70 uppercase">Room code</div>
              <div className="font-display text-[2rem] leading-none font-black tracking-[.12em]">{room}</div>
            </div>
            <Btn
              variant="primary"
              onClick={async () => {
                setCopied(await copyText(link));
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? <ICheck /> : <ICopy />} {copied ? "Copied" : "Copy link"}
            </Btn>
          </div>
          <div className="truncate rounded-[.6rem] bg-navy/60 px-[.7rem] py-[.45rem] font-mono text-[.75rem] text-white/60">{link}</div>
        </>
      ) : (
        <>
          <p className="text-[.9rem] text-white/75">
            You are on the public campus <span className="font-bold text-white">({room})</span>. Make a private room to play with only your friends.
          </p>
          <Btn variant="primary" onClick={() => onPrivate(newRoomCode())}>
            <ILink /> Make a private room
          </Btn>
        </>
      )}
    </div>
  );
}

type Page = "main" | "settings" | "invite";

export function PauseMenu({
  prefs,
  auto,
  room,
  onResume,
  onSettings,
  onControls,
  onPrivate,
  onLeave,
}: {
  prefs: Prefs;
  auto: Quality;
  room: string;
  onResume: () => void;
  onSettings: (p: SettingsPatch) => void;
  onControls: () => void;
  onPrivate: (code: string) => void;
  onLeave: () => void;
}) {
  const [page, setPage] = useState<Page>("main");
  const title = page === "main" ? "Paused" : page === "settings" ? "Settings" : "Invite friends";
  return (
    <Sheet title={title} onClose={page === "main" ? onResume : () => setPage("main")}>
      {page === "main" && (
        <div className="flex flex-col gap-[.55rem] p-[1.2rem]">
          <Btn variant="primary" size="lg" onClick={onResume}>
            <IPlay /> Resume
          </Btn>
          <MenuRow icon={<IGear />} label="Settings" sub="Graphics, volume, look" onClick={() => setPage("settings")} />
          <MenuRow icon={<IUsers />} label="Invite friends" sub={/^campus-\d+$/.test(room) ? "Make a private room" : `Room ${room}`} onClick={() => setPage("invite")} />
          <MenuRow icon={<IKeyboard />} label="Controls" sub="Keys, gamepad, touch" onClick={onControls} />
          <MenuRow icon={<IDoor />} label="Leave campus" sub="Back to the title screen" onClick={onLeave} danger />
        </div>
      )}
      {page === "settings" && <SettingsBody prefs={prefs} auto={auto} onChange={onSettings} />}
      {page === "invite" && <InviteBody room={room} onPrivate={onPrivate} />}
      {page !== "main" && (
        <div className="border-t border-line p-[1rem]">
          <Btn className="w-full" onClick={() => setPage("main")}>
            Back
          </Btn>
        </div>
      )}
    </Sheet>
  );
}

function MenuRow({ icon, label, sub, onClick, danger }: { icon: React.ReactNode; label: string; sub: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onMouseEnter={() => playUi("hover")}
      onClick={() => {
        click();
        onClick();
      }}
      className={cx("flex cursor-pointer items-center gap-[.9rem] rounded-[.9rem] border border-transparent bg-white/6 px-[1rem] py-[.7rem] text-left transition hover:border-white/15 hover:bg-white/12", danger && "hover:bg-copper/25")}
    >
      <span className={cx("grid h-[2.3rem] w-[2.3rem] place-items-center rounded-full text-[1.15rem]", danger ? "bg-copper/30" : "bg-cwru")}>{icon}</span>
      <span className="flex flex-col">
        <span className="font-display text-[1.1rem] leading-tight font-bold">{label}</span>
        <span className="text-[.78rem] text-white/55">{sub}</span>
      </span>
    </button>
  );
}
