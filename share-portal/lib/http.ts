import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  adminSecretConfigured,
  adminSecretMatches,
  sessionSecretOrNull,
  signSession,
  verifySessionToken,
} from "./crypto";
import { sql } from "./db";
import { allowRequest } from "./rate-limit";

export type SessionRow = {
  id: string;
  invite_id: string;
  email: string;
  revoked_at: string | null;
};

export function clientIp(req: NextRequest): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0]!.trim();
  return "unknown";
}

export function rateLimit(
  req: NextRequest,
  bucket: string,
  limit: number,
  windowMs: number,
): NextResponse | null {
  const key = `${bucket}:${clientIp(req)}`;
  if (allowRequest(key, limit, windowMs)) return null;
  return NextResponse.json({ error: "rate_limited" }, { status: 429 });
}

export function readAdminSecret(
  req: NextRequest,
  body: Record<string, unknown>,
): string {
  if (typeof body.adminSecret === "string") return body.adminSecret;
  return req.headers.get("x-ultron-admin-secret") || "";
}

export function requireAdmin(
  req: NextRequest,
  body: Record<string, unknown>,
): NextResponse | null {
  if (!adminSecretConfigured()) {
    return NextResponse.json({ error: "admin_not_configured" }, { status: 503 });
  }
  if (!adminSecretMatches(readAdminSecret(req, body))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

export async function requireSession(
  req: NextRequest,
): Promise<{ session: SessionRow } | { error: NextResponse }> {
  const jar = await cookies();
  const token = jar.get("ultron_invite")?.value;
  const sessionId = verifySessionToken(token);
  if (!sessionId) {
    return {
      error: NextResponse.json({ error: "redeem_invite_first" }, { status: 401 }),
    };
  }
  const rows = await sql<SessionRow>(
    `select id, invite_id, email, revoked_at from sessions where id = $1 limit 1`,
    [sessionId],
  );
  const row = rows[0];
  if (!row || row.revoked_at) {
    return {
      error: NextResponse.json({ error: "redeem_invite_first" }, { status: 401 }),
    };
  }
  await sql(`update sessions set last_seen_at = now() where id = $1`, [
    sessionId,
  ]);
  return { session: row };
}

export function setSessionCookie(res: NextResponse, sessionId: string): boolean {
  const token = signSession(sessionId);
  if (!token) return false;
  res.cookies.set("ultron_invite", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return true;
}

export function setupFlags() {
  return {
    ultronWired: Boolean(
      process.env.ULTRON_BASE_URL?.trim() &&
        process.env.ULTRON_ALIAS_TOKEN?.trim(),
    ),
    adminConfigured: adminSecretConfigured(),
    sessionsConfigured: Boolean(sessionSecretOrNull()),
  };
}
