"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  clearReceptionistMode,
  getActualCurrentTenantRole,
  getCurrentTenant,
  getCurrentUser,
  isReceptionistModeActive,
  receptionistActionError,
  startReceptionistMode,
  switchTenant,
  verifyPassword,
} from "@/lib/auth";
import {
  isLoginLocked,
  lockoutMessage,
  recordFailedLogin,
  resetLoginAttempts,
} from "@/lib/login-rate-limit";
import { receptionistHomePath } from "@/lib/receptionist";

export type ReceptionistModeState = { error?: string } | null;

export async function switchTenantAction(tenantId: string) {
  if (await receptionistActionError("switch-branch")) return;
  const ok = await switchTenant(tenantId);
  if (!ok) return;
  revalidatePath("/dashboard");
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function toggleReceptionistModeAction(
  _prevState: ReceptionistModeState,
  formData: FormData,
): Promise<ReceptionistModeState> {
  const user = await getCurrentUser();
  const tenant = await getCurrentTenant();
  if (!user || !tenant) redirect("/login");
  if (user.isAdmin || user.mustChangePassword) {
    return { error: "O modo recepcionista não está disponível aqui." };
  }
  if ((await getActualCurrentTenantRole()) !== "owner") {
    return { error: "Só o dono pode ativar ou sair do modo recepcionista." };
  }

  const active = await isReceptionistModeActive();
  if (!active && !tenant.schedulingEnabled && !tenant.financeEnabled) {
    return {
      error:
        "Ative o módulo Agendamento ou o Financeiro para usar o modo recepcionista.",
    };
  }

  if (isLoginLocked(user)) {
    return { error: lockoutMessage(user.lockedUntil!) };
  }

  const password = String(formData.get("password") ?? "");
  if (!password || !(await verifyPassword(password, user.passwordHash))) {
    const lockedUntil = await recordFailedLogin(user);
    if (lockedUntil) {
      return { error: lockoutMessage(lockedUntil) };
    }
    return { error: "Senha do dono incorreta." };
  }

  await resetLoginAttempts(user.id);

  if (active) {
    await clearReceptionistMode();
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }

  await startReceptionistMode(user.id, tenant.id);
  revalidatePath("/", "layout");
  redirect(receptionistHomePath(tenant));
}
