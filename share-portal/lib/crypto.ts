import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString("hex")}`;
}

export function mintInviteCode(): string {
  return randomBytes(18).toString("base64url");
}

export function hashInviteCode(code: string): string {
  return createHash("sha256").update(code.trim()).digest("hex");
}

/** Returns null when the host has not configured a signing secret yet. */
export function sessionSecretOrNull(): string | null {
  const value = process.env.SESSION_SIGNING_SECRET?.trim() ?? "";
  if (value.length < 24) return null;
  return value;
}

export function signSession(sessionId: string): string | null {
  const secret = sessionSecretOrNull();
  if (!secret) return null;
  const sig = createHmac("sha256", secret).update(sessionId).digest("base64url");
  return `${sessionId}.${sig}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const secret = sessionSecretOrNull();
  if (!secret) return null;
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

export function adminSecretConfigured(): boolean {
  return (process.env.INVITE_ADMIN_SECRET?.trim() ?? "").length >= 16;
}

export function adminSecretMatches(provided: string): boolean {
  const expected = process.env.INVITE_ADMIN_SECRET?.trim() ?? "";
  if (expected.length < 16 || !provided) return false;
  return safeEqual(provided, expected);
}
