"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { billingPayments, memberships, tenants, users } from "@/db/schema";
import { createUser, getUserByEmail } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";
import { decryptText, encryptText } from "@/lib/encryption";
import { getTenantDb } from "@/lib/tenant-db";
import {
  ensureMigrationsBaseline,
  listMissingMigrationObjects,
  migrateTenantDb,
  provisionDatabase,
  testConnection,
  type BaselineResult,
} from "@/lib/neon";
import { parsePriceToCents } from "@/lib/money";
import {
  applyPlanModuleLimits,
  canCreateBranchForExistingPlans,
} from "@/lib/plans";
import { formatBrDate, startOfDayBrt } from "@/lib/timezone";
import {
  cancelPreapproval,
  createCheckoutOrder,
  getAppBaseUrl,
} from "@/lib/mercadopago";

export type AdminClientFormState = {
  error?: string;
  tempPassword?: string;
  ok?: boolean;
} | null;

export type ImplementationChargeState = {
  error?: string;
  checkoutUrl?: string;
  amountCents?: number;
  dueDate?: string;
} | null;

export type UpdateBillingChargeState = {
  error?: string;
  ok?: boolean;
} | null;

function parseBillingFields(formData: FormData): {
  plan: "essencial" | "profissional";
  whatsappEnabled: boolean;
  billingMethod: "manual" | "recorrente";
} {
  const planRaw = String(formData.get("plan") ?? "essencial");
  const plan: "essencial" | "profissional" =
    planRaw === "profissional" ? "profissional" : "essencial";
  const methodRaw = String(formData.get("billingMethod") ?? "manual");
  const billingMethod: "manual" | "recorrente" =
    methodRaw === "recorrente" ? "recorrente" : "manual";
  const whatsappEnabled = formData.get("whatsappEnabled") === "on";
  return { plan, whatsappEnabled, billingMethod };
}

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
  const lastDay = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
  if (dayNum > lastDay) return null;
  return startOfDayBrt(yearNum, monthNum, dayNum);
}

