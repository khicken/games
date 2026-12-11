"use client";

// Activities overlay: bike, Spartan Dash, tag and nearby chat. Driven only by hud.act (HudState) and
// game.act(...). Self-contained styling (frosted glass, thin letter-spaced labels, CWRU navy
// #003071 and force blue #2359EF) so it sits on top of whatever the rest of the HUD looks like.

import type { CSSProperties, ReactNode } from "react";
import type { ActivityHud, DashMode, Game, HudState } from "@/game/contracts";
import { playUi } from "@/game/audio";

const NAVY = "#003071";
const FORCE = "#2359EF";

const glass: CSSProperties = {
  background: "#fff",
  boxShadow: "0 .5rem 1.6rem rgb(9 20 58 / .28)",
  color: "#0a2a63",
};
const lbl: CSSProperties = { fontWeight: 600, fontSize: ".82rem" };

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r < 10 ? "0" : ""}${r.toFixed(1)}`;
}
function fmtM(d: number) {
  return d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`;
}

function Cap({ k }: { k: string }) {
  return (
    <span
      style={{ ...lbl, fontSize: ".87rem", border: "1px solid rgb(10 42 99 / .45)", borderRadius: ".2rem", padding: ".12rem .38rem", minWidth: "1.3rem", textAlign: "center", lineHeight: 1.2 }}
    >
      {k}
    </span>
  );
}

function Ring({ v, size = 18 }: { v: number; size?: number }) {
  const r = size / 2 - 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(10 42 99 / .2)" strokeWidth={2} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#fff" strokeWidth={2} strokeDasharray={c} strokeDashoffset={c * (1 - v)} />
    </svg>
  );
}

function Btn({ children, onClick, primary }: { children: ReactNode; onClick: () => void; primary?: boolean }) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        playUi("click");
        onClick();
      }}
      style={{
        ...lbl,
        cursor: "pointer",
        whiteSpace: "nowrap",
        color: primary ? "#fff" : "#0a2a63",
        borderRadius: "0 .8rem 0 0",
        padding: ".55rem 1.05rem",
        background: primary ? FORCE : "rgb(10 42 99 / .1)",
        border: primary ? `1px solid ${FORCE}` : "1px solid rgb(10 42 99 / .28)",
      }}
    >
      {children}
    </button>
  );
}

function Arrow({ bearing }: { bearing: number }) {
  // bearing: radians relative to the camera, CCW positive (0 = straight ahead)
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" style={{ transform: `rotate(${-bearing}rad)` }}>
      <path d="M11 2 L18 18 L11 14 L4 18 Z" fill="currentColor" />
    </svg>
  );
}

const MODE_NAME: Record<DashMode, string> = { foot: "on foot", skate: "skateboard", scooter: "scooter", bike: "bike" };
const MODE_TAG: Record<DashMode, string> = { foot: "", skate: " · Skateboard", scooter: " · Scooter", bike: " · Bike" };

