import bcrypt from "bcryptjs";
import { db } from "@/db";
import { tenants, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import {
  PENDING_EMAIL_COOKIE,
  SESSION_COOKIE,
  decodePendingEmailToken,
  decodeSessionToken,
  encodePendingEmailToken,
  encodeSessionToken,
  pendingEmailCookieOptions,
  sessionCookieOptions,
} from "@/lib/session";

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function getUserByEmail(email: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()));
  return user ?? null;
}

export async function getUserById(id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user ?? null;
}

export async function createUser(
  email: string,
  password: string,
  name?: string,
  tenantId?: string,
) {
  const passwordHash = await hashPassword(password);
  const [user] = await db
    .insert(users)
    .values({
      email: email.toLowerCase(),
      passwordHash,
      name,
      tenantId: tenantId ?? null,
      mustChangePassword: true,
    })
    .returning();
  return user;
}

export async function createSession(
  userId: string,
  tenantId: string | null = null,
) {
  const cookieStore = await cookies();
  cookieStore.set(
    SESSION_COOKIE,
    encodeSessionToken(userId, tenantId),
    sessionCookieOptions,
  );
}

export async function getSessionPayload() {
  const cookieStore = await cookies();
  return decodeSessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function getSession() {
  const payload = await getSessionPayload();
  return payload?.userId ?? null;
}

export async function getCurrentUser() {
  const userId = await getSession();
  if (!userId) return null;
  return getUserById(userId);
}

export async function getCurrentTenant() {
  const user = await getCurrentUser();
  if (!user?.tenantId) return null;
  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, user.tenantId));
  return tenant ?? null;
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
}

export async function setPendingEmail(email: string) {
  const cookieStore = await cookies();
  cookieStore.set(
    PENDING_EMAIL_COOKIE,
    encodePendingEmailToken(email),
    pendingEmailCookieOptions,
  );
}

export async function getPendingEmail() {
  const cookieStore = await cookies();
  return decodePendingEmailToken(cookieStore.get(PENDING_EMAIL_COOKIE)?.value);
}

export async function clearPendingEmail() {
  const cookieStore = await cookies();
  cookieStore.set(PENDING_EMAIL_COOKIE, "", {
    ...pendingEmailCookieOptions,
    maxAge: 0,
  });
}
