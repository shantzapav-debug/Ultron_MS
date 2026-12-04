import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString("hex")}`;
}

/** Human-facing invite code (shown once). */
export function mintInviteCode(): string {
  return randomBytes(18).toString("base64url");
}

export function hashInviteCode(code: string): string {
  return createHash("sha256").update(code.trim()).digest("hex");
}

/** Requires SESSION_SIGNING_SECRET from the host — no code fallback. */
export function sessionSecret(): string {
  const value = process.env.SESSION_SIGNING_SECRET?.trim() ?? "";
  if (value.length < 24) {
    throw new Error("SESSION_SIGNING_SECRET is missing or too short");
  }
  return value;
}

export function signSession(sessionId: string): string {
  const sig = createHmac("sha256", sessionSecret())
    .update(sessionId)
    .digest("base64url");
  return `${sessionId}.${sig}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  let secret: string;
  try {
    secret = sessionSecret();
  } catch {
    return null;
  }
  const [sessionId, sig] = token.split(".");
  if (!sessionId || !sig) return null;
  const expected = createHmac("sha256", secret)
    .update(sessionId)
    .digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    return sessionId;
  } catch {
    return null;
  }
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
