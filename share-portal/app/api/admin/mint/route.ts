import { NextRequest, NextResponse } from "next/server";
import { hashInviteCode, mintInviteCode, newId } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { rateLimit, requireAdmin } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "admin", 20, 60_000);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const denied = requireAdmin(req, body);
  if (denied) return denied;

  const count = Math.min(20, Math.max(1, Number(body.count ?? 1) || 1));
  const label =
    typeof body.label === "string" ? body.label.slice(0, 120) : null;
  const days = Math.min(
    90,
    Math.max(1, Number(body.expiresInDays ?? 30) || 30),
  );
  const codes: { code: string; inviteId: string; expiresAt: string }[] = [];

  for (let i = 0; i < count; i++) {
    const code = mintInviteCode();
    const inviteId = newId("inv");
    const expiresAt = new Date(
      Date.now() + days * 24 * 60 * 60 * 1000,
    ).toISOString();
    await sql(
      `insert into invites (id, code_hash, label, expires_at)
       values ($1, $2, $3, $4::timestamptz)`,
      [inviteId, hashInviteCode(code), label, expiresAt],
    );
    codes.push({ code, inviteId, expiresAt });
  }

  return NextResponse.json({
    ok: true,
    note: "Each code is single-use and binds to the first email that redeems it. Share one code per person.",
    codes,
  });
}
