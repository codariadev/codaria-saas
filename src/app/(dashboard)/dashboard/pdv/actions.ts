"use server";

import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  appointments,
  clients,
  products,
  professionals,
  services,
  transactions,
} from "@/db/schema";
import type { db } from "@/db";
import {
  isReceptionistModeActive,
  receptionistActionError,
  requireCurrentTenant,
} from "@/lib/auth";
import { isBillingBlocked } from "@/lib/billing";
import { getTenantDb } from "@/lib/tenant-db";
import { getSaleAppointment } from "@/lib/appointments";
import {
  recordAppointmentIncome,
  recordAppointmentIncomeWithDb,
} from "@/lib/finance";
import { parseSaleItems, type SaleItem } from "@/lib/pdv";
import { brtParts, todayRangeBrt } from "@/lib/timezone";
import { isSchedulingEnabled } from "@/lib/scheduling";

export type SaleFormState = { error?: string } | null;

type DbExecutor =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

type DbProduct = {
  id: string;
  name: string;
  priceCents: number;
  quantity: number;
};

function dayParamOf(date: Date): string {
  const { year, month, day } = brtParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

async function loadProductsForSale(
  tenantDb: typeof db,
  tenantId: string,
  items: SaleItem[],
): Promise<{ byId: Map<string, DbProduct> } | { error: string }> {
  const productIds = items.map((item) => item.productId);
  const dbProducts =
    productIds.length > 0
      ? await tenantDb
          .select({
            id: products.id,
            name: products.name,
            priceCents: products.priceCents,
            quantity: products.quantity,
          })
          .from(products)
          .where(
            and(
              eq(products.tenantId, tenantId),
              inArray(products.id, productIds),
            ),
          )
      : [];
  const byId = new Map(dbProducts.map((product) => [product.id, product]));
  for (const item of items) {
    const product = byId.get(item.productId);
    if (!product) return { error: "Produto não encontrado." };
    if (item.quantity > product.quantity) {
      return {
        error: `Estoque insuficiente para ${product.name} (disponível: ${product.quantity}).`,
      };
    }
  }
  return { byId };
}

async function recordProductLines(
  tx: DbExecutor,
  tenantId: string,
  items: SaleItem[],
  byId: Map<string, DbProduct>,
  clientLabel: string,
  professionalId: string | null,
  date: Date,
): Promise<void> {
  for (const item of items) {
    const product = byId.get(item.productId);
    if (!product) throw new Error("Produto não encontrado.");
    const updated = await tx
      .update(products)
      .set({
        quantity: sql`${products.quantity} - ${item.quantity}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(products.id, item.productId),
          eq(products.tenantId, tenantId),
          gte(products.quantity, item.quantity),
        ),
      )
      .returning({ id: products.id });
    if (updated.length === 0) {
      throw new Error(`Estoque insuficiente para ${product.name}.`);
    }
    await tx.insert(transactions).values({
      tenantId,
      type: "income",
      amountCents: product.priceCents * item.quantity,
      description: `${product.name} ×${item.quantity} — ${clientLabel}`,
      category: "Produtos",
      date,
      appointmentId: null,
      professionalId,
      commissionPercent: 0,
      commissionCents: 0,
    });
  }
}

export async function finalizeSaleAction(
  _prevState: SaleFormState,
  formData: FormData,
): Promise<SaleFormState> {
  const blocked = await receptionistActionError("finalize-sale");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  if (
    (await isReceptionistModeActive()) &&
    (await isBillingBlocked(tenant))
  ) {
    return {
      error:
        "Sistema bloqueado por mensalidade atrasada. Chame o dono do estabelecimento.",
    };
  }
  if (!tenant.financeEnabled) {
    return {
      error:
        "O módulo Financeiro não está incluído no plano deste estabelecimento.",
    };
  }
  if (!tenant.pdvEnabled) {
    return {
      error:
        "O módulo Produtos e PDV não está incluído no plano deste estabelecimento.",
    };
  }
  const tenantDb = getTenantDb(tenant);
  const appointmentId = String(formData.get("appointmentId") ?? "").trim();
  const items = parseSaleItems(String(formData.get("items") ?? ""));
  if (!items) return { error: "Itens da venda inválidos." };

  if (appointmentId) {
    const sale = await getSaleAppointment(tenant, appointmentId);
    if (!sale) return { error: "Agendamento não encontrado." };
    if (sale.status !== "completed") {
      return { error: "Só é possível vender um agendamento concluído." };
    }

    const [existing] = await tenantDb
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.appointmentId, appointmentId));
    if (existing) return { error: "Essa venda já foi finalizada." };

    const loaded = await loadProductsForSale(tenantDb, tenant.id, items);
    if ("error" in loaded) return { error: loaded.error };

    try {
      await tenantDb.transaction(async (tx) => {
        await recordProductLines(
          tx,
          tenant.id,
          items,
          loaded.byId,
          sale.clientName,
          sale.professionalId,
          sale.startsAt,
        );
        await recordAppointmentIncomeWithDb(tx, tenant, appointmentId);
      });
    } catch (err) {
      if (
        err instanceof Error &&
        /duplicate key|unique constraint/i.test(err.message)
      ) {
        return { error: "Essa venda já foi finalizada." };
      }
      return {
        error:
          err instanceof Error
            ? err.message
            : "Não consegui finalizar a venda.",
      };
    }

    revalidatePath("/dashboard/agendamentos");
    revalidatePath("/dashboard/financeiro");
    revalidatePath("/dashboard/produtos");
    revalidatePath("/dashboard");
    redirect("/dashboard/pdv");
  }

  if (items.length === 0) {
    return { error: "Adicione ao menos um produto para vender." };
  }

  const clientId = String(formData.get("clientId") ?? "").trim();
  let clientName: string | null = null;
  if (clientId) {
    const [client] = await tenantDb
      .select({ name: clients.name })
      .from(clients)
      .where(
        and(eq(clients.id, clientId), eq(clients.tenantId, tenant.id)),
      );
    if (!client) return { error: "Cliente não encontrado." };
    clientName = client.name;
  }

  const loaded = await loadProductsForSale(tenantDb, tenant.id, items);
  if ("error" in loaded) return { error: loaded.error };

  try {
    await tenantDb.transaction(async (tx) => {
      await recordProductLines(
        tx,
        tenant.id,
        items,
        loaded.byId,
        clientName ?? "Venda avulsa",
        null,
        new Date(),
      );
    });
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Não consegui finalizar a venda.",
    };
  }

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard/produtos");
  revalidatePath("/dashboard");
  redirect("/dashboard/pdv");
}

export async function completeWithoutSaleAction(formData: FormData) {
  if (await receptionistActionError("complete-without-sale")) {
    redirect("/dashboard/agendamentos");
  }
  const tenant = await requireCurrentTenant();
  if (
    (await isReceptionistModeActive()) &&
    (await isBillingBlocked(tenant))
  ) {
    redirect("/dashboard/agendamentos");
  }
  if (!tenant.pdvEnabled) redirect("/dashboard/agendamentos");
  const appointmentId = String(formData.get("appointmentId") ?? "");
  if (!appointmentId) redirect("/dashboard/agendamentos");

  const sale = await getSaleAppointment(tenant, appointmentId);
  if (!sale || sale.status !== "completed") {
    redirect("/dashboard/agendamentos");
  }

  await recordAppointmentIncome(tenant, appointmentId);

  revalidatePath("/dashboard/agendamentos");
  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
  redirect(`/dashboard/agendamentos?data=${dayParamOf(sale.startsAt)}`);
}

export type PdvProductOption = {
  id: string;
  name: string;
  priceCents: number;
  quantity: number;
};

export type PdvClientOption = {
  id: string;
  name: string;
  phone: string | null;
};

export type PdvPendingAppointment = {
  id: string;
  status: "scheduled" | "completed";
  startsAt: string;
  serviceName: string;
  servicePriceCents: number;
  professionalName: string;
};

async function pdvSearchTenant() {
  const tenant = await requireCurrentTenant();
  if (!tenant.financeEnabled || !tenant.pdvEnabled) return null;
  if (
    (await isReceptionistModeActive()) &&
    (await isBillingBlocked(tenant))
  ) {
    return null;
  }
  return tenant;
}

function likePattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, "\\$&")}%`;
}

export async function searchPdvProductsAction(
  query: string,
): Promise<PdvProductOption[]> {
  const tenant = await pdvSearchTenant();
  if (!tenant) return [];
  const tenantDb = getTenantDb(tenant);
  const term = query.trim();
  return tenantDb
    .select({
      id: products.id,
      name: products.name,
      priceCents: products.priceCents,
      quantity: products.quantity,
    })
    .from(products)
    .where(
      term
        ? and(
            eq(products.tenantId, tenant.id),
            ilike(products.name, likePattern(term)),
          )
        : eq(products.tenantId, tenant.id),
    )
    .orderBy(asc(products.name))
    .limit(3);
}

export async function searchPdvClientsAction(
  query: string,
): Promise<PdvClientOption[]> {
  const tenant = await pdvSearchTenant();
  if (!tenant) return [];
  const term = query.trim();
  if (term.length < 2) return [];
  const tenantDb = getTenantDb(tenant);
  return tenantDb
    .select({ id: clients.id, name: clients.name, phone: clients.phone })
    .from(clients)
    .where(
      and(
        eq(clients.tenantId, tenant.id),
        or(
          ilike(clients.name, likePattern(term)),
          ilike(clients.phone, likePattern(term)),
        ),
      ),
    )
    .orderBy(asc(clients.name))
    .limit(5);
}

export async function listClientPendingAppointmentsAction(
  clientId: string,
): Promise<PdvPendingAppointment[]> {
  const tenant = await pdvSearchTenant();
  if (!tenant || !clientId) return [];
  const tenantDb = getTenantDb(tenant);
  const { from, to } = todayRangeBrt();
  const rows = await tenantDb
    .select({
      id: appointments.id,
      status: appointments.status,
      startsAt: appointments.startsAt,
      serviceName: services.name,
      servicePriceCents: services.priceCents,
      professionalName: professionals.name,
    })
    .from(appointments)
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .innerJoin(
      professionals,
      eq(appointments.professionalId, professionals.id),
    )
    .leftJoin(transactions, eq(transactions.appointmentId, appointments.id))
    .where(
      and(
        eq(appointments.tenantId, tenant.id),
        eq(appointments.clientId, clientId),
        or(
          and(
            eq(appointments.status, "completed"),
            isNull(transactions.id),
          ),
          and(
            eq(appointments.status, "scheduled"),
            gte(appointments.startsAt, from),
            lt(appointments.startsAt, to),
          ),
        ),
      ),
    )
    .orderBy(desc(appointments.startsAt))
    .limit(10);
  return rows.map((row) => ({
    ...row,
    status: row.status as "scheduled" | "completed",
    startsAt: row.startsAt.toISOString(),
  }));
}

export async function completeAppointmentForPdvAction(formData: FormData) {
  const appointmentId = String(formData.get("appointmentId") ?? "");
  const items = String(formData.get("items") ?? "");
  if (await receptionistActionError("complete-appointment")) {
    redirect("/dashboard/pdv");
  }
  const tenant = await requireCurrentTenant();
  if (!tenant.financeEnabled || !tenant.pdvEnabled) {
    redirect("/dashboard/pdv");
  }
  if (!isSchedulingEnabled(tenant)) redirect("/dashboard/pdv");
  if (
    (await isReceptionistModeActive()) &&
    (await isBillingBlocked(tenant))
  ) {
    redirect("/dashboard/pdv");
  }
  const tenantDb = getTenantDb(tenant);
  const [existing] = await tenantDb
    .select({ id: appointments.id, status: appointments.status })
    .from(appointments)
    .where(
      and(
        eq(appointments.id, appointmentId),
        eq(appointments.tenantId, tenant.id),
      ),
    );
  if (!existing || existing.status !== "scheduled") {
    redirect("/dashboard/pdv");
  }
  await tenantDb
    .update(appointments)
    .set({ status: "completed", updatedAt: new Date() })
    .where(eq(appointments.id, appointmentId));
  revalidatePath("/dashboard/agendamentos");
  revalidatePath("/dashboard");
  const itemsParam = items ? `&items=${encodeURIComponent(items)}` : "";
  redirect(`/dashboard/pdv?appointmentId=${appointmentId}${itemsParam}`);
}
