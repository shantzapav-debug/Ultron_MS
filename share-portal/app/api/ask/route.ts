import { NextRequest, NextResponse } from "next/server";
import { allowRequest } from "@/lib/rate-limit";
import { rateLimit, requireSession } from "@/lib/http";

export const dynamic = "force-dynamic";

async function askUltron(message: string, email: string) {
  const base = process.env.ULTRON_BASE_URL?.trim().replace(/\/$/, "") ?? "";
  const token = process.env.ULTRON_ALIAS_TOKEN?.trim() ?? "";
  if (!base || !token) {
    return {
      ok: true,
      reply:
        "Invite accepted. Ultron chat is not connected yet. Ask the owner to finish setup, or request a forwarded decision pack.",
    };
  }

  const res = await fetch(`${base}/v1/session`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Agent-Alias-Token": token,
    },
    body: JSON.stringify({
      message,
      purpose: "chat",
      title: `Invite · ${email}`,
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    return {
      ok: false,
      reply: "Ultron is temporarily unavailable. Try again later.",
    };
  }
  try {
    const parsed = JSON.parse(text) as {
      sessionId?: string;
      reply?: string;
      finalText?: string;
    };
    const out: { ok: boolean; reply: string; sessionId?: string } = {
      ok: true,
      reply:
        parsed.reply ||
        parsed.finalText ||
        "Session started. Check back shortly for the full reply.",
    };
    if (parsed.sessionId) out.sessionId = parsed.sessionId;
    return out;
  } catch {
    return { ok: true, reply: text.slice(0, 4000) };
  }
}

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "ask", 12, 60_000);
  if (limited) return limited;

  const auth = await requireSession(req);
  if ("error" in auth) return auth.error;

  if (!allowRequest(`ask-session:${auth.session.id}`, 20, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 4000) {
    return NextResponse.json({ error: "message_required" }, { status: 400 });
  }

  const out = await askUltron(message, auth.session.email);
  return NextResponse.json(out, { status: out.ok ? 200 : 502 });
}
