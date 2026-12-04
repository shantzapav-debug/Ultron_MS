import { NextRequest, NextResponse } from "next/server";
import { rateLimit, requireSession, setupFlags } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const limited = rateLimit(req, "me", 60, 60_000);
  if (limited) return limited;
  const result = await requireSession(req);
  if ("error" in result) {
    return NextResponse.json({ ok: false, authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    ok: true,
    authenticated: true,
    email: result.session.email,
    ...setupFlags(),
  });
}