async function cancelPreapprovalIfBillingChanged(
  tenant: typeof tenants.$inferSelect,
  next: {
    plan: string;
    whatsappEnabled: boolean;
    billingMethod: string;
  },
): Promise<void> {
  if (!tenant.mercadoPagoPreapprovalId) {
    return;
  }
  const changed =
    next.plan !== tenant.plan ||
    next.whatsappEnabled !== tenant.whatsappEnabled ||
    next.billingMethod !== tenant.billingMethod;
  if (!changed) {
    return;
  }
  try {
    await cancelPreapproval(tenant.mercadoPagoPreapprovalId);
  } catch (error) {
    console.error(
      "Falha ao cancelar assinatura antiga no Mercado Pago:",
      error,
    );
  }
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generateTempPassword(): string {
  return randomBytes(9).toString("base64url");
}

export async function createClientAction(
  _prevState: AdminClientFormState,
  formData: FormData,
): Promise<AdminClientFormState> {
  await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const branchLabel =
    String(formData.get("branchLabel") ?? "").trim() || "Matriz";
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const ownerEmail = String(formData.get("ownerEmail") ?? "")
    .trim()
    .toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const dbMode = String(formData.get("dbMode") ?? "shared");
  const databaseUrl = String(formData.get("databaseUrl") ?? "").trim();
  const financeEnabled = formData.get("financeEnabled") === "on";
  const pdvEnabled = formData.get("pdvEnabled") === "on";
  const schedulingEnabled = formData.get("schedulingEnabled") === "on";
  const billing = parseBillingFields(formData);
  const modules = applyPlanModuleLimits(billing.plan, {
    pdvEnabled,
    whatsappEnabled: billing.whatsappEnabled,
  });

  if (modules.pdvEnabled && !financeEnabled) {
    return {
      error: "O PDV precisa do módulo Financeiro habilitado.",
    };
  }

  if (name.length < 2) {
    return { error: "O nome precisa ter ao menos 2 caracteres." };
  }
  if (!SLUG_RE.test(slug)) {
    return {
      error: "Slug inválido. Use só letras minúsculas, números e hífens.",
    };
  }
  if (!EMAIL_RE.test(ownerEmail)) {
    return { error: "E-mail do dono inválido." };
  }
  if (
    dbMode !== "shared" &&
    dbMode !== "dedicated-new" &&
    dbMode !== "dedicated-existing"
  ) {
    return { error: "Modo do banco inválido." };
  }

  const existingOwner = await getUserByEmail(ownerEmail);
  if (existingOwner) {
    const ownedRows = await db
      .select({ name: tenants.name, plan: tenants.plan })
      .from(memberships)
      .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
      .where(
        and(
          eq(memberships.userId, existingOwner.id),
          eq(memberships.role, "owner"),
        ),
      );
    const sameClientPlans = ownedRows
      .filter((row) => row.name.toLowerCase() === name.toLowerCase())
      .map((row) => row.plan);
    if (
      sameClientPlans.length > 0 &&
      !canCreateBranchForExistingPlans(sameClientPlans)
    ) {
      return {
        error:
          "Este cliente está no plano Essencial, que inclui uma filial só. Suba o plano para Profissional antes de criar outra filial.",
      };
    }
  }

  const [slugOwner] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, slug));
  if (slugOwner) {
    return { error: "Já existe um estabelecimento com esse slug." };
  }

  let dbUrlEncrypted: string | null = null;

  if (dbMode === "dedicated-existing") {
    if (!databaseUrl) {
      return { error: "Cole a conexão do banco do cliente." };
    }
    let url: URL;
    try {
      url = new URL(databaseUrl);
    } catch {
      return {
        error: "Conexão inválida. Cole uma URL postgresql:// válida.",
      };
    }
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
      return {
        error: "Conexão inválida. Precisa começar com postgresql://.",
      };
    }
    if (!(await testConnection(databaseUrl))) {
      return {
        error: "Não consegui conectar nesse banco. Confira a conexão e a senha.",
      };
    }
    try {
      await ensureMigrationsBaseline(databaseUrl);
      await migrateTenantDb(databaseUrl);
    } catch {
      return {
        error:
          "Conectei, mas não consegui aplicar o schema nesse banco. Confira as permissões do usuário.",
      };
    }
    dbUrlEncrypted = encryptText(databaseUrl);
  }

  if (dbMode === "dedicated-new") {
    try {
      const connectionString = await provisionDatabase(slug);
      await migrateTenantDb(connectionString);
      dbUrlEncrypted = encryptText(connectionString);
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : "Não consegui criar o banco no Neon.",
      };
    }
  }


  let owner = existingOwner;
  let tempPassword: string | undefined;
  if (!owner) {
    tempPassword = generateTempPassword();
    owner = await createUser(ownerEmail, tempPassword);
  }

  const [tenant] = await db
    .insert(tenants)
    .values({
      name,
      branchLabel,
      slug,
      phone,
      address,
      dbMode: dbMode === "shared" ? "shared" : "dedicated",
      dbUrlEncrypted,
      financeEnabled,
      pdvEnabled: modules.pdvEnabled,
      schedulingEnabled,
      plan: billing.plan,
      whatsappEnabled: modules.whatsappEnabled,
      billingMethod: billing.billingMethod,
    })
    .returning();

  if (tenant.dbMode === "dedicated") {
    const tenantDb = getTenantDb(tenant);
    await tenantDb.insert(tenants).values({
      id: tenant.id,
      name: tenant.name,
      branchLabel: tenant.branchLabel,
      slug: tenant.slug,
      phone: tenant.phone,
      address: tenant.address,
      dbMode: "dedicated",
      financeEnabled: tenant.financeEnabled,
      pdvEnabled: tenant.pdvEnabled,
      schedulingEnabled: tenant.schedulingEnabled,
      plan: tenant.plan,
      whatsappEnabled: tenant.whatsappEnabled,
      billingMethod: tenant.billingMethod,
    });
  }

  await db.insert(memberships).values({
    userId: owner.id,
    tenantId: tenant.id,
    role: "owner",
  });

  revalidatePath("/admin");
  if (tempPassword) return { tempPassword };
  return { ok: true };
}

