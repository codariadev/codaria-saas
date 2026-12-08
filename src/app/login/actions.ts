"use server";

import {
  createSession,
  getUserByEmail,
  getUserTenants,
  setPendingEmail,
  verifyPassword,
} from "@/lib/auth";
import {
  isLoginLocked,
  lockoutMessage,
  recordFailedLogin,
  resetLoginAttempts,
} from "@/lib/login-rate-limit";

export async function loginAction(email: string, password: string) {
  const user = await getUserByEmail(email);

  if (!user) {
    return { error: "E-mail ou senha inválidos" };
  }

  if (isLoginLocked(user)) {
    return { error: lockoutMessage(user.lockedUntil!) };
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    const lockedUntil = await recordFailedLogin(user);
    if (lockedUntil) {
      return { error: lockoutMessage(lockedUntil) };
    }
    return { error: "E-mail ou senha inválidos" };
  }

  await resetLoginAttempts(user.id);

  if (user.mustChangePassword) {
    await setPendingEmail(user.email);
    return { redirect: "/change-password" };
  }

  if (user.isAdmin) {
    await createSession(user.id, null);
    return { redirect: "/admin" };
  }

  const userTenants = await getUserTenants(user.id);
  await createSession(user.id, userTenants[0]?.tenant.id ?? null);
  return { redirect: "/dashboard" };
}
