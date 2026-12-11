"use server";

import { revalidatePath } from "next/cache";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { billingPayments, tenants } from "@/db/schema";
import {
  getCurrentTenantRole,
  getCurrentUser,
  requireCurrentTenant,
} from "@/lib/auth";
import {
  amountDueForRow,
  monthlyTotalCents,
  nextChargeDate,
  planLabel,
} from "@/lib/billing";
import {
  cancelPreapproval,
  createCheckoutOrder,
  createPreapproval,
  getAppBaseUrl,
} from "@/lib/mercadopago";

export type BillingActionState = { error?: string } | null;

async function requireOwnerTenant(): Promise<
  | { tenant: Awaited<ReturnType<typeof requireCurrentTenant>>; error: null }
  | { tenant: null; error: string }
> {
  const tenant = await requireCurrentTenant();
  const role = await getCurrentTenantRole();
  if (role !== "owner") {
    return {
      tenant: null,
      error: "Só o dono do estabelecimento pode gerenciar a cobrança.",
    };
  }
  return { tenant, error: null };
}

export async function createManualPaymentAction(
  _prevState: BillingActionState,
  formData: FormData,
): Promise<BillingActionState> {
  const { tenant, error } = await requireOwnerTenant();
  if (error || !tenant) {
    return { error: error ?? "Só o dono pode gerenciar a cobrança." };
  }
  const user = await getCurrentUser();
  const paymentId = String(formData.get("paymentId") ?? "");
  if (!paymentId) {
    return { error: "Cobrança não informada." };
  }
  const rows = await db
    .select()
    .from(billingPayments)
    .where(eq(billingPayments.id, paymentId))
    .limit(1);
  const payment = rows[0];
  if (!payment || payment.tenantId !== tenant.id) {
    return { error: "Cobrança não encontrada." };
  }
  if (payment.status !== "pending") {
    return { error: "Essa cobrança já não está pendente." };
  }
  try {
    const baseUrl = getAppBaseUrl();
    const due = amountDueForRow(payment, new Date());
    const order = await createCheckoutOrder({
      title: payment.description,
      amountCents: due.totalCents,
      externalReference: payment.id,
      payerEmail: user?.email ?? null,
      backUrl: `${baseUrl}/dashboard/cobranca`,
      notificationUrl: `${baseUrl}/api/mercadopago/webhook`,
      ...(payment.kind === "implementation"
        ? { maxInstallments: 3 }
        : { maxInstallments: 1 }),
    });
    redirect(order.checkoutUrl);
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    console.error("Falha ao criar pedido no Mercado Pago:", error);
    return {
      error:
        "Não consegui criar o pagamento no Mercado Pago. Tente de novo em instantes.",
    };
  }
}

export async function createPreapprovalAction(): Promise<BillingActionState> {
  const { tenant, error } = await requireOwnerTenant();
  if (error || !tenant) {
    return { error: error ?? "Só o dono pode gerenciar a cobrança." };
  }
  const user = await getCurrentUser();
  if (tenant.billingMethod !== "recorrente") {
    return { error: "O método de cobrança deste cliente não é recorrente." };
  }
  if (!user?.email) {
    return { error: "Não consegui identificar o e-mail do dono." };
  }
  try {
    const baseUrl = getAppBaseUrl();
    if (tenant.mercadoPagoPreapprovalId) {
      try {
        await cancelPreapproval(tenant.mercadoPagoPreapprovalId);
      } catch (error) {
        console.error(
          "Falha ao cancelar assinatura antiga no Mercado Pago:",
          error,
        );
      }
      await db
        .update(tenants)
        .set({ mercadoPagoPreapprovalId: null })
        .where(eq(tenants.id, tenant.id));
    }
    const amountCents = monthlyTotalCents(tenant);
    const startDate = nextChargeDate(tenant.createdAt, new Date());
    const preapproval = await createPreapproval({
      reason: `Codaria SaaS — ${planLabel(tenant.plan)} — mensalidade`,
      amountCents,
      payerEmail: user.email,
      startDate,
      backUrl: `${baseUrl}/dashboard/cobranca`,
      externalReference: tenant.id,
    });
    redirect(preapproval.initPoint);
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    console.error("Falha ao criar assinatura no Mercado Pago:", error);
    return {
      error:
        "Não consegui criar a assinatura no Mercado Pago. Tente de novo em instantes.",
    };
  }
}

export async function cancelPreapprovalAction(): Promise<BillingActionState> {
  const { tenant, error } = await requireOwnerTenant();
  if (error || !tenant) {
    return { error: error ?? "Só o dono pode gerenciar a cobrança." };
  }
  if (!tenant.mercadoPagoPreapprovalId) {
    revalidatePath("/dashboard/cobranca");
    return null;
  }
  const preapprovalId = tenant.mercadoPagoPreapprovalId;
  try {
    await cancelPreapproval(preapprovalId);
  } catch (error) {
    console.error("Falha ao cancelar assinatura no Mercado Pago:", error);
    return {
      error:
        "Não consegui cancelar a assinatura no Mercado Pago. Cancele manualmente no painel do Mercado Pago e tente de novo.",
    };
  }
  await db
    .update(tenants)
    .set({ mercadoPagoPreapprovalId: null })
    .where(eq(tenants.id, tenant.id));
  revalidatePath("/dashboard/cobranca");
  return null;
}
