// "Sign in with your Case account": server side. CWRU student accounts are Google Workspace accounts on case.edu, so
// the browser gets a Google ID token from Google Identity Services and POSTs it here. We verify it (Google's JWKS
// signature, aud = our client id, iss, exp, a verified @case.edu address) and set our own signed session cookie.
// Google's token is never stored, and nothing goes to localStorage.
//
// Env: NEXT_PUBLIC_GOOGLE_CLIENT_ID (the OAuth web client id; unset = sign-in off, everyone is a guest) and
// AUTH_SECRET (32+ random characters; signs the session cookie with HS256).
// Dev / test only (ignored in production): AUTH_TEST_JWKS_FILE, a JSON JWKS file used instead of Google's keys, so
// scripts/auth-test.mjs can sign fake ID tokens locally.

import { readFileSync } from "node:fs";
import { createLocalJWKSet, createRemoteJWKSet, jwtVerify, SignJWT, type JWTVerifyGetKey } from "jose";

export const COOKIE = "cwru_session";
export const COOKIE_PATH = "/cwru"; // the app's basePath
export const SESSION_DAYS = 30;
const SESSION_ISS = "cwru-sim";
const GOOGLE_ISS = ["https://accounts.google.com", "accounts.google.com"];
const DOMAIN = "case.edu";

export interface CaseUser {
  name: string; // Google display name
  caseId: string; // email local part, e.g. "abc123"
  picture: string | null;
}

export class AuthError extends Error {
  constructor(
    msg: string,
    readonly status = 401,
  ) {
    super(msg);
  }
}

export function clientId(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();
}

function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET ?? "";
  if (s.length < 32) throw new AuthError("Sign-in is not set up on this server (AUTH_SECRET).", 503);
  return new TextEncoder().encode(s);
}

let googleKeys: JWTVerifyGetKey | null = null;
function keys(): JWTVerifyGetKey {
  const f = process.env.NODE_ENV !== "production" ? process.env.AUTH_TEST_JWKS_FILE : undefined;
  if (f) return createLocalJWKSet(JSON.parse(readFileSync(f, "utf8"))); // re-read each time: tests rotate it
  googleKeys ??= createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
  return googleKeys;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Verify a Google ID token and return the Case user, or throw AuthError. */
export async function verifyGoogleToken(token: string): Promise<CaseUser & { sub: string }> {
  const aud = clientId();
  if (!aud) throw new AuthError("Sign-in is not set up on this server.", 503);
  if (typeof token !== "string" || token.length > 4096 || token.split(".").length !== 3) throw new AuthError("Bad token.", 400);
  let p: Record<string, unknown>;
  try {
    // jose checks the signature, exp / nbf / iat (60 s skew), issuer and audience
    ({ payload: p } = await jwtVerify(token, keys(), { issuer: GOOGLE_ISS, audience: aud, algorithms: ["RS256"], clockTolerance: 60 }));
  } catch {
    throw new AuthError("That sign-in did not check out. Try again.");
  }
  const email = str(p.email, 200).toLowerCase();
  const verified = p.email_verified === true || p.email_verified === "true";
  if (!verified) throw new AuthError("Your Google email is not verified.", 403);
  // A verified address that is exactly @case.edu: the case.edu Workspace account (hd = case.edu), or a personal Google
  // account whose verified email is a case.edu address (no hd). Another Workspace's hd is refused.
  const caseMail = /^[a-z0-9._%+-]+@case\.edu$/.test(email);
  if (!caseMail || (p.hd !== undefined && p.hd !== DOMAIN)) throw new AuthError("Use your @case.edu account.", 403);
  const sub = str(p.sub, 255);
  if (!sub) throw new AuthError("Bad token.", 400);
  const caseId = email.slice(0, email.indexOf("@")).replace(/[^a-z0-9]/g, "").slice(0, 16);
  const pic = str(p.picture, 500);
  return {
    sub,
    name: str(p.name, 80).trim() || caseId,
    caseId,
    picture: /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(pic) ? pic : null,
  };
}

/** Our own session JWT (HS256, AUTH_SECRET). Holds only what the UI shows. */
export async function signSession(u: CaseUser & { sub: string }): Promise<string> {
  return new SignJWT({ name: u.name, cid: u.caseId, pic: u.picture })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.sub)
    .setIssuer(SESSION_ISS)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function readSession(token: string | undefined): Promise<CaseUser | null> {
  if (!token || !clientId()) return null;
  try {
    const { payload: p } = await jwtVerify(token, secret(), { issuer: SESSION_ISS, algorithms: ["HS256"] });
    const caseId = str(p.cid, 16);
    if (!caseId) return null;
    return { name: str(p.name, 80) || caseId, caseId, picture: str(p.pic, 500) || null };
  } catch {
    return null;
  }
}

/**
 * CSRF guard for the POST routes: require JSON and our custom header. A cross-site form or no-cors fetch cannot set
 * either without a CORS preflight, which these routes never approve. The cookie is SameSite=Lax as well.
 */
export function sameSiteRequest(req: Request): boolean {
  return req.headers.get("x-cwru-auth") === "1" && (req.headers.get("content-type") ?? "").startsWith("application/json");
}

export function cookieOptions(req: Request, maxAge: number) {
  const https = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  return { httpOnly: true, secure: https || process.env.NODE_ENV === "production", sameSite: "lax" as const, path: COOKIE_PATH, maxAge };
}
