import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import {
  adminSecretConfigured,
  adminSecretMatches,
  hashInviteCode,
  mintInviteCode,
  newId,
  sessionSecretOrNull,
  signSession,
  verifySessionToken,
} from "./lib/crypto.js";
import { sql } from "./lib/db.js";
import { adminHtml, chatHtml, indexHtml, stylesCss } from "./lib/pages.js";
import { allowRequest } from "./lib/rate-limit.js";

type SessionRow = {
  id: string;
  invite_id: string;
  email: string;
  revoked_at: string | null;
};

type InviteRow = {
  id: string;
  redeemed_at: string | null;
  expires_at: string | null;
};

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "64kb" }));

function clientIp(req: Request): string {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.length) return xf.split(",")[0]!.trim();
  return req.socket.remoteAddress || "unknown";
}

function rateLimit(
  req: Request,
  res: Response,
  bucket: string,
  limit: number,
  windowMs: number,
): boolean {
  if (allowRequest(`${bucket}:${clientIp(req)}`, limit, windowMs)) return false;
  res.status(429).json({ error: "rate_limited" });
  return true;
}

function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function setupFlags() {
  return {
    ultronWired: Boolean(
      process.env.ULTRON_BASE_URL?.trim() &&
        process.env.ULTRON_ALIAS_TOKEN?.trim(),
    ),
    adminConfigured: adminSecretConfigured(),
    sessionsConfigured: Boolean(sessionSecretOrNull()),
  };
}

async function requireSession(
  req: Request,
): Promise<SessionRow | null> {
  const sessionId = verifySessionToken(readCookie(req, "ultron_invite"));
  if (!sessionId) return null;
  const rows = await sql<SessionRow>(
    `select id, invite_id, email, revoked_at from sessions where id = $1 limit 1`,
    [sessionId],
  );
  const row = rows[0];
  if (!row || row.revoked_at) return null;
  await sql(`update sessions set last_seen_at = now() where id = $1`, [
    sessionId,
  ]);
  return row;
}

function adminFrom(req: Request, body: Record<string, unknown>): string {
  if (typeof body.adminSecret === "string") return body.adminSecret;
  const header = req.headers["x-ultron-admin-secret"];
  return typeof header === "string" ? header : "";
}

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

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, ...setupFlags() });
});

app.get("/api/me", async (req, res) => {
  if (rateLimit(req, res, "me", 60, 60_000)) return;
  const session = await requireSession(req);
  if (!session) {
    res.status(401).json({ ok: false, authenticated: false });
    return;
  }
  res.json({
    ok: true,
    authenticated: true,
    email: session.email,
    ...setupFlags(),
  });
});

app.post("/api/admin/mint", async (req, res) => {
  if (rateLimit(req, res, "admin", 20, 60_000)) return;
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (!adminSecretConfigured()) {
    res.status(503).json({ error: "admin_not_configured" });
    return;
  }
  if (!adminSecretMatches(adminFrom(req, body))) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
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
  res.json({
    ok: true,
    note: "Each code is single-use and binds to the first email that redeems it. Share one code per person.",
    codes,
  });
});

app.post("/api/admin/list", async (req, res) => {
  if (rateLimit(req, res, "admin", 20, 60_000)) return;
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (!adminSecretConfigured()) {
    res.status(503).json({ error: "admin_not_configured" });
    return;
  }
  if (!adminSecretMatches(adminFrom(req, body))) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const invites = await sql(
    `select id, label, created_at, expires_at, redeemed_at, redeemed_email
     from invites
     order by created_at desc
     limit 100`,
  );
  res.json({ ok: true, invites });
});

app.post("/api/redeem", async (req, res) => {
  if (rateLimit(req, res, "redeem", 10, 60_000)) return;
  if (!sessionSecretOrNull()) {
    res.status(503).json({ error: "sessions_not_configured" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!code || !email || !email.includes("@") || email.length > 254) {
    res.status(400).json({ error: "code_and_email_required" });
    return;
  }
  const rows = await sql<InviteRow>(
    `select id, redeemed_at, expires_at from invites where code_hash = $1 limit 1`,
    [hashInviteCode(code)],
  );
  const invite = rows[0];
  if (!invite) {
    res.status(404).json({ error: "invalid_code" });
    return;
  }
  if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
    res.status(410).json({ error: "code_expired" });
    return;
  }
  if (invite.redeemed_at) {
    res.status(409).json({
      error: "code_already_used",
      hint: "This invite was already redeemed. Ask the owner for a new one-time code.",
    });
    return;
  }
  const updated = await sql<InviteRow>(
    `update invites
     set redeemed_at = now(), redeemed_email = $2, redeemed_by_ip = $3
     where id = $1 and redeemed_at is null
     returning id, redeemed_at, expires_at`,
    [invite.id, email, clientIp(req)],
  );
  if (!updated[0]) {
    res.status(409).json({
      error: "code_already_used",
      hint: "This invite was already redeemed. Ask the owner for a new one-time code.",
    });
    return;
  }
  const sessionId = newId("ses");
  await sql(
    `insert into sessions (id, invite_id, email) values ($1, $2, $3)`,
    [sessionId, invite.id, email],
  );
  const token = signSession(sessionId);
  if (!token) {
    res.status(503).json({ error: "sessions_not_configured" });
    return;
  }
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "set-cookie",
    `ultron_invite=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=2592000`,
  );
  res.json({
    ok: true,
    email,
    message:
      "Invite redeemed. This code cannot be used again. You are signed in on this browser only.",
  });
});

app.post("/api/ask", async (req, res) => {
  if (rateLimit(req, res, "ask", 12, 60_000)) return;
  const session = await requireSession(req);
  if (!session) {
    res.status(401).json({ error: "redeem_invite_first" });
    return;
  }
  if (!allowRequest(`ask-session:${session.id}`, 20, 60 * 60 * 1000)) {
    res.status(429).json({ error: "rate_limited" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 4000) {
    res.status(400).json({ error: "message_required" });
    return;
  }
  const out = await askUltron(message, session.email);
  res.status(out.ok ? 200 : 502).json(out);
});

app.get("/styles.css", (_req, res) => {
  res.type("text/css").send(stylesCss);
});
app.get("/", (_req, res) => {
  res.type("html").send(indexHtml);
});
app.get("/chat", (_req, res) => {
  res.type("html").send(chatHtml);
});
app.get("/admin", (_req, res) => {
  res.type("html").send(adminHtml);
});

app.use(
  (
    err: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction,
  ) => {
    void _next;
    void err;
    res.status(500).json({ error: "server_error" });
  },
);

// Local / non-Vercel: listen. On Vercel, export default app is enough.
const port = Number(process.env.PORT || 43123);
if (!process.env.VERCEL) {
  app.listen(port, "0.0.0.0", () => {
    console.log(`ultron-invite-gate listening on :${port}`);
  });
}

export default app;
