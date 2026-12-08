"use server";

import {
  createSession,
  getUserByEmail,
  getUserTenants,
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

  // Primeiro vínculo vira o tenant atual da sessão. Quem ainda não tem
  // estabelecimento entra com tenant null e o layout do dashboard manda
  // para o onboarding.
  const userTenants = await getUserTenants(user.id);
  await createSession(user.id, userTenants[0]?.tenant.id ?? null);
  return { redirect: "/dashboard" };
}
