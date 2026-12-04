import { NextRequest, NextResponse } from "next/server";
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

  const invites = await sql<{
    id: string;
    label: string | null;
    created_at: string;
    expires_at: string | null;
    redeemed_at: string | null;
    redeemed_email: string | null;
  }>(
    `select id, label, created_at, expires_at, redeemed_at, redeemed_email
     from invites
     order by created_at desc
     limit 100`,
  );

  return NextResponse.json({ ok: true, invites });
}
