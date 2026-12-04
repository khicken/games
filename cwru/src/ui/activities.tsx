"use client";

// Activities overlay: bike, Spartan Dash, tag and nearby chat. Driven only by hud.act (HudState) and
// game.act(...). Self-contained styling (frosted glass, thin letter-spaced uppercase labels, CWRU navy
// #003071 and force blue #2359EF) so it sits on top of whatever the rest of the HUD looks like.

import type { CSSProperties, ReactNode } from "react";
import type { ActivityHud, DashMode, Game, HudState } from "@/game/contracts";
import { playUi } from "@/game/audio";

const NAVY = "#003071";
const FORCE = "#2359EF";

const glass: CSSProperties = {
  background: "linear-gradient(180deg, rgba(0,48,113,.42), rgba(0,30,72,.34))",
  backdropFilter: "blur(14px) saturate(1.3)",
  WebkitBackdropFilter: "blur(14px) saturate(1.3)",
  border: "1px solid rgba(255,255,255,.16)",
  boxShadow: "0 10px 30px rgba(0,10,30,.28)",
  color: "#fff",
};
const lbl: CSSProperties = { textTransform: "uppercase", letterSpacing: ".2em", fontWeight: 500, fontSize: ".58rem" };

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
      style={{ ...lbl, letterSpacing: ".08em", fontSize: ".6rem", border: "1px solid rgba(255,255,255,.45)", borderRadius: ".35rem", padding: ".12rem .38rem", minWidth: "1.3rem", textAlign: "center", lineHeight: 1.2 }}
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
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth={2} />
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
        color: "#fff",
        borderRadius: "999px",
        padding: ".55rem 1.05rem",
        background: primary ? FORCE : "rgba(255,255,255,.1)",
        border: primary ? `1px solid ${FORCE}` : "1px solid rgba(255,255,255,.28)",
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
      <path d="M11 2 L18 18 L11 14 L4 18 Z" fill="#fff" />
    </svg>
  );
}

const MODE_NAME: Record<DashMode, string> = { foot: "on foot", skate: "skateboard", scooter: "scooter", bike: "bike" };
const MODE_TAG: Record<DashMode, string> = { foot: "", skate: " · Skateboard", scooter: " · Scooter", bike: " · Bike" };

