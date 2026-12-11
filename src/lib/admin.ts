import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { billingPayments, memberships, tenants, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { amountDueForRow } from "@/lib/billing";
import { centsToInput } from "@/lib/money";
import { formatBrDate } from "@/lib/timezone";

export type AdminTenantRow = {
  id: string;
  name: string;
  branchLabel: string;
  slug: string;
  phone: string | null;
  address: string | null;
  dbMode: "shared" | "dedicated";
  financeEnabled: boolean;
  pdvEnabled: boolean;
  schedulingEnabled: boolean;
  plan: "essencial" | "profissional";
  whatsappEnabled: boolean;
  billingMethod: "manual" | "recorrente";
  mercadoPagoPreapprovalId: string | null;
  ownerEmail: string;
  createdAt: Date;
};

export async function listAllTenants(): Promise<AdminTenantRow[]> {
  const rows = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      branchLabel: tenants.branchLabel,
      slug: tenants.slug,
      phone: tenants.phone,
      address: tenants.address,
      dbMode: tenants.dbMode,
      financeEnabled: tenants.financeEnabled,
      pdvEnabled: tenants.pdvEnabled,
      schedulingEnabled: tenants.schedulingEnabled,
      plan: tenants.plan,
      whatsappEnabled: tenants.whatsappEnabled,
      billingMethod: tenants.billingMethod,
      mercadoPagoPreapprovalId: tenants.mercadoPagoPreapprovalId,
      ownerEmail: users.email,
      createdAt: tenants.createdAt,
    })
    .from(tenants)
    .leftJoin(
      memberships,
      and(
        eq(memberships.tenantId, tenants.id),
        eq(memberships.role, "owner"),
      ),
    )
    .leftJoin(users, eq(memberships.userId, users.id))
    .orderBy(asc(tenants.createdAt));

  return rows.map((row) => ({
    ...row,
    dbMode: row.dbMode === "dedicated" ? "dedicated" : "shared",
    plan: row.plan === "profissional" ? "profissional" : "essencial",
    billingMethod:
      row.billingMethod === "recorrente" ? "recorrente" : "manual",
    ownerEmail: row.ownerEmail ?? "Sem dono",
  }));
}

export type AdminPendingCharge = {
  id: string;
  tenantId: string;
  branchLabel: string;
  kind: string;
  description: string;
  dueDateLabel: string;
  amountInput: string;
  amountCents: number;
  fineCents: number;
  interestCents: number;
  totalCents: number;
  overdueDays: number;
  lateFeeWaived: boolean;
};

export async function listPendingChargesByTenant(): Promise<
  Record<string, AdminPendingCharge[]>
> {
  const rows = await db
    .select({
      id: billingPayments.id,
      tenantId: billingPayments.tenantId,
      branchLabel: tenants.branchLabel,
      kind: billingPayments.kind,
      description: billingPayments.description,
      amountCents: billingPayments.amountCents,
      method: billingPayments.method,
      status: billingPayments.status,
      dueDate: billingPayments.dueDate,
      lateFeeWaived: billingPayments.lateFeeWaived,
    })
    .from(billingPayments)
    .innerJoin(tenants, eq(billingPayments.tenantId, tenants.id))
    .where(eq(billingPayments.status, "pending"))
    .orderBy(asc(billingPayments.dueDate));

  const now = new Date();
  const byTenant: Record<string, AdminPendingCharge[]> = {};
  for (const row of rows) {
    const due = amountDueForRow(row, now);
    const charge: AdminPendingCharge = {
      id: row.id,
      tenantId: row.tenantId,
      branchLabel: row.branchLabel,
      kind: row.kind,
      description: row.description,
      dueDateLabel: formatBrDate(row.dueDate),
      amountInput: centsToInput(row.amountCents),
      amountCents: row.amountCents,
      fineCents: due.fineCents,
      interestCents: due.interestCents,
      totalCents: due.totalCents,
      overdueDays: due.overdueDays,
      lateFeeWaived: row.lateFeeWaived,
    };
    const list = byTenant[row.tenantId];
    if (list) {
      list.push(charge);
    } else {
      byTenant[row.tenantId] = [charge];
    }
  }
  return byTenant;
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/api/auth/limpar-sessao");
  if (user.mustChangePassword) redirect("/change-password");
  if (!user.isAdmin) redirect("/dashboard");
  return user;
}