export async function updateClientAction(
  _prevState: AdminClientFormState,
  formData: FormData,
): Promise<AdminClientFormState> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const branchLabel =
    String(formData.get("branchLabel") ?? "").trim() || "Matriz";
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const financeEnabled = formData.get("financeEnabled") === "on";
  const pdvEnabled = formData.get("pdvEnabled") === "on";
  const schedulingEnabled = formData.get("schedulingEnabled") === "on";
  const billing = parseBillingFields(formData);
  const modules = applyPlanModuleLimits(billing.plan, {
    pdvEnabled,
    whatsappEnabled: billing.whatsappEnabled,
  });

  if (!id) return { error: "Cliente não encontrado." };
  if (modules.pdvEnabled && !financeEnabled) {
    return {
      error: "O PDV precisa do módulo Financeiro habilitado.",
    };
  }
  if (name.length < 2) {
    return { error: "O nome precisa ter ao menos 2 caracteres." };
  }
  if (!SLUG_RE.test(slug)) {
    return {
      error: "Slug inválido. Use só letras minúsculas, números e hífens.",
    };
  }

  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, id));
  if (!tenant) return { error: "Cliente não encontrado." };

  const [slugOwner] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, slug));
  if (slugOwner && slugOwner.id !== id) {
    return { error: "Já existe outro estabelecimento com esse slug." };
  }

  const hadPreapproval = Boolean(tenant.mercadoPagoPreapprovalId);
  const billingChanged =
    billing.plan !== tenant.plan ||
    modules.whatsappEnabled !== tenant.whatsappEnabled ||
    billing.billingMethod !== tenant.billingMethod;
  await cancelPreapprovalIfBillingChanged(tenant, {
    ...billing,
    whatsappEnabled: modules.whatsappEnabled,
  });

  await db
    .update(tenants)
    .set({
      name,
      branchLabel,
      slug,
      phone,
      address,
      financeEnabled,
      pdvEnabled: modules.pdvEnabled,
      schedulingEnabled,
      plan: billing.plan,
      whatsappEnabled: modules.whatsappEnabled,
      billingMethod: billing.billingMethod,
      mercadoPagoPreapprovalId:
        hadPreapproval && billingChanged
          ? null
          : tenant.mercadoPagoPreapprovalId,
      updatedAt: new Date(),
    })
    .where(eq(tenants.id, id));

  revalidatePath("/admin");
  return { ok: true };
}

export async function deleteClientAction(tenantId: string): Promise<void> {
  await requireAdmin();

  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId));
  if (!tenant) redirect("/admin");

  if (tenant.dbMode === "dedicated" && tenant.dbUrlEncrypted) {
    const tenantDb = getTenantDb(tenant);
    await tenantDb.delete(tenants).where(eq(tenants.id, tenantId));
  }

  await db.delete(tenants).where(eq(tenants.id, tenantId));

  revalidatePath("/admin");
  redirect("/admin");
}

export type SyncDbState = { ok: boolean; message: string };

function baselineSummary(baseline: BaselineResult): string {
  if (baseline.status === "already-tracked") {
    return `diário já estava em dia (${baseline.total} migrations registradas e schema conferido)`;
  }
  if (baseline.status === "fresh") {
    return "banco novo, schema criado pelo migrador";
  }
  const parts: string[] = [];
  if (baseline.registered > 0) {
    parts.push(
      `${baseline.registered} de ${baseline.total} migrations registradas no diário após conferir o schema`,
    );
  }
  if (baseline.repaired > 0) {
    parts.push(
      `${baseline.repaired} reparada(s): ${baseline.repairedTags.join(", ")}`,
    );
  }
  if (baseline.pendingMigrator > 0) {
    parts.push(`${baseline.pendingMigrator} aplicada(s) pelo migrador`);
  }
  return parts.join("; ");
}

export async function syncClientDbAction(
  tenantId: string,
): Promise<SyncDbState> {
  await requireAdmin();

  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId));
  if (!tenant) {
    return { ok: false, message: "Cliente não encontrado." };
  }

  try {
    let databaseUrl: string;
    let label: string;
    if (tenant.dbMode === "dedicated") {
      if (!tenant.dbUrlEncrypted) {
        return { ok: false, message: "Cliente dedicado sem conexão configurada." };
      }
      databaseUrl = decryptText(tenant.dbUrlEncrypted);
      label = "dedicado do cliente";
    } else {
      const controlUrl = process.env.DATABASE_URL;
      if (!controlUrl) {
        return { ok: false, message: "DATABASE_URL não configurada no servidor." };
      }
      databaseUrl = controlUrl;
      label = "compartilhado (controle)";
    }
    const baseline = await ensureMigrationsBaseline(databaseUrl);
    await migrateTenantDb(databaseUrl);
    const stillMissing = await listMissingMigrationObjects(databaseUrl);
    if (stillMissing.length > 0) {
      return {
        ok: false,
        message: `A sincronização rodou, mas estes objetos continuam faltando no banco ${label}: ${stillMissing.join(", ")}. Confira as permissões do usuário do banco e clique de novo. (sincronização: ${baselineSummary(baseline)})`,
      };
    }
    return {
      ok: true,
      message: `Banco ${label} atualizado com as migrations mais recentes. (sincronização: ${baselineSummary(baseline)})`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Falha ao aplicar as migrations.",
    };
  }
}