function DashCard({ d, game, touch }: { d: NonNullable<ActivityHud["dash"]>; game: Game; touch: boolean }) {
  if (d.phase === "start") {
    return (
      <div style={{ ...glass, borderRadius: "1.1rem", padding: ".9rem 1.1rem", width: "17rem" }}>
        <div style={{ ...lbl, color: "#a6d2e6" }}>Spartan Dash</div>
        <div style={{ fontSize: ".86rem", fontWeight: 300, marginTop: ".35rem", lineHeight: 1.35 }}>Six checkpoints from the Quad to PBL. On foot, skateboard, scooter or bike.</div>
        <div style={{ display: "flex", gap: "1rem", marginTop: ".55rem", ...lbl, fontSize: ".52rem", color: "rgba(255,255,255,.7)" }}>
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
    <div style={{ ...glass, borderRadius: "1.1rem", padding: ".8rem 1.1rem", width: "17rem" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <span style={{ ...lbl, color: "#a6d2e6" }}>Spartan Dash{MODE_TAG[d.mode ?? (d.bike ? "bike" : "foot")]}</span>
        <span style={{ ...lbl, fontSize: ".5rem", color: "rgba(255,255,255,.6)" }}>Best {d.best != null ? fmt(d.best) : "—"}</span>
      </div>
      <div data-dash-time style={{ fontSize: "2rem", fontWeight: 200, fontVariantNumeric: "tabular-nums", letterSpacing: ".02em", lineHeight: 1.1, marginTop: ".2rem" }}>
        {fmt(d.phase === "count" ? 0 : d.t)}
      </div>
      {d.phase !== "done" && d.dist != null && (
        <div style={{ display: "flex", alignItems: "center", gap: ".5rem", marginTop: ".3rem" }}>
          {d.bearing != null && <Arrow bearing={d.bearing} />}
          <span style={{ fontSize: ".85rem", fontWeight: 400 }}>{d.checks[d.next]?.name}</span>
          <span style={{ ...lbl, fontSize: ".52rem", marginLeft: "auto", color: "rgba(255,255,255,.7)" }}>{fmtM(d.dist)}</span>
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: ".18rem", marginTop: ".55rem" }}>
        {d.checks.map((c, i) => (
          <div key={c.name} style={{ display: "flex", alignItems: "center", gap: ".5rem", fontSize: ".72rem", opacity: c.done ? 0.65 : i === d.next ? 1 : 0.45 }}>
            <span style={{ width: ".55rem", height: ".55rem", borderRadius: "50%", background: c.done ? FORCE : i === d.next ? "#fff" : "transparent", border: "1px solid rgba(255,255,255,.6)" }} />
            <span style={{ fontWeight: i === d.next ? 500 : 300 }}>{c.name}</span>
            <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums", fontWeight: 300 }}>{c.split != null ? fmt(c.split) : ""}</span>
          </div>
        ))}
      </div>
      {d.phase === "done" && d.result && (
        <div style={{ marginTop: ".6rem", ...lbl, color: d.result.best ? "#ffe08a" : "#a6d2e6" }}>
          {d.result.best ? (d.result.prev != null ? `New best · ${fmt(d.result.prev - d.result.t)} faster` : "First finish · new best") : `Finished · best ${d.result.prev != null ? fmt(d.result.prev) : "—"}`}
        </div>
      )}
      {d.phase !== "done" && (
        <div style={{ display: "flex", alignItems: "center", gap: ".5rem", marginTop: ".6rem", ...lbl, fontSize: ".5rem", color: "rgba(255,255,255,.6)" }}>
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
      <div data-tag-invite style={{ ...glass, borderRadius: "1.1rem", padding: ".9rem 1.1rem", width: "17rem" }}>
        <div style={{ ...lbl, color: "#ffadbd" }}>Tag challenge</div>
        <div style={{ fontSize: ".95rem", fontWeight: 400, marginTop: ".3rem" }}>{t.other} wants to play tag</div>
        <div style={{ fontSize: ".72rem", fontWeight: 300, color: "rgba(255,255,255,.7)", marginTop: ".15rem" }}>60 seconds. Don't be it when time runs out.</div>
        <div style={{ display: "flex", gap: ".5rem", marginTop: ".7rem", alignItems: "center" }}>
          <Btn primary onClick={() => game.act?.({ t: "tagAccept" })}>
            Accept{device !== "touch" ? ` · ${key}` : ""}
          </Btn>
          <Btn onClick={() => game.act?.({ t: "tagDecline" })}>Not now{device !== "touch" ? ` · ${no}` : ""}</Btn>
          <span style={{ ...lbl, fontSize: ".5rem", marginLeft: "auto", color: "rgba(255,255,255,.55)" }}>{Math.ceil(t.left)}s</span>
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
      <div data-tag-result style={{ ...glass, borderRadius: "1.1rem", padding: ".8rem 1.1rem", width: "17rem" }}>
        <div style={{ ...lbl, color: t.won ? "#a3d977" : "#ffadbd" }}>{t.won ? "You win" : "Tag over"}</div>
        <div style={{ fontSize: ".95rem", fontWeight: 400, marginTop: ".3rem" }}>{t.result}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: ".35rem", marginTop: ".5rem" }}>
          {t.players.map((p) => (
            <span key={p.name + (p.me ? "*" : "")} style={{ ...lbl, fontSize: ".5rem", padding: ".2rem .5rem", borderRadius: "999px", background: p.it ? "rgba(255,59,59,.5)" : "rgba(255,255,255,.1)" }}>
              {p.name}
            </span>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div data-tag-play style={{ ...glass, borderRadius: "1.1rem", padding: ".75rem 1.1rem", width: "17rem", border: t.itMe ? "1px solid rgba(255,59,59,.8)" : "1px solid rgba(255,255,255,.16)" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <span style={{ ...lbl, color: "#ffadbd" }}>Tag</span>
        <span style={{ fontSize: "1.2rem", fontWeight: 200, fontVariantNumeric: "tabular-nums" }}>{Math.ceil(t.left)}s</span>
      </div>
      <div style={{ fontSize: "1.05rem", fontWeight: 500, marginTop: ".15rem", color: t.itMe ? "#ff6b6b" : "#fff" }}>
        {t.itMe ? (t.frozen > 0 ? `You're it · go in ${Math.ceil(t.frozen)}` : "You're it! Touch someone") : `${t.it} is it · run!`}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: ".35rem", marginTop: ".45rem" }}>
        {t.players.map((p) => (
          <span key={p.name + (p.me ? "*" : "")} style={{ ...lbl, fontSize: ".5rem", padding: ".2rem .5rem", borderRadius: "999px", background: p.it ? "rgba(255,59,59,.55)" : "rgba(255,255,255,.1)" }}>
            {p.name}
          </span>
        ))}
      </div>
    </div>
  );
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
        <div style={{ position: "absolute", left: "50%", top: "38%", transform: "translate(-50%,-50%)", fontSize: "7rem", fontWeight: 200, color: "#fff", textShadow: `0 0 40px ${FORCE}` }}>{d.count}</div>
      )}

      {/* top center: tag, then dash */}
      <div style={{ position: "absolute", top: "4.6rem", left: "50%", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: ".6rem", pointerEvents: "auto", maxWidth: "calc(100vw - 2rem)" }}>
        {a.chatMode === "near" && (
          <div data-near-mode style={{ ...glass, borderRadius: "999px", padding: ".45rem 1rem", ...lbl, background: `linear-gradient(90deg, ${NAVY}cc, ${FORCE}aa)` }}>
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
        <div data-bike-speed style={{ position: "absolute", bottom: "7.5rem", left: "50%", transform: "translateX(-50%)", ...glass, borderRadius: "999px", padding: ".4rem 1rem", display: "flex", alignItems: "baseline", gap: ".4rem" }}>
          <span style={{ fontSize: "1.25rem", fontWeight: 200, fontVariantNumeric: "tabular-nums" }}>{Math.round(Math.abs(a.bike.speed) * 2.237)}</span>
          <span style={lbl}>mph</span>
        </div>
      )}

      {/* on foot near a stocked dock / rack: where it is (once there, the E prompt takes over) */}
      {!a.bike.riding && a.bike.near && a.bike.near.dist > 3.5 && (
        <div
          data-ride-near={a.bike.near.kind}
          style={{ position: "absolute", bottom: "7.5rem", left: "50%", transform: "translateX(-50%)", ...glass, borderRadius: "999px", padding: ".3rem .9rem .3rem .45rem", display: "flex", alignItems: "center", gap: ".55rem", whiteSpace: "nowrap", borderColor: a.bike.near.kind === "scooter" ? "rgba(98,216,46,.75)" : "rgba(166,210,230,.6)" }}
        >
          <span style={{ display: "grid", placeItems: "center", width: "1.5rem", height: "1.5rem", borderRadius: "999px", background: a.bike.near.kind === "scooter" ? "#62d82e" : FORCE }}>
            <span style={{ transform: "scale(.7)", display: "grid" }}>
              <Arrow bearing={a.bike.near.bearing} />
            </span>
          </span>
          <span style={{ ...lbl, fontSize: ".54rem" }}>
            {a.bike.near.kind === "scooter" ? "Scooter dock" : "Bike rack"} · {fmtM(a.bike.near.dist)} · {a.bike.near.free} ready
          </span>
        </div>
      )}

      {/* chips (keyboard / gamepad) or buttons (touch) */}
      {!touch ? (
        <div style={{ position: "absolute", right: "1rem", bottom: "11rem", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: ".35rem" }} data-chips>
          {a.chips.map((c) => (
            <div key={c.label} style={{ ...glass, background: "rgba(0,30,72,.3)", borderRadius: "999px", padding: ".3rem .7rem .3rem .4rem", display: "flex", alignItems: "center", gap: ".5rem" }}>
              {c.key.startsWith("Hold") && (a.hold ?? 0) > 0 ? <Ring v={a.hold ?? 0} size={16} /> : <Cap k={c.key} />}
              <span style={{ ...lbl, fontSize: ".54rem" }}>{c.label}</span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ position: "absolute", right: "1rem", top: "42%", display: "flex", flexDirection: "column", gap: ".5rem", pointerEvents: "auto" }}>
          {a.chips.map((c) =>
            c.key.startsWith("Hold") ? (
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
                style={{ ...glass, ...lbl, fontSize: ".5rem", borderRadius: "999px", padding: ".6rem .9rem", display: "flex", alignItems: "center", gap: ".4rem" }}
              >
                <Ring v={a.hold ?? 0} size={14} /> {c.label}
              </button>
            ) : (
              <button
                key={c.label}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const b = c.key === "Bike" ? "bike" : c.key === "Board" ? "board" : c.key === "Bell" ? "bell" : c.key === "Tag" ? "tag" : null;
                  if (b) {
                    game.touch.setTouchButton(b, true);
                    setTimeout(() => game.touch.setTouchButton(b, false), 60);
                  }
                }}
                style={{ ...glass, ...lbl, fontSize: ".5rem", borderRadius: "999px", padding: ".6rem .9rem" }}
              >
                {c.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
