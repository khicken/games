"use client";

// "Sign in with your Case account" (client side). CWRU student accounts are Google Workspace accounts on case.edu, so
// we use Google Identity Services: Google's button returns an ID token, which goes straight to our route handler
// (/cwru/api/auth/google) to be verified; the server answers with an httpOnly session cookie. Nothing is kept in
// localStorage. With no NEXT_PUBLIC_GOOGLE_CLIENT_ID, AUTH_ON is false and all of this stays hidden.

import { useEffect, useRef, useState } from "react";
import { Btn, Sheet, click, cx } from "./kit";

export const GOOGLE_CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();
export const AUTH_ON = GOOGLE_CLIENT_ID.length > 0;
const API = "/cwru/api/auth"; // next.config basePath (fetch does not add it)

export interface CaseUser {
  name: string;
  caseId: string; // e.g. "abc123"
  picture: string | null;
}

const post = (path: string, body: unknown) =>
  fetch(`${API}/${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CWRU-Auth": "1" },
    body: JSON.stringify(body),
  });

export async function fetchMe(): Promise<CaseUser | null> {
  if (!AUTH_ON) return null;
  try {
    const r = await fetch(`${API}/me`, { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) return null;
    const j = (await r.json()) as { user?: CaseUser | null };
    return j.user ?? null;
  } catch {
    return null;
  }
}

export async function exchangeCredential(credential: string): Promise<CaseUser> {
  let r: Response;
  try {
    r = await post("google", { credential });
  } catch {
    throw new Error("Could not reach the server. Check your connection.");
  }
  const j = (await r.json().catch(() => ({}))) as { user?: CaseUser; error?: string };
  if (!r.ok || !j.user) throw new Error(j.error || "Sign-in failed. Try again.");
  return j.user;
}

export async function signOutServer(): Promise<void> {
  try {
    await post("signout", {});
  } catch {}
  try {
    window.google?.accounts.id.disableAutoSelect();
  } catch {}
}

/** The Google display name as an in-game name (the wardrobe caps names at 18 characters). */
export function gameNameFor(u: CaseUser): string {
  const full = u.name.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  if (full && full.length <= 18) return full;
  const parts = full.split(" ");
  const short = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : full;
  return (short || u.caseId).slice(0, 18);
}

// ---------------------------------------------------------------------------------------------
// Google Identity Services loader. One script, initialized once; the callback goes to whoever rendered last.

type GisCredential = { credential?: string };
type Gis = {
  accounts: {
    id: {
      initialize(o: Record<string, unknown>): void;
      renderButton(el: HTMLElement, o: Record<string, unknown>): void;
      disableAutoSelect(): void;
    };
  };
};
declare global {
  interface Window {
    google?: Gis;
  }
}

let gisLoad: Promise<Gis> | null = null;
let gisInit = false;
let onCredential: ((c: string) => void) | null = null;

function loadGis(): Promise<Gis> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  gisLoad ??= new Promise<Gis>((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => (window.google?.accounts?.id ? res(window.google) : rej(new Error("gis")));
    s.onerror = () => rej(new Error("gis"));
    document.head.appendChild(s);
    setTimeout(() => rej(new Error("gis timeout")), 15000);
  }).catch((e) => {
    gisLoad = null;
    throw e;
  });
  return gisLoad;
}

/** Google's own "Sign in with Google" button, limited to case.edu accounts (hd). */
function GoogleButton({ onToken, onError }: { onToken: (c: string) => void; onError: (msg: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const tokenRef = useRef(onToken);
  tokenRef.current = onToken;
  useEffect(() => {
    let alive = true;
    onCredential = (c) => tokenRef.current(c);
    loadGis()
      .then((g) => {
        if (!alive || !el.current) return;
        if (!gisInit) {
          gisInit = true;
          g.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            hd: "case.edu", // only offers case.edu accounts (the server checks again)
            ux_mode: "popup",
            context: "signin",
            auto_select: false,
            itp_support: true,
            callback: (r: GisCredential) => (r.credential ? onCredential?.(r.credential) : undefined),
          });
        }
        el.current.innerHTML = "";
        g.accounts.id.renderButton(el.current, { type: "standard", theme: "filled_black", size: "large", shape: "pill", text: "signin_with", logo_alignment: "left", width: 260 });
        setState("ready");
      })
      .catch(() => {
        if (!alive) return;
        setState("failed");
        onError("Could not load Google sign-in. Check your connection or ad blocker and try again.");
      });
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex min-h-[2.75rem] items-center justify-center">
      <div ref={el} data-gis-button className={cx(state !== "ready" && "hidden")} />
      {state === "loading" && <span className="lbl text-[.56rem] text-white/45">Loading Google sign-in…</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// UI pieces

/** Small verified "Case" pill next to a name. */
export function CaseBadge({ className }: { className?: string }) {
  return (
    <span
      title="Signed in with a Case account"
      className={cx("inline-flex shrink-0 items-center gap-[.25em] rounded-full border border-sky/60 bg-cwru/55 py-[.08em] pr-[.5em] pl-[.32em] align-middle text-[.5rem] leading-[1.35] font-bold tracking-[.16em] text-[#e6f3fa] uppercase", className)}
    >
      <svg viewBox="0 0 12 12" className="h-[1.15em] w-[1.15em] rounded-full bg-sky" aria-hidden>
        <path d="M2.5 6.2l2.2 2.2 4.8-4.8" fill="none" stroke="#09143a" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Case
    </span>
  );
}

/** The sign-in sheet: what a CaseCard gets you, then Google's button. */
export function CaseSignIn({ reason, onClose, onSignedIn }: { reason?: string | null; onClose: () => void; onSignedIn: (u: CaseUser) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const token = async (c: string) => {
    setBusy(true);
    setErr(null);
    try {
      onSignedIn(await exchangeCredential(c));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Sign-in failed. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title="Sign in with Case" onClose={onClose}>
      <div data-case-signin className="flex flex-col gap-[1.1rem] px-[1.5rem] pt-[.6rem] pb-[1.6rem]">
        {reason && (
          <div className="flex items-center gap-[.6rem] rounded-[.9rem] border border-white/12 bg-white/[.04] px-[1rem] py-[.7rem]">
            <LockIcon />
            <span className="text-[.86rem] leading-snug font-light text-white/85">{reason}</span>
          </div>
        )}
        <p className="font-display text-[1.35rem] leading-snug font-normal text-white">Tap your CaseCard</p>
        <ul className="-mt-[.4rem] flex flex-col gap-[.45rem] text-[.86rem] leading-relaxed font-light text-white/72">
          <li className="flex gap-[.6rem]">
            <span className="mt-[.55rem] h-[.3rem] w-[.3rem] shrink-0 rotate-45 bg-sky" />
            Get into every building, residence halls and labs included. Guests can visit the public ones.
          </li>
          <li className="flex gap-[.6rem]">
            <span className="mt-[.55rem] h-[.3rem] w-[.3rem] shrink-0 rotate-45 bg-sky" />
            A verified <CaseBadge className="mx-[.15em]" /> badge by your name.
          </li>
        </ul>
        <GoogleButton onToken={token} onError={setErr} />
        {busy && <p className="lbl text-center text-[.56rem] text-sky/85">Checking your CaseCard…</p>}
        {err && <p className="lbl text-center text-[.56rem] leading-[1.7] text-orange">{err}</p>}
        <p className="text-center text-[.7rem] leading-relaxed font-light text-white/42">
          Use your @case.edu Google account. Only your name and Case ID are kept, in a cookie on this device. Other players see your name and the badge, never your email.
        </p>
      </div>
    </Sheet>
  );
}

/** "Sign in with Case" link, or the signed-in name with a sign-out link. For the title screen and pause menu. */
export function CaseAccount({ user, onSignIn, onSignOut, className }: { user: CaseUser | null; onSignIn: () => void; onSignOut: () => void; className?: string }) {
  if (!AUTH_ON) return null;
  if (!user)
    return (
      <button
        type="button"
        data-case-account="out"
        onClick={() => (click(), onSignIn())}
        className={cx("lbl group inline-flex cursor-pointer items-center gap-[.55rem] rounded-full border border-white/16 bg-white/[.04] px-[1rem] py-[.5rem] text-[.56rem] text-white/75 backdrop-blur-md transition hover:border-white/32 hover:bg-white/10 hover:text-white", className)}
      >
        <CardIcon />
        Sign in with Case
      </button>
    );
  return (
    <div data-case-account="in" className={cx("lbl inline-flex items-center gap-[.6rem] text-[.56rem] text-white/60", className)}>
      {user.picture ? <img src={user.picture} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} className="h-[1.4rem] w-[1.4rem] rounded-full border border-white/25" /> : <CardIcon />}
      <span className="text-white/85">{user.caseId}</span>
      <CaseBadge />
      <span className="text-white/25">·</span>
      <button type="button" onClick={() => (click(), onSignOut())} className="cursor-pointer text-white/50 transition hover:text-white">
        Sign out
      </button>
    </div>
  );
}

/** In game: a guest tried a CaseCard door. */
export function LockedCard({ building, onSignIn, onClose }: { building: string; onSignIn: () => void; onClose: () => void }) {
  return (
    <div data-locked className="glass cwru-pop pointer-events-auto flex max-w-[min(30rem,92vw)] items-center gap-[1rem] rounded-[1.1rem] px-[1.2rem] py-[.9rem]">
      <LockIcon />
      <div className="min-w-0 flex-1">
        <div className="lbl truncate text-[.56rem] text-sky/85">{building}</div>
        <div className="mt-[.25rem] text-[.88rem] leading-snug font-light text-white/90">CaseCard required. Sign in with your Case account.</div>
      </div>
      <div className="flex shrink-0 items-center gap-[.3rem]">
        <Btn size="sm" variant="primary" onClick={onSignIn}>
          Sign in
        </Btn>
        <Btn size="sm" variant="text" onClick={onClose}>
          Not now
        </Btn>
      </div>
    </div>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[1.3rem] w-[1.3rem] shrink-0 text-sky" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" strokeLinecap="round" />
      <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function CardIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[1.1rem] w-[1.1rem] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="M3 9.5h18" />
      <path d="M6.5 14.5h4" strokeLinecap="round" />
    </svg>
  );
}