export async function createImplementationChargeAction(
  _prevState: ImplementationChargeState,
  formData: FormData,
): Promise<ImplementationChargeState> {
  await requireAdmin();

  const tenantId = String(formData.get("tenantId") ?? "");
  const amountCents = parsePriceToCents(
    String(formData.get("amount") ?? ""),
  );
  const dueDateRaw = String(formData.get("dueDate") ?? "");
  const description = String(formData.get("description") ?? "").trim();

  if (!tenantId) {
    return { error: "Cliente não informado." };
  }
  if (!amountCents || amountCents <= 0) {
    return { error: "Informe um valor válido, maior que zero." };
  }
  if (description.length < 2) {
    return { error: "Informe uma descrição para a cobrança." };
  }
  const dueDate = parseBrDate(dueDateRaw);
  if (!dueDate) {
    return { error: "Vencimento inválido. Use o formato DD/MM/AAAA." };
  }

  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId));
  if (!tenant) {
    return { error: "Cliente não encontrado." };
  }

  const [ownerRow] = await db
    .select({ email: users.email })
    .from(users)
    .innerJoin(
      memberships,
      and(
        eq(memberships.userId, users.id),
        eq(memberships.tenantId, tenant.id),
        eq(memberships.role, "owner"),
      ),
    )
    .limit(1);
  const ownerEmail = ownerRow?.email ?? null;

  const [inserted] = await db
    .insert(billingPayments)
    .values({
      tenantId: tenant.id,
      kind: "implementation",
      amountCents,
      method: tenant.billingMethod,
      status: "pending",
      dueDate,
      description,
    })
    .returning({ id: billingPayments.id });
  if (!inserted) {
    return { error: "Não consegui criar a cobrança. Tente de novo." };
  }

  try {
    const baseUrl = getAppBaseUrl();
    const order = await createCheckoutOrder({
      title: description,
      amountCents,
      externalReference: inserted.id,
      payerEmail: ownerEmail,
      backUrl: `${baseUrl}/dashboard/cobranca`,
      notificationUrl: `${baseUrl}/api/mercadopago/webhook`,
      maxInstallments: 3,
    });
    revalidatePath("/admin");
    return {
      checkoutUrl: order.checkoutUrl,
      amountCents,
      dueDate: formatBrDate(dueDate),
    };
  } catch (error) {
    await db
      .delete(billingPayments)
      .where(eq(billingPayments.id, inserted.id));
    console.error(
      "Falha ao criar pedido de implementação no Mercado Pago:",
      error,
    );
    return {
      error:
        "Não consegui criar o link de pagamento no Mercado Pago. Tente de novo.",
    };
  }
}

export async function updateBillingChargeAction(
  _prevState: UpdateBillingChargeState,
  formData: FormData,
): Promise<UpdateBillingChargeState> {
  await requireAdmin();

  const chargeId = String(formData.get("chargeId") ?? "");
  const amountCents = parsePriceToCents(String(formData.get("amount") ?? ""));
  const dueDateRaw = String(formData.get("dueDate") ?? "");
  const lateFeeWaived = formData.get("lateFeeWaived") === "on";

  if (!chargeId) {
    return { error: "Cobrança não informada." };
  }
  if (!amountCents || amountCents <= 0) {
    return { error: "Informe um valor válido, maior que zero." };
  }
  const dueDate = parseBrDate(dueDateRaw);
  if (!dueDate) {
    return { error: "Vencimento inválido. Use o formato DD/MM/AAAA." };
  }

  const [charge] = await db
    .select()
    .from(billingPayments)
    .where(eq(billingPayments.id, chargeId));
  if (!charge) {
    return { error: "Cobrança não encontrada." };
  }
  if (charge.status !== "pending") {
    return { error: "Só cobrança pendente pode ser editada." };
  }

  try {
    await db
      .update(billingPayments)
      .set({
        amountCents,
        dueDate,
        lateFeeWaived,
        updatedAt: new Date(),
      })
      .where(eq(billingPayments.id, chargeId));
  } catch {
    return {
      error:
        "Não consegui salvar. Se for mensalidade, já pode existir outra cobrança com esse vencimento para o cliente.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard/cobranca");
  return { ok: true };
}
