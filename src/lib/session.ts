import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "session";
export const PENDING_EMAIL_COOKIE = "pending_email";

export const SESSION_MAX_AGE_SECONDS = 60*60*24*7;
export const PENDING_MAX_AGE_SECONDS = 60*10;

function getSecret() {
    const secret = process.env.SESSION_SECRET;
    if(!secret) {
        throw new Error("SESSION_SECRET não está definido no .env");
    }
    return secret;
}

function sign(value: string) {
    const signature = createHmac("sha256", getSecret()).update(value).digest("base64url");

    return `${value}.${signature}`;
}

function verify (token: string): string | null {
    const lastDot = token.lastIndexOf(".");
    if (lastDot <= 0) return null;

    const value = token.slice(0, lastDot);
    const signature = token.slice(lastDot + 1);
    const expected = createHmac("sha256", getSecret()).update(value).digest("base64url");

    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if(a.length !== b.length) return null;
    if(!timingSafeEqual(a, b)) return null;

    return value;
}

export type SessionPayload = {
  userId: string;
  exp: number;
};

export function encodeSessionToken(userId: string, maxAgeSeconds = SESSION_MAX_AGE_SECONDS) {
    const exp = Math.floor(Date.now() / 1000) + maxAgeSeconds;

    return sign(`${userId}.${exp}`);
}

export function decodeSessionToken(
  token: string | undefined | null
): SessionPayload | null {
  if (!token) return null;

  const value = verify(token);
  if (!value) return null;

  const lastDot = value.lastIndexOf(".");
  if (lastDot <= 0) return null;

  const userId = value.slice(0, lastDot);
  const exp = Number(value.slice(lastDot + 1));
  if (!userId || !Number.isFinite(exp)) return null;
  if (exp < Math.floor(Date.now() / 1000)) return null;

  return { userId, exp };
}

export function encodePendingEmailToken(email: string) {
  return sign(email.toLowerCase());
}

export function decodePendingEmailToken(
  token: string | undefined | null
): string | null {
  if (!token) return null;
  return verify(token);
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE_SECONDS,
};

export const pendingEmailCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: PENDING_MAX_AGE_SECONDS,
};

