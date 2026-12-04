// GET /cwru/api/auth/me -> { user: { name, caseId, picture } | null }
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, readSession } from "@/server/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await readSession(req.cookies.get(COOKIE)?.value);
  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}
