"use server";

import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  clearPendingEmail,
  createSession,
  getCurrentUser,
  getPendingEmail,
  getUserByEmail,
  getUserTenants,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";

const MIN_PASSWORD_LENGTH = 8;

export async function changePasswordAction(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
) {
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return {
      error: `A nova senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres`,
    };
  }

  if (newPassword !== confirmPassword) {
    return { error: "A confirmação da senha não confere" };
  }

  if (newPassword === currentPassword) {
    return { error: "A nova senha deve ser diferente da senha atual" };
  }

  const pendingEmail = await getPendingEmail();
  const currentUser = await getCurrentUser();
  const email =
    pendingEmail ??
    (currentUser?.mustChangePassword ? currentUser.email : null);

  if (!email) {
    return {
      error: "Sessão de troca de senha expirada. Faça login novamente.",
    };
  }

  const user = await getUserByEmail(email);

  if (!user) {
    return { error: "Usuário não encontrado" };
  }

  if (!pendingEmail && currentUser && currentUser.id !== user.id) {
    return {
      error: "Sessão de troca de senha expirada. Faça login novamente.",
    };
  }

  const isValid = await verifyPassword(currentPassword, user.passwordHash);

  if (!isValid) {
    return { error: "Senha atual incorreta" };
  }

  const newHash = await hashPassword(newPassword);

  await db
    .update(users)
    .set({
      passwordHash: newHash,
      mustChangePassword: false,
    })
    .where(eq(users.id, user.id));

  await clearPendingEmail();
  const userTenants = await getUserTenants(user.id);
  await createSession(user.id, userTenants[0]?.tenant.id ?? null);
  return { success: true };
}
