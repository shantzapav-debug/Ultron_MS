import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { sql } from "./lib/db.js";
import {
  hashInviteCode,
  mintInviteCode,
  newId,
  safeEqual,
  signSession,
  verifySessionToken,
} from "./lib/crypto.js";

const PORT = Number(process.env.PORT || 43123);
const PUBLIC = join(process.cwd(), "public");

type InviteRow = {
  id: string;
  code_hash: string;
  label: string | null;
  redeemed_at: string | null;
  redeemed_email: string | null;
  expires_at: string | null;
};

type SessionRow = {
  id: string;
  invite_id: string;
  email: string;
  revoked_at: string | null;
};

function json(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(payload);
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as unknown;
}

function cookie(req: IncomingMessage, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function setSessionCookie(res: ServerResponse, token: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "set-cookie",
    `ultron_invite=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=2592000`,
  );
}

function clientIp(req: IncomingMessage): string {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.length) return xf.split(",")[0]!.trim();
  return req.socket.remoteAddress || "unknown";
}

function adminOk(req: IncomingMessage, body: Record<string, unknown>): boolean {
  const expected = process.env.INVITE_ADMIN_SECRET?.trim() ?? "";
  if (!expected) return false;
  const provided =
    (typeof body.adminSecret === "string" && body.adminSecret) ||
    (typeof req.headers["x-ultron-admin-secret"] === "string" &&
      req.headers["x-ultron-admin-secret"]) ||
    "";
  return safeEqual(provided, expected);
}

