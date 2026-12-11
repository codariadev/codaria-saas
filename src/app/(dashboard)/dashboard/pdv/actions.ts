"use server";

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clients, products, transactions } from "@/db/schema";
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
import { brtParts } from "@/lib/timezone";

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
