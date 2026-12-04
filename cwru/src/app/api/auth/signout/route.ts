// POST /cwru/api/auth/signout -> clears the session cookie.
import { NextResponse } from "next/server";
import { COOKIE, cookieOptions, sameSiteRequest } from "@/server/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameSiteRequest(req)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(COOKIE, "", cookieOptions(req, 0));
  return res;
}
