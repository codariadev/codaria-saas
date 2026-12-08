import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCK_MINUTES = 15;

type RateLimitUser = {
  id: string;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
};

export function isLoginLocked(user: RateLimitUser): boolean {
  return user.lockedUntil !== null && user.lockedUntil > new Date();
}

export function lockoutMessage(lockedUntil: Date): string {
  const minutes = Math.max(
    1,
    Math.ceil((lockedUntil.getTime() - Date.now()) / 60000),
  );
  return `Muitas tentativas de login. Tente novamente em ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`;
}

export async function recordFailedLogin(
  user: RateLimitUser,
): Promise<Date | null> {
  const attempts = user.failedLoginAttempts + 1;
  const locked = attempts >= MAX_LOGIN_ATTEMPTS;
  const lockedUntil = locked
    ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60000)
    : user.lockedUntil;
  await db
    .update(users)
    .set({ failedLoginAttempts: attempts, lockedUntil })
    .where(eq(users.id, user.id));
  return locked ? lockedUntil : null;
}

export async function resetLoginAttempts(userId: string): Promise<void> {
  await db
    .update(users)
    .set({ failedLoginAttempts: 0, lockedUntil: null })
    .where(eq(users.id, userId));
}