function DashCard({ d, game, touch }: { d: NonNullable<ActivityHud["dash"]>; game: Game; touch: boolean }) {
  if (d.phase === "start") {
    return (
      <div style={{ ...glass, borderRadius: "0 1.6rem 0 0", padding: ".9rem 1.1rem", width: "17rem" }}>
        <div style={{ ...lbl, color: "#2359ef" }}>Spartan Dash</div>
        <div style={{ fontSize: ".86rem", fontWeight: 400, marginTop: ".35rem", lineHeight: 1.35 }}>Six checkpoints from the Quad to PBL. On foot, skateboard, scooter or bike.</div>
        <div style={{ display: "flex", gap: "1rem", marginTop: ".55rem", ...lbl, fontSize: ".76rem", color: "rgb(10 42 99 / .75)" }}>
          <span>Best {MODE_NAME[d.mode ?? (d.bike ? "bike" : "foot")]} · {d.best != null ? fmt(d.best) : "—"}</span>
          {d.dist != null && d.dist > 2.5 && <span>Pad {fmtM(d.dist)}</span>}
        </div>
        <div style={{ marginTop: ".7rem" }}>
          <Btn primary onClick={() => game.act?.({ t: "dashStart" })}>
            {touch ? "Start" : "Start run"}
          </Btn>
        </div>
      </div>
    );
  }
  const left = d.checks.length - d.next;
  return (
    <div style={{ ...glass, borderRadius: "0 1.6rem 0 0", padding: ".8rem 1.1rem", width: "17rem" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <span style={{ ...lbl, color: "#2359ef" }}>Spartan Dash{MODE_TAG[d.mode ?? (d.bike ? "bike" : "foot")]}</span>
        <span style={{ ...lbl, fontSize: ".74rem", color: "rgb(10 42 99 / .75)" }}>Best {d.best != null ? fmt(d.best) : "—"}</span>
      </div>
      <div data-dash-time style={{ fontSize: "2rem", fontWeight: 600, fontVariantNumeric: "tabular-nums", lineHeight: 1.1, marginTop: ".2rem" }}>
        {fmt(d.phase === "count" ? 0 : d.t)}
      </div>
      {d.phase !== "done" && d.dist != null && (
        <div style={{ display: "flex", alignItems: "center", gap: ".5rem", marginTop: ".3rem" }}>
          {d.bearing != null && <Arrow bearing={d.bearing} />}
          <span style={{ fontSize: ".85rem", fontWeight: 400 }}>{d.checks[d.next]?.name}</span>
          <span style={{ ...lbl, fontSize: ".76rem", marginLeft: "auto", color: "rgb(10 42 99 / .75)" }}>{fmtM(d.dist)}</span>
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: ".18rem", marginTop: ".55rem" }}>
        {d.checks.map((c, i) => (
          <div key={c.name} style={{ display: "flex", alignItems: "center", gap: ".5rem", fontSize: ".88rem", opacity: c.done ? 0.65 : i === d.next ? 1 : 0.45 }}>
            <span style={{ width: ".55rem", height: ".55rem", borderRadius: "50%", background: c.done ? FORCE : i === d.next ? "#ff9239" : "transparent", border: "1px solid rgb(10 42 99 / .75)" }} />
            <span style={{ fontWeight: i === d.next ? 500 : 300 }}>{c.name}</span>
            <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums", fontWeight: 400 }}>{c.split != null ? fmt(c.split) : ""}</span>
          </div>
        ))}
      </div>
      {d.phase === "done" && d.result && (
        <div style={{ marginTop: ".6rem", ...lbl, color: d.result.best ? "#c2361b" : "#2359ef" }}>
          {d.result.best ? (d.result.prev != null ? `New best · ${fmt(d.result.prev - d.result.t)} faster` : "First finish · new best") : `Finished · best ${d.result.prev != null ? fmt(d.result.prev) : "—"}`}
        </div>
      )}
      {d.phase !== "done" && (
        <div style={{ display: "flex", alignItems: "center", gap: ".5rem", marginTop: ".6rem", ...lbl, fontSize: ".74rem", color: "rgb(10 42 99 / .75)" }}>
          {d.giveUp > 0 ? <Ring v={d.giveUp} size={14} /> : null}
          <span>{left} to go</span>
          <span style={{ marginLeft: "auto" }}>{touch ? "Hold to give up" : "Hold H to give up"}</span>
        </div>
      )}
    </div>
  );
}

function TagCard({ t, game, device }: { t: NonNullable<ActivityHud["tag"]>; game: Game; device: HudState["device"] }) {
  const key = device === "gamepad" ? "D-pad ←" : "T";
  const no = device === "gamepad" ? "D-pad ↓" : "N";
  if (t.phase === "invite-in") {
    return (
      <div data-tag-invite style={{ ...glass, borderRadius: "0 1.6rem 0 0", padding: ".9rem 1.1rem", width: "17rem" }}>
        <div style={{ ...lbl, color: "#c2361b" }}>Tag challenge</div>
        <div style={{ fontSize: ".95rem", fontWeight: 400, marginTop: ".3rem" }}>{t.other} wants to play tag</div>
        <div style={{ fontSize: ".88rem", fontWeight: 400, color: "rgb(10 42 99 / .75)", marginTop: ".15rem" }}>60 seconds. Don't be it when time runs out.</div>
        <div style={{ display: "flex", gap: ".5rem", marginTop: ".7rem", alignItems: "center" }}>
          <Btn primary onClick={() => game.act?.({ t: "tagAccept" })}>
            Accept{device !== "touch" ? ` · ${key}` : ""}
          </Btn>
          <Btn onClick={() => game.act?.({ t: "tagDecline" })}>Not now{device !== "touch" ? ` · ${no}` : ""}</Btn>
          <span style={{ ...lbl, fontSize: ".74rem", marginLeft: "auto", color: "rgb(10 42 99 / .65)" }}>{Math.ceil(t.left)}s</span>
        </div>
      </div>
    );
  }
  if (t.phase === "invite-out") {
    return (
      <div style={{ ...glass, borderRadius: "999px", padding: ".55rem 1.1rem", ...lbl }}>
        Waiting for {t.other} · {Math.ceil(t.left)}s
      </div>
    );
  }
  if (t.phase === "over") {
    return (
      <div data-tag-result style={{ ...glass, borderRadius: "0 1.6rem 0 0", padding: ".8rem 1.1rem", width: "17rem" }}>
        <div style={{ ...lbl, color: t.won ? "#377e72" : "#c2361b" }}>{t.won ? "You win" : "Tag over"}</div>
        <div style={{ fontSize: ".95rem", fontWeight: 400, marginTop: ".3rem" }}>{t.result}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: ".35rem", marginTop: ".5rem" }}>
          {t.players.map((p) => (
            <span key={p.name + (p.me ? "*" : "")} style={{ ...lbl, fontSize: ".74rem", padding: ".2rem .5rem", borderRadius: "999px", background: p.it ? "rgba(255,59,59,.5)" : "rgb(10 42 99 / .1)" }}>
              {p.name}
            </span>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div data-tag-play style={{ ...glass, borderRadius: "0 1.6rem 0 0", padding: ".75rem 1.1rem", width: "17rem", border: t.itMe ? "1px solid rgba(255,59,59,.8)" : "1px solid rgb(10 42 99 / .16)" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <span style={{ ...lbl, color: "#c2361b" }}>Tag</span>
        <span style={{ fontSize: "1.2rem", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{Math.ceil(t.left)}s</span>
      </div>
      <div style={{ fontSize: "1.05rem", fontWeight: 500, marginTop: ".15rem", color: t.itMe ? "#c2361b" : "#0a2a63" }}>
        {t.itMe ? (t.frozen > 0 ? `You're it · go in ${Math.ceil(t.frozen)}` : "You're it! Touch someone") : `${t.it} is it · run!`}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: ".35rem", marginTop: ".45rem" }}>
        {t.players.map((p) => (
          <span key={p.name + (p.me ? "*" : "")} style={{ ...lbl, fontSize: ".74rem", padding: ".2rem .5rem", borderRadius: "999px", background: p.it ? "rgba(255,59,59,.55)" : "rgb(10 42 99 / .1)" }}>
            {p.name}
          </span>
        ))}
      </div>
    </div>
  );
}

// Hold E (pad: X) with nothing in front, or tap Ride: which one to call. Steer left / right, let go to call it.
function RidePick({ pick, game, device }: { pick: "bike" | "skate"; game: Game; device: HudState["device"] }) {
  const touch = device === "touch";
  const tile = (id: "bike" | "skate", label: string, k: string) => {
    const on = !touch && pick === id;
    return (
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          game.act?.({ t: id === "bike" ? "bike" : "board" });
        }}
        style={{ ...lbl, fontSize: "1rem", width: "9.4rem", padding: ".8rem .6rem .7rem", display: "flex", flexDirection: "column", alignItems: "center", gap: ".35rem", borderRadius: "0 1.1rem 0 0", background: on ? FORCE : "rgb(10 42 99 / .07)", color: on ? "#fff" : "#0a2a63", transition: "background .12s, color .12s" }}
      >
        <svg width="44" height="26" viewBox="0 0 44 26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {id === "bike" ? (
            <>
              <circle cx="10" cy="17" r="7" />
              <circle cx="34" cy="17" r="7" />
              <path d="M10 17 17 7h13l4 10M17 7l5 10h-12M22 17 30 7M14.5 4.5h5M30 7l-1-4h4" />
            </>
          ) : (
            <>
              <path d="M3 10c4 0 3 5 8 5h22c5 0 4-5 8-5" />
              <circle cx="13" cy="20.5" r="2.6" />
              <circle cx="31" cy="20.5" r="2.6" />
            </>
          )}
        </svg>
        <span style={{ display: "flex", alignItems: "center", gap: ".45rem" }}>
          {!touch && device === "keyboard" && <Cap k={k} />}
          {label}
        </span>
      </button>
    );
  };
  return (
    <div data-ride-pick={pick} style={{ position: "absolute", bottom: touch ? "6.5rem" : "6rem", left: "50%", transform: "translateX(-50%)", pointerEvents: touch ? "auto" : "none" }}>
      <div className="cwru-pop" style={{ ...glass, borderRadius: "0 1.6rem 0 0", padding: ".55rem" }}>
        <div style={{ display: "flex", gap: ".45rem" }}>
          {tile("bike", "Bike", "A")}
          {tile("skate", "Skateboard", "D")}
        </div>
        {!touch && <div style={{ ...lbl, fontSize: ".82rem", textAlign: "center", padding: ".5rem 0 .1rem", color: "rgb(10 42 99 / .7)" }}>Let go to call it</div>}
      </div>
    </div>
  );
}

/** "Bike rack · 16 m · 6 bikes · 2 scooters": what is really there (scooters park beside the bike racks). */
function rideNear(n: { kind: "bike" | "scooter"; dist: number; free: number; other: number }): string {
  const count = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;
  const [b, sc] = n.kind === "bike" ? [n.free, n.other] : [n.other, n.free];
  const parts = [n.kind === "bike" || b > 0 ? "Bike rack" : "Scooter parking", fmtM(n.dist)];
  if (b > 0) parts.push(count(b, "bike"));
  if (sc > 0) parts.push(count(sc, "scooter"));
  return parts.join(" · ");
}

export function Activities({ hud, game }: { hud: HudState; game: Game }) {
  const a = hud.act;
  if (!a) return null;
  const touch = hud.device === "touch";
  const d = a.dash;
  const t = a.tag;
  const hold = (down: boolean) => game.act?.({ t: "giveUp", down });
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 15, fontFamily: "inherit" }} data-activities>
      {/* countdown */}
      {d?.phase === "count" && (
        <div style={{ position: "absolute", left: "50%", top: "38%", transform: "translate(-50%,-50%)", fontSize: "8rem", fontFamily: "var(--f-block)", fontWeight: 800, color: "#fff", textShadow: `0 0 40px ${FORCE}` }}>{d.count}</div>
      )}

      {/* top center: tag, then dash */}
      <div style={{ position: "absolute", top: "4.6rem", left: "50%", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: ".6rem", pointerEvents: "auto", maxWidth: "calc(100vw - 2rem)" }}>
        {a.chatMode === "near" && (
          <div data-near-mode style={{ ...glass, borderRadius: "999px", padding: ".45rem 1rem", ...lbl, background: `linear-gradient(90deg, ${FORCE}, ${NAVY})`, color: "#fff" }}>
            Nearby chat · only players within 25 m hear you
          </div>
        )}
        {t && <TagCard t={t} game={game} device={hud.device} />}
      </div>

      {d && (
        <div style={{ position: "absolute", top: "4.6rem", right: "1rem", pointerEvents: "auto" }} data-dash>
          <DashCard d={d} game={game} touch={touch} />
        </div>
      )}

      {/* riding: speed */}
      {a.bike.riding && (
        <div data-bike-speed style={{ position: "absolute", bottom: "10rem", left: "50%", transform: "translateX(-50%)", ...glass, borderRadius: "999px", padding: ".4rem 1rem", display: "flex", alignItems: "baseline", gap: ".4rem" }}>
          <span style={{ fontSize: "1.25rem", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{Math.round(Math.abs(a.bike.speed) * 2.237)}</span>
          <span style={lbl}>mph</span>
        </div>
      )}

      {/* on foot near a stocked dock / rack: where it is (once there, the E prompt takes over) */}
      {!a.bike.riding && a.bike.near && a.bike.near.dist > 3.5 && (
        <div
          data-ride-near={a.bike.near.kind}
          style={{ position: "absolute", bottom: hud.prompt ? "10rem" : "7.5rem", left: "50%", transform: "translateX(-50%)", ...glass, borderRadius: "999px", padding: ".3rem .9rem .3rem .45rem", display: "flex", alignItems: "center", gap: ".55rem", whiteSpace: "nowrap", borderColor: a.bike.near.kind === "scooter" ? "rgba(28,138,214,.75)" : "rgba(166,210,230,.6)" }}
        >
          <span style={{ display: "grid", placeItems: "center", width: "1.5rem", height: "1.5rem", borderRadius: "999px", background: a.bike.near.kind === "scooter" ? "#1c8ad6" : FORCE, color: "#fff" }}>
            <span style={{ transform: "scale(.7)", display: "grid" }}>
              <Arrow bearing={a.bike.near.bearing} />
            </span>
          </span>
          <span style={{ ...lbl, fontSize: ".79rem" }}>
            {rideNear(a.bike.near)}
          </span>
        </div>
      )}

      {a.ride?.open && <RidePick pick={a.ride.pick} game={game} device={hud.device} />}

      {/* chips (keyboard / gamepad) or buttons (touch) */}
      {!touch ? (
        <div style={{ position: "absolute", right: "1rem", bottom: "11rem", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: ".35rem" }} data-chips>
          {a.chips.map((c) => (
            <div key={c.label} style={{ ...glass, borderRadius: "999px", padding: ".3rem .7rem .3rem .4rem", display: "flex", alignItems: "center", gap: ".5rem" }}>
              {c.act === "hold" && (a.hold ?? 0) > 0 ? <Ring v={a.hold ?? 0} size={16} /> : <Cap k={c.key} />}
              <span style={{ ...lbl, fontSize: ".79rem" }}>{c.label}</span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ position: "absolute", right: "4.6rem", top: "40%", alignItems: "flex-end", display: "flex", flexDirection: "column", gap: ".5rem", pointerEvents: "auto" }}>
          {a.chips.map((c) =>
            c.act === "hold" ? (
              <button
                key={c.label}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  hold(true);
                }}
                onPointerUp={() => hold(false)}
                onPointerCancel={() => hold(false)}
                onPointerLeave={() => hold(false)}
                style={{ ...glass, ...lbl, fontSize: ".74rem", borderRadius: "999px", padding: ".6rem .9rem", display: "flex", alignItems: "center", gap: ".4rem" }}
              >
                <Ring v={a.hold ?? 0} size={14} /> {c.label}
              </button>
            ) : (
              <button
                key={c.label}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (c.act === "ride") game.act?.({ t: "rideMenu" });
                  const b = c.act === "off" ? "interact" : c.act === "bell" ? "bell" : c.act === "tag" ? "tag" : null;
                  if (b) {
                    game.touch.setTouchButton(b, true);
                    setTimeout(() => game.touch.setTouchButton(b, false), 60);
                  }
                }}
                style={{ ...glass, ...lbl, fontSize: ".74rem", borderRadius: "999px", padding: ".6rem .9rem" }}
              >
                {c.act === "ride" ? "Ride" : c.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
