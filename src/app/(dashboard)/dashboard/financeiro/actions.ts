"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { tenants, transactions } from "@/db/schema";
import {
  getCurrentTenantRole,
  isReceptionistModeActive,
  receptionistActionError,
  requireCurrentTenant,
} from "@/lib/auth";
import { getTenantDb } from "@/lib/tenant-db";
import { parsePriceToCents } from "@/lib/money";
import { getVisibleProfessional } from "@/lib/professionals";
import { startOfDayBrt, todayRangeBrt } from "@/lib/timezone";
import { effectiveFinanceScope } from "@/lib/receptionist";
import { isBillingBlocked } from "@/lib/billing";

export type TransactionFormState = { error?: string } | null;
export type CommissionFormState = { error?: string } | null;

function parseBrDate(raw: string): Date | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  const dayNum = Number(day);
  const monthNum = Number(month);
  const yearNum = Number(year);
  if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) {
    return null;
  }
  return startOfDayBrt(yearNum, monthNum, dayNum);
}

export async function createTransactionAction(
  _prevState: TransactionFormState,
  formData: FormData,
): Promise<TransactionFormState> {
  const tenant = await requireCurrentTenant();
  const receptionistMode = await isReceptionistModeActive();
  if (receptionistMode && (await isBillingBlocked(tenant))) {
    return {
      error:
        "Sistema bloqueado por mensalidade atrasada. Chame o dono do estabelecimento.",
    };
  }
  if (!tenant.financeEnabled) {
    return {
      error: "O módulo Financeiro não está ativo para este estabelecimento.",
    };
  }
  const tenantDb = getTenantDb(tenant);

  const type = String(formData.get("type") ?? "");
  const amount = parsePriceToCents(String(formData.get("amount") ?? ""));
  const description = String(formData.get("description") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim() || null;
  const date =
    effectiveFinanceScope(tenant.plan, receptionistMode) === "daily"
      ? todayRangeBrt().from
      : parseBrDate(String(formData.get("date") ?? ""));
  const professionalId = String(formData.get("professionalId") ?? "") || null;

  if (type !== "income" && type !== "expense") {
    return { error: "Escolha receita ou despesa." };
  }
  if (amount === null || amount <= 0) {
    return { error: "Informe um valor válido, ex.: 49,90." };
  }
  if (description.length < 2) {
    return { error: "Informe uma descrição." };
  }
  if (!date) {
    return { error: "Data inválida. Use o formato DD/MM/AAAA." };
  }
  if (professionalId) {
    const professional = await getVisibleProfessional(tenant, professionalId);
    if (!professional) return { error: "Profissional não encontrado." };
  }

  await tenantDb.insert(transactions).values({
    tenantId: tenant.id,
    type,
    amountCents: amount,
    description,
    category,
    date,
    professionalId,
  });

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
  redirect("/dashboard/financeiro");
}

export async function deleteTransactionAction(
  formData: FormData,
): Promise<void> {
  if (await receptionistActionError("delete-transaction")) return;
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  const id = String(formData.get("id") ?? "");

  const [existing] = await tenantDb
    .select({ id: transactions.id, appointmentId: transactions.appointmentId })
    .from(transactions)
    .where(
      and(eq(transactions.id, id), eq(transactions.tenantId, tenant.id)),
    );
  if (!existing) {
    revalidatePath("/dashboard/financeiro");
    return;
  }

  if (existing.appointmentId) {
    revalidatePath("/dashboard/financeiro");
    return;
  }

  await tenantDb.delete(transactions).where(eq(transactions.id, id));

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
}

export async function updateCommissionSettingsAction(
  _prevState: CommissionFormState,
  formData: FormData,
): Promise<CommissionFormState> {
  const blocked = await receptionistActionError(
    "update-commission-settings",
  );
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  const role = await getCurrentTenantRole();
  if (role !== "owner") {
    return { error: "Só o dono pode alterar as configurações de comissão." };
  }

  const enabled = formData.get("enabled") === "on";
  const mode = String(formData.get("mode") ?? "");
  if (mode !== "single" && mode !== "stacked") {
    return { error: "Escolha um modo de comissão válido." };
  }

  await db
    .update(tenants)
    .set({ commissionEnabled: enabled, commissionMode: mode, updatedAt: new Date() })
    .where(eq(tenants.id, tenant.id));

  revalidatePath("/dashboard/configuracoes");
  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard/relatorios");
  return null;
}
