import { NextRequest, NextResponse } from "next/server";
import { hashInviteCode, newId, sessionSecretOrNull } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { clientIp, rateLimit, setSessionCookie } from "@/lib/http";

export const dynamic = "force-dynamic";

type InviteRow = {
  id: string;
  redeemed_at: string | null;
  expires_at: string | null;
};

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "redeem", 10, 60_000);
  if (limited) return limited;

  if (!sessionSecretOrNull()) {
    return NextResponse.json(
      { error: "sessions_not_configured" },
      { status: 503 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const code = typeof body.code === "string" ? body.code.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!code || !email || !email.includes("@") || email.length > 254) {
    return NextResponse.json({ error: "code_and_email_required" }, { status: 400 });
  }

  const rows = await sql<InviteRow>(
    `select id, redeemed_at, expires_at from invites where code_hash = $1 limit 1`,
    [hashInviteCode(code)],
  );
  const invite = rows[0];
  if (!invite) {
    return NextResponse.json({ error: "invalid_code" }, { status: 404 });
  }
  if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "code_expired" }, { status: 410 });
  }
  if (invite.redeemed_at) {
    return NextResponse.json(
      {
        error: "code_already_used",
        hint: "This invite was already redeemed. Ask the owner for a new one-time code.",
      },
      { status: 409 },
    );
  }

  const updated = await sql<InviteRow>(
    `update invites
     set redeemed_at = now(), redeemed_email = $2, redeemed_by_ip = $3
     where id = $1 and redeemed_at is null
     returning id, redeemed_at, expires_at`,
    [invite.id, email, clientIp(req)],
  );
  if (!updated[0]) {
    return NextResponse.json(
      {
        error: "code_already_used",
        hint: "This invite was already redeemed. Ask the owner for a new one-time code.",
      },
      { status: 409 },
    );
  }

  const sessionId = newId("ses");
  await sql(
    `insert into sessions (id, invite_id, email) values ($1, $2, $3)`,
    [sessionId, invite.id, email],
  );

  const res = NextResponse.json({
    ok: true,
    email,
    message:
      "Invite redeemed. This code cannot be used again. You are signed in on this browser only.",
  });
  if (!setSessionCookie(res, sessionId)) {
    return NextResponse.json(
      { error: "sessions_not_configured" },
      { status: 503 },
    );
  }
  return res;
}
