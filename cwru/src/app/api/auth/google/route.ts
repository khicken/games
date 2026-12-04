// POST /cwru/api/auth/google  { credential: "<Google ID token>" } -> { user } and the session cookie.
import { NextResponse } from "next/server";
import { AuthError, COOKIE, SESSION_DAYS, cookieOptions, sameSiteRequest, signSession, verifyGoogleToken } from "@/server/auth";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  if (!sameSiteRequest(req)) return NextResponse.json({ error: "Bad request." }, { status: 400, headers: noStore });
  let credential: unknown;
  try {
    ({ credential } = (await req.json()) as { credential?: unknown });
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400, headers: noStore });
  }
  try {
    const u = await verifyGoogleToken(typeof credential === "string" ? credential : "");
    const res = NextResponse.json({ user: { name: u.name, caseId: u.caseId, picture: u.picture } }, { headers: noStore });
    res.cookies.set(COOKIE, await signSession(u), cookieOptions(req, SESSION_DAYS * 86400));
    return res;
  } catch (e) {
    const err = e instanceof AuthError ? e : new AuthError("Sign-in failed.", 500);
    if (!(e instanceof AuthError)) console.error("auth:", e);
    return NextResponse.json({ error: err.message }, { status: err.status, headers: noStore });
  }
}