async function requireSession(
  req: IncomingMessage,
): Promise<SessionRow | null> {
  const token = cookie(req, "ultron_invite");
  const sessionId = verifySessionToken(token);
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

async function askUltron(message: string, email: string): Promise<{
  ok: boolean;
  reply: string;
  sessionId?: string;
}> {
  const base = process.env.ULTRON_BASE_URL?.trim().replace(/\/$/, "") ?? "";
  const token = process.env.ULTRON_ALIAS_TOKEN?.trim() ?? "";
  if (!base || !token) {
    return {
      ok: true,
      reply:
        "Invite accepted. Ultron hosted chat is not wired yet on this gate — your owner still needs to deploy Ultron_MS and set ULTRON_BASE_URL + ULTRON_ALIAS_TOKEN. Until then, ask them to forward a decision pack, or try again after deploy.",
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
      reply: `Ultron backend error (${res.status}). Try again later.`,
    };
  }
  let parsed: { sessionId?: string; reply?: string; finalText?: string } = {};
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    return { ok: true, reply: text.slice(0, 4000) };
  }
  const result: { ok: boolean; reply: string; sessionId?: string } = {
    ok: true,
    reply:
      parsed.reply ||
      parsed.finalText ||
      "Session started. Open the Ultron playground for the full stream if the host provides one.",
  };
  if (parsed.sessionId) result.sessionId = parsed.sessionId;
  return result;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

async function serveStatic(res: ServerResponse, path: string) {
  try {
    const file = join(PUBLIC, path === "/" ? "index.html" : path.replace(/^\//, ""));
    if (!file.startsWith(PUBLIC)) {
      json(res, 403, { error: "forbidden" });
      return;
    }
    const data = await readFile(file);
    res.writeHead(200, {
      "content-type": MIME[extname(file)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(data);
  } catch {
    json(res, 404, { error: "not_found" });
  }
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const path = url.pathname;
  const method = req.method || "GET";

  try {
    if (method === "GET" && path === "/api/health") {
      json(res, 200, {
        ok: true,
        ultronWired: Boolean(
          process.env.ULTRON_BASE_URL?.trim() &&
            process.env.ULTRON_ALIAS_TOKEN?.trim(),
        ),
        adminConfigured: Boolean(process.env.INVITE_ADMIN_SECRET?.trim()),
      });
      return;
    }

    if (method === "GET" && path === "/api/me") {
      const session = await requireSession(req);
      if (!session) {
        json(res, 401, { ok: false, authenticated: false });
        return;
      }
      json(res, 200, {
        ok: true,
        authenticated: true,
        email: session.email,
        ultronWired: Boolean(
          process.env.ULTRON_BASE_URL?.trim() &&
            process.env.ULTRON_ALIAS_TOKEN?.trim(),
        ),
      });
      return;
    }

    if (method === "POST" && path === "/api/admin/mint") {
      const body = (await readBody(req)) as Record<string, unknown>;
      if (!adminOk(req, body)) {
        json(res, 401, { error: "admin_secret_required" });
        return;
      }
      const count = Math.min(
        20,
        Math.max(1, Number(body.count ?? 1) || 1),
      );
      const label =
        typeof body.label === "string" ? body.label.slice(0, 120) : null;
      const days = Number(body.expiresInDays ?? 30) || 30;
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
      // Codes are shown once to the admin response only — never logged.
      json(res, 200, {
        ok: true,
        note: "Each code is single-use and binds to the first email that redeems it. Share one code per person.",
        codes,
      });
      return;
    }

    if (method === "POST" && path === "/api/admin/list") {
      const body = (await readBody(req)) as Record<string, unknown>;
      if (!adminOk(req, body)) {
        json(res, 401, { error: "admin_secret_required" });
        return;
      }
      const rows = await sql<{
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
      json(res, 200, { ok: true, invites: rows });
      return;
    }

    if (method === "POST" && path === "/api/redeem") {
      const body = (await readBody(req)) as Record<string, unknown>;
      const code = typeof body.code === "string" ? body.code.trim() : "";
      const email =
        typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!code || !email || !email.includes("@")) {
        json(res, 400, { error: "code_and_email_required" });
        return;
      }
      const hash = hashInviteCode(code);
      const rows = await sql<InviteRow>(
        `select id, code_hash, label, redeemed_at, redeemed_email, expires_at
         from invites where code_hash = $1 limit 1`,
        [hash],
      );
      const invite = rows[0];
      if (!invite) {
        json(res, 404, { error: "invalid_code" });
        return;
      }
      if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
        json(res, 410, { error: "code_expired" });
        return;
      }
      if (invite.redeemed_at) {
        json(res, 409, {
          error: "code_already_used",
          hint: "This invite was already redeemed. Ask the owner for a new one-time code — resharing used codes does not work.",
          redeemedEmailHint: invite.redeemed_email
            ? `${invite.redeemed_email.slice(0, 2)}***`
            : undefined,
        });
        return;
      }

      const updated = await sql<InviteRow>(
        `update invites
         set redeemed_at = now(), redeemed_email = $2, redeemed_by_ip = $3
         where id = $1 and redeemed_at is null
         returning id, code_hash, label, redeemed_at, redeemed_email, expires_at`,
        [invite.id, email, clientIp(req)],
      );
      if (!updated[0]) {
        json(res, 409, {
          error: "code_already_used",
          hint: "Someone else just redeemed this code. Ask the owner for a fresh one.",
        });
        return;
      }

      const sessionId = newId("ses");
      await sql(
        `insert into sessions (id, invite_id, email) values ($1, $2, $3)`,
        [sessionId, invite.id, email],
      );
      const token = signSession(sessionId);
      setSessionCookie(res, token);
      json(res, 200, {
        ok: true,
        email,
        message:
          "Invite redeemed. This code cannot be used again. You are signed in on this browser only.",
      });
      return;
    }

    if (method === "POST" && path === "/api/ask") {
      const session = await requireSession(req);
      if (!session) {
        json(res, 401, { error: "redeem_invite_first" });
        return;
      }
      const body = (await readBody(req)) as Record<string, unknown>;
      const message =
        typeof body.message === "string" ? body.message.trim() : "";
      if (!message || message.length > 4000) {
        json(res, 400, { error: "message_required" });
        return;
      }
      const out = await askUltron(message, session.email);
      json(res, out.ok ? 200 : 502, out);
      return;
    }

    if (method === "GET" && (path === "/" || path === "/chat" || path === "/admin")) {
      const page =
        path === "/chat"
          ? "chat.html"
          : path === "/admin"
            ? "admin.html"
            : "index.html";
      await serveStatic(res, `/${page}`);
      return;
    }

    if (method === "GET") {
      await serveStatic(res, path);
      return;
    }

    json(res, 405, { error: "method_not_allowed" });
  } catch (err) {
    json(res, 500, {
      error: "server_error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

createServer((req, res) => {
  void handle(req, res);
}).listen(PORT, "127.0.0.1", () => {
  console.log(`ultron-invite-gate listening on http://127.0.0.1:${PORT}`);
});
