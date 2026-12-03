"use client";

// Title screen: live campus backdrop, big headline, name entry, Play / Choose avatar / Play with friends,
// online pill, a live location card, settings. The real game's startBackdrop() flies a camera over campus behind it.

import { useEffect, useRef, useState } from "react";
import type { AvatarLook, CampusData, Quality } from "@/game/contracts";
import { playUi } from "@/game/audio";
import { IGear, ILink, IPlay, IShirt, IShuffle, IUsers, ISnow, ICheck, ICopy } from "./icons";
import { Btn, Sheet, cx } from "./kit";
import { cleanNameLocal, cleanRoom, copyText, inviteLink, newRoomCode, randomName, type Prefs } from "./prefs";
import { SettingsBody, type SettingsPatch } from "./pause";
import { fmtCoord, loadCampus, paintCampus, toLatLon } from "./map-draw";
import { AvatarPreview } from "./wardrobe";

export function Title({
  prefs,
  look,
  auto,
  room,
  online,
  onName,
  onPlay,
  onAvatar,
  onRoom,
  onSettings,
}: {
  prefs: Prefs;
  look: AvatarLook;
  auto: Quality;
  room: string | null;
  online: number | null;
  onName: (n: string) => void;
  onPlay: () => void;
  onAvatar: () => void;
  onRoom: (code: string | null) => void;
  onSettings: (p: SettingsPatch) => void;
}) {
  const [sheet, setSheet] = useState<"friends" | "settings" | null>(null);
  const [name, setName] = useState(prefs.name);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (sheet) {
        if (e.key === "Escape") setSheet(null);
        return;
      }
      if (e.key === "Enter" && document.activeElement?.tagName !== "BUTTON") {
        e.preventDefault();
        onPlay();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [sheet, onPlay]);

  return (
    <div className="absolute inset-0 z-10 overflow-hidden">
      {/* Legibility gradients over the live backdrop */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(9_20_58/.92)_0%,rgb(9_20_58/.72)_34%,rgb(9_20_58/.12)_62%,rgb(9_20_58/0)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%] bg-[linear-gradient(0deg,rgb(9_20_58/.75),transparent)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[18%] bg-[linear-gradient(180deg,rgb(9_20_58/.5),transparent)]" />

      {/* Top bar */}
      <div className="absolute top-0 right-0 left-0 flex items-center justify-between px-[2.4rem] pt-[1.6rem] [@media(max-height:520px)]:pt-[.9rem]">
        <div className="flex items-center gap-[.7rem]">
          <span className="grid h-[2.3rem] w-[2.3rem] place-items-center rounded-[.6rem] bg-white font-display text-[1.25rem] leading-none font-black text-cwru shadow-lg">C</span>
          <span className="font-display text-[1.15rem] font-bold tracking-[.01em] text-white/90 [@media(max-height:520px)]:hidden">University Circle · Cleveland</span>
        </div>
        <div className="flex items-center gap-[.6rem]">
          <div className="flex h-[2.5rem] items-center gap-[.5rem] rounded-full border border-line bg-glass px-[1rem] text-[.9rem] font-bold backdrop-blur-md">
            <span className="h-[.55rem] w-[.55rem] rounded-full bg-green" style={{ animation: "cwru-pulse 1.8s infinite" }} />
            {online != null ? (
              <>
                <span className="tabular-nums">{online}</span> online
              </>
            ) : (
              "Live multiplayer"
            )}
          </div>
          <button
            type="button"
            aria-label="Settings"
            onClick={() => {
              playUi("open");
              setSheet("settings");
            }}
            className="grid h-[2.5rem] w-[2.5rem] cursor-pointer place-items-center rounded-full border border-line bg-glass text-[1.15rem] backdrop-blur-md transition hover:bg-cwru"
          >
            <IGear />
          </button>
        </div>
      </div>

      {/* Hero */}
      <div className="absolute top-1/2 left-[2.4rem] w-[min(44rem,58vw)] -translate-y-[54%] [@media(max-height:520px)]:top-[3.6rem] [@media(max-height:520px)]:translate-y-0">
        <div className="cwru-rise flex items-center gap-[.6rem] text-[.85rem] font-bold tracking-[.22em] text-sky uppercase [@media(max-height:520px)]:hidden" style={{ animationDelay: ".05s" }}>
          <ISnow /> Case Western Reserve · Winter
        </div>
        <h1 className="cwru-rise mt-[.6rem] font-display text-[6.6rem] leading-[.86] [@media(max-height:520px)]:mt-0 [@media(max-height:520px)]:text-[3.6rem] max-sm:text-[3.6rem] font-black tracking-[-.035em] drop-shadow-[0_.3rem_1.6rem_rgb(9_20_58/.5)]" style={{ animationDelay: ".1s" }}>
          CWRU
          <br />
          Simulator<span className="text-force">.</span>
        </h1>
        <p className="cwru-rise mt-[1.1rem] max-w-[30rem] text-[1.3rem] leading-snug font-semibold text-white/85 [@media(max-height:520px)]:mt-[.5rem] [@media(max-height:520px)]:text-[.95rem]" style={{ animationDelay: ".18s" }}>
          Walk the Case Quad like a true Spartan. Snowball fights, squirrels, and friends across real campus.
        </p>

        {room && (
          <div className="cwru-rise mt-[1.1rem] inline-flex items-center gap-[.5rem] rounded-full bg-force/90 px-[.9rem] py-[.35rem] text-[.85rem] font-bold" style={{ animationDelay: ".22s" }}>
            <IUsers /> Joining private room <span className="tracking-[.12em]">{room}</span>
            <button type="button" onClick={() => onRoom(null)} className="ml-[.3rem] cursor-pointer text-white/70 underline hover:text-white">
              leave
            </button>
          </div>
        )}

        <div className="cwru-rise mt-[1.6rem] [@media(max-height:520px)]:mt-[.8rem] flex max-w-[27.5rem] items-center gap-[.5rem] rounded-[1rem] border border-white/18 bg-navy/55 p-[.35rem] pl-[1rem] backdrop-blur-md focus-within:border-sky" style={{ animationDelay: ".26s" }}>
          <span className="text-[.72rem] font-bold tracking-[.16em] text-sky/80 uppercase">Name</span>
          <input
            ref={nameRef}
            value={name}
            maxLength={18}
            placeholder="Your name"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              const n = cleanNameLocal(name) || randomName();
              setName(n);
              onName(n);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const n = cleanNameLocal(name) || randomName();
                setName(n);
                onName(n);
                onPlay();
                e.stopPropagation();
              }
            }}
            className="h-[2.6rem] min-w-0 flex-1 bg-transparent font-display text-[1.3rem] font-bold text-white outline-none placeholder:text-white/35"
          />
          <button
            type="button"
            aria-label="Random name"
            title="Random name"
            onClick={() => {
              playUi("click");
              const n = randomName();
              setName(n);
              onName(n);
            }}
            className="grid h-[2.6rem] w-[2.6rem] cursor-pointer place-items-center rounded-[.7rem] bg-white/10 text-[1.1rem] hover:bg-white/20"
          >
            <IShuffle />
          </button>
        </div>

        <div className="cwru-rise mt-[1rem] flex flex-wrap items-center gap-[.7rem]" style={{ animationDelay: ".32s" }}>
          <Btn variant="primary" size="lg" className="min-w-[13rem]" onClick={onPlay}>
            <IPlay /> Play now
          </Btn>
          <Btn variant="light" size="lg" onClick={onAvatar}>
            <IShirt /> Choose avatar
          </Btn>
          <Btn
            size="lg"
            onClick={() => {
              playUi("open");
              setSheet("friends");
            }}
          >
            <IUsers /> Play with friends
          </Btn>
        </div>
        <div className="cwru-rise mt-[1.2rem] [@media(max-height:520px)]:hidden flex flex-wrap gap-x-[1.2rem] gap-y-[.3rem] text-[.85rem] font-semibold text-white/60" style={{ animationDelay: ".38s" }}>
          <span>● Real campus map</span>
          <span>● Proximity voice chat</span>
          <span>● Free in your browser</span>
        </div>
      </div>

      {/* You */}
      <div className="cwru-rise pointer-events-auto absolute right-[19rem] bottom-[3.2rem] hidden h-[58%] w-[22rem] lg:block" style={{ animationDelay: ".3s" }}>
        <AvatarPreview look={look} className="h-full w-full" />
        <button
          type="button"
          onClick={onAvatar}
          className="absolute bottom-[.2rem] left-1/2 -translate-x-1/2 cursor-pointer rounded-full bg-navy/80 px-[1rem] py-[.35rem] text-[.85rem] font-bold whitespace-nowrap backdrop-blur-md hover:bg-cwru"
        >
          {cleanNameLocal(name) || "You"} <span className="text-sky">· Edit look</span>
        </button>
      </div>

      {/* Live location card */}
      <LocationCard />

      <div className="absolute bottom-[1.4rem] left-[2.4rem] max-w-[60vw] text-[.75rem] font-medium text-white/50">
        Unofficial fan project. Not affiliated with Case Western Reserve University. Map data © OpenStreetMap contributors.
      </div>

      {sheet === "settings" && (
        <Sheet title="Settings" onClose={() => setSheet(null)}>
          <SettingsBody prefs={prefs} auto={auto} onChange={onSettings} />
        </Sheet>
      )}
      {sheet === "friends" && (
        <FriendsSheet
          room={room}
          onClose={() => setSheet(null)}
          onGo={(code) => {
            onRoom(code);
            setSheet(null);
            onPlay();
          }}
        />
      )}
    </div>
  );
}

