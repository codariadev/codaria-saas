"use server";

import {
  createSession,
  getUserByEmail,
  setPendingEmail,
  verifyPassword,
} from "@/lib/auth";

export async function loginAction(email: string, password: string) {
  const user = await getUserByEmail(email);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "E-mail ou senha inválidos" };
  }

  if (user.mustChangePassword) {
    await setPendingEmail(user.email);
    return { redirect: "/change-password" };
  }

  await createSession(user.id, user.tenantId ?? null);
  return { redirect: "/dashboard" };
}