function FriendsSheet({ room, onClose, onGo }: { room: string | null; onClose: () => void; onGo: (code: string) => void }) {
  const [code] = useState(() => room ?? newRoomCode());
  const [join, setJoin] = useState("");
  const [copied, setCopied] = useState(false);
  const link = typeof window !== "undefined" ? inviteLink(code) : "";
  return (
    <Sheet title="Play with friends" onClose={onClose}>
      <div className="flex flex-col gap-[1.2rem] p-[1.4rem]">
        <div className="rounded-[1rem] border border-line bg-white/6 p-[1rem]">
          <div className="text-[.72rem] font-bold tracking-[.16em] text-sky/80 uppercase">Your private room</div>
          <div className="mt-[.2rem] flex items-center justify-between gap-[1rem]">
            <span className="font-display text-[2.4rem] leading-none font-black tracking-[.14em]">{code}</span>
            <Btn
              onClick={async () => {
                setCopied(await copyText(link));
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? <ICheck /> : <ICopy />} {copied ? "Copied" : "Copy invite link"}
            </Btn>
          </div>
          <p className="mt-[.6rem] text-[.82rem] text-white/60">Friends who open the link join you. Only people with the code can enter.</p>
          <Btn variant="primary" size="lg" className="mt-[.9rem] w-full" onClick={() => onGo(code)}>
            <IPlay /> Start private room
          </Btn>
        </div>
        <div className="flex items-center gap-[.8rem] text-[.75rem] font-bold tracking-[.16em] text-white/40 uppercase">
          <span className="h-px flex-1 bg-white/15" /> or join a friend <span className="h-px flex-1 bg-white/15" />
        </div>
        <form
          className="flex gap-[.5rem]"
          onSubmit={(e) => {
            e.preventDefault();
            const c = cleanRoom(join);
            if (c.length >= 4) onGo(c);
          }}
        >
          <input
            value={join}
            onChange={(e) => setJoin(cleanRoom(e.target.value))}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder="ROOM CODE"
            className="h-[3rem] min-w-0 flex-1 rounded-[.8rem] border border-white/15 bg-white/8 px-[1rem] font-display text-[1.4rem] font-black tracking-[.16em] uppercase outline-none placeholder:text-white/25 focus:border-sky"
          />
          <Btn type="submit" variant="light" size="lg" disabled={cleanRoom(join).length < 4}>
            <ILink /> Join
          </Btn>
        </form>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------------------------
// Live location card: a tiny map that glides between campus landmarks, with name and coordinates.

const TOUR = ["case-quad", "ksl", "wade-lagoon", "severance", "tink", "pbl", "veale", "amasa"];

function LocationCard() {
  const cv = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<CampusData | null>(null);
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    let live = true;
    void loadCampus().then((d) => live && setData(d));
    const t = setInterval(() => setIdx((i) => i + 1), 6000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  const zones = data ? TOUR.map((id) => data.zones.find((z) => z.id === id)).filter((z): z is NonNullable<typeof z> => !!z) : [];
  const zone = zones.length ? zones[idx % zones.length] : null;

  useEffect(() => {
    const c = cv.current;
    if (!c || !data) return;
    const g = c.getContext("2d")!;
    let raf = 0;
    const pos = { x: zone?.x ?? 0, z: zone?.z ?? 0 };
    const t0 = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth,
        h = c.clientHeight;
      if (c.width !== Math.round(w * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      if (zone) {
        pos.x += (zone.x - pos.x) * 0.04;
        pos.z += (zone.z - pos.z) * 0.04;
      }
      const s = 0.85 * dpr;
      g.setTransform(1, 0, 0, 1, 0, 0);
      paintCampus(g, data, { scale: s, ox: pos.x - c.width / 2 / s, oz: pos.z - c.height / 2 / s }, c.width, c.height);
      const t = (performance.now() - t0) / 1000;
      const cx = c.width / 2,
        cy = c.height / 2;
      const p = (t % 1.6) / 1.6;
      g.strokeStyle = `rgba(35,89,239,${1 - p})`;
      g.lineWidth = 2 * dpr;
      g.beginPath();
      g.arc(cx, cy, (6 + p * 22) * dpr, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "#2359ef";
      g.strokeStyle = "#fff";
      g.lineWidth = 2.5 * dpr;
      g.beginPath();
      g.arc(cx, cy, 6 * dpr, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [data, zone]);

  const ll = data && zone ? toLatLon(data, zone.x, zone.z) : { lat: 41.5045, lon: -81.6084 };
  return (
    <div className="cwru-rise absolute right-[2.4rem] bottom-[2.4rem] w-[15.5rem] overflow-hidden rounded-[1.1rem] border border-line bg-navy/75 shadow-[0_1rem_2.5rem_rgb(0_0_0/.4)] backdrop-blur-md" style={{ animationDelay: ".4s" }}>
      <div className="relative h-[9.5rem]">
        <canvas ref={cv} className="h-full w-full" />
        <span className="absolute top-[.6rem] left-[.6rem] flex items-center gap-[.35rem] rounded-full bg-navy/80 px-[.55rem] py-[.15rem] text-[.65rem] font-bold tracking-[.14em] uppercase">
          <span className="h-[.4rem] w-[.4rem] rounded-full bg-copper" style={{ animation: "cwru-pulse 1.4s infinite" }} /> Live
        </span>
      </div>
      <div className="px-[.9rem] py-[.7rem]">
        <div key={zone?.id} className={cx("cwru-fade truncate font-display text-[1.15rem] leading-tight font-bold")}>
          {zone?.name ?? "Case Quad"}
        </div>
        <div className="mt-[.1rem] text-[.75rem] font-semibold text-white/55 tabular-nums">{fmtCoord(ll.lat, ll.lon)}</div>
      </div>
    </div>
  );
}
